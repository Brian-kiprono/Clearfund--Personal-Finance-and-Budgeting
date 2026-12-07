import { minorToInputString, parseAmountToMinor } from '@/src/engine/money';
import { isoDateSchema } from '@/src/validation/schemas';
import type { Account, Category, Transaction, TransactionType } from '@/src/types/finance';

export function escapeCsvCell(value: string): string {
  // Guard against spreadsheet formula injection (=, +, -, @) while preserving numeric amounts
  const needsFormulaGuard = /^[=@+\t\r]/.test(value) && !/^-\d+(\.\d+)?$/.test(value);
  const safeValue = needsFormulaGuard ? `'${value}` : value;
  if (/[",\n\r]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

export function exportTransactionsToCsv(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[]
): string {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const headers = [
    'Date',
    'Type',
    'Description',
    'Payee',
    'Category',
    'Account',
    'DestinationAccount',
    'Amount',
    'Currency',
    'Tags',
    'Notes',
    'Cleared',
  ];

  const rows = transactions
    .filter((t) => !t.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) => {
      const account = accountMap.get(tx.accountId);
      const dest = tx.destinationAccountId ? accountMap.get(tx.destinationAccountId) : undefined;
      const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      const amountStr = minorToInputString(tx.amountMinor, tx.currency);

      return [
        tx.date,
        tx.type,
        tx.description,
        tx.payee,
        category?.name ?? '',
        account?.name ?? tx.accountId,
        dest?.name ?? '',
        amountStr,
        tx.currency,
        tx.tags.join(';'),
        tx.notes,
        tx.cleared ? 'Yes' : 'No',
      ]
        .map((cell) => escapeCsvCell(String(cell)))
        .join(',');
    });

  return [headers.join(','), ...rows].join('\r\n');
}

export function parseCsvText(rawText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = rawText.replace(/^\uFEFF/, ''); // strip UTF-8 BOM

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountCol: number;
  typeCol: number | null;
  categoryCol: number | null;
  payeeCol: number | null;
  notesCol: number | null;
}

export interface CsvPreviewRow {
  rowIndex: number;
  valid: boolean;
  isDuplicate: boolean;
  errors: string[];
  parsed: {
    date: string;
    description: string;
    amountMinor: number;
    type: TransactionType;
    categoryId: string | null;
    payee: string;
    notes: string;
  } | null;
}

export function normalizeDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isoDateSchema.safeParse(trimmed).success ? trimmed : null;
  }
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    // Prefer DD/MM/YYYY when day > 12, or default DD/MM/YYYY for Kenyan/international CSVs
    const day = b > 12 ? b : a;
    const month = b > 12 ? a : b;
    const candidate = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return isoDateSchema.safeParse(candidate).success ? candidate : null;
  }
  return null;
}

export function validateCsvImportRows(params: {
  rows: string[][];
  hasHeader: boolean;
  mapping: CsvColumnMapping;
  targetAccount: Account;
  categories: readonly Category[];
  existingTransactions: readonly Transaction[];
}): CsvPreviewRow[] {
  const { rows, hasHeader, mapping, targetAccount, categories, existingTransactions } = params;
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const catByName = new Map(
    categories.filter((c) => !c.deletedAt).map((c) => [c.name.toLowerCase(), c])
  );
  const defaultExpenseCat =
    categories.find((c) => !c.deletedAt && c.kind === 'expense')?.id ?? null;
  const defaultIncomeCat =
    categories.find((c) => !c.deletedAt && c.kind === 'income')?.id ?? null;

  const existingFingerprints = new Set(
    existingTransactions
      .filter((t) => !t.deletedAt && t.accountId === targetAccount.id)
      .map((t) => `${t.date}|${t.amountMinor}|${t.type}|${t.description.toLowerCase()}`)
  );

  const seenInFile = new Set<string>();

  return dataRows.map((cols, idx) => {
    const rowIndex = hasHeader ? idx + 2 : idx + 1;
    const errors: string[] = [];

    const rawDate = cols[mapping.dateCol] ?? '';
    const date = normalizeDateInput(rawDate);
    if (!date) errors.push(`Invalid date "${rawDate}"`);

    const description = (cols[mapping.descriptionCol] ?? '').trim();
    if (!description) errors.push('Missing description');

    const rawAmount = (cols[mapping.amountCol] ?? '').trim();
    const parsedMinor = parseAmountToMinor(rawAmount, targetAccount.currency);
    if (parsedMinor === null || parsedMinor === 0) {
      errors.push(`Invalid amount "${rawAmount}"`);
    }

    const rawType = mapping.typeCol !== null ? (cols[mapping.typeCol] ?? '').toLowerCase() : '';
    let type: TransactionType = 'expense';
    if (rawType.includes('income') || rawType.includes('credit') || rawType.includes('deposit')) {
      type = 'income';
    } else if (rawType.includes('refund')) {
      type = 'refund';
    } else if (rawType.includes('expense') || rawType.includes('debit')) {
      type = 'expense';
    } else if (parsedMinor !== null && parsedMinor > 0 && rawAmount.startsWith('+')) {
      type = 'income';
    } else if (parsedMinor !== null && parsedMinor < 0) {
      type = 'expense';
    }

    const amountMinor = parsedMinor !== null ? Math.abs(parsedMinor) : 0;

    let categoryId: string | null = null;
    if (mapping.categoryCol !== null) {
      const catName = (cols[mapping.categoryCol] ?? '').trim().toLowerCase();
      if (catName && catByName.has(catName)) {
        categoryId = catByName.get(catName)!.id;
      }
    }
    if (!categoryId) {
      categoryId = type === 'income' ? defaultIncomeCat : defaultExpenseCat;
    }

    const payee = mapping.payeeCol !== null ? (cols[mapping.payeeCol] ?? '').trim() : '';
    const notes = mapping.notesCol !== null ? (cols[mapping.notesCol] ?? '').trim() : '';

    if (errors.length > 0 || !date) {
      return {
        rowIndex,
        valid: false,
        isDuplicate: false,
        errors,
        parsed: null,
      };
    }

    const fp = `${date}|${amountMinor}|${type}|${description.toLowerCase()}`;
    const isDuplicate = existingFingerprints.has(fp) || seenInFile.has(fp);
    seenInFile.add(fp);

    return {
      rowIndex,
      valid: true,
      isDuplicate,
      errors: [],
      parsed: {
        date,
        description,
        amountMinor,
        type,
        categoryId,
        payee,
        notes,
      },
    };
  });
}

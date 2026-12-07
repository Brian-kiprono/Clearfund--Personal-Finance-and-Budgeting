import { describe, expect, it } from 'vitest';
import { ClearfundDatabase } from '@/src/db/dexieDb';
import { ensureWorkspaceInitialized } from '@/src/db/seedDefaults';
import { parseAndValidateWorkspaceBackup, serializeWorkspaceBackup } from '@/src/engine/backup';
import { exportTransactionsToCsv, parseCsvText, validateCsvImportRows } from '@/src/engine/csv';
import { createLocalRepositories } from '@/src/repositories/local/dexieRepositories';
import type { Account, Transaction } from '@/src/types/finance';

describe('IndexedDB persistence, CSV import/export, and JSON backup/restore', () => {
  it('persists accounts and transactions in IndexedDB and restores JSON backups cleanly', async () => {
    const testDb = new ClearfundDatabase('clearfund_test_db_1');
    await ensureWorkspaceInitialized(testDb);
    const repos = createLocalRepositories(testDb);

    const now = new Date().toISOString();
    const acc: Account = {
      id: 'acc_test_1',
      ownerId: 'local-workspace',
      name: 'M-Pesa Test',
      type: 'mobile_money',
      provider: 'M-Pesa',
      currency: 'KES',
      openingBalanceMinor: 500000,
      openingBalanceDate: '2026-12-01',
      archived: false,
      includeInBudget: true,
      notes: '',
      reconciledAt: null,
      reconciledBalanceMinor: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };

    const tx: Transaction = {
      id: 'tx_test_1',
      ownerId: 'local-workspace',
      type: 'expense',
      amountMinor: 125000,
      currency: 'KES',
      accountId: acc.id,
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: 'cat_food',
      date: '2026-12-06',
      description: 'Market Lunch',
      payee: 'Cafe',
      notes: '',
      tags: ['lunch'],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };

    await repos.accounts.save(acc);
    await repos.transactions.save(tx);

    const exported = await repos.portability.exportAll();
    const backupJson = serializeWorkspaceBackup(exported);

    await repos.portability.clearAllLocalData();
    expect(await repos.accounts.getAll()).toHaveLength(0);

    const parsed = parseAndValidateWorkspaceBackup(backupJson);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      await repos.portability.restoreAll(parsed.payload.data);
    }

    const restoredAccounts = await repos.accounts.getAll();
    const restoredTxs = await repos.transactions.getAll();
    expect(restoredAccounts).toHaveLength(1);
    expect(restoredAccounts[0].name).toBe('M-Pesa Test');
    expect(restoredTxs).toHaveLength(1);
    expect(restoredTxs[0].amountMinor).toBe(125000);

    await testDb.delete();
  });

  it('rejects corrupted JSON backups and validates CSV imports with duplicate detection', () => {
    const badBackup = parseAndValidateWorkspaceBackup('{"schemaVersion":1,"data":{}}');
    expect(badBackup.ok).toBe(false);

    const acc: Account = {
      id: 'acc_csv',
      ownerId: 'local',
      name: 'M-Pesa',
      type: 'mobile_money',
      provider: '',
      currency: 'KES',
      openingBalanceMinor: 0,
      openingBalanceDate: '2026-12-01',
      archived: false,
      includeInBudget: true,
      notes: '',
      reconciledAt: null,
      reconciledBalanceMinor: null,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };

    const existingTx: Transaction = {
      id: 'tx_existing',
      ownerId: 'local',
      type: 'expense',
      amountMinor: 45000,
      currency: 'KES',
      accountId: 'acc_csv',
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: null,
      date: '2026-12-05',
      description: 'Bus Fare',
      payee: '',
      notes: '',
      tags: [],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
      createdAt: '2026-12-05T00:00:00Z',
      updatedAt: '2026-12-05T00:00:00Z',
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };

    const csvText = [
      'Date,Description,Amount,Type',
      '2026-12-05,Bus Fare,450.00,expense',
      '06/12/2026,New Coffee,320.50,expense',
      'bad-date,Broken Row,100,expense',
    ].join('\n');

    const rows = parseCsvText(csvText);
    const preview = validateCsvImportRows({
      rows,
      hasHeader: true,
      mapping: {
        dateCol: 0,
        descriptionCol: 1,
        amountCol: 2,
        typeCol: 3,
        categoryCol: null,
        payeeCol: null,
        notesCol: null,
      },
      targetAccount: acc,
      categories: [],
      existingTransactions: [existingTx],
    });

    expect(preview).toHaveLength(3);
    expect(preview[0].valid).toBe(true);
    expect(preview[0].isDuplicate).toBe(true);
    expect(preview[1].valid).toBe(true);
    expect(preview[1].isDuplicate).toBe(false);
    expect(preview[1].parsed?.date).toBe('2026-12-06');
    expect(preview[1].parsed?.amountMinor).toBe(32050);
    expect(preview[2].valid).toBe(false);

    const exportedCsv = exportTransactionsToCsv([existingTx], [acc], []);
    expect(exportedCsv).toContain('Bus Fare');
    expect(exportedCsv).toContain('450.00');
  });
});

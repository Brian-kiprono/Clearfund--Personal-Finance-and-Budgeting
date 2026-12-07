import { convertMinorUnits } from '@/src/engine/money';
import type { Account, ExchangeRate, Transaction } from '@/src/types/finance';

export function getTransactionSignedEffectOnAccount(
  tx: Transaction,
  accountId: string
): number {
  if (tx.deletedAt) return 0;

  if (tx.accountId === accountId) {
    switch (tx.type) {
      case 'income':
      case 'refund':
        return tx.amountMinor;
      case 'expense':
      case 'transfer':
        return -tx.amountMinor;
      case 'adjustment':
        return tx.adjustmentDirection === 'decrease'
          ? -tx.amountMinor
          : tx.amountMinor;
    }
  }

  if (tx.type === 'transfer' && tx.destinationAccountId === accountId) {
    return tx.destinationAmountMinor ?? tx.amountMinor;
  }

  return 0;
}

export function calculateAccountBalanceMinor(
  account: Account,
  transactions: readonly Transaction[],
  asOfDate?: string
): number {
  if (account.deletedAt) return 0;

  let balance = account.openingBalanceMinor;
  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    if (asOfDate && tx.date > asOfDate) continue;
    balance += getTransactionSignedEffectOnAccount(tx, account.id);
  }
  return balance;
}

export interface CurrencyBalanceGroup {
  currency: string;
  balanceMinor: number;
  accountCount: number;
}

export function calculateBalancesByCurrency(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  options: { includeArchived?: boolean; budgetEligibleOnly?: boolean } = {}
): CurrencyBalanceGroup[] {
  const map = new Map<string, { balanceMinor: number; accountCount: number }>();

  for (const account of accounts) {
    if (account.deletedAt) continue;
    if (!options.includeArchived && account.archived) continue;
    if (options.budgetEligibleOnly && !account.includeInBudget) continue;

    const bal = calculateAccountBalanceMinor(account, transactions);
    const current = map.get(account.currency) ?? { balanceMinor: 0, accountCount: 0 };
    map.set(account.currency, {
      balanceMinor: current.balanceMinor + bal,
      accountCount: current.accountCount + 1,
    });
  }

  return Array.from(map.entries()).map(([currency, val]) => ({
    currency,
    balanceMinor: val.balanceMinor,
    accountCount: val.accountCount,
  }));
}

export interface ConvertedTotalResult {
  totalMinor: number;
  primaryCurrency: string;
  missingRateCurrencies: string[];
}

export function convertCurrencyGroupsToPrimary(
  groups: readonly CurrencyBalanceGroup[],
  primaryCurrency: string,
  rates: readonly ExchangeRate[]
): ConvertedTotalResult {
  let totalMinor = 0;
  const missingRateCurrencies: string[] = [];

  for (const group of groups) {
    if (group.currency === primaryCurrency) {
      totalMinor += group.balanceMinor;
      continue;
    }
    const converted = convertMinorUnits(
      group.balanceMinor,
      group.currency,
      primaryCurrency,
      rates
    );
    if (converted === null) {
      missingRateCurrencies.push(group.currency);
    } else {
      totalMinor += converted;
    }
  }

  return {
    totalMinor,
    primaryCurrency,
    missingRateCurrencies,
  };
}

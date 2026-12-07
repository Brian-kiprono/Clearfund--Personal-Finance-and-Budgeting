export type NavSection =
  | 'overview'
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'categories'
  | 'recurring'
  | 'goals'
  | 'cashflow'
  | 'reports'
  | 'settings';

export interface NavItemConfig {
  id: NavSection;
  label: string;
  group: 'Workspace' | 'Planning' | 'Intelligence' | 'System';
}

export const NAV_ITEMS: readonly NavItemConfig[] = [
  { id: 'overview', label: 'Overview', group: 'Workspace' },
  { id: 'accounts', label: 'My Accounts', group: 'Workspace' },
  { id: 'transactions', label: 'Transactions', group: 'Workspace' },
  { id: 'budgets', label: 'Budgets', group: 'Planning' },
  { id: 'categories', label: 'Categories', group: 'Planning' },
  { id: 'recurring', label: 'Recurring', group: 'Planning' },
  { id: 'goals', label: 'Savings Goals', group: 'Planning' },
  { id: 'cashflow', label: 'Cash Flow', group: 'Intelligence' },
  { id: 'reports', label: 'Reports', group: 'Intelligence' },
  { id: 'settings', label: 'Settings', group: 'System' },
] as const;

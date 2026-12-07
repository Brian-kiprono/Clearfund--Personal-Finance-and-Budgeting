import { diffDaysIso, getTodayIso } from '@/src/engine/dates';
import type { SavingsContribution, SavingsGoal } from '@/src/types/finance';

export interface SavingsGoalProgress {
  goal: SavingsGoal;
  savedMinor: number;
  remainingMinor: number;
  progressPct: number;
  contributionCount: number;
  estimatedMonthlyRequiredMinor: number | null;
}

export function calculateGoalProgress(
  goal: SavingsGoal,
  contributions: readonly SavingsContribution[],
  todayIso = getTodayIso()
): SavingsGoalProgress {
  const goalContribs = contributions.filter((c) => !c.deletedAt && c.goalId === goal.id);
  let savedMinor = 0;

  for (const c of goalContribs) {
    if (c.kind === 'deposit') {
      savedMinor += c.amountMinor;
    } else {
      savedMinor -= c.amountMinor;
    }
  }

  savedMinor = Math.max(0, savedMinor);
  const remainingMinor = Math.max(0, goal.targetAmountMinor - savedMinor);
  const progressPct =
    goal.targetAmountMinor > 0
      ? Math.min(100, Math.round((savedMinor / goal.targetAmountMinor) * 100))
      : 0;

  let estimatedMonthlyRequiredMinor: number | null = null;
  if (goal.targetDate && remainingMinor > 0) {
    const daysLeft = diffDaysIso(todayIso, goal.targetDate);
    if (daysLeft > 0) {
      const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));
      estimatedMonthlyRequiredMinor = Math.ceil(remainingMinor / monthsLeft);
    } else {
      estimatedMonthlyRequiredMinor = remainingMinor;
    }
  }

  return {
    goal,
    savedMinor,
    remainingMinor,
    progressPct,
    contributionCount: goalContribs.length,
    estimatedMonthlyRequiredMinor,
  };
}

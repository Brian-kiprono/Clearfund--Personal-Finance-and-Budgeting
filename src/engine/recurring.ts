import { advanceRecurrenceDate, diffDaysIso, getTodayIso } from '@/src/engine/dates';
import type { RecurringRule, Transaction } from '@/src/types/finance';

export interface UpcomingRecurringOccurrence {
  rule: RecurringRule;
  dueDate: string;
  daysUntilDue: number;
  isOverdue: boolean;
  alreadyRecorded: boolean;
}

/**
 * Generates upcoming occurrences for active recurring rules up to `horizonEndDate`,
 * checking existing transactions by (recurringRuleId + recurringInstanceDate) to prevent duplicates.
 */
export function getUpcomingRecurringOccurrences(
  rules: readonly RecurringRule[],
  transactions: readonly Transaction[],
  horizonDays = 30,
  todayIso = getTodayIso()
): UpcomingRecurringOccurrence[] {
  const results: UpcomingRecurringOccurrence[] = [];
  const recordedSet = new Set(
    transactions
      .filter((t) => !t.deletedAt && t.recurringRuleId && t.recurringInstanceDate)
      .map((t) => `${t.recurringRuleId}::${t.recurringInstanceDate}`)
  );

  for (const rule of rules) {
    if (rule.deletedAt || !rule.active) continue;

    let cursor = rule.nextDueDate;
    let safety = 0;

    while (safety < 60) {
      safety += 1;
      if (rule.endDate && cursor > rule.endDate) break;

      const daysUntilDue = diffDaysIso(todayIso, cursor);
      if (daysUntilDue > horizonDays) break;

      const key = `${rule.id}::${cursor}`;
      const alreadyRecorded = recordedSet.has(key);

      if (!alreadyRecorded) {
        results.push({
          rule,
          dueDate: cursor,
          daysUntilDue,
          isOverdue: daysUntilDue < 0,
          alreadyRecorded,
        });
      }

      const next = advanceRecurrenceDate(cursor, rule.frequency, rule.intervalDays);
      if (next === cursor) break;
      cursor = next;
    }
  }

  return results.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

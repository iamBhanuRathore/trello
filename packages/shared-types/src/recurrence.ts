import { z } from 'zod';

export const RecurrenceTriggerValues = ['schedule', 'on_complete'] as const;
export type RecurrenceTriggerType = (typeof RecurrenceTriggerValues)[number];

export const RecurrenceCadenceValues = [
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'custom_days',
] as const;
export type RecurrenceCadence = (typeof RecurrenceCadenceValues)[number];

export interface CardRecurrenceSummary {
  id: string;
  triggerType: RecurrenceTriggerType;
  cadence: RecurrenceCadence;
  intervalDays: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  nextRunAt: string | null;
  isEnabled: boolean;
  summary: string;
}

export interface CardRecurrenceRule extends CardRecurrenceSummary {
  organizationId: string;
  boardId: string;
  cardId: string;
  targetListId: string | null;
  targetListName?: string | null;
  dueDaysOffset: number | null;
  lastTriggeredAt: string | null;
  occurrencesCount: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export const UpsertRecurrenceSchema = z.object({
  triggerType: z.enum(RecurrenceTriggerValues),
  cadence: z.enum(RecurrenceCadenceValues).default('weekly'),
  intervalDays: z.number().int().min(1).max(365).default(7),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  targetListId: z.string().uuid().nullable().optional(),
  dueDaysOffset: z.number().int().min(0).max(365).nullable().optional(),
  isEnabled: z.boolean().default(true),
});

export type UpsertRecurrenceInput = z.infer<typeof UpsertRecurrenceSchema>;

export interface RecurrenceScheduleConfig {
  cadence: RecurrenceCadence;
  intervalDays: number;
  dayOfWeek?: number | null;
  dayOfMonth?: number | null;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function daysInUtcMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Computes the next scheduled UTC occurrence strictly after `fromDate`.
 * Keeps hour/minute anchored at 09:00 UTC cleanly or preserves sub-day cadence.
 */
export function computeNextRunAt(
  config: RecurrenceScheduleConfig,
  fromDate: Date = new Date()
): Date {
  const baseYear = fromDate.getUTCFullYear();
  const baseMonth = fromDate.getUTCMonth();
  const baseDay = fromDate.getUTCDate();
  const baseHour = fromDate.getUTCHours();
  const baseMinute = fromDate.getUTCMinutes();

  switch (config.cadence) {
    case 'daily': {
      return new Date(Date.UTC(baseYear, baseMonth, baseDay + 1, baseHour, baseMinute, 0, 0));
    }

    case 'weekly': {
      const targetDow = config.dayOfWeek ?? fromDate.getUTCDay();
      const currentDow = fromDate.getUTCDay();
      let delta = (targetDow - currentDow + 7) % 7;
      if (delta === 0) delta = 7;
      return new Date(Date.UTC(baseYear, baseMonth, baseDay + delta, baseHour, baseMinute, 0, 0));
    }

    case 'biweekly': {
      const targetDow = config.dayOfWeek ?? fromDate.getUTCDay();
      const currentDow = fromDate.getUTCDay();
      let delta = (targetDow - currentDow + 7) % 7;
      if (delta === 0) delta = 14;
      else delta += 7;
      return new Date(Date.UTC(baseYear, baseMonth, baseDay + delta, baseHour, baseMinute, 0, 0));
    }

    case 'monthly': {
      const desiredDay = Math.min(Math.max(config.dayOfMonth ?? baseDay, 1), 31);
      const nextMonthIdx = baseMonth + 1;
      const targetYear = baseYear + Math.floor(nextMonthIdx / 12);
      const targetMonth = nextMonthIdx % 12;
      const clampedDay = Math.min(desiredDay, daysInUtcMonth(targetYear, targetMonth));
      return new Date(Date.UTC(targetYear, targetMonth, clampedDay, baseHour, baseMinute, 0, 0));
    }

    case 'custom_days': {
      const days = Math.min(Math.max(Math.trunc(config.intervalDays || 1), 1), 365);
      return new Date(Date.UTC(baseYear, baseMonth, baseDay + days, baseHour, baseMinute, 0, 0));
    }
  }
}

export function formatRecurrenceSummary(
  rule: Pick<
    CardRecurrenceSummary,
    'triggerType' | 'cadence' | 'intervalDays' | 'dayOfWeek' | 'dayOfMonth' | 'isEnabled'
  >
): string {
  const prefix = rule.isEnabled ? '' : 'Paused · ';
  if (rule.triggerType === 'on_complete') {
    return `${prefix}On completion`;
  }
  switch (rule.cadence) {
    case 'daily':
      return `${prefix}Daily`;
    case 'weekly':
      return `${prefix}${
        rule.dayOfWeek !== null && rule.dayOfWeek !== undefined
          ? `Every ${WEEKDAY_SHORT[rule.dayOfWeek] ?? 'wk'}`
          : 'Weekly'
      }`;
    case 'biweekly':
      return `${prefix}${
        rule.dayOfWeek !== null && rule.dayOfWeek !== undefined
          ? `2 wks (${WEEKDAY_SHORT[rule.dayOfWeek] ?? 'wk'})`
          : 'Every 2 weeks'
      }`;
    case 'monthly': {
      const dom = rule.dayOfMonth;
      return `${prefix}${dom ? `Monthly (${dom})` : 'Monthly'}`;
    }
    case 'custom_days':
      return `${prefix}Every ${rule.intervalDays}d`;
  }
}

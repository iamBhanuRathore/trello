/**
 * Pure unit tests for Recurring Tasks cadence math and summary formatting.
 * Runs with zero DB dependency.
 */
import { describe, it, expect } from 'bun:test';
import { computeNextRunAt, formatRecurrenceSummary } from '@boardly/shared-types';

describe('computeNextRunAt', () => {
  it('advances daily and custom_days accurately across month boundaries', () => {
    const base = new Date('2026-01-31T09:00:00.000Z');
    expect(computeNextRunAt({ cadence: 'daily', intervalDays: 1 }, base).toISOString()).toBe(
      '2026-02-01T09:00:00.000Z'
    );
    expect(computeNextRunAt({ cadence: 'custom_days', intervalDays: 10 }, base).toISOString()).toBe(
      '2026-02-10T09:00:00.000Z'
    );
  });

  it('aligns weekly and biweekly cadences onto the requested weekday strictly in future', () => {
    // 2026-12-14 is Monday (UTC day 1)
    const monday = new Date('2026-12-14T09:00:00.000Z');
    // Request Wednesday (3) -> +2 days
    expect(
      computeNextRunAt({ cadence: 'weekly', intervalDays: 7, dayOfWeek: 3 }, monday).toISOString()
    ).toBe('2026-12-16T09:00:00.000Z');
    // Request Monday (1) -> +7 days
    expect(
      computeNextRunAt({ cadence: 'weekly', intervalDays: 7, dayOfWeek: 1 }, monday).toISOString()
    ).toBe('2026-12-21T09:00:00.000Z');
    // Biweekly Monday (1) -> +14 days
    expect(
      computeNextRunAt(
        { cadence: 'biweekly', intervalDays: 14, dayOfWeek: 1 },
        monday
      ).toISOString()
    ).toBe('2026-12-28T09:00:00.000Z');
  });

  it('clamps monthly dayOfMonth safely for shorter months and leap years', () => {
    const jan31 = new Date('2026-01-31T09:00:00.000Z');
    expect(
      computeNextRunAt(
        { cadence: 'monthly', intervalDays: 30, dayOfMonth: 31 },
        jan31
      ).toISOString()
    ).toBe('2026-02-28T09:00:00.000Z');

    const jan29Leap = new Date('2028-01-31T09:00:00.000Z');
    expect(
      computeNextRunAt(
        { cadence: 'monthly', intervalDays: 30, dayOfMonth: 31 },
        jan29Leap
      ).toISOString()
    ).toBe('2028-02-29T09:00:00.000Z');
  });

  it('formats concise Kanban and Task summary labels', () => {
    expect(
      formatRecurrenceSummary({
        triggerType: 'on_complete',
        cadence: 'weekly',
        intervalDays: 7,
        dayOfWeek: 1,
        dayOfMonth: null,
        isEnabled: true,
      })
    ).toBe('On completion');

    expect(
      formatRecurrenceSummary({
        triggerType: 'schedule',
        cadence: 'weekly',
        intervalDays: 7,
        dayOfWeek: 5,
        dayOfMonth: null,
        isEnabled: false,
      })
    ).toBe('Paused · Every Fri');
  });
});

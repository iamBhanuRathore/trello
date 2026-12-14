/**
 * Pure unit tests for Custom Field typed validators & Kanban display formatters.
 * Runs with zero DB dependency.
 */
import { describe, it, expect } from 'bun:test';
import {
  formatCustomFieldDisplay,
  validateCustomFieldValue,
  type CustomFieldDefinition,
} from '@boardly/shared-types';

const makeDef = (
  type: CustomFieldDefinition['type'],
  overrides: Partial<CustomFieldDefinition> = {}
): CustomFieldDefinition => ({
  id: 'field-1',
  organizationId: 'org-1',
  boardId: 'board-1',
  name: 'Sample',
  type,
  options: [],
  showOnCard: true,
  position: 0,
  ...overrides,
});

describe('validateCustomFieldValue across all 6 field types', () => {
  it('validates and trims text fields and clears empty values to null', () => {
    const def = makeDef('text', { name: 'Customer' });
    expect(validateCustomFieldValue(def, '  Acme Corp  ')).toEqual({
      ok: true,
      value: 'Acme Corp',
    });
    expect(validateCustomFieldValue(def, '   ')).toEqual({ ok: true, value: null });
    expect(validateCustomFieldValue(def, 123).ok).toBe(false);
    expect(validateCustomFieldValue(def, 'x'.repeat(501)).ok).toBe(false);
  });

  it('validates finite numbers and rejects NaN / Infinity', () => {
    const def = makeDef('number', { name: 'Budget' });
    expect(validateCustomFieldValue(def, 42.5)).toEqual({ ok: true, value: 42.5 });
    expect(validateCustomFieldValue(def, ' 1500 ')).toEqual({ ok: true, value: 1500 });
    expect(validateCustomFieldValue(def, 'not-a-number').ok).toBe(false);
    expect(validateCustomFieldValue(def, Infinity).ok).toBe(false);
  });

  it('validates dropdown options against active definition options', () => {
    const def = makeDef('dropdown', {
      name: 'Severity',
      options: [
        { id: 'sev-high', label: 'High', color: '#ef4444' },
        { id: 'sev-low', label: 'Low', color: '#22c55e' },
      ],
    });
    expect(validateCustomFieldValue(def, 'sev-high')).toEqual({ ok: true, value: 'sev-high' });
    expect(validateCustomFieldValue(def, 'sev-unknown').ok).toBe(false);
  });

  it('enforces http:// or https:// URLs and blocks javascript:/data: payloads', () => {
    const def = makeDef('url', { name: 'PR Link' });
    expect(validateCustomFieldValue(def, 'https://github.com/acme/repo/pull/12')).toEqual({
      ok: true,
      value: 'https://github.com/acme/repo/pull/12',
    });
    expect(validateCustomFieldValue(def, 'javascript:alert(1)').ok).toBe(false);
    expect(validateCustomFieldValue(def, 'data:text/html,<script>').ok).toBe(false);
    expect(validateCustomFieldValue(def, 'not a url').ok).toBe(false);
  });

  it('normalizes dates and checkboxes', () => {
    const dateDef = makeDef('date', { name: 'Launch' });
    expect(validateCustomFieldValue(dateDef, '2026-12-31T10:00:00Z')).toEqual({
      ok: true,
      value: '2026-12-31',
    });
    expect(validateCustomFieldValue(dateDef, 'invalid-date').ok).toBe(false);

    const boolDef = makeDef('checkbox', { name: 'Security Reviewed' });
    expect(validateCustomFieldValue(boolDef, true)).toEqual({ ok: true, value: true });
    expect(validateCustomFieldValue(boolDef, false)).toEqual({ ok: true, value: null });
    expect(validateCustomFieldValue(boolDef, 'yes').ok).toBe(false);
  });

  it('formats concise Kanban card display pills', () => {
    const dd = makeDef('dropdown', {
      name: 'Severity',
      options: [{ id: 's1', label: 'Blocker', color: '#ef4444' }],
    });
    expect(formatCustomFieldDisplay(dd, 's1')).toEqual({
      label: 'Severity: Blocker',
      color: '#ef4444',
    });

    const urlDef = makeDef('url', { name: 'Spec' });
    expect(formatCustomFieldDisplay(urlDef, 'https://www.notion.so/boardly/spec')).toEqual({
      label: 'Spec: notion.so',
    });

    const boolDef = makeDef('checkbox', { name: 'QA Approved' });
    expect(formatCustomFieldDisplay(boolDef, true)).toEqual({ label: 'QA Approved' });
    expect(formatCustomFieldDisplay(boolDef, null)).toBeNull();
  });
});

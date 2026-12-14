import { z } from 'zod';

export const CustomFieldTypeValues = [
  'text',
  'number',
  'dropdown',
  'date',
  'checkbox',
  'url',
] as const;

export const CustomFieldTypeSchema = z.enum(CustomFieldTypeValues);
export type CustomFieldType = z.infer<typeof CustomFieldTypeSchema>;

export const CustomFieldOptionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(80).trim(),
  color: z.string().min(4).max(24).default('#6366f1'),
});

export type CustomFieldOption = z.infer<typeof CustomFieldOptionSchema>;
export type CustomFieldValue = string | number | boolean | null;

export interface CustomFieldDefinition {
  id: string;
  organizationId: string;
  boardId: string | null;
  name: string;
  type: CustomFieldType;
  options: CustomFieldOption[];
  showOnCard: boolean;
  position: number;
}

export const MAX_CUSTOM_FIELDS_PER_SCOPE = 30;
export const MAX_KANBAN_CUSTOM_FIELD_BADGES = 3;

export const CreateCustomFieldSchema = z.object({
  name: z.string().min(1).max(80).trim(),
  type: CustomFieldTypeSchema,
  scope: z.enum(['board', 'org']).optional().default('board'),
  showOnCard: z.boolean().optional().default(true),
  options: z
    .array(
      z.object({
        id: z.string().min(1).max(64).optional(),
        label: z.string().min(1).max(80).trim(),
        color: z.string().min(4).max(24).optional().default('#6366f1'),
      })
    )
    .max(50)
    .optional(),
});

export const UpdateCustomFieldSchema = z.object({
  name: z.string().min(1).max(80).trim().optional(),
  showOnCard: z.boolean().optional(),
  position: z.number().int().min(0).max(10_000).optional(),
  options: z
    .array(
      z.object({
        id: z.string().min(1).max(64).optional(),
        label: z.string().min(1).max(80).trim(),
        color: z.string().min(4).max(24).optional().default('#6366f1'),
      })
    )
    .max(50)
    .optional(),
});

/**
 * Validates and normalizes a single custom field value against its definition.
 * Returns `{ ok: true, value }` (null clears the field) or `{ ok: false, error }`.
 */
const HTTP_URL_RE = /^(https?):\/\/([a-z0-9.-]+|\[[0-9a-f:]+\])(?::\d{1,5})?(?:[/?#][^\s]*)?$/i;

export function validateCustomFieldValue(
  def: Pick<CustomFieldDefinition, 'name' | 'type' | 'options'>,
  raw: unknown
): { ok: true; value: CustomFieldValue } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }

  switch (def.type) {
    case 'text': {
      if (typeof raw !== 'string') {
        return { ok: false, error: `${def.name} must be text` };
      }
      const trimmed = raw.trim();
      if (trimmed.length === 0) return { ok: true, value: null };
      if (trimmed.length > 500) {
        return { ok: false, error: `${def.name} must be 500 characters or fewer` };
      }
      return { ok: true, value: trimmed };
    }

    case 'number': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
      if (!Number.isFinite(n)) {
        return { ok: false, error: `${def.name} must be a valid number` };
      }
      return { ok: true, value: n };
    }

    case 'checkbox': {
      if (typeof raw !== 'boolean') {
        return { ok: false, error: `${def.name} must be a boolean` };
      }
      return { ok: true, value: raw ? true : null };
    }

    case 'date': {
      if (typeof raw !== 'string') {
        return { ok: false, error: `${def.name} must be an ISO date string` };
      }
      const trimmed = raw.trim();
      if (!trimmed) return { ok: true, value: null };
      const parsed = Date.parse(trimmed);
      if (Number.isNaN(parsed)) {
        return { ok: false, error: `${def.name} must be a valid date` };
      }
      return { ok: true, value: trimmed.slice(0, 10) };
    }

    case 'dropdown': {
      if (typeof raw !== 'string') {
        return { ok: false, error: `${def.name} selection must be a valid option` };
      }
      const opt = def.options?.find((o) => o.id === raw);
      if (!opt) {
        return { ok: false, error: `Selected option does not exist on ${def.name}` };
      }
      return { ok: true, value: opt.id };
    }

    case 'url': {
      if (typeof raw !== 'string') {
        return { ok: false, error: `${def.name} must be a URL` };
      }
      const trimmed = raw.trim();
      if (!trimmed) return { ok: true, value: null };
      if (trimmed.length > 2048) {
        return { ok: false, error: `${def.name} URL is too long` };
      }
      if (/^https?:/i.test(trimmed) && !trimmed.includes('://')) {
        return { ok: false, error: `${def.name} must be a valid http(s) URL` };
      }
      const match = HTTP_URL_RE.exec(trimmed);
      if (!match) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:/i.test(trimmed)) {
          return { ok: false, error: `${def.name} URL must start with http:// or https://` };
        }
        return { ok: false, error: `${def.name} must be a valid http(s) URL` };
      }
      return { ok: true, value: trimmed };
    }
  }
}

export function formatCustomFieldDisplay(
  def: Pick<CustomFieldDefinition, 'name' | 'type' | 'options'>,
  value: CustomFieldValue | undefined
): { label: string; color?: string } | null {
  if (value === null || value === undefined || value === '') return null;
  if (def.type === 'checkbox') {
    return value === true ? { label: def.name } : null;
  }
  if (def.type === 'dropdown') {
    const opt = def.options?.find((o) => o.id === value);
    if (!opt) return null;
    return { label: `${def.name}: ${opt.label}`, color: opt.color };
  }
  if (def.type === 'url' && typeof value === 'string') {
    const match = HTTP_URL_RE.exec(value);
    const host = match?.[2] ? match[2].replace(/^www\./i, '') : value;
    return { label: `${def.name}: ${host}` };
  }
  return { label: `${def.name}: ${String(value)}` };
}

// Attribute schemas, derived from the registry descriptions (A-5).
import { z } from 'zod';
import { parseLineSet } from '../lineset';
import type { AttrDef, ElementDef } from './types';

export type RawAttrValue = string | number | boolean;
export type AttrValue = string | number | boolean;

function schemaFor(def: AttrDef): z.ZodType<AttrValue> {
  switch (def.type) {
    case 'flag':
      return z.preprocess(
        (v) => (v === 'true' ? true : v === 'false' ? false : v),
        z.boolean({ error: 'must be a flag: write the bare name, or true or false' }),
      );
    case 'integer': {
      let n = z.number({ error: 'must be a whole number' }).int({ error: 'must be a whole number' });
      if (def.min !== undefined) n = n.min(def.min, { error: `must be ${def.min} or more` });
      if (def.max !== undefined) n = n.max(def.max, { error: `must be ${def.max} or less` });
      return z.preprocess((v) => (typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? Number(v) : v), n);
    }
    case 'enum': {
      const values = def.values ?? [];
      return z.string().refine((v) => values.includes(v), { error: `must be one of: ${values.join(', ')}` });
    }
    case 'lines':
      return z.preprocess(
        (v) => (typeof v === 'number' ? String(v) : v),
        z.string({ error: 'must be a line set such as 12, 40-72, or 1-3,7' }).superRefine((v, ctx) => {
          const r = parseLineSet(v);
          if (!r.ok) ctx.addIssue({ code: 'custom', message: r.message });
        }),
      );
    case 'ratio':
      return z
        .string({ error: 'must be a ratio such as "2:1"' })
        .regex(/^\s*\d+(\.\d+)?(\s*:\s*\d+(\.\d+)?)+\s*$/, { error: 'must be a ratio such as "2:1" or "1:1:2"' });
    case 'id':
      return z
        .string({ error: 'must be text' })
        .regex(/^[A-Za-z][A-Za-z0-9_-]*$/, { error: 'must start with a letter and contain only letters, digits, "-", and "_"' });
    case 'path':
    case 'text':
      return z.preprocess(
        (v) => (typeof v === 'number' ? String(v) : v),
        z.string({ error: 'must be text' }).min(1, { error: 'must not be empty' }),
      );
  }
}

const cache = new Map<string, z.ZodType<Record<string, AttrValue>>>();

export function attributeSchema(el: ElementDef): z.ZodType<Record<string, AttrValue>> {
  let s = cache.get(el.name);
  if (!s) {
    const shape: Record<string, z.ZodType> = {};
    for (const [name, def] of Object.entries(el.attributes)) {
      shape[name] = def.required ? schemaFor(def) : schemaFor(def).optional();
    }
    s = z.strictObject(shape) as unknown as z.ZodType<Record<string, AttrValue>>;
    cache.set(el.name, s);
  }
  return s;
}

export interface AttrIssue {
  attribute?: string;
  message: string;
  kind: 'unknown' | 'missing' | 'invalid';
}

export type AttrCheck = { ok: true; values: Record<string, AttrValue> } | { ok: false; issues: AttrIssue[] };

/** Checks raw attribute values against the element schema. A bare flag has the value `true`. */
export function checkAttributes(el: ElementDef, raw: Record<string, RawAttrValue>): AttrCheck {
  const issues: AttrIssue[] = [];
  for (const name of Object.keys(raw)) {
    if (!(name in el.attributes)) issues.push({ attribute: name, kind: 'unknown', message: `Unknown attribute "${name}"` });
  }
  for (const [name, def] of Object.entries(el.attributes)) {
    if (def.required && !(name in raw)) {
      issues.push({ attribute: name, kind: 'missing', message: `Attribute "${name}" is required` });
    }
    if (raw[name] === true && def.type !== 'flag') {
      issues.push({ attribute: name, kind: 'invalid', message: `Attribute "${name}" needs a value: ${name}=…` });
    }
  }
  if (issues.length) return { ok: false, issues };
  const result = attributeSchema(el).safeParse(raw);
  if (result.success) return { ok: true, values: result.data };
  for (const issue of result.error.issues) {
    const attribute = typeof issue.path[0] === 'string' ? issue.path[0] : undefined;
    issues.push({
      attribute,
      kind: 'invalid',
      message: attribute ? `Attribute "${attribute}" ${issue.message}` : issue.message,
    });
  }
  return { ok: false, issues };
}

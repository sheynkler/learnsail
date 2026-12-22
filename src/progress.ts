import { z } from "zod";
import { languages, tabs } from "./model.ts";
const lang = z.enum(languages),
  id = z.string().regex(/^[a-z][a-z0-9-]*$/),
  date = z.iso.datetime();
export const result = z
  .strictObject({
    testId: id,
    testVersion: z.string().min(1).max(240),
    language: lang,
    correct: z.int().nonnegative(),
    total: z.int().positive().max(100000),
    attemptId: z
      .string()
      .regex(/^[\w-]{1,100}$/)
      .optional(),
  })
  .refine((a) => a.correct <= a.total);
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  language: lang.optional(),
  last: z.strictObject({ id, tab: z.enum(tabs) }).optional(),
  visited: z.array(id),
  completed: z.array(id),
  attempts: z.array(
    z
      .strictObject({
        id,
        date,
        score: result,
        percent: z.int().min(0).max(100),
      })
      .refine(
        (a) =>
          a.percent === Math.round((a.score.correct * 100) / a.score.total),
      ),
  ),
  positions: z.record(
    z.string().regex(/^[a-z0-9-]+:(ru|en|de)$/),
    z.number().nonnegative(),
  ),
  updatedAt: date.optional(),
});
export type State = z.infer<typeof schema>;
export const limit = 1024 * 1024;
export function decode(s: string) {
  if (new Blob([s]).size > limit) throw Error();
  const v = schema.parse(JSON.parse(s));
  for (const arr of [v.visited, v.completed])
    if (new Set(arr).size !== arr.length) throw Error();
  return v;
}
const key = "learnsail.v1";
const initial = (): State => ({
  schemaVersion: 1,
  visited: [],
  completed: [],
  positions: {},
  attempts: [],
});
export interface StorageAdapter {
  getItem(k: string): string | null;
  setItem(k: string, s: string): void;
  removeItem(k: string): void;
}
export class Progress {
  data = initial();
  warning = false;
  adapter?: StorageAdapter;
  constructor(adapter?: StorageAdapter) {
    try {
      this.adapter = adapter ?? window.localStorage;
      const s = this.adapter.getItem(key);
      if (s !== null) this.data = decode(s);
    } catch {
      this.warning = true;
    }
  }
  export() {
    return JSON.stringify(this.data);
  }
  save() {
    this.data.updatedAt = new Date().toISOString();
    try {
      const s = this.export();
      if (new Blob([s]).size > limit) throw Error();
      this.adapter?.setItem(key, s);
    } catch {
      this.warning = true;
    }
  }
  import(s: string) {
    this.data = decode(s);
    this.save();
  }
  clear() {
    this.data = initial();
    try {
      this.adapter?.removeItem(key);
    } catch {
      this.warning = true;
    }
  }
}

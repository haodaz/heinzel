// A stand-in for the Supabase client: every query chain resolves to a queued result.
import { vi } from "vitest";

export interface QueryResult {
  data?: unknown;
  error?: { message: string; code?: string } | null;
}

export interface QueryCall {
  table: string;
  method: string;
  args: unknown[];
}

export function createFakeSupabase(results: Record<string, QueryResult[]> = {}) {
  const calls: QueryCall[] = [];
  const bucket = {
    list: vi.fn(),
    createSignedUploadUrl: vi.fn(),
    createSignedUrl: vi.fn(),
  };

  // Each chained call returns a real Promise of the result, extended with the query methods.
  function chain(table: string, result: QueryResult): unknown {
    const promise = Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
    return new Proxy(promise, {
      get(target, prop) {
        if (typeof prop === "symbol" || prop in target) {
          const value: unknown = Reflect.get(target, prop);
          return typeof value === "function" ? value.bind(target) : value;
        }
        return (...args: unknown[]) => {
          calls.push({ table, method: prop, args });
          return chain(table, result);
        };
      },
    });
  }

  const client = {
    from: vi.fn((table: string) => {
      const result = results[table]?.shift();
      if (result === undefined) {
        throw new Error(`no fake result queued for table ${table}`);
      }
      return chain(table, result);
    }),
    storage: { from: vi.fn(() => bucket) },
  };

  return {
    client,
    bucket,
    calls,
    callsTo: (table: string, method: string) => calls.filter((c) => c.table === table && c.method === method),
  };
}

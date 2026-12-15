// @vitest-environment node
// readAll() must return every row across pages, and refuse to return a partial list.
import { describe, expect, it } from "vitest";
import { readAll, snapshot } from "../../scripts/snapshot.mjs";

type Reply = { data: unknown[] | null; error: { code?: string; message: string } | null; count?: number | null };

/** A fake query that serves `rows` in pages of at most `cap`, like a capped server. */
function fake(rows: { id: number }[], cap: number, override: Partial<Reply> = {}) {
  const calls: [number, number][] = [];
  const query = () => ({
    order: () => ({
      range: async (from: number, to: number): Promise<Reply> => {
        calls.push([from, to]);
        return { data: rows.slice(from, Math.min(to + 1, from + cap)), error: null, count: rows.length, ...override };
      },
    }),
  });
  return { query, calls };
}
const make = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

describe("readAll", () => {
  it.each([[1234, 500], [1234, 100], [1000, 500], [501, 500], [500, 500], [0, 500]])(
    "reads all %i rows when the server returns at most %i at a time", async (total, cap) => {
      const rows = make(total);
      const { query } = fake(rows, cap);
      const got = await readAll(query, "id");
      expect(got).toHaveLength(total);
      expect(got).toEqual(rows); // complete, in order, no repeats
    });

  it("asks for consecutive ranges", async () => {
    const { query, calls } = fake(make(1234), 500);
    await readAll(query, "id");
    expect(calls).toEqual([[0, 499], [500, 999], [1000, 1499]]);
  });

  it("fails when the server gives no count, instead of guessing", async () => {
    for (const count of [undefined, null]) {
      await expect(readAll(fake(make(10), 500, { count }).query, "id")).rejects.toThrow("did not report a row count");
    }
  });

  it("fails on an error from the server", async () => {
    const { query } = fake(make(10), 500, { data: null, error: { code: "42501", message: "denied" } });
    await expect(readAll(query, "id")).rejects.toThrow("42501 denied");
  });

  it("fails rather than looping when rows disappear mid-read", async () => {
    const { query } = fake([], 500, { count: 5 });
    await expect(readAll(query, "id")).rejects.toThrow("changed while being read");
  });
});

describe("snapshot", () => {
  it("includes audit events and fails if any table cannot be read completely", async () => {
    const tables: string[] = [];
    const client = { from: (table: string) => { tables.push(table); return { select: () => fake(make(3), 500).query() }; } };
    const parsed = JSON.parse(await snapshot(client));
    expect(tables).toEqual(["companies", "company_memberships", "subcontractors", "documents", "document_files", "audit_events"]);
    expect(Object.keys(parsed)).toContain("audit_events");

    const noCount = { from: () => ({ select: () => fake(make(3), 500, { count: null }).query() }) };
    await expect(snapshot(noCount)).rejects.toThrow("did not report a row count");
  });
});

// @vitest-environment jsdom
// The customer journey against the real migrations (see db-client.ts). All data invented.
import { PGlite } from "@electric-sql/pglite";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase } from "../../supabase/tests/database";
import App from "../App";
import { AuthProvider } from "../auth";
import { listDocuments } from "../data";
import { dbClient } from "./db-client";

const userA = "aaaaaaaa-0000-4000-8000-000000000001";
const userB = "bbbbbbbb-0000-4000-8000-000000000001";
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
  for (const [user, name] of [[userA, "Company A Test"], [userB, "Company B Test"]]) {
    await db.query("insert into auth.users values ($1, 'dummy@example.com', now())", [user]);
    await as(db, user, "select create_company($1)", [name]);
  }
});
afterAll(() => db.close());
afterEach(cleanup);

function open(path: string, userId = userA) {
  render(
    <AuthProvider client={dbClient(db, userId)}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

const heading = (name: string) => screen.findByRole("heading", { name });
const card = (name: string) => screen.findByRole("link", { name });
/** A date this many days from today in London, as YYYY-MM-DD. */
const inDays = (days: number) => {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  return new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
};

async function addDocument(user: ReturnType<typeof userEvent.setup>, title: string, expiry: string) {
  await user.click(await screen.findByRole("link", { name: "Add document record" }));
  await user.selectOptions(await screen.findByLabelText("Subcontractor"), "Dummy Roofing");
  await user.selectOptions(screen.getByLabelText("Category"), "public_liability");
  await user.type(screen.getByLabelText("Title"), title);
  if (expiry) await user.type(screen.getByLabelText(/^Expiry date/), expiry);
  await user.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("link", { name: title });
}

// These steps build on each other, in order.
describe("customer journey", () => {
  it("starts with an empty dashboard", async () => {
    open("/");
    expect(await card("Subcontractors: 0")).toBeTruthy();
    expect(screen.getByText("Start by adding your first subcontractor.")).toBeTruthy();
  });

  it("adds and edits a subcontractor", async () => {
    const user = open("/subcontractors");
    await user.click(await screen.findByRole("link", { name: "Add subcontractor" }));
    await user.type(await screen.findByLabelText("Name"), "Dummy Roofng");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(await screen.findByRole("link", { name: "Dummy Roofng" }));
    const name = await screen.findByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Dummy Roofing");
    await user.type(screen.getByLabelText(/^Trade/), "Roofer");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("link", { name: "Dummy Roofing" })).toBeTruthy();
    expect(screen.getByText("Roofer")).toBeTruthy();
  });

  it("adds document records and shows correct statistics", async () => {
    const user = open("/documents");
    await addDocument(user, "Old policy", inDays(-1));
    await addDocument(user, "Ending policy", inDays(10));
    await addDocument(user, "Current policy", inDays(200));
    await addDocument(user, "Open card", "");
    cleanup();

    open("/");
    for (const name of ["Subcontractors: 1", "Documents: 4", "Valid: 1", "Expiring: 1", "Expired: 1", "No expiry date: 1"]) {
      expect(await card(name)).toBeTruthy();
    }
    const attention = screen.getByRole("table");
    expect(within(attention).getByText("Old policy")).toBeTruthy();
    expect(within(attention).getByText("Ending policy")).toBeTruthy();
    expect(within(attention).queryByText("Current policy")).toBeNull();
  });

  it("filters by status and search", async () => {
    const user = open("/");
    await user.click(await card("Expired: 1"));
    expect(await screen.findByRole("link", { name: "Old policy" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Current policy" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await user.type(screen.getByLabelText("Search"), "current");
    expect(screen.getByRole("link", { name: "Current policy" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Old policy" })).toBeNull();
  });

  it("recalculates status when a date is edited", async () => {
    const user = open("/documents");
    await user.click(await screen.findByRole("link", { name: "Old policy" }));
    const expiry = await screen.findByLabelText(/^Expiry date/);
    await user.clear(expiry);
    await user.type(expiry, inDays(90));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("link", { name: "Old policy" });
    cleanup();
    open("/");
    expect(await card("Valid: 2")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Expired: 0" })).toBeTruthy();
  });

  it("refuses an expiry date before the issue date", async () => {
    const user = open("/documents/new");
    await user.selectOptions(await screen.findByLabelText("Subcontractor"), "Dummy Roofing");
    await user.selectOptions(screen.getByLabelText("Category"), "cis");
    await user.type(screen.getByLabelText("Title"), "Backwards");
    await user.type(screen.getByLabelText(/^Issue date/), inDays(5));
    await user.type(screen.getByLabelText(/^Expiry date/), inDays(1));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toContain("before the issue date");
  });

  it("archives and restores a document", async () => {
    const user = open("/documents");
    await user.click(await screen.findByRole("button", { name: "Archive Open card" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Open card" })).toBeNull());
    await user.click(screen.getByLabelText("Show archived"));
    await user.click(await screen.findByRole("button", { name: "Restore Open card" }));
    await user.click(screen.getByLabelText("Show archived"));
    expect(await screen.findByRole("link", { name: "Open card" })).toBeTruthy();
  });

  it("leaves an archived subcontractor and its documents out of the totals", async () => {
    const user = open("/subcontractors");
    await user.click(await screen.findByRole("button", { name: "Archive Dummy Roofing" }));
    await screen.findByText("No subcontractors to show.");
    cleanup();
    open("/");
    expect(await card("Subcontractors: 0")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Documents: 0" })).toBeTruthy();
    cleanup();

    const again = open("/subcontractors");
    await again.click(await screen.findByLabelText("Show archived"));
    await again.click(await screen.findByRole("button", { name: "Restore Dummy Roofing" }));
    await screen.findByText("No subcontractors to show.");
    cleanup();
    open("/");
    expect(await card("Documents: 4")).toBeTruthy();
  });
});

describe("another company, through the same screens", () => {
  it("sees none of Company A's records", async () => {
    open("/", userB);
    expect(await card("Subcontractors: 0")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Documents: 0" })).toBeTruthy();
  });

  it("cannot open or change them by address", async () => {
    const sub = (await db.query<{ id: string }>("select id from subcontractors")).rows[0].id;
    const doc = (await db.query<{ id: string }>("select id from documents limit 1")).rows[0].id;
    open(`/subcontractors/${sub}`, userB);
    expect(await screen.findByText("Subcontractor not found.")).toBeTruthy();
    cleanup();
    open(`/documents/${doc}`, userB);
    expect(await screen.findByText("Document not found.")).toBeTruthy();
    expect(await heading("Edit document record")).toBeTruthy();
  });
});

describe("large lists", () => {
  it("counts every record even when the server returns small pages", async () => {
    await db.exec(`insert into documents (company_id, subcontractor_id, category, title)
      select company_id, id, 'other', 'Bulk ' || n from subcontractors, generate_series(1, 30) n`);
    expect(await listDocuments(dbClient(db, userA, 7))).toHaveLength(34);
  });
});

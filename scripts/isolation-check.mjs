// Company A versus Company B, against a REAL Supabase DEVELOPMENT project.
// Uses only the publishable key and two test users' own logins. Passwords are
// typed when asked and are never stored or printed. It never deletes anything
// on purpose, and never applies migrations. Run with: npm run test:live
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const PREFIX = "ISOLATION TEST";
class Stop extends Error {}

// ---------- input ----------
let muted = false;
const output = new Writable({
  write(chunk, _enc, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
const lines = rl[Symbol.asyncIterator]();

async function ask(question, { hidden = false } = {}) {
  process.stdout.write(question);
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden) process.stdout.write("\n");
  if (done) throw new Stop("Input ended early.");
  return value.trim();
}
rl.on("SIGINT", () => {
  console.log("\nStopped. If you suspended Company A, run the reactivate SQL shown above.");
  process.exit(130);
});

// ---------- results ----------
const results = { pass: 0, fail: 0 };
function check(name, ok, detail = "") {
  results[ok ? "pass" : "fail"]++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
}
const describe = ({ data, error, status }) =>
  error ? `error ${error.code ?? status}: ${error.message}` : `succeeded, ${Array.isArray(data) ? data.length : 0} row(s)`;

// A refusal only counts if it is the RIGHT refusal: a typo or a missing table must not pass.
async function refused(name, request, code = "42501") {
  const r = await request;
  check(name, r.error?.code === code, describe(r));
}
async function empty(name, request) {
  const r = await request;
  check(name, !r.error && (r.data?.length ?? 0) === 0, describe(r));
}
async function rows(request) {
  const { data, error } = await request;
  if (error) throw new Stop(`Unexpected error ${error.code}: ${error.message}`);
  return data;
}

// ---------- setup ----------
function settings() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    throw new Stop("Could not read .env.local. Run this from the SubContractIQ folder.");
  }
  const url = process.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Stop("Both settings in .env.local must be filled in.");
  if (!key.startsWith("sb_publishable_")) {
    throw new Stop("The key in .env.local is not a publishable key (sb_publishable_...). Never use a secret key.");
  }
  const { protocol, hostname } = new URL(url);
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  if (!local && (protocol !== "https:" || !hostname.endsWith(".supabase.co"))) {
    throw new Stop("The URL in .env.local is not a Supabase project address.");
  }
  return { url, key, ref: hostname.split(".")[0] };
}

const newClient = ({ url, key }) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function signIn(config, label) {
  const client = newClient(config);
  const email = await ask(`Test account ${label} email: `);
  const password = await ask(`Test account ${label} password (hidden): `, { hidden: true });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Stop(`Account ${label} could not sign in: ${error.message}`);
  console.log(`Account ${label} signed in.`);
  return { label, client, userId: data.user.id };
}

async function requireMigrations(user) {
  for (const table of ["companies", "company_memberships", "subcontractors", "documents",
    "document_files", "audit_events", "document_overview"]) {
    const { error } = await user.client.from(table).select("*").limit(1);
    if (["PGRST205", "PGRST202", "42P01"].includes(error?.code)) {
      throw new Stop(`Table "${table}" does not exist: the migrations have not been applied yet.\n` +
        "Your settings and both logins work. Apply the migrations, then run this again.");
    }
    if (error) throw new Stop(`Could not read ${table}: ${error.code} ${error.message}`);
  }
}

/** Finds this account's test company and records, creating them on the first run. */
async function fixtures(user) {
  const { client, label } = user;
  let [account] = await rows(client.rpc("my_account"));
  if (!account) {
    await rows(client.rpc("create_company", { company_name: `${PREFIX} Company ${label}` }));
    [account] = await rows(client.rpc("my_account"));
  }
  if (!account.company_name.startsWith(PREFIX)) {
    throw new Stop(`Account ${label} belongs to a company that is not a test company. Use a new account.`);
  }
  if (account.company_status === "suspended") {
    throw new Stop(`Company ${label} is still suspended from an earlier run. In the SQL Editor run:\n` +
      `update public.companies set status = 'active' where id = '${account.company_id}';`);
  }
  if (account.role !== "owner") throw new Stop(`Account ${label} must be the owner of its test company.`);
  const company = account.company_id;

  const findOrAdd = async (table, column, value, extra) => {
    const find = () => client.from(table).select("*").eq("company_id", company).eq(column, value).limit(1);
    let [row] = await rows(find());
    if (!row) {
      await rows(client.from(table).insert({ company_id: company, [column]: value, ...extra }));
      [row] = await rows(find());
    }
    return row;
  };
  const sub = await findOrAdd("subcontractors", "name", `${PREFIX} Subcontractor ${label}`, {});
  if (sub.archived_at) await rows(client.from("subcontractors").update({ archived_at: null }).eq("id", sub.id));
  const doc = await findOrAdd("documents", "title", `${PREFIX} Document ${label}`,
    { subcontractor_id: sub.id, category: "other", expiry_date: "2000-01-01" });
  return { ...user, company, sub: sub.id, doc: doc.id };
}

/** Everything a company owns, as its owner sees it: used to prove nothing changed. */
async function snapshot(owner) {
  const all = {};
  for (const table of ["companies", "company_memberships", "subcontractors", "documents", "document_files"]) {
    all[table] = await rows(owner.client.from(table).select("*").order(table === "company_memberships" ? "user_id" : "id"));
  }
  return JSON.stringify(all);
}

// ---------- the checks ----------
const TABLES = ["companies", "company_memberships", "subcontractors", "documents",
  "document_files", "audit_events", "document_overview"];
const companyColumn = (table) => (table === "companies" ? "id" : "company_id");

async function isolation(me, other) {
  console.log(`\n--- Company ${me.label} trying to reach Company ${other.label} ---`);
  const db = me.client;
  const before = await snapshot(other);

  for (const table of TABLES) {
    const column = companyColumn(table);
    const all = await rows(db.from(table).select(column));
    check(`${table}: sees own rows only`, all.length > 0 && all.every((r) => r[column] === me.company),
      `${all.length} row(s)`);
    await empty(`${table}: direct request for ${other.label}'s rows returns nothing`,
      db.from(table).select("*").eq(column, other.company));
  }
  await empty("subcontractor by its ID", db.from("subcontractors").select("*").eq("id", other.sub));
  await empty("document by its ID", db.from("documents").select("*").eq("id", other.doc));
  await empty("document overview by ID", db.from("document_overview").select("*").eq("id", other.doc));

  // No .select() on attacks: asking for the row back could hide a broken write rule.
  await refused("insert a subcontractor into the other company",
    db.from("subcontractors").insert({ company_id: other.company, name: `${PREFIX} intrusion` }));
  await refused("insert a document into the other company",
    db.from("documents").insert({ company_id: other.company, subcontractor_id: other.sub, category: "other", title: `${PREFIX} intrusion` }));
  await refused("own document linked to the other company's subcontractor",
    db.from("documents").insert({ company_id: me.company, subcontractor_id: other.sub, category: "other", title: `${PREFIX} intrusion` }), "23503");
  await refused("move own document to the other company's subcontractor",
    db.from("documents").update({ subcontractor_id: other.sub }).eq("id", me.doc), "23503");
  await refused("move own subcontractor to the other company",
    db.from("subcontractors").update({ company_id: other.company }).eq("id", me.sub));
  await refused("move own document to the other company",
    db.from("documents").update({ company_id: other.company }).eq("id", me.doc));

  // These are silently ignored by Row Level Security; the snapshot below proves it.
  for (const [table, id, change] of [
    ["companies", other.company, { name: `${PREFIX} tampered` }],
    ["subcontractors", other.sub, { name: `${PREFIX} tampered` }],
    ["subcontractors", other.sub, { archived_at: new Date().toISOString() }],
    ["documents", other.doc, { title: `${PREFIX} tampered` }],
    ["documents", other.doc, { archived_at: new Date().toISOString() }],
  ]) {
    await empty(`update the other company's ${table} (${Object.keys(change)[0]}) changes nothing`,
      db.from(table).update(change).eq("id", id).select("id"));
  }

  for (const [table, column, value] of [
    ["companies", "id", other.company], ["company_memberships", "company_id", other.company],
    ["subcontractors", "id", other.sub], ["documents", "id", other.doc],
    ["document_files", "company_id", other.company], ["audit_events", "company_id", other.company],
  ]) {
    await refused(`delete from ${table} is refused`, db.from(table).delete().eq(column, value));
  }

  await refused("join the other company",
    db.from("company_memberships").insert({ company_id: other.company, user_id: me.userId, role: "owner" }));
  await refused("change a role", db.from("company_memberships").update({ role: "member" }).eq("company_id", me.company));
  await refused("change own company status", db.from("companies").update({ status: "suspended" }).eq("id", me.company));
  await refused("create a second company", db.rpc("create_company", { company_name: `${PREFIX} second` }), "23505");
  await refused("write an audit entry",
    db.from("audit_events").insert({ company_id: me.company, action: "created", entity: "x", entity_id: me.company }));
  await refused("mark a file as scanned",
    db.from("document_files").update({ scan_status: "clean" }).eq("company_id", me.company));

  check(`Company ${other.label}'s records are unchanged`, (await snapshot(other)) === before);
}

async function storage(client, who, company) {
  const bucket = client.storage.from("company-documents");
  const { error } = await bucket.upload(`${company}/isolation-test.pdf`, new Blob(["%PDF dummy"]),
    { contentType: "application/pdf" });
  check(`storage: ${who} cannot upload`, /row-level security/i.test(error?.message ?? ""),
    error?.message ?? "the upload SUCCEEDED");
  const list = await bucket.list(company);
  check(`storage: ${who} sees no files`, (list.data?.length ?? 0) === 0, `${list.data?.length} item(s)`);
}

async function anonymous(config, target) {
  console.log("\n--- Visitor who is not signed in ---");
  const anon = newClient(config);
  for (const table of TABLES) await refused(`${table}: cannot read`, anon.from(table).select("*"));
  await refused("cannot insert", anon.from("subcontractors").insert({ company_id: target.company, name: `${PREFIX} anon` }));
  await refused("cannot update", anon.from("documents").update({ title: `${PREFIX} anon` }).eq("id", target.doc));
  await refused("cannot delete", anon.from("documents").delete().eq("id", target.doc));
  await refused("cannot create a company", anon.rpc("create_company", { company_name: `${PREFIX} anon` }));
  await refused("cannot call my_account", anon.rpc("my_account"));
  await storage(anon, "a visitor", target.company);
}

/** File details are written by a server only, so the owner adds two dummy rows once. */
async function fileRows(A, B) {
  const have = async (c) => (await rows(c.client.from("document_files").select("id"))).length > 0;
  if ((await have(A)) && (await have(B))) return;
  console.log("\nONE-OFF STEP. No file is uploaded: this adds two rows of dummy file details.");
  console.log("In the DEVELOPMENT project's SQL Editor, paste and run:\n");
  console.log("insert into public.document_files (company_id, document_id, storage_path, original_filename, mime_type, size_bytes) values");
  console.log([A, B].map((c) => `  ('${c.company}', '${c.doc}', '${c.company}/isolation-test-dummy.pdf', 'dummy.pdf', 'application/pdf', 100)`).join(",\n"));
  console.log("on conflict (storage_path) do nothing;\n");
  await ask("Press Enter when it has run: ");
  if (!(await have(A)) || !(await have(B))) throw new Stop("The dummy file rows are not there. Run the SQL above, then retry.");
}

async function suspension(A, B) {
  const sql = (status) => `update public.companies set status = '${status}' where id = '${A.company}';`;
  console.log("\n--- Suspended company ---\nIn the SQL Editor, paste and run:\n");
  console.log(`  ${sql("suspended")}\n`);
  if ((await ask("Press Enter when it has run (or type skip): ")).toLowerCase() === "skip") {
    check("suspended company checks", false, "skipped");
    return;
  }
  console.log(`\nWhen these checks finish, reactivate with:\n  ${sql("active")}\n`);
  const [account] = await rows(A.client.rpc("my_account"));
  check("Company A is told it is suspended", account?.company_status === "suspended", account?.company_status);
  if (account?.company_status === "suspended") {
    for (const table of TABLES) await empty(`suspended: ${table} shows nothing`, A.client.from(table).select("*"));
    await refused("suspended: cannot insert a subcontractor",
      A.client.from("subcontractors").insert({ company_id: A.company, name: `${PREFIX} while suspended` }));
    await refused("suspended: cannot insert a document",
      A.client.from("documents").insert({ company_id: A.company, subcontractor_id: A.sub, category: "other", title: `${PREFIX} while suspended` }));
    for (const [table, id, change] of [["companies", A.company, { name: `${PREFIX} while suspended` }],
      ["subcontractors", A.sub, { phone: "000" }], ["documents", A.doc, { reference: "while suspended" }]]) {
      await empty(`suspended: cannot update ${table}`, A.client.from(table).update(change).eq("id", id).select("id"));
    }
    await storage(A.client, "a suspended company", A.company);
    check("suspended: Company B still works", (await rows(B.client.from("documents").select("id"))).length > 0);
  }
  await ask(`Now run the reactivate SQL:\n  ${sql("active")}\nthen press Enter: `);
  const [after] = await rows(A.client.rpc("my_account"));
  check("Company A is active again", after?.company_status === "active", "run the reactivate SQL");
}

async function main() {
  const config = settings();
  console.log(`\nThis will create and test invented records in Supabase project: ${config.ref}`);
  console.log("Use your DEVELOPMENT project only.");
  if ((await ask("Type the project ref shown above to continue: ")) !== config.ref) {
    throw new Stop("That did not match. Nothing was done.");
  }
  const userA = await signIn(config, "A");
  const userB = await signIn(config, "B");
  if (userA.userId === userB.userId) throw new Stop("A and B must be two different accounts.");

  await requireMigrations(userA);
  const A = await fixtures(userA);
  const B = await fixtures(userB);
  if (A.company === B.company) throw new Stop("The two accounts must belong to different companies.");
  await fileRows(A, B);

  await isolation(A, B);
  await isolation(B, A);
  console.log("\n--- Private storage ---");
  await storage(A.client, "Company A (other company's folder)", B.company);
  await storage(A.client, "Company A (own folder)", A.company);
  await anonymous(config, B);
  await suspension(A, B);

  console.log(`\n${results.pass} passed, ${results.fail} failed.`);
  console.log(results.fail === 0 ? "ISOLATION CHECK PASSED" : "ISOLATION CHECK FAILED. Do not add any real data.");
}

try {
  await main();
  process.exitCode = results.fail === 0 ? 0 : 1;
} catch (error) {
  console.log(`\nSTOPPED: ${error instanceof Stop ? error.message : `unexpected problem: ${error.message}`}`);
  process.exitCode = 2;
} finally {
  rl.close();
}

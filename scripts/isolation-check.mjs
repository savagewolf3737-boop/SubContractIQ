// Company A versus Company B, against a REAL Supabase DEVELOPMENT project.
// Uses only the publishable key and two test users' own logins. Passwords are
// typed when asked and are never stored or printed. Run with: npm run test:live
//
// Safety rules:
//  - only signs in addresses ending @example.com (a reserved, never-real domain);
//  - checks BOTH accounts before writing anything, and stops if either company
//    holds anything that is not labelled ISOLATION TEST;
//  - every run creates its own subcontractor and document to test against;
//  - delete tests name an ID that cannot exist, so no row can ever be deleted;
//  - writes aimed at the other company only resend the current values;
//  - the only attempts to change a value move this run's own records between the two test companies;
//  - never writes a file to storage, and never applies migrations.
// Full list of records created or changed: docs/ISOLATION-CHECK.md
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const PREFIX = "ISOLATION TEST";
const TEST_DOMAIN = "@example.com";
const RUN = `run ${randomBytes(4).toString("hex")}`; // labels everything this run creates
// Never issued by the database. Permission is checked before rows are looked for,
// so a delete or forbidden update aimed here proves refusal without touching data.
const NOBODY = "00000000-0000-0000-0000-000000000000";
const NO_AUDIT_ID = -1; // audit ids are positive numbers
const dummyPath = (company) => `${company}/isolation-test-dummy.pdf`;
const RECOVERY_FILE = "isolation-check-reactivate.sql";
let reactivateSql = null; // set while Company A may be suspended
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
function warnIfSuspended() {
  if (!reactivateSql) return;
  console.log("\n!! Company A (a test company) may still be SUSPENDED. In the SQL Editor run:");
  console.log(`\n  ${reactivateSql}\n`);
  console.log(`This is also saved in ${RECOVERY_FILE} in your project folder.`);
}
function interrupted() {
  console.log("\nStopped.");
  warnIfSuspended();
  process.exit(130);
}
rl.on("SIGINT", interrupted);
process.on("SIGINT", interrupted);

// ---------- results ----------
const results = { pass: 0, fail: 0 };
function check(name, ok, detail = "") {
  results[ok ? "pass" : "fail"]++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
}
const describe = ({ data, error, status }) =>
  error ? `error ${error.code ?? status}: ${error.message}` : `succeeded, ${Array.isArray(data) ? data.length : 0} row(s)`;

// A refusal only counts if it is the RIGHT refusal: right code AND right wording.
// A missing table, a network error or an unrelated failure is a FAIL.
const noGrant = (table) => ["42501", new RegExp(`permission denied for (table|view) ${table}\\b`)];
const byRls = (table) => ["42501", new RegExp(`row-level security policy for table "${table}"`)];
const noFunction = (name) => ["42501", new RegExp(`permission denied for function ${name}\\b`)];
const otherCompanyLink = ["23503", /documents_company_id_subcontractor_id_fkey/];

async function refused(name, request, [code, message]) {
  const r = await request;
  check(name, r.error?.code === code && message.test(r.error.message), describe(r));
}
async function empty(name, request) {
  const r = await request;
  check(name, !r.error && Array.isArray(r.data) && r.data.length === 0, describe(r));
}
/** Positive control: proves the same request works when it is allowed. */
async function works(name, request) {
  const r = await request;
  check(name, !r.error && r.data?.length === 1, describe(r));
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
  if (!email.toLowerCase().endsWith(TEST_DOMAIN)) {
    throw new Stop(`For safety, test accounts must end ${TEST_DOMAIN}. Nothing was changed.`);
  }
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

const sqlString = (value) => `'${String(value).replaceAll("'", "''")}'`;
const statusSql = (company, status) =>
  `update public.companies set status = '${status}' where id = ${sqlString(company)} and name like '${PREFIX}%';`;

/** Read-only. Refuses any account whose company is not purely a test company. */
async function inspect(user) {
  const { client, label } = user;
  const [account] = await rows(client.rpc("my_account"));
  if (!account) return;
  const refuse = (why) => new Stop(`Account ${label} ${why}. Nothing was changed. Use a new test account.`);
  if (!account.company_name.startsWith(PREFIX)) throw refuse("belongs to a company that is not a test company");
  if (account.company_status === "suspended") {
    throw new Stop(`Test company ${label} is still suspended from an earlier run. In the SQL Editor run:\n\n` +
      `  ${statusSql(account.company_id, "active")}\n\nThen run this again.`);
  }
  if (account.role !== "owner") throw refuse("is not the owner of its test company");
  for (const [table, column] of [["subcontractors", "name"], ["documents", "title"]]) {
    const found = await rows(client.from(table).select(column).eq("company_id", account.company_id));
    if (!found.every((row) => row[column].startsWith(PREFIX))) throw refuse(`has ${table} that are not test records`);
  }
  const files = await rows(client.from("document_files").select("storage_path").eq("company_id", account.company_id));
  if (!files.every((row) => row.storage_path === dummyPath(account.company_id))) {
    throw refuse("has file records that are not the test dummy");
  }
}

/** Creates this run's own subcontractor and document, in the account's test company. */
async function fixtures(user) {
  const { client, label } = user;
  let [account] = await rows(client.rpc("my_account"));
  if (!account) {
    await rows(client.rpc("create_company", { company_name: `${PREFIX} Company ${label}` }));
    [account] = await rows(client.rpc("my_account"));
  }
  const company = account.company_id;
  const subName = `${PREFIX} Subcontractor ${label} ${RUN}`;
  const docTitle = `${PREFIX} Document ${label} ${RUN}`;

  const create = async (table, column, value, extra) => {
    await rows(client.from(table).insert({ company_id: company, [column]: value, ...extra }));
    const made = await rows(client.from(table).select("id").eq("company_id", company).eq(column, value));
    if (made.length !== 1) throw new Stop(`Could not identify the ${table} row just created. No destructive tests were run.`);
    return made[0].id;
  };
  const sub = await create("subcontractors", "name", subName, {});
  const doc = await create("documents", "title", docTitle, { subcontractor_id: sub, category: "other", expiry_date: "2000-01-01" });
  return { ...user, company, companyName: account.company_name, sub, subName, doc, docTitle };
}

/** Last gate before any attack: every row to be targeted must be exactly what this run expects. */
async function verifyFixtures(c) {
  const stop = () => new Stop(`Could not positively identify the test records of account ${c.label}. No destructive tests were run.`);
  const [account] = await rows(c.client.rpc("my_account"));
  if (account?.company_id !== c.company || !account.company_name.startsWith(PREFIX)) throw stop();
  const subs = await rows(c.client.from("subcontractors").select("name").match({ id: c.sub, company_id: c.company }));
  const docs = await rows(c.client.from("documents").select("title, subcontractor_id").match({ id: c.doc, company_id: c.company }));
  if (subs.length !== 1 || subs[0].name !== c.subName) throw stop();
  if (docs.length !== 1 || docs[0].title !== c.docTitle || docs[0].subcontractor_id !== c.sub) throw stop();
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
  const theirFiles = await rows(other.client.from("document_files").select("id").eq("storage_path", dummyPath(other.company)));
  const theirAudit = await rows(other.client.from("audit_events").select("id").eq("entity_id", other.doc));
  check("there is something to protect (file details and audit entries exist)",
    theirFiles.length === 1 && theirAudit.length > 0);

  // Positive controls: these updates succeed on own records, so "nothing changed" below means something.
  await works("own company can be updated",
    db.from("companies").update({ name: me.companyName }).eq("id", me.company).select("id"));
  await works("own subcontractor can be updated",
    db.from("subcontractors").update({ name: me.subName }).eq("id", me.sub).select("id"));
  await works("own document can be updated",
    db.from("documents").update({ title: me.docTitle }).eq("id", me.doc).select("id"));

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
    db.from("subcontractors").insert({ company_id: other.company, name: `${PREFIX} intrusion ${RUN}` }), byRls("subcontractors"));
  await refused("insert a document into the other company",
    db.from("documents").insert({ company_id: other.company, subcontractor_id: other.sub, category: "other", title: `${PREFIX} intrusion ${RUN}` }), byRls("documents"));
  await refused("own document linked to the other company's subcontractor",
    db.from("documents").insert({ company_id: me.company, subcontractor_id: other.sub, category: "other", title: `${PREFIX} intrusion ${RUN}` }), otherCompanyLink);
  await refused("move own document to the other company's subcontractor",
    db.from("documents").update({ subcontractor_id: other.sub }).eq("id", me.doc), otherCompanyLink);
  // Real records, checked again immediately before. The refusal comes from the column
  // permission (no right to change company_id), which applies before Row Level Security.
  await verifyFixtures(me);
  for (const [what, table, id] of [["subcontractor", "subcontractors", me.sub], ["document", "documents", me.doc]]) {
    await refused(`move own ${what} to the other company`,
      db.from(table).update({ company_id: other.company }).match({ id, company_id: me.company }), noGrant(table));
    const kept = await rows(db.from(table).select("company_id").eq("id", id));
    const stayed = kept.length === 1 && kept[0].company_id === me.company;
    check(`the ${what} still belongs to Company ${me.label}`, stayed);
    if (!stayed) throw new Stop(`A test ${what} changed company. Security is broken: stopping now.`);
  }

  // Row Level Security ignores these silently. They resend the CURRENT values, so even a
  // broken rule could not alter content; the snapshot below would still show the write.
  for (const [table, id, change] of [
    ["companies", other.company, { name: other.companyName }],
    ["subcontractors", other.sub, { name: other.subName }],
    ["subcontractors", other.sub, { archived_at: null }],
    ["documents", other.doc, { title: other.docTitle }],
    ["documents", other.doc, { archived_at: null }],
  ]) {
    await empty(`update the other company's ${table} (${Object.keys(change)[0]}) is ignored`,
      db.from(table).update(change).eq("id", id).select("id"));
  }

  // No row can match these filters. Success (even of 0 rows) means delete is permitted: FAIL.
  for (const [table, filter] of [
    ["companies", { id: NOBODY }],
    ["company_memberships", { company_id: NOBODY, user_id: NOBODY }],
    ["subcontractors", { id: NOBODY }],
    ["documents", { id: NOBODY }],
    ["document_files", { id: NOBODY }],
    ["audit_events", { id: NO_AUDIT_ID }],
  ]) {
    await refused(`delete from ${table} is refused`, db.from(table).delete().match(filter), noGrant(table));
  }

  await refused("join the other company",
    db.from("company_memberships").insert({ company_id: other.company, user_id: me.userId, role: "owner" }), noGrant("company_memberships"));
  await refused("change a role",
    db.from("company_memberships").update({ role: "member" }).match({ company_id: NOBODY, user_id: NOBODY }), noGrant("company_memberships"));
  await refused("change own company status",
    db.from("companies").update({ status: "suspended" }).eq("id", NOBODY), noGrant("companies"));
  await refused("create a second company",
    db.rpc("create_company", { company_name: `${PREFIX} second` }), ["23505", /already belong/]);
  await refused("write an audit entry",
    db.from("audit_events").insert({ company_id: me.company, action: "created", entity: "x", entity_id: me.company }), noGrant("audit_events"));
  await refused("mark a file as scanned",
    db.from("document_files").update({ scan_status: "clean" }).eq("id", NOBODY), noGrant("document_files"));

  check(`Company ${other.label}'s records are unchanged`, (await snapshot(other)) === before);
}

// A signed upload link needs the same "insert" permission as an upload, but
// writes nothing: no file exists unless the link is then used, and it never is.
async function storage(client, who, company) {
  const { data, error } = await client.storage.from("company-documents")
    .createSignedUploadUrl(`${company}/isolation-check-never-used.pdf`);
  check(`storage: ${who} is refused permission to upload`,
    String(error?.statusCode) === "403" && /^new row violates row-level security policy/.test(error.message),
    data ? "an upload link was ISSUED (no file was written)" : `${error?.statusCode}: ${error?.message}`);
}

async function anonymous(config, target) {
  console.log("\n--- Visitor who is not signed in ---");
  const anon = newClient(config);
  for (const table of TABLES) await refused(`${table}: cannot read`, anon.from(table).select("*"), noGrant(table));
  await refused("cannot insert", anon.from("subcontractors").insert({ company_id: target.company, name: `${PREFIX} anon ${RUN}` }), noGrant("subcontractors"));
  await refused("cannot update", anon.from("documents").update({ title: `${PREFIX} anon` }).eq("id", NOBODY), noGrant("documents"));
  await refused("cannot delete", anon.from("documents").delete().eq("id", NOBODY), noGrant("documents"));
  await refused("cannot create a company", anon.rpc("create_company", { company_name: `${PREFIX} anon` }), noFunction("create_company"));
  await refused("cannot call my_account", anon.rpc("my_account"), noFunction("my_account"));
  await storage(anon, "a visitor", target.company);
}

/** File details are written by a server only, so the owner adds two dummy rows once. */
async function fileRows(A, B) {
  const have = async (c) => (await rows(c.client.from("document_files").select("id").eq("storage_path", dummyPath(c.company)))).length === 1;
  if ((await have(A)) && (await have(B))) return;
  console.log("\nONE-OFF STEP. No file is uploaded: this adds two rows of dummy file details.");
  console.log("In the DEVELOPMENT project's SQL Editor, paste and run:\n");
  console.log("insert into public.document_files (company_id, document_id, storage_path, original_filename, mime_type, size_bytes)");
  console.log("select company_id, id, company_id::text || '/isolation-test-dummy.pdf', 'dummy.pdf', 'application/pdf', 100");
  console.log(`from public.documents where id in (${sqlString(A.doc)}, ${sqlString(B.doc)}) and title like '${PREFIX}%'`);
  console.log("on conflict (storage_path) do nothing;\n");
  await ask("Press Enter when it has run: ");
  if (!(await have(A)) || !(await have(B))) throw new Stop("The dummy file rows are not there. Run the SQL above, then retry.");
}

async function suspendedChecks(A, B) {
  const [account] = await rows(A.client.rpc("my_account"));
  check("Company A is told it is suspended", account?.company_status === "suspended", account?.company_status);
  if (account?.company_status !== "suspended") return;
  for (const table of TABLES) await empty(`suspended: ${table} shows nothing`, A.client.from(table).select("*"));
  await refused("suspended: cannot insert a subcontractor",
    A.client.from("subcontractors").insert({ company_id: A.company, name: `${PREFIX} while suspended ${RUN}` }), byRls("subcontractors"));
  await refused("suspended: cannot insert a document",
    A.client.from("documents").insert({ company_id: A.company, subcontractor_id: A.sub, category: "other", title: `${PREFIX} while suspended ${RUN}` }), byRls("documents"));
  for (const [table, id, change] of [["companies", A.company, { name: A.companyName }],
    ["subcontractors", A.sub, { name: A.subName }], ["documents", A.doc, { title: A.docTitle }]]) {
    await empty(`suspended: cannot update ${table}`, A.client.from(table).update(change).eq("id", id).select("id"));
  }
  await storage(A.client, "a suspended company", A.company);
  check("suspended: Company B still works", (await rows(B.client.from("documents").select("id"))).length > 0);
}

/** Does not return until Company A is confirmed active, or you type quit. */
async function reactivate(A) {
  for (;;) {
    const { data, error } = await A.client.rpc("my_account");
    if (!error && data?.[0]?.company_status === "active") {
      reactivateSql = null;
      if (existsSync(RECOVERY_FILE)) unlinkSync(RECOVERY_FILE);
      check("Company A is active again", true);
      return;
    }
    console.log(error ? `\nCould not confirm the status: ${error.message}` : "\nCompany A is still suspended.");
    console.log(`In the SQL Editor run:\n\n  ${reactivateSql}\n`);
    if ((await ask("Press Enter to check again (or type quit): ")).toLowerCase() === "quit") {
      check("Company A is active again", false, "NOT reactivated");
      return;
    }
  }
}

async function suspension(A, B) {
  // Written down BEFORE suspending, so closing the window cannot lose it.
  reactivateSql = statusSql(A.company, "active");
  writeFileSync(RECOVERY_FILE, `-- Reactivates the test company used by npm run test:live\n${reactivateSql}\n`);
  console.log("\n--- Suspended company ---\nIn the SQL Editor, paste and run:\n");
  console.log(`  ${statusSql(A.company, "suspended")}\n`);
  console.log(`To undo it at any time:\n  ${reactivateSql}\n`);
  try {
    if ((await ask("Press Enter when the suspend SQL has run (or type skip): ")).toLowerCase() === "skip") {
      check("suspended company checks", false, "skipped");
    } else {
      await suspendedChecks(A, B);
    }
  } finally {
    await reactivate(A);
  }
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
  // Look at both accounts before changing anything.
  await inspect(userA);
  await inspect(userB);
  const A = await fixtures(userA);
  const B = await fixtures(userB);
  if (A.company === B.company) throw new Stop("The two accounts must belong to different companies.");
  if (existsSync(RECOVERY_FILE)) unlinkSync(RECOVERY_FILE); // both confirmed active above
  await fileRows(A, B);
  await verifyFixtures(A);
  await verifyFixtures(B);
  console.log(`\nTest records for this run are labelled "${RUN}".`);

  await isolation(A, B);
  await isolation(B, A);
  console.log("\n--- Private storage ---");
  await storage(A.client, "Company A (other company's folder)", B.company);
  await storage(A.client, "Company A (own folder)", A.company);
  await anonymous(config, B);
  await suspension(A, B);
  await Promise.all([A, B].map((c) => c.client.auth.signOut({ scope: "local" })));

  console.log("\nNot tested: listing or downloading files (none exist), and member (non-owner) accounts.");
  console.log(`${results.pass} passed, ${results.fail} failed.`);
  console.log(results.fail === 0 ? "ISOLATION CHECK PASSED" : "ISOLATION CHECK FAILED. Do not add any real data.");
}

try {
  await main();
  process.exitCode = results.fail === 0 ? 0 : 1;
} catch (error) {
  console.log(`\nSTOPPED: ${error instanceof Stop ? error.message : `unexpected problem: ${error.message}`}`);
  process.exitCode = 2;
  warnIfSuspended();
} finally {
  rl.close();
}

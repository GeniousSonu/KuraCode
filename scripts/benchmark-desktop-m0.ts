import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const dbFile = path.join(process.cwd(), ".cache", "benchmark-desktop-50k.db");
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);

const db = new DatabaseSync(dbFile);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA synchronous = NORMAL;");
db.exec(`
  CREATE TABLE snippets (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    title TEXT NOT NULL,
    code TEXT NOT NULL,
    language TEXT NOT NULL,
    origin TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
`);
db.exec(`
  CREATE VIRTUAL TABLE snippets_fts USING fts5(
    title,
    code,
    content='snippets',
    content_rowid='rowid'
  );
`);

const insertStmt = db.prepare(`
  INSERT INTO snippets (
    id, workspace_id, title, code, language, origin, content_hash, created_at, updated_at, deleted_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const ftsStmt = db.prepare(`
  INSERT INTO snippets_fts (rowid, title, code) VALUES (?, ?, ?)
`);

console.info("=== KuraCode Desktop M0 Proof of Concept Benchmark ===");
const startSeed = performance.now();
db.exec("BEGIN TRANSACTION;");
for (let i = 1; i <= 50000; i++) {
  const title = `Snippet title #${i} for async worker utility function`;
  const code = `export async function handleTask${i}(param: string): Promise<Result> {\n  const data = await fetch('https://api.example.com/${i}');\n  return data.json();\n}`;
  insertStmt.run(`snip_${i}`, "ws_default", title, code, "typescript", "paste", `hash_${i}`, Date.now(), Date.now(), null);
  ftsStmt.run(i, title, code);
}
db.exec("COMMIT;");
const seedDuration = performance.now() - startSeed;
console.info(`50,000 Snippets Seeded: ${seedDuration.toFixed(2)} ms`);

const stats = fs.statSync(dbFile);
const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
console.info(`SQLite DB File Size: ${sizeMb} MB`);

const searchStmt = db.prepare(`
  SELECT s.id, s.title, s.language, s.code
  FROM snippets_fts f
  JOIN snippets s ON s.rowid = f.rowid
  WHERE snippets_fts MATCH ? AND s.deleted_at IS NULL
  LIMIT 20
`);

const queries = ["worker", "handleTask49999", "Promise", "fetch", "utility"];
const latencies: number[] = [];

for (const q of queries) {
  const startQ = performance.now();
  const results = searchStmt.all(q) as any[];
  const dur = performance.now() - startQ;
  latencies.push(dur);
  console.info(`Search query "${q}": ${dur.toFixed(3)} ms (Found ${results.length} matches, First: ${results[0]?.title || 'none'})`);
}

const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
console.info(`Average FTS5 Search Latency: ${avgLatency.toFixed(3)} ms (Budget: < 100 ms)`);

const mem = process.memoryUsage();
console.info(`Process RSS Memory: ${(mem.rss / (1024 * 1024)).toFixed(2)} MB`);
console.info(`Heap Used: ${(mem.heapUsed / (1024 * 1024)).toFixed(2)} MB`);

db.close();
if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);
if (fs.existsSync(`${dbFile}-wal`)) fs.unlinkSync(`${dbFile}-wal`);
if (fs.existsSync(`${dbFile}-shm`)) fs.unlinkSync(`${dbFile}-shm`);
console.info("=== M0 Benchmark Complete ===");

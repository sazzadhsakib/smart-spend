import { test } from "node:test";
import assert from "node:assert/strict";

import { commitCapture, migrate, outbox, sweepOrphans, type Db, type Files } from "./localStore.ts";
import { __resetMonotonicForTests, isUuidV7, uuidv7, uuidv7Timestamp } from "./ids.ts";

// ── the ID ────────────────────────────────────────────────────────────────

test("a minted id is a well-formed v7", () => {
  __resetMonotonicForTests();
  assert.ok(isUuidV7(uuidv7()), "version or variant nibble is wrong");
});

test("ids sort in creation order, including within one millisecond", () => {
  // The property the outbox and the ledger both depend on. A v4 would fail this.
  __resetMonotonicForTests();
  let t = 1_760_000_000_000;
  const ids = Array.from({ length: 500 }, (_, i) => {
    if (i % 100 === 0) t += 1; // several per ms, then the clock ticks
    return uuidv7(() => t);
  });
  assert.deepEqual([...ids].sort(), ids, "ids do not sort in creation order");
  assert.equal(new Set(ids).size, ids.length, "collision inside a millisecond");
});

test("the timestamp survives the round trip", () => {
  __resetMonotonicForTests();
  const t = 1_760_000_123_456;
  assert.equal(uuidv7Timestamp(uuidv7(() => t)), t);
});

test("a stalled clock still yields ordered, unique ids", () => {
  // Phones do adjust their clocks. Ordering must not depend on the clock moving.
  __resetMonotonicForTests();
  const ids = Array.from({ length: 200 }, () => uuidv7(() => 1_760_000_000_000));
  assert.deepEqual([...ids].sort(), ids);
  assert.equal(new Set(ids).size, ids.length);
});

// ── an in-memory Db/Files good enough to test the ordering guarantees ─────

function fakes() {
  const rows: Array<Record<string, unknown>> = [];
  const written: string[] = [];
  const disk = new Map<string, Uint8Array>();
  let failInsert = false;
  let fsyncCalls = 0;

  const db: Db = {
    async withTransaction(fn) { const snap = [...rows]; try { return await fn(); } catch (e) { rows.length = 0; rows.push(...snap); throw e; } },
    async run(sql, params = []) {
      if (/^INSERT INTO capture/i.test(sql)) {
        if (failInsert) throw new Error("insert failed");
        const [id, kind, state, media_path, mime_type, byte_size, captured_at, local_date, created_at] = params as unknown[];
        rows.push({ id, kind, state, media_path, mime_type, byte_size, captured_at, local_date, created_at });
        return;
      }
      if (/^UPDATE capture SET state='failed'/i.test(sql)) {
        const id = (params as unknown[])[1];
        const r = rows.find((x) => x.id === id); if (r) r.state = "failed";
      }
    },
    async all<T>(sql: string) {
      if (/FROM capture WHERE media_path IS NOT NULL/i.test(sql)) return rows.filter((r) => r.media_path) as T[];
      if (/state = 'queued'/i.test(sql)) {
        return [...rows].filter((r) => r.state === "queued")
          .sort((a, b) => (a.created_at as number) - (b.created_at as number) || String(a.id).localeCompare(String(b.id))) as T[];
      }
      return rows as T[];
    },
  };

  const files: Files = {
    captureDir: () => "/captures",
    async writeAndSync(path, bytes) { fsyncCalls++; written.push(path); disk.set(path, bytes); },
    async delete(path) { disk.delete(path); },
    async exists(path) { return disk.has(path); },
  };

  return {
    db, files, rows, written, disk,
    get fsyncCalls() { return fsyncCalls; },
    failInsertNext() { failInsert = true; },
  };
}

const audio = (n = 3) => ({ bytes: new Uint8Array(n).fill(7), extension: "m4a", mimeType: "audio/m4a" });
const input = () => ({ kind: "audio" as const, media: audio(), capturedAt: 1_760_000_000_000, localDate: "2026-08-13" });

// ── the commit path ───────────────────────────────────────────────────────

test("migrate is idempotent and asks for WAL", async () => {
  const f = fakes();
  const seen: string[] = [];
  const db: Db = { ...f.db, async run(sql) { seen.push(sql); } };
  await migrate(db); await migrate(db);
  assert.ok(seen.some((s) => /journal_mode = WAL/.test(s)));
  assert.ok(seen.every((s) => /IF NOT EXISTS/.test(s) || /^PRAGMA/.test(s)), "a statement would fail on second run");
});

test("bytes are fsynced BEFORE the row is inserted", async () => {
  // If this order flips, a kill mid-commit leaves a ledger row pointing at a
  // file that never existed — a broken entry the user can see.
  const f = fakes();
  const order: string[] = [];
  const db: Db = { ...f.db, async run(sql, p) { if (/INSERT/i.test(sql)) order.push("insert"); return f.db.run(sql, p); } };
  const files: Files = { ...f.files, async writeAndSync(path, b) { order.push("fsync"); return f.files.writeAndSync(path, b); } };
  await commitCapture(db, files, input());
  assert.deepEqual(order, ["fsync", "insert"]);
});

test("a capture is queued, never sent, by the commit path", async () => {
  const f = fakes();
  const out = await commitCapture(f.db, f.files, input());
  assert.equal(out.state, "queued", "the local path must not attempt an upload");
  assert.ok(isUuidV7(out.id));
  assert.equal(f.fsyncCalls, 1, "bytes were not fsynced");
  assert.equal(out.byteSize, 3);
});

test("a failed insert leaves no orphaned bytes", async () => {
  const f = fakes();
  f.failInsertNext();
  await assert.rejects(() => commitCapture(f.db, f.files, input()));
  assert.equal(f.disk.size, 0, "media survived a rolled-back insert");
});

test("a zero-byte recording is refused before anything is written", async () => {
  const f = fakes();
  await assert.rejects(
    () => commitCapture(f.db, f.files, { ...input(), media: audio(0) }),
    /no bytes/);
  assert.equal(f.fsyncCalls, 0);
  assert.equal(f.rows.length, 0);
});

test("manual entry commits with no media at all", async () => {
  const f = fakes();
  const out = await commitCapture(f.db, f.files, { kind: "manual", capturedAt: 1, localDate: "2026-08-13" });
  assert.equal(out.mediaPath, null);
  assert.equal(f.fsyncCalls, 0);
});

test("the outbox drains oldest first", async () => {
  const f = fakes();
  let t = 1_000;
  const ids: string[] = [];
  for (let i = 0; i < 5; i++) ids.push((await commitCapture(f.db, f.files, input(), () => t++)).id);
  assert.deepEqual((await outbox(f.db)).map((c) => c.id), ids, "a later capture overtook an earlier one");
});

// ── the sweep ─────────────────────────────────────────────────────────────

test("the sweep deletes a file no row points at", async () => {
  const f = fakes();
  await commitCapture(f.db, f.files, input());
  await f.files.writeAndSync("/captures/orphan.m4a", new Uint8Array([1]));
  const report = await sweepOrphans(f.db, f.files, async () => [...f.disk.keys()]);
  assert.equal(report.orphanedFilesDeleted, 1);
  assert.ok(!(await f.files.exists("/captures/orphan.m4a")));
});

test("the sweep fails a row whose media vanished, rather than leaving it queued", async () => {
  const f = fakes();
  const out = await commitCapture(f.db, f.files, input());
  await f.files.delete(out.mediaPath!);
  const report = await sweepOrphans(f.db, f.files, async () => [...f.disk.keys()]);
  assert.equal(report.rowsMissingMedia, 1);
  assert.equal(f.rows[0].state, "failed", "a row with no media must surface, not sit queued forever");
});

test("the sweep leaves a healthy capture alone", async () => {
  const f = fakes();
  await commitCapture(f.db, f.files, input());
  const report = await sweepOrphans(f.db, f.files, async () => [...f.disk.keys()]);
  assert.deepEqual(report, { orphanedFilesDeleted: 0, rowsMissingMedia: 0 });
  assert.equal(f.rows[0].state, "queued");
});

// @impl CAP-6 CAP-7 CAP-10 SYN-4
//
// The local-first write. This is the one path in the product that must never
// fail because the network is bad, and the one with a latency budget: p95 under
// 150 ms from "user let go of the button" to "we told them it's saved".
//
// The order below is the requirement, not a style choice:
//   1. mint the ID on-device            (SYN-4 — before anything can be sent)
//   2. write the media file and fsync   (CAP-6 — bytes are durable on disk)
//   3. insert the row in one transaction
//   4. ONLY THEN acknowledge the user   (CAP-8)
//
// There is no network call anywhere in this file, and there must never be one.
// Upload is the outbox's job, later, on its own schedule (CAP-7).
//
// `Db` and `Files` are interfaces rather than direct expo imports so the whole
// path is testable without a simulator. The production wiring is in ./runtime.ts.

import { uuidv7 } from "./ids.ts";

export type CaptureKind = "audio" | "image" | "manual";
export type CaptureState = "queued" | "uploading" | "processing" | "parsed" | "failed";

export interface Db {
  /** Must run the callback inside a real transaction and roll back on throw. */
  withTransaction<T>(fn: () => Promise<T>): Promise<T>;
  run(sql: string, params?: unknown[]): Promise<void>;
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Files {
  /** Writes bytes and **fsyncs** before resolving. A write that is only in the
   *  page cache is not a durable capture, and CAP-10 promises that after a kill
   *  we have either a complete capture or nothing. */
  writeAndSync(path: string, bytes: Uint8Array): Promise<void>;
  delete(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  captureDir(): string;
}

export interface NewCapture {
  kind: CaptureKind;
  /** Absent for manual entry, which has no media. */
  media?: { bytes: Uint8Array; extension: string; mimeType: string };
  /** Device-local wall clock at capture. Server time governs sync (SYN-2). */
  capturedAt: number;
  /** Local date, resolved on-device, so period boundaries follow the user (LED-2). */
  localDate: string;
}

export interface StoredCapture {
  id: string;
  kind: CaptureKind;
  state: CaptureState;
  mediaPath: string | null;
  mimeType: string | null;
  byteSize: number | null;
  capturedAt: number;
  localDate: string;
}

export const SCHEMA = [
  `PRAGMA journal_mode = WAL;`,
  `PRAGMA foreign_keys = ON;`,
  // NORMAL is the right durability for WAL: the OS still guarantees the write
  // survives a process crash, and only a power cut can lose the last commit.
  // FULL would fsync on every commit and blow the 150 ms budget on cheap
  // flash — and the media fsync above is where the real durability comes from.
  `PRAGMA synchronous = NORMAL;`,
  `CREATE TABLE IF NOT EXISTS capture (
     id           TEXT PRIMARY KEY NOT NULL,
     kind         TEXT NOT NULL CHECK (kind IN ('audio','image','manual')),
     state        TEXT NOT NULL CHECK (state IN ('queued','uploading','processing','parsed','failed')),
     media_path   TEXT,
     mime_type    TEXT,
     byte_size    INTEGER,
     captured_at  INTEGER NOT NULL,
     local_date   TEXT NOT NULL,
     attempts     INTEGER NOT NULL DEFAULT 0,
     last_error   TEXT,
     created_at   INTEGER NOT NULL,
     updated_at   INTEGER NOT NULL
   );`,
  // The outbox drains oldest-first; this index is what keeps that a scan of the
  // few queued rows rather than of every capture ever made.
  `CREATE INDEX IF NOT EXISTS capture_outbox
     ON capture (state, created_at) WHERE state IN ('queued','uploading');`,
];

export async function migrate(db: Db): Promise<void> {
  for (const stmt of SCHEMA) await db.run(stmt);
}

/**
 * Commit a capture locally. Resolves only once the bytes are durable and the
 * row is committed — the caller may acknowledge the user the moment this
 * returns, and not one moment earlier (CAP-8).
 */
export async function commitCapture(
  db: Db, files: Files, input: NewCapture, now: () => number = Date.now,
): Promise<StoredCapture> {
  const id = uuidv7();
  const t = now();

  let mediaPath: string | null = null;
  if (input.media) {
    if (input.media.bytes.byteLength === 0) {
      // A zero-byte recording is a bug we would otherwise queue, upload, and
      // pay a provider to tell us was empty.
      throw new Error("capture has no bytes");
    }
    mediaPath = `${files.captureDir()}/${id}.${input.media.extension}`;
    // Media FIRST. If the process dies between here and the insert we are left
    // with an orphaned file, which the sweep deletes (CAP-10). The reverse
    // order would leave a row pointing at a file that does not exist — a broken
    // ledger entry the user can see, which is the failure we refuse.
    await files.writeAndSync(mediaPath, input.media.bytes);
  }

  try {
    await db.withTransaction(async () => {
      await db.run(
        `INSERT INTO capture
           (id, kind, state, media_path, mime_type, byte_size, captured_at, local_date, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [id, input.kind, "queued", mediaPath, input.media?.mimeType ?? null,
         input.media?.bytes.byteLength ?? null, input.capturedAt, input.localDate, t, t],
      );
    });
  } catch (err) {
    // Do not leave bytes behind for a row that never existed.
    if (mediaPath) await files.delete(mediaPath).catch(() => {});
    throw err;
  }

  return {
    id, kind: input.kind, state: "queued", mediaPath,
    mimeType: input.media?.mimeType ?? null,
    byteSize: input.media?.bytes.byteLength ?? null,
    capturedAt: input.capturedAt, localDate: input.localDate,
  };
}

/** Oldest first: a capture must never be overtaken by a later one (SYN-1). */
export async function outbox(db: Db, limit = 20): Promise<StoredCapture[]> {
  const rows = await db.all<Record<string, unknown>>(
    `SELECT id, kind, state, media_path, mime_type, byte_size, captured_at, local_date
       FROM capture WHERE state = 'queued' ORDER BY created_at ASC, id ASC LIMIT ?`, [limit]);
  return rows.map((r) => ({
    id: r.id as string, kind: r.kind as CaptureKind, state: r.state as CaptureState,
    mediaPath: (r.media_path as string) ?? null, mimeType: (r.mime_type as string) ?? null,
    byteSize: (r.byte_size as number) ?? null, capturedAt: r.captured_at as number,
    localDate: r.local_date as string,
  }));
}

export interface SweepReport { orphanedFilesDeleted: number; rowsMissingMedia: number; }

/**
 * @impl CAP-10 — runs on every launch, reconciling BOTH directions:
 *   · a file with no row  → delete it; nobody is coming for it
 *   · a row with no file  → mark failed, so it surfaces as "couldn't read this"
 *     with a way forward (PAR-9) instead of sitting queued forever, uploading
 *     nothing, or worse, appearing in the ledger as a real spend.
 */
export async function sweepOrphans(db: Db, files: Files, listFiles: () => Promise<string[]>): Promise<SweepReport> {
  const rows = await db.all<{ id: string; media_path: string | null }>(
    `SELECT id, media_path FROM capture WHERE media_path IS NOT NULL`);
  const known = new Set(rows.map((r) => r.media_path).filter((p): p is string => !!p));

  let orphanedFilesDeleted = 0;
  for (const path of await listFiles()) {
    if (!known.has(path)) { await files.delete(path).catch(() => {}); orphanedFilesDeleted++; }
  }

  let rowsMissingMedia = 0;
  for (const r of rows) {
    if (r.media_path && !(await files.exists(r.media_path))) {
      await db.run(
        `UPDATE capture SET state='failed', last_error='media_missing', updated_at=? WHERE id=?`,
        [Date.now(), r.id]);
      rowsMissingMedia++;
    }
  }
  return { orphanedFilesDeleted, rowsMissingMedia };
}

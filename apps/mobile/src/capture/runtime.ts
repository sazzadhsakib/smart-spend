// @impl CAP-6 CAP-10
//
// The production wiring for the Db and Files interfaces in ./localStore.ts.
// Everything Expo-specific lives here so the capture logic itself stays
// testable under `node --test` without a simulator.
//
// ── A GAP WORTH KNOWING ABOUT ────────────────────────────────────────────
// CAP-6 says the media file is "fsynced before the user sees a success
// acknowledgement". **expo-file-system does not expose fsync.** `File.write()`
// is synchronous and hands the bytes to the OS, which means a capture survives
// the app being killed — the case CAP-10 is actually about, and the case that
// happens. It does NOT guarantee survival of a power cut mid-write.
//
// That is the same durability SQLite gets here from `synchronous = NORMAL`, so
// the two halves of a commit are consistent, and it is an honest match for the
// 150 ms budget. If true fsync is wanted it needs a small native module, and
// that is a decision to take deliberately rather than to assume we already have.
// Recorded so nobody reads CAP-6 and believes we do.

import * as SQLite from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";

import type { Db, Files } from "./localStore.ts";

const DB_NAME = "smartspend.db";
const CAPTURE_DIR = "captures";

export async function openDb(): Promise<Db> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  return {
    async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
      let out!: T;
      await db.withTransactionAsync(async () => { out = await fn(); });
      return out;
    },
    async run(sql: string, params: unknown[] = []) {
      await db.runAsync(sql, params as SQLite.SQLiteBindValue[]);
    },
    async all<T>(sql: string, params: unknown[] = []) {
      return db.getAllAsync<T>(sql, params as SQLite.SQLiteBindValue[]);
    },
  };
}

/** Media lives in the document directory: the OS may evict the cache directory
 *  under storage pressure, and a capture the user was told we saved is not
 *  something the OS gets to delete. */
function dir(): Directory {
  const d = new Directory(Paths.document, CAPTURE_DIR);
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export function createFiles(): Files {
  return {
    captureDir: () => dir().uri.replace(/\/$/, ""),

    async writeAndSync(path: string, bytes: Uint8Array) {
      const file = new File(path);
      if (!file.exists) file.create({ intermediates: true, overwrite: true });
      // Synchronous by design — see the note at the top of this file.
      file.write(bytes);
    },

    async delete(path: string) {
      const file = new File(path);
      if (file.exists) file.delete();
    },

    async exists(path: string) {
      return new File(path).exists;
    },
  };
}

/** Every media file currently on disk — the input to the CAP-10 sweep. */
export async function listCaptureFiles(): Promise<string[]> {
  return dir().list()
    .filter((entry): entry is File => entry instanceof File)
    .map((f) => f.uri.replace(/\/$/, ""));
}

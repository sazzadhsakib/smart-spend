// @impl SYN-4
//
// UUIDv7, minted on the device before any network call.
//
// v7 rather than v4 because the first 48 bits are a millisecond timestamp, so
// IDs sort by creation time. That matters more here than it looks: the outbox
// drains in dependency order (SYN-1), the ledger is ordered by day, and a
// primary key that sorts in insertion order keeps SQLite's B-tree appending
// rather than splitting pages all over the index — on the 2 GB Android phone
// this product targets, that is the difference between a fast insert and a
// noticeable one, and CAP-6 gives us 150 ms for the whole commit.
//
// The ID is minted here, on-device, and is what makes the server-side unique
// index able to reject a retried upload as a duplicate (SYN-4). It is also what
// lets first launch work with no network at all (PRD §12.11) — a row can exist,
// and be addressed, before any server has heard of this user.

const HEX: string[] = [];
for (let i = 0; i < 256; i++) HEX.push((i + 0x100).toString(16).slice(1));

/** Guards against two IDs in the same millisecond colliding on the random tail. */
let lastMs = -1;
let lastSeq = 0;

/**
 * @param now injectable so the ordering guarantees can actually be tested;
 *            production always uses the real clock.
 * @param randomBytes injectable for the same reason.
 */
export function uuidv7(
  now: () => number = Date.now,
  randomBytes: (n: number) => Uint8Array = defaultRandomBytes,
): string {
  const ms = now();
  const b = randomBytes(10); // 74 random bits; the rest is timestamp + version/variant

  // Monotonic within a millisecond: bump a counter into the first 12 random
  // bits so two IDs minted in the same tick still sort in creation order.
  if (ms === lastMs) {
    lastSeq = (lastSeq + 1) & 0x0fff;
  } else {
    lastMs = ms;
    lastSeq = ((b[0] << 8) | b[1]) & 0x0fff;
  }

  const bytes = new Uint8Array(16);
  // 48-bit big-endian millisecond timestamp.
  bytes[0] = (ms / 2 ** 40) & 0xff;
  bytes[1] = (ms / 2 ** 32) & 0xff;
  bytes[2] = (ms / 2 ** 24) & 0xff;
  bytes[3] = (ms / 2 ** 16) & 0xff;
  bytes[4] = (ms / 2 ** 8) & 0xff;
  bytes[5] = ms & 0xff;
  // version 7 in the high nibble of byte 6, then the 12-bit sequence.
  bytes[6] = 0x70 | ((lastSeq >>> 8) & 0x0f);
  bytes[7] = lastSeq & 0xff;
  // variant 10xx in the two high bits of byte 8, then 62 bits of randomness.
  bytes[8] = 0x80 | (b[2] & 0x3f);
  for (let i = 9; i < 16; i++) bytes[i] = b[i - 6];

  const h = HEX;
  return (
    h[bytes[0]] + h[bytes[1]] + h[bytes[2]] + h[bytes[3]] + "-" +
    h[bytes[4]] + h[bytes[5]] + "-" +
    h[bytes[6]] + h[bytes[7]] + "-" +
    h[bytes[8]] + h[bytes[9]] + "-" +
    h[bytes[10]] + h[bytes[11]] + h[bytes[12]] + h[bytes[13]] + h[bytes[14]] + h[bytes[15]]
  );
}

function defaultRandomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  crypto.getRandomValues(out);
  return out;
}

/** The millisecond a v7 was minted. Used by the orphan sweep (CAP-10). */
export function uuidv7Timestamp(id: string): number {
  const hex = id.replace(/-/g, "").slice(0, 12);
  return parseInt(hex, 16);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isUuidV7 = (s: string): boolean => UUID_RE.test(s);

/** Reset the monotonic counter. Test-only; never call this in the app. */
export function __resetMonotonicForTests(): void {
  lastMs = -1;
  lastSeq = 0;
}

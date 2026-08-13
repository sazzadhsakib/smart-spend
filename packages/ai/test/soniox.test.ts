import { test } from "node:test";
import assert from "node:assert/strict";

import { createSonioxTranscriber } from "../src/providers/soniox.ts";
import { ParseFailure } from "../src/errors.ts";

interface Call { method: string; path: string; body?: unknown }

/** A fake Soniox that follows the documented REST flow. No network, ever. */
function fakeSoniox(opts: { status?: string[]; tokens?: Array<{ text: string; language?: string }>; failOn?: string; httpStatus?: number } = {}) {
  const calls: Call[] = [];
  const statuses = [...(opts.status ?? ["processing", "completed"])];
  const fetchImpl: typeof fetch = async (url, init) => {
    const u = new URL(String(url));
    const method = init?.method ?? "GET";
    let body: unknown;
    if (typeof init?.body === "string") body = JSON.parse(init.body);
    calls.push({ method, path: u.pathname, body });

    // endsWith, not includes: "/transcript" is a substring of "/transcriptions",
    // so a loose matcher fails the POST that creates the transcription and the
    // test then "proves" a cleanup bug that is not there.
    if (opts.failOn && method === "GET" && u.pathname.endsWith(opts.failOn)) {
      return new Response("nope", { status: opts.httpStatus ?? 500 });
    }
    if (opts.failOn && method === "POST" && u.pathname === opts.failOn) {
      return new Response("nope", { status: opts.httpStatus ?? 500 });
    }
    if (u.pathname === "/v1/files" && method === "POST") {
      return Response.json({ id: "file_1" });
    }
    if (u.pathname === "/v1/transcriptions" && method === "POST") {
      return Response.json({ id: "tr_1" });
    }
    if (u.pathname === "/v1/transcriptions/tr_1" && method === "GET") {
      return Response.json({ status: statuses.shift() ?? "completed" });
    }
    if (u.pathname === "/v1/transcriptions/tr_1/transcript") {
      return Response.json({ tokens: opts.tokens ?? [{ text: "bazar ", language: "en" }, { text: "1500", language: "en" }] });
    }
    if (method === "DELETE") return new Response(null, { status: 204 });
    return new Response("unexpected", { status: 404 });
  };
  return { fetchImpl, calls };
}

const make = (f: ReturnType<typeof fakeSoniox>) =>
  createSonioxTranscriber({ apiKey: "k", model: "stt-async-v5", fetchImpl: f.fetchImpl, pollIntervalMs: 1 });

test("upload, transcribe, poll, fetch — in that order", async () => {
  const f = fakeSoniox();
  const out = await make(f).transcribe({ bytes: new Uint8Array([1, 2, 3]), mimeType: "audio/m4a", languageHints: ["bn", "en"] });

  assert.equal(out.text, "bazar 1500");
  const order = f.calls.map((c) => `${c.method} ${c.path}`);
  assert.deepEqual(order.slice(0, 4), [
    "POST /v1/files",
    "POST /v1/transcriptions",
    "GET /v1/transcriptions/tr_1",
    "GET /v1/transcriptions/tr_1",
  ]);
});

test("language hints are sent, and identification is on — speech here code-switches", async () => {
  const f = fakeSoniox();
  await make(f).transcribe({ bytes: new Uint8Array([1]), mimeType: "audio/m4a", languageHints: ["bn", "en"] });
  const create = f.calls.find((c) => c.path === "/v1/transcriptions" && c.method === "POST")!;
  const body = create.body as Record<string, unknown>;
  assert.deepEqual(body.language_hints, ["bn", "en"]);
  assert.equal(body.enable_language_identification, true);
  assert.equal(body.model, "stt-async-v5");
  assert.equal(body.file_id, "file_1");
});

test("vendor-side audio is deleted after a successful transcript", async () => {
  const f = fakeSoniox();
  await make(f).transcribe({ bytes: new Uint8Array([1]), mimeType: "audio/m4a", languageHints: ["bn"] });
  const deletes = f.calls.filter((c) => c.method === "DELETE").map((c) => c.path);
  assert.deepEqual(deletes, ["/v1/transcriptions/tr_1", "/v1/files/file_1"]);
});

test("vendor-side audio is deleted even when the transcript fails", async () => {
  // The case that actually matters: a capture we could not read must not be the
  // one copy left sitting at the vendor.
  const f = fakeSoniox({ failOn: "/transcript" });
  await assert.rejects(() => make(f).transcribe(
    { bytes: new Uint8Array([1]), mimeType: "audio/m4a", languageHints: ["bn"] }));
  const deletes = f.calls.filter((c) => c.method === "DELETE").map((c) => c.path);
  assert.deepEqual(deletes, ["/v1/transcriptions/tr_1", "/v1/files/file_1"]);
});

test("429 is quota, not a generic error — it is operationally urgent", async () => {
  const f = fakeSoniox({ failOn: "/v1/files", httpStatus: 429 });
  await assert.rejects(
    () => make(f).transcribe({ bytes: new Uint8Array([1]), mimeType: "audio/m4a", languageHints: ["bn"] }),
    (e: unknown) => e instanceof ParseFailure && e.code === "quota",
  );
});

test("a silent recording is unreadable, not a crash", async () => {
  const f = fakeSoniox({ tokens: [] });
  await assert.rejects(
    () => make(f).transcribe({ bytes: new Uint8Array([1]), mimeType: "audio/m4a", languageHints: ["bn"] }),
    (e: unknown) => e instanceof ParseFailure && e.code === "unreadable",
  );
});

test("an empty capture never reaches the network", async () => {
  const f = fakeSoniox();
  await assert.rejects(
    () => make(f).transcribe({ bytes: new Uint8Array(), mimeType: "audio/m4a", languageHints: ["bn"] }),
    (e: unknown) => e instanceof ParseFailure && e.code === "empty_capture",
  );
  assert.equal(f.calls.length, 0);
});

test("a provider error state is unreadable, and still cleans up", async () => {
  const f = fakeSoniox({ status: ["error"] });
  await assert.rejects(
    () => make(f).transcribe({ bytes: new Uint8Array([1]), mimeType: "audio/m4a", languageHints: ["bn"] }),
    (e: unknown) => e instanceof ParseFailure && e.code === "unreadable",
  );
  assert.equal(f.calls.filter((c) => c.method === "DELETE").length, 2);
});

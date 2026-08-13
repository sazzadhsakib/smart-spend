// @impl PAR-2 PAR-12
//
// Soniox Transcriber, over the REST API.
//
// NOT the official SDK, and the reason is structural rather than preference:
// `@soniox/soniox-node` depends on `@grpc/grpc-js`, and this code runs in a
// Supabase Edge Function on Deno, which cannot run gRPC. Their REST API is
// fully sufficient for batch transcription of a stored capture, and `fetch`
// works identically in Deno and Node — which is also what makes this adapter
// testable without a network.
//
// Flow (verified against Soniox's async-transcription docs):
//   POST /v1/files            multipart, field `file`      → { id }
//   POST /v1/transcriptions   { model, file_id, ... }      → { id }
//   GET  /v1/transcriptions/{id}                           → { status }
//   GET  /v1/transcriptions/{id}/transcript                → { tokens: [...] }
//   DELETE both
//
// The DELETEs are not tidiness. Audio is the most sensitive thing this product
// handles, OPS-5 promises the user it is gone on a schedule, and a promise that
// stops at our own storage boundary is not the promise we made.

import type { AudioInput, Transcriber, Transcript } from "../ports.ts";
import { ParseFailure, failureFromStatus } from "../errors.ts";

const NAME = "soniox";
const DEFAULT_BASE = "https://api.soniox.com";

export interface SonioxOptions {
  apiKey: string;
  /** From remote config (CFG-3), e.g. "stt-async-v5". No default in code. */
  model: string;
  baseUrl?: string;
  /** Overall budget for the whole upload → poll → fetch cycle. */
  timeoutMs?: number;
  pollIntervalMs?: number;
  /** Injectable so tests never touch the network. */
  fetchImpl?: typeof fetch;
}

interface SonioxToken { text?: string; language?: string }

export function createSonioxTranscriber(opts: SonioxOptions): Transcriber {
  const base = (opts.baseUrl ?? DEFAULT_BASE).replace(/\/+$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const pollMs = opts.pollIntervalMs ?? 1_000;

  const call = async (path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> => {
    const res = await doFetch(`${base}${path}`, {
      ...init,
      signal,
      headers: { Authorization: `Bearer ${opts.apiKey}`, ...(init.headers ?? {}) },
    });
    if (!res.ok) throw failureFromStatus(res.status, NAME, path);
    return res;
  };

  /** Best-effort: a failed cleanup must never mask the real result or error. */
  const cleanup = async (paths: string[]) => {
    for (const p of paths) {
      try { await call(p, { method: "DELETE" }); } catch { /* nothing to do about it */ }
    }
  };

  return {
    name: NAME,

    async transcribe(input: AudioInput, signal?: AbortSignal): Promise<Transcript> {
      if (input.bytes.byteLength === 0) throw new ParseFailure("empty_capture", NAME);
      const started = Date.now();
      const deadline = started + timeoutMs;
      let fileId: string | null = null;
      let transcriptionId: string | null = null;

      try {
        const form = new FormData();
        form.append("file", new Blob([input.bytes as BlobPart], { type: input.mimeType }), "capture");
        const uploaded = await call("/v1/files", { method: "POST", body: form }, signal);
        fileId = (await uploaded.json() as { id?: string }).id ?? null;
        if (!fileId) throw new ParseFailure("provider_error", NAME, "no file id");

        const created = await call("/v1/transcriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: opts.model,
            file_id: fileId,
            // Bangladeshi speech code-switches inside a single utterance, so
            // these are hints for a multilingual model — not a locale lock.
            language_hints: input.languageHints,
            enable_language_identification: true,
          }),
        }, signal);
        transcriptionId = (await created.json() as { id?: string }).id ?? null;
        if (!transcriptionId) throw new ParseFailure("provider_error", NAME, "no transcription id");

        for (;;) {
          if (signal?.aborted) throw new ParseFailure("cancelled", NAME);
          if (Date.now() > deadline) throw new ParseFailure("provider_timeout", NAME);

          const res = await call(`/v1/transcriptions/${transcriptionId}`, { method: "GET" }, signal);
          const body = await res.json() as { status?: string; error_message?: string };
          if (body.status === "completed") break;
          if (body.status === "error") {
            throw new ParseFailure("unreadable", NAME, body.error_message ? "provider reported error" : "");
          }
          await new Promise((r) => setTimeout(r, pollMs));
        }

        const tr = await call(`/v1/transcriptions/${transcriptionId}/transcript`, { method: "GET" }, signal);
        const body = await tr.json() as { tokens?: SonioxToken[] };
        const tokens = body.tokens ?? [];
        const text = tokens.map((t) => t.text ?? "").join("").trim();
        if (!text) throw new ParseFailure("unreadable", NAME, "empty transcript");

        const languages = [...new Set(tokens.map((t) => t.language).filter((l): l is string => !!l))];

        return {
          text,
          languages,
          stamp: {
            provider: NAME,
            model: opts.model,
            promptVersion: "n/a",
            schemaVersion: "n/a",
            attempt: 1,
            latencyMs: Date.now() - started,
          },
        };
      } finally {
        // Runs on success AND on failure: a capture that failed to transcribe
        // must not be the one copy we leave sitting at the vendor.
        const paths: string[] = [];
        if (transcriptionId) paths.push(`/v1/transcriptions/${transcriptionId}`);
        if (fileId) paths.push(`/v1/files/${fileId}`);
        await cleanup(paths);
      }
    },
  };
}

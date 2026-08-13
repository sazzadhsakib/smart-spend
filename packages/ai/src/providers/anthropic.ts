// @impl PAR-1 PAR-3 PAR-12
//
// Anthropic Extractor — the SECOND implementation of the port.
//
// It exists on purpose. A port with one implementation has never been tested as
// a port: the abstraction leaks and nobody notices until the day it has to be
// swapped under pressure. This adapter is what proves the seam is real, and it
// is why `registry.ts` can offer the founder's requested swap as a config value
// rather than a refactor.
//
// It is not the default path. Before making it one, smoke-test it against the
// live API — the structured-output parameter shape here follows PRD §5, and a
// second implementation whose only proof is a unit test with a fake client is
// proof that the port holds, not that the vendor call does.

import type { Extraction, Extractor, ExtractorInput, ExtractOptions } from "../ports.ts";
import { ParseFailure, failureFromStatus } from "../errors.ts";
import { SCHEMA_VERSION, buildJsonSchema } from "../schema.ts";
import { SYSTEM_PROMPT, userInstruction } from "../prompt.ts";

const NAME = "anthropic";

export interface AnthropicMessagesClient {
  messages: {
    create(body: Record<string, unknown>, opts?: { signal?: AbortSignal }): Promise<unknown>;
  };
}

export interface AnthropicOptions {
  apiKey?: string;
  client?: AnthropicMessagesClient;
  baseURL?: string;
  maxTokens?: number;
}

async function defaultClient(opts: AnthropicOptions): Promise<AnthropicMessagesClient> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  return new Anthropic({ apiKey: opts.apiKey, baseURL: opts.baseURL }) as unknown as AnthropicMessagesClient;
}

function readText(res: unknown): string | null {
  const r = res as { content?: Array<{ type?: string; text?: string }> };
  for (const part of r.content ?? []) {
    if (typeof part.text === "string" && part.text.length) return part.text;
  }
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function createAnthropicExtractor(opts: AnthropicOptions = {}): Extractor {
  let clientPromise: Promise<AnthropicMessagesClient> | null = null;
  const getClient = () => (clientPromise ??= opts.client ? Promise.resolve(opts.client) : defaultClient(opts));

  return {
    name: NAME,

    async extract(input: ExtractorInput, o: ExtractOptions, signal?: AbortSignal): Promise<Extraction> {
      if (!o.model) throw new ParseFailure("provider_error", NAME, "no model configured");
      const started = Date.now();
      const client = await getClient();

      const content = input.kind === "image"
        ? [
            { type: "text", text: userInstruction("image", o.market) },
            {
              type: "image",
              source: { type: "base64", media_type: input.mimeType, data: toBase64(input.bytes) },
            },
          ]
        : [{ type: "text", text: userInstruction("text", o.market) + "\n\n" + input.text }];

      let res: unknown;
      try {
        res = await client.messages.create({
          model: o.model,
          max_tokens: opts.maxTokens ?? 2048,
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content }],
          // No tools, same as every adapter (PAR-5).
          output_config: {
            format: {
              type: "json_schema",
              schema: buildJsonSchema({
                categorySlugs: o.market.categorySlugs,
                paymentMethods: o.market.paymentMethods,
                walletSlugs: o.market.walletSlugs,
              }),
            },
          },
        }, { signal });
      } catch (err) {
        throw translate(err);
      }

      const text = readText(res);
      if (!text) throw new ParseFailure("unreadable", NAME, "no output text");

      let parsed: unknown;
      try { parsed = JSON.parse(text); }
      catch { throw new ParseFailure("schema_invalid", NAME, "not json"); }

      const usage = (res as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;

      return {
        result: parsed as Extraction["result"],
        stamp: {
          provider: NAME,
          model: o.model,
          promptVersion: o.promptVersion,
          schemaVersion: SCHEMA_VERSION,
          attempt: o.attempt ?? 1,
          latencyMs: Date.now() - started,
          usage: { tokensIn: usage?.input_tokens, tokensOut: usage?.output_tokens },
        },
      };
    },
  };
}

function translate(err: unknown): ParseFailure {
  if (err instanceof ParseFailure) return err;
  const e = err as { status?: number; name?: string };
  if (e?.name === "AbortError") return new ParseFailure("cancelled", NAME);
  if (typeof e?.status === "number") return failureFromStatus(e.status, NAME);
  return new ParseFailure("provider_error", NAME, e?.name ?? "unknown");
}

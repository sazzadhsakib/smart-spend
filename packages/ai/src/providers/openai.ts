// @impl PAR-1 PAR-3 PAR-5 PAR-12
//
// OpenAI Extractor, via the official SDK's Responses API.
//
// Verified against the current docs rather than written from memory:
//   responses.create({ model, input, text: { format: { type: "json_schema",
//     name, schema, strict: true } } })
//   image parts are { type: "input_image", image_url: "data:...;base64,..." }
//   text parts are  { type: "input_text", text }
//
// Strict mode requires every property in `required` and additionalProperties
// false at every level — see schema.ts, which is written to satisfy that.
//
// The SDK is imported lazily so this module can be loaded, and the rest of the
// package tested, without the dependency present. `client` is injectable for
// the same reason: no test in this package touches a network.

import type { Extraction, Extractor, ExtractorInput, ExtractOptions } from "../ports.ts";
import { ParseFailure, failureFromStatus } from "../errors.ts";
import { SCHEMA_VERSION, buildJsonSchema } from "../schema.ts";
import { SYSTEM_PROMPT, userInstruction } from "../prompt.ts";

const NAME = "openai";

/** The slice of the SDK we use. Narrow on purpose: it is the swap surface. */
export interface OpenAIResponsesClient {
  responses: {
    create(body: Record<string, unknown>, opts?: { signal?: AbortSignal }): Promise<unknown>;
  };
}

export interface OpenAIOptions {
  apiKey?: string;
  /** Inject in tests, or to reuse a configured client. */
  client?: OpenAIResponsesClient;
  baseURL?: string;
}

async function defaultClient(opts: OpenAIOptions): Promise<OpenAIResponsesClient> {
  const { default: OpenAI } = await import("openai");
  return new OpenAI({ apiKey: opts.apiKey, baseURL: opts.baseURL }) as unknown as OpenAIResponsesClient;
}

/** The Responses API can return the text in a few shapes; take the first that has one. */
function readOutputText(res: unknown): string | null {
  const r = res as {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };
  if (typeof r.output_text === "string" && r.output_text.length) return r.output_text;
  for (const item of r.output ?? []) {
    for (const part of item.content ?? []) {
      if (typeof part.text === "string" && part.text.length) return part.text;
    }
  }
  return null;
}

function readUsage(res: unknown): { tokensIn?: number; tokensOut?: number } {
  const u = (res as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;
  return { tokensIn: u?.input_tokens, tokensOut: u?.output_tokens };
}

function toDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export function createOpenAIExtractor(opts: OpenAIOptions = {}): Extractor {
  let clientPromise: Promise<OpenAIResponsesClient> | null = null;
  const getClient = () => (clientPromise ??= opts.client ? Promise.resolve(opts.client) : defaultClient(opts));

  return {
    name: NAME,

    async extract(input: ExtractorInput, o: ExtractOptions, signal?: AbortSignal): Promise<Extraction> {
      if (!o.model) throw new ParseFailure("provider_error", NAME, "no model configured");
      const started = Date.now();
      const client = await getClient();

      const content = input.kind === "image"
        ? [
            { type: "input_text", text: userInstruction("image", o.market) },
            { type: "input_image", image_url: toDataUrl(input.bytes, input.mimeType), detail: "high" },
          ]
        : [{ type: "input_text", text: userInstruction("text", o.market) + "\n\n" + input.text }];

      let res: unknown;
      try {
        res = await client.responses.create({
          model: o.model,
          input: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content },
          ],
          // No tools. Ever. Receipt text is data (PAR-5), and a parser with a
          // tool is a parser that can be talked into using it.
          text: {
            format: {
              type: "json_schema",
              name: "smartspend_extraction",
              strict: true,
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

      const text = readOutputText(res);
      if (!text) throw new ParseFailure("unreadable", NAME, "no output text");

      let parsed: unknown;
      try { parsed = JSON.parse(text); }
      catch { throw new ParseFailure("schema_invalid", NAME, "not json"); }

      return {
        // Shape is checked by guard.ts, which validates every result against
        // our own schema rather than trusting the provider's strict flag.
        result: parsed as Extraction["result"],
        stamp: {
          provider: NAME,
          model: o.model,
          promptVersion: o.promptVersion,
          schemaVersion: SCHEMA_VERSION,
          attempt: o.attempt ?? 1,
          latencyMs: Date.now() - started,
          usage: readUsage(res),
        },
      };
    },
  };
}

function translate(err: unknown): ParseFailure {
  if (err instanceof ParseFailure) return err;
  const e = err as { status?: number; name?: string; message?: string };
  if (e?.name === "AbortError") return new ParseFailure("cancelled", NAME);
  if (typeof e?.status === "number") return failureFromStatus(e.status, NAME);
  return new ParseFailure("provider_error", NAME, e?.name ?? "unknown");
}

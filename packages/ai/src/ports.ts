// @impl PAR-12
//
// The two ports every AI call in SmartSpend goes through. Nothing below this
// line knows a vendor exists — no SDK type, no model ID, no provider-shaped
// field. Swapping a provider is one new file in ./providers plus a config
// value (PRD §12.13).
//
// Runtime-neutral on purpose: this package uses `fetch` and Web Crypto only, so
// the same source runs in a Supabase Edge Function (Deno) and under `node --test`.

import type { ExtractionResult } from "./schema.ts";

/** Where a value came from, stamped on every row for PAR-10 provenance. */
export interface ProviderStamp {
  /** Adapter name, e.g. "soniox" / "openai". Never a marketing name. */
  provider: string;
  /** Resolved at call time from remote config (CFG-3), never hardcoded. */
  model: string;
  promptVersion: string;
  schemaVersion: string;
  /** 1 for the first pass, 2 for the single permitted escalation (PAR-4). */
  attempt: number;
  latencyMs: number;
  /** Populated where the provider reports it; used by OPS-4, never estimated. */
  usage?: { tokensIn?: number; tokensOut?: number; audioSeconds?: number };
}

export interface AudioInput {
  bytes: Uint8Array;
  /** e.g. "audio/m4a" — what CAP-1 wrote to disk. */
  mimeType: string;
  /**
   * Languages that may appear, mixed freely inside one utterance. Bangladeshi
   * speech code-switches mid-sentence ("Star Kabab e chhoy sho chollish"), so
   * this is a hint list and never a single locale.
   */
  languageHints: string[];
}

export interface Transcript {
  text: string;
  /** Languages the provider actually identified, if it reports them. */
  languages: string[];
  stamp: ProviderStamp;
}

/** audio → text. */
export interface Transcriber {
  readonly name: string;
  transcribe(input: AudioInput, signal?: AbortSignal): Promise<Transcript>;
}

export type ExtractorInput =
  | { kind: "image"; bytes: Uint8Array; mimeType: string }
  | { kind: "text"; text: string };

/** Everything the extractor needs that is *market* or *config*, never code. */
export interface ExtractOptions {
  /** From remote config (CFG-3). There is deliberately no default in code. */
  model: string;
  promptVersion: string;
  market: MarketConfig;
  attempt?: number;
}

export interface MarketConfig {
  /** ISO-4217. Money is minor units + this code, end to end. */
  currencyCode: string;
  /** The enum the model must choose from — assembled per user (CFG-5). */
  categorySlugs: string[];
  paymentMethods: string[];
  walletSlugs: string[];
  /** IANA zone used to resolve a bare time to an instant. */
  timeZone: string;
}

export interface Extraction {
  result: ExtractionResult;
  stamp: ProviderStamp;
}

/** image or transcript → the §5 extraction schema. */
export interface Extractor {
  readonly name: string;
  extract(input: ExtractorInput, opts: ExtractOptions, signal?: AbortSignal): Promise<Extraction>;
}

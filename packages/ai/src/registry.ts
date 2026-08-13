// @impl PAR-4 PAR-12 CFG-3
//
// The only place a vendor gets chosen, and the only way an Extractor reaches
// calling code — always wrapped in guard(), never raw. That is what makes the
// security requirements structural: there is no code path that returns an
// unwrapped adapter, so a future provider cannot skip redaction, the
// untrusted-content envelope, or our own schema validation.
//
// Everything here is data from remote config (CFG-3). Changing provider or
// model is a config write, not a deploy.

import type { Extractor, ExtractOptions, Extraction, ExtractorInput, Transcriber } from "./ports.ts";
import { ParseFailure } from "./errors.ts";
import { guard, type GuardHooks } from "./guard.ts";
import { createOpenAIExtractor } from "./providers/openai.ts";
import { createAnthropicExtractor } from "./providers/anthropic.ts";
import { createSonioxTranscriber } from "./providers/soniox.ts";

export type ExtractorId = "openai" | "anthropic";
export type TranscriberId = "soniox";

export interface AiConfig {
  extractor: {
    provider: ExtractorId;
    /** Both come from remote config. Deliberately no default in code: a model
     *  ID baked into a repo is a repo that goes stale when a vendor ships. */
    primaryModel: string;
    escalationModel: string;
    /** Below this confidence on amount_minor, escalate once (PAR-4). */
    confidenceFloor: number;
    apiKey: string;
  };
  transcriber: {
    provider: TranscriberId;
    model: string;
    apiKey: string;
  };
}

export function createTranscriber(cfg: AiConfig["transcriber"]): Transcriber {
  switch (cfg.provider) {
    case "soniox":
      return createSonioxTranscriber({ apiKey: cfg.apiKey, model: cfg.model });
    default: {
      const never: never = cfg.provider;
      throw new Error(`unknown transcriber: ${never}`);
    }
  }
}

/** Always guarded. There is no unguarded accessor, and adding one is a bug. */
export function createExtractor(cfg: AiConfig["extractor"], hooks: GuardHooks = {}): Extractor {
  switch (cfg.provider) {
    case "openai":
      return guard(createOpenAIExtractor({ apiKey: cfg.apiKey }), hooks);
    case "anthropic":
      return guard(createAnthropicExtractor({ apiKey: cfg.apiKey }), hooks);
    default: {
      const never: never = cfg.provider;
      throw new Error(`unknown extractor: ${never}`);
    }
  }
}

/**
 * PAR-4: one first pass, and at most one escalation. Not a retry loop — a loop
 * is how a bad capture becomes an unbounded bill, and the whole no-auto-commit
 * design (REV-1) means a low-confidence result is safe to show a human anyway.
 */
export async function extractWithEscalation(
  extractor: Extractor,
  input: ExtractorInput,
  opts: Omit<ExtractOptions, "model" | "attempt">,
  cfg: Pick<AiConfig["extractor"], "primaryModel" | "escalationModel" | "confidenceFloor">,
  signal?: AbortSignal,
): Promise<{ extraction: Extraction; attempts: number; escalated: boolean }> {
  const first = await attempt(extractor, input, { ...opts, model: cfg.primaryModel, attempt: 1 }, signal);

  if (first.ok) {
    const lowest = lowestConfidence(first.value);
    if (lowest >= cfg.confidenceFloor) return { extraction: first.value, attempts: 1, escalated: false };
  } else if (!first.error.retryable) {
    // A non-retryable failure escalated is a second bill for the same answer.
    throw first.error;
  }

  const second = await attempt(extractor, input, { ...opts, model: cfg.escalationModel, attempt: 2 }, signal);
  if (second.ok) return { extraction: second.value, attempts: 2, escalated: true };

  // Both attempts failed. PAR-9 takes it from here: the row still exists, with
  // its evidence attached and the manual form one tap away.
  throw second.error;
}

async function attempt(
  extractor: Extractor, input: ExtractorInput, opts: ExtractOptions, signal?: AbortSignal,
): Promise<{ ok: true; value: Extraction } | { ok: false; error: ParseFailure }> {
  try {
    return { ok: true, value: await extractor.extract(input, opts, signal) };
  } catch (err) {
    if (err instanceof ParseFailure) return { ok: false, error: err };
    throw err;
  }
}

/** The weakest link decides: one shaky amount is enough to warrant a better look. */
function lowestConfidence(e: Extraction): number {
  const txns = e.result.transactions;
  if (txns.length === 0) return 1;
  return Math.min(...txns.map((t) => t.confidence));
}

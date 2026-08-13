// @impl PAR-12
// The package's public surface. Note what is NOT exported: no vendor SDK type,
// no raw (unguarded) extractor, no model ID. Calling code cannot reach past the
// ports even by accident.

export type {
  AudioInput, Extraction, Extractor, ExtractorInput, ExtractOptions,
  MarketConfig, ProviderStamp, Transcriber, Transcript,
} from "./ports.ts";

export type {
  ExtractedTransaction, ExtractionResult, ParseStatus, Direction, WalletTxnType,
} from "./schema.ts";
export { SCHEMA_VERSION, buildJsonSchema, validateExtraction, evidenceAppearsInSource } from "./schema.ts";

export { ParseFailure, FAILURE_ROUTE, failureFromStatus } from "./errors.ts";
export type { ParseFailureCode } from "./errors.ts";

export { redactText, looksLikeInstruction, wrapUntrusted } from "./redact.ts";
export { guard } from "./guard.ts";
export type { GuardHooks } from "./guard.ts";

export { PROMPT_VERSION, SYSTEM_PROMPT, userInstruction } from "./prompt.ts";

export { createExtractor, createTranscriber, extractWithEscalation } from "./registry.ts";
export type { AiConfig, ExtractorId, TranscriberId } from "./registry.ts";

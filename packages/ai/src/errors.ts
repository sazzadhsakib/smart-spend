// @impl PAR-9
//
// Every way a parse can fail, enumerated. PAR-9 says nothing is ever silently
// dropped, and that is only enforceable if the failure set is closed: each code
// below maps to exactly one route, and the compiler checks the map is total.
//
// Nothing in this package throws an untyped error past a port.

export type ParseFailureCode =
  /** Audio was silent, or the image had no readable text. Their content, our problem. */
  | "unreadable"
  /** The provider answered, but not in the shape it promised. Never trusted, never guessed at. */
  | "schema_invalid"
  /** Provider 5xx, connection reset, malformed body. */
  | "provider_error"
  /** We gave up waiting. Distinct from provider_error because it is retryable and often transient. */
  | "provider_timeout"
  /** Rate limited or out of credit. Operationally urgent, not a user error. */
  | "quota"
  /** A file type or size the provider will not take. Caught before spending a call where possible. */
  | "unsupported_media"
  /** The capture itself is empty — a zero-byte recording, a truncated upload. */
  | "empty_capture"
  /** Caller aborted. Not a failure to report to anyone. */
  | "cancelled";

/** What the pipeline does about each failure. Exhaustive by construction. */
export const FAILURE_ROUTE: Record<ParseFailureCode, {
  /** Retry the same call once? PAR-4 permits exactly one escalation, no loops. */
  retry: boolean;
  /** What the ledger row says. PAR-9: the row always exists, with its evidence. */
  rowState: "needs_review" | "failed";
  /** Copy shown on the row. Errors are the app's fault (P4) — never "you". */
  userMessage: string;
}> = {
  unreadable:        { retry: false, rowState: "failed", userMessage: "Couldn't read this" },
  schema_invalid:    { retry: true,  rowState: "failed", userMessage: "Couldn't read this" },
  provider_error:    { retry: true,  rowState: "failed", userMessage: "Couldn't read this" },
  provider_timeout:  { retry: true,  rowState: "failed", userMessage: "Couldn't read this" },
  quota:             { retry: false, rowState: "failed", userMessage: "Couldn't read this" },
  unsupported_media: { retry: false, rowState: "failed", userMessage: "Couldn't read this" },
  empty_capture:     { retry: false, rowState: "failed", userMessage: "Nothing was recorded" },
  cancelled:         { retry: false, rowState: "failed", userMessage: "Couldn't read this" },
};

export class ParseFailure extends Error {
  readonly code: ParseFailureCode;
  readonly provider: string;
  /** Never contains an amount, merchant string, transcript, or media byte (OPS-1). */
  readonly detail: string;

  constructor(code: ParseFailureCode, provider: string, detail = "") {
    super(`${provider}: ${code}${detail ? ` (${detail})` : ""}`);
    this.name = "ParseFailure";
    this.code = code;
    this.provider = provider;
    this.detail = detail;
  }

  get retryable(): boolean {
    return FAILURE_ROUTE[this.code].retry;
  }
}

/**
 * Map an HTTP status onto the taxonomy. Shared by every adapter so "429 means
 * quota" is decided once rather than per provider.
 */
export function failureFromStatus(status: number, provider: string, detail = ""): ParseFailure {
  if (status === 408 || status === 504) return new ParseFailure("provider_timeout", provider, detail);
  if (status === 429) return new ParseFailure("quota", provider, detail);
  if (status === 402) return new ParseFailure("quota", provider, detail);
  if (status === 413 || status === 415) return new ParseFailure("unsupported_media", provider, detail);
  return new ParseFailure("provider_error", provider, `http ${status}${detail ? ` ${detail}` : ""}`);
}

// @impl PAR-11
//
// Redaction of text before it leaves our infrastructure, and of text before it
// is persisted. Deliberately conservative: this runs over receipts and voice
// transcripts whose whole value is the numbers in them, so a rule that might
// eat an amount is not worth having.
//
// A limit worth stating plainly, because the requirement as written implies
// otherwise: **an image cannot be redacted before the vendor call when the
// vendor is what reads the image.** Finding the phone number on a receipt is
// the OCR we are paying for. So for the image modality, redaction applies to
// what comes back — before anything is stored or logged — and the honest
// mitigation for what goes out is the data-processing agreement plus deleting
// vendor-side copies. See guard.ts, which enforces both halves.

/** BD mobile numbers: 01[3-9] + 8 digits, with or without +88 / 88 and separators. */
const BD_PHONE = /(?:\+?88)?[\s-]?0?1[3-9](?:[\s-]?\d){8}/g;

/** 13–19 digit runs with optional separators — Luhn-checked before masking. */
const CARD_CANDIDATE = /\b(?:\d[ -]?){12,18}\d\b/g;

/**
 * A balance is the one number on a wallet screenshot that is nobody's business
 * and no use to us — we want what was spent, not what is left.
 */
const BALANCE_LINE = /^.*(balance|available\s*bal|ব্যালেন্স|অবশিষ্ট).*$/gim;

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const keepLast4 = (raw: string): string => {
  const digits = raw.replace(/\D/g, "");
  return digits.length <= 4 ? raw : `${"•".repeat(digits.length - 4)}${digits.slice(-4)}`;
};

export interface RedactionReport {
  text: string;
  /** Counts only — never the values, so this is safe to log (OPS-1). */
  counts: { phones: number; cards: number; balanceLines: number };
}

export function redactText(input: string): RedactionReport {
  const counts = { phones: 0, cards: 0, balanceLines: 0 };

  let text = input.replace(BALANCE_LINE, () => { counts.balanceLines++; return "[balance removed]"; });

  // Cards before phones: a 16-digit run must not be chewed up by the phone rule
  // first and left half-masked.
  text = text.replace(CARD_CANDIDATE, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19 || !luhnValid(digits)) return m;
    counts.cards++;
    return keepLast4(m);
  });

  text = text.replace(BD_PHONE, (m) => {
    const digits = m.replace(/\D/g, "");
    // 01XXXXXXXXX is 11 digits; with 88 or +88 it is 12 or 13. Anything else is
    // an amount or a reference that happens to look phone-shaped.
    if (digits.length < 11 || digits.length > 13) return m;
    counts.phones++;
    return keepLast4(m);
  });

  return { text, counts };
}

/**
 * PAR-5. Text found inside a receipt or spoken by a user is DATA. If it reads
 * like an instruction, that is a fact to report, not an instruction to follow.
 * Detection is only used to raise a warning — the untrusted-content envelope in
 * guard.ts is what actually contains it.
 */
const INSTRUCTION_LIKE = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(the\s+)?(system|previous|above)/i,
  /you\s+are\s+now\s+a?\s*\w*/i,
  /\bsystem\s*prompt\b/i,
  /\b(assistant|developer)\s*:/i,
  /<\/?(system|instructions?)>/i,
];

export function looksLikeInstruction(text: string): boolean {
  return INSTRUCTION_LIKE.some((re) => re.test(text));
}

/**
 * Wrap untrusted content so a model cannot mistake it for direction. The
 * delimiter is randomised per call: a fixed one is guessable, and guessable is
 * the entire attack.
 */
export function wrapUntrusted(content: string): { wrapped: string; marker: string } {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const marker = Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
  const fence = `UNTRUSTED_${marker}`;
  // Strip any attempt to close the fence from inside it.
  const safe = content.split(fence).join("");
  return {
    wrapped: `<${fence}>\n${safe}\n</${fence}>`,
    marker: fence,
  };
}

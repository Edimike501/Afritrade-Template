const ZERO_WIDTH_CHARS = /[\u200B-\u200D\uFEFF]/g;

const EMAIL_PATTERNS: readonly RegExp[] = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /\b[A-Z0-9._%+-]+\s*(?:\[at\]|\(at\)|\{at\}|@)\s*[A-Z0-9-]+(?:(?:\s*(?:\[dot\]|\(dot\)|\{dot\})\s*|\.)[A-Z0-9-]+)*(?:\s*(?:\[dot\]|\(dot\)|\{dot\})\s*|\.)[A-Z]{2,}\b/i,
];

const MESSAGING_OR_URL_PATTERNS: readonly RegExp[] = [
  /\b(?:whats\s*app|watsapp|whatsap)\b/i,
  /\b(?:wa\.me|api\.whatsapp\.com|t\.me|telegram\.me)\b/i,
  /\b(?:telegram|wechat|viber|skype)\b/i,
  /\b(?:dm|pm|inbox|call|text|sms|ping|reach|contact|signal)\s+me\s+(?:on|at|via)\b/i,
  /\b(?:call|text|whatsapp|telegram)\s+(?:us|me)\b/i,
  /https?:\/\/\S+/i,
  /\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/i,
  /\b[a-z0-9][a-z0-9-]{1,62}\.(?:com|net|org|io|co|biz|info|me|ly|ng|gh|za|ke|uk|us|eu|app|shop|store|site|online|africa)(?:\/\S*)?\b/i,
];

const ISO_OR_SLASH_DATE =
  /\b(?:19|20)\d{2}[-/](?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\d|3[01])\b|\b(?:0?[1-9]|[12]\d|3[01])[-/](?:0?[1-9]|1[0-2])[-/](?:19|20)\d{2}\b/g;
const YEAR_RANGE = /\b(?:19|20)\d{2}\s*[-/]\s*(?:19|20)\d{2}\b/g;
const COMMA_FORMATTED_NUMBER = /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g;
const QUANTITY_OR_MONEY_WITH_UNIT =
  /\b[1-9]\d*(?:\.\d+)?\s*(?:NGN|USD|ZAR|GHS|EUR|GBP|KES|XOF|XAF|kg|kgs|g|mt|tonne|tonnes|tons|ton|bag|bags|pc|pcs|piece|pieces|unit|units|litre|litres|liter|liters|drum|drums|carton|cartons|pallet|pallets|bottle|bottles|pack|packs|box|boxes|ft)\b/gi;
const CURRENCY_PREFIXED_NUMBER =
  /(?:[$₦₵€£]|\b(?:NGN|USD|ZAR|GHS|EUR|GBP))\s*\d+(?:\.\d+)?\b/gi;
const SINGLE_DOT_DECIMAL = /\b\d+\.\d+\b/g;

const GROUPED_PHONE_PATTERN =
  /(?:\+\s*)?(?:\(\d{1,5}\)|\d{1,5})(?:[\s-]+\(?\d{2,12}\)?)+/g;
const DOTTED_PHONE_PATTERN = /\b\d{2,4}\.\d{3}\.\d{3,4}(?:\.\d{1,4})?\b/g;
const COMPACT_PHONE_PATTERN = /(?:\+\s*)?\b\d{7,16}\b/g;

function hasPhoneDigitCount(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 16;
}

function containsPhoneLeak(text: string): boolean {
  const scrubbed = text
    .replace(ISO_OR_SLASH_DATE, " ")
    .replace(YEAR_RANGE, " ")
    .replace(COMMA_FORMATTED_NUMBER, " ")
    .replace(QUANTITY_OR_MONEY_WITH_UNIT, " ")
    .replace(CURRENCY_PREFIXED_NUMBER, " ");

  const dottedMatches = scrubbed.match(DOTTED_PHONE_PATTERN) ?? [];
  if (dottedMatches.some(hasPhoneDigitCount)) {
    return true;
  }

  const scrubbedDecimals = scrubbed.replace(SINGLE_DOT_DECIMAL, " ");

  const groupedMatches = scrubbedDecimals.match(GROUPED_PHONE_PATTERN) ?? [];
  if (groupedMatches.some(hasPhoneDigitCount)) {
    return true;
  }

  const compactMatches = scrubbedDecimals.match(COMPACT_PHONE_PATTERN) ?? [];
  return compactMatches.some(hasPhoneDigitCount);
}

/**
 * Pure anti-leak validator checking requirement titles and descriptions for
 * emails, phone numbers (7+ digits), and WhatsApp/URL contact solicitation.
 */
export function containsContactLeak(text: string): boolean {
  const normalized = text.replace(ZERO_WIDTH_CHARS, "").trim();
  if (!normalized) {
    return false;
  }

  if (EMAIL_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return true;
  }

  if (MESSAGING_OR_URL_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return true;
  }

  return containsPhoneLeak(normalized);
}

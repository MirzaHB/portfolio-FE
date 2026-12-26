// Block syntax at the start of a line, or unmistakable inline syntax. Kept
// strict, so ordinary text with a stray * or _ is pasted exactly as it is.
const PATTERNS = [
  /^#{1,6}\s+\S/m,
  /^\s*[-*+]\s+\S/m,
  /^\s*\d+[.)]\s+\S/m,
  /^>\s?\S/m,
  /^(```|~~~)/m,
  /^\|.+\|\s*$/m,
  /\[[^\]\n]+\]\([^)\s]+\)/,
  /\*\*[^\s*][^*\n]*\*\*/,
  /`[^`\n]+`/,
];

export const looksLikeMarkdown = (text: string): boolean => PATTERNS.some(p => p.test(text));

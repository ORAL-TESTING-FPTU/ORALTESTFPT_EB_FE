const COVER_TONES = 6;
const COVER_PATTERNS = 4;

/** Stable small hash so every subject keeps the same cover colour and pattern. */
function hashCode(value: string) {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/** CSS classes for a subject's generated cover (styles live in app/globals.css). */
export function subjectCoverClass(code: string) {
  const hash = hashCode(code);
  const tone = hash % COVER_TONES;
  const pattern = Math.floor(hash / COVER_TONES) % COVER_PATTERNS;
  return `subject-cover tone-${tone} pattern-${pattern}`;
}

/**
 * U12 — strip secrets/PII from endpoint URLs for support packs.
 * Keep origin + pathname; drop username/password, query, hash.
 */

const MAX_INVALID = 200;

/**
 * Redact an LLM endpoint URL for diagnostics export.
 * Valid URL → `origin + pathname` (no userinfo/query/hash).
 * Invalid → truncated string without `?`/`#` (and without `user:pass@` if present).
 */
export function redactEndpointUrl(url: string): string {
  const raw = (url ?? '').trim();
  if (!raw) return '';

  try {
    const u = new URL(raw);
    // URL.origin already omits userinfo; pathname keeps path only.
    return `${u.origin}${u.pathname}`;
  } catch {
    // Invalid URL: drop query/hash and obvious userinfo, truncate.
    let s = raw.split(/[?#]/, 1)[0] ?? '';
    s = s.replace(/\/\/([^/@\s]+)@/g, '//');
    if (s.length > MAX_INVALID) s = s.slice(0, MAX_INVALID);
    return s || '(invalid-url)';
  }
}

/**
 * Classify a probe failure into a short kind — never return full error bodies.
 */
export function classifyProbeError(err: unknown): string {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  if (!msg.trim()) return 'unknown';
  if (msg.includes('timeout') || msg.includes('timed out') || msg.includes('time out')) return 'timeout';
  if (msg.includes('econnrefused') || msg.includes('connection refused') || msg.includes('refused'))
    return 'connection_refused';
  if (msg.includes('enotfound') || msg.includes('dns') || msg.includes('getaddrinfo')) return 'dns';
  if (msg.includes('certificate') || msg.includes('ssl') || msg.includes('tls')) return 'tls';
  if (msg.includes('401') || msg.includes('403') || msg.includes('unauthorized') || msg.includes('forbidden'))
    return 'auth';
  if (msg.includes('404') || msg.includes('not found')) return 'not_found';
  if (msg.includes('500') || msg.includes('502') || msg.includes('503') || msg.includes('504')) return 'server';
  if (msg.includes('abort')) return 'aborted';
  if (msg.includes('network') || msg.includes('fetch failed') || msg.includes('failed to fetch')) return 'network';
  return 'error';
}

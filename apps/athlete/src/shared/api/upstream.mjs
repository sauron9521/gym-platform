/**
 * Server-only origin validation; never derive the destination from a request.
 * @param {string | undefined} configured
 */
export function getApiUpstreamOrigin(
  configured,
  { requireConfigured = process.env.NODE_ENV === 'production' } = {},
) {
  const value = configured?.trim();
  if (!value) {
    if (requireConfigured) {
      throw new Error(
        'OVRANTO_API_INTERNAL_URL (or GYM_API_INTERNAL_URL) must be explicitly configured in production',
      );
    }
    return 'http://localhost:3001';
  }

  // Reject even empty query/fragment delimiters and paths normalized away by URL.
  // Errors must never include configured values (including malformed credentials).
  const invalid = () =>
    new Error(
      'OVRANTO_API_INTERNAL_URL (or GYM_API_INTERNAL_URL) must be an HTTP(S) origin without credentials or path',
    );
  if (!/^https?:\/\/[^\s/?#\\@]+\/?$/i.test(value)) throw invalid();
  let url;
  try {
    url = new URL(value);
  } catch {
    throw invalid();
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw invalid();
  }
  return url.origin;
}

/**
 * NR009 transition: validate both nonblank aliases before selecting either.
 * The app-local reader is shared by build rewrites and server-side requests.
 * @param {{ OVRANTO_API_INTERNAL_URL?: string, GYM_API_INTERNAL_URL?: string }} env
 * @returns {string | undefined}
 */
export function readConfiguredApiOrigin(env = process.env) {
  const canonical = env.OVRANTO_API_INTERNAL_URL?.trim();
  const legacy = env.GYM_API_INTERNAL_URL?.trim();
  const preferred = canonical
    ? getApiUpstreamOrigin(canonical, { requireConfigured: true })
    : undefined;
  const fallback = legacy ? getApiUpstreamOrigin(legacy, { requireConfigured: true }) : undefined;
  if (preferred && fallback && preferred !== fallback) {
    throw new Error('OVRANTO_API_INTERNAL_URL and GYM_API_INTERNAL_URL disagree');
  }
  return preferred ?? fallback;
}

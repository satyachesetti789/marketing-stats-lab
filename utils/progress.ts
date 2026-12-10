/** Safe localStorage progress parsing: deduplicated and restricted to known IDs. */

export function parseStoredIds(raw: string | null, allowedIds: ReadonlySet<string>): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && allowedIds.has(item)) seen.add(item);
    }
    return [...seen];
  } catch {
    return [];
  }
}

export function toggleId(ids: readonly string[], id: string, allowedIds: ReadonlySet<string>): string[] {
  if (!allowedIds.has(id)) return [...ids];
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

export const APP_MODES = ['home', 'ab', 'mmm', 'reach', 'incrementality', 'roadmap', 'build'] as const;
export type AppMode = (typeof APP_MODES)[number];

/** Accepts #ab, #/ab, or #roadmap/ (optionally URI-encoded); unknown slugs fall back to home. */
export function parseRouteHash(hash: string): AppMode {
  const raw = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  let slug = raw;
  try {
    slug = decodeURIComponent(raw);
  } catch {
    return 'home';
  }
  return (APP_MODES as readonly string[]).includes(slug) ? (slug as AppMode) : 'home';
}

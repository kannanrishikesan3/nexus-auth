/**
 * Pluggable GeoIP resolution. Swap the body for a MaxMind/ipapi lookup in production;
 * kept as a no-op resolver here so the auth flow doesn't hard-depend on a geo database.
 */
export function resolveLocation(_ipAddress: string): string | null {
  return null;
}

/** Accepts any plain params object — named interfaces without an index signature are fine too. */
export function toQueryString(params: object): string {
  const usable = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  if (!usable.length) return '';
  return `?${new URLSearchParams(usable as [string, string][]).toString()}`;
}

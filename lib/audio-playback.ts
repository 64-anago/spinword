export const playbackRates = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function audioSource(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim().startsWith("//") ? "https:" + value.trim() : value.trim());
    // Dictionary API examples include third-party recordings with no explicit
    // recording license. Use device speech for these hosts until rights are confirmed.
    if (/(^|\.)(gstatic\.com|google\.com|dictionaryapi\.dev)$/i.test(url.hostname)) return undefined;
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch { return undefined; }
}

export function playbackRate(value: number): number {
  return Number.isFinite(value) ? Math.min(2, Math.max(0.5, value)) : 1;
}

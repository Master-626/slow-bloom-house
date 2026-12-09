/** One shared day/night boundary for the scene, fallback, and accessible labels. */
export function isNightHour(hour: number): boolean {
  if (!Number.isFinite(hour)) return false;
  const localHour = ((hour % 24) + 24) % 24;
  return localHour < 6 || localHour >= 19;
}

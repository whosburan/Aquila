/** Start times of the last hour's rounds. Kept on globalThis, because each route is bundled on its own. */
const store = globalThis as typeof globalThis & { aquilaRuns?: number[] };
const HOUR = 3_600_000;

/**
 * Counts one round against RUNS_PER_HOUR, which protects the paid credit when the app is open to
 * everyone. Returns the minutes to wait if the hour is used up. Without the variable there is no limit.
 */
export function takeRun(now = Date.now(), limit = Number(process.env.RUNS_PER_HOUR)): number {
  if (!(limit > 0)) return 0;
  const recent = (store.aquilaRuns ?? []).filter((at) => now - at < HOUR);
  const full = recent.length >= limit;
  store.aquilaRuns = full ? recent : [...recent, now];
  return full ? Math.ceil((recent[0] + HOUR - now) / 60_000) : 0;
}

export const limitMessage = (minutes: number) =>
  `The agents are fully booked this hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or open the demo case.`;

/**
 * Pure timing math shared by the timer, stats and dashboard pages, following
 * the WCA regulations: averages drop the best and worst attempts, a +2 adds
 * two seconds, and a DNF ranks behind every finished solve.
 */

export type Penalty = "none" | "+2" | "dnf"

export interface TimedSolve {
  /** Raw measured time in milliseconds, before any penalty. */
  time: number
  penalty?: Penalty
}

/** `null` means "not enough solves"; `Infinity` means DNF. */
export type AverageResult = number | null

/** Time that counts for rankings: +2 applied, DNF as Infinity. */
export function effectiveTime(solve: TimedSolve): number {
  if (solve.penalty === "dnf") return Infinity
  return solve.penalty === "+2" ? solve.time + 2000 : solve.time
}

export function formatTime(ms: number): string {
  if (!Number.isFinite(ms)) return "DNF"
  const totalSeconds = Math.floor(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const hundredths = Math.floor((ms % 1000) / 10)
    .toString()
    .padStart(2, "0")
  if (minutes > 0) return `${minutes}:${seconds.toString().padStart(2, "0")}.${hundredths}`
  return `${seconds}.${hundredths}`
}

/** Penalty-aware display, e.g. "12.34", "14.34+" or "DNF". */
export function formatSolve(solve: TimedSolve): string {
  return formatTime(effectiveTime(solve)) + (solve.penalty === "+2" ? "+" : "")
}

export function formatAverage(average: AverageResult): string {
  return average === null ? "-" : formatTime(average)
}

/** Attempts dropped from each end: 1 for Ao5/Ao12, 5% for longer averages. */
function trimCount(count: number): number {
  return Math.ceil(count * 0.05)
}

function trimmedMean(times: number[]): number {
  const trim = trimCount(times.length)
  // Not a - b: Infinity - Infinity is NaN, which would scramble the order.
  const counted = [...times]
    .sort((a, b) => (a === b ? 0 : a < b ? -1 : 1))
    .slice(trim, times.length - trim)
  return counted.reduce((sum, time) => sum + time, 0) / counted.length
}

/** Average of the most recent `count` solves. Expects newest first. */
export function currentAverage(solves: TimedSolve[], count: number): AverageResult {
  if (solves.length < count) return null
  return trimmedMean(solves.slice(0, count).map(effectiveTime))
}

/** Best average over any `count` consecutive solves. */
export function bestAverage(solves: TimedSolve[], count: number): AverageResult {
  if (solves.length < count) return null
  const times = solves.map(effectiveTime)
  let best = Infinity
  for (let start = 0; start + count <= times.length; start++) {
    best = Math.min(best, trimmedMean(times.slice(start, start + count)))
  }
  return best
}

export function bestSingle(solves: TimedSolve[]): AverageResult {
  if (solves.length === 0) return null
  return solves.reduce((best, solve) => Math.min(best, effectiveTime(solve)), Infinity)
}

/** Mean of finished solves only; DNFs have no time to average. */
export function mean(solves: TimedSolve[]): AverageResult {
  const finished = solves.map(effectiveTime).filter(Number.isFinite)
  if (finished.length === 0) return null
  return finished.reduce((sum, time) => sum + time, 0) / finished.length
}

export const INSPECTION_MS = 15_000

/** WCA inspection penalty: over 15s is +2, over 17s is a DNF. */
export function inspectionPenalty(elapsedMs: number): Penalty {
  if (elapsedMs > INSPECTION_MS + 2000) return "dnf"
  return elapsedMs > INSPECTION_MS ? "+2" : "none"
}

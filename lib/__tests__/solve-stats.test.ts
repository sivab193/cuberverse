import { describe, expect, it } from "vitest"
import {
  bestAverage,
  bestSingle,
  currentAverage,
  effectiveTime,
  formatAverage,
  formatSolve,
  formatTime,
  inspectionPenalty,
  mean,
  type TimedSolve,
} from "@/lib/solve-stats"

const solves = (...times: number[]): TimedSolve[] => times.map((time) => ({ time }))
const dnf = (time: number): TimedSolve => ({ time, penalty: "dnf" })

describe("solve stats", () => {
  it("formats seconds, minutes and DNF", () => {
    expect(formatTime(9_876)).toBe("9.87")
    expect(formatTime(65_040)).toBe("1:05.04")
    expect(formatTime(Infinity)).toBe("DNF")
    expect(formatSolve({ time: 10_000, penalty: "+2" })).toBe("12.00+")
    expect(formatAverage(null)).toBe("-")
  })

  it("drops the best and worst solve from an Ao5", () => {
    // A plain mean would be 28s; the WCA average is (10+11+12)/3.
    expect(currentAverage(solves(10_000, 11_000, 12_000, 7_000, 100_000), 5)).toBe(11_000)
    expect(currentAverage(solves(1, 2, 3, 4), 5)).toBeNull()
  })

  it("allows one DNF in an average but not two", () => {
    const one = [...solves(10_000, 11_000, 12_000, 7_000), dnf(1_000)]
    expect(currentAverage(one, 5)).toBe(11_000)
    const two = [...solves(10_000, 11_000, 12_000), dnf(1_000), dnf(1_000)]
    expect(currentAverage(two, 5)).toBe(Infinity)
  })

  it("trims five solves from each end of an Ao100", () => {
    const list = solves(...Array.from({ length: 100 }, (_, i) => (i < 95 ? 10_000 : 90_000)))
    expect(currentAverage(list, 100)).toBe(10_000)
  })

  it("uses the newest solves for the current average and any window for the best", () => {
    const list = solves(20, 20, 20, 20, 20, 10, 10, 10, 10, 10)
    expect(currentAverage(list, 5)).toBe(20)
    expect(bestAverage(list, 5)).toBe(10)
  })

  it("applies penalties to singles and means", () => {
    expect(effectiveTime({ time: 1_000, penalty: "+2" })).toBe(3_000)
    expect(bestSingle([dnf(500), ...solves(900)])).toBe(900)
    expect(mean([dnf(500), ...solves(1_000, 3_000)])).toBe(2_000)
    expect(mean([dnf(500)])).toBeNull()
  })

  it("follows the WCA inspection limits", () => {
    expect(inspectionPenalty(15_000)).toBe("none")
    expect(inspectionPenalty(15_001)).toBe("+2")
    expect(inspectionPenalty(17_001)).toBe("dnf")
  })
})

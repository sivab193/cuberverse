"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { RefreshCw, Trash2, X } from "lucide-react"
import { Navigation } from "@/components/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { useKeepAwake } from "@/lib/keep-awake"
import { createLocalStore, useLocalStore } from "@/lib/local-store"
import { generateScramble, scrambleToString } from "@/lib/scramble"
import {
  INSPECTION_MS,
  bestAverage,
  bestSingle,
  currentAverage,
  effectiveTime,
  formatAverage,
  formatSolve,
  formatTime,
  inspectionPenalty,
  type Penalty,
} from "@/lib/solve-stats"
import { loadCubingScramble } from "@/lib/solver/cubing-loader"
import { useSolves } from "@/lib/user-data"
import { cn } from "@/lib/utils"

/**
 * idle → (inspecting) → holding → ready → running → idle.
 * "holding" is the short press before the timer arms, so a stray tap can't
 * start a solve.
 */
type Phase = "idle" | "inspecting" | "holding" | "ready" | "running"

const CUBE_TYPES = ["2x2", "3x3", "4x4", "5x5", "6x6", "7x7", "pyraminx"] as const
const HOLD_MS = 300
const SCRAMBLE_TIMEOUT_MS = 15_000
const SHOWN_SOLVES = 50

const cubeLabel = (type: string) => (type === "pyraminx" ? "Pyraminx" : type)

/** WCA event ids for cubing.js random-state scrambles. */
const EVENT_IDS: Record<string, string> = {
  "2x2": "222",
  "3x3": "333",
  "4x4": "444",
  "5x5": "555",
  "6x6": "666",
  "7x7": "777",
  pyraminx: "pyram",
}

const cubeTypeStore = createLocalStore<string>("cuberverse.timer.cube", "3x3", (raw) =>
  typeof raw === "string" && raw in EVENT_IDS ? raw : "3x3",
)
const inspectionStore = createLocalStore("cuberverse.timer.inspection", false, (raw) => raw === true)

/** WCA random-state scramble, falling back to random moves if the generator fails or stalls. */
async function fetchScramble(cubeType: string): Promise<string> {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    const { randomScrambleForEvent } = await loadCubingScramble()
    const alg = await Promise.race([
      randomScrambleForEvent(EVENT_IDS[cubeType]),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Scramble timed out")), SCRAMBLE_TIMEOUT_MS)
      }),
    ])
    return alg.toString()
  } catch {
    return scrambleToString(generateScramble(cubeType))
  } finally {
    clearTimeout(timeout)
  }
}

export default function TimerPage() {
  const { solves: allSolves, error, addSolve, setPenalty, deleteSolves } = useSolves()
  const cubeType = useLocalStore(cubeTypeStore)
  const inspection = useLocalStore(inspectionStore)

  const [scramble, setScramble] = useState("")
  const [phase, setPhaseState] = useState<Phase>("idle")
  const [elapsed, setElapsed] = useState(0)
  const [inspected, setInspected] = useState(0)
  const [hasSolved, setHasSolved] = useState(false)
  // Drives the on-screen hint only; keyboard and touch both always work.
  const [isTouch, setIsTouch] = useState(false)

  // Input handlers can fire several times between renders, so they read the
  // phase from a ref; the state copy is what gets drawn.
  const phaseRef = useRef<Phase>("idle")
  const startedAt = useRef(0)
  const inspectionStartedAt = useRef<number | null>(null)
  const penaltyRef = useRef<Penalty>("none")
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // The next scramble is generated ahead, so it appears instantly after a solve.
  const prefetchRef = useRef<{ cubeType: string; promise: Promise<string> } | null>(null)
  const scrambleSeq = useRef(0)

  const solves = useMemo(
    () => allSolves.filter((solve) => solve.cubeType === cubeType),
    [allSolves, cubeType],
  )
  const latest = solves[0]
  // Memoized because the page re-renders every frame while the clock runs.
  const { best, stats } = useMemo(() => {
    const best = bestSingle(solves)
    return {
      best,
      stats: [
        { label: "Best", value: formatAverage(best) },
        { label: "Ao5", value: formatAverage(currentAverage(solves, 5)) },
        { label: "Ao12", value: formatAverage(currentAverage(solves, 12)) },
        { label: "Best Ao5", value: formatAverage(bestAverage(solves, 5)) },
        { label: "Best Ao12", value: formatAverage(bestAverage(solves, 12)) },
        { label: "Solves", value: String(solves.length) },
      ],
    }
  }, [solves])

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next
    setPhaseState(next)
  }, [])

  const newScramble = useCallback(() => {
    const seq = ++scrambleSeq.current
    setScramble("")
    const prefetched = prefetchRef.current
    const promise =
      prefetched?.cubeType === cubeType ? prefetched.promise : fetchScramble(cubeType)
    prefetchRef.current = null
    void promise.then((next) => {
      if (seq !== scrambleSeq.current) return
      setScramble(next)
      prefetchRef.current = { cubeType, promise: fetchScramble(cubeType) }
    })
  }, [cubeType])

  useEffect(() => {
    newScramble()
  }, [newScramble])

  useEffect(() => {
    setIsTouch(window.matchMedia("(pointer: coarse)").matches)
    return () => clearTimeout(holdTimer.current)
  }, [])

  const press = useCallback(() => {
    const current = phaseRef.current
    if (current === "running") {
      const time = performance.now() - startedAt.current
      setElapsed(time)
      setHasSolved(true)
      setPhase("idle")
      addSolve({ time: Math.round(time), penalty: penaltyRef.current, cubeType, scramble })
      newScramble()
      return
    }
    if (current !== "idle" && current !== "inspecting") return
    setPhase("holding")
    clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => setPhase("ready"), HOLD_MS)
  }, [addSolve, cubeType, newScramble, scramble, setPhase])

  const cancelHold = useCallback(() => {
    clearTimeout(holdTimer.current)
    if (phaseRef.current !== "holding" && phaseRef.current !== "ready") return
    setPhase(inspectionStartedAt.current === null ? "idle" : "inspecting")
  }, [setPhase])

  const release = useCallback(() => {
    const current = phaseRef.current
    if (current !== "holding" && current !== "ready") return
    clearTimeout(holdTimer.current)
    const now = performance.now()

    // With inspection on, the first press (however short) starts the countdown.
    if (inspection && inspectionStartedAt.current === null) {
      inspectionStartedAt.current = now
      setInspected(0)
      setPhase("inspecting")
      return
    }
    if (current === "holding") {
      cancelHold()
      return
    }
    penaltyRef.current =
      inspectionStartedAt.current === null
        ? "none"
        : inspectionPenalty(now - inspectionStartedAt.current)
    inspectionStartedAt.current = null
    startedAt.current = now
    setElapsed(0)
    setPhase("running")
  }, [cancelHold, inspection, setPhase])

  const cancelInspection = useCallback(() => {
    clearTimeout(holdTimer.current)
    inspectionStartedAt.current = null
    setPhase("idle")
  }, [setPhase])

  // One frame loop covers both the running clock and the inspection countdown.
  const inspecting = phase !== "idle" && phase !== "running" && inspection
  const active = phase === "running" || inspecting
  useEffect(() => {
    if (!active) return
    let frame = 0
    const tick = () => {
      const now = performance.now()
      if (phaseRef.current === "running") setElapsed(now - startedAt.current)
      else if (inspectionStartedAt.current !== null) setInspected(now - inspectionStartedAt.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active])
  useKeepAwake(active)

  useEffect(() => {
    /** Space belongs to the timer unless a control or dialog has the keyboard. */
    const isForTimer = (event: KeyboardEvent) => {
      if (event.code !== "Space") return false
      if (phaseRef.current !== "idle") return true
      if (document.querySelector('[role="alertdialog"], [role="listbox"]')) return false
      const control = (event.target as Element | null)?.closest?.("button, a, input, select")
      return !control
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape" && inspectionStartedAt.current !== null) cancelInspection()
      if (!isForTimer(event)) return
      event.preventDefault()
      // Holding the key down repeats; without this check, a slow release after
      // stopping would arm and start the next solve.
      if (!event.repeat) press()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space" || phaseRef.current === "idle") return
      event.preventDefault()
      release()
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", cancelHold)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", cancelHold)
    }
  }, [cancelHold, cancelInspection, press, release])

  const onPadDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    // A focused button would otherwise swallow the next press of Space.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    // Keep receiving the release even if the finger slides off the pad.
    event.currentTarget.setPointerCapture(event.pointerId)
    press()
  }

  const onPadUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    release()
  }

  /** After a click (not a key press), hand Space back to the timer. */
  const releaseFocus = (event: React.MouseEvent<HTMLElement>) => {
    if (event.detail > 0 && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }

  const running = phase === "running"
  const secondsLeft = Math.ceil((INSPECTION_MS - inspected) / 1000)
  const countingDown = inspecting && inspected > 0

  const display = (() => {
    if (countingDown) {
      const penalty = inspectionPenalty(inspected)
      return penalty === "none" ? String(secondsLeft) : penalty === "dnf" ? "DNF" : "+2"
    }
    if (running) return formatTime(elapsed)
    if (hasSolved && latest && phase === "idle") return formatSolve(latest)
    return formatTime(0)
  })()

  const pressHint = isTouch ? "Tap and hold" : "Hold SPACE"
  const hint: Record<Phase, string> = {
    idle: inspection
      ? isTouch
        ? "Tap to start inspection"
        : "Press SPACE to start inspection"
      : `${pressHint}, then release to start`,
    inspecting: `Inspecting. ${pressHint}, then release to start`,
    holding: "Keep holding…",
    ready: inspection && !countingDown ? "Release to inspect" : "Release to start",
    running: isTouch ? "Tap anywhere to stop" : "Press SPACE to stop",
  }

  return (
    <div>
      <Navigation />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-12">
        <h1 className="sr-only">Timer</h1>
        <div className="grid gap-6 lg:grid-cols-3 lg:gap-8">
          <div className="lg:col-span-2">
            <Card className="gap-0 p-4 sm:p-6 md:p-8">
              <div className="mb-4 flex items-center justify-between gap-2 sm:mb-6">
                <Select
                  value={cubeType}
                  onValueChange={(next) => {
                    setHasSolved(false)
                    cubeTypeStore.set(next)
                  }}
                >
                  <SelectTrigger className="w-28 sm:w-32" aria-label="Puzzle">
                    <SelectValue />
                  </SelectTrigger>
                  {/* Don't return focus to the trigger, or Space would reopen it. */}
                  <SelectContent onCloseAutoFocus={(event) => event.preventDefault()}>
                    {CUBE_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {cubeLabel(type)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex items-center gap-1" onClick={releaseFocus}>
                  <Button
                    variant={inspection ? "secondary" : "ghost"}
                    size="sm"
                    aria-pressed={inspection}
                    onClick={() => {
                      cancelInspection()
                      inspectionStore.set(!inspection)
                    }}
                  >
                    Inspection {inspection ? "on" : "off"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={newScramble}
                    title="New scramble"
                    aria-label="New scramble"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Big-cube scrambles run long, so this must wrap. */}
              <div className="mb-4 rounded-lg bg-secondary p-3 text-center sm:mb-6 sm:p-6">
                <p
                  data-testid="scramble"
                  className="break-words font-mono text-sm leading-relaxed sm:text-base md:text-lg"
                >
                  {scramble || <span className="text-muted-foreground">Generating scramble…</span>}
                </p>
              </div>

              {/* The timer display is also the touch pad. While running it covers
                  the screen, so a tap anywhere stops the clock. touch-none keeps
                  the hold from scrolling or pull-to-refreshing the page. */}
              <div
                role="button"
                aria-label="Timer. Press and hold, then release to start."
                data-testid="timer-pad"
                data-phase={phase}
                onPointerDown={onPadDown}
                onPointerUp={onPadUp}
                onPointerCancel={cancelHold}
                onContextMenu={(event) => event.preventDefault()}
                className={cn(
                  "flex cursor-pointer touch-none select-none flex-col items-center justify-center px-2 text-center [-webkit-touch-callout:none]",
                  running
                    ? "fixed inset-0 z-[60] bg-background"
                    : "mb-4 min-h-[34vh] rounded-xl border border-dashed transition-colors sm:mb-6",
                  !running &&
                    (phase === "ready"
                      ? "border-green-500/60 bg-green-500/10"
                      : phase === "holding"
                        ? "border-red-500/60 bg-red-500/10"
                        : "border-border/60 hover:bg-secondary/30"),
                )}
              >
                <div
                  className={cn(
                    "font-mono text-[clamp(2.75rem,15vw,6rem)] font-bold leading-none tabular-nums",
                    phase === "ready"
                      ? "text-green-500"
                      : phase === "holding"
                        ? "text-red-500"
                        : countingDown && secondsLeft <= 3
                          ? "text-chart-5"
                          : "text-foreground",
                  )}
                >
                  {display}
                </div>
                <p className="mt-4 text-sm text-muted-foreground">{hint[phase]}</p>
              </div>

              {phase === "inspecting" && (
                <div className="mb-4 flex justify-center">
                  <Button variant="outline" size="sm" onClick={cancelInspection}>
                    Cancel inspection
                  </Button>
                </div>
              )}

              {phase === "idle" && hasSolved && latest && (
                <div
                  className="mb-4 flex flex-wrap justify-center gap-2 sm:mb-6"
                  onClick={releaseFocus}
                >
                  {(["none", "+2", "dnf"] as Penalty[]).map((penalty) => (
                    <Button
                      key={penalty}
                      size="sm"
                      variant={latest.penalty === penalty ? "default" : "outline"}
                      aria-pressed={latest.penalty === penalty}
                      onClick={() => setPenalty(latest.id, penalty)}
                    >
                      {penalty === "none" ? "OK" : penalty === "dnf" ? "DNF" : "+2"}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setHasSolved(false)
                      deleteSolves([latest.id])
                    }}
                  >
                    Delete
                  </Button>
                </div>
              )}

              {error && <p className="mb-4 text-center text-sm text-destructive">{error}</p>}

              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                {stats.map(({ label, value }) => (
                  <div key={label} className="rounded-lg bg-secondary p-2 text-center sm:p-4">
                    <div className="text-xs text-muted-foreground sm:text-sm">{label}</div>
                    <div className="mt-1 font-mono text-base font-bold tabular-nums sm:text-xl md:text-2xl">
                      {value}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div>
            <Card className="gap-0 p-4 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold sm:text-xl">{cubeLabel(cubeType)} solves</h2>
                {solves.length > 0 && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        aria-label={`Delete all ${cubeLabel(cubeType)} solves`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Delete all {cubeLabel(cubeType)} solves?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          This permanently deletes {solves.length} {cubeLabel(cubeType)}{" "}
                          {solves.length === 1 ? "solve" : "solves"}. Other puzzles are not affected.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => {
                            setHasSolved(false)
                            deleteSolves(solves.map((solve) => solve.id))
                          }}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Delete all
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
              {solves.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground">No solves yet</p>
              ) : (
                <ol
                  className="max-h-[28rem] space-y-2 overflow-y-auto"
                  onClick={releaseFocus}
                >
                  {solves.slice(0, SHOWN_SOLVES).map((solve, index) => (
                    <li
                      key={solve.id}
                      title={solve.scramble}
                      className="flex items-center justify-between gap-2 rounded-lg bg-secondary py-2 pl-3 pr-1.5"
                    >
                      <span className="text-sm text-muted-foreground">
                        #{solves.length - index}
                      </span>
                      <span
                        className={cn(
                          "ml-auto font-mono font-semibold tabular-nums",
                          effectiveTime(solve) === best &&
                            solve.penalty !== "dnf" &&
                            "text-success",
                        )}
                      >
                        {formatSolve(solve)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete solve ${solves.length - index}`}
                        onClick={() => {
                          if (index === 0) setHasSolved(false)
                          deleteSolves([solve.id])
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}

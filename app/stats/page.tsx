"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TrendingDown, TrendingUp, Activity, Award } from "lucide-react"
import {
  bestAverage,
  bestSingle,
  currentAverage,
  effectiveTime,
  formatAverage,
  formatTime,
  mean,
} from "@/lib/solve-stats"
import { useSolves } from "@/lib/user-data"

const TIME_RANGES = [
  { range: "< 10s", below: 10 },
  { range: "10-15s", below: 15 },
  { range: "15-20s", below: 20 },
  { range: "20-30s", below: 30 },
  { range: "30-60s", below: 60 },
  { range: "> 60s", below: Infinity },
]

export default function StatsPage() {
  const { solves, loading, error } = useSolves()
  const [chosenCube, setSelectedCube] = useState<string | null>(null)

  const cubeTypes = Array.from(new Set(solves.map((solve) => solve.cubeType))).sort()
  // Averages only mean something within one puzzle, so open on the latest one.
  const selectedCube =
    chosenCube && cubeTypes.includes(chosenCube) ? chosenCube : solves[0]?.cubeType

  /** Newest first. */
  const filteredSolves = useMemo(
    () => solves.filter((solve) => solve.cubeType === selectedCube),
    [solves, selectedCube],
  )

  const stats = useMemo(() => {
    const finished = filteredSolves.map(effectiveTime).filter(Number.isFinite)
    const recent = mean(filteredSolves.slice(0, 10))
    const older = filteredSolves.length >= 20 ? mean(filteredSolves.slice(10, 20)) : null

    const distribution = TIME_RANGES.map(({ range }) => ({ range, count: 0 }))
    for (const time of finished) {
      distribution[TIME_RANGES.findIndex(({ below }) => time / 1000 < below)].count++
    }

    // DNFs have no time to plot; numbering still counts them.
    const chartData = filteredSolves
      .slice(0, 20)
      .map((solve, index) => ({
        solve: filteredSolves.length - index,
        time: effectiveTime(solve) / 1000,
        timeMs: effectiveTime(solve),
      }))
      .filter((point) => Number.isFinite(point.time))
      .reverse()

    return {
      best: bestSingle(filteredSolves),
      worst: finished.length > 0 ? Math.max(...finished) : null,
      mean: mean(filteredSolves),
      averages: [5, 12, 100].map((count) => ({
        count,
        current: currentAverage(filteredSolves, count),
        best: bestAverage(filteredSolves, count),
      })),
      /** Percent faster than the ten solves before; null until there are 20. */
      improvement: recent !== null && older !== null ? ((older - recent) / older) * 100 : null,
      distribution,
      chartData,
    }
  }, [filteredSolves])

  if (loading) {
    return (
      <div>
        <Navigation />
        <main className="mx-auto max-w-7xl px-4 py-16 text-center text-muted-foreground sm:px-6">
          Loading…
        </main>
      </div>
    )
  }

  return (
    <div>
      <Navigation />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6 sm:mb-8">
          <h1 className="mb-2 text-3xl font-bold sm:text-4xl">Statistics &amp; Progress</h1>
          <p className="text-muted-foreground">Analyze your solving performance over time</p>
        </div>

        {/* Cube Type Filter */}
        <div className="mb-6 flex flex-wrap gap-2">
          {cubeTypes.map((cube) => (
            <button
              key={cube}
              onClick={() => setSelectedCube(cube)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                selectedCube === cube ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
              }`}
            >
              {cube === "pyraminx" ? "Pyraminx" : cube}
            </button>
          ))}
        </div>

        {filteredSolves.length === 0 ? (
          <Card className="p-12 text-center">
            <p className="text-muted-foreground">
              {error ?? "No solves yet. Time a few and your progress will show up here."}
            </p>
            <Link href="/timer">
              <Button>Open the timer</Button>
            </Link>
          </Card>
        ) : (
          <>
            {/* Key Stats */}
            <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-4">
              <Card className="p-4 sm:p-6">
                <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                  <Award className="h-4 w-4 shrink-0" />
                  <span className="text-xs sm:text-sm">Personal Best</span>
                </div>
                <div className="mb-1 font-mono text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatAverage(stats.best)}
                </div>
                <p className="text-xs text-muted-foreground">All-time record</p>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                  <Activity className="h-4 w-4 shrink-0" />
                  <span className="text-xs sm:text-sm">Average</span>
                </div>
                <div className="mb-1 font-mono text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatAverage(stats.mean)}
                </div>
                <p className="text-xs text-muted-foreground">Overall average</p>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                  <Activity className="h-4 w-4 shrink-0" />
                  <span className="text-xs sm:text-sm">Ao5</span>
                </div>
                <div className="mb-1 font-mono text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatAverage(stats.averages[0].current)}
                </div>
                <p className="text-xs text-muted-foreground">Average of 5</p>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                  {(stats.improvement ?? 0) >= 0 ? (
                    <TrendingDown className="h-4 w-4 shrink-0 text-green-500" />
                  ) : (
                    <TrendingUp className="h-4 w-4 shrink-0 text-red-500" />
                  )}
                  <span className="text-xs sm:text-sm">Improvement</span>
                </div>
                <div className="mb-1 font-mono text-2xl font-bold tabular-nums sm:text-3xl">
                  {stats.improvement === null
                    ? "-"
                    : `${stats.improvement > 0 ? "+" : ""}${stats.improvement.toFixed(1)}%`}
                </div>
                <p className="text-xs text-muted-foreground">{stats.improvement === null ? "Needs 20 solves" : "Last 10 vs previous 10"}</p>
              </Card>
            </div>

            <Tabs defaultValue="progression" className="mb-8">
              <TabsList className="grid w-full grid-cols-3 sm:w-fit">
                <TabsTrigger value="progression">Progression</TabsTrigger>
                <TabsTrigger value="distribution">Distribution</TabsTrigger>
                <TabsTrigger value="averages">Averages</TabsTrigger>
              </TabsList>

              <TabsContent value="progression">
                <Card className="p-4 sm:p-6">
                  <h2 className="mb-4 text-lg font-semibold sm:text-xl">
                    Time Progression (Last 20 Solves)
                  </h2>
                  {/* Chart colors come from the theme's oklch vars via
                      --color-*; hsl(var(--primary)) would be an invalid color. */}
                  <div className="h-64 w-full sm:h-80 lg:h-96">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={stats.chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                        <XAxis
                          dataKey="solve"
                          stroke="var(--color-muted-foreground)"
                          tick={{ fontSize: 11 }}
                        />
                        <YAxis stroke="var(--color-muted-foreground)" tick={{ fontSize: 11 }} />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload[0]) {
                              return (
                                <div className="rounded-lg border bg-card p-2 shadow-lg">
                                  <p className="text-sm font-semibold">Solve #{payload[0].payload.solve}</p>
                                  <p className="text-sm text-muted-foreground">{formatTime(payload[0].payload.timeMs)}</p>
                                </div>
                              )
                            }
                            return null
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="time"
                          stroke="var(--color-primary)"
                          strokeWidth={2}
                          dot={{ fill: "var(--color-primary)" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </TabsContent>

              <TabsContent value="distribution">
                <Card className="p-4 sm:p-6">
                  <h2 className="mb-4 text-lg font-semibold sm:text-xl">Time Distribution</h2>
                  <div className="h-64 w-full sm:h-80 lg:h-96">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.distribution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                        <XAxis
                          dataKey="range"
                          stroke="var(--color-muted-foreground)"
                          interval={0}
                          angle={-30}
                          textAnchor="end"
                          height={52}
                          tick={{ fontSize: 10 }}
                        />
                        <YAxis
                          stroke="var(--color-muted-foreground)"
                          allowDecimals={false}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload[0]) {
                              return (
                                <div className="rounded-lg border bg-card p-2 shadow-lg">
                                  <p className="text-sm font-semibold">{payload[0].payload.range}</p>
                                  <p className="text-sm text-muted-foreground">{payload[0].value} solves</p>
                                </div>
                              )
                            }
                            return null
                          }}
                        />
                        <Bar dataKey="count" fill="var(--color-accent)" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </TabsContent>

              <TabsContent value="averages">
                <Card className="p-4 sm:p-6">
                  <h2 className="mb-6 text-lg font-semibold sm:text-xl">Averages</h2>
                  <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
                    {stats.averages.map(({ count, current, best }) => (
                      <div key={count} className="rounded-lg bg-secondary p-4 text-center sm:p-6">
                        <div className="mb-2 text-sm text-muted-foreground">Average of {count}</div>
                        <div className="mb-1 font-mono text-3xl font-bold tabular-nums sm:text-4xl">
                          {formatAverage(current)}
                        </div>
                        <p className="text-xs text-muted-foreground">Best {formatAverage(best)}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 space-y-3">
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary p-4">
                      <span className="text-sm text-muted-foreground">Best Single</span>
                      <span className="font-mono font-semibold tabular-nums">{formatAverage(stats.best)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary p-4">
                      <span className="text-sm text-muted-foreground">Worst Single</span>
                      <span className="font-mono font-semibold tabular-nums">{formatAverage(stats.worst)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary p-4">
                      <span className="text-sm text-muted-foreground">Total Solves</span>
                      <span className="font-mono font-semibold tabular-nums">{filteredSolves.length}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary p-4">
                      <span className="text-sm text-muted-foreground">Mean Time</span>
                      <span className="font-mono font-semibold tabular-nums">{formatAverage(stats.mean)}</span>
                    </div>
                  </div>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  )
}

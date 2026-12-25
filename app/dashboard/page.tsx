"use client"

import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Card } from "@/components/ui/card"
import { algorithms } from "@/lib/algorithms"
import { isFirebaseConfigured } from "@/lib/firebase"
import { bestSingle, formatAverage, formatSolve } from "@/lib/solve-stats"
import { useAccount, useAlgoProgress, useSolves } from "@/lib/user-data"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Trophy, Clock, TrendingUp, BookOpen } from "lucide-react"
import { WcaProfileCard } from "@/components/wca-profile-card"

export default function DashboardPage() {
  const { user } = useAccount()
  const { solves, loading, error } = useSolves()
  const { progress: algoProgress, setStatus: updateAlgoProgress } = useAlgoProgress()

  // A best time across different puzzles means nothing, so name the puzzle:
  // the one timed most recently.
  const mainCube = solves[0]?.cubeType
  const best = bestSingle(solves.filter((solve) => solve.cubeType === mainCube))
  const totalSolves = solves.length
  // Only the algorithms the user actually tracks; the full library is hundreds of cases.
  const trackedAlgorithms = algorithms.filter((algo) => algoProgress[algo.id])
  const learningCount = trackedAlgorithms.filter((a) => algoProgress[a.id] === "learning").length
  const learnedCount = trackedAlgorithms.length - learningCount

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
          <h1 className="mb-2 text-3xl font-bold sm:text-4xl">Dashboard</h1>
          <p className="text-muted-foreground">
            {user ? "Track your progress and improvement" : "Saved on this device."}
            {!user && isFirebaseConfigured && (
              <>
                {" "}
                <Link href="/auth" className="text-primary underline-offset-4 hover:underline">
                  Sign in
                </Link>{" "}
                to keep future progress in your account.
              </>
            )}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-4">
          <Card className="p-4 sm:p-6">
            <div className="mb-2 flex items-center gap-2 text-muted-foreground">
              <Trophy className="h-4 w-4 shrink-0" />
              <span className="text-xs sm:text-sm">Best{mainCube ? ` ${mainCube}` : " Time"}</span>
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">
              {formatAverage(best)}
            </div>
          </Card>

          <Card className="p-4 sm:p-6">
            <div className="mb-2 flex items-center gap-2 text-muted-foreground">
              <Clock className="h-4 w-4 shrink-0" />
              <span className="text-xs sm:text-sm">Total Solves</span>
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">{totalSolves}</div>
          </Card>

          <Card className="p-4 sm:p-6">
            <div className="mb-2 flex items-center gap-2 text-muted-foreground">
              <TrendingUp className="h-4 w-4 shrink-0" />
              <span className="text-xs sm:text-sm">Learning</span>
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">{learningCount}</div>
          </Card>

          <Card className="p-4 sm:p-6">
            <div className="mb-2 flex items-center gap-2 text-muted-foreground">
              <BookOpen className="h-4 w-4 shrink-0" />
              <span className="text-xs sm:text-sm">Learned</span>
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">{learnedCount}</div>
          </Card>
        </div>

        {user && (
          <div className="mb-8">
            <WcaProfileCard uid={user.uid} />
          </div>
        )}

        {error && <p className="mb-6 text-sm text-destructive">{error}</p>}

        <Tabs defaultValue="solves">
          <TabsList className="grid w-full grid-cols-2 sm:w-fit">
            <TabsTrigger value="solves">Recent Solves</TabsTrigger>
            <TabsTrigger value="algorithms">Algorithm Progress</TabsTrigger>
          </TabsList>

          <TabsContent value="solves">
            <Card className="p-4 sm:p-6">
              <h2 className="mb-4 text-lg font-semibold sm:text-xl">Recent Solves</h2>
              {solves.length === 0 ? (
                <p className="text-center text-muted-foreground">No solves yet. Start timing!</p>
              ) : (
                <div className="space-y-2">
                  {solves.slice(0, 20).map((solve, idx) => (
                    <div
                      key={solve.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-secondary p-3 sm:p-4"
                    >
                      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                        <span className="text-sm text-muted-foreground">#{idx + 1}</span>
                        <Badge variant="outline">{solve.cubeType}</Badge>
                      </div>
                      <span className="font-mono font-semibold tabular-nums sm:text-lg">
                        {formatSolve(solve)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="algorithms">
            <Card className="p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold sm:text-xl">Algorithm Progress</h2>
                <Link href="/algorithms">
                  <Button variant="outline" size="sm">
                    Browse all {algorithms.length} algorithms
                  </Button>
                </Link>
              </div>
              {trackedAlgorithms.length === 0 && (
                <p className="text-center text-muted-foreground">
                  No algorithms tracked yet. Mark cases as Learning or Learned in the{" "}
                  <Link href="/algorithms" className="text-primary underline-offset-2 hover:underline">
                    algorithm library
                  </Link>{" "}
                  and they&apos;ll show up here.
                </p>
              )}
              <div className="space-y-4">
                {trackedAlgorithms.map((algo) => {
                  const status = algoProgress[algo.id]

                  return (
                    <div
                      key={algo.id}
                      className="flex flex-col gap-3 rounded-lg bg-secondary p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{algo.name}</h3>
                          <Badge variant="outline" className="text-xs">
                            {algo.category}
                          </Badge>
                        </div>
                        <p className="break-words font-mono text-sm text-muted-foreground">
                          {algo.algorithm}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none"
                          variant={status === "learning" ? "default" : "outline"}
                          onClick={() => updateAlgoProgress(algo.id, status === "learning" ? null : "learning")}
                        >
                          Learning
                        </Button>
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none"
                          variant={status === "learned" ? "default" : "outline"}
                          onClick={() => updateAlgoProgress(algo.id, status === "learned" ? null : "learned")}
                        >
                          Learned
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

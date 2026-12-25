"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useAuthState } from "react-firebase-hooks/auth"
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore"
import { auth, db, isFirebaseConfigured } from "@/lib/firebase"
import { createLocalStore, useLocalStore } from "@/lib/local-store"
import type { Penalty } from "@/lib/solve-stats"

/**
 * Solves, algorithm progress and favorites, behind one interface.
 *
 * Signed in, they live in Firestore. Signed out (or with no Firebase at all,
 * as in the offline Android app) they live on the device.
 */

export interface Solve {
  id: string
  time: number
  penalty: Penalty
  cubeType: string
  scramble: string
  /** Epoch milliseconds. */
  timestamp: number
}

export type Progress = "learning" | "learned"
export type AlgoProgress = Record<string, Progress>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Reads a solve from either store; null if it is unusable. */
export function parseSolve(id: string, raw: unknown): Solve | null {
  if (!isRecord(raw) || typeof raw.time !== "number" || !Number.isFinite(raw.time)) return null
  const { timestamp, penalty } = raw
  return {
    id,
    time: raw.time,
    penalty: penalty === "+2" || penalty === "dnf" ? penalty : "none",
    cubeType: typeof raw.cubeType === "string" ? raw.cubeType : "3x3",
    scramble: typeof raw.scramble === "string" ? raw.scramble : "",
    timestamp:
      timestamp instanceof Timestamp
        ? timestamp.toMillis()
        : typeof timestamp === "number"
          ? timestamp
          : 0,
  }
}

function parseSolves(raw: unknown): Solve[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => parseSolve(isRecord(item) ? String(item.id) : "", item))
    .filter((solve): solve is Solve => solve !== null)
}

function parseProgress(raw: unknown): AlgoProgress {
  if (!isRecord(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).filter(([, status]) => status === "learning" || status === "learned"),
  ) as AlgoProgress
}

const parseIds = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : []

const localSolves = createLocalStore<Solve[]>("cuberverse.solves", [], parseSolves)
const localProgress = createLocalStore<AlgoProgress>("cuberverse.algoProgress", {}, parseProgress)
const localFavorites = createLocalStore<string[]>("cuberverse.favorites", [], parseIds)

/** The signed-in user, or null. Never "loading" when accounts are not configured. */
export function useAccount() {
  const [user, loading] = useAuthState(auth)
  return isFirebaseConfigured
    ? { user: user ?? null, loading }
    : { user: null, loading: false }
}

export function useSolves() {
  const { user, loading: authLoading } = useAccount()
  const uid = user?.uid ?? null
  const local = useLocalStore(localSolves)
  const [cloud, setCloud] = useState<{ uid: string; solves: Solve[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    getDocs(query(collection(db, "solves"), where("userId", "==", uid), orderBy("timestamp", "desc")))
      .then((snapshot) => {
        if (cancelled) return
        const fetched = snapshot.docs
          .map((item) => parseSolve(item.id, item.data()))
          .filter((solve): solve is Solve => solve !== null)
        // Keep any solve finished while the history was still loading.
        setCloud((current) => {
          const known = new Set(fetched.map((solve) => solve.id))
          const pending = current?.uid === uid ? current.solves.filter((s) => !known.has(s.id)) : []
          return { uid, solves: [...pending, ...fetched] }
        })
      })
      .catch((err) => {
        console.error("Error fetching solves:", err)
        if (!cancelled) setError("Couldn't load your saved solves. Check your connection.")
      })
    return () => {
      cancelled = true
    }
  }, [uid])

  /** Newest first. */
  const solves = useMemo(
    () => (uid ? (cloud?.uid === uid ? cloud.solves : []) : local),
    [uid, cloud, local],
  )

  const editCloud = useCallback(
    (edit: (solves: Solve[]) => Solve[]) => {
      if (!uid) return
      setCloud((current) => ({ uid, solves: edit(current?.uid === uid ? current.solves : []) }))
    },
    [uid],
  )

  const saveFailed = useCallback((err: unknown) => {
    console.error("Error saving solves:", err)
    setError("That change couldn't be saved. Check your connection.")
  }, [])

  const addSolve = useCallback(
    (input: Omit<Solve, "id" | "timestamp">) => {
      setError(null)
      const timestamp = Date.now()
      if (!uid) {
        const id = `${timestamp.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
        if (!localSolves.set([{ ...input, id, timestamp }, ...localSolves.get()])) {
          setError("This device's storage is full, so new solves won't be kept.")
        }
        return
      }
      const ref = doc(collection(db, "solves"))
      editCloud((current) => [{ ...input, id: ref.id, timestamp }, ...current])
      setDoc(ref, { ...input, userId: uid, timestamp: Timestamp.fromMillis(timestamp) }).catch(
        saveFailed,
      )
    },
    [uid, editCloud, saveFailed],
  )

  const setPenalty = useCallback(
    (id: string, penalty: Penalty) => {
      const edit = (current: Solve[]) =>
        current.map((solve) => (solve.id === id ? { ...solve, penalty } : solve))
      if (!uid) {
        localSolves.set(edit(localSolves.get()))
        return
      }
      editCloud(edit)
      updateDoc(doc(db, "solves", id), { penalty }).catch(saveFailed)
    },
    [uid, editCloud, saveFailed],
  )

  const deleteSolves = useCallback(
    (ids: string[]) => {
      const doomed = new Set(ids)
      const edit = (current: Solve[]) => current.filter((solve) => !doomed.has(solve.id))
      if (!uid) {
        localSolves.set(edit(localSolves.get()))
        return
      }
      editCloud(edit)
      Promise.all(ids.map((id) => deleteDoc(doc(db, "solves", id)))).catch(saveFailed)
    },
    [uid, editCloud, saveFailed],
  )

  return {
    solves,
    loading: authLoading || (uid !== null && cloud?.uid !== uid && error === null),
    error,
    addSolve,
    setPenalty,
    deleteSolves,
  }
}

/** Fetches a per-user document, and stays null until it has arrived. */
function useCloudDoc<T>(name: string, uid: string | null, parse: (data: unknown) => T) {
  const [state, setState] = useState<{ uid: string; value: T } | null>(null)

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    getDoc(doc(db, name, uid))
      .then((snapshot) => {
        if (!cancelled) setState({ uid, value: parse(snapshot.data()) })
      })
      .catch((err) => console.error(`Error fetching ${name}:`, err))
    return () => {
      cancelled = true
    }
  }, [name, uid, parse])

  const value = state && state.uid === uid ? state.value : null

  /** Optimistic: shows the new value at once and restores the old one if the write fails. */
  const save = useCallback(
    (next: T, data: Record<string, unknown>) => {
      if (!uid || value === null) return
      setState({ uid, value: next })
      setDoc(doc(db, name, uid), data).catch((err) => {
        console.error(`Error updating ${name}:`, err)
        setState({ uid, value })
      })
    },
    [name, uid, value],
  )

  return { value, save }
}

const NO_PROGRESS: AlgoProgress = {}
const NO_IDS: string[] = []

export function useAlgoProgress() {
  const { user } = useAccount()
  const uid = user?.uid ?? null
  const local = useLocalStore(localProgress)
  const cloud = useCloudDoc("algoProgress", uid, parseProgress)
  const progress = uid ? (cloud.value ?? NO_PROGRESS) : local

  const setStatus = (algoId: string, status: Progress | null) => {
    const next = { ...progress }
    if (status === null) delete next[algoId]
    else next[algoId] = status
    if (uid) cloud.save(next, next)
    else localProgress.set(next)
  }

  return { progress, setStatus }
}

const parseFavoriteDoc = (data: unknown) => (isRecord(data) ? parseIds(data.algoIds) : [])

export function useFavorites() {
  const { user } = useAccount()
  const uid = user?.uid ?? null
  const local = useLocalStore(localFavorites)
  const cloud = useCloudDoc("favorites", uid, parseFavoriteDoc)
  const ids = uid ? (cloud.value ?? NO_IDS) : local
  const favorites = useMemo(() => new Set(ids), [ids])

  const toggleFavorite = (algoId: string) => {
    const next = favorites.has(algoId) ? ids.filter((id) => id !== algoId) : [...ids, algoId]
    if (uid) cloud.save(next, { algoIds: next })
    else localFavorites.set(next)
  }

  return { favorites, toggleFavorite }
}

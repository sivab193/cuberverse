import { useSyncExternalStore } from "react"

/**
 * A small localStorage-backed store. It keeps solves and progress on the
 * device for anyone without an account, and works fully offline.
 */
export interface LocalStore<T> {
  get: () => T
  /** Returns false if the browser refused the write (storage full or blocked). */
  set: (next: T) => boolean
  subscribe: (listener: () => void) => () => void
  readonly fallback: T
}

export function createLocalStore<T>(
  key: string,
  fallback: T,
  /** Turns whatever was stored into a valid value; anything unusable becomes the fallback. */
  parse: (raw: unknown) => T,
): LocalStore<T> {
  let cache: T | undefined
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((listener) => listener())

  const read = (): T => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? fallback : parse(JSON.parse(raw))
    } catch {
      return fallback
    }
  }

  // Another tab changed the value: drop the cache so the next read is fresh.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key && event.key !== null) return
    cache = undefined
    notify()
  }

  return {
    fallback,
    get: () => (cache === undefined ? (cache = read()) : cache),
    set: (next) => {
      cache = next
      let saved = true
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch (error) {
        console.error(`Could not save ${key}:`, error)
        saved = false
      }
      notify()
      return saved
    },
    subscribe: (listener) => {
      if (listeners.size === 0) window.addEventListener("storage", onStorage)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          window.removeEventListener("storage", onStorage)
          // Changes made while nobody listens would be missed, so re-read later.
          cache = undefined
        }
      }
    },
  }
}

export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, () => store.fallback)
}

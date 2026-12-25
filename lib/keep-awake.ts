import { useEffect } from "react"

declare global {
  interface Window {
    /** Provided by the Android app (android/…/MainActivity.java). */
    CuberVerseAndroid?: { keepScreenOn: (on: boolean) => void }
  }
}

/** Stops the screen from sleeping during a long solve, when nobody touches it. */
export function useKeepAwake(active: boolean): void {
  useEffect(() => {
    if (!active) return
    if (window.CuberVerseAndroid) {
      window.CuberVerseAndroid.keepScreenOn(true)
      return () => window.CuberVerseAndroid?.keepScreenOn(false)
    }
    // Best effort: unsupported browsers and low battery simply refuse.
    const lock = navigator.wakeLock?.request("screen").catch(() => null)
    return () => {
      void lock?.then((sentinel) => sentinel?.release())
    }
  }, [active])
}

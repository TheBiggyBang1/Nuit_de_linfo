import { useEffect, useState } from 'react'

/** Holds the previous value while it animates out, then swaps to the new one. */
export function useLagged<T>(value: T, key: string | number, ms = 320) {
  const [shown, setShown] = useState({ value, key })
  const leaving = shown.key !== key
  useEffect(() => {
    if (!leaving) return
    const id = window.setTimeout(() => setShown({ value, key }), ms)
    return () => window.clearTimeout(id)
  }, [leaving, value, key, ms])
  return { ...shown, leaving }
}

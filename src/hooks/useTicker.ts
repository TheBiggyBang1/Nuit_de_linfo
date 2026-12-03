import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'

/** Runs on every GSAP tick without re-rendering React. */
export function useTicker(fn: () => void) {
  const latest = useRef(fn)
  useEffect(() => {
    latest.current = fn
  })
  useEffect(() => {
    const tick = () => latest.current()
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [])
}

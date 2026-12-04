import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { ACTS } from '@/config/acts'
import { CHAPTER_RANGE } from '@/config/chapters'
import { segmentAt } from '@/config/narration'
import { CHANNELS, sampleCamera } from '@/lib/cameraPath'
import { damp, smooth } from '@/lib/math'
import { passage, updatePassage } from '@/lib/passage'
import { updateMood } from '@/lib/theme'
import { journey, stepJourney } from '@/state/journey'
import { getState } from '@/state/store'

const sample = new Float64Array(CHANNELS)
const target = new Vector3()
const offset = new Vector3()
const right = new Vector3()
const up = new Vector3()

/** Advances the journey, sets the light, and flies the camera along the choreographed path. */
export function CameraRig() {
  const size = useThree((s) => s.size)
  const sway = useRef({ x: 0, y: 0, side: 0, act: '' })

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const { reducedMotion, phase, set, segment, chapter } = getState()
    stepJourney(dt, reducedMotion)
    updatePassage(reducedMotion)
    updateMood()

    const seg = segmentAt(journey.p)
    if (phase === 'journey' && (seg.index !== segment || seg.chapter !== chapter)) {
      set({ segment: seg.index, chapter: seg.chapter })
    }

    const c = journey.chapter
    let p = journey.p
    const act = journey.act
    if (reducedMotion) {
      // hold one composed frame per narration segment
      const [gs, ge] = CHAPTER_RANGE[c]
      // a beat may cross a cut: hold the part of it that belongs to this act
      const [from, to] = ACTS[c][act]
      const a = Math.max(seg.local[0], from)
      const b = Math.min(seg.local[1], to)
      p = gs + (ge - gs) * (a + (b - a) * 0.6)
    }
    sampleCamera(c, act, p, sample)

    const cam = camera as PerspectiveCamera
    const aspect = size.width / size.height
    const portrait = smooth(1.3, 0.6, aspect)
    cam.position.set(sample[0], sample[1], sample[2])
    target.set(sample[3], sample[4], sample[5])
    offset.copy(cam.position).sub(target)
    const distance = offset.length()

    // opening push-in while the Earth fades up
    if (phase !== 'journey') cam.position.addScaledVector(offset, (1 - journey.opening) * 0.12)
    // a surge into every cut, and a glide out of it
    cam.position.addScaledVector(offset, -passage.side * -0.06 * passage.w * passage.w)

    cam.lookAt(target)

    // breathing, a hand-held trace, and pointer parallax, in camera space
    const k = reducedMotion ? 0 : 1
    const s = sway.current
    const key = `${c}.${act}`
    if (s.act !== key) {
      s.act = key
      s.side = sample[7]
    }
    s.x = damp(s.x, journey.pointer.x * k, 1.8, dt)
    s.y = damp(s.y, journey.pointer.y * k, 1.8, dt)
    const amp = Math.min(1.6, distance * 0.03)
    const T = journey.time
    right.setFromMatrixColumn(cam.matrix, 0)
    up.setFromMatrixColumn(cam.matrix, 1)
    cam.position.addScaledVector(right, (s.x * 0.9 + Math.sin(T * 0.31) * 0.2 + Math.sin(T * 1.13) * 0.02) * amp * k)
    cam.position.addScaledVector(up, (s.y * 0.4 + Math.sin(T * 0.23 + 1.3) * 0.12 + Math.sin(T * 0.97) * 0.02) * amp * k)
    cam.lookAt(target)
    cam.rotateZ((Math.sin(T * 0.17) * 0.004 - s.x * 0.008) * k)

    // narrow screens see the same width of the scene, not a thin slice of it
    const v = Math.tan((sample[6] * Math.PI) / 360)
    const fit = Math.max(1, Math.min(1.75, 1.35 / aspect))
    cam.fov = (Math.atan(v * fit) * 360) / Math.PI + passage.w * 14 * (passage.turn ? 1 : 0.6)
    // compose: subject right for the past, left for the future, above the text on phones
    const wide = smooth(1.0, 1.5, aspect)
    s.side = reducedMotion ? sample[7] : damp(s.side, sample[7], 1.6, dt)
    const { width: w, height: h } = size
    const ox = -s.side * 0.07 * w * wide
    const oy = 0.12 * h * portrait
    if (Math.abs(ox) + Math.abs(oy) > 0.5) cam.setViewOffset(w, h, ox, oy, w, h)
    else if (cam.view?.enabled) cam.clearViewOffset()
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }, -2)

  return null
}

import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { segmentAt } from '@/config/narration'
import { CHANNELS, sampleCamera } from '@/lib/cameraPath'
import { damp, smooth } from '@/lib/math'
import { journey, stepJourney } from '@/state/journey'
import { getState } from '@/state/store'

const sample = new Float64Array(CHANNELS)
const target = new Vector3()
const offset = new Vector3()
const right = new Vector3()
const up = new Vector3()

/** Advances the journey and flies the camera along the choreographed path. */
export function CameraRig() {
  const size = useThree((s) => s.size)
  const sway = useRef({ x: 0, y: 0, side: 0 })

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const { reducedMotion, phase, set, segment, chapter } = getState()
    stepJourney(dt, reducedMotion)

    const seg = segmentAt(journey.p)
    if (phase === 'journey' && (seg.index !== segment || seg.chapter !== chapter)) {
      set({ segment: seg.index, chapter: seg.chapter })
    }

    // reduced motion: hold one composed frame per narration segment
    const p = reducedMotion ? seg.range[0] + (seg.range[1] - seg.range[0]) * (seg.trigger === 'impact' ? 0.5 : 0.7) : journey.p
    sampleCamera(p, sample)

    const cam = camera as PerspectiveCamera
    const aspect = size.width / size.height
    const portrait = smooth(1.15, 0.6, aspect)
    cam.position.set(sample[0], sample[1], sample[2])
    target.set(sample[3], sample[4], sample[5])

    // narrow screens: step back so the exhibit still fits the frame
    offset.copy(cam.position).sub(target)
    const distance = offset.length()
    if (distance < 60) cam.position.copy(target).add(offset.multiplyScalar(1 + 0.42 * portrait))

    // opening push-in while the Earth fades up
    if (phase !== 'journey') cam.position.z += (1 - journey.opening) * 26

    cam.lookAt(target)

    // breathing + pointer parallax, in camera space
    const k = reducedMotion ? 0 : 1
    const s = sway.current
    s.x = damp(s.x, journey.pointer.x * k, 2.2, dt)
    s.y = damp(s.y, journey.pointer.y * k, 2.2, dt)
    const amp = Math.min(1.2, distance * 0.045)
    right.setFromMatrixColumn(cam.matrix, 0)
    up.setFromMatrixColumn(cam.matrix, 1)
    cam.position.addScaledVector(right, (s.x * 0.9 + Math.sin(journey.time * 0.31) * 0.22) * amp * k)
    cam.position.addScaledVector(up, (s.y * 0.55 + Math.sin(journey.time * 0.23 + 1.3) * 0.16) * amp * k)
    cam.lookAt(target)

    cam.fov = sample[6] + portrait * 12
    // compose: subject right for the past, left for the future, above the text on phones
    const wide = smooth(1.0, 1.4, aspect)
    s.side = reducedMotion ? sample[7] : damp(s.side, sample[7], 4, dt)
    const { width: w, height: h } = size
    const ox = -s.side * 0.165 * w * wide
    const oy = Math.abs(s.side) * 0.17 * h * (1 - wide)
    if (Math.abs(ox) + Math.abs(oy) > 0.5) cam.setViewOffset(w, h, ox, oy, w, h)
    else if (cam.view?.enabled) cam.clearViewOffset()
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }, -2)

  return null
}


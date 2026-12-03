/** A lone figure seen from behind. Nothing tells the eye how big a place is like a person in it. */
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group } from 'three'
import { humanGeometry } from '@/lib/human'
import { journey } from '@/state/journey'

type Props = ThreeElements['group'] & {
  /** A pressure suit: helmet, pack, bulk. */
  suit?: boolean
  color?: string
}

export function Visitor({ suit = false, color = '#0b0d12', ...group }: Props) {
  const geometry = useMemo(() => humanGeometry(0.02, true, !suit), [suit])
  const body = useRef<Group>(null)
  useFrame(() => {
    if (!body.current) return
    const b = Math.sin(journey.time * 1.2)
    body.current.scale.set(suit ? 1.28 : 1.04, 1 + b * 0.004, suit ? 1.4 : 1.06)
    body.current.rotation.z = Math.sin(journey.time * 0.5) * 0.008
  })
  return (
    <group {...group}>
      {/* the model faces +z; visitors look away from the camera, into the scene */}
      <group ref={body} rotation-y={Math.PI}>
        <mesh geometry={geometry} dispose={null} castShadow>
          <meshStandardMaterial color={suit ? '#8d9098' : color} roughness={suit ? 0.6 : 0.85} />
        </mesh>
        {suit && (
          <>
            <mesh position={[0, 1.64, 0.01]} castShadow>
              <sphereGeometry args={[0.15, 24, 18]} />
              <meshStandardMaterial color="#9a9da5" roughness={0.35} />
            </mesh>
            <mesh position={[0, 1.65, 0.05]}>
              <sphereGeometry args={[0.128, 24, 18]} />
              <meshStandardMaterial color="#3a2408" metalness={1} roughness={0.12} />
            </mesh>
            <mesh position={[0, 1.27, -0.13]} castShadow>
              <capsuleGeometry args={[0.15, 0.26, 6, 16]} />
              <meshStandardMaterial color="#74777f" roughness={0.6} />
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}

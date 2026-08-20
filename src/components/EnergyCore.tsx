import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { middlePlasmaFragment, middlePlasmaVertex } from '../shaders/coreShaders'
import {
  filamentFragment,
  filamentVertex,
  particleFragment,
  particleVertex,
} from '../shaders/fieldShaders'
import { createSeededRandom } from '../utils/seededRandom'
import type { MatPresenceState } from '../types'
import {
  createGeodesicShell,
  createInnerLayerAnchors,
  InnerEnergyNetwork,
} from './InnerEnergyNetwork'
import { JarvisOuterLayer } from './JarvisOuterLayer'

type Uniforms = Record<string, { value: unknown }>

function useAnimatedMaterial(materialRef: React.RefObject<THREE.ShaderMaterial | null>, speed = 1) {
  useFrame(({ clock }) => {
    if (materialRef.current) materialRef.current.uniforms.uTime.value = clock.elapsedTime * speed
  })
}

function MiddlePlasmaCorona({
  energyLevel,
  audioLevel,
}: {
  energyLevel: number
  audioLevel: number
}) {
  const materialRef = useRef<THREE.ShaderMaterial>(null)
  useAnimatedMaterial(materialRef, 0.82 + energyLevel * 0.16)

  const uniforms = useMemo<Uniforms>(() => ({ uTime: { value: 0 } }), [])

  return (
    <mesh
      scale={1 + energyLevel * 0.012 + audioLevel * 0.025}
      frustumCulled={false}
      renderOrder={1}
    >
      <sphereGeometry args={[1.12, 48, 32]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={middlePlasmaVertex}
        fragmentShader={middlePlasmaFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.BackSide}
        toneMapped={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

function EnergyFilaments() {
  const materialRef = useRef<THREE.ShaderMaterial>(null)
  useAnimatedMaterial(materialRef)

  const geometry = useMemo(() => {
    const random = createSeededRandom(0x51a1f00d)
    const positions: number[] = []
    const progress: number[] = []
    const seeds: number[] = []
    const innerAnchors = createInnerLayerAnchors()
    const filamentCount = innerAnchors.length
    const segmentCount = 46
    const shellDirections = createGeodesicShell(3).directions
    const usedOuterNodes = new Set<number>()
    const innerCoreWorldScale = 1.1799 * 0.90
    const outerNodeWorldRadius = 0.555 * innerCoreWorldScale

    for (let filament = 0; filament < filamentCount; filament++) {
      const seed = random()
      const start = innerAnchors[filament].clone().multiplyScalar(innerCoreWorldScale)
      const startDirection = innerAnchors[filament].clone().normalize()
      const outerNodeIndex = shellDirections
        .map((direction, index) => ({
          direction,
          index,
          distance: direction.distanceToSquared(startDirection),
        }))
        .filter(({ index }) => !usedOuterNodes.has(index))
        .sort((left, right) => left.distance - right.distance)[0].index
      usedOuterNodes.add(outerNodeIndex)

      const end = shellDirections[outerNodeIndex].clone().multiplyScalar(outerNodeWorldRadius)
      const travelDirection = end.clone().sub(start).normalize()
      const reference = Math.abs(travelDirection.y) < 0.84
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0)
      const tangent = new THREE.Vector3().crossVectors(travelDirection, reference).normalize()
      tangent.applyAxisAngle(travelDirection, (random() - 0.5) * 1.2)
      const bitangent = new THREE.Vector3().crossVectors(travelDirection, tangent).normalize()
      const frequencyA = 1.2 + random() * 1.8
      const frequencyB = 1.6 + random() * 2.4
      const phase = random() * Math.PI * 2
      let previous: THREE.Vector3 | null = null

      for (let index = 0; index <= segmentCount; index++) {
        const t = index / segmentCount
        const curlEnvelope = Math.pow(Math.sin(t * Math.PI), 0.72)
        const curlA = Math.sin(t * frequencyA * Math.PI + phase) * 0.018 * curlEnvelope
        const curlB = Math.sin(t * frequencyB * Math.PI + phase * 1.7) * 0.012 * curlEnvelope
        const point = start
          .clone()
          .lerp(end, t)
          .addScaledVector(tangent, curlA)
          .addScaledVector(bitangent, curlB)

        if (previous) {
          positions.push(previous.x, previous.y, previous.z, point.x, point.y, point.z)
          progress.push((index - 1) / segmentCount, t)
          seeds.push(seed, seed)
        }
        previous = point
      }
    }

    const buffer = new THREE.BufferGeometry()
    buffer.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    buffer.setAttribute('aProgress', new THREE.Float32BufferAttribute(progress, 1))
    buffer.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))
    return buffer
  }, [])

  const uniforms = useMemo<Uniforms>(() => ({ uTime: { value: 0 } }), [])

  return (
    <group>
      <lineSegments geometry={geometry}>
        <shaderMaterial
          ref={materialRef}
          vertexShader={filamentVertex}
          fragmentShader={filamentFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
    </group>
  )
}

function ParticleField() {
  const materialRef = useRef<THREE.ShaderMaterial>(null)
  const pointsRef = useRef<THREE.Points>(null)
  const { gl } = useThree()

  const geometry = useMemo(() => {
    const random = createSeededRandom(0x0f8cafe)
    const count = 760
    const positions = new Float32Array(count * 3)
    const axes = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const seeds = new Float32Array(count)
    const speeds = new Float32Array(count)

    for (let index = 0; index < count; index++) {
      const radius = 0.35 + Math.pow(random(), 0.74) * 2.15
      const theta = random() * Math.PI * 2
      const y = (random() * 2 - 1) * radius * 0.88
      const horizontalRadius = Math.sqrt(Math.max(0, radius * radius - y * y))
      positions[index * 3] = Math.cos(theta) * horizontalRadius
      positions[index * 3 + 1] = y
      positions[index * 3 + 2] = Math.sin(theta) * horizontalRadius

      const axis = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize()
      axes[index * 3] = axis.x
      axes[index * 3 + 1] = axis.y
      axes[index * 3 + 2] = axis.z
      sizes[index] = 0.55 + Math.pow(random(), 4) * 2.7
      seeds[index] = random()
      speeds[index] = (random() * 2 - 1) * (0.025 + random() * 0.13)
    }

    const buffer = new THREE.BufferGeometry()
    buffer.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    buffer.setAttribute('aAxis', new THREE.BufferAttribute(axes, 3))
    buffer.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    buffer.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
    buffer.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1))
    return buffer
  }, [])

  const uniforms = useMemo<Uniforms>(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 1.75) },
    }),
    [gl],
  )

  useFrame(({ clock }) => {
    if (materialRef.current) materialRef.current.uniforms.uTime.value = clock.elapsedTime
    if (pointsRef.current) {
      const t = clock.elapsedTime
      pointsRef.current.rotation.x = Math.sin(t * 0.07) * 0.09
      pointsRef.current.rotation.z = Math.sin(t * 0.09 + 2.0) * 0.075
    }
  })

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={materialRef}
        vertexShader={particleVertex}
        fragmentShader={particleFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

// Inner Core is visually locked. Review surrounding layers through these switches.
const SHOW_INNER_CORE = true
const SHOW_MIDDLE_CORE = true
const SHOW_OUTER_LAYER = true
const SHOW_OUTER_FILAMENTS = true
const SHOW_EXTERNAL_PARTICLES = false
const INTERIOR_CORE_SCALE = 0.90

const STATE_ENERGY: Record<MatPresenceState, number> = {
  idle: 0,
  listening: 0.48,
  thinking: 0.72,
  speaking: 0.88,
  error: 1,
}

export type EnergyCoreProps = {
  state: MatPresenceState
  audioLevel: number
  activityLevel: number
}

export function EnergyCore({ state, audioLevel, activityLevel }: EnergyCoreProps) {
  const groupRef = useRef<THREE.Group>(null)
  const stateEnergy = STATE_ENERGY[state]
  const energyLevel = THREE.MathUtils.clamp(
    stateEnergy * 0.24 + activityLevel * 0.52 + audioLevel * 0.24,
    0,
    1,
  )
  const outerMotionLevel = state === 'idle' && activityLevel < 0.05
    ? 0
    : THREE.MathUtils.clamp(stateEnergy * 0.28 + activityLevel * 0.72, 0, 1)

  useFrame(({ clock }) => {
    if (!groupRef.current) return
    const t = clock.elapsedTime
    const breathStrength = 0.006 + energyLevel * 0.002 + audioLevel * 0.006
    const breath = 1
      + Math.sin(t * (1.14 + energyLevel * 0.2)) * breathStrength
      + Math.sin(t * 2.73 + 0.8) * breathStrength * 0.5
    groupRef.current.scale.setScalar(breath)
    const drift = 1 + energyLevel * 0.25
    groupRef.current.position.y = (
      Math.sin(t * 0.47) * 0.035 + Math.sin(t * 0.19) * 0.018
    ) * drift
  })

  return (
    <group ref={groupRef}>
      <group scale={INTERIOR_CORE_SCALE}>
        {SHOW_INNER_CORE && (
          <InnerEnergyNetwork audioLevel={audioLevel} activityLevel={energyLevel} />
        )}
        {SHOW_MIDDLE_CORE && (
          <MiddlePlasmaCorona energyLevel={energyLevel} audioLevel={audioLevel} />
        )}
      </group>
      {SHOW_OUTER_LAYER && (
        <JarvisOuterLayer motionLevel={outerMotionLevel} />
      )}
      {SHOW_OUTER_FILAMENTS && <EnergyFilaments />}
      {SHOW_EXTERNAL_PARTICLES && <ParticleField />}
    </group>
  )
}

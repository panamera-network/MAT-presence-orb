import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  haloFragment,
  haloVertex,
  middlePlasmaFragment,
  middlePlasmaVertex,
} from '../shaders/coreShaders'
import {
  filamentFragment,
  filamentVertex,
  particleFragment,
  particleVertex,
} from '../shaders/fieldShaders'
import { createSeededRandom } from '../utils/seededRandom'
import { InnerEnergyNetwork } from './InnerEnergyNetwork'
import { JarvisOuterLayer } from './JarvisOuterLayer'

type Uniforms = Record<string, { value: unknown }>

function useAnimatedMaterial(materialRef: React.RefObject<THREE.ShaderMaterial | null>, speed = 1) {
  useFrame(({ clock }) => {
    if (materialRef.current) materialRef.current.uniforms.uTime.value = clock.elapsedTime * speed
  })
}

function CoreHalo({ scale, color, intensity, speed }: { scale: number; color: string; intensity: number; speed: number }) {
  const materialRef = useRef<THREE.ShaderMaterial>(null)
  const meshRef = useRef<THREE.Mesh>(null)
  const { camera } = useThree()
  useAnimatedMaterial(materialRef, speed)

  const uniforms = useMemo<Uniforms>(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: intensity },
      uColor: { value: new THREE.Color(color) },
    }),
    [color, intensity],
  )

  useFrame(() => {
    meshRef.current?.quaternion.copy(camera.quaternion)
  })

  return (
    <mesh ref={meshRef} scale={scale} renderOrder={-1}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={haloVertex}
        fragmentShader={haloFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

function MiddlePlasmaCorona() {
  const materialRef = useRef<THREE.ShaderMaterial>(null)
  useAnimatedMaterial(materialRef, 0.82)

  const uniforms = useMemo<Uniforms>(() => ({ uTime: { value: 0 } }), [])

  return (
    <mesh frustumCulled={false} renderOrder={1}>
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
  const groupRef = useRef<THREE.Group>(null)
  useAnimatedMaterial(materialRef)

  const geometry = useMemo(() => {
    const random = createSeededRandom(0x51a1f00d)
    const positions: number[] = []
    const progress: number[] = []
    const seeds: number[] = []
    const filamentCount = 31
    const segmentCount = 46

    for (let filament = 0; filament < filamentCount; filament++) {
      const seed = random()
      const theta = random() * Math.PI * 2
      const phi = Math.acos(2 * random() - 1)
      const direction = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      )
      const tangent = new THREE.Vector3(-direction.z, random() * 0.5 - 0.25, direction.x).normalize()
      const bitangent = new THREE.Vector3().crossVectors(direction, tangent).normalize()
      const reach = 0.92 + random() * 1.18
      const frequencyA = 2.0 + random() * 4.0
      const frequencyB = 3.0 + random() * 5.0
      const phase = random() * Math.PI * 2
      const bias = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.18)
      let previous: THREE.Vector3 | null = null

      for (let index = 0; index <= segmentCount; index++) {
        const t = index / segmentCount
        const radial = 0.08 + reach * Math.pow(t, 0.82)
        const curlA = Math.sin(t * frequencyA * Math.PI + phase) * (0.08 + t * 0.16)
        const curlB = Math.sin(t * frequencyB * Math.PI + phase * 1.7) * (0.05 + t * 0.11)
        const point = direction
          .clone()
          .multiplyScalar(radial)
          .addScaledVector(tangent, curlA)
          .addScaledVector(bitangent, curlB)
          .addScaledVector(bias, t * t)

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

  useFrame(({ clock }) => {
    if (!groupRef.current) return
    const t = clock.elapsedTime
    groupRef.current.rotation.set(
      Math.sin(t * 0.17) * 0.14,
      Math.sin(t * 0.11 + 1.7) * 0.20,
      Math.sin(t * 0.29 + 0.8) * 0.055,
    )
  })

  return (
    <group ref={groupRef}>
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
const SHOW_CYAN_MIDDLE_SHELL = false
const SHOW_BLUE_MIDDLE_SHELL = false
const SHOW_OUTER_LAYER = true
const SHOW_OUTER_FILAMENTS = false
const SHOW_EXTERNAL_PARTICLES = false
const ENABLE_OUTER_ROTATION = false
const INTERIOR_CORE_SCALE = 0.90

export function EnergyCore() {
  const groupRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!groupRef.current) return
    const t = clock.elapsedTime
    const breath = 1 + Math.sin(t * 1.14) * 0.006 + Math.sin(t * 2.73 + 0.8) * 0.003
    groupRef.current.scale.setScalar(breath)
    groupRef.current.position.y = Math.sin(t * 0.47) * 0.035 + Math.sin(t * 0.19) * 0.018
  })

  return (
    <group ref={groupRef}>
      <group scale={INTERIOR_CORE_SCALE}>
        {SHOW_INNER_CORE && <InnerEnergyNetwork />}
        {SHOW_MIDDLE_CORE && (
          <MiddlePlasmaCorona />
        )}
      </group>
      {SHOW_OUTER_LAYER && (
        <JarvisOuterLayer rotationEnabled={ENABLE_OUTER_ROTATION} />
      )}
      {SHOW_OUTER_FILAMENTS && <EnergyFilaments />}
      {SHOW_EXTERNAL_PARTICLES && <ParticleField />}
    </group>
  )
}

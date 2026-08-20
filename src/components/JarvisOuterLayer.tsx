import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  jarvisNodeFragment,
  jarvisNodeVertex,
  jarvisRingFragment,
  jarvisRingVertex,
} from '../shaders/jarvisOuterShaders'

type ArcRange = readonly [start: number, end: number]

type TrackDefinition = {
  radius: number
  signal: number
  ranges: readonly ArcRange[]
}

type BlockDefinition = {
  progress: number
  track: number
  length: number
  depth: number
  gold?: boolean
  outline?: boolean
}

const MASTER_START = 0.18
const MASTER_END = 0.93

const TRACKS: readonly TrackDefinition[] = [
  {
    radius: 0.875,
    signal: 0.12,
    ranges: [[0.18, 0.34], [0.365, 0.51], [0.54, 0.70], [0.735, 0.93]],
  },
  {
    radius: 0.922,
    signal: 0.37,
    ranges: [[0.20, 0.43], [0.46, 0.63], [0.67, 0.82], [0.85, 0.92]],
  },
  {
    radius: 0.969,
    signal: 0.63,
    ranges: [[0.18, 0.27], [0.30, 0.48], [0.515, 0.75], [0.78, 0.90]],
  },
  {
    radius: 1.018,
    signal: 0.86,
    ranges: [[0.22, 0.37], [0.40, 0.56], [0.59, 0.73], [0.76, 0.93]],
  },
  {
    radius: 1.060,
    signal: 0.96,
    ranges: [[0.18, 0.30], [0.335, 0.46], [0.50, 0.64], [0.685, 0.81], [0.845, 0.93]],
  },
]

const BLOCKS: readonly BlockDefinition[] = [
  { progress: 0.225, track: 3, length: 0.088, depth: 0.018 },
  { progress: 0.205, track: 4, length: 0.106, depth: 0.021 },
  { progress: 0.250, track: 2, length: 0.022, depth: 0.012, outline: true },
  { progress: 0.266, track: 2, length: 0.018, depth: 0.011, outline: true },
  { progress: 0.285, track: 1, length: 0.038, depth: 0.013, outline: true },
  { progress: 0.302, track: 1, length: 0.020, depth: 0.011, outline: true },
  { progress: 0.335, track: 2, length: 0.054, depth: 0.014 },
  { progress: 0.415, track: 0, length: 0.044, depth: 0.012, outline: true },
  { progress: 0.475, track: 3, length: 0.072, depth: 0.017 },
  { progress: 0.445, track: 4, length: 0.082, depth: 0.018, outline: true },
  { progress: 0.535, track: 1, length: 0.034, depth: 0.012 },
  { progress: 0.558, track: 3, length: 0.022, depth: 0.011, outline: true },
  { progress: 0.575, track: 3, length: 0.019, depth: 0.010, outline: true },
  { progress: 0.592, track: 3, length: 0.024, depth: 0.011, outline: true },
  { progress: 0.605, track: 2, length: 0.062, depth: 0.016, gold: true },
  { progress: 0.665, track: 0, length: 0.040, depth: 0.011, outline: true },
  { progress: 0.725, track: 3, length: 0.092, depth: 0.019 },
  { progress: 0.695, track: 4, length: 0.112, depth: 0.022 },
  { progress: 0.785, track: 1, length: 0.046, depth: 0.013 },
  { progress: 0.810, track: 0, length: 0.021, depth: 0.011, outline: true },
  { progress: 0.826, track: 0, length: 0.018, depth: 0.010, outline: true },
  { progress: 0.845, track: 2, length: 0.058, depth: 0.015, outline: true },
  { progress: 0.895, track: 0, length: 0.036, depth: 0.011 },
  { progress: 0.875, track: 4, length: 0.074, depth: 0.017, gold: true },
  // Small grouped controls added beside existing hero bars.
  { progress: 0.270, track: 4, length: 0.020, depth: 0.011, outline: true },
  { progress: 0.287, track: 4, length: 0.017, depth: 0.010, outline: true },
  { progress: 0.304, track: 4, length: 0.015, depth: 0.010 },
  { progress: 0.748, track: 4, length: 0.021, depth: 0.011, outline: true },
  { progress: 0.766, track: 4, length: 0.018, depth: 0.010, outline: true },
  { progress: 0.783, track: 4, length: 0.015, depth: 0.010 },
  // Sparse additional activity markers in previously quiet regions.
  { progress: 0.390, track: 1, length: 0.032, depth: 0.012 },
  { progress: 0.682, track: 2, length: 0.046, depth: 0.014, gold: true },
  { progress: 0.835, track: 3, length: 0.038, depth: 0.013 },
]

const BRIDGES = [
  [0.235, 0, 3],
  [0.345, 1, 4],
  [0.485, 0, 4],
  [0.625, 1, 3],
  [0.755, 0, 4],
  [0.885, 1, 4],
] as const

const CONTROL_NODES = [
  [0.205, 0],
  [0.315, 2],
  [0.405, 3],
  [0.515, 1],
  [0.615, 2],
  [0.705, 0],
  [0.805, 3],
  [0.905, 4],
] as const

const TICK_CLUSTERS = [
  [0.255, 10, 4, 0.0055],
  [0.445, 8, 1, 0.0060],
  [0.650, 11, 2, 0.0052],
  [0.835, 9, 3, 0.0058],
] as const

const EXTENSIONS = [
  [0.205, 4, 0.105],
  [0.285, 3, 0.075],
  [0.365, 4, 0.135],
  [0.515, 2, 0.090],
  [0.655, 4, 0.115],
  [0.785, 3, 0.080],
  [0.900, 4, 0.120],
] as const

const MASTER_CONNECTORS = [
  [0.215, 4],
  [0.295, 2],
  [0.385, 3],
  [0.505, 1],
  [0.625, 4],
  [0.735, 2],
  [0.835, 3],
  [0.905, 1],
] as const

const MASTER_B_Z = -0.08

function pointOnTrack(radius: number, progress: number, depth = 0) {
  const angle = progress * Math.PI * 2
  return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, depth)
}

function createMasterTrackGeometry() {
  const positions: number[] = []
  const progresses: number[] = []
  const edges: number[] = []
  const signals: number[] = []
  const details: number[] = []

  const pushLine = (
    pointA: THREE.Vector3,
    pointB: THREE.Vector3,
    progressA: number,
    progressB: number,
    edgeA: number,
    edgeB: number,
    signal: number,
    detail: number,
  ) => {
    positions.push(pointA.x, pointA.y, pointA.z, pointB.x, pointB.y, pointB.z)
    progresses.push(progressA, progressB)
    edges.push(edgeA, edgeB)
    signals.push(signal, signal)
    details.push(detail, detail)
  }

  TRACKS.forEach((track) => {
    track.ranges.forEach(([start, end]) => {
      const segmentCount = Math.max(8, Math.round((end - start) * 140))
      for (let index = 0; index < segmentCount; index++) {
        const localA = index / segmentCount
        const localB = (index + 1) / segmentCount
        const progressA = THREE.MathUtils.lerp(start, end, localA)
        const progressB = THREE.MathUtils.lerp(start, end, localB)
        pushLine(
          pointOnTrack(track.radius, progressA),
          pointOnTrack(track.radius, progressB),
          progressA,
          progressB,
          Math.sin(localA * Math.PI),
          Math.sin(localB * Math.PI),
          track.signal,
          0,
        )
      }
    })
  })

  // Restore the fine distributed scale from the previous version.
  for (let index = 0; index < 50; index++) {
    if (index % 11 === 8) continue
    const normalized = index / 49
    const progress = THREE.MathUtils.lerp(MASTER_START + 0.015, MASTER_END - 0.012, normalized)
    const trackIndex = (index * 3 + Math.floor(index / 5)) % TRACKS.length
    const radius = TRACKS[trackIndex].radius
    const innerLength = index % 5 === 0 ? 0.020 : 0.009
    const outerLength = index % 4 === 0 ? 0.028 : 0.016
    pushLine(
      pointOnTrack(radius - innerLength, progress),
      pointOnTrack(radius + outerLength, progress),
      progress,
      progress,
      0.92,
      0.92,
      TRACKS[trackIndex].signal,
      0.46,
    )
  }

  // Dense measurement clusters are an overlay, not a replacement.
  TICK_CLUSTERS.forEach(([center, count, trackIndex, spacing], clusterIndex) => {
    const radius = TRACKS[trackIndex].radius
    for (let tick = 0; tick < count; tick++) {
      const progress = center + (tick - (count - 1) * 0.5) * spacing
      const majorTick = tick % 4 === 0
      pushLine(
        pointOnTrack(radius - (majorTick ? 0.021 : 0.010), progress),
        pointOnTrack(radius + (majorTick ? 0.026 : 0.014), progress),
        progress,
        progress,
        0.94,
        0.94,
        0.16 + clusterIndex * 0.21,
        majorTick ? 0.78 : 0.52,
      )
    }
  })

  BRIDGES.forEach(([progress, innerTrack, outerTrack], index) => {
    const innerRadius = TRACKS[innerTrack].radius
    const outerRadius = TRACKS[outerTrack].radius
    pushLine(
      pointOnTrack(innerRadius, progress),
      pointOnTrack(outerRadius, progress),
      progress,
      progress,
      0.94,
      0.94,
      0.18 + index * 0.13,
      0.92,
    )

    const angle = progress * Math.PI * 2
    const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0)
    const capCenter = pointOnTrack(
      index % 2 === 0 ? outerRadius : innerRadius,
      progress,
    )
    const capWidth = index % 3 === 0 ? 0.024 : 0.016
    pushLine(
      capCenter.clone().addScaledVector(tangent, -capWidth),
      capCenter.clone().addScaledVector(tangent, capWidth),
      progress,
      progress,
      1,
      1,
      0.18 + index * 0.13,
      1,
    )
  })

  EXTENSIONS.forEach(([progress, track, extension], index) => {
    const startRadius = TRACKS[track].radius
    const endRadius = startRadius + extension
    pushLine(
      pointOnTrack(startRadius, progress),
      pointOnTrack(endRadius, progress),
      progress,
      progress,
      0.96,
      0.96,
      0.07 + index * 0.14,
      1,
    )

    const angle = progress * Math.PI * 2
    const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0)
    const end = pointOnTrack(endRadius, progress)
    const capWidth = index % 2 === 0 ? 0.022 : 0.014
    pushLine(
      end.clone().addScaledVector(tangent, -capWidth),
      end.clone().addScaledVector(tangent, capWidth),
      progress,
      progress,
      1,
      1,
      0.07 + index * 0.14,
      1,
    )
  })

  BLOCKS.filter((block) => block.outline).forEach((block, index) => {
    const radius = TRACKS[block.track].radius
    const angle = block.progress * Math.PI * 2
    const radial = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0)
    const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0)
    const center = radial.clone().multiplyScalar(radius)
    const halfLength = block.length * 0.5
    const halfDepth = block.depth * 0.5
    const corners = [
      center.clone().addScaledVector(tangent, -halfLength).addScaledVector(radial, -halfDepth),
      center.clone().addScaledVector(tangent, halfLength).addScaledVector(radial, -halfDepth),
      center.clone().addScaledVector(tangent, halfLength).addScaledVector(radial, halfDepth),
      center.clone().addScaledVector(tangent, -halfLength).addScaledVector(radial, halfDepth),
    ]
    for (let corner = 0; corner < 4; corner++) {
      pushLine(
        corners[corner],
        corners[(corner + 1) % 4],
        block.progress,
        block.progress,
        1,
        1,
        0.21 + index * 0.17,
        1,
      )
    }
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aProgress', new THREE.Float32BufferAttribute(progresses, 1))
  geometry.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1))
  geometry.setAttribute('aSignal', new THREE.Float32BufferAttribute(signals, 1))
  geometry.setAttribute('aDetail', new THREE.Float32BufferAttribute(details, 1))
  return geometry
}

function createLuminousBarGeometry() {
  const positions: number[] = []
  const colors: number[] = []
  const cyan = new THREE.Color('#39dcff')
  const white = new THREE.Color('#dffbff')
  const gold = new THREE.Color('#ffad32')

  BLOCKS.filter((block) => !block.outline).forEach((block, blockIndex) => {
    const radius = TRACKS[block.track].radius
    const angularSpan = block.length / radius
    const centerAngle = block.progress * Math.PI * 2
    const startAngle = centerAngle - angularSpan * 0.5
    const segmentCount = Math.max(3, Math.ceil(block.length * 70))
    const innerRadius = radius - block.depth * 0.5
    const outerRadius = radius + block.depth * 0.5
    const color = block.gold ? gold : blockIndex % 3 === 0 ? white : cyan

    for (let segment = 0; segment < segmentCount; segment++) {
      const angleA = THREE.MathUtils.lerp(startAngle, startAngle + angularSpan, segment / segmentCount)
      const angleB = THREE.MathUtils.lerp(startAngle, startAngle + angularSpan, (segment + 1) / segmentCount)
      const depth = 0.004
      const innerA = new THREE.Vector3(Math.cos(angleA) * innerRadius, Math.sin(angleA) * innerRadius, depth)
      const outerA = new THREE.Vector3(Math.cos(angleA) * outerRadius, Math.sin(angleA) * outerRadius, depth)
      const innerB = new THREE.Vector3(Math.cos(angleB) * innerRadius, Math.sin(angleB) * innerRadius, depth)
      const outerB = new THREE.Vector3(Math.cos(angleB) * outerRadius, Math.sin(angleB) * outerRadius, depth)
      const vertices = [innerA, outerA, outerB, innerA, outerB, innerB]
      vertices.forEach((vertex) => {
        positions.push(vertex.x, vertex.y, vertex.z)
        colors.push(color.r, color.g, color.b)
      })
    }
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

function createControlNodeGeometry() {
  const positions: number[] = []
  const sizes: number[] = []
  const phases: number[] = []
  const gold: number[] = []

  CONTROL_NODES.forEach(([progress, track], index) => {
    const point = pointOnTrack(TRACKS[track].radius, progress, 0.006)
    positions.push(point.x, point.y, point.z)
    sizes.push(index % 3 === 0 ? 3.05 : 2.45)
    phases.push(0.11 + index * 0.14)
    gold.push(index === 4 ? 1 : 0)
  })

  EXTENSIONS.forEach(([progress, track, extension], extensionIndex) => {
    const point = pointOnTrack(
      TRACKS[track].radius + extension,
      progress,
      0.006,
    )
    positions.push(point.x, point.y, point.z)
    sizes.push(extensionIndex % 2 === 0 ? 2.85 : 2.25)
    phases.push(0.24 + extensionIndex * 0.16)
    gold.push(extensionIndex === 4 ? 1 : 0)
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1))
  geometry.setAttribute('aGold', new THREE.Float32BufferAttribute(gold, 1))
  return geometry
}

function createMasterConnectorGeometry() {
  const positions: number[] = []

  MASTER_CONNECTORS.forEach(([progress, track]) => {
    const radius = TRACKS[track].radius
    const frontPoint = pointOnTrack(radius, progress, 0.008)
    const backPoint = pointOnTrack(radius, progress, MASTER_B_Z - 0.008)
    positions.push(
      frontPoint.x,
      frontPoint.y,
      frontPoint.z,
      backPoint.x,
      backPoint.y,
      backPoint.z,
    )
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

function createMasterEndpointConnectorGeometry() {
  const positions: number[] = []

  TRACKS.forEach((track) => {
    track.ranges.forEach(([start, end]) => {
      ;[start, end].forEach((progress) => {
        const frontPoint = pointOnTrack(track.radius, progress, 0.008)
        const backPoint = pointOnTrack(track.radius, progress, MASTER_B_Z - 0.008)
        positions.push(
          frontPoint.x,
          frontPoint.y,
          frontPoint.z,
          backPoint.x,
          backPoint.y,
          backPoint.z,
        )
      })
    })
  })

  EXTENSIONS.forEach(([progress, track, extension]) => {
    const startRadius = TRACKS[track].radius
    ;[startRadius, startRadius + extension].forEach((radius) => {
      const frontPoint = pointOnTrack(radius, progress, 0.008)
      const backPoint = pointOnTrack(radius, progress, MASTER_B_Z - 0.008)
      positions.push(
        frontPoint.x,
        frontPoint.y,
        frontPoint.z,
        backPoint.x,
        backPoint.y,
        backPoint.z,
      )
    })
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

function createOutlineBlockConnectorGeometry() {
  const positions: number[] = []

  BLOCKS.filter((block) => block.outline).forEach((block) => {
    const radius = TRACKS[block.track].radius
    const angle = block.progress * Math.PI * 2
    const radial = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0)
    const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0)
    const center = radial.clone().multiplyScalar(radius)
    const halfLength = block.length * 0.5
    const halfDepth = block.depth * 0.5
    const corners = [
      center.clone().addScaledVector(tangent, -halfLength).addScaledVector(radial, -halfDepth),
      center.clone().addScaledVector(tangent, halfLength).addScaledVector(radial, -halfDepth),
      center.clone().addScaledVector(tangent, halfLength).addScaledVector(radial, halfDepth),
      center.clone().addScaledVector(tangent, -halfLength).addScaledVector(radial, halfDepth),
    ]

    corners.forEach((corner) => {
      positions.push(
        corner.x,
        corner.y,
        0.008,
        corner.x,
        corner.y,
        MASTER_B_Z - 0.008,
      )
    })
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

function createMarkerBridgeGeometry() {
  const positions: number[] = []
  const colors: number[] = []
  const cyan = new THREE.Color('#39dcff')
  const white = new THREE.Color('#dffbff')
  const gold = new THREE.Color('#ffad32')

  const pushTriangle = (
    pointA: THREE.Vector3,
    pointB: THREE.Vector3,
    pointC: THREE.Vector3,
    color: THREE.Color,
  ) => {
    ;[pointA, pointB, pointC].forEach((point) => {
      positions.push(point.x, point.y, point.z)
      colors.push(color.r, color.g, color.b)
    })
  }

  const pushQuad = (
    pointA: THREE.Vector3,
    pointB: THREE.Vector3,
    pointC: THREE.Vector3,
    pointD: THREE.Vector3,
    color: THREE.Color,
  ) => {
    pushTriangle(pointA, pointB, pointC, color)
    pushTriangle(pointA, pointC, pointD, color)
  }

  BLOCKS.filter((block) => !block.outline).forEach((block, blockIndex) => {
    const radius = TRACKS[block.track].radius
    const halfAngle = (block.length / radius) * 0.5
    const centerAngle = block.progress * Math.PI * 2
    const startProgress = (centerAngle - halfAngle) / (Math.PI * 2)
    const endProgress = (centerAngle + halfAngle) / (Math.PI * 2)
    const innerRadius = radius - block.depth * 0.5
    const outerRadius = radius + block.depth * 0.5
    const frontZ = 0.004
    const backZ = MASTER_B_Z + 0.004
    const color = block.gold ? gold : blockIndex % 3 === 0 ? white : cyan

    const frontInnerStart = pointOnTrack(innerRadius, startProgress, frontZ)
    const frontOuterStart = pointOnTrack(outerRadius, startProgress, frontZ)
    const frontInnerEnd = pointOnTrack(innerRadius, endProgress, frontZ)
    const frontOuterEnd = pointOnTrack(outerRadius, endProgress, frontZ)
    const backInnerStart = pointOnTrack(innerRadius, startProgress, backZ)
    const backOuterStart = pointOnTrack(outerRadius, startProgress, backZ)
    const backInnerEnd = pointOnTrack(innerRadius, endProgress, backZ)
    const backOuterEnd = pointOnTrack(outerRadius, endProgress, backZ)

    pushQuad(frontOuterStart, backOuterStart, backOuterEnd, frontOuterEnd, color)
    pushQuad(frontInnerEnd, backInnerEnd, backInnerStart, frontInnerStart, color)
    pushQuad(frontInnerStart, backInnerStart, backOuterStart, frontOuterStart, color)
    pushQuad(frontOuterEnd, backOuterEnd, backInnerEnd, frontInnerEnd, color)
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

function MasterSegment({ opacity = 1 }: { opacity?: number }) {
  const trackMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const nodeMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const { gl } = useThree()
  const trackGeometry = useMemo(() => createMasterTrackGeometry(), [])
  const nodeGeometry = useMemo(() => createControlNodeGeometry(), [])
  const luminousBarGeometry = useMemo(() => createLuminousBarGeometry(), [])
  const trackUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uTrace: { value: MASTER_START },
      uOpacity: { value: opacity },
    }),
    [opacity],
  )
  const nodeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 1.75) },
      uOpacity: { value: opacity },
    }),
    [gl, opacity],
  )

  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    if (trackMaterialRef.current) {
      trackMaterialRef.current.uniforms.uTime.value = time
      const travel = (time * 0.018) % (MASTER_END - MASTER_START)
      trackMaterialRef.current.uniforms.uTrace.value = MASTER_START + travel
    }
    if (nodeMaterialRef.current) nodeMaterialRef.current.uniforms.uTime.value = time
  })

  return (
    <group>
      <lineSegments geometry={trackGeometry} frustumCulled={false} renderOrder={1}>
        <shaderMaterial
          ref={trackMaterialRef}
          vertexShader={jarvisRingVertex}
          fragmentShader={jarvisRingFragment}
          uniforms={trackUniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <points geometry={nodeGeometry} frustumCulled={false} renderOrder={2}>
        <shaderMaterial
          ref={nodeMaterialRef}
          vertexShader={jarvisNodeVertex}
          fragmentShader={jarvisNodeFragment}
          uniforms={nodeUniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <mesh geometry={luminousBarGeometry} frustumCulled={false} renderOrder={3}>
        <meshBasicMaterial
          vertexColors
          transparent
          opacity={opacity}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  )
}

function MasterSet({
  rotationOffset = 0,
  rotationSpeed,
  rotationSpeedX,
  rotationSpeedY,
  motionLevel,
}: {
  rotationOffset?: number
  rotationSpeed: number
  rotationSpeedX: number
  rotationSpeedY: number
  motionLevel: number
}) {
  const mechanismRef = useRef<THREE.Group>(null)
  const motionTimeRef = useRef(0)
  const connectorGeometry = useMemo(() => createMasterConnectorGeometry(), [])
  const endpointConnectorGeometry = useMemo(() => createMasterEndpointConnectorGeometry(), [])
  const outlineBlockConnectorGeometry = useMemo(() => createOutlineBlockConnectorGeometry(), [])
  const markerBridgeGeometry = useMemo(() => createMarkerBridgeGeometry(), [])

  useFrame((_, delta) => {
    if (mechanismRef.current) {
      motionTimeRef.current += Math.min(delta, 0.05) * motionLevel
      const time = motionTimeRef.current
      mechanismRef.current.rotation.x = time * rotationSpeedX
      mechanismRef.current.rotation.y = time * rotationSpeedY
      mechanismRef.current.rotation.z = rotationOffset + time * rotationSpeed
    }
  })

  return (
    <group ref={mechanismRef}>
      <group position={[0, 0, MASTER_B_Z]}>
        <MasterSegment />
      </group>
      <lineSegments geometry={connectorGeometry} frustumCulled={false} renderOrder={4}>
        <lineBasicMaterial
          color="#49dcff"
          transparent
          opacity={0.42}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <lineSegments geometry={endpointConnectorGeometry} frustumCulled={false} renderOrder={5}>
        <lineBasicMaterial
          color="#8eeeff"
          transparent
          opacity={0.72}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <lineSegments geometry={outlineBlockConnectorGeometry} frustumCulled={false} renderOrder={6}>
        <lineBasicMaterial
          color="#64e4ff"
          transparent
          opacity={0.52}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <mesh geometry={markerBridgeGeometry} frustumCulled={false} renderOrder={7}>
        <meshBasicMaterial
          vertexColors
          transparent
          opacity={0.46}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <MasterSegment />
    </group>
  )
}

export function JarvisOuterLayer({ motionLevel = 0 }: { motionLevel?: number }) {
  return (
    <group>
      <group rotation={[THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(10), 0]}>
        <MasterSet 
          rotationSpeed={0.035} 
          rotationSpeedX={0.018} 
          rotationSpeedY={0.012} 
          motionLevel={motionLevel}
        />
      </group>
      <group
        rotation={[THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(10), 0]}
        scale={0.77}
      >
        <MasterSet
          rotationOffset={Math.PI}
          rotationSpeed={-0.024}
          rotationSpeedX={-0.014}
          rotationSpeedY={0.021}
          motionLevel={motionLevel}
        />
      </group>
    </group>
  )
}

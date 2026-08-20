import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  graphLineFragment,
  graphLineVertex,
  graphNodeGlowFragment,
  graphNodeGlowVertex,
  graphPulseFragment,
  graphPulseVertex,
  outerSparkFragment,
  outerSparkVertex,
} from '../shaders/innerCoreShaders'
import { createSeededRandom } from '../utils/seededRandom'

type Uniforms = Record<string, { value: unknown }>

type GraphNode = {
  base: THREE.Vector3
  position: THREE.Vector3
  drift: THREE.Vector3
  frequency: THREE.Vector3
  phase: THREE.Vector3
  importance: number
  size: number
  colorMix: number
  cluster: number
  layer: number
}

type GraphEdge = {
  start: number
  end: number
  seed: number
  visible: boolean
  bendA: THREE.Vector3
  bendB: THREE.Vector3
}

type EnergyPulse = {
  edge: number
  from: number
  to: number
  progress: number
  speed: number
  strength: number
  hops: number
}

type GraphData = {
  nodes: GraphNode[]
  edges: GraphEdge[]
  neighbours: number[][]
  nodeGeometry: THREE.BufferGeometry
  outerNodeGeometry: THREE.BufferGeometry
  outerLineGeometry: THREE.BufferGeometry
  outerSparkGeometry: THREE.BufferGeometry
  lineGeometry: THREE.BufferGeometry
  pulseGeometry: THREE.BufferGeometry
  nodeActivity: Float32Array
  pulses: EnergyPulse[]
  nextPulseAt: number
  random: () => number
}

export const INNER_LAYER_NODE_COUNT = 15
const OUTER_LAYER_NODE_COUNT = 60
const INNER_LAYER_END = 1 + INNER_LAYER_NODE_COUNT
const NODE_COUNT = 1 + INNER_LAYER_NODE_COUNT + OUTER_LAYER_NODE_COUNT
const OUTER_GEODESIC_FREQUENCY = 3
const CLUSTER_COUNT = 6
const EDGE_SEGMENTS = 9
const MAX_PULSES = 12
const SHOW_OUTER_NODE_SHELL = true
const SHOW_OUTER_GRAPH_LINES = true
const INNER_CORE_SCALE = 1.1799

function randomDirection(random: () => number) {
  const z = random() * 2 - 1
  const angle = random() * Math.PI * 2
  const radius = Math.sqrt(1 - z * z)
  return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z)
}

export function createInnerLayerAnchors() {
  const random = createSeededRandom(0x15c0a11)
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))
  const layerPhase = 0.44

  return Array.from({ length: INNER_LAYER_NODE_COUNT }, (_, layerIndex) => {
    const normalizedY = 1 - ((layerIndex + 0.5) / INNER_LAYER_NODE_COUNT) * 2
    const horizontalRadius = Math.sqrt(Math.max(0, 1 - normalizedY * normalizedY))
    const angle = layerIndex * goldenAngle + layerPhase + (random() - 0.5) * 0.04
    const yOffset = (random() - 0.5) * 0.018
    const directionJitter = randomDirection(random)
    const directionStrength = 0.008 + random() * 0.006
    const radius = 0.116 + random() * 0.009

    return new THREE.Vector3(
      Math.cos(angle) * horizontalRadius,
      normalizedY + yOffset,
      Math.sin(angle) * horizontalRadius,
    )
      .addScaledVector(directionJitter, directionStrength)
      .normalize()
      .multiplyScalar(radius)
  })
}

export function createGeodesicShell(frequency: number) {
  const goldenRatio = (1 + Math.sqrt(5)) / 2
  const baseVertices = [
    [-1, goldenRatio, 0], [1, goldenRatio, 0], [-1, -goldenRatio, 0], [1, -goldenRatio, 0],
    [0, -1, goldenRatio], [0, 1, goldenRatio], [0, -1, -goldenRatio], [0, 1, -goldenRatio],
    [goldenRatio, 0, -1], [goldenRatio, 0, 1], [-goldenRatio, 0, -1], [-goldenRatio, 0, 1],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize())
  const baseFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ]
  const rotation = new THREE.Euler(0.18, 0.35, -0.08)
  const directions: THREE.Vector3[] = []
  const vertexLookup = new Map<string, number>()
  const edgeKeys = new Set<string>()
  const edges: Array<{ start: number; end: number }> = []

  const getVertex = (point: THREE.Vector3) => {
    point.normalize().applyEuler(rotation)
    const key = `${point.x.toFixed(6)}:${point.y.toFixed(6)}:${point.z.toFixed(6)}`
    const existing = vertexLookup.get(key)
    if (existing !== undefined) return existing
    const index = directions.length
    directions.push(point.clone())
    vertexLookup.set(key, index)
    return index
  }

  const addEdge = (start: number, end: number) => {
    const low = Math.min(start, end)
    const high = Math.max(start, end)
    const key = `${low}:${high}`
    if (edgeKeys.has(key)) return
    edgeKeys.add(key)
    edges.push({ start: low, end: high })
  }

  baseFaces.forEach(([aIndex, bIndex, cIndex]) => {
    const a = baseVertices[aIndex]
    const b = baseVertices[bIndex]
    const c = baseVertices[cIndex]
    const grid = new Map<string, number>()

    for (let i = 0; i <= frequency; i++) {
      for (let j = 0; j <= frequency - i; j++) {
        const k = frequency - i - j
        const point = a.clone().multiplyScalar(k)
          .addScaledVector(b, i)
          .addScaledVector(c, j)
          .multiplyScalar(1 / frequency)
        grid.set(`${i}:${j}`, getVertex(point))
      }
    }

    for (let i = 0; i < frequency; i++) {
      for (let j = 0; j < frequency - i; j++) {
        const first = grid.get(`${i}:${j}`)!
        const second = grid.get(`${i + 1}:${j}`)!
        const third = grid.get(`${i}:${j + 1}`)!
        addEdge(first, second)
        addEdge(second, third)
        addEdge(third, first)

        if (j < frequency - i - 1) {
          const fourth = grid.get(`${i + 1}:${j + 1}`)!
          addEdge(second, fourth)
          addEdge(fourth, third)
        }
      }
    }
  })

  return { directions, edges }
}

function curvedPoint(
  output: THREE.Vector3,
  edge: GraphEdge,
  nodes: GraphNode[],
  progress: number,
) {
  const start = nodes[edge.start].position
  const end = nodes[edge.end].position
  output.copy(start).lerp(end, progress)
  const currentRadius = output.length()
  if (currentRadius > 0.0001) {
    const targetRadius = THREE.MathUtils.lerp(start.length(), end.length(), progress)
    const naturalArc = Math.max(0, targetRadius - currentRadius) * 0.78
    const outwardLift = Math.sin(progress * Math.PI) * (0.002 + start.distanceTo(end) * 0.018)
    output.multiplyScalar((currentRadius + naturalArc + outwardLift) / currentRadius)
  }
  return output
}

function buildGraph(): GraphData {
  const random = createSeededRandom(0x0b51d14a)
  const innerLayerAnchors = createInnerLayerAnchors()
  const nodes: GraphNode[] = []
  for (let index = 0; index < NODE_COUNT; index++) {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5))
    const layer = index === 0 ? 0 : index < INNER_LAYER_END ? 1 : 2
    const layerCount = layer === 0
      ? 1
      : layer === 1
        ? INNER_LAYER_NODE_COUNT
        : OUTER_LAYER_NODE_COUNT
    const layerIndex = layer === 0
      ? 0
      : layer === 1
        ? index - 1
        : index - INNER_LAYER_END
    let base: THREE.Vector3

    if (layer === 0) {
      base = new THREE.Vector3(0, 0, 0)
    } else {
      const normalizedY = 1 - ((layerIndex + 0.5) / layerCount) * 2
      const horizontalRadius = Math.sqrt(Math.max(0, 1 - normalizedY * normalizedY))
      const layerPhase = layer === 1 ? 0.44 : 2.17
      const angleRandom = random()
      const yRandom = random()
      const directionJitter = randomDirection(random)
      const directionStrengthRandom = random()
      const radiusRandom = random()

      if (layer === 1) {
        base = innerLayerAnchors[layerIndex].clone()
      } else {
        const angle = layerIndex * goldenAngle + layerPhase + (angleRandom - 0.5) * 0.22
        const direction = new THREE.Vector3(
          Math.cos(angle) * horizontalRadius,
          normalizedY + (yRandom - 0.5) * 0.040,
          Math.sin(angle) * horizontalRadius,
        )
          .addScaledVector(directionJitter, 0.032 + directionStrengthRandom * 0.038)
          .normalize()
        base = direction.multiplyScalar(0.392 + radiusRandom * 0.046)
      }
    }
    const azimuth = Math.atan2(base.z, base.x)
    const cluster = Math.min(
      CLUSTER_COUNT - 1,
      Math.floor(((azimuth + Math.PI) / (Math.PI * 2)) * CLUSTER_COUNT),
    )

    const importanceRoll = random()
    const importance = layer === 0
      ? 1.18
      : importanceRoll > 0.86
        ? 0.68 + random() * 0.25
        : 0.24 + random() * 0.34
    let colorMix: number
    if (layer === 0) {
      colorMix = 0.94
    } else if (layer === 1) {
      colorMix = 0
    } else {
      const colorBucket = (layerIndex * 17) % OUTER_LAYER_NODE_COUNT
      const cyanCount = 13
      colorMix = colorBucket < cyanCount
        ? 0.80 + random() * 0.15
        : 0.06 + random() * 0.16
    }

    nodes.push({
      base,
      position: base.clone(),
      drift: layer === 0
        ? new THREE.Vector3(0.0008, 0.0008, 0.0006)
        : new THREE.Vector3(
          0.0025 + random() * 0.0055,
          0.0025 + random() * 0.0055,
          0.0020 + random() * 0.0048,
        ),
      frequency: new THREE.Vector3(
        0.105 + random() * 0.105,
        0.090 + random() * 0.120,
        0.075 + random() * 0.105,
      ),
      phase: new THREE.Vector3(random() * 20, random() * 20, random() * 20),
      importance,
      size: layer === 0 ? 10.0 : 3.40 + importance * 2.05 + random() * 0.70,
      colorMix,
      cluster,
      layer,
    })
  }

  const edges: GraphEdge[] = []
  const edgeKeys = new Set<string>()
  const degree = new Uint8Array(NODE_COUNT)

  const addEdge = (start: number, end: number) => {
    const isCenterLink = start === 0 || end === 0
    if (
      start === end ||
      (!isCenterLink && (degree[start] >= 5 || degree[end] >= 5))
    ) return false
    const low = Math.min(start, end)
    const high = Math.max(start, end)
    const key = `${low}:${high}`
    if (edgeKeys.has(key)) return false

    const direction = nodes[high].base.clone().sub(nodes[low].base).normalize()
    const reference = Math.abs(direction.y) < 0.82
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0)
    const perpendicular = new THREE.Vector3().crossVectors(direction, reference).normalize()
    const second = new THREE.Vector3().crossVectors(direction, perpendicular).normalize()
    const edgeLength = nodes[high].base.distanceTo(nodes[low].base)
    const curve = 0.004 + random() * 0.009 + edgeLength * 0.018
    // Negative seed marks only the center spokes as gold-only.
    const seed = isCenterLink ? -1 : random()

    edges.push({
      start: low,
      end: high,
      seed,
      visible: SHOW_OUTER_GRAPH_LINES || (nodes[low].layer < 2 && nodes[high].layer < 2),
      bendA: perpendicular.multiplyScalar(curve * (random() > 0.5 ? 1 : -1)),
      bendB: second.multiplyScalar(curve * (0.22 + random() * 0.32)),
    })
    edgeKeys.add(key)
    degree[start]++
    degree[end]++
    return true
  }

  // Every inner-layer node connects to the center and exactly four nearby 3D neighbours.
  for (let index = 1; index < INNER_LAYER_END; index++) addEdge(0, index)
  const remainingInnerConnections = new Uint8Array(INNER_LAYER_END)
  remainingInnerConnections.fill(4, 1)

  while (true) {
    const start = Array.from({ length: INNER_LAYER_NODE_COUNT }, (_, offset) => offset + 1)
      .sort((left, right) => (
        remainingInnerConnections[right] - remainingInnerConnections[left]
        || left - right
      ))[0]
    const needed = remainingInnerConnections[start]
    if (needed === 0) break

    const candidates = Array.from({ length: INNER_LAYER_NODE_COUNT }, (_, offset) => offset + 1)
      .filter((candidate) => (
        candidate !== start
        && remainingInnerConnections[candidate] > 0
        && !edgeKeys.has(`${Math.min(start, candidate)}:${Math.max(start, candidate)}`)
      ))
      .sort((left, right) => (
        remainingInnerConnections[right] - remainingInnerConnections[left]
        || nodes[start].base.distanceTo(nodes[left].base) - nodes[start].base.distanceTo(nodes[right].base)
      ))

    if (candidates.length < needed) {
      throw new Error('Unable to create the four-neighbour inner-layer graph')
    }

    for (const candidate of candidates.slice(0, needed)) {
      if (!addEdge(start, candidate)) continue
      remainingInnerConnections[start]--
      remainingInnerConnections[candidate]--
    }
  }

  for (let index = 0; index < NODE_COUNT; index++) {
    if (nodes[index].layer === 0) continue
    const targetDegree = nodes[index].layer === 1 ? 5 : 2 + Math.floor(random() * 3)
    const candidates = nodes
      .map((node, candidate) => ({
        candidate,
        distance: node.base.distanceTo(nodes[index].base),
        sameCluster: node.cluster === nodes[index].cluster,
      }))
      .filter(({ candidate }) => candidate !== index && nodes[candidate].layer === nodes[index].layer)
      .sort((left, right) => {
        const leftBias = left.distance * (left.sameCluster ? 0.76 : 1.12)
        const rightBias = right.distance * (right.sameCluster ? 0.76 : 1.12)
        return leftBias - rightBias
      })

    for (const candidate of candidates) {
      if (degree[index] >= targetDegree) break
      const layerLimit = nodes[index].layer === 1 ? 0.26 : nodes[index].layer === 2 ? 0.24 : 0.20
      const distanceLimit = candidate.sameCluster ? layerLimit * 1.12 : layerLimit
      if (candidate.distance <= distanceLimit) addEdge(index, candidate.candidate)
    }
  }

  for (let index = 0; index < NODE_COUNT; index++) {
    if (nodes[index].layer === 0) continue
    while (degree[index] < 2) {
      let nearest = -1
      let nearestDistance = Number.POSITIVE_INFINITY
      for (let candidate = 0; candidate < NODE_COUNT; candidate++) {
        if (
          candidate === index ||
          degree[candidate] >= 5 ||
          nodes[candidate].layer !== nodes[index].layer
        ) continue
        const distance = nodes[index].base.distanceTo(nodes[candidate].base)
        if (distance < nearestDistance && !edgeKeys.has(`${Math.min(index, candidate)}:${Math.max(index, candidate)}`)) {
          nearest = candidate
          nearestDistance = distance
        }
      }
      if (nearest < 0 || !addEdge(index, nearest)) break
    }
  }

  for (let layer = 1; layer <= 2; layer++) {
    while (true) {
      const layerNodes = nodes
        .map((_, index) => index)
        .filter((index) => nodes[index].layer === layer)
      const adjacency = Array.from({ length: NODE_COUNT }, () => [] as number[])
      edges.forEach((edge) => {
        adjacency[edge.start].push(edge.end)
        adjacency[edge.end].push(edge.start)
      })

      const components: number[][] = []
      const visited = new Uint8Array(NODE_COUNT)
      for (const root of layerNodes) {
        if (visited[root]) continue
        const component: number[] = []
        const queue = [root]
        visited[root] = 1
        while (queue.length) {
          const node = queue.pop()
          if (node === undefined) break
          component.push(node)
          adjacency[node].forEach((next) => {
            if (!visited[next]) {
              visited[next] = 1
              queue.push(next)
            }
          })
        }
        components.push(component)
      }

      if (components.length <= 1) break
      let nearestStart = -1
      let nearestEnd = -1
      let nearestDistance = Number.POSITIVE_INFINITY
      for (const start of components[0]) {
        if (degree[start] >= 5) continue
        for (let componentIndex = 1; componentIndex < components.length; componentIndex++) {
          for (const end of components[componentIndex]) {
            if (degree[end] >= 5) continue
            const distance = nodes[start].base.distanceTo(nodes[end].base)
            if (distance < nearestDistance) {
              nearestStart = start
              nearestEnd = end
              nearestDistance = distance
            }
          }
        }
      }
      if (nearestStart < 0 || !addEdge(nearestStart, nearestEnd)) break
    }
  }

  const neighbours = Array.from({ length: NODE_COUNT }, () => [] as number[])
  edges.forEach((edge, edgeIndex) => {
    neighbours[edge.start].push(edgeIndex)
    neighbours[edge.end].push(edgeIndex)
  })

  const nodePositions = new Float32Array(NODE_COUNT * 3)
  const nodeSizes = new Float32Array(NODE_COUNT)
  const nodeImportance = new Float32Array(NODE_COUNT)
  const nodeActivity = new Float32Array(NODE_COUNT)
  const nodeColors = new Float32Array(NODE_COUNT)
  nodes.forEach((node, index) => {
    node.position.toArray(nodePositions, index * 3)
    nodeSizes[index] = node.size
    nodeImportance[index] = node.importance
    nodeColors[index] = node.colorMix
  })

  const nodeGeometry = new THREE.BufferGeometry()
  nodeGeometry.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3))
  nodeGeometry.setAttribute('aSize', new THREE.BufferAttribute(nodeSizes, 1))
  nodeGeometry.setAttribute('aImportance', new THREE.BufferAttribute(nodeImportance, 1))
  nodeGeometry.setAttribute('aActivity', new THREE.BufferAttribute(nodeActivity, 1))
  nodeGeometry.setAttribute('aColorMix', new THREE.BufferAttribute(nodeColors, 1))

  const geodesicShell = createGeodesicShell(OUTER_GEODESIC_FREQUENCY)
  const outerNodeCount = geodesicShell.directions.length
  const outerPositions = new Float32Array(outerNodeCount * 3)
  const outerSizes = new Float32Array(outerNodeCount)
  const outerImportance = new Float32Array(outerNodeCount)
  const outerActivity = new Float32Array(outerNodeCount)
  const outerColors = new Float32Array(outerNodeCount)
  const outerRadius = 0.555

  for (let index = 0; index < outerNodeCount; index++) {
    geodesicShell.directions[index].clone().multiplyScalar(outerRadius).toArray(outerPositions, index * 3)

    const importance = 0.16 + random() * 0.38
    outerSizes[index] = 2.70 + importance * 1.65 + random() * 0.34
    outerImportance[index] = importance
    const colorClass = (index * 17) % 4
    outerColors[index] = colorClass === 0
      ? 0.80 + random() * 0.15
      : 0.06 + random() * 0.16
  }

  const outerNodeGeometry = new THREE.BufferGeometry()
  outerNodeGeometry.setAttribute('position', new THREE.BufferAttribute(outerPositions, 3))
  outerNodeGeometry.setAttribute('aSize', new THREE.BufferAttribute(outerSizes, 1))
  outerNodeGeometry.setAttribute('aImportance', new THREE.BufferAttribute(outerImportance, 1))
  outerNodeGeometry.setAttribute('aActivity', new THREE.BufferAttribute(outerActivity, 1))
  outerNodeGeometry.setAttribute('aColorMix', new THREE.BufferAttribute(outerColors, 1))

  const outerEdges = geodesicShell.edges.map((edge) => ({ ...edge, seed: random() }))

  const outerLinePositions: number[] = []
  const outerLineProgress: number[] = []
  const outerLineSeeds: number[] = []
  const outerLinePulsePositions: number[] = []
  const outerLinePulseStrengths: number[] = []
  const outerStart = new THREE.Vector3()
  const outerEnd = new THREE.Vector3()
  const outerPoint = new THREE.Vector3()
  const outerSegments = 3

  outerEdges.forEach((edge) => {
    outerStart.fromArray(outerPositions, edge.start * 3)
    outerEnd.fromArray(outerPositions, edge.end * 3)
    for (let segment = 0; segment < outerSegments; segment++) {
      const startProgress = segment / outerSegments
      const endProgress = (segment + 1) / outerSegments
      for (const progress of [startProgress, endProgress]) {
        outerPoint.copy(outerStart).lerp(outerEnd, progress).normalize().multiplyScalar(outerRadius)
        outerLinePositions.push(outerPoint.x, outerPoint.y, outerPoint.z)
        outerLineProgress.push(progress)
        outerLineSeeds.push(edge.seed)
        outerLinePulsePositions.push(0)
        outerLinePulseStrengths.push(0)
      }
    }
  })

  const outerLineGeometry = new THREE.BufferGeometry()
  outerLineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(outerLinePositions, 3))
  outerLineGeometry.setAttribute('aProgress', new THREE.Float32BufferAttribute(outerLineProgress, 1))
  outerLineGeometry.setAttribute('aEdgeSeed', new THREE.Float32BufferAttribute(outerLineSeeds, 1))
  outerLineGeometry.setAttribute('aPulsePosition', new THREE.Float32BufferAttribute(outerLinePulsePositions, 1))
  outerLineGeometry.setAttribute('aPulseStrength', new THREE.Float32BufferAttribute(outerLinePulseStrengths, 1))
  outerLineGeometry.setAttribute(
    'aVisibility',
    new THREE.Float32BufferAttribute(new Float32Array(outerLineProgress.length).fill(1), 1),
  )

  const outerSparkCount = outerNodeCount * 2
  const outerSparkPositions = new Float32Array(outerSparkCount * 3)
  const outerSparkDirections = new Float32Array(outerSparkCount * 3)
  const outerSparkSeeds = new Float32Array(outerSparkCount)
  const outerSparkSizes = new Float32Array(outerSparkCount)
  const outerSparkReach = new Float32Array(outerSparkCount)
  const sparkRadial = new THREE.Vector3()
  const sparkTangent = new THREE.Vector3()
  const sparkDirection = new THREE.Vector3()

  for (let index = 0; index < outerSparkCount; index++) {
    const nodeIndex = index % outerNodeCount
    sparkRadial.fromArray(outerPositions, nodeIndex * 3).normalize()
    sparkTangent.copy(randomDirection(random))
    sparkTangent.addScaledVector(sparkRadial, -sparkTangent.dot(sparkRadial)).normalize()
    const tangentOffset = (random() - 0.5) * 0.024
    sparkRadial.clone()
      .multiplyScalar(outerRadius + 0.003 + random() * 0.010)
      .addScaledVector(sparkTangent, tangentOffset)
      .toArray(outerSparkPositions, index * 3)
    sparkDirection.copy(sparkRadial)
      .multiplyScalar(0.88 + random() * 0.18)
      .addScaledVector(sparkTangent, (random() - 0.5) * 0.44)
      .normalize()
      .toArray(outerSparkDirections, index * 3)
    outerSparkSeeds[index] = random()
    outerSparkSizes[index] = 2.8 + random() * 2.4
    outerSparkReach[index] = 0.070 + Math.pow(random(), 1.8) * 0.150
  }

  const outerSparkGeometry = new THREE.BufferGeometry()
  outerSparkGeometry.setAttribute('position', new THREE.BufferAttribute(outerSparkPositions, 3))
  outerSparkGeometry.setAttribute('aDirection', new THREE.BufferAttribute(outerSparkDirections, 3))
  outerSparkGeometry.setAttribute('aSeed', new THREE.BufferAttribute(outerSparkSeeds, 1))
  outerSparkGeometry.setAttribute('aSize', new THREE.BufferAttribute(outerSparkSizes, 1))
  outerSparkGeometry.setAttribute('aReach', new THREE.BufferAttribute(outerSparkReach, 1))

  const lineVertexCount = edges.length * EDGE_SEGMENTS * 2
  const linePositions = new Float32Array(lineVertexCount * 3)
  const lineProgress = new Float32Array(lineVertexCount)
  const lineSeeds = new Float32Array(lineVertexCount)
  const linePulsePosition = new Float32Array(lineVertexCount)
  const linePulseStrength = new Float32Array(lineVertexCount)
  const lineVisibility = new Float32Array(lineVertexCount)
  const point = new THREE.Vector3()
  let lineVertex = 0

  edges.forEach((edge) => {
    for (let segment = 0; segment < EDGE_SEGMENTS; segment++) {
      const startProgress = segment / EDGE_SEGMENTS
      const endProgress = (segment + 1) / EDGE_SEGMENTS
      curvedPoint(point, edge, nodes, startProgress).toArray(linePositions, lineVertex * 3)
      lineProgress[lineVertex] = startProgress
      lineSeeds[lineVertex] = edge.seed
      lineVisibility[lineVertex] = edge.visible ? 1 : 0
      lineVertex++
      curvedPoint(point, edge, nodes, endProgress).toArray(linePositions, lineVertex * 3)
      lineProgress[lineVertex] = endProgress
      lineSeeds[lineVertex] = edge.seed
      lineVisibility[lineVertex] = edge.visible ? 1 : 0
      lineVertex++
    }
  })

  const lineGeometry = new THREE.BufferGeometry()
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3))
  lineGeometry.setAttribute('aProgress', new THREE.BufferAttribute(lineProgress, 1))
  lineGeometry.setAttribute('aEdgeSeed', new THREE.BufferAttribute(lineSeeds, 1))
  lineGeometry.setAttribute('aPulsePosition', new THREE.BufferAttribute(linePulsePosition, 1))
  lineGeometry.setAttribute('aPulseStrength', new THREE.BufferAttribute(linePulseStrength, 1))
  lineGeometry.setAttribute('aVisibility', new THREE.BufferAttribute(lineVisibility, 1))

  const pulsePositions = new Float32Array(MAX_PULSES * 3)
  const pulseSizes = new Float32Array(MAX_PULSES)
  const pulseStrengths = new Float32Array(MAX_PULSES)
  const pulseColors = new Float32Array(MAX_PULSES)
  pulseSizes.fill(2.8)

  const pulseGeometry = new THREE.BufferGeometry()
  pulseGeometry.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3))
  pulseGeometry.setAttribute('aSize', new THREE.BufferAttribute(pulseSizes, 1))
  pulseGeometry.setAttribute('aStrength', new THREE.BufferAttribute(pulseStrengths, 1))
  pulseGeometry.setAttribute('aColorMix', new THREE.BufferAttribute(pulseColors, 1))

  return {
    nodes,
    edges,
    neighbours,
    nodeGeometry,
    outerNodeGeometry,
    outerLineGeometry,
    outerSparkGeometry,
    lineGeometry,
    pulseGeometry,
    nodeActivity,
    pulses: [],
    nextPulseAt: 0.8,
    random,
  }
}

function spawnPulse(graph: GraphData, edgeIndex: number, from: number, hops: number, strength = 1) {
  if (graph.pulses.length >= MAX_PULSES) return
  const edge = graph.edges[edgeIndex]
  const to = edge.start === from ? edge.end : edge.start
  graph.pulses.push({
    edge: edgeIndex,
    from,
    to,
    progress: 0,
    speed: 0.34 + graph.random() * 0.24,
    strength,
    hops,
  })
}

export type InnerEnergyNetworkProps = {
  audioLevel: number
  activityLevel: number
}

export function InnerEnergyNetwork({ audioLevel, activityLevel }: InnerEnergyNetworkProps) {
  const lineMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const outerLineMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const nodeMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const outerNodeMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const outerSparkMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const pulseMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const nodeCoreRef = useRef<THREE.InstancedMesh>(null)
  const graph = useMemo(buildGraph, [])
  const transform = useMemo(() => new THREE.Object3D(), [])
  const color = useMemo(() => new THREE.Color(), [])
  const point = useMemo(() => new THREE.Vector3(), [])
  const animationTimeRef = useRef(0)
  const { gl } = useThree()
  const pixelRatio = Math.min(gl.getPixelRatio(), 1.75)

  const lineUniforms = useMemo<Uniforms>(
    () => ({ uTime: { value: 0 }, uLayerOpacity: { value: 1 } }),
    [],
  )
  const outerLineUniforms = useMemo<Uniforms>(
    () => ({ uTime: { value: 0 }, uLayerOpacity: { value: 0.42 } }),
    [],
  )
  const nodeUniforms = useMemo<Uniforms>(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uLayerOpacity: { value: 1 },
    }),
    [pixelRatio],
  )
  const outerNodeUniforms = useMemo<Uniforms>(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uLayerOpacity: { value: 0.68 },
    }),
    [pixelRatio],
  )
  const pulseUniforms = useMemo<Uniforms>(
    () => ({ uPixelRatio: { value: pixelRatio } }),
    [pixelRatio],
  )
  const outerSparkUniforms = useMemo<Uniforms>(
    () => ({ uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } }),
    [pixelRatio],
  )

  useFrame((_, delta) => {
    const frameDelta = Math.min(delta, 0.05)
    animationTimeRef.current += frameDelta * (1 + activityLevel * 0.25 + audioLevel * 0.12)
    const time = animationTimeRef.current
    if (lineMaterialRef.current) lineMaterialRef.current.uniforms.uTime.value = time
    if (outerLineMaterialRef.current) outerLineMaterialRef.current.uniforms.uTime.value = time * 0.72
    if (nodeMaterialRef.current) nodeMaterialRef.current.uniforms.uTime.value = time
    if (outerNodeMaterialRef.current) outerNodeMaterialRef.current.uniforms.uTime.value = time * 0.83
    if (outerSparkMaterialRef.current) outerSparkMaterialRef.current.uniforms.uTime.value = time

    graph.nodes.forEach((node, index) => {
      node.position.set(
        node.base.x + Math.sin(time * node.frequency.x + node.phase.x) * node.drift.x,
        node.base.y + Math.sin(time * node.frequency.y + node.phase.y) * node.drift.y,
        node.base.z + Math.sin(time * node.frequency.z + node.phase.z) * node.drift.z,
      )
      node.position.toArray(graph.nodeGeometry.attributes.position.array, index * 3)
      graph.nodeActivity[index] = Math.max(0, graph.nodeActivity[index] - frameDelta * 0.78)

      if (nodeCoreRef.current) {
        transform.position.copy(node.position)
        const activity = graph.nodeActivity[index]
        const heartbeat = index === 0
          ? 1
            + Math.sin(time * 1.85) * 0.025
            + Math.pow(Math.max(0, Math.sin(time * 1.12)), 7) * (0.12 + audioLevel * 0.18)
          : 1
        const baseCoreSize = index === 0 ? 0.023 : 0.0072 + node.importance * 0.0084
        const localDepthRange = node.layer === 1 ? 0.13 : 0.5
        const depth = THREE.MathUtils.clamp(
          (node.position.z + localDepthRange) / (localDepthRange * 2),
          0,
          1,
        )
        const depthScale = node.layer === 1 ? THREE.MathUtils.lerp(0.82, 1.18, depth) : 1
        const coreSize = baseCoreSize * heartbeat * (1 + activity * 0.55) * depthScale
        transform.scale.setScalar(coreSize)
        transform.rotation.set(
          node.phase.x * 0.1 + Math.sin(time * node.frequency.x) * 0.16,
          node.phase.y * 0.1 + Math.sin(time * node.frequency.y) * 0.16,
          0,
        )
        transform.updateMatrix()
        nodeCoreRef.current.setMatrixAt(index, transform.matrix)

        if (node.colorMix > 0.72) color.setRGB(0.055, 0.76 + depth * 0.18, 1.18)
        else color.setRGB(1.0, 0.40 + depth * 0.18, 0.045)
        color.multiplyScalar(
          1.04 + node.importance * 0.52 + depth * 0.40 + activity * 1.10 + (index === 0 ? heartbeat * 0.72 : 0),
        )
        nodeCoreRef.current.setColorAt(index, color)
      }
    })

    ;(graph.nodeGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(graph.nodeGeometry.attributes.aActivity as THREE.BufferAttribute).needsUpdate = true
    if (nodeCoreRef.current) {
      nodeCoreRef.current.instanceMatrix.needsUpdate = true
      if (nodeCoreRef.current.instanceColor) nodeCoreRef.current.instanceColor.needsUpdate = true
    }

    const linePositions = graph.lineGeometry.attributes.position.array
    let lineVertex = 0
    graph.edges.forEach((edge) => {
      for (let segment = 0; segment < EDGE_SEGMENTS; segment++) {
        curvedPoint(point, edge, graph.nodes, segment / EDGE_SEGMENTS).toArray(linePositions, lineVertex * 3)
        lineVertex++
        curvedPoint(point, edge, graph.nodes, (segment + 1) / EDGE_SEGMENTS).toArray(linePositions, lineVertex * 3)
        lineVertex++
      }
    })
    ;(graph.lineGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true

    if (time >= graph.nextPulseAt && graph.pulses.length < MAX_PULSES - 2) {
      const candidateA = Math.floor(graph.random() * NODE_COUNT)
      const candidateB = Math.floor(graph.random() * NODE_COUNT)
      const preferredSource = graph.nodes[candidateA].importance > graph.nodes[candidateB].importance
        ? candidateA
        : candidateB
      const visibleSources = graph.neighbours
        .map((edgeIndices, nodeIndex) => ({ edgeIndices, nodeIndex }))
        .filter(({ edgeIndices }) => edgeIndices.some((edgeIndex) => graph.edges[edgeIndex].visible))
      const source = graph.neighbours[preferredSource].some((edgeIndex) => graph.edges[edgeIndex].visible)
        ? preferredSource
        : visibleSources[Math.floor(graph.random() * visibleSources.length)].nodeIndex
      const available = graph.neighbours[source].filter((edgeIndex) => graph.edges[edgeIndex].visible)
      if (available.length) spawnPulse(graph, available[Math.floor(graph.random() * available.length)], source, 0)
      const pulseCadence = 1 + activityLevel * 0.9
      graph.nextPulseAt = time + (1.15 + graph.random() * 1.75) / pulseCadence
    }

    for (let index = graph.pulses.length - 1; index >= 0; index--) {
      const pulse = graph.pulses[index]
      pulse.progress += frameDelta * pulse.speed * (1 + activityLevel * 0.32)
      if (pulse.progress < 1) continue

      graph.nodeActivity[pulse.to] = Math.max(graph.nodeActivity[pulse.to], pulse.strength)
      graph.pulses.splice(index, 1)
      if (pulse.hops >= 4 || graph.random() > 0.74) continue

      const nextEdges = graph.neighbours[pulse.to].filter(
        (edgeIndex) => edgeIndex !== pulse.edge && graph.edges[edgeIndex].visible,
      )
      if (!nextEdges.length) continue
      const nextEdge = nextEdges[Math.floor(graph.random() * nextEdges.length)]
      spawnPulse(graph, nextEdge, pulse.to, pulse.hops + 1, pulse.strength * 0.86)
      if (pulse.hops < 2 && graph.random() > 0.86 && nextEdges.length > 1) {
        const branch = nextEdges.find((edgeIndex) => edgeIndex !== nextEdge)
        if (branch !== undefined) spawnPulse(graph, branch, pulse.to, pulse.hops + 1, pulse.strength * 0.64)
      }
    }

    const linePulsePosition = graph.lineGeometry.attributes.aPulsePosition.array as Float32Array
    const linePulseStrength = graph.lineGeometry.attributes.aPulseStrength.array as Float32Array
    linePulseStrength.fill(0)
    graph.pulses.forEach((pulse) => {
      const edge = graph.edges[pulse.edge]
      const directedProgress = pulse.from === edge.start ? pulse.progress : 1 - pulse.progress
      const firstVertex = pulse.edge * EDGE_SEGMENTS * 2
      for (let vertex = 0; vertex < EDGE_SEGMENTS * 2; vertex++) {
        linePulsePosition[firstVertex + vertex] = directedProgress
        linePulseStrength[firstVertex + vertex] = Math.max(linePulseStrength[firstVertex + vertex], pulse.strength)
      }
    })
    ;(graph.lineGeometry.attributes.aPulsePosition as THREE.BufferAttribute).needsUpdate = true
    ;(graph.lineGeometry.attributes.aPulseStrength as THREE.BufferAttribute).needsUpdate = true

    const pulsePositions = graph.pulseGeometry.attributes.position.array
    const pulseStrengths = graph.pulseGeometry.attributes.aStrength.array as Float32Array
    const pulseColors = graph.pulseGeometry.attributes.aColorMix.array as Float32Array
    pulseStrengths.fill(0)
    graph.pulses.forEach((pulse, index) => {
      const edge = graph.edges[pulse.edge]
      const directedProgress = pulse.from === edge.start ? pulse.progress : 1 - pulse.progress
      curvedPoint(point, edge, graph.nodes, directedProgress).toArray(pulsePositions, index * 3)
      pulseStrengths[index] = pulse.strength
      pulseColors[index] = graph.nodes[pulse.to].colorMix
    })
    ;(graph.pulseGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(graph.pulseGeometry.attributes.aStrength as THREE.BufferAttribute).needsUpdate = true
    ;(graph.pulseGeometry.attributes.aColorMix as THREE.BufferAttribute).needsUpdate = true
  })

  return (
    <group scale={INNER_CORE_SCALE}>
      <lineSegments geometry={graph.lineGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={lineMaterialRef}
          vertexShader={graphLineVertex}
          fragmentShader={graphLineFragment}
          uniforms={lineUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>

      {SHOW_OUTER_NODE_SHELL && (
        <lineSegments geometry={graph.outerLineGeometry} frustumCulled={false} renderOrder={0}>
          <shaderMaterial
            ref={outerLineMaterialRef}
            vertexShader={graphLineVertex}
            fragmentShader={graphLineFragment}
            uniforms={outerLineUniforms}
            transparent
            depthWrite={false}
            toneMapped={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>
      )}

      <instancedMesh
        ref={nodeCoreRef}
        args={[undefined, undefined, NODE_COUNT]}
        frustumCulled={false}
        renderOrder={2}
      >
        <sphereGeometry args={[1, 7, 5]} />
        <meshBasicMaterial vertexColors toneMapped={false} />
      </instancedMesh>

      <points geometry={graph.nodeGeometry} frustumCulled={false} renderOrder={3}>
        <shaderMaterial
          ref={nodeMaterialRef}
          vertexShader={graphNodeGlowVertex}
          fragmentShader={graphNodeGlowFragment}
          uniforms={nodeUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {SHOW_OUTER_NODE_SHELL && (
        <points geometry={graph.outerNodeGeometry} frustumCulled={false} renderOrder={1}>
          <shaderMaterial
            ref={outerNodeMaterialRef}
            vertexShader={graphNodeGlowVertex}
            fragmentShader={graphNodeGlowFragment}
            uniforms={outerNodeUniforms}
            transparent
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      )}

      {SHOW_OUTER_NODE_SHELL && (
        <points geometry={graph.outerSparkGeometry} frustumCulled={false} renderOrder={4}>
          <shaderMaterial
            ref={outerSparkMaterialRef}
            vertexShader={outerSparkVertex}
            fragmentShader={outerSparkFragment}
            uniforms={outerSparkUniforms}
            transparent
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      )}

      <points geometry={graph.pulseGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={pulseMaterialRef}
          vertexShader={graphPulseVertex}
          fragmentShader={graphPulseFragment}
          uniforms={pulseUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  )
}

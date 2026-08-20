import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import * as THREE from 'three'
import { EnergyCore } from './EnergyCore'

export type PresenceOrbProps = {
  className?: string
}

export function PresenceOrb({ className }: PresenceOrbProps) {
  return (
    <Canvas
      className={className}
      camera={{ position: [0, 0, 5.15], fov: 42, near: 0.1, far: 30 }}
      dpr={[1, 1.75]}
      gl={{
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor('#000000', 1)
        scene.background = new THREE.Color('#000000')
      }}
    >
      <Suspense fallback={null}>
        <EnergyCore />
        <EffectComposer multisampling={0}>
          <Bloom intensity={1.6} luminanceThreshold={0.08} luminanceSmoothing={0.78} mipmapBlur />
        </EffectComposer>
      </Suspense>
    </Canvas>
  )
}

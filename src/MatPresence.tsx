import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import * as THREE from 'three'
import { EnergyCore } from './components/EnergyCore'
import type { MatPresenceProps } from './types'

const rootStyle = {
  position: 'relative',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  isolation: 'isolate',
} as const

const canvasStyle = {
  display: 'block',
  width: '100%',
  height: '100%',
  touchAction: 'none',
  filter: [
    'brightness(1.12)',
    'saturate(1.06)',
    'drop-shadow(0 0 3px rgba(92, 220, 255, 0.42))',
    'drop-shadow(0 0 8px rgba(26, 148, 255, 0.22))',
    'drop-shadow(0 0 5px rgba(255, 166, 52, 0.18))',
  ].join(' '),
  willChange: 'filter',
} as const

function clampLevel(value: number) {
  if (!Number.isFinite(value)) return 0
  return THREE.MathUtils.clamp(value, 0, 1)
}

// No <EffectComposer>/<Bloom> here on purpose — `postprocessing`'s (and by
// extension @react-three/postprocessing's) final composite pass writes
// alpha=1 across the frame regardless of the renderer's own clear alpha or
// each effect's blend function, which showed up as a translucent rectangle
// over whatever this canvas sits on top of. Verified by toggling it off:
// removing it made the canvas genuinely pixel-transparent outside the orb's
// own geometry; keeping it did not, no matter how `gl`/`scene.background`
// were configured. The orb's own additive-blended materials (see
// EnergyCore/InnerEnergyNetwork/JarvisOuterLayer) already carry most of its
// glow character directly, so this is a real but bounded loss, not a
// redesign — true transparency was the explicit requirement.

export function MatPresence({
  state,
  audioLevel,
  activityLevel,
  className,
}: MatPresenceProps) {
  const normalizedAudio = clampLevel(audioLevel)
  const normalizedActivity = clampLevel(activityLevel)

  return (
    <div className={className} style={rootStyle} aria-label="MAT Presence real-time visualization">
      <Canvas
        style={canvasStyle}
        camera={{ position: [0, 0, 5.15], fov: 42, near: 0.1, far: 30 }}
        dpr={[1, 1.75]}
        gl={{
          antialias: false,
          alpha: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl, scene }) => {
          gl.setClearColor(0x000000, 0)
          scene.background = null
        }}
      >
        <Suspense fallback={null}>
          <EnergyCore
            state={state}
            audioLevel={normalizedAudio}
            activityLevel={normalizedActivity}
          />
        </Suspense>
      </Canvas>
    </div>
  )
}

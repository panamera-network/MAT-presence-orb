# MAT Presence Orb

Reusable real-time MAT Presence visualization for React and Three.js.

```tsx
import { MatPresence, type MatPresenceState } from '@panamera-network/mat-presence-orb'

const state: MatPresenceState = 'thinking'

export function PresencePanel() {
  return (
    <div style={{ width: 480, height: 480 }}>
      <MatPresence state={state} audioLevel={0.2} activityLevel={0.7} />
    </div>
  )
}
```

`audioLevel` and `activityLevel` are clamped to `0–1`. The host owns the component's
layout dimensions; `MatPresence` owns its Canvas, camera, scene, shaders, animation,
and post-processing.

Available states are `idle`, `listening`, `thinking`, `speaking`, and `error`.

Run the standalone demo with:

```sh
pnpm dev
```

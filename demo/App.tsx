import { MatPresence } from '../src'

export default function App() {
  return (
    <main className="orb-demo" aria-label="MAT Presence Orb package demo">
      <MatPresence
        className="orb-demo__presence"
        state="idle"
        audioLevel={0}
        activityLevel={0}
      />
    </main>
  )
}


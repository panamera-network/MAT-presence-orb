export type MatPresenceState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error'

export type MatPresenceProps = {
  state: MatPresenceState
  audioLevel: number
  activityLevel: number
  className?: string
}


export interface ExerciseResult {
  readonly completed: boolean
  readonly readings: readonly (readonly [label: string, value: string])[]
  readonly events: readonly string[]
  readonly explanation: string
  readonly metrics: Readonly<Record<string, number>>
}

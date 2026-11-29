export const learningLevels = ['beginner', 'advanced'] as const
export type LearningLevel = (typeof learningLevels)[number]
export const defaultLevel: LearningLevel = 'beginner'
export const settingsKey = 'blockverse:settings'
const version = 1

type SettingsStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function readLearningLevel(storage?: SettingsStorage): LearningLevel {
  try {
    const raw = (storage ?? window.localStorage).getItem(settingsKey)
    if (!raw) return defaultLevel

    const settings: unknown = JSON.parse(raw)
    if (typeof settings === 'object' && settings !== null &&
      'version' in settings && settings.version === version &&
      'level' in settings && settings.level === 'advanced') {
      return 'advanced'
    }
  } catch {
    // The shell remains usable with corrupt or unavailable storage.
  }
  return defaultLevel
}

export function saveLearningLevel(level: LearningLevel, storage?: SettingsStorage) {
  try {
    (storage ?? window.localStorage).setItem(settingsKey, JSON.stringify({ version, level }))
  } catch {
    // The current session can still use the selected level.
  }
}

export function resetSettings(storage?: SettingsStorage) {
  try {
    (storage ?? window.localStorage).removeItem(settingsKey)
  } catch {
    // The shell can still reset its session state.
  }
}

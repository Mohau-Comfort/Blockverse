import { describe, expect, it } from 'vitest'
import { defaultLevel, readLearningLevel, resetSettings, saveLearningLevel, settingsKey } from './settings'

function memoryStorage() {
  const entries = new Map<string, string>()
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
}

describe('learning settings', () => {
  it('persists the selected level and resets only the BLOCKVERSE setting', () => {
    const storage = memoryStorage()
    storage.setItem('other-app', 'keep')
    expect(readLearningLevel(storage)).toBe(defaultLevel)
    saveLearningLevel('advanced', storage)
    expect(readLearningLevel(storage)).toBe('advanced')
    saveLearningLevel('beginner', storage)
    expect(readLearningLevel(storage)).toBe('beginner')
    resetSettings(storage)
    expect(readLearningLevel(storage)).toBe(defaultLevel)
    expect(storage.getItem(settingsKey)).toBeNull()
    expect(storage.getItem('other-app')).toBe('keep')
  })

  it.each(['{', 'null', 'true', '{"version":2,"level":"advanced"}', '{"version":1,"level":"expert"}'])(
    'uses the default for invalid or unsupported data %s',
    (raw) => {
      const storage = memoryStorage()
      storage.setItem(settingsKey, raw)
      expect(readLearningLevel(storage)).toBe(defaultLevel)
    },
  )

  it('handles blocked storage during read, write and reset', () => {
    const unavailable = () => { throw new Error('Storage is blocked') }
    const storage = { getItem: unavailable, setItem: unavailable, removeItem: unavailable }
    expect(readLearningLevel(storage)).toBe(defaultLevel)
    expect(() => saveLearningLevel('advanced', storage)).not.toThrow()
    expect(() => resetSettings(storage)).not.toThrow()
  })
})

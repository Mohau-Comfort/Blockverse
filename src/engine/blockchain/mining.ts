import { isDifficulty } from './chain'
import { blockId } from './crypto'
import { MAX_ATTEMPTS, type BlockHeader, type Hash } from './model'

export interface MiningProgress { readonly attempts: number; readonly elapsedMs: number }
export type MiningResult = MiningProgress & (
  | { readonly status: 'found'; readonly nonce: number; readonly hash: Hash }
  | { readonly status: 'exhausted' | 'cancelled' }
)

export async function mineHeader(template: BlockHeader, options: {
  signal?: AbortSignal
  attempts?: number
  onProgress?: (progress: MiningProgress) => void
} = {}): Promise<MiningResult> {
  if (!isDifficulty(template.difficulty)) throw new Error('Choose a valid difficulty.')
  const limit = options.attempts ?? MAX_ATTEMPTS
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ATTEMPTS) throw new Error('Mining attempts exceed the simulation bounds.')
  const started = performance.now()
  const stats = (attempts: number) => ({ attempts, elapsedMs: performance.now() - started })
  const prefix = '0'.repeat(template.difficulty)
  for (let nonce = 0; nonce < limit; nonce++) {
    if (options.signal?.aborted) return { status: 'cancelled', ...stats(nonce) }
    const hash = await blockId({ ...template, nonce })
    const attempts = nonce + 1
    if (options.signal?.aborted) return { status: 'cancelled', ...stats(attempts) }
    if (hash.startsWith(prefix)) return { status: 'found', hash, nonce, ...stats(attempts) }
    if (attempts % 128 === 0) options.onProgress?.(stats(attempts))
  }
  return { status: 'exhausted', ...stats(limit) }
}

export type WorkerMessage =
  | { type: 'progress'; progress: MiningProgress }
  | { type: 'result'; result: MiningResult }
  | { type: 'error'; message: string }

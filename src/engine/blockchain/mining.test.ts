import { expect, it } from 'vitest'
import { blockId } from './crypto'
import { meetsWorkTarget, workTarget } from './chain'
import { mineHeader } from './mining'
import type { BlockHeader } from './model'

const header: BlockHeader = { chainId: 'worker-test', height: 1, timestamp: 1, previous: '0'.repeat(64),
  root: '1'.repeat(64), miner: `blk_${'2'.repeat(64)}`, reward: { subsidy: 25n, fees: 0n }, difficulty: 1, nonce: 0 }

it('iterates real SHA-256 nonces and independently verifies the target', async () => {
  const result = await mineHeader(header)
  if (result.status !== 'found') throw new Error('The deterministic mining fixture did not succeed.')
  expect(result.attempts).toBe(result.nonce + 1)
  expect(await blockId({ ...header, nonce: result.nonce })).toBe(result.hash)
  expect(meetsWorkTarget(result.hash, header.difficulty)).toBe(true)
  expect(workTarget(2)).toBe('00' + 'f'.repeat(62))
})

it('bounds attempts and cancels during an in-flight hash', async () => {
  const abort = new AbortController()
  const mining = mineHeader({ ...header, difficulty: 3 }, { signal: abort.signal })
  abort.abort()
  expect(await mining).toMatchObject({ status: 'cancelled', attempts: 1 })
  await expect(mineHeader(header, { attempts: Infinity })).rejects.toThrow(/bounds/)
  // Select a first attempt that misses using a changed committed timestamp.
  const candidate = { ...header, difficulty: 3 }
  while (meetsWorkTarget(await blockId(candidate), 3)) candidate.timestamp++
  expect(await mineHeader(candidate, { attempts: 1 })).toMatchObject({ status: 'exhausted', attempts: 1 })
})

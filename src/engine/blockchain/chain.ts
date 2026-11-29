import { blockId, isAddress, isHex, sha256 } from './crypto'
import { accountAt, applyAuthenticated, authenticateTransaction, hasKeys, isBaseAmount, isRecord, startLedger } from './ledger'
import { merkleTree } from './merkle'
import {
  accept, reject, MAX_AMOUNT, MAX_ATTEMPTS, MAX_BLOCKS, MAX_CAPACITY, MAX_DIFFICULTY,
  type Block, type BlockHeader, type Blockchain, type ConsensusConfiguration, type LedgerState, type SignedTransaction,
  type ValidationResult, type WalletAddress,
} from './model'

const zeroHash = '0'.repeat(64)
const headerKeys = ['chainId', 'height', 'timestamp', 'previous', 'root', 'difficulty', 'nonce', 'miner', 'reward']

export function isDifficulty(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DIFFICULTY
}

export function workTarget(difficulty: number): string {
  if (!isDifficulty(difficulty)) throw new Error('Difficulty is outside the simulation range.')
  return '0'.repeat(difficulty) + 'f'.repeat(64 - difficulty)
}

export function meetsWorkTarget(hash: string, difficulty: number): boolean {
  return isDifficulty(difficulty) && isHex(hash, 64) && hash.startsWith('0'.repeat(difficulty))
}

export function blockWork(difficulty: number): bigint {
  if (!isDifficulty(difficulty)) throw new Error('Difficulty is outside the simulation range.')
  return 16n ** BigInt(difficulty)
}

export async function createGenesis(config: ConsensusConfiguration): Promise<Block> {
  if (typeof config.chainId !== 'string' || !config.chainId.trim() || config.chainId.length > 96
    || !Number.isInteger(config.capacity) || config.capacity < 1 || config.capacity > MAX_CAPACITY || !isBaseAmount(config.subsidy)
    || config.genesis.length > MAX_CAPACITY) throw new Error('Invalid network configuration.')
  const allocations = config.genesis.map((allocation) => ({ ...allocation }))
  startLedger(allocations)
  if (allocations.reduce((sum, allocation) => sum + allocation.amount, 0n) + config.subsidy * BigInt(MAX_BLOCKS - 1) > MAX_AMOUNT) {
    throw new Error('Network issuance exceeds the simulation limit.')
  }
  const root = await sha256(JSON.stringify([
    'blockverse/genesis/v1', config.capacity, config.subsidy.toString(),
    allocations.map(({ address, amount }) => [address, amount.toString()]),
  ]))
  const header: BlockHeader = {
    chainId: config.chainId, height: 0, timestamp: 0, previous: zeroHash, root,
    difficulty: 0, nonce: 0, miner: null, reward: { subsidy: 0n, fees: 0n },
  }
  return { header, hash: await blockId(header), transactions: [], allocations }
}

export async function prepareBlock(config: ConsensusConfiguration, previous: Block, miner: WalletAddress,
  transactions: readonly SignedTransaction[], difficulty: number, timestamp = previous.header.timestamp + 1): Promise<Block> {
  if (!isDifficulty(difficulty) || !isAddress(miner)) throw new Error('Choose a valid miner and difficulty.')
  if (transactions.length > config.capacity || previous.header.height + 1 >= MAX_BLOCKS) throw new Error('The simulation has reached its block or transaction limit.')
  const body = [...transactions]
  const header: BlockHeader = {
    chainId: config.chainId, previous: previous.hash, height: previous.header.height + 1, timestamp,
    root: (await merkleTree(body.map(({ id }) => id))).root, difficulty, nonce: 0, miner,
    reward: { subsidy: config.subsidy, fees: body.reduce((total, transaction) => total + transaction.fee, 0n) },
  }
  return { header, transactions: body, allocations: [], hash: await blockId(header) }
}

function headerShape(input: unknown): input is BlockHeader {
  if (!isRecord(input) || !hasKeys(input, headerKeys) || !isRecord(input.reward) || !hasKeys(input.reward, ['subsidy', 'fees'])) return false
  return typeof input.chainId === 'string' && Number.isSafeInteger(input.height) && Number.isSafeInteger(input.timestamp)
    && Number.isSafeInteger(input.nonce) && Number.isInteger(input.difficulty)
    && (input.miner === null || isAddress(input.miner)) && isHex(input.root, 64) && isHex(input.previous, 64)
    && isBaseAmount(input.reward.subsidy) && isBaseAmount(input.reward.fees)
}

function blockShape(input: unknown): input is Block {
  return isRecord(input) && hasKeys(input, ['hash', 'header', 'transactions', 'allocations']) && isHex(input.hash, 64)
    && headerShape(input.header) && Array.isArray(input.transactions) && Array.isArray(input.allocations)
}

interface ChainState { readonly ledger: LedgerState; readonly work: bigint }

export async function validateBlock(input: unknown, previous: Block, ledger: LedgerState,
  config: ConsensusConfiguration): Promise<ValidationResult<LedgerState>> {
  if (!blockShape(input)) return reject('STRUCTURE', 'The block header or body is malformed.')
  const { hash, transactions, allocations } = input
  const header = { ...input.header, reward: { ...input.header.reward } }
  if (header.chainId !== config.chainId) return reject('NETWORK', 'The block belongs to another network.')
  if (header.height !== previous.header.height + 1 || header.timestamp <= previous.header.timestamp || header.previous !== previous.hash) {
    return reject('LINK', 'Height, virtual timestamp or previous block hash does not match the parent.')
  }
  if (header.height >= MAX_BLOCKS || transactions.length > config.capacity) return reject('CAPACITY', 'The block or chain exceeds the simulation limit.')
  if (allocations.length || !header.miner || header.reward.subsidy !== config.subsidy) return reject('ISSUANCE', 'The block contains an unauthorised allocation or mining reward.')
  if (header.nonce < 0 || header.nonce >= MAX_ATTEMPTS || !isDifficulty(header.difficulty)) return reject('WORK', 'The nonce or difficulty is outside the simulation bounds.')
  if (await blockId(header) !== hash) return reject('HASH', 'The stored block hash does not match the header.')
  if (!meetsWorkTarget(hash, header.difficulty)) return reject('WORK', 'The SHA-256 hash misses the required target.')

  let updated = ledger
  let fees = 0n
  const ids: string[] = []
  for (const candidate of [...transactions]) {
    const verified = await authenticateTransaction(candidate, config.chainId)
    if (!verified.ok) return verified
    const applied = applyAuthenticated(updated, verified.value)
    if (!applied.ok) return applied
    ids.push(verified.value.id)
    fees += verified.value.fee
    updated = applied.value
  }
  if ((await merkleTree(ids)).root !== header.root) return reject('COMMITMENT', 'The ordered transactions do not match the Merkle root.')
  if (fees !== header.reward.fees) return reject('ISSUANCE', 'Declared fees do not equal the fees paid by the transfers.')
  const accounts = new Map(updated.accounts)
  const miner = accountAt(updated, header.miner)
  accounts.set(header.miner, { ...miner, balance: miner.balance + config.subsidy + fees })
  return accept({ accounts, confirmed: updated.confirmed, supply: ledger.supply + config.subsidy })
}

export async function validateChain(input: unknown, config: ConsensusConfiguration): Promise<ValidationResult<ChainState>> {
  if (!Array.isArray(input) || !input.length || input.length > MAX_BLOCKS) return reject('GENESIS', 'Expected a non-empty chain within the simulation limit.')
  const expected = await createGenesis(config)
  let previous: Block = expected
  const [genesis, ...candidates] = input
  if (!blockShape(genesis) || genesis.hash !== expected.hash || await blockId(genesis.header) !== expected.hash || genesis.transactions.length
    || genesis.allocations.length !== expected.allocations.length || !Array.from(genesis.allocations).every((allocation, index) => {
      const reference = expected.allocations[index]
      return isRecord(allocation) && hasKeys(allocation, ['address', 'amount']) && allocation.address === reference?.address && allocation.amount === reference.amount
    })) return reject('GENESIS', 'The chain does not start with the configured genesis and allocations.')
  let ledger = startLedger(expected.allocations)
  let work = 0n
  for (const candidate of candidates) {
    const checked = await validateBlock(candidate, previous, ledger, config)
    if (!checked.ok || !blockShape(candidate)) return checked.ok ? reject('STRUCTURE', 'Invalid block.') : checked
    ledger = checked.value
    work += blockWork(candidate.header.difficulty)
    previous = candidate
  }
  return accept({ ledger, work })
}

export const tip = (chain: Blockchain) => chain.at(-1)

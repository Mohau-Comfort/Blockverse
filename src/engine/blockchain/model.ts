export type WalletAddress = `blk_${string}`
export type Hash = string

export interface Wallet {
  readonly address: WalletAddress
  readonly publicKey: string
  readonly privateKey: CryptoKey
}

export interface Transaction {
  readonly chainId: string
  readonly sender: WalletAddress
  readonly recipient: WalletAddress
  readonly amount: bigint
  readonly fee: bigint
  readonly nonce: bigint
}

export interface SignedTransaction extends Transaction {
  readonly publicKey: string
  readonly signature: string
  readonly id: Hash
}

export interface Account {
  readonly balance: bigint
  readonly nextNonce: bigint
}

export interface LedgerState {
  readonly accounts: ReadonlyMap<WalletAddress, Account>
  readonly confirmed: ReadonlySet<Hash>
  readonly supply: bigint
}

export interface Allocation { readonly address: WalletAddress; readonly amount: bigint }
export interface MiningReward { readonly subsidy: bigint; readonly fees: bigint }
export interface Miner { readonly id: string; readonly address: WalletAddress }

export interface BlockHeader {
  readonly chainId: string
  readonly height: number
  readonly timestamp: number
  readonly previous: Hash
  readonly root: Hash
  readonly difficulty: number
  readonly nonce: number
  readonly miner: WalletAddress | null
  readonly reward: MiningReward
}

export interface Block {
  readonly header: BlockHeader
  readonly hash: Hash
  readonly transactions: readonly SignedTransaction[]
  readonly allocations: readonly Allocation[]
}

export type Blockchain = readonly Block[]

export interface ConsensusConfiguration {
  readonly chainId: string
  readonly genesis: readonly Allocation[]
  readonly subsidy: bigint
  readonly capacity: number
}

export type ValidationCode = 'STRUCTURE' | 'NETWORK' | 'ADDRESS' | 'AMOUNT' | 'IDENTIFIER' | 'SIGNATURE'
  | 'NONCE' | 'FUNDS' | 'DUPLICATE' | 'ISSUANCE' | 'GENESIS' | 'LINK' | 'COMMITMENT' | 'HASH'
  | 'WORK' | 'CAPACITY' | 'OFFLINE' | 'LIMIT' | 'STAKE' | 'PROPOSAL' | 'VOTE'

export type Rejection = { readonly ok: false; readonly code: ValidationCode; readonly message: string }
export type ValidationResult<T> = { readonly ok: true; readonly value: T } | Rejection

export const accept = <T>(value: T): ValidationResult<T> => ({ ok: true, value })
export const reject = (code: ValidationCode, message: string): Rejection => ({ ok: false, code, message })

export interface TransactionReceipt {
  readonly id: Hash
  readonly status: 'pending' | 'confirmed' | 'rejected' | 'unknown'
  readonly confirmations: number
  readonly block?: Hash
  readonly rejection?: Rejection
}

export type BlockchainEvent =
  | { readonly type: 'transfer'; readonly item: 'transaction' | 'block'; readonly id: Hash; readonly edge: string; readonly from: string; readonly to: string; readonly time: number; readonly arrival: number }
  | { readonly type: 'accepted' | 'duplicate' | 'mined'; readonly item: 'transaction' | 'block'; readonly id: Hash; readonly node: string; readonly time: number }
  | { readonly type: 'rejected'; readonly item: 'transaction' | 'block'; readonly id: Hash; readonly node: string; readonly time: number; readonly error: Rejection }
  | { readonly type: 'adopted'; readonly hash: Hash; readonly node: string; readonly time: number; readonly work: bigint; readonly reorganised: boolean }

export const MAX_AMOUNT = 10n ** 18n
export const MAX_DIFFICULTY = 3
export const MAX_ATTEMPTS = 65_536
export const MAX_BLOCKS = 32
export const MAX_CAPACITY = 12
export const MAX_PENDING = 24

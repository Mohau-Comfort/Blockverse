import { isAddress, sha256, signPayload, verifyPayload } from './crypto'
import { accountAt, isBaseAmount, startLedger } from './ledger'
import { accept, reject, MAX_AMOUNT, MAX_BLOCKS, type Allocation, type LedgerState, type ValidationResult, type Wallet, type WalletAddress } from './model'

export interface Validator {
  readonly address: WalletAddress
  readonly stake: bigint
  readonly online: boolean
}

export interface StakeProposal {
  readonly chainId: string
  readonly slot: number
  readonly height: number
  readonly parent: string
  readonly proposer: WalletAddress
  readonly reward: bigint
  readonly threshold: number
  readonly hash: string
  readonly publicKey: string
  readonly signature: string
}

export interface Attestation {
  readonly chainId: string
  readonly slot: number
  readonly block: string
  readonly voter: WalletAddress
  readonly publicKey: string
  readonly signature: string
}

interface Round {
  readonly proposal: StakeProposal
  readonly weights: ReadonlyMap<WalletAddress, bigint>
  readonly votes: ReadonlyMap<WalletAddress, Attestation>
}

export interface StakeState {
  readonly chainId: string
  readonly seed: string
  readonly genesis: string
  readonly slot: number
  readonly threshold: number
  readonly reward: bigint
  readonly ledger: LedgerState
  readonly validators: ReadonlyMap<WalletAddress, Validator>
  readonly finalised: readonly Round[]
  readonly round: Round | null
  readonly burned: bigint
}

export async function createStakeState(chainId: string, seed: string, allocations: readonly Allocation[], threshold = 67, reward = 500n): Promise<StakeState> {
  const ledger = startLedger(allocations)
  if (!chainId.trim() || chainId.length > 96 || !seed.trim() || seed.length > 96 || !validThreshold(threshold)
    || !isBaseAmount(reward) || ledger.supply + reward * BigInt(MAX_BLOCKS) > MAX_AMOUNT) throw new Error('Invalid proof-of-stake configuration.')
  const genesis = await sha256(JSON.stringify(['blockverse/stake-genesis/v1', chainId, seed, reward.toString(),
    allocations.map(({ address, amount }) => [address, amount.toString()])]))
  return { chainId, seed, genesis, slot: 1, threshold, reward, ledger, validators: new Map(), finalised: [], round: null, burned: 0n }
}

const validThreshold = (value: number) => Number.isInteger(value) && value >= 51 && value <= 100
const head = (state: StakeState) => state.finalised.at(-1)?.proposal.hash ?? state.genesis
const proposalText = (block: Omit<StakeProposal, 'hash' | 'signature' | 'publicKey'>) => JSON.stringify([
  'blockverse/stake-proposal/v1', block.chainId, block.slot, block.height, block.parent, block.proposer, block.reward.toString(), block.threshold,
])
const voteText = (vote: Omit<Attestation, 'signature' | 'publicKey'>) => JSON.stringify([
  'blockverse/stake-attestation/v1', vote.chainId, vote.slot, vote.block, vote.voter,
])

export function stakeBalances(state: StakeState, address: WalletAddress) {
  const total = accountAt(state.ledger, address).balance
  const locked = state.validators.get(address)?.stake ?? 0n
  return { total, locked, available: total - locked }
}

export function registerValidator(state: StakeState, address: WalletAddress, stake: bigint): ValidationResult<StakeState> {
  if (state.round) return reject('STAKE', 'Close the open round before changing locked stake.')
  if (!isAddress(address) || !isBaseAmount(stake) || stake === 0n) return reject('STAKE', 'Register a valid address with positive stake.')
  if (state.validators.has(address)) return reject('DUPLICATE', 'That wallet already has a validator. Its stake can count only once.')
  if (stake > stakeBalances(state, address).available) return reject('FUNDS', 'Available balance is below the requested stake.')
  return accept({ ...state, validators: new Map(state.validators).set(address, { address, stake, online: true }) })
}

export function setValidatorOnline(state: StakeState, address: WalletAddress, online: boolean): ValidationResult<StakeState> {
  const validator = state.validators.get(address)
  if (!validator) return reject('STAKE', 'Register this validator first.')
  return accept({ ...state, validators: new Map(state.validators).set(address, { ...validator, online }) })
}

export function setThreshold(state: StakeState, threshold: number): ValidationResult<StakeState> {
  if (!validThreshold(threshold) || state.round) return reject('VOTE', 'Set a 51–100% threshold between rounds.')
  return accept({ ...state, threshold })
}

export function skipSlot(state: StakeState): StakeState {
  return { ...state, slot: Math.min(state.slot + 1, MAX_BLOCKS + 1), round: null }
}

export async function selectProposer(state: StakeState): Promise<WalletAddress | null> {
  const validators = [...state.validators.values()].filter(({ stake }) => stake > 0n)
    .sort((a, b) => a.address < b.address ? -1 : a.address > b.address ? 1 : 0)
  const total = validators.reduce((weight, validator) => weight + validator.stake, 0n)
  if (!total) return null
  const digest = await sha256(JSON.stringify(['blockverse/stake-selection/v1', state.seed, state.chainId, state.slot, head(state)]))
  let rank = BigInt(`0x${digest}`) % total
  for (const validator of validators) {
    if (rank < validator.stake) return validator.address
    rank -= validator.stake
  }
  return null
}

export async function proposeStakeBlock(state: StakeState, wallet: Wallet, invalid = false): Promise<ValidationResult<StakeState>> {
  if (state.round || state.slot > MAX_BLOCKS) return reject('LIMIT', 'Close the current round or reset the slot budget.')
  const proposer = await selectProposer(state)
  if (!proposer || proposer !== wallet.address) return reject('PROPOSAL', 'Only the seeded, stake-weighted proposer may open this slot.')
  if (!state.validators.get(proposer)?.online) return reject('OFFLINE', 'The selected proposer is offline.')
  const parent = head(state)
  const block = { chainId: state.chainId, slot: state.slot, height: state.finalised.length + 1,
    parent: invalid ? (parent.startsWith('0') ? '1' : '0') + parent.slice(1) : parent,
    proposer, reward: state.reward, threshold: state.threshold }
  const text = proposalText(block)
  return accept({ ...state, round: { proposal: { ...block, hash: await sha256(text), publicKey: wallet.publicKey,
    signature: await signPayload(wallet, text) }, weights: new Map([...state.validators].map(([address, validator]) => [address, validator.stake])),
    votes: new Map() } })
}

export async function validateStakeProposal(state: StakeState, proposal: StakeProposal): Promise<ValidationResult<StakeProposal>> {
  if (proposal.chainId !== state.chainId) return reject('NETWORK', 'The proposal belongs to a different stake network.')
  if (proposal.slot !== state.slot || proposal.height !== state.finalised.length + 1 || proposal.threshold !== state.threshold
    || proposal.proposer !== await selectProposer(state)) return reject('PROPOSAL', 'The slot, proposer or threshold is invalid.')
  const text = proposalText(proposal)
  if (await sha256(text) !== proposal.hash || !await verifyPayload(proposal.proposer, proposal.publicKey, proposal.signature, text)) {
    return reject('SIGNATURE', 'The proposal hash or signature is invalid.')
  }
  if (proposal.reward !== state.reward) return reject('ISSUANCE', 'The proposed reward differs from the authorised amount.')
  if (proposal.parent !== head(state)) return reject('LINK', 'The proposal does not extend the finalised tip.')
  return accept(proposal)
}

export async function signAttestation(state: StakeState, wallet: Wallet): Promise<Attestation> {
  if (!state.round) throw new Error('Open a proposal before attesting.')
  const vote = { chainId: state.chainId, slot: state.slot, block: state.round.proposal.hash, voter: wallet.address }
  return { ...vote, publicKey: wallet.publicKey, signature: await signPayload(wallet, voteText(vote)) }
}

export function voteWeights(round: Round) {
  const total = [...round.weights.values()].reduce((sum, weight) => sum + weight, 0n)
  const voted = [...round.votes.keys()].reduce((sum, address) => sum + (round.weights.get(address) ?? 0n), 0n)
  return { total, voted }
}

export async function attest(state: StakeState, vote: Attestation): Promise<ValidationResult<StakeState>> {
  const round = state.round
  if (!round) return reject('VOTE', 'There is no open proposal for this attestation.')
  if (vote.chainId !== state.chainId || vote.block !== round.proposal.hash || vote.slot !== state.slot) return reject('VOTE', 'The attestation is for a different network, proposal or slot.')
  if (round.votes.has(vote.voter)) return reject('DUPLICATE', 'This validator has already voted in this slot.')
  if (!state.validators.get(vote.voter)?.online) return reject('OFFLINE', 'The validator is offline or absent.')
  if ((round.weights.get(vote.voter) ?? 0n) <= 0n) return reject('STAKE', 'The validator has no locked voting stake.')
  const proposal = await validateStakeProposal(state, round.proposal)
  if (!proposal.ok) return proposal
  if (!await verifyPayload(vote.voter, vote.publicKey, vote.signature, voteText(vote))) return reject('SIGNATURE', 'This validator did not sign the attestation.')
  const updated = { ...round, votes: new Map(round.votes).set(vote.voter, vote) }
  const { total, voted } = voteWeights(updated)
  if (voted * 100n < total * BigInt(state.threshold)) return accept({ ...state, round: updated })
  const accounts = new Map(state.ledger.accounts)
  const account = accountAt(state.ledger, round.proposal.proposer)
  accounts.set(round.proposal.proposer, { ...account, balance: account.balance + state.reward })
  return accept({ ...skipSlot(state), finalised: [...state.finalised, updated], ledger: { ...state.ledger, accounts, supply: state.ledger.supply + state.reward } })
}

export async function slashInvalidProposer(state: StakeState): Promise<ValidationResult<StakeState>> {
  const proposal = state.round?.proposal
  if (!proposal) return reject('PROPOSAL', 'There is no signed proposal to examine.')
  const result = await validateStakeProposal(state, proposal)
  if (result.ok || result.code !== 'LINK') return reject('PROPOSAL', 'Slashing in this exercise requires an authenticated proposal with a wrong parent.')
  const proposer = state.validators.get(proposal.proposer)
  if (!proposer?.stake) return reject('STAKE', 'No locked stake remains to slash.')
  const penalty = proposer.stake >= 10n ? proposer.stake / 10n : 1n
  const accounts = new Map(state.ledger.accounts)
  const account = accountAt(state.ledger, proposer.address)
  accounts.set(proposer.address, { ...account, balance: account.balance - penalty })
  return accept({ ...skipSlot(state), burned: state.burned + penalty,
    validators: new Map(state.validators).set(proposer.address, { ...proposer, stake: proposer.stake - penalty }),
    ledger: { ...state.ledger, accounts, supply: state.ledger.supply - penalty } })
}

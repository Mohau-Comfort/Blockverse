import { createGenesis, prepareBlock, tip, validateChain } from '../blockchain/chain'
import { createWallet, randomIdentifier } from '../blockchain/crypto'
import { accountAt as blockAccountAt, authoriseTransfer, startLedger } from '../blockchain/ledger'
import type { MiningResult } from '../blockchain/mining'
import type { Blockchain, BlockHeader, ConsensusConfiguration, LedgerState, Wallet } from '../blockchain/model'
import { accountAt, accountCurrency, depositBalance, record, transfer, type FinancialWorld } from './banking'
import { addAccount, balance, createLedger, credit, debit, postJournal, type Ledger, type LedgerPosting } from './accounting'
import { assertAmount, basisPoints, divideRounded, type Money } from './money'
import type { PaymentQuote } from './payments'
import { convert, rateFor, type FxMarket } from './foreignExchange'

export const blockExchangePrice = 20n // ZAR cents per BLOCK base unit
export const blockTransferFee = 5n
export const anchorTransferFee = 0n

export interface BlockExchange {
  readonly configuration: ConsensusConfiguration; readonly chain: Blockchain; readonly ledger: LedgerState
  readonly dealer: Wallet; readonly wallets: ReadonlyMap<string, Wallet>
  readonly last?: { readonly confirmations: number; readonly id: string; readonly fee: bigint }
}

export async function createBlockExchange(chainId = `fiat-lab-${randomIdentifier()}`): Promise<BlockExchange> {
  const dealer = await createWallet()
  const wallets = new Map(await Promise.all(['naledi', 'horizon', 'aki'].map(async (id) => [id, await createWallet()] as const)))
  const genesisAllocations = [
    { address: dealer.address, amount: 100_000n * 100n },
    ...[...wallets.values()].map(({ address }) => ({ address, amount: 500n * 100n })),
  ]
  const configuration = { chainId, genesis: genesisAllocations, capacity: 1, subsidy: 0n }
  return { configuration, chain: [await createGenesis(configuration)], ledger: startLedger(genesisAllocations), dealer, wallets }
}

export const blockBalance = (exchange: BlockExchange, id: string) => {
  const wallet = exchange.wallets.get(id)
  if (!wallet) throw new Error('Provisioned BLOCK wallets are available for Naledi, Horizon and Aki.')
  return blockAccountAt(exchange.ledger, wallet.address).balance
}

export type BlockInstruction =
  | { readonly kind: 'buy' | 'sell'; readonly account: string; readonly amount: bigint }
  | { readonly kind: 'direct'; readonly from: string; readonly to: string; readonly amount: bigint }

// Both legs are prepared on snapshots. Return new books and a new chain together only after independent validation.
export async function settleBlockInstruction(world: FinancialWorld, exchange: BlockExchange, instruction: BlockInstruction,
  mine: (header: BlockHeader) => Promise<MiningResult>, signal?: AbortSignal) {
  signal?.throwIfAborted()
  assertAmount(instruction.amount)
  const value = instruction.amount * blockExchangePrice
  let staged = world
  let from: Wallet | undefined
  let to: Wallet | undefined
  if (instruction.kind === 'direct') {
    from = exchange.wallets.get(instruction.from)
    to = exchange.wallets.get(instruction.to)
  } else {
    if (accountCurrency(world, instruction.account) !== 'ZAR') throw new Error('The Compass BLOCK counter trades against fictional ZAR only.')
    const wallet = exchange.wallets.get(instruction.account)
    from = instruction.kind === 'buy' ? exchange.dealer : wallet
    to = instruction.kind === 'buy' ? wallet : exchange.dealer
    if (!from || !to) throw new Error('Choose a financed customer with a provisioned BLOCK wallet.')
    staged = instruction.kind === 'buy' ? transfer(world, instruction.account, 'fx-ZAR', value) : transfer(world, 'fx-ZAR', instruction.account, value)
  }
  if (!from || !to || from.address === to.address) throw new Error('Choose two different provisioned BLOCK wallets.')
  const sender = blockAccountAt(exchange.ledger, from.address)
  if (sender.balance < instruction.amount + blockTransferFee) throw new Error('Insufficient BLOCK for the amount plus mining fee.')
  const payment = await authoriseTransfer(from, exchange.configuration.chainId, {
    recipient: to.address, amount: instruction.amount, fee: blockTransferFee, nonce: sender.nextNonce,
  })
  const parent = tip(exchange.chain)
  if (!parent) throw new Error('BLOCK genesis is missing.')
  const candidate = await prepareBlock(exchange.configuration, parent, exchange.dealer.address, [payment], 1)
  const proof = await mine(candidate.header)
  signal?.throwIfAborted()
  if (proof.status !== 'found') throw new Error(proof.status === 'cancelled' ? 'BLOCK settlement cancelled.' : 'The mining work limit was reached.')
  const chain = [...exchange.chain, { ...candidate, hash: proof.hash, header: { ...candidate.header, nonce: proof.nonce } }]
  const checked = await validateChain(chain, exchange.configuration)
  signal?.throwIfAborted()
  if (!checked.ok) throw new Error(`${checked.code} · ${checked.message}`)
  return { world: record(staged, `BLOCK ${instruction.kind} independently validated and confirmed on the comparison chain.`),
    exchange: { ...exchange, chain, ledger: checked.value.ledger, last: { confirmations: 1, id: payment.id, fee: blockTransferFee } } }
}

export interface AnchorToken {
  readonly marketPriceBps: number; readonly ledger: Ledger<'ANCHOR'>
}
const tokenBasis = 'par-clearing-claims'
const tokenAccount = (account: string) => `token-${account}`

export const createAnchor = (): AnchorToken => ({
  marketPriceBps: 10_000,
  ledger: createLedger('anchor-entitlements', 'ANCHOR', [{ id: tokenBasis, label: 'Clearing claims at face amount', kind: 'asset', bounded: true }]),
})

function postAnchor(world: FinancialWorld, anchor: AnchorToken, owners: readonly string[], description: string, postings: readonly LedgerPosting[]) {
  let ledger = anchor.ledger
  for (const owner of owners) {
    const id = tokenAccount(owner)
    if (!ledger.accounts.has(id)) ledger = addAccount(ledger, { id, label: `Tokens held by ${owner}`, kind: 'liability', bounded: true })
  }
  return postJournal(ledger, { id: `A-${ledger.entries.length + 1}`, tick: world.tick, description, postings })
}

export function anchorStatus(world: FinancialWorld, anchor: AnchorToken) {
  const reserves = depositBalance(world, 'anchor')
  const supply = balance(anchor.ledger, tokenBasis)
  return { reserves, supply, coverageBps: supply ? divideRounded(reserves * 10_000n, supply) : null, marketPriceBps: anchor.marketPriceBps }
}

export const anchorBalance = (anchor: AnchorToken, account: string) =>
  anchor.ledger.accounts.has(tokenAccount(account)) ? balance(anchor.ledger, tokenAccount(account)) : 0n

export function tradeAnchor(world: FinancialWorld, anchor: AnchorToken, account: string, amount: bigint, operation: 'issue' | 'redeem') {
  assertAmount(amount)
  if (accountCurrency(world, account) !== 'ZAR' || account === 'anchor') throw new Error('Anchor issuance and redemption settle against customer ZAR accounts.')
  const current = anchorBalance(anchor, account)
  if (operation === 'redeem' && (current < amount || depositBalance(world, 'anchor') < amount)) throw new Error('Redemption is blocked by insufficient tokens or backing reserves.')
  const next = operation === 'issue' ? transfer(world, account, 'anchor', amount) : transfer(world, 'anchor', account, amount)
  const label = `Anchor ${operation} booked at par.`
  const ledger = postAnchor(world, anchor, [account], label, operation === 'issue'
    ? [debit(tokenBasis, amount), credit(tokenAccount(account), amount)]
    : [debit(tokenAccount(account), amount), credit(tokenBasis, amount)])
  return { world: record(next, label), anchor: { ...anchor, ledger } }
}

export function moveAnchor(world: FinancialWorld, anchor: AnchorToken, from: string, to: string, amount: bigint) {
  assertAmount(amount)
  accountAt(world, to)
  const available = anchorBalance(anchor, from)
  if (from === to || available < amount) throw new Error('Choose different accounts with enough Anchor to transfer.')
  const label = `Transferred Anchor from ${from} to ${to}. Reserve deposits were unchanged.`
  const ledger = postAnchor(world, anchor, [from, to], label, [debit(tokenAccount(from), amount), credit(tokenAccount(to), amount)])
  return { world: record(world, label), anchor: { ...anchor, ledger } }
}

export function stressAnchor(world: FinancialWorld, anchor: AnchorToken, reserveLossBps: number, marketPriceBps: number) {
  if (![reserveLossBps, marketPriceBps].every((value) => Number.isInteger(value) && value >= 0 && value <= 10_000)) throw new Error('Stress assumptions must be between 0 and 100%.')
  const loss = basisPoints(depositBalance(world, 'anchor'), reserveLossBps)
  const next = loss ? transfer(world, 'anchor', 'fx-ZAR', loss) : world
  return { world: record(next, 'Anchor stress changed its market price and reserve backing.'), anchor: { ...anchor, marketPriceBps } }
}

export function comparePaymentRails(fiat: PaymentQuote, market: FxMarket, anchor: AnchorToken) {
  const principal = convert(fiat.sent, rateFor(market, fiat.sent.currency, 'ZAR'))
  const block = principal.minor / blockExchangePrice
  const anchorValue: Money = { currency: 'ZAR', minor: basisPoints(principal.minor, anchor.marketPriceBps) }
  return { fiat, block, blockFee: blockTransferFee, blockEquivalent: block * blockExchangePrice, anchor: principal.minor, anchorValue, anchorFee: anchorTransferFee }
}

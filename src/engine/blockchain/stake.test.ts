import { beforeAll, expect, it } from 'vitest'
import { createWallet } from './crypto'
import type { ValidationResult, Wallet } from './model'
import {
  attest, createStakeState, proposeStakeBlock, registerValidator, selectProposer, setThreshold, setValidatorOnline,
  signAttestation, skipSlot, slashInvalidProposer, stakeBalances, voteWeights, type StakeState,
} from './stake'

let alice: Wallet
let bob: Wallet
let mina: Wallet
beforeAll(async () => { [alice, bob, mina] = await Promise.all([createWallet(), createWallet(), createWallet()]) })

function unwrap<T>(result: ValidationResult<T>): T {
  if (!result.ok) throw new Error(result.message)
  return result.value
}

async function initial() {
  return createStakeState('stake-test', 'deterministic-seed',
    [alice, bob, mina].map(({ address }) => ({ address, amount: 1000n })), 67, 50n)
}

async function registered() {
  let state = await initial()
  for (const [wallet, amount] of [[alice, 40n], [bob, 35n], [mina, 25n]] as const) {
    state = unwrap(registerValidator(state, wallet.address, amount))
  }
  return state
}

async function elected(state: StakeState) {
  const id = await selectProposer(state)
  const wallet = [alice, bob, mina].find(({ address }) => address === id)
  if (!wallet) throw new Error('Missing fixture proposer.')
  return wallet
}

it('locks stake once, enforces balances and deterministically selects a registered proposer', async () => {
  const state = await registered()
  expect(stakeBalances(state, alice.address)).toEqual({ total: 1000n, available: 960n, locked: 40n })
  expect(registerValidator(state, alice.address, 20n)).toMatchObject({ code: 'DUPLICATE' })
  expect(registerValidator(await initial(), alice.address, 2000n)).toMatchObject({ code: 'FUNDS' })
  expect(await selectProposer(await registered())).toBe(await selectProposer(state))
  const proposer = await elected(state)
  const offline = unwrap(setValidatorOnline(state, proposer.address, false))
  expect(await selectProposer(offline)).toBe(proposer.address)
  expect(await proposeStakeBlock(offline, proposer)).toMatchObject({ code: 'OFFLINE' })
  expect(skipSlot(offline).slot).toBe(2)
})

it('verifies signed votes once, counts offline weight in the denominator and rewards quorum finality', async () => {
  const state = await registered()
  const proposer = await elected(state)
  let opened = unwrap(await proposeStakeBlock(state, proposer))
  expect(setThreshold(opened, 90)).toMatchObject({ code: 'VOTE' })
  const vote = await signAttestation(opened, alice)
  expect(await attest(opened, { ...vote, signature: '00'.repeat(64) })).toMatchObject({ code: 'SIGNATURE' })
  expect(await attest(opened, { ...vote, slot: 2 })).toMatchObject({ code: 'VOTE' })
  opened = unwrap(await attest(opened, vote))
  expect(await attest(opened, vote)).toMatchObject({ code: 'DUPLICATE' })
  opened = unwrap(setValidatorOnline(opened, bob.address, false))
  expect(await attest(opened, await signAttestation(opened, bob))).toMatchObject({ code: 'OFFLINE' })
  opened = unwrap(await attest(opened, await signAttestation(opened, mina)))
  if (!opened.round) throw new Error('Finalised below quorum.')
  expect(voteWeights(opened.round)).toEqual({ total: 100n, voted: 65n })
  opened = unwrap(setValidatorOnline(opened, bob.address, true))
  const done = unwrap(await attest(opened, await signAttestation(opened, bob)))
  expect(done.finalised).toHaveLength(1)
  expect(done.round).toBe(null)
  expect(stakeBalances(done, proposer.address).total).toBe(1050n)
  expect(done.ledger.supply).toBe(3050n)
  expect(await attest(done, vote)).toMatchObject({ code: 'VOTE' })
})

it('rejects a signed wrong-parent proposal and burns only the registered proposer’s stake', async () => {
  const state = await registered()
  const proposer = await elected(state)
  const valid = unwrap(await proposeStakeBlock(state, proposer))
  expect(await slashInvalidProposer(valid)).toMatchObject({ code: 'PROPOSAL' })
  const invalid = unwrap(await proposeStakeBlock(state, proposer, true))
  expect(await attest(invalid, await signAttestation(invalid, alice))).toMatchObject({ code: 'LINK' })
  const slashed = unwrap(await slashInvalidProposer(invalid))
  const before = stakeBalances(state, proposer.address)
  const after = stakeBalances(slashed, proposer.address)
  expect(slashed.burned).toBe(before.locked / 10n)
  expect(after.available).toBe(before.available)
  expect(after.locked).toBe(before.locked - slashed.burned)
  expect(slashed.ledger.supply).toBe(3000n - slashed.burned)
  expect([...slashed.ledger.accounts.values()].reduce((sum, account) => sum + account.balance, 0n)).toBe(slashed.ledger.supply)
  expect(slashed.finalised).toEqual([])
})

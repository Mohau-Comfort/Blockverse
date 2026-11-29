import { useEffect, useRef, useState, type RefObject } from 'react'
import { ShieldCheck } from 'lucide-react'
import { createWallet, randomIdentifier } from '../../engine/blockchain/crypto'
import { formatBlockAmount, parseBlockAmount } from '../../engine/blockchain/ledger'
import { MAX_BLOCKS, type ValidationResult, type WalletAddress } from '../../engine/blockchain/model'
import stakeSource from '../../engine/blockchain/stake.ts?raw'
import {
  attest, createStakeState, proposeStakeBlock, registerValidator, selectProposer, setThreshold, setValidatorOnline, signAttestation,
  skipSlot, slashInvalidProposer, stakeBalances, voteWeights, type StakeState,
} from '../../engine/blockchain/stake'
import { PublicValue } from './BlockchainExplorer'
import { ConsensusPicker, type ConsensusMode } from './ConsensusPicker'
import type { LabWallet } from './WalletDashboard'

const seed = 'blockverse-stake-classroom'
async function stakeSession() {
  const wallets = await Promise.all(['Alice', 'Bob', 'Mina'].map(async (name) => ({ name, wallet: await createWallet() })))
  const state = await createStakeState(`stake-${randomIdentifier()}`, seed, wallets.map(({ wallet }) => ({ address: wallet.address, amount: 100_000n })))
  return { wallets, state }
}

export function ProofOfStakeLab({ mainRef, advanced, onEvent, onConsensus }: {
  mainRef: RefObject<HTMLElement | null>; advanced: boolean; onEvent: (event: string) => void; onConsensus: (mode: ConsensusMode) => void
}) {
  const [state, setState] = useState<StakeState | null>(null)
  const [wallets, setWallets] = useState<LabWallet[]>([])
  const [selectedAddress, setSelectedAddress] = useState('')
  const [selection, setSelection] = useState<{ state: StakeState; proposer: WalletAddress | null } | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [developer, setDeveloper] = useState(advanced)
  const operation = useRef<symbol | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const selected = wallets.find(({ wallet }) => wallet.address === selectedAddress) ?? wallets[0]
  const registered = selected && state?.validators.get(selected.wallet.address)
  const proposer = selection?.state === state ? wallets.find(({ wallet }) => wallet.address === selection?.proposer) : undefined
  const round = state?.round
  const weights = round && voteWeights(round)
  const name = (address: WalletAddress) => wallets.find(({ wallet }) => wallet.address === address)?.name ?? address

  useEffect(() => {
    let mounted = true
    heading.current?.focus()
    void stakeSession().then((session) => {
      if (mounted) { setState(session.state); setWallets(session.wallets) }
    }).catch(() => { if (mounted) setError('The stake simulator could not create disposable wallets.') })
    return () => { mounted = false; operation.current = null }
  }, [])

  useEffect(() => {
    if (!state) return
    let current = true
    void selectProposer(state).then((proposer) => { if (current) setSelection({ state, proposer }) })
      .catch(() => { if (current) setError('The seeded proposer could not be selected.') })
    return () => { current = false }
  }, [state])

  function apply(result: ValidationResult<StakeState>, message: string) {
    setStatus('')
    if (!result.ok) {
      setError(`${result.code} · ${result.message}`)
      onEvent(`Stake validation rejected. ${result.code} · ${result.message}`)
      return
    }
    setError('')
    setState(result.value)
    const finalised = (state?.finalised.length ?? 0) < result.value.finalised.length
    const text = finalised ? `Finalised stake block ${result.value.finalised.length} and credited the proposer reward.` : message
    setStatus(text)
    onEvent(text)
  }

  function perform(action: () => Promise<ValidationResult<StakeState>>, message: string) {
    if (operation.current) return
    const marker = Symbol()
    operation.current = marker
    setBusy(true)
    void action().then((result) => {
      if (operation.current === marker) apply(result, message)
    }).catch((problem: unknown) => {
      if (operation.current === marker) setError(problem instanceof Error ? problem.message : 'Stake validation failed.')
    }).finally(() => {
      if (operation.current === marker) {
        operation.current = null
        setBusy(false)
      }
    })
  }

  return <>
    <main id="workspace" ref={mainRef} tabIndex={-1} className="workspace crypto-workspace">
      <header className="crypto-intro">
        <p className="eyebrow"><ShieldCheck size={17} /> Fictional consensus exercise</p>
        <h1 ref={heading} tabIndex={-1}>Proof of Stake</h1>
        <p>Lock simulated BLOCK, elect a proposer and see whether signed votes reach quorum.</p>
      </header>
      {status && <p role="status" className="crypto-notice">{status}</p>}
      {error && <p role="alert" className="crypto-alert">{error}</p>}
      {!state || !selected ? !error && <p role="status">Creating a separate stake genesis…</p> : <>
        <section className="panel crypto-card">
          <header className="crypto-card-head"><h2>Validator dashboard</h2><span className="crypto-tag">Slot {state.slot}</span></header>
          <label>Validator wallet<select value={selected.wallet.address} onChange={(event) => setSelectedAddress(event.target.value)}>
            {wallets.map(({ name, wallet }) => <option key={wallet.address} value={wallet.address}>{name}</option>)}
          </select></label>
          <dl className="crypto-stats">{Object.entries(stakeBalances(state, selected.wallet.address)).map(([type, value]) => (
            <div key={type}><dt>{type === 'total' ? 'Confirmed' : type === 'locked' ? 'Locked stake' : 'Available'}</dt><dd>{formatBlockAmount(value)} BLOCK</dd></div>
          ))}</dl>
          {registered ? <button type="button" disabled={busy} onClick={() => apply(setValidatorOnline(state, selected.wallet.address, !registered.online),
            `${selected.name} is ${registered.online ? 'offline' : 'online'}.`)}>{registered.online ? 'Take validator offline' : 'Bring validator online'}</button> : (
            <form className="crypto-form" onSubmit={(event) => {
              event.preventDefault()
              try {
                const amount = parseBlockAmount(String(new FormData(event.currentTarget).get('stake')))
                apply(registerValidator(state, selected.wallet.address, amount), `${selected.name} locked ${formatBlockAmount(amount)} BLOCK.`)
              } catch (problem) {
                setError(problem instanceof Error ? problem.message : 'Invalid stake.')
              }
            }}>
              <label>Stake amount (BLOCK)<input name="stake" required defaultValue="100.00" maxLength={21} inputMode="decimal" /></label>
              <button type="submit" className="crypto-primary" disabled={busy || !!round}>Register validator</button>
            </form>
          )}
          {state.validators.size ? <ul className="crypto-list">{[...state.validators.values()].map((validator) => (
            <li key={validator.address}>{name(validator.address)} · {formatBlockAmount(validator.stake)} BLOCK locked
              <span className="crypto-tag" data-status={validator.online ? 'confirmed' : 'rejected'}>{validator.online ? 'Online' : 'Offline'}</span></li>
          ))}</ul> : <p className="crypto-muted">Register at least one validator to elect a proposer.</p>}
        </section>
        <section className="panel crypto-card">
          <header className="crypto-card-head"><h2>Proposal and attestations</h2><span className="crypto-tag">{state.threshold}% quorum</span></header>
          <p>Seeded proposer · <strong>{proposer?.name ?? 'Awaiting registered stake'}</strong>{proposer && !state.validators.get(proposer.wallet.address)?.online && ' · Offline'}</p>
          <label>Confirmation threshold<select value={state.threshold} disabled={!!round || busy} onChange={(event) =>
            apply(setThreshold(state, Number(event.target.value)), 'Updated the quorum for the next proposal.')}>
            {Array.from({ length: 50 }, (_, index) => index + 51).map((percent) => <option key={percent} value={percent}>{percent}% of locked stake</option>)}
          </select></label>
          <div className="crypto-actions">
            <button type="button" className="crypto-primary" disabled={!proposer || !!round || busy || state.slot > MAX_BLOCKS} onClick={() => {
              if (proposer) perform(() => proposeStakeBlock(state, proposer.wallet), `${proposer.name} signed a proposal.`)
            }}>Propose block</button>
            <button type="button" disabled={!proposer || !!round || busy || state.slot > MAX_BLOCKS} onClick={() => {
              if (proposer) perform(() => proposeStakeBlock(state, proposer.wallet, true), `${proposer.name} published a signed proposal with the wrong parent.`)
            }}>Propose wrong parent</button>
            <button type="button" disabled={busy || state.slot > MAX_BLOCKS} onClick={() => apply({ ok: true, value: skipSlot(state) }, 'Skipped an unfinalised slot.')}>Skip slot</button>
          </div>
          {round && weights && <>
            <PublicValue label="Proposal hash" value={round.proposal.hash} />
            <PublicValue label="Proposed parent" value={round.proposal.parent} />
            <p>{formatBlockAmount(weights.voted)} of {formatBlockAmount(weights.total)} BLOCK in locked stake has attested.</p>
            <div className="crypto-actions">
              <button type="button" disabled={!registered || busy} onClick={() => perform(async () => attest(state, await signAttestation(state, selected.wallet)), `${selected.name} signed an attestation.`)}>Attest as {selected.name}</button>
              <button type="button" disabled={busy} onClick={() => perform(() => slashInvalidProposer(state), 'Burned a portion of the proposer’s locked stake and closed the invalid round.')}>Check for slashing</button>
            </div>
            {developer && <details><summary>Signed attestations and snapshotted weights</summary>
              <pre>{JSON.stringify({ votes: [...round.votes.values()], weights: [...round.weights] }, (_, value: unknown) => typeof value === 'bigint' ? value.toString() : value, 2)}</pre>
            </details>}
          </>}
          <p className="crypto-muted">Quorum counts all stake locked at the start of the round. Offline validators keep their weight in the denominator and cannot vote.</p>
        </section>
        <section className="panel crypto-card">
          <h2>Finalised stake blocks</h2>
          {state.finalised.length ? [...state.finalised].reverse().map(({ proposal, votes }) => (
            <PublicValue key={proposal.hash} label={`Block ${proposal.height} · ${name(proposal.proposer)} · ${votes.size} votes · reward ${formatBlockAmount(proposal.reward)} BLOCK`} value={proposal.hash} />
          )) : <p className="crypto-muted">Wait for a proposal to meet the configured quorum.</p>}
          {developer && <><PublicValue label="Stake network ID" value={state.chainId} /><PublicValue label="Stake genesis" value={state.genesis} />
            <p>Selection seed <code>{state.seed}</code></p><details><summary>TypeScript stake and finality rules</summary><pre><code>{stakeSource}</code></pre></details></>}
        </section>
      </>}
      <section className="panel crypto-card"><h2>What this exercise models</h2>
        <p>Proof of work weighs valid histories by accumulated work. This stake exercise chooses a proposer by locked stake and finalises one proposal per slot when signed votes reach quorum. A verified wrong-parent proposal can burn 10% of its proposer’s locked stake, rounded down with a minimum of one base unit.</p>
        <p>The exercise has its own empty-block chain and fixed rewards. Its single proposal per slot and immediate quorum finality are simplified rules for teaching.</p>
      </section>
    </main>
    <aside className="inspector" aria-label="Blockchain inspector">
      <section className="panel crypto-card">
        <h2>Consensus sandbox</h2><ConsensusPicker mode="stake" onChange={onConsensus} />
        <label className="crypto-check"><input type="checkbox" checked={developer} onChange={(event) => setDeveloper(event.target.checked)} /> Developer mode</label>
        {state && <dl className="crypto-stats">
          <div><dt>Simulated supply</dt><dd>{formatBlockAmount(state.ledger.supply)} BLOCK</dd></div>
          <div><dt>Burned by slashing</dt><dd>{formatBlockAmount(state.burned)} BLOCK</dd></div>
          <div><dt>Validator reward</dt><dd>{formatBlockAmount(state.reward)} BLOCK</dd></div>
        </dl>}
      </section>
    </aside>
  </>
}

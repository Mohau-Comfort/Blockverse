import { useEffect, useRef, useState, type RefObject } from 'react'
import { Box, Network } from 'lucide-react'
import type { CityId } from '../../data/cities'
import { cities } from '../../data/cities'
import { prepareBlock, tip, workTarget } from '../../engine/blockchain/chain'
import { createWallet, isAddress, randomIdentifier } from '../../engine/blockchain/crypto'
import { authoriseTransfer, formatBlockAmount, parseBlockAmount } from '../../engine/blockchain/ledger'
import { chooseTransactions, walletBalances } from '../../engine/blockchain/mempool'
import { BlockchainNetwork } from '../../engine/blockchain/network'
import chainSource from '../../engine/blockchain/chain.ts?raw'
import ledgerSource from '../../engine/blockchain/ledger.ts?raw'
import type { MiningProgress } from '../../engine/blockchain/mining'
import { MAX_ATTEMPTS, MAX_BLOCKS, MAX_DIFFICULTY, type BlockchainEvent, type Miner } from '../../engine/blockchain/model'
import { BlockchainExplorer, PublicValue } from './BlockchainExplorer'
import { BlockchainGlobe } from './BlockchainGlobe'
import { ConsensusPicker, type ConsensusMode } from './ConsensusPicker'
import { blockchainTopology, describeBlockchainEvent, hubName } from './networkView'
import { SecurityLab } from './SecurityLab'
import { ProofOfStakeLab } from './ProofOfStakeLab'
import { MempoolPanel, WalletDashboard, type LabWallet } from './WalletDashboard'
import { workerMining } from './workerMining'
import './crypto.css'

const startingNames = ['Alice', 'Bob', 'Mina'] as const
const startingAmounts = [100_000n, 60_000n, 30_000n] as const
const partitionGroup = ['jnb', 'lon', 'nyc']

async function createSession() {
  const wallets = await Promise.all(startingNames.map(async (name) => ({ name, wallet: await createWallet() })))
  const network = await BlockchainNetwork.create({
    chainId: `block-${randomIdentifier()}`, capacity: 6, subsidy: 2500n,
    genesis: wallets.map(({ wallet }, index) => ({ address: wallet.address, amount: startingAmounts[index] ?? 0n })),
  }, blockchainTopology())
  return { network, wallets }
}

interface LabProps {
  mainRef: RefObject<HTMLElement | null>; onEvent: (message: string) => void; advanced: boolean
}

export default function CryptocurrencyLab(props: LabProps) {
  const [consensus, setConsensus] = useState<ConsensusMode>('work')
  return consensus === 'stake'
    ? <ProofOfStakeLab {...props} onConsensus={setConsensus} />
    : <ProofOfWorkLab {...props} onConsensus={setConsensus} />
}

function ProofOfWorkLab({ mainRef, onEvent, advanced, onConsensus }: LabProps & { onConsensus: (mode: ConsensusMode) => void }) {
  const [session, setSession] = useState<Awaited<ReturnType<typeof createSession>> | null>(null)
  const [wallets, setWallets] = useState<LabWallet[]>([])
  const [address, setAddress] = useState('')
  const [minerAddress, setMinerAddress] = useState('')
  const [nodeId, setNode] = useState<CityId>('jnb')
  const [tab, setTab] = useState<'wallet' | 'explorer' | 'network' | 'security'>('wallet')
  const [difficulty, setDifficulty] = useState(2)
  const [capacity, setCapacity] = useState(6)
  const [developer, setDeveloper] = useState(advanced)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [mining, setMining] = useState<MiningProgress>({ attempts: 0, elapsedMs: 0 })
  const [events, setEvents] = useState<readonly BlockchainEvent[]>([])
  const [topology, setTopology] = useState<BlockchainNetwork['topology'] | null>(null)
  const active = useRef<AbortController | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let mounted = true
    heading.current?.focus()
    void createSession().then((created) => {
      if (!mounted) return
      setSession(created)
      setWallets(created.wallets)
      setTopology(created.network.topology)
    }).catch((problem: unknown) => {
      if (mounted) setError(problem instanceof Error ? problem.message : 'Wallet initialisation failed.')
    })
    return () => {
      mounted = false
      const operation = active.current
      active.current = null
      operation?.abort()
    }
  }, [])

  const network = session?.network
  const selected = wallets.find(({ wallet }) => wallet.address === address) ?? wallets[0]
  const minerWallet = wallets.find(({ wallet }) => wallet.address === minerAddress) ?? wallets[2]
  const node = network?.node(nodeId)
  const online = topology?.vertex(nodeId).online ?? false

  function record(entries: readonly BlockchainEvent[]) {
    setEvents(entries)
    for (const event of entries.filter(({ type }) => type !== 'duplicate' && type !== 'transfer').slice(-12)) {
      onEvent(describeBlockchainEvent(event))
    }
  }

  function perform(label: string, action: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return
    const operation = new AbortController()
    active.current = operation
    setBusy(label)
    setError('')
    setNotice('')
    void action(operation.signal).catch((problem: unknown) => {
      if (active.current === operation && !operation.signal.aborted) setError(problem instanceof Error ? problem.message : 'The operation failed.')
    }).finally(() => {
      if (active.current !== operation) return
      active.current = null
      setBusy('')
    })
  }

  function send(data: FormData) {
    if (!network || !node || !selected) return
    perform('transfer', async (signal) => {
      const recipient = String(data.get('address') ?? '').trim() || String(data.get('recipient') ?? '')
      if (!isAddress(recipient)) throw new Error('Enter a fictional BLOCK receive address.')
      const transaction = await authoriseTransfer(selected.wallet, network.configuration.chainId, {
        recipient, amount: parseBlockAmount(String(data.get('amount'))), fee: parseBlockAmount(String(data.get('fee'))),
        nonce: walletBalances(node.ledger, node.mempool, selected.wallet.address).nonce,
      })
      if (signal.aborted) return
      const entries = await network.broadcastTransaction(nodeId, transaction, signal)
      if (signal.aborted) return
      record(entries)
      const result = entries[0]
      if (result?.type === 'rejected') setError(`${result.error.code} · ${result.error.message}`)
      else setNotice('Pending · signed, validated and broadcast to reachable replicas.')
    })
  }

  function startMining() {
    if (!network || !node || !minerWallet) return
    const miner: Miner = { id: nodeId, address: minerWallet.wallet.address }
    const parent = tip(node.chain)
    if (!parent) return
    perform('mining', async (signal) => {
      setMining({ attempts: 0, elapsedMs: 0 })
      const body = chooseTransactions(node.mempool, node.ledger, capacity)
      const candidate = await prepareBlock(network.configuration, parent, miner.address, body, difficulty, Math.max(parent.header.timestamp + 1, network.time + 1))
      const result = await workerMining(candidate.header, signal, setMining)
      if (signal.aborted) {
        if (active.current?.signal === signal) setNotice('Mining cancelled.')
        return
      }
      setMining(result)
      if (result.status !== 'found') {
        setNotice(result.status === 'exhausted' ? 'Mining attempt limit reached. Try again at a lower difficulty.' : 'Mining cancelled.')
        return
      }
      setBusy('broadcast')
      const entries = await network.publishBlock(miner.id, { ...candidate, hash: result.hash, header: { ...candidate.header, nonce: result.nonce } }, node.chain, signal)
      if (signal.aborted) return
      record(entries)
      const first = entries[0]
      if (first?.type === 'rejected') setError(`${first.error.code} · ${first.error.message}`)
      else setNotice(`Mined block ${candidate.header.height}. Reachable peers have received the candidate for independent validation.`)
    })
  }

  return (
    <>
      <main className="workspace crypto-workspace" id="workspace" ref={mainRef} tabIndex={-1}>
        <header className="crypto-intro">
          <p className="eyebrow"><Box size={17} /> Fictional asset sandbox</p>
          <h1 ref={heading} tabIndex={-1}>Cryptocurrency and Blockchain</h1>
          <p>Authorise a transfer, mine a block and watch independent replicas decide which chain to adopt.</p>
        </header>
        {error && <p className="crypto-alert" role="alert">{error}</p>}
        {notice && <p role="status" className="crypto-notice">{notice}</p>}
        {!node || !network || !selected || !topology ? (
          !error && <p role="status">Creating disposable wallets and the network genesis…</p>
        ) : (
          <>
            <div className="crypto-tabs" role="group" aria-label="Blockchain workspace">
              <button type="button" aria-pressed={tab === 'wallet'} onClick={() => setTab('wallet')}>Wallet &amp; mining</button>
              <button type="button" aria-pressed={tab === 'explorer'} onClick={() => setTab('explorer')}>Explorer</button>
              <button type="button" aria-pressed={tab === 'network'} onClick={() => setTab('network')}>Network</button>
              <button type="button" aria-pressed={tab === 'security'} onClick={() => setTab('security')}>Security experiments</button>
            </div>
            {tab === 'wallet' && <>
              <WalletDashboard key={selected.wallet.address} node={node} wallets={wallets} selected={selected} onSelect={setAddress}
                busy={!!busy} online={online} onSend={send} onCreate={() => perform('wallet', async (signal) => {
                  const wallet = await createWallet()
                  if (signal.aborted) return
                  setWallets((current) => [...current, { name: `Wallet ${current.length + 1}`, wallet }])
                  setAddress(wallet.address)
                  onEvent('Created an empty fictional wallet.')
                })} />
              <section className="panel crypto-card">
                <header className="crypto-card-head"><h2>Proof-of-work mining</h2><span className="crypto-tag">{hubName(nodeId)}</span></header>
                <p className="crypto-muted">The worker tries SHA-256 hashes until one meets the target. Peers verify the proof, transfers and reward before adopting the block.</p>
                <div className="crypto-fields">
                  <label>Reward wallet<select value={minerWallet?.wallet.address ?? ''} disabled={!!busy} onChange={(event) => setMinerAddress(event.target.value)}>
                    {wallets.map(({ name, wallet }) => <option value={wallet.address} key={wallet.address}>{name}</option>)}
                  </select></label>
                  <label>Difficulty<select value={difficulty} disabled={!!busy} onChange={(event) => setDifficulty(Number(event.target.value))}>
                    {Array.from({ length: MAX_DIFFICULTY }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value} leading hex {value === 1 ? 'zero' : 'zeros'}</option>)}
                  </select></label>
                  <label>Block transfer limit<select value={capacity} disabled={!!busy} onChange={(event) => setCapacity(Number(event.target.value))}>
                    {Array.from({ length: network.configuration.capacity }, (_, index) => index + 1).map((value) => <option key={value}>{value}</option>)}
                  </select></label>
                </div>
                <div className="crypto-actions">
                  <button className="crypto-primary" type="button" disabled={!!busy || !online || node.chain.length >= MAX_BLOCKS} onClick={startMining}>Start mining</button>
                  <button type="button" disabled={busy !== 'mining'} onClick={() => active.current?.abort()}>Cancel mining</button>
                </div>
                <p className="crypto-muted">{busy === 'mining' ? 'Mining worker running' : 'Worker idle'} · {mining.attempts.toLocaleString()} attempts · {mining.elapsedMs.toFixed(0)} ms · {mining.elapsedMs ? Math.round(mining.attempts * 1000 / mining.elapsedMs).toLocaleString() : '0'} hashes/s</p>
                {busy === 'mining' && <progress aria-label="Mining attempt budget" max={MAX_ATTEMPTS} value={mining.attempts} />}
                {node.chain.length >= MAX_BLOCKS && <p className="crypto-muted">This replica reached the block limit. Reset the session to mine on a fresh chain.</p>}
                {developer && <PublicValue label="Mining target" value={workTarget(difficulty)} />}
              </section>
              <MempoolPanel node={node} />
            </>}
            {tab === 'explorer' && <BlockchainExplorer node={node} configuration={network.configuration} developer={developer} />}
            {tab === 'network' && <BlockchainGlobe graph={topology} node={nodeId} events={events}
              onSelect={(id) => { const hub = cities.find((city) => city.id === id); if (hub) setNode(hub.id) }} onEvent={onEvent} />}
            {tab === 'security' && <SecurityLab />}
            {developer && <section className="panel crypto-card">
              <h2>Replica internals</h2>
              <p className="crypto-muted">Cumulative work is the sum of 16 raised to each mined block’s difficulty. Equal work is decided by the lexicographically smaller validated tip hash.</p>
              <PublicValue label="Network identifier" value={network.configuration.chainId} />
              <details><summary>Ledger accounts</summary><pre>{JSON.stringify([...node.ledger.accounts].map(([account, value]) => ({
                account, balanceBaseUnits: value.balance.toString(), nextNonce: value.nextNonce.toString(),
              })), null, 2)}</pre></details>
              <details><summary>Pending signed payloads</summary><pre>{JSON.stringify(node.mempool.pending, (_, value: unknown) => typeof value === 'bigint' ? value.toString() : value, 2)}</pre></details>
              <details><summary>TypeScript transfer validation</summary><pre><code>{ledgerSource}</code></pre></details>
              <details><summary>TypeScript block and chain validation</summary><pre><code>{chainSource}</code></pre></details>
            </section>}
          </>
        )}
        <section className="panel crypto-card">
          <h2>How BLOCK works</h2>
          <p>A cryptocurrency ledger records units that can move between public addresses. A wallet holds a private signing key. Its public address identifies a ledger account. A signature authorises a transfer without revealing the private key.</p>
          <p>SHA-256 creates a fingerprint for checking data. Encryption protects a message so it can be read with the right key. BLOCK uses browser-native P-256 signatures and an account ledger with nonces. Bitcoin uses different signature and transaction rules.</p>
          <p>Genesis assigns the starting balances. Valid mined blocks add a fixed subsidy. Fees move from senders to the miner. Each account nonce prevents spending the same sequence number twice. Independent replicas can continue through some outages, and each checks a proposed history before adopting it.</p>
          <p>Public transaction records can be linked to people when their addresses become known. Real cryptocurrency prices and purchasing power can rise or fall. Tax and regulatory obligations may apply. A cryptographic record can detect alterations to its data. Evidence outside the chain establishes whether goods or services were delivered.</p>
        </section>
      </main>
      <aside className="inspector" aria-label="Blockchain inspector">
        <section className="panel inspector-panel crypto-card">
          <header className="section-heading"><div className="heading-icon"><Network size={19} /></div><div><h2>Independent replicas</h2><p>Simulated city hubs</p></div></header>
          <ConsensusPicker mode="work" onChange={onConsensus} />
          {network && node && topology && <>
            <label>Selected node<select value={nodeId} onChange={(event) => { const hub = cities.find(({ id }) => id === event.target.value); if (hub) setNode(hub.id) }}>
              {cities.map(({ id, name }) => <option key={id} value={id}>{name} · {topology.vertex(id).online ? 'Online' : 'Offline'} · height {network.node(id).chain.length - 1}</option>)}
            </select></label>
            <dl className="crypto-stats">
              <div><dt>Circulating supply</dt><dd>{formatBlockAmount(node.ledger.supply)} BLOCK</dd></div>
              <div><dt>Cumulative work</dt><dd>{String(node.work)}</dd></div>
              <div><dt>Mempool</dt><dd>{node.mempool.pending.length}</dd></div>
              <div><dt>Virtual network time</dt><dd>{network.time} ms</dd></div>
            </dl>
            <button type="button" disabled={!!busy} onClick={() => {
              network.setOnline(nodeId, !online)
              setTopology(network.topology)
              setEvents([])
              onEvent(`${hubName(nodeId)} is now ${online ? 'offline' : 'online'}.`)
            }}>{online ? 'Take node offline' : 'Bring node online'}</button>
            <button type="button" disabled={!!busy} onClick={() => {
              network.setPartition(network.partition ? null : partitionGroup)
              setTopology(network.topology)
              setEvents([])
              onEvent(network.partition ? 'Partitioned the fictional network.' : 'Reconnected the network links.')
            }}>{network.partition ? 'Reconnect links' : 'Partition network'}</button>
            <button type="button" disabled={!!busy} onClick={() => perform('sync', async (signal) => {
              const entries = await network.synchronise(signal)
              if (signal.aborted) return
              record(entries)
              setNotice('Replicas exchanged and independently checked available chains.')
            })}>Synchronise replicas</button>
            <p className="crypto-muted">{network.partition ? 'Partition active. Mine at nodes on opposite sides to create competing histories.' : 'Connected links carry gossip. An offline node can catch up after it returns.'}</p>
            {developer && <p className="crypto-muted">Known blocks {node.knownBlocks.size} · Known transfers {node.knownTransactions.size}</p>}
          </>}
          <label className="crypto-check"><input type="checkbox" checked={developer} onChange={(event) => setDeveloper(event.target.checked)} /> Developer mode</label>
        </section>
      </aside>
    </>
  )
}

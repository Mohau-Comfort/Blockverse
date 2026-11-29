import { useEffect, useState } from 'react'
import { validateChain, workTarget } from '../../engine/blockchain/chain'
import { canonicalHeader, canonicalSignedTransaction, canonicalTransaction, verifySignature } from '../../engine/blockchain/crypto'
import { formatBlockAmount } from '../../engine/blockchain/ledger'
import { findBlocks, receipt } from '../../engine/blockchain/mempool'
import { merkleProof, merkleTree, verifyMerkleProof, type MerkleProof } from '../../engine/blockchain/merkle'
import type { NetworkNode } from '../../engine/blockchain/network'
import type { Block, ConsensusConfiguration } from '../../engine/blockchain/model'

export const shortHash = (value: string) => value.length > 18 ? `${value.slice(0, 10)}…${value.slice(-6)}` : value

export function PublicValue({ label, value }: { label: string; value: string }) {
  const [feedback, setFeedback] = useState('')
  return (
    <details className="crypto-public">
      <summary>{label} <code>{shortHash(value)}</code></summary>
      <code>{value}</code>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setFeedback('Copied')
        } catch {
          setFeedback('Select the value above to copy it.')
        }
      }}>Copy {label.toLowerCase()}</button> <span role="status">{feedback}</span>
    </details>
  )
}

function MerkleInspector({ block }: { block: Block }) {
  const [levels, setLevels] = useState<string[][]>([])
  const [leaf, setLeaf] = useState(0)
  const [proof, setProof] = useState<MerkleProof | null>(null)
  const [status, setStatus] = useState('')
  useEffect(() => {
    let mounted = true
    if (block.header.height) void merkleTree(block.transactions.map(({ id }) => id)).then((tree) => {
      if (mounted) setLevels(tree.levels)
    }).catch(() => { if (mounted) setStatus('The tree could not be generated.') })
    return () => { mounted = false }
  }, [block])

  if (!block.header.height) return <p className="crypto-muted">Genesis commits the network rules and initial allocations.</p>
  if (!block.transactions.length) return <p className="crypto-muted">This block commits an empty transaction list.</p>
  async function verify(altered: boolean) {
    const selected = block.transactions[leaf]
    if (!selected) return
    try {
      const branch = await merkleProof(block.transactions.map(({ id }) => id), leaf)
      setProof(branch)
      const match = await verifyMerkleProof(altered ? (selected.id.startsWith('0') ? '1' : '0') + selected.id.slice(1) : selected.id, branch, block.header.root)
      setStatus(match ? 'Proof verified against the committed Merkle root.' : 'Proof rejected. The selected leaf does not produce the root.')
    } catch {
      setStatus('The proof could not be verified.')
    }
  }
  return (
    <details>
      <summary>Merkle tree and inclusion proof</summary>
      <div className="crypto-tree" aria-label="Merkle tree by level">
        <div><span>Committed root</span><code title={block.header.root}>{shortHash(block.header.root)}</code></div>
        {[...levels].reverse().map((level, index) => <div key={index}><span>{index === levels.length - 1 ? 'Leaves' : 'Parent hashes'}</span>
          {level.map((hash, position) => <code key={position} title={hash} data-proof={proof?.siblings.includes(hash)}>{shortHash(hash)}</code>)}
        </div>)}
      </div>
      <label>Transaction leaf<select value={leaf} onChange={(event) => { setLeaf(Number(event.target.value)); setProof(null); setStatus('') }}>
        {block.transactions.map(({ id }, index) => <option key={id} value={index}>{index + 1} · {shortHash(id)}</option>)}
      </select></label>
      <div className="crypto-actions">
        <button type="button" onClick={() => void verify(false)}>Verify proof</button>
        <button type="button" onClick={() => void verify(true)}>Try altered leaf</button>
      </div>
      <p role="status">{status}</p>
    </details>
  )
}

export function BlockchainExplorer({ node, configuration, developer }: { node: NetworkNode; configuration: ConsensusConfiguration; developer: boolean }) {
  const [query, setQuery] = useState('')
  const [selectedHash, setSelectedHash] = useState('')
  const [validation, setValidation] = useState<{ hash: string; text: string } | null>(null)
  const matches = findBlocks(node.chain, query)
  const block = matches.find(({ hash }) => hash === selectedHash) ?? matches.at(-1)
  const head = node.chain.at(-1)?.hash
  return (
    <section className="panel crypto-card">
      <header className="crypto-card-head"><h2>Blockchain explorer</h2><span className="crypto-tag">Replica {node.id.toUpperCase()}</span></header>
      <label>Search by height, block hash, transaction ID or BLOCK address<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="crypto-blocks" aria-label="Matching blocks">
        {matches.map((entry) => <button type="button" key={entry.hash} aria-pressed={entry.hash === block?.hash} onClick={() => setSelectedHash(entry.hash)}>
          <strong>{entry.header.height ? `Block ${entry.header.height}` : 'Genesis'}</strong><code>{shortHash(entry.hash)}</code><span>{entry.transactions.length} transfers</span>
        </button>)}
      </div>
      {!block ? <p className="crypto-muted">No blocks match that search.</p> : (
        <div key={block.hash} className="crypto-details">
          <h3>Block {block.header.height}</h3>
          <dl className="crypto-stats">
            <div><dt>Virtual timestamp</dt><dd>{block.header.timestamp}</dd></div>
            <div><dt>Mining nonce</dt><dd>{block.header.nonce}</dd></div>
            <div><dt>Difficulty</dt><dd>{block.header.difficulty}</dd></div>
            <div><dt>Confirmations</dt><dd>{node.chain.length - block.header.height}</dd></div>
            <div><dt>Subsidy</dt><dd>{formatBlockAmount(block.header.reward.subsidy)} BLOCK</dd></div>
            <div><dt>Fees</dt><dd>{formatBlockAmount(block.header.reward.fees)} BLOCK</dd></div>
          </dl>
          <PublicValue label="Block hash" value={block.hash} />
          <PublicValue label="Previous hash" value={block.header.previous} />
          <PublicValue label={block.header.height ? 'Merkle root' : 'Genesis commitment'} value={block.header.root} />
          {block.header.miner && <PublicValue label="Miner" value={block.header.miner} />}
          {!!block.allocations.length && <details><summary>Initial allocations</summary>
            {block.allocations.map(({ address, amount }) => <PublicValue key={address} label={`${formatBlockAmount(amount)} BLOCK`} value={address} />)}
          </details>}
          {block.transactions.map((transaction) => <details key={transaction.id}>
            <summary>{formatBlockAmount(transaction.amount)} BLOCK · {shortHash(transaction.id)} · {receipt(node.chain, node.mempool, transaction.id).confirmations} confirmations</summary>
            <PublicValue label="Transaction ID" value={transaction.id} />
            <PublicValue label="Sender" value={transaction.sender} />
            <PublicValue label="Recipient" value={transaction.recipient} />
            <PublicValue label="Signature" value={transaction.signature} />
            {developer && <>
              <details><summary>Canonical signing input</summary><pre>{canonicalTransaction(transaction)}</pre></details>
              <details><summary>SHA-256 transaction ID input</summary><pre>{canonicalSignedTransaction(transaction)}</pre></details>
              <SignatureCheck transaction={transaction} />
            </>}
          </details>)}
          <MerkleInspector block={block} />
          {developer && <details><summary>Canonical header and work target</summary>
            <pre>{canonicalHeader(block.header)}</pre>
            {!!block.header.height && <PublicValue label="Target" value={workTarget(block.header.difficulty)} />}
          </details>}
        </div>
      )}
      <button type="button" onClick={async () => {
        const check = await validateChain(node.chain, configuration)
        setValidation({ hash: head ?? '', text: check.ok ? `Valid chain · cumulative work ${check.value.work}` : `${check.code} · ${check.message}` })
      }}>Revalidate replica chain</button>
      <p role="status" className="crypto-muted">{validation?.hash === head ? validation?.text : 'Adopted blocks passed independent validation.'}</p>
    </section>
  )
}

function SignatureCheck({ transaction }: { transaction: Block['transactions'][number] }) {
  const [status, setStatus] = useState('')
  return <><button type="button" onClick={async () => setStatus(await verifySignature(transaction) ? 'P-256 signature verified.' : 'Invalid signature.')}>Verify signature</button><p role="status">{status}</p></>
}

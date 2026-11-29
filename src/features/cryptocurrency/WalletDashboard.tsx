import type { FormEvent } from 'react'
import { formatBlockAmount } from '../../engine/blockchain/ledger'
import { receipt, walletBalances } from '../../engine/blockchain/mempool'
import type { NetworkNode } from '../../engine/blockchain/network'
import type { Wallet } from '../../engine/blockchain/model'
import { PublicValue, shortHash } from './BlockchainExplorer'

export interface LabWallet { readonly name: string; readonly wallet: Wallet }

export function WalletDashboard({ node, wallets, selected, onSelect, busy, online, onCreate, onSend }: {
  node: NetworkNode; wallets: readonly LabWallet[]; selected: LabWallet; onSelect: (address: string) => void
  busy: boolean; online: boolean; onCreate: () => void; onSend: (data: FormData) => void
}) {
  const { address, publicKey } = selected.wallet
  const balances = walletBalances(node.ledger, node.mempool, address)
  const recent = [...node.chain.flatMap(({ transactions }) => transactions), ...node.mempool.pending].reverse()
    .filter(({ sender, recipient }) => sender === address || recipient === address)
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSend(new FormData(event.currentTarget))
  }

  return (
    <section className="panel crypto-card">
      <header className="crypto-card-head"><h2>Wallet dashboard</h2><button type="button" disabled={busy || wallets.length >= 12} onClick={onCreate}>Create wallet</button></header>
      <label>Wallet<select value={address} onChange={(event) => onSelect(event.target.value)}>
        {wallets.map(({ name, wallet }) => <option key={wallet.address} value={wallet.address}>{name}</option>)}
      </select></label>
      <dl className="crypto-stats">
        <div><dt>Confirmed</dt><dd>{formatBlockAmount(balances.confirmed)} BLOCK</dd></div>
        <div><dt>Available</dt><dd>{formatBlockAmount(balances.available)} BLOCK</dd></div>
        <div><dt>Pending outgoing + fees</dt><dd>{formatBlockAmount(balances.reserved)} BLOCK</dd></div>
        <div><dt>Pending incoming</dt><dd>{formatBlockAmount(balances.incoming)} BLOCK</dd></div>
        <div><dt>Next nonce</dt><dd>{String(balances.nonce)}</dd></div>
      </dl>
      <PublicValue label="Receive address" value={address} />
      <PublicValue label="Public key" value={publicKey} />
      <form onSubmit={send} className="crypto-form">
        <h3>Send fictional BLOCK</h3>
        <label>Recipient wallet<select name="recipient" defaultValue={wallets.find(({ wallet }) => wallet.address !== address)?.wallet.address ?? ''}>
          {wallets.map(({ name, wallet }) => <option key={wallet.address} value={wallet.address}>{name} · {shortHash(wallet.address)}</option>)}
        </select></label>
        <label>Or enter a BLOCK address<input name="address" maxLength={68} autoComplete="off" /></label>
        <div className="crypto-fields">
          <label>Amount (BLOCK)<input name="amount" required inputMode="decimal" maxLength={21} defaultValue="10.00" /></label>
          <label>Fee (BLOCK)<input name="fee" required inputMode="decimal" maxLength={21} defaultValue="0.25" /></label>
        </div>
        <button type="submit" className="crypto-primary" disabled={busy || !online}>Sign and broadcast</button>
        {!online && <p className="crypto-muted">Select an online node to submit this transfer.</p>}
      </form>
      <h3>Wallet history</h3>
      {recent.length ? <ul className="crypto-list">
        {recent.map((transaction) => {
          const status = receipt(node.chain, node.mempool, transaction.id)
          return <li key={transaction.id}>
            <span>{transaction.sender === address ? 'Sent' : 'Received'} {formatBlockAmount(transaction.amount)} BLOCK</span>
            <code title={transaction.id}>{shortHash(transaction.id)}</code>
            <span className="crypto-tag" data-status={status.status}>{status.status === 'confirmed' ? `Confirmed · ${status.confirmations}` : 'Pending'}</span>
          </li>
        })}
      </ul> : <p className="crypto-muted">No transfers for this wallet on the selected replica.</p>}
    </section>
  )
}

export function MempoolPanel({ node }: { node: NetworkNode }) {
  return (
    <section className="panel crypto-card">
      <h2>Mempool</h2>
      {node.mempool.pending.length ? <ul className="crypto-list">
        {node.mempool.pending.map(({ id, amount, fee, nonce }) => (
          <li key={id}><code title={id}>{shortHash(id)}</code><span>{formatBlockAmount(amount)} BLOCK · Fee {formatBlockAmount(fee)} · Nonce {String(nonce)}</span><span className="crypto-tag" data-status="pending">Pending</span></li>
        ))}
      </ul> : <p className="crypto-muted">No transfers are waiting on this replica.</p>}
      <details><summary>Rejected transfers ({node.mempool.rejected.length})</summary>
        {node.mempool.rejected.length ? <ul className="crypto-list">
          {[...node.mempool.rejected].reverse().map(({ id, reason }, index) => <li key={index}><code>{shortHash(id)}</code><span className="crypto-tag" data-status="rejected">{reason.code}</span> {reason.message}</li>)}
        </ul> : <p className="crypto-muted">No rejections recorded.</p>}
      </details>
    </section>
  )
}

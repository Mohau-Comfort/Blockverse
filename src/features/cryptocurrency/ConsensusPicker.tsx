export type ConsensusMode = 'work' | 'stake'

export function ConsensusPicker({ mode, onChange }: { mode: ConsensusMode; onChange: (mode: ConsensusMode) => void }) {
  return <>
    <label>Consensus mechanism<select value={mode} onChange={(event) => onChange(event.target.value === 'stake' ? 'stake' : 'work')}>
      <option value="work">Proof of work</option><option value="stake">Proof of stake · simplified</option>
    </select></label>
    <p className="crypto-muted">Changing consensus starts a fresh, disposable session.</p>
  </>
}

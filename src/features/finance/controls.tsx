import { useState, type ReactNode } from 'react'
import { accountCurrency, type FinancialWorld } from '../../engine/finance/banking'
import { formatMoney, parseMoney, type CurrencyCode } from '../../engine/finance/money'
import type { FinancialSimulation } from '../../engine/finance/simulation'

export type FinanceAction = (update: (state: FinancialSimulation) => FinancialSimulation) => void
export const text = (data: FormData, name: string) => String(data.get(name) ?? '')
export const num = (data: FormData, name: string) => Number(text(data, name))
export const money = (data: FormData, name: string, currency: CurrencyCode = 'ZAR') => parseMoney(text(data, name), currency).minor
export const percent = (bps: number | bigint) => `${(Number(bps) / 100).toFixed(2)}%`
export const cash = formatMoney
export const option = (value: string, label = value) => ({ value, label })
export const options = (values: readonly string[]) => values.map((value) => option(value))
export interface Option { value: string; label: string }

export function clientAccounts(world: FinancialWorld, currency?: CurrencyCode): Option[] {
  return world.accounts.filter(({ owner, id }) => ['naledi', 'horizon', 'aki'].includes(owner) && (!currency || accountCurrency(world, id) === currency))
    .map(({ id, bank }) => option(id, `${id} · ${world.banks.find((item) => item.id === bank)?.name} · ${accountCurrency(world, id)}`))
}

export function Select({ label, name, items, value, onChange }: {
  label: string; name: string; items: readonly Option[]; value?: string; onChange?: (value: string) => void
}) {
  return <label>{label}<select name={name} {...(onChange ? { value, onChange: (event) => onChange(event.target.value) } : { defaultValue: value })}>
    {items.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
  </select></label>
}

export function Input({ label, name, value, numeric = false }: { label: string; name: string; value: string; numeric?: boolean }) {
  return <label>{label}<input name={name} type={numeric ? 'number' : 'text'} inputMode={numeric ? 'numeric' : 'decimal'} defaultValue={value} maxLength={24} required /></label>
}

export function Form({ children, label, submit, disabled = false }: { children: ReactNode; label: string; submit: (form: FormData) => void; disabled?: boolean }) {
  const [error, setError] = useState('')
  return <form aria-label={label} onSubmit={(event) => {
    event.preventDefault()
    setError('')
    try { submit(new FormData(event.currentTarget)) }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'The input was rejected.') }
  }}>
    <div className="fin-fields">{children}</div>
    <button type="submit" className="fin-primary" disabled={disabled}>{label}</button>
    {error && <p className="fin-error" role="alert">{error}</p>}
  </form>
}

export function Card({ title, children, tag }: { title: string; children: ReactNode; tag?: string }) {
  return <section className="panel fin-card">
    <header><h2>{title}</h2>{tag && <span className="fin-tag">{tag}</span>}</header>
    {children}
  </section>
}

export function Stats({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return <dl className="fin-stats">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export function Tabs<T extends string>({ active, items, onChange }: { active: T; items: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return <div className="fin-tabs" role="group" aria-label="Financial workspace">
    {items.map(([id, label]) => <button key={id} type="button" aria-pressed={active === id} onClick={() => onChange(id)}>{label}</button>)}
  </div>
}

import { useState } from 'react'
import { balance, balanceSheet, incomeStatement } from '../../engine/finance/accounting'
import {
  accountAt, bankAt, book, cashMovement, centralId, depositBalance, issueNotes, moneySupply,
  openAccount, redeemVaultNotes, transfer, type FinancialWorld, type LoanProduct,
} from '../../engine/finance/banking'
import { announcePolicy, bondTrade, reserveFacility, transmission } from '../../engine/finance/centralBank'
import { bankIndicators, defaultLoan, issueLoan, loanProducts, loanSchedule, repayLoan } from '../../engine/finance/credit'
import {
  bankExpense, bankRun, coverageLimit, createCrisis, crisisDefault, crisisHealth, crisisInterbankPayment,
  emergencyAdvance, insurancePayout, recapitalise,
} from '../../engine/finance/crisis'
import { currencyCodes, type CurrencyCode } from '../../engine/finance/money'
import { type FinancialSimulation } from '../../engine/finance/simulation'
import { collectTax, issueBond, payBond, spendTreasury, spendingCategories, treasuryBudget, type SpendingCategory } from '../../engine/finance/treasury'
import { Card, cash, clientAccounts, Form, Input, money, num, option, options, percent, Select, Stats, Tabs, text, type FinanceAction } from './controls'

const bankTabs = [['bank', 'Commercial banks'], ['policy', 'Central bank'], ['treasury', 'Treasury'], ['crisis', 'Crisis lab']] as const

export function BankingWorkspace({ simulation, apply, disabled, onEvent }: {
  simulation: FinancialSimulation; apply: FinanceAction; disabled: boolean; onEvent: (message: string) => void
}) {
  const [tab, setTab] = useState<(typeof bankTabs)[number][0]>('bank')
  const update = (effect: (world: FinancialWorld) => FinancialWorld) => apply((state) => ({ ...state, world: effect(state.world) }))
  return <>
    <Tabs active={tab} items={bankTabs} onChange={setTab} />
    {tab === 'bank' && <CommercialBankPanel world={simulation.world} update={update} disabled={disabled} />}
    {tab === 'policy' && <GovernorPanel world={simulation.world} update={update} disabled={disabled} />}
    {tab === 'treasury' && <TreasuryPanel world={simulation.world} update={update} disabled={disabled} />}
    {tab === 'crisis' && <CrisisPanel onEvent={onEvent} />}
  </>
}

type WorldProps = { world: FinancialWorld; update: (effect: (world: FinancialWorld) => FinancialWorld) => void; disabled: boolean }
const bankOptions = (world: FinancialWorld, currency?: CurrencyCode) => world.banks.filter((bank) => !currency || bank.currency === currency)
  .map((bank) => option(bank.id, `${bank.name} · ${bank.currency}`))

function CommercialBankPanel({ world, update, disabled }: WorldProps) {
  const [bankId, setBank] = useState('aster')
  const [loanId, setLoan] = useState('')
  const bank = bankAt(world, bankId)
  const { currency } = bank
  const stats = bankIndicators(world, bankId)
  const profit = incomeStatement(book(world, bankId))
  const eligible = clientAccounts(world, currency)
  const accountsAtBank = eligible.filter(({ value }) => accountAt(world, value).bank === bankId)
  const loans = world.loans.filter((loan) => accountAt(world, loan.account).bank === bankId)
  const loan = loans.find(({ id }) => id === loanId) ?? loans.at(-1)
  const schedule = loan ? loanSchedule(world, loan) : []
  return <>
    <Card title="Commercial bank balance sheet" tag={currency}>
      <Select label="Commercial bank" name="bank" items={bankOptions(world)} value={bankId} onChange={setBank} />
      <Stats rows={[
        ['Total assets', cash(stats.assets, currency)], ['Liabilities', cash(stats.liabilities, currency)], ['Equity', cash(stats.equity, currency)],
        ['Customer deposits', cash(stats.deposits, currency)], ['Liquid assets', cash(stats.liquid, currency)], ['Loan assets', cash(stats.loans, currency)],
        ['Revenue', cash(profit.revenue, currency)], ['Expenses', cash(profit.expenses, currency)], ['Net income', cash(profit.profit, currency)],
      ]} />
      <p className="fin-muted">A new loan adds a bank asset and a customer deposit. Principal repayment removes both. Interest is recorded separately. The lab tests affordability, pricing, equity and liquidity before issuing credit.</p>
    </Card>
    <Card title="Customer accounts">
      <div className="fin-table"><table><thead><tr><th>Account</th><th>Deposit</th><th>Cash held outside bank</th></tr></thead><tbody>
        {accountsAtBank.map(({ value }) => <tr key={value}><th>{value}</th><td>{cash(depositBalance(world, value), currency)}</td><td>{cash(world.cash.get(value) ?? 0n, currency)}</td></tr>)}
      </tbody></table></div>
      <Form key={bankId} label="Open bank account" disabled={disabled} submit={(data) => update((latest) => openAccount(latest, {
        id: text(data, 'id').trim(), owner: text(data, 'owner'), bank: bankId, kind: text(data, 'kind') === 'savings' ? 'savings' : 'current',
      }))}>
        <Input label="New account ID" name="id" value="new-savings" />
        <Select label="Customer" name="owner" items={world.customers.filter(({ id }) => ['naledi', 'horizon', 'aki'].includes(id)).map(({ id, name }) => option(id, name))} />
        <Select label="Account type" name="kind" items={options(['current', 'savings'])} value="savings" />
      </Form>
      {accountsAtBank.length > 0 && <>
        <Form label="Post cash operation" disabled={disabled} submit={(data) => update((latest) => cashMovement(latest, text(data, 'account'), money(data, 'amount', currency),
          text(data, 'operation') === 'deposit' ? 'deposit' : 'withdraw'))}>
          <Select label="Cash operation" name="operation" items={options(['withdraw', 'deposit'])} />
          <Select label="Cash account" name="account" items={accountsAtBank} /><Input label={`Cash amount (${currency})`} name="amount" value="1000" />
        </Form>
        <Form label="Post domestic transfer" disabled={disabled} submit={(data) => update((latest) =>
          transfer(latest, text(data, 'from'), text(data, 'to'), money(data, 'amount', currency), money(data, 'fee', currency)))}>
          <Select label="Transfer sender" name="from" items={accountsAtBank} /><Select label="Transfer recipient" name="to" items={eligible} value={eligible.find(({ value }) => value !== accountsAtBank[0]?.value)?.value} />
          <Input label={`Transfer amount (${currency})`} name="amount" value="500" /><Input label={`Transfer fee (${currency})`} name="fee" value="0" />
        </Form>
      </>}
      <Form label="Pay operating cost" disabled={disabled || !eligible.length} submit={(data) => update((latest) => bankExpense(latest, bankId, text(data, 'payee'), money(data, 'amount', currency)))}>
        <Select label="Supplier deposit account" name="payee" items={eligible} /><Input label={`Operating cost (${currency})`} name="amount" value="250" />
      </Form>
    </Card>
    <Card title="Lending desk">
      {accountsAtBank.length ? <Form label="Issue loan" disabled={disabled} submit={(data) => update((latest) => {
        const variable = text(data, 'rateType') === 'variable'
        return issueLoan(latest, text(data, 'account'), text(data, 'product') as LoanProduct, money(data, 'amount', currency),
          num(data, 'months'), variable, variable ? undefined : num(data, 'rate'))
      })}>
        <Select label="Borrower deposit account" name="account" items={accountsAtBank} />
        <Select label="Loan product" name="product" items={Object.entries(loanProducts).map(([id, product]) => option(id, product.label))} />
        <Select label="Rate type" name="rateType" items={options(['fixed', 'variable'])} />
        <Input label={`Principal (${currency})`} name="amount" value="10000" /><Input label="Loan term (months)" name="months" value="12" numeric />
        <Input label="Fixed annual rate (basis points)" name="rate" value="1200" numeric />
      </Form> : <p className="fin-muted">Open a borrower account before issuing credit.</p>}
      {loan && <>
        <Select label="Inspect loan" name="loan" items={loans.map((item) => option(item.id, `${item.id} · ${item.status}`))} value={loan.id} onChange={setLoan} />
        <Stats rows={[[ 'Outstanding principal', cash(loan.principal, currency)], ['Next scheduled day', loan.status === 'active' ? loan.due : '—'], ['Loan status', loan.status]]} />
        {schedule.length > 0 && <>
          <ScheduleTable schedule={schedule} currency={currency} />
          <Form label="Repay additional principal" disabled={disabled} submit={(data) => update((latest) => repayLoan(latest, loan.id, money(data, 'amount', currency)))}>
            <Input label={`Extra principal (${currency})`} name="amount" value="500" />
          </Form>
          <button type="button" disabled={disabled} onClick={() => update((latest) => defaultLoan(latest, loan.id))}>Record loan default</button>
        </>}
      </>}
    </Card>
  </>
}

export function ScheduleTable({ schedule, currency }: { schedule: ReturnType<typeof loanSchedule>; currency: CurrencyCode }) {
  return <div className="fin-table fin-schedule"><table><thead><tr><th>Month</th><th>Payment</th><th>Principal</th><th>Interest</th><th>Outstanding</th></tr></thead>
    <tbody>{schedule.map((row) => <tr key={row.month}>
      <th>{row.month}</th><td>{cash(row.payment, currency)}</td><td>{cash(row.principal, currency)}</td>
      <td>{cash(row.interest, currency)}</td><td>{cash(row.remaining, currency)}</td>
    </tr>)}</tbody></table></div>
}

function GovernorPanel({ world, update, disabled }: WorldProps) {
  const [currency, setCurrency] = useState<CurrencyCode>('ZAR')
  const mark = transmission(world, currency)
  const supply = moneySupply(world, currency)
  return <>
    <Card title="Central bank governor" tag={currency}>
      <Select label="Monetary jurisdiction" name="currency" items={options(currencyCodes)} value={currency} onChange={(value) => setCurrency(value as CurrencyCode)} />
      <Stats rows={[
        ['Effective policy rate', percent(mark.effective)], ['Announced rate', percent(mark.announced)],
        ['Pass-through day', mark.due < 0 ? 'Applied' : mark.due], ['Reference loan rate', percent(mark.referenceLoan)], ['Savings rate', percent(mark.savings)],
      ]} />
      <Form key={currency} label="Announce policy rate" disabled={disabled} submit={(data) => update((latest) =>
        announcePolicy(latest, currency, num(data, 'rate'), num(data, 'delay'), num(data, 'response')))}>
        <Input label="Policy rate (basis points)" name="rate" value="750" numeric /><Input label="Transmission delay (days)" name="delay" value="10" numeric />
        <Input label="Scenario sensitivity (−2 to 2)" name="response" value="1" numeric />
      </Form>
      <Stats rows={[
        ['Credit demand pressure', mark.demandPressure], ['Consumer spending pressure', mark.spendingPressure],
        ['Inflation pressure', mark.inflationPressure], ['Exchange-rate pressure', mark.exchangePressure],
      ]} />
      <p className="fin-muted">The index scores express the chosen scenario response to the rate change. Positive, zero and reversed sensitivities are available. Household and business rates also include their product spreads.</p>
    </Card>
    <Card title="Money stocks and operations">
      <Stats rows={[
        ['Bank reserves', cash(supply.reserves, currency)], ['Notes issued', cash(supply.notes, currency)], ['Notes held by the public', cash(supply.outsideNotes, currency)],
        ['Deposit money', cash(supply.deposits, currency)], ['Monetary base', cash(supply.base, currency)], ['Toy broad money', cash(supply.broad, currency)],
      ]} />
      <Form key={`operations-${currency}`} label="Post central-bank operation" disabled={disabled} submit={(data) => update((latest) => {
        const operation = text(data, 'operation')
        const bank = text(data, 'bank')
        const amount = money(data, 'amount', currency)
        if (operation === 'purchase' || operation === 'sale') return bondTrade(latest, bank, amount, operation)
        if (operation === 'redeem') return redeemVaultNotes(latest, bank, amount)
        return reserveFacility(latest, bank, amount, operation === 'repay' ? 'repay' : 'advance', operation === 'emergency')
      })}>
        <Select label="Central-bank operation" name="operation" items={[
          option('advance', 'Lend reserves'), option('repay', 'Repay reserve advance'), option('emergency', 'Emergency liquidity'),
          option('purchase', 'Buy bank-held bonds · QE'), option('sale', 'Sell bonds · QT'), option('redeem', 'Redeem vault notes for reserves'),
        ]} />
        <Select label="Commercial counterparty" name="bank" items={bankOptions(world, currency)} /><Input label={`Operation amount (${currency})`} name="amount" value="1000" />
      </Form>
      <Form key={`notes-${currency}`} label="Issue physical notes" disabled={disabled || !clientAccounts(world, currency).length} submit={(data) => update((latest) =>
        issueNotes(latest, text(data, 'account'), money(data, 'amount', currency)))}>
        <Select label="Recipient cash holder" name="account" items={clientAccounts(world, currency)} /><Input label={`Notes issued (${currency})`} name="amount" value="100" />
      </Form>
      <p className="fin-muted">Monthly reserve interest credits commercial bank reserves. QE exchanges bonds for reserves at book value. The Treasury tab creates the fictional ZAR bonds used in this exercise.</p>
    </Card>
  </>
}

function TreasuryPanel({ world, update, disabled }: WorldProps) {
  const budget = treasuryBudget(world)
  const accounts = clientAccounts(world, 'ZAR')
  return <>
    <Card title={world.treasury.name} tag="Fictional ZAR budget">
      <Stats rows={[[ 'Tax revenue', cash(budget.revenue, 'ZAR')], ['Expenditure', cash(budget.expenses, 'ZAR')],
        ['Budget balance', cash(budget.profit, 'ZAR')], ['Treasury deposit at central bank', cash(budget.cash, 'ZAR')],
        ['Debt outstanding', cash(budget.debt, 'ZAR')], ['Bond interest paid', cash(budget.bondInterest, 'ZAR')]]} />
      <Stats rows={budget.categories.map(({ category, amount }) => [category, cash(amount, 'ZAR')])} />
      <Form label="Collect simulated tax" disabled={disabled} submit={(data) => update((latest) => collectTax(latest, text(data, 'account'), money(data, 'tax')))}>
        <Select label="Taxpayer account" name="account" items={accounts} /><Input label="Tax collected (ZAR)" name="tax" value="5000" />
      </Form>
      <Form label="Allocate public expenditure" disabled={disabled} submit={(data) => update((latest) =>
        spendTreasury(latest, text(data, 'account'), text(data, 'category') as SpendingCategory, money(data, 'cash')))}>
        <Select label="Spending category" name="category" items={options(spendingCategories)} />
        <Select label="Beneficiary account" name="account" items={accounts} value="horizon" /><Input label="Public expenditure (ZAR)" name="cash" value="1000" />
      </Form>
    </Card>
    <Card title="Government borrowing">
      <Form label="Issue bond at par" disabled={disabled} submit={(data) => update((latest) => issueBond(latest, text(data, 'bank'), money(data, 'amount')))}>
        <Select label="Purchasing bank" name="bank" items={bankOptions(world, 'ZAR')} /><Input label="Bond principal (ZAR)" name="amount" value="20000" />
      </Form>
      <Form label="Service government debt" disabled={disabled} submit={(data) => update((latest) => payBond(latest, text(data, 'holder'), money(data, 'amount'),
        text(data, 'method') === 'coupon' ? 'coupon' : 'principal'))}>
        <Select label="Debt service" name="method" items={options(['coupon', 'principal'])} />
        <Select label="Bond holder" name="holder" items={[...bankOptions(world, 'ZAR'), option(centralId('ZAR'), 'ZAR Central Reserve')]} />
        <Input label="Debt service amount (ZAR)" name="amount" value="300" />
      </Form>
      <p className="fin-muted">Taxes and expenses change the fiscal balance. Issuing bonds raises cash and debt. Principal repayment reduces both. Monetary operations use the separate central-bank books.</p>
    </Card>
  </>
}

function CrisisPanel({ onEvent }: { onEvent: (message: string) => void }) {
  const [crisis, setCrisis] = useState(createCrisis)
  const [error, setError] = useState('')
  const health = crisisHealth(crisis)
  function run(effect: (value: ReturnType<typeof createCrisis>) => ReturnType<typeof createCrisis>) {
    try {
      const result = effect(crisis)
      setCrisis(result)
      setError('')
      const event = result.world.events.at(-1)
      if (event) onEvent(`Crisis · ${event.text}`)
    } catch (problem) {
      const message = problem instanceof Error ? problem.message : 'The crisis operation was rejected.'
      setError(message)
      onEvent(`Crisis · ${message}`)
    }
  }
  return <Card title="Aster Bank crisis exercise" tag="Isolated and resettable">
    <p>Run on the bank, attempt an interbank payment, then write off the housing loan. Compare a reserve advance with a funded recapitalisation.</p>
    <Stats rows={[[ 'Liquidity', health.canSettleTest ? 'Can fund test transfer' : 'Short of test reserves'],
      ['Solvency', health.solvent ? 'Solvent' : 'Insolvent'], ['Reserves', cash(health.reserves, 'ZAR')], ['Bank equity', cash(health.equity, 'ZAR')],
      ['Loan assets', cash(health.loans, 'ZAR')], ['Insurance paid', cash(crisis.paid, 'ZAR')], ['Treasury unchanged', 'Separate scenario books'],
      ['Insurer remaining funds', cash(depositBalance(crisis.world, 'insurance'), 'ZAR')],
    ]} />
    <div className="fin-actions">
      <button type="button" onClick={() => run(bankRun)}>Simulate cash run</button>
      <button type="button" onClick={() => run(crisisInterbankPayment)}>Test interbank payment</button>
      <button type="button" onClick={() => run(crisisDefault)}>Write off housing loan</button>
      <button type="button" onClick={() => run((state) => emergencyAdvance(state, 10_000_000n))}>Advance emergency reserves</button>
      <button type="button" onClick={() => run((state) => insurancePayout(state, 500_000n))}>Pay ZAR 5,000 insurance</button>
      <button type="button" onClick={() => run((state) => recapitalise(state, 55_000_000n))}>Recapitalise with funded equity</button>
      <button type="button" onClick={() => run(() => createCrisis())}>Reset crisis</button>
    </div>
    {error && <p role="alert" className="fin-error">{error}</p>}
    <p className="fin-muted">The pre-funded insurer covers up to {cash(coverageLimit, 'ZAR')} for this depositor and takes over the corresponding failed-bank claim. Emergency lending adds cash and debt. Equity improves through recapitalisation.</p>
    {!!crisis.world.events.length && <ul className="fin-history">{crisis.world.events.slice(-8).reverse().map((event) => <li key={event.id}>{event.text}</li>)}</ul>}
    <p>Accounting identity · {balanceSheet(book(crisis.world, 'aster')).balanced ? 'Balanced' : 'Review required'}. Facility outstanding {cash(balance(book(crisis.world, 'aster'), 'facility'), 'ZAR')}.</p>
  </Card>
}

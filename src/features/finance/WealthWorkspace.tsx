import { useState, type ReactNode } from 'react'
import { amortise } from '../../engine/finance/credit'
import { basketCategories, basketIndex, INDEX, inflationIndex, monthlyEquivalent, realReturnBps, realValue } from '../../engine/finance/inflation'
import { divideRounded } from '../../engine/finance/money'
import { projectWealth, type Investment } from '../../engine/finance/savings'
import { assessFlat, assessIncome, assessVat, toyTax } from '../../engine/finance/tax'
import { ScheduleTable } from './BankingWorkspace'
import { Card, cash, Form, Input, money, num, options, percent, Select, Stats, Tabs, text } from './controls'

const wealthTabs = [['prices', 'Purchasing power'], ['savings', 'Saving and investing'], ['credit', 'Loan comparison'], ['tax', 'Fictional taxes']] as const

export function WealthWorkspace() {
  const [tab, setTab] = useState<(typeof wealthTabs)[number][0]>('prices')
  return <>
    <Tabs active={tab} items={wealthTabs} onChange={setTab} />
    {tab === 'prices' && <PricesPanel />}
    {tab === 'savings' && <SavingsPanel />}
    {tab === 'credit' && <LoanComparison />}
    {tab === 'tax' && <TaxPanel />}
  </>
}

function PricesPanel() {
  const [result, setResult] = useState<ReactNode>(null)
  const [basket, setBasket] = useState<ReactNode>(null)
  return <>
    <Card title="Purchasing power" tag="ZAR base-year prices">
      <Form label="Calculate purchasing power" submit={(data) => {
        const rate = num(data, 'annual')
        const months = num(data, 'months')
        const index = inflationIndex(rate, months)
        const nominal = money(data, 'amount')
        setResult(<Stats rows={[
          ['Equivalent monthly inflation', percent(divideRounded(monthlyEquivalent(rate) * 10_000n, INDEX))],
          ['Cumulative price change', percent(divideRounded((index - INDEX) * 10_000n, INDEX))],
          ['Real income or savings', cash(realValue(nominal, index), 'ZAR')],
          ['Annual real return', percent(realReturnBps(num(data, 'return'), rate))],
        ]} />)
      }}>
        <Input label="Nominal amount (ZAR)" name="amount" value="10000" /><Input label="Annual inflation (basis points)" name="annual" value="500" numeric />
        <Input label="Horizon (months)" name="months" value="60" numeric /><Input label="Nominal annual return (basis points)" name="return" value="700" numeric />
      </Form>
      {result}
      <p className="fin-muted">A price index compounds over time. Real value divides the nominal balance by that index. A −5% annual rate is deflation. Real rates compare the nominal growth factor with the price growth factor.</p>
    </Card>
    <Card title="Household spending basket" tag="Compare two households">
      <Form label="Compare household baskets" submit={(data) => {
        const items = basketCategories.map((name, index) => ({ name, weight: num(data, `weight-${index}`), annualRate: num(data, `price-${index}`) }))
        const second = items.map((item, index) => ({ ...item, weight: [25, 15, 25, 35][index] ?? 0 }))
        const months = num(data, 'months')
        const toRate = (index: bigint) => percent(divideRounded((index - INDEX) * 10_000n, INDEX))
        setBasket(<Stats rows={[[ 'Your basket price change', toRate(basketIndex(items, months))], ['Higher-electricity household', toRate(basketIndex(second, months))]]} />)
      }}>
        {basketCategories.map((name, index) => <div key={name} className="fin-fields">
          <Input label={`${name} weight`} name={`weight-${index}`} value={String([30, 20, 35, 15][index])} numeric />
          <Input label={`${name} price change (basis points)`} name={`price-${index}`} value={String([450, 350, 500, 1000][index])} numeric />
        </div>)}
        <Input label="Basket horizon (months)" name="months" value="12" numeric />
      </Form>
      {basket}
      <p className="fin-muted">Weights are relative shares of the starting basket. The comparison household weights food, transport, housing and electricity at 25%, 15%, 25% and 35%.</p>
    </Card>
  </>
}

const projectionDefaults: Investment = {
  initial: 1_000_000n, contribution: 0n, annualRate: 600, fee: 100, volatility: 1300, seed: 42, years: 10, periods: 12, method: 'compound',
}

function SavingsPanel() {
  const [scenario, setScenario] = useState(projectionDefaults)
  const [investmentRate, setInvestmentRate] = useState(800)
  const [inflation, setInflation] = useState(500)
  const steady = projectWealth(scenario)
  const invest = projectWealth({ ...scenario, method: 'investment', annualRate: investmentRate })
  const savings = steady.at(-1)?.balance ?? 0n
  const investment = invest.at(-1)?.balance ?? 0n
  const priceIndex = inflationIndex(inflation, scenario.years * 12)
  const loan = amortise(scenario.initial || 100n, 1200, Math.min(scenario.years * 12, 360))
  const loanCost = loan.reduce((sum, row) => sum + row.interest, 0n)
  return <Card title="Save, invest or borrow" tag="Scenario comparison">
    <Form label="Run projections" submit={(data) => {
      const next: Investment = { initial: money(data, 'initial'), contribution: money(data, 'contribution'), annualRate: num(data, 'saving'),
        fee: num(data, 'fee'), volatility: num(data, 'volatility'), seed: num(data, 'seed'), years: num(data, 'years'),
        periods: num(data, 'frequency') as Investment['periods'], method: text(data, 'interest') === 'simple' ? 'simple' : 'compound' }
      const rate = num(data, 'investment')
      const prices = num(data, 'inflation')
      projectWealth(next)
      projectWealth({ ...next, method: 'investment', annualRate: rate })
      inflationIndex(prices, next.years * 12)
      setScenario(next)
      setInvestmentRate(rate)
      setInflation(prices)
    }}>
      <Input label="Starting balance (ZAR)" name="initial" value="10000" /><Input label="Contribution each period (ZAR)" name="contribution" value="0" />
      <Input label="Savings annual rate (basis points)" name="saving" value="600" numeric />
      <Input label="Investment annual return (basis points)" name="investment" value="800" numeric />
      <Input label="Investment annual fee (basis points)" name="fee" value="100" numeric />
      <Input label="Volatility range (basis points)" name="volatility" value="1300" numeric />
      <Input label="Scenario seed" name="seed" value="42" numeric /><Input label="Years" name="years" value="10" numeric />
      <Input label="Annual inflation (basis points)" name="inflation" value="500" numeric />
      <Select label="Periods per year" name="frequency" items={options(['1', '4', '12'])} value="12" />
      <Select label="Savings interest method" name="interest" items={options(['compound', 'simple'])} />
    </Form>
    <Stats rows={[[ 'Nominal savings', cash(savings, 'ZAR')], ['Real savings', cash(realValue(savings, priceIndex), 'ZAR')],
      ['Nominal investment', cash(investment, 'ZAR')], ['Real investment', cash(realValue(investment, priceIndex), 'ZAR')],
      ['Investment fees', cash(invest.at(-1)?.feesPaid ?? 0n, 'ZAR')], ['Interest on comparable 12% loan', cash(loanCost, 'ZAR')]]} />
    <WealthChart series={[steady.map(({ balance }) => balance), invest.map(({ balance }) => balance)]} />
    <p className="fin-muted">Contributions arrive at the start of each period. The investment path uses seeded shocks and deducts fees after gains or losses. The savings example holds the contractual rate constant. Projections exclude taxes.</p>
  </Card>
}

function WealthChart({ series }: { series: readonly (readonly bigint[])[] }) {
  const highest = series.flat().reduce((max, amount) => amount > max ? amount : max, 1n)
  const points = (values: readonly bigint[]) => values.map((amount, index) => {
    const x = 30 + index * 550 / Math.max(1, values.length - 1)
    const y = 150 - Number(amount * 1000n / highest) * 0.125
    return `${x},${y}`
  }).join(' ')
  return <figure className="fin-chart">
    <svg viewBox="0 0 600 172" role="img" aria-label="Projected nominal savings and investment balances over time">
      <path d="M30 15V150H580 M30 108H580 M30 66H580" fill="none" stroke="#2a445c" />
      {series.map((values, index) => <polyline key={index} points={points(values)} fill="none" stroke={index ? '#ffc474' : '#35d9ed'} strokeWidth="3" />)}
    </svg><figcaption><span>Savings</span><span>Investment scenario</span></figcaption>
  </figure>
}

function LoanComparison() {
  const [calculation, setCalculation] = useState<{ a: ReturnType<typeof amortise>; b: ReturnType<typeof amortise> } | null>(null)
  const compare = calculation && ([['A', calculation.a], ['B', calculation.b]] as const)
  return <Card title="Compare two loan schedules" tag="Illustrative ZAR">
    <Form label="Compare loans" submit={(data) => {
      const amount = money(data, 'principal')
      setCalculation({ a: amortise(amount, num(data, 'rate-a'), num(data, 'months-a')), b: amortise(amount, num(data, 'rate-b'), num(data, 'months-b')) })
    }}>
      <Input label="Loan principal (ZAR)" name="principal" value="100000" />
      <Input label="Loan A term (months)" name="months-a" value="24" numeric /><Input label="Loan A annual rate (basis points)" name="rate-a" value="1200" numeric />
      <Input label="Loan B term (months)" name="months-b" value="60" numeric /><Input label="Loan B annual rate (basis points)" name="rate-b" value="1200" numeric />
    </Form>
    {compare && compare.map(([id, schedule]) => <details key={id} open={id === 'A'}>
      <summary>Loan {id} · First payment {cash(schedule[0]?.payment ?? 0n, 'ZAR')} · Total interest {cash(schedule.reduce((sum, row) => sum + row.interest, 0n), 'ZAR')}</summary>
      <ScheduleTable schedule={schedule} currency="ZAR" />
    </details>)}
    <p className="fin-muted">A longer term can lower the monthly instalment while increasing total interest. The last instalment clears the remaining minor units.</p>
  </Card>
}

function TaxPanel() {
  const [personal, setPersonal] = useState<ReactNode>(null)
  const [other, setOther] = useState<ReactNode>(null)
  return <>
    <Card title="Progressive income tax" tag="Fictional ZAR brackets">
      <Form label="Assess personal tax" submit={(data) => {
        const assessment = assessIncome({ ...toyTax, rebate: money(data, 'rebate'), brackets: [
          { upTo: money(data, 'limit-a'), rate: num(data, 'rate-a') },
          { upTo: money(data, 'limit-b'), rate: num(data, 'rate-b') },
          { upTo: null, rate: num(data, 'rate-c') },
        ] }, money(data, 'income'), money(data, 'deductions'))
        setPersonal(<>
          <Stats rows={[[ 'Gross income', cash(assessment.gross, 'ZAR')], ['Deductions', cash(assessment.deductions, 'ZAR')],
            ['Taxable income', cash(assessment.taxable, 'ZAR')], ['Rebate applied', cash(assessment.rebate, 'ZAR')], ['Tax liability', cash(assessment.due, 'ZAR')],
            ['Income after tax', cash(assessment.net, 'ZAR')], ['Highest applied rate', percent(assessment.marginal)], ['Effective rate on gross income', percent(assessment.effectiveBps)]]} />
          <div className="fin-table"><table><thead><tr><th>Income slice</th><th>Marginal rate</th><th>Tax</th></tr></thead><tbody>
            {assessment.rows.map((row, index) => <tr key={index}><td>{cash(row.base, 'ZAR')}</td><td>{percent(row.rate)}</td><td>{cash(row.tax, 'ZAR')}</td></tr>)}
          </tbody></table></div>
        </>)
      }}>
        <Input label="Gross annual income (ZAR)" name="income" value="300000" /><Input label="Deductible income (ZAR)" name="deductions" value="0" />
        <Input label="Rebate (ZAR)" name="rebate" value="2000" /><Input label="First bracket ends (ZAR)" name="limit-a" value="100000" />
        <Input label="Second bracket ends (ZAR)" name="limit-b" value="250000" />
        <Input label="First bracket rate (basis points)" name="rate-a" value="1000" numeric />
        <Input label="Second bracket rate (basis points)" name="rate-b" value="2000" numeric />
        <Input label="Top bracket rate (basis points)" name="rate-c" value="3000" numeric />
      </Form>
      {personal}
      <p className="fin-muted">A higher marginal rate applies only to the income in that slice. These are invented teaching rates and cutoffs. Actual tax treatment depends on the jurisdiction, applicable law and circumstances.</p>
    </Card>
    <Card title="VAT, income and capital events">
      <Form label="Calculate fictional tax event" submit={(data) => {
        const kind = text(data, 'kind')
        const base = money(data, 'base')
        const basis = money(data, 'basis')
        const rate = num(data, 'rate')
        if (kind === 'VAT') {
          const vat = assessVat({ ...toyTax, vatRate: rate }, base, basis)
          setOther(<Stats rows={[[ 'Output VAT', cash(vat.output, 'ZAR')], ['Eligible input VAT', cash(vat.input, 'ZAR')], ['Net remittance', cash(vat.net, 'ZAR')]]} />)
        } else {
          const flat = assessFlat({ ...toyTax, corporateRate: rate, interestRate: rate, gainRate: rate }, base, kind as Parameters<typeof assessFlat>[2], basis)
          setOther(<Stats rows={[[ 'Realised gain under the model', cash(flat.realised, 'ZAR')], ['Taxable base', cash(flat.taxable, 'ZAR')], ['Tax liability', cash(flat.due, 'ZAR')]]} />)
        }
      }}>
        <Select label="Tax event type" name="kind" items={options(['VAT', 'corporate', 'interest', 'gain', 'crypto-acquisition', 'crypto-disposal', 'crypto-reward'])} />
        <Input label="Sales, earnings or disposal proceeds (ZAR)" name="base" value="10000" />
        <Input label="Eligible purchases or acquisition cost (ZAR)" name="basis" value="4000" />
        <Input label="Illustrative tax rate (basis points)" name="rate" value="1200" numeric />
      </Form>
      {other}
      <p className="fin-muted">VAT offsets eligible input tax against output tax. The demo treats an acquisition as a cost-base event, a disposal as a realised gain event, and a reward as income. Treasury collection is exercised separately.</p>
    </Card>
  </>
}

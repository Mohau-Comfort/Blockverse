import { balance } from '../../engine/finance/accounting'
import { policyAt } from '../../engine/finance/centralBank'
import { realValue, INDEX } from '../../engine/finance/inflation'
import { minorUnit } from '../../engine/finance/money'
import { frozenDeposits } from '../../engine/economics/trade'
import { setFiscal, setLabour, setMonetary } from '../../engine/economics/world'
import type { CountryEconomy, WorldSimulationState } from '../../engine/economics/types'
import { Card, cash, Form, num, percent, Select, Stats, text } from '../finance/controls'
import { numeric, regimes, type WorldAction } from './EconomicsMarkets'

export default function EconomicsPolicy({ world, economy, action, busy }: {
  world: WorldSimulationState; economy: CountryEconomy; action: WorldAction; busy: boolean
}) {
  const { country, fiscal, fxMode, labour, households, businesses } = economy
  const id = country.id
  const currency = country.currency
  const bank = world.finance.world.banks.find((entry) => entry.id === country.bank)
  const policy = policyAt(world.finance.world, currency)
  const fx = world.finance.rail.market
  const latest = economy.history.at(-1)
  const quote = (Number(fx.quotes[currency]) / Number(fx.quotes.ZAR)).toFixed(4)
  return <>
    <Card title="Monetary authority and exchange rates">
      <Stats rows={[
        ['Commercial bank', bank?.name], ['Monetary jurisdiction', currency === 'EUR' ? 'Shared EUR reserve · Germany and France' : currency + ' reserve'],
        ['Effective policy rate', percent(policy.effective)], ['Announced rate', percent(policy.announced)],
        ['Transmission', policy.due >= 0 ? 'Due on day ' + policy.due : 'Current'], ['Currency per ZAR', quote],
        ['USD reserves', cash(economy.reserves, 'USD')], ['Deposits affected by a freeze', cash(frozenDeposits(world, id), currency)],
      ]} />
      <Form key={id} label="Announce monetary policy" disabled={busy} submit={(form) => action((state) => setMonetary(state, id,
        (text(form, 'regime') || 'fixed') as CountryEconomy['fxMode'], num(form, 'rate') * 100,
        num(form, 'delay') * 30, num(form, 'confidence') * 100, num(form, 'flows') * 100))}>
        {currency !== 'ZAR' && <Select label="FX regime" name="regime" value={fxMode} items={regimes} />}
        {numeric('Annual policy rate (%)', 'rate', policy.announced / 100)}
        {numeric('Transmission delay (months)', 'delay', 2)}
        {numeric('Confidence adjustment (%)', 'confidence', economy.confidenceBps / 100)}
        {numeric('Net investment flows (%)', 'flows', economy.capitalFlowBps / 100)}
      </Form>
      <p>Rates respond to trade, policy and confidence under bounded rules. In managed regimes the monetary authority uses USD reserves to damp changes. The dollar is widely accepted and has deep funding markets. ZAR anchors cross-rates in this scenario, and banks can settle in other currencies.</p>
    </Card>
    <Card title="Fiscal policy and government debt">
      <Stats rows={[
        ['Treasury cash', cash(balance(economy.treasury, 'cash'), currency)], ['Outstanding bonds', cash(balance(economy.treasury, 'debt'), currency)],
        ['Month’s budget balance', latest ? cash(latest.budgetBalance, currency) : 'Awaiting the first close'],
        ['Month’s customs revenue', latest ? cash(latest.tariffRevenue, 'ZAR') : '—'],
        ['Cumulative interest', cash(balance(economy.treasury, 'interest'), currency)],
        ['Borrowing cost', latest ? percent(latest.borrowingBps) : '—'],
        ['Debt to annualised GDP', latest?.debtToGdpBps == null ? '—' : percent(latest.debtToGdpBps)],
      ]} />
      <Form key={id} label="Apply budget policy" disabled={busy} submit={(form) => action((state) => setFiscal(state, id, {
        taxBps: num(form, 'tax') * 100, purchases: num(form, 'purchases'), investment: num(form, 'investment'), transfers: num(form, 'transfers'),
      }))}>
        {numeric('GDP tax proxy (%)', 'tax', fiscal.taxBps / 100)}
        {numeric('Public services (units)', 'purchases', fiscal.purchases)}
        {numeric('Infrastructure inputs (units)', 'investment', fiscal.investment)}
        {numeric('Social transfers (units)', 'transfers', fiscal.transfers)}
      </Form>
      <p>Public orders purchase available output. Transfers shift household demand. Cash shortfalls trigger bond issuance and surpluses pay down debt. Bond purchases and direct cash transfers are outside GDP.</p>
    </Card>
    <Card title="Labour, skills and household purchasing power">
      <Stats rows={[
        ['Population', country.population], ['Working-age population', Math.round(country.population * country.workingAgeBps / 10_000)],
        ['Labour force', labour.force], ['Employed', labour.employed], ['Unemployed', labour.force - labour.employed],
        ['Unemployment', percent(Math.round(10_000 * (labour.force - labour.employed) / labour.force))],
        ['Recruitment gap', labour.skillsGap], ['Model wage', cash(labour.wage, 'ZAR')],
        ['ZAR 1,000 at base prices', cash(realValue(1000n * minorUnit('ZAR'), latest?.cpi ?? INDEX), 'ZAR')],
      ]} />
      <p className="fin-muted">{Object.entries(labour.sectors).map(([sector, jobs]) => sector + ' ' + jobs).join(' · ')}</p>
      <Form key={id} label="Apply labour and demand settings" disabled={busy} submit={(form) => action((state) => setLabour(state, id, {
        population: num(form, 'population'), workingAgeBps: num(form, 'age') * 100, participationBps: num(form, 'participation') * 100,
        productivityBps: num(form, 'productivity') * 100, responseMonths: num(form, 'lag'), preferenceBps: num(form, 'demand') * 100,
        investmentBps: num(form, 'investment') * 100,
      }))}>
        {numeric('Population (model people)', 'population', country.population)}
        {numeric('Working-age share (%)', 'age', country.workingAgeBps / 100)}
        {numeric('Labour participation (%)', 'participation', households.participationBps / 100)}
        {numeric('Productivity (%)', 'productivity', businesses.productivityBps / 100)}
        {numeric('Hiring response (months)', 'lag', labour.responseMonths)}
        {numeric('Household demand (%)', 'demand', households.preferenceBps / 100)}
        {numeric('Business investment share (%)', 'investment', businesses.investmentBps / 100)}
      </Form>
      <p>CPI uses a fixed model basket of food, electricity, transport and housing. Production constraints and landed import costs can change that basket’s price. The same index deflates purchasing power.</p>
    </Card>
  </>
}

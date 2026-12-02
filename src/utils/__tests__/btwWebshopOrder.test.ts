import { describe, it, expect } from 'vitest'
import {
  getPeriodes, wcOrdersNogNietGefactureerd, wcOrderIds, aangegevenPeriodeVanOrder,
  btwPeriodeVoorOrderFactuur, mogelijkDubbelAangegeven, ingediendVerschilCent,
} from '../btw'
import { btwPeriodeCijfers, wcOrdersInBereik } from '../aangifteStappen'
import { bouwOrderFactuur } from '../orderFactuur'
import { verkoopFactuurBoeking } from '../journaal'

// Een webshoporder die eind maart betaald is en half april wordt afgehaald.
const wcOrder = {
  id: 501, status: 'processing', date_created: '2026-03-27T10:00:00', date_paid: '2026-03-28T09:12:00',
  total: '121.00', total_tax: '21.00', tax_lines: [{ rate_percent: 21, tax_total: '21.00', shipping_tax_total: '0.00' }],
}
const bestelling: any = {
  id: 7, wc_order_id: 501, wc_order_nummer: '501', datum: '2026-03-27', status: 'bevestigd',
  wc_betaald: true, wc_betaald_datum: '2026-03-28', klant_naam: 'Piet',
  regels: [{ id: 1, type: 'bier', bier_naam: 'Blond', verpakking_type: 'Fles 33cl', aantal: 50, prijs_per_stuk: 2, btw_pct: 21, wc_netto: 100, wc_btw: 21 }],
}
const [q1, q2] = getPeriodes(2026, 'kwartaal')
const factuurOp = (datum: string, btwAangiftes: any[]) => bouwOrderFactuur(bestelling, {
  id: 1, nummer: 'F2026-0001', datum, klanten: [], verpakkingen: [], statiegeldOmschrijving: () => '',
  btwPeriode: btwPeriodeVoorOrderFactuur(bestelling, datum, 'kwartaal', btwAangiftes),
})
const cijfers = (p: any, verkoopFacturen: any[], bestellingen: any[]) => btwPeriodeCijfers(p, {
  verkoopFacturen, inkoopFacturen: [], periodeType: 'kwartaal',
  wcOrders: wcOrdersNogNietGefactureerd([wcOrder], bestellingen, verkoopFacturen),
})

describe('webshoporder betaald in Q1, afgerond in Q2', () => {
  it('ingediend mét de order: de factuur telt in Q1 en niet nog eens in Q2', () => {
    // 10 april: Q1 indienen met de webshopverkopen opgehaald.
    const bijIndienen = cijfers(q1, [], [bestelling])
    expect(bijIndienen.teBetalenCent).toBe(2100)
    const ingediend = [{
      id: 1, periodeKey: '2026-Q1', bedrag: 21,
      wc_order_ids: wcOrderIds(wcOrdersInBereik(wcOrdersNogNietGefactureerd([wcOrder], [bestelling], []), q1.from, q1.to)),
    }]
    expect(ingediend[0].wc_order_ids).toEqual(['501'])
    // 15 april: de klant haalt op, de order wordt afgerond.
    const factuur = factuurOp('2026-04-15', ingediend)
    expect(factuur.btw_periode).toBe('2026-Q1')
    const na = [{ ...bestelling, status: 'afgerond', factuur_id: 1 }]
    expect(cijfers(q2, [factuur], na).teBetalenCent).toBe(0)          // was 2100: dubbel
    expect(cijfers(q1, [factuur], na).teBetalenCent).toBe(2100)       // de herberekening van Q1 blijft gelijk
    expect(ingediendVerschilCent(cijfers(q1, [factuur], na).teBetalenCent, 21)).toBeNull()
    // Het journaal draagt dezelfde periode (de BTW-positie op de balans leest die).
    expect(verkoopFactuurBoeking(factuur).every(r => r.btw_periode === '2026-Q1')).toBe(true)
    // De omzet zelf blijft op de factuurdatum staan.
    expect(factuur.datum).toBe('2026-04-15')
  })

  it('ingediend zónder de order (webshopverkopen niet opgehaald): de factuur telt gewoon in Q2', () => {
    const ingediend = [{ id: 1, periodeKey: '2026-Q1', bedrag: 0, wc_order_ids: [] }]
    const factuur = factuurOp('2026-04-15', ingediend)
    expect(factuur.btw_periode).toBeUndefined()
    const na = [{ ...bestelling, status: 'afgerond', factuur_id: 1 }]
    expect(cijfers(q2, [factuur], na).teBetalenCent).toBe(2100)       // nu pas aangegeven, één keer
    expect(cijfers(q1, [factuur], na).teBetalenCent).toBe(0)
  })

  it('factuur in dezelfde periode als de indiening: geen aparte periode nodig', () => {
    const ingediend = [{ id: 1, periodeKey: '2026-Q1', bedrag: 21, wc_order_ids: [501] }]
    expect(factuurOp('2026-03-30', ingediend).btw_periode).toBeUndefined()
  })
})

describe('aangegevenPeriodeVanOrder', () => {
  const aangiftes = [
    { id: 1, periodeKey: '2025-Q4', bedrag: 100 },                                // oud: geen lijst
    { id: 2, periodeKey: '2026-Q1', bedrag: 21, wc_order_ids: [501, '777'] },
    { periode: '2026-Q1', controle_status: 'akkoord', wc_order_ids: [999] },       // controlerecord: telt niet
  ]
  it('vindt de periode, id als getal of tekst', () => {
    expect(aangegevenPeriodeVanOrder(501, aangiftes)).toBe('2026-Q1')
    expect(aangegevenPeriodeVanOrder('501', aangiftes)).toBe('2026-Q1')
    expect(aangegevenPeriodeVanOrder(777, aangiftes)).toBe('2026-Q1')
  })
  it('niets voor een onbekende order, een handmatige bestelling of een controlerecord', () => {
    expect(aangegevenPeriodeVanOrder(502, aangiftes)).toBeNull()
    expect(aangegevenPeriodeVanOrder(999, aangiftes)).toBeNull()
    for (const leeg of [null, undefined, '']) expect(aangegevenPeriodeVanOrder(leeg, aangiftes)).toBeNull()
    expect(aangegevenPeriodeVanOrder(501, null)).toBeNull()
    expect(btwPeriodeVoorOrderFactuur({ wc_order_id: null }, '2026-04-15', 'kwartaal', aangiftes)).toBeUndefined()
    expect(btwPeriodeVoorOrderFactuur(null, '2026-04-15', 'kwartaal', aangiftes)).toBeUndefined()
  })
  it('wcOrderIds: tekst, zonder dubbelen en zonder lege id', () => {
    expect(wcOrderIds([{ id: 5 }, { id: '5' }, { id: 6 }, {}, { id: '' }, null])).toEqual(['5', '6'])
    expect(wcOrderIds(null)).toEqual([])
  })
})

describe('mogelijkDubbelAangegeven (indiening van vóór de orderlijst)', () => {
  const factuur = { id: 1, factuurnummer: 'F2026-0001', datum: '2026-04-15', status: 'betaald', bestelling_id: 7, wc_betaald_datum: '2026-03-28', btw: 21 }
  const bron = (over: any = {}) => ({
    verkoopFacturen: [factuur], bestellingen: [{ ...bestelling, factuur_id: 1 }],
    btwAangiftes: [{ id: 1, periodeKey: '2026-Q1', bedrag: 21 }], periodeType: 'kwartaal' as const, ...over,
  })
  it('meldt de factuur in de open periode, met de periode en dag van de betaling', () => {
    expect(mogelijkDubbelAangegeven('2026-Q2', bron())).toEqual([{ factuur, betaalPeriode: '2026-Q1', betaaldOp: '2026-03-28' }])
    // De betaaldatum mag ook alleen op de bestelling staan.
    const zonder = { ...factuur, wc_betaald_datum: undefined }
    expect(mogelijkDubbelAangegeven('2026-Q2', bron({ verkoopFacturen: [zonder] }))).toHaveLength(1)
  })
  it('niets als de indiening wél een orderlijst heeft: dan is het bekend', () => {
    for (const lijst of [[], [501]]) {
      expect(mogelijkDubbelAangegeven('2026-Q2', bron({ btwAangiftes: [{ id: 1, periodeKey: '2026-Q1', bedrag: 21, wc_order_ids: lijst }] }))).toEqual([])
    }
  })
  it('niets voor wat al beslist is of er niet onder valt', () => {
    const niet = [
      { ...factuur, btw_periode: '2026-Q1' },                       // al toegewezen
      { ...factuur, btw_periode_beoordeeld: true },                 // "telt hier"
      { ...factuur, status: 'credit' },                             // creditnota
      { ...factuur, bestelling_id: undefined },                     // losse factuur
      { ...factuur, bestelling_id: 99 },                            // bestelling onbekend
      { ...factuur, wc_betaald_datum: '2026-04-02' },               // betaald in dezelfde periode
      { ...factuur, datum: '2026-07-02' },                          // telt in een andere periode
    ]
    for (const f of niet) expect(mogelijkDubbelAangegeven('2026-Q2', bron({ verkoopFacturen: [f] }))).toEqual([])
    // Betaalperiode niet ingediend, of een handmatige bestelling.
    expect(mogelijkDubbelAangegeven('2026-Q2', bron({ btwAangiftes: [] }))).toEqual([])
    expect(mogelijkDubbelAangegeven('2026-Q2', bron({ bestellingen: [{ ...bestelling, wc_order_id: null }] }))).toEqual([])
    expect(mogelijkDubbelAangegeven('', bron())).toEqual([])
  })
})

describe('ingediendVerschilCent', () => {
  it('pas een verschil van meer dan één euro telt (ingediend staat in hele euro\'s)', () => {
    expect(ingediendVerschilCent(2149, 21)).toBeNull()      // afronding
    expect(ingediendVerschilCent(2100, 21)).toBeNull()
    expect(ingediendVerschilCent(2200, 21)).toBeNull()      // precies € 1
    expect(ingediendVerschilCent(4200, 21)).toBe(2100)      // te weinig aangegeven
    expect(ingediendVerschilCent(0, 21)).toBe(-2100)        // te veel aangegeven
    expect(ingediendVerschilCent(-5000, -30)).toBe(-2000)   // teruggave
  })
  it('zonder ingediend bedrag geen oordeel', () => {
    for (const leeg of [undefined, null, '', 'x']) expect(ingediendVerschilCent(2100, leeg)).toBeNull()
    expect(ingediendVerschilCent(NaN, 21)).toBeNull()
  })
})

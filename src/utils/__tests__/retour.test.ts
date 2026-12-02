import { describe, it, expect } from 'vitest'
import {
  crediteerbareRegels, geldigeKeuze, creditTotaal, bouwDeelCreditnota, bouwVervangendeFactuur, bouwRetour,
  retourVraagtNieuweFactuur, retourLots, bouwRetourBoekingen, bouwRestCreditnota,
} from '../retour'
import { bouwCreditnota, factuurIsGecrediteerd, orderFactuurVan } from '../orderFactuur'
import { factuurVolledigGecrediteerd, orderIsGefactureerd, isVerkoopFactuurOpen } from '../facturen'
import { verkoopFactuurBoeking } from '../journaal'
import { voorraadPerLocatie } from '../calculations'

// 10 fusten à € 50 (21%), 24 flessen à € 2,50 incl. 21% (netto 49,59 / btw 10,41), verzendkosten.
const factuur = (o: any = {}) => ({
  id: 100, datum: '2026-11-20', factuurnummer: 'F2026-0044', bestelling_id: 7, klant_id: 3, klant_naam: 'Café De Zwaan',
  klant_email: 'zwaan@example.nl', status: 'betaald', betaald_datum: '2026-11-21', definitief: true,
  regels: [
    { omschrijving: 'Kadeblond – Fust 20 L', hoeveelheid: 10, prijs_per_stuk: 50, btw_pct: 21, netto: 500, btw_bedrag: 105, bruto: 605 },
    { omschrijving: 'Kadeblond – Fles 33 cl', hoeveelheid: 24, prijs_per_stuk: 2.0661, btw_pct: 21, netto: 49.59, btw_bedrag: 10.41, bruto: 60 },
    { omschrijving: 'Verzendkosten', hoeveelheid: 1, prijs_per_stuk: 8, btw_pct: 21, netto: 8, btw_bedrag: 1.68, bruto: 9.68 },
  ],
  netto: 557.59, btw: 117.09, bruto: 674.68, netto_cent: 55759, btw_cent: 11709, bruto_cent: 67468,
  ...o,
})
const doc = (id: number, nummer: string) => ({ id, nummer, datum: '2026-12-02' })

describe('wat er nog te crediteren valt', () => {
  it('per regel het gefactureerde aantal; een regel zonder aantal telt als één', () => {
    const r = crediteerbareRegels(factuur({ regels: [...factuur().regels, { omschrijving: 'Toeslag', netto: 5, btw_bedrag: 1.05, bruto: 6.05, btw_pct: 21 }] }), [])
    expect(r.map(x => [x.index, x.aantal, x.max])).toEqual([[0, 10, 10], [1, 24, 24], [2, 1, 1], [3, 1, 1]])
    expect(r[1]).toMatchObject({ netto_cent: 4959, btw_cent: 1041, btw_pct: 21 })
  })

  it('een eerdere deelcreditnota gaat ervan af; een creditnota van de hele factuur maakt alles op', () => {
    const f = factuur()
    const deel = bouwDeelCreditnota(f, [{ index: 0, aantal: 2 }], [], doc(200, 'C-1'))!
    expect(crediteerbareRegels(f, [f, deel]).map(x => [x.gecrediteerd, x.max])).toEqual([[2, 8], [0, 24], [0, 1]])
    const heel = bouwCreditnota(f, doc(201, 'C-2'))
    expect(crediteerbareRegels(f, [f, heel]).map(x => x.max)).toEqual([0, 0, 0])
  })

  it('de keuze: nooit meer dan er nog kan, geen onbekende of dubbele regels', () => {
    const r = crediteerbareRegels(factuur(), [])
    expect(geldigeKeuze(r, [{ index: 0, aantal: 99 }, { index: 1, aantal: 0 }, { index: 9, aantal: 1 }, { index: 0, aantal: 1 }, { index: 2, aantal: -3 }]))
      .toEqual([{ index: 0, aantal: 10 }])
    expect(geldigeKeuze(r, null)).toEqual([])
  })
})

describe('de creditnota van een betaalde factuur', () => {
  it('precies de gekozen regels, naar rato, met het omgekeerde teken', () => {
    const f = factuur()
    const c = bouwDeelCreditnota(f, [{ index: 0, aantal: 2 }, { index: 1, aantal: 6 }], [], doc(200, 'C2026-0007'))!
    expect(c).toMatchObject({
      id: 200, factuurnummer: 'C2026-0007', datum: '2026-12-02', status: 'credit', definitief: true, deel_credit: true,
      credit_van_factuur_id: 100, bestelling_id: 7, klant_naam: 'Café De Zwaan', klant_email: 'zwaan@example.nl',
    })
    expect(c.regels.map((r: any) => [r.omschrijving, r.hoeveelheid, r.netto, r.btw_bedrag, r.bruto, r.credit_regel_index])).toEqual([
      ['Kadeblond – Fust 20 L', -2, -100, -21, -121, 0],
      ['Kadeblond – Fles 33 cl', -6, -12.4, -2.6, -15, 1],
    ])
    expect([c.netto_cent, c.btw_cent, c.bruto_cent]).toEqual([-11240, -2360, -13600])
    expect(c.btw_overzicht).toEqual([{ tarief: 21, netto: -112.4, btw: -23.6 }])
    expect(creditTotaal(crediteerbareRegels(f, []), [{ index: 0, aantal: 2 }, { index: 1, aantal: 6 }])).toEqual({ netto_cent: 11240, btw_cent: 2360, bruto_cent: 13600 })
  })

  it('in stukjes gecrediteerd telt precies op tot de regel: het laatste stuk krijgt de rest', () => {
    const f = factuur()
    const lijst: any[] = [f]
    // 24 flessen in drie keer: 7 + 7 + 10. 49,59 × 7/24 = 14,46 (afgerond); de rest is 49,59 − 2 × 14,46 = 20,67.
    for (const [id, aantal] of [[201, 7], [202, 7], [203, 10]] as const) {
      lijst.push(bouwDeelCreditnota(f, [{ index: 1, aantal }], lijst, doc(id, `C-${id}`))!)
    }
    const netto = lijst.slice(1).map(c => c.netto_cent)
    expect(netto).toEqual([-1446, -1446, -2067])
    expect(netto.reduce((s, n) => s + n, 0)).toBe(-4959)
    expect(lijst.slice(1).reduce((s, c) => s + c.btw_cent, 0)).toBe(-1041)
    // Daarna valt er op die regel niets meer te halen.
    expect(bouwDeelCreditnota(f, [{ index: 1, aantal: 1 }], lijst, doc(204, 'C-204'))).toBeNull()
  })

  it('alles gecrediteerd = geen deelcreditnota, en de factuur geldt als gecrediteerd', () => {
    const f = factuur()
    const c = bouwDeelCreditnota(f, [{ index: 0, aantal: 10 }, { index: 1, aantal: 24 }, { index: 2, aantal: 1 }], [], doc(200, 'C-1'))!
    expect(c.deel_credit).toBeUndefined()
    expect(c.bruto_cent).toBe(-67468)
    expect(factuurVolledigGecrediteerd(f, [f, c])).toBe(true)
  })

  it('zonder keuze geen creditnota', () => {
    expect(bouwDeelCreditnota(factuur(), [], [], doc(200, 'C-1'))).toBeNull()
    expect(bouwDeelCreditnota(factuur(), [{ index: 0, aantal: 0 }], [], doc(200, 'C-1'))).toBeNull()
  })

  it('het journaal boekt de creditnota negatief', () => {
    const c = bouwDeelCreditnota(factuur(), [{ index: 0, aantal: 2 }], [], doc(200, 'C-1'))!
    expect(verkoopFactuurBoeking(c).map(r => [r.netto_cent, r.btw_cent, r.btw_tarief])).toEqual([[-10000, -2100, 21]])
  })
})

describe('een deelcreditnota laat de factuur bestaan', () => {
  const f = factuur()
  const order = { id: 7, status: 'verzonden' }
  const deel = bouwDeelCreditnota(f, [{ index: 0, aantal: 2 }], [], doc(200, 'C-1'))!
  const heel = bouwCreditnota(f, doc(201, 'C-2'))

  it('de bestelling blijft gefactureerd en houdt zijn factuur', () => {
    expect(factuurIsGecrediteerd(f, [f, deel])).toBe(false)
    expect(orderIsGefactureerd(order, [f, deel])).toBe(true)
    expect(orderFactuurVan(order, [f, deel])?.id).toBe(100)
  })
  it('een creditnota van het hele bedrag doet hem wel teniet', () => {
    expect(factuurIsGecrediteerd(f, [f, heel])).toBe(true)
    expect(orderIsGefactureerd(order, [f, heel])).toBe(false)
    expect(orderFactuurVan(order, [f, heel])).toBeNull()
  })
  it('een deelcreditnota en later de rest samen ook', () => {
    const rest = bouwDeelCreditnota(f, [{ index: 0, aantal: 8 }, { index: 1, aantal: 24 }, { index: 2, aantal: 1 }], [f, deel], doc(202, 'C-3'))!
    expect(factuurVolledigGecrediteerd(f, [f, deel, rest])).toBe(true)
    expect(deel.bruto_cent + rest.bruto_cent).toBe(-67468)
  })
})

describe('een factuur die nog open staat', () => {
  const open = factuur({ status: 'open', betaald_datum: undefined })
  const keuze = [{ index: 0, aantal: 2 }]

  it('vraagt een nieuwe factuur zolang er iets overblijft', () => {
    expect(retourVraagtNieuweFactuur(open, keuze, [open])).toBe(true)
    expect(retourVraagtNieuweFactuur(open, [{ index: 0, aantal: 10 }, { index: 1, aantal: 24 }, { index: 2, aantal: 1 }], [open])).toBe(false)
    expect(retourVraagtNieuweFactuur(factuur(), keuze, [])).toBe(false)
    expect(retourVraagtNieuweFactuur(open, [], [open])).toBe(false)
  })

  it('wordt helemaal gecrediteerd, voldaan door de creditnota, met een nieuwe factuur voor de rest', () => {
    const r = bouwRetour(open, keuze, [open], { datum: '2026-12-02', credit: { id: 200, nummer: 'C-1' }, vervangend: { id: 300, nummer: 'F2026-0051' } })!
    expect(r.wijze).toBe('open')
    expect(r.creditnota).toMatchObject({ status: 'credit', credit_van_factuur_id: 100, bruto_cent: -67468 })
    expect(r.creditnota.deel_credit).toBeUndefined()
    expect(r.origineel).toMatchObject({ id: 100, status: 'betaald', betaald_datum: '2026-12-02', betaald_door_creditnota: 200 })
    expect(isVerkoopFactuurOpen(r.origineel)).toBe(false)
    expect(r.vervangend).toMatchObject({
      id: 300, factuurnummer: 'F2026-0051', datum: '2026-12-02', status: 'open', definitief: true, vervangt_factuur_id: 100,
      bestelling_id: 7, klant_naam: 'Café De Zwaan',
    })
    expect(r.vervangend.regels.map((x: any) => [x.hoeveelheid, x.netto, x.btw_bedrag])).toEqual([[8, 400, 84], [24, 49.59, 10.41], [1, 8, 1.68]])
    // Oud − credit + nieuw = wat de klant houdt: 674,68 − 121,00.
    expect(r.vervangend.bruto_cent).toBe(67468 - 12100)
    expect(open.bruto_cent + r.creditnota.bruto_cent + r.vervangend.bruto_cent).toBe(55368)
    // De bestelling wijst daarna naar de nieuwe factuur.
    const lijst = [r.origineel, r.creditnota, r.vervangend]
    expect(orderFactuurVan({ id: 7, status: 'verzonden' }, lijst)?.id).toBe(300)
  })

  it('alles terug: alleen de creditnota, geen nieuwe factuur', () => {
    const r = bouwRetour(open, [{ index: 0, aantal: 10 }, { index: 1, aantal: 24 }, { index: 2, aantal: 1 }], [open],
      { datum: '2026-12-02', credit: { id: 200, nummer: 'C-1' }, vervangend: null })!
    expect(r.vervangend).toBeNull()
    expect(bouwVervangendeFactuur(open, [{ index: 0, aantal: 10 }, { index: 1, aantal: 24 }, { index: 2, aantal: 1 }], [open], doc(300, 'F-1'))).toBeNull()
  })

  it('een betaalde factuur krijgt alleen de deelcreditnota en blijft zoals hij is', () => {
    const f = factuur()
    const r = bouwRetour(f, keuze, [f], { datum: '2026-12-02', credit: { id: 200, nummer: 'C-1' }, vervangend: null })!
    expect(r).toMatchObject({ wijze: 'betaald', vervangend: null, origineel: null })
    expect(r.creditnota.bruto_cent).toBe(-12100)
  })

  it('een creditnota zelf of een lege keuze: niets', () => {
    expect(bouwRetour({ ...factuur(), status: 'credit' }, keuze, [], { datum: '2026-12-02', credit: { id: 1, nummer: 'C' } })).toBeNull()
    expect(bouwRetour(factuur(), [], [], { datum: '2026-12-02', credit: { id: 1, nummer: 'C' } })).toBeNull()
  })
})

describe('terug in de voorraad', () => {
  const locaties = [{ id: 1, naam: 'AGP', is_agp: true }, { id: 2, naam: 'Winkel' }, { id: 3, naam: 'Koelcel' }]
  const afvullingen = [{ id: 50, batch_id: 9, hoeveelheid: 100, verpakking_type: 'Fust 20 L', lotcode: 'L2601' }, { id: 51, batch_id: 9, hoeveelheid: 480, verpakking_type: 'Fles 33 cl', lotcode: 'L2601' }]
  const batches = [{ id: 9, naam: 'Kadeblond' }]
  const verplaatsingen = [
    { id: 1, afvulling_id: 50, van_locatie_id: 1, naar_locatie_id: 3, aantal: 20, datum: '2026-11-01' },
    { id: 2, afvulling_id: 51, van_locatie_id: 1, naar_locatie_id: 2, aantal: 100, datum: '2026-11-01' },
  ]
  const uitleveringen = [
    { id: 70, afvulling_id: 50, batch_id: 9, aantal: 10, datum: '2026-11-20', bron_locatie_id: 3, batch_naam: 'Kadeblond', verpakking_type: 'Fust 20 L' },
    { id: 71, afvulling_id: 51, batch_id: 9, aantal: 24, datum: '2026-11-20', bron_locatie_id: 2, batch_naam: 'Kadeblond', verpakking_type: 'Fles 33 cl' },
    { id: 72, afvulling_id: 51, batch_id: 9, aantal: 12, datum: '2026-11-21', bron_locatie_id: 2 },   // een andere bestelling
  ]
  const picks = [
    { id: 1, bestelling_id: 7, afvulling_id: 50, aantal: 10, uitlevering_ids: [70] },
    { id: 2, bestelling_id: 7, afvulling_id: 51, aantal: 24, uitlevering_id: 71 },
    { id: 3, bestelling_id: 8, afvulling_id: 51, aantal: 12, uitlevering_ids: [72] },
  ]
  const data = { picks, uitleveringen, afvullingen, afboekingen: [], locaties, batches }

  it('de lots van deze bestelling, terug naar de vrije locatie waar ze vandaan kwamen', () => {
    expect(retourLots(factuur(), data)).toEqual([
      { afvulling_id: 50, batch_id: 9, naam: 'Kadeblond · Fust 20 L · L2601', geleverd: 10, terug: 0, max: 10, locatie_id: 3 },
      { afvulling_id: 51, batch_id: 9, naam: 'Kadeblond · Fles 33 cl · L2601', geleverd: 24, terug: 0, max: 24, locatie_id: 2 },
    ])
  })

  it('zonder bestelling, zonder vrije locatie of zonder uitleveringen: niets terug te boeken', () => {
    expect(retourLots(factuur({ bestelling_id: undefined }), data)).toEqual([])
    expect(retourLots(factuur(), { ...data, locaties: [locaties[0]] })).toEqual([])
    expect(retourLots(factuur(), { ...data, picks: [] })).toEqual([])
  })

  it('geleverd uit de AGP (export): terug naar de eerste vrije locatie, nooit de AGP in', () => {
    const uitAgp = uitleveringen.map(u => (u.id === 70 ? { ...u, bron_locatie_id: 1 } : u))
    expect(retourLots(factuur(), { ...data, uitleveringen: uitAgp })[0].locatie_id).toBe(2)
  })

  it('boekt het bier bij: de voorraad op die locatie gaat omhoog, zonder accijns', () => {
    const lots = retourLots(factuur(), data)
    const r = bouwRetourBoekingen([{ afvulling_id: 50, aantal: 2 }, { afvulling_id: 51, aantal: 99 }, { afvulling_id: 99, aantal: 1 }], lots,
      { eersteId: 900, datum: '2026-12-02', nu: '2026-12-02T10:00:00.000Z', referentie: 'C-1', bestellingId: 7, factuurId: 100, opmerking: 'Retour C-1' })
    expect(r.stuks).toBe(2 + 24)
    expect(r.afboekingen).toEqual([
      { id: 900, afvulling_id: 50, batch_id: 9, datum: '2026-12-02', aantal: -2, reden: 'overig', opmerking: 'Retour C-1', bron_locatie_id: 3, created_at: '2026-12-02T10:00:00.000Z', retour_bestelling_id: 7, retour_factuur_id: 100 },
      { id: 901, afvulling_id: 51, batch_id: 9, datum: '2026-12-02', aantal: -24, reden: 'overig', opmerking: 'Retour C-1', bron_locatie_id: 2, created_at: '2026-12-02T10:00:00.000Z', retour_bestelling_id: 7, retour_factuur_id: 100 },
    ])
    expect(r.logRegels.map(l => [l.type, l.afvulling_id, l.hoeveelheid, l.referentie])).toEqual([['afboeking', 50, -2, 'C-1'], ['afboeking', 51, -24, 'C-1']])
    // De fusten: 20 naar de koelcel, 10 verkocht → 10; met 2 terug → 12.
    const voor = voorraadPerLocatie(afvullingen[0] as any, locaties as any, uitleveringen as any, verplaatsingen as any, [])
    const na = voorraadPerLocatie(afvullingen[0] as any, locaties as any, uitleveringen as any, verplaatsingen as any, r.afboekingen as any)
    expect([voor[3], na[3]]).toEqual([10, 12])
    expect(na[1]).toBe(voor[1])
  })

  it('wat al terug is, kan niet nog een keer', () => {
    const lots = retourLots(factuur(), data)
    const eerste = bouwRetourBoekingen([{ afvulling_id: 50, aantal: 4 }], lots,
      { eersteId: 900, datum: '2026-12-02', nu: '', referentie: 'C-1', bestellingId: 7, factuurId: 100, opmerking: 'x' })
    const daarna = retourLots(factuur(), { ...data, afboekingen: eerste.afboekingen })
    expect(daarna.find(l => l.afvulling_id === 50)).toMatchObject({ geleverd: 10, terug: 4, max: 6 })
    expect(bouwRetourBoekingen([{ afvulling_id: 50, aantal: 9 }], daarna,
      { eersteId: 910, datum: '2026-12-03', nu: '', referentie: 'C-2', bestellingId: 7, factuurId: 100, opmerking: 'x' }).afboekingen[0].aantal).toBe(-6)
  })
})

describe('de creditnota voor de rest (annuleren na een retour)', () => {
  it('zonder eerdere creditnota: de hele factuur', () => {
    const f = factuur()
    const c = bouwRestCreditnota(f, [f], doc(200, 'C-1'))!
    expect(c.bruto_cent).toBe(-67468)
    expect(c.deel_credit).toBeUndefined()
  })
  it('na een deelcreditnota alleen wat er nog staat: samen precies de factuur', () => {
    const f = factuur()
    const deel = bouwDeelCreditnota(f, [{ index: 0, aantal: 2 }, { index: 1, aantal: 7 }], [f], doc(200, 'C-1'))!
    const rest = bouwRestCreditnota(f, [f, deel], doc(201, 'C-2'))!
    expect(rest.regels.map((r: any) => r.hoeveelheid)).toEqual([-8, -17, -1])
    expect(deel.bruto_cent + rest.bruto_cent).toBe(-67468)
    expect(rest.deel_credit).toBeUndefined()
    expect(factuurVolledigGecrediteerd(f, [f, deel, rest])).toBe(true)
    // Daarna is er niets meer.
    expect(bouwRestCreditnota(f, [f, deel, rest], doc(202, 'C-3'))).toBeNull()
  })
  it('een open factuur waar al iets van gecrediteerd is: de retour crediteert alleen de rest', () => {
    const f = factuur()
    const deel = bouwDeelCreditnota(f, [{ index: 0, aantal: 2 }], [f], doc(200, 'C-1'))!
    const weerOpen = { ...f, status: 'open', betaald_datum: undefined }
    const r = bouwRetour(weerOpen, [{ index: 0, aantal: 1 }], [weerOpen, deel], { datum: '2026-12-02', credit: { id: 201, nummer: 'C-2' }, vervangend: { id: 300, nummer: 'F-9' } })!
    expect(r.creditnota.bruto_cent).toBe(-(67468 - 12100))
    // Wat de klant houdt: 7 fusten, 24 flessen en de verzendkosten.
    expect(r.vervangend.regels.map((x: any) => x.hoeveelheid)).toEqual([7, 24, 1])
    expect(f.bruto_cent + deel.bruto_cent + r.creditnota.bruto_cent + r.vervangend.bruto_cent).toBe(r.vervangend.bruto_cent)
  })
})

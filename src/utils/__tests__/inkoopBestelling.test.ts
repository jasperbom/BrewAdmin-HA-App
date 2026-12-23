import { describe, it, expect } from 'vitest'
import {
  nogVerwacht, zelfdeArtikel, onderwegVoor, tekortenMetBestellingen, materiaalTekorten, bestelFout, bouwBestelling,
  sluitBestelling, verwerkOntvangst, ontvangstUitInkoop, leveringenTeLaat, openBestellingen, laatsteLeverancier,
  type InkoopBestelling,
} from '../inkoopBestelling'
import type { VoorraadVergelijking } from '../calculations'

const b = (o: Partial<InkoopBestelling>): InkoopBestelling => ({
  id: 1, soort: 'ingredient', naam: 'Pilsmout', hoeveelheid: 25, eenheid: 'kg', besteld_op: '2026-12-01', status: 'open', ...o,
})

describe('wat er nog moet komen', () => {
  it('besteld min ontvangen, alleen zolang de regel open is', () => {
    expect(nogVerwacht(b({}))).toBe(25)
    expect(nogVerwacht(b({ ontvangen: 10 }))).toBe(15)
    expect(nogVerwacht(b({ ontvangen: 30 }))).toBe(0)
    expect(nogVerwacht(b({ status: 'ontvangen' }))).toBe(0)
    expect(nogVerwacht(b({ status: 'vervallen' }))).toBe(0)
    expect(nogVerwacht(b({ hoeveelheid: 0.3, ontvangen: 0.1 }))).toBe(0.2)
  })

  it('hetzelfde artikel: op id als beide die hebben, anders op naam', () => {
    expect(zelfdeArtikel(b({ ingredient_id: 4 }), { soort: 'ingredient', ingredient_id: 4, naam: 'Iets anders' })).toBe(true)
    expect(zelfdeArtikel(b({ ingredient_id: 4 }), { soort: 'ingredient', ingredient_id: 5, naam: 'Pilsmout' })).toBe(false)
    expect(zelfdeArtikel(b({}), { soort: 'ingredient', ingredient_id: 5, naam: ' pilsmout ' })).toBe(true)
    expect(zelfdeArtikel(b({ ingredient_id: 4 }), { soort: 'onderdeel', onderdeel_id: 4 })).toBe(false)
    expect(zelfdeArtikel(b({ naam: '' }), { soort: 'ingredient', naam: '' })).toBe(false)
  })

  it('telt de open regels op in de gevraagde eenheid, met de eerste datum', () => {
    const lijst = [
      b({ id: 1, ingredient_id: 4, hoeveelheid: 25, verwacht_op: '2026-12-12' }),
      b({ id: 2, ingredient_id: 4, hoeveelheid: 5000, eenheid: 'g', verwacht_op: '2026-12-08', ontvangen: 1000 }),
      b({ id: 3, ingredient_id: 4, hoeveelheid: 10, status: 'ontvangen' }),
      b({ id: 4, ingredient_id: 9, hoeveelheid: 10 }),
      b({ id: 5, ingredient_id: 4, hoeveelheid: 2, eenheid: 'stuks' }),     // niet om te rekenen: telt niet
    ]
    const o = onderwegVoor(lijst, { soort: 'ingredient', ingredient_id: 4 }, 'kg')
    expect(o.hoeveelheid).toBe(29)
    expect(o.verwacht_op).toBe('2026-12-08')
    expect(o.regels.map(r => r.id)).toEqual([1, 2])
    expect(onderwegVoor(lijst, { soort: 'ingredient', ingredient_id: 4 }, 'g').hoeveelheid).toBe(29000)
    expect(onderwegVoor([], { soort: 'ingredient', ingredient_id: 4 }, 'kg')).toEqual({ hoeveelheid: 0, verwacht_op: '', regels: [] })
  })
})

describe('tekorten met wat er besteld is', () => {
  const v = (o: Partial<VoorraadVergelijking>): VoorraadVergelijking => ({
    naam: 'Pilsmout', eenheid: 'kg', categorie: 'mout', nodig: 100, opVoorraad: 60, opVoorraadEenheid: 'kg', tekort: 40, ingredient_id: 4, ...o,
  })
  it('een bestelling haalt het van "nog te bestellen" af, nooit onder nul', () => {
    const [rij] = tekortenMetBestellingen([v({})], [b({ ingredient_id: 4, hoeveelheid: 25, verwacht_op: '2026-12-12' })])
    expect(rij).toMatchObject({ tekort: 40, onderweg: 25, verwacht_op: '2026-12-12', nogBestellen: 15 })
    const [ruim] = tekortenMetBestellingen([v({})], [b({ ingredient_id: 4, hoeveelheid: 100 })])
    expect(ruim.nogBestellen).toBe(0)
  })
  it('een tekort in gram telt een bestelling in kilo mee', () => {
    const [hop] = tekortenMetBestellingen([v({ naam: 'Saaz', eenheid: 'g', tekort: 300, ingredient_id: 7 })],
      [b({ naam: 'Saaz', ingredient_id: 7, hoeveelheid: 0.25, eenheid: 'kg' })])
    expect(hop).toMatchObject({ onderweg: 250, nogBestellen: 50 })
  })
  it('zonder ingrediënt-id op naam', () => {
    const [rij] = tekortenMetBestellingen([v({ ingredient_id: undefined })], [b({ hoeveelheid: 10 })])
    expect(rij.onderweg).toBe(10)
  })
})

describe('verpakkingsmateriaal voor wat eraan komt', () => {
  const verpakkingen = [
    { id: 1, naam: 'Fles 33 cl', onderdelen: [{ onderdeel_id: 10, aantal_per_stuk: 1 }, { onderdeel_id: 11, aantal_per_stuk: 1 }, { onderdeel_id: 12, aantal_per_stuk: 1 / 24 }] },
    { id: 2, naam: 'Fust 20 L', onderdelen: [{ onderdeel_id: 13, aantal_per_stuk: 1 }] },
  ]
  const onderdelen = [
    { id: 10, naam: 'Fles 33 cl bruin', voorraad: 1000 },
    { id: 11, naam: 'Kroonkurk', voorraad: 5000 },
    { id: 12, naam: 'Doos 24', voorraad: 10 },
    { id: 13, naam: 'Fustdop', voorraad: 50 },
  ]
  const verwacht = [
    { batchId: 1, stuksPerVerpakking: [{ verpakkingId: 1, stuks: 900 }, { verpakkingId: 2, stuks: 4 }] },
    { batchId: 2, stuksPerVerpakking: [{ verpakkingId: 1, stuks: 600 }] },
    { batchId: 1, stuksPerVerpakking: [{ verpakkingId: 1, stuks: 900 }] },     // dezelfde batch via een tweede product: telt één keer
  ]

  it('telt de onderdelen per verpakking op en toont alleen wat tekortkomt', () => {
    const t = materiaalTekorten(verwacht, verpakkingen, onderdelen, [])
    expect(t.map(x => [x.naam, x.nodig, x.opVoorraad, x.tekort, x.batches])).toEqual([
      ['Fles 33 cl bruin', 1500, 1000, 500, 2],
      ['Doos 24', 63, 10, 53, 2],             // 1500 / 24 = 62,5 → 63 dozen
    ])
  })
  it('wat er besteld is gaat eraf', () => {
    const t = materiaalTekorten(verwacht, verpakkingen, onderdelen,
      [b({ id: 8, soort: 'onderdeel', onderdeel_id: 10, naam: 'Fles 33 cl bruin', hoeveelheid: 400, eenheid: 'stuks', verwacht_op: '2026-12-15' })])
    expect(t.find(x => x.onderdeel_id === 10)).toMatchObject({ tekort: 500, onderweg: 400, nogBestellen: 100, verwacht_op: '2026-12-15' })
  })
  it('een verpakking zonder onderdelen of een onbekend onderdeel telt niet', () => {
    expect(materiaalTekorten([{ batchId: 1, stuksPerVerpakking: [{ verpakkingId: 9, stuks: 100 }] }], verpakkingen, onderdelen, [])).toEqual([])
    expect(materiaalTekorten(verwacht, [{ id: 1, onderdelen: [{ onderdeel_id: 99, aantal_per_stuk: 1 }] }], onderdelen, [])).toEqual([])
    expect(materiaalTekorten(null, null, null, null)).toEqual([])
  })
})

describe('vastleggen', () => {
  const invoer = { soort: 'ingredient' as const, ingredient_id: 4, naam: 'Pilsmout', hoeveelheid: '25,5', eenheid: 'kg', leverancier: ' Mouterij ', besteld_op: '2026-12-01', verwacht_op: '2026-12-10', door: 'jan' }
  it('zegt wat er ontbreekt', () => {
    expect(bestelFout(invoer)).toBeNull()
    expect(bestelFout({ ...invoer, naam: ' ' })).toBe('ibst_fout_naam')
    expect(bestelFout({ ...invoer, hoeveelheid: '0' })).toBe('ibst_fout_hoeveelheid')
    expect(bestelFout({ ...invoer, hoeveelheid: 'veel' })).toBe('ibst_fout_hoeveelheid')
    expect(bestelFout({ ...invoer, besteld_op: '' })).toBe('ibst_fout_datum')
    expect(bestelFout({ ...invoer, verwacht_op: '10-12-2026' })).toBe('ibst_fout_datum')
    expect(bestelFout({ ...invoer, verwacht_op: '2026-11-30' })).toBe('ibst_fout_verwacht')
    expect(bestelFout({ ...invoer, verwacht_op: '' })).toBeNull()
  })
  it('bouwt de regel', () => {
    expect(bouwBestelling(invoer, 7)).toEqual({
      id: 7, soort: 'ingredient', ingredient_id: 4, naam: 'Pilsmout', hoeveelheid: 25.5, eenheid: 'kg',
      leverancier: 'Mouterij', besteld_op: '2026-12-01', verwacht_op: '2026-12-10', status: 'open', door: 'jan',
    })
    const od = bouwBestelling({ soort: 'onderdeel', onderdeel_id: 10, ingredient_id: 4, naam: 'Fles', hoeveelheid: 400, eenheid: 'stuks', besteld_op: '2026-12-01' }, 8)
    expect(od).toEqual({ id: 8, soort: 'onderdeel', onderdeel_id: 10, naam: 'Fles', hoeveelheid: 400, eenheid: 'stuks', besteld_op: '2026-12-01', status: 'open' })
  })
  it('sluit een regel: binnen of vervallen', () => {
    const lijst = [b({ id: 1 }), b({ id: 2 })]
    expect(sluitBestelling(lijst, 1, 'ontvangen', '2026-12-09')[0]).toMatchObject({ status: 'ontvangen', ontvangen: 25, afgehandeld_op: '2026-12-09' })
    const weg = sluitBestelling(lijst, 2, 'vervallen', '2026-12-09')
    expect(weg[1]).toMatchObject({ status: 'vervallen', afgehandeld_op: '2026-12-09' })
    expect(weg[1].ontvangen).toBeUndefined()
    expect(weg[0]).toBe(lijst[0])
  })
})

describe('een levering verwerken', () => {
  it('sluit de regel als alles binnen is, met de factuur erbij', () => {
    const r = verwerkOntvangst([b({ id: 1, ingredient_id: 4 })],
      [{ soort: 'ingredient', ingredient_id: 4, hoeveelheid: 25, eenheid: 'kg' }], { datum: '2026-12-09', factuurNummer: 'INK-77' })
    expect(r.bestellingen[0]).toMatchObject({ status: 'ontvangen', ontvangen: 25, afgehandeld_op: '2026-12-09', factuur_nummers: ['INK-77'] })
    expect(r).toMatchObject({ geraakt: [1], gesloten: [1] })
  })
  it('een deellevering laat de rest open staan; de tweede levering sluit hem', () => {
    const een = verwerkOntvangst([b({ id: 1, ingredient_id: 4 })],
      [{ soort: 'ingredient', ingredient_id: 4, hoeveelheid: 10, eenheid: 'kg' }], { datum: '2026-12-09', factuurNummer: 'INK-77' })
    expect(een.bestellingen[0]).toMatchObject({ status: 'open', ontvangen: 10 })
    expect(een.gesloten).toEqual([])
    expect(nogVerwacht(een.bestellingen[0])).toBe(15)
    const twee = verwerkOntvangst(een.bestellingen,
      [{ soort: 'ingredient', ingredient_id: 4, hoeveelheid: 15000, eenheid: 'g' }], { datum: '2026-12-11', factuurNummer: ' INK-78 ' })
    expect(twee.bestellingen[0]).toMatchObject({ status: 'ontvangen', ontvangen: 25, factuur_nummers: ['INK-77', 'INK-78'] })
  })
  it('meer dan besteld loopt door naar de volgende regel van dat artikel', () => {
    const r = verwerkOntvangst(
      [b({ id: 1, ingredient_id: 4, hoeveelheid: 25, besteld_op: '2026-11-20' }), b({ id: 2, ingredient_id: 4, hoeveelheid: 25, besteld_op: '2026-12-01' })],
      [{ soort: 'ingredient', ingredient_id: 4, hoeveelheid: 40, eenheid: 'kg' }], { datum: '2026-12-09' })
    expect(r.bestellingen.map(x => [x.id, x.status, x.ontvangen])).toEqual([[1, 'ontvangen', 25], [2, 'open', 15]])
  })
  it('de bestelling bij dezelfde leverancier gaat voor de oudste', () => {
    const lijst = [
      b({ id: 1, ingredient_id: 4, leverancier: 'Mouterij A', besteld_op: '2026-11-20' }),
      b({ id: 2, ingredient_id: 4, leverancier: 'Mouterij B', besteld_op: '2026-12-01' }),
    ]
    const r = verwerkOntvangst(lijst, [{ soort: 'ingredient', ingredient_id: 4, hoeveelheid: 25, eenheid: 'kg' }],
      { datum: '2026-12-09', leverancier: 'mouterij b' })
    expect(r.gesloten).toEqual([2])
    expect(r.bestellingen[0].status).toBe('open')
  })
  it('een ander artikel, een dichte regel of een onverenigbare eenheid blijft staan', () => {
    const lijst = [b({ id: 1, ingredient_id: 4 }), b({ id: 2, ingredient_id: 5, status: 'vervallen' })]
    const r = verwerkOntvangst(lijst, [
      { soort: 'ingredient', ingredient_id: 5, hoeveelheid: 25, eenheid: 'kg' },
      { soort: 'ingredient', ingredient_id: 4, hoeveelheid: 3, eenheid: 'stuks' },
      { soort: 'onderdeel', onderdeel_id: 4, hoeveelheid: 25, eenheid: 'stuks' },
    ], { datum: '2026-12-09' })
    expect(r.geraakt).toEqual([])
    expect(r.bestellingen).toEqual(lijst)
  })
  it('een nieuw ingrediënt (nog zonder id) vindt de bestelling op naam', () => {
    const r = verwerkOntvangst([b({ id: 1, naam: 'Nieuwe hop', eenheid: 'g', hoeveelheid: 500 })],
      [{ soort: 'ingredient', ingredient_id: null, naam: 'nieuwe hop', hoeveelheid: 500, eenheid: 'g' }], { datum: '2026-12-09' })
    expect(r.gesloten).toEqual([1])
  })
  it('leest de regels van het inkoopformulier', () => {
    expect(ontvangstUitInkoop(
      [{ ing_id: 4, qty: 25, eenh: 'kg' }, { nieuw: 'Nieuwe hop', eenh: 'g', lots: [{ qty: 200 }, { qty: 300 }] }, { ing_id: 6, qty: 0, eenh: 'kg' }],
      [{ od_id: 10, aantal: 400 }, { _naam: 'Doos 24', aantal: '12' }, { od_id: 11, aantal: 0 }],
    )).toEqual([
      { soort: 'ingredient', ingredient_id: 4, naam: '', hoeveelheid: 25, eenheid: 'kg' },
      { soort: 'ingredient', ingredient_id: null, naam: 'Nieuwe hop', hoeveelheid: 500, eenheid: 'g' },
      { soort: 'onderdeel', onderdeel_id: 10, naam: '', hoeveelheid: 400, eenheid: 'stuks' },
      { soort: 'onderdeel', onderdeel_id: null, naam: 'Doos 24', hoeveelheid: 12, eenheid: 'stuks' },
    ])
  })
})

describe('aandacht en weergave', () => {
  const lijst = [
    b({ id: 1, verwacht_op: '2026-12-01' }),
    b({ id: 2, verwacht_op: '2026-11-25' }),
    b({ id: 3, verwacht_op: '2026-12-02' }),                    // vandaag: nog niet te laat
    b({ id: 4 }),                                               // geen datum
    b({ id: 5, verwacht_op: '2026-11-01', status: 'ontvangen' }),
    b({ id: 6, verwacht_op: '2026-11-01', ontvangen: 25 }),     // alles binnen maar niet gesloten
  ]
  it('te laat = open, datum voorbij, nog iets te verwachten', () => {
    expect(leveringenTeLaat(lijst, '2026-12-02').map(x => x.id)).toEqual([2, 1])
  })
  it('de open lijst: eerst wat het eerst komt, zonder datum achteraan', () => {
    expect(openBestellingen(lijst).map(x => x.id)).toEqual([2, 1, 3, 4])
  })
  it('de leverancier van het nieuwste lot', () => {
    const lots = [
      { ingredient_id: 4, leverancier: 'Oud', aankoop_datum: '2026-01-01' },
      { ingredient_id: 4, leverancier: 'Nieuw', aankoop_datum: '2026-11-01' },
      { ingredient_id: 5, leverancier: 'Ander', aankoop_datum: '2026-12-01' },
    ]
    expect(laatsteLeverancier(4, lots)).toBe('Nieuw')
    expect(laatsteLeverancier(9, lots)).toBe('')
    expect(laatsteLeverancier(null, lots)).toBe('')
  })
})

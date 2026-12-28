import { describe, it, expect } from 'vitest'
import { brouwKosten } from '../brouwKosten'
import {
  accijnsCalc, tariefVoorDatum, accijnsMaandGesloten, berekenWinstVerlies,
  voorraadPerLocatie, ouderdomsAnalyse, berekenBatchKostprijs,
  berekenProductKostprijs, berekenCogs, telThtAlerts, thtAlertLots, laatsteOpenAccijnsMaand,
  openAccijnsMaanden, telOpenAccijnsMaanden,
  productIdsVoorBatch, batchHoortBijProduct, vrijeTanksMetStatus, batchesBuitenTanks,
  tankBezetter, tankReserveringen, tankClaimCheck, isTankBezetStatus,
  markTankVuilBijVertrek, markTankVuilBijVerwijderen,
  registreerTankReiniging, laatsteTankReiniging,
  berekenVoorcalcVoorAfvulling, agpValueAt, agpOverzicht, berekenAccijnsImpact,
  lotKostenVoorRegel, batchRegelKosten, accijnsVoorKostprijs,
  abvVoorAccijns, accijnsVoorLiters, heeftOudMinimum, metJuistMinimum,
  abvBalling, schatABV, vasteKostenVoorBatch, tankAccijnsWaarde,
} from '../calculations'

describe('accijnsCalc', () => {
  it('neemt het maximum van ABV- en basistarief', () => {
    // 100 L à 6% ABV: 1 hl × 6 × 7,51 = 45,06 > 1 hl × 26,13
    expect(accijnsCalc(100, 6)).toBeCloseTo(45.06, 2)
    // Laag alcohol: basistarief wint (1 hl × 26,13 > 1 × 2 × 7,51)
    expect(accijnsCalc(100, 2)).toBeCloseTo(26.13, 2)
  })
  // Voorbeelden uit de Tarievenlijst accijns van 1 januari 2027 (verlaagd tarief).
  it('geeft de voorbeelden uit de tarievenlijst van 2027', () => {
    expect(accijnsCalc(35000, 5, 7.71, 26.13)).toBeCloseTo(13492.50, 2)
    expect(accijnsCalc(10000, 7, 7.71, 26.13)).toBeCloseTo(5397, 2)
    expect(accijnsCalc(10000, 2.5, 7.71, 26.13)).toBeCloseTo(2613, 2)
    // Tot en met 3,3% het minimum, daarboven het tarief per procent.
    expect(accijnsCalc(100, 3.3, 7.71, 26.13)).toBeCloseTo(26.13, 4)
    expect(accijnsCalc(100, 3.4, 7.71, 26.13)).toBeCloseTo(3.4 * 7.71, 4)
  })
  it('rekent met het alcoholpercentage naar beneden op één decimaal', () => {
    expect(accijnsCalc(100, 6.27, 7.71, 26.13)).toBeCloseTo(6.2 * 7.71, 6)
    expect(accijnsCalc(100, 6.27, 7.71, 26.13, null, undefined, {onafgerond: true})).toBeCloseTo(6.27 * 7.71, 6)
  })
  it('geeft een eigen formule het onafgeronde percentage', () => {
    const inst: any = {customFormulaEnabled: true, customFormula: 'hl * abv * r1'}
    expect(accijnsCalc(100, 6.27, 10, 0, inst)).toBeCloseTo(62.7, 6)
  })
  it('betrekt het Plato-tarief wanneer ingesteld', () => {
    const inst: any = {tarief_per_hl_plato: 4}
    // 1 hl × 15°P × 4 = 60 > ABV- en basisvariant
    expect(accijnsCalc(100, 6, 7.51, 24.17, inst, 15)).toBeCloseTo(60, 2)
  })
})

describe('abvVoorAccijns', () => {
  it('rondt af naar beneden, zonder een heel tiende te verliezen', () => {
    expect([6.27, 6.29, 6.2, 5.99999999, 0, undefined].map(abvVoorAccijns)).toEqual([6.2, 6.2, 6.2, 6, 0, 0])
    // Elk percentage met één decimaal blijft precies zichzelf.
    for (let i = 0; i <= 200; i++) expect(abvVoorAccijns(i / 10)).toBe(i / 10)
  })
})

describe('oud standaardminimum (24,17)', () => {
  const inst: any = {
    tarief_per_hl_abv: 7.51, tarief_per_hl: 24.17, customFormula: 'x',
    tarieven_historie: [{jaar: 2026, tarief_per_hl_abv: 7.51, tarief_per_hl: 24.17}, {jaar: 2027, tarief_per_hl_abv: 7.71, tarief_per_hl: 26.13}],
  }
  it('herkent het in het algemene tarief en in een jaarregel', () => {
    expect(heeftOudMinimum(inst)).toBe(true)
    expect(heeftOudMinimum({...inst, tarief_per_hl: 26.13})).toBe(true)
    expect(heeftOudMinimum({tarief_per_hl: 25})).toBe(false)
    expect(heeftOudMinimum(null)).toBe(false)
  })
  it('zet alleen dat bedrag goed en laat de rest staan', () => {
    const r = metJuistMinimum(inst)
    expect(heeftOudMinimum(r)).toBe(false)
    expect(r).toMatchObject({tarief_per_hl_abv: 7.51, tarief_per_hl: 26.13, customFormula: 'x'})
    expect(r.tarieven_historie!.map(x => [x.jaar, x.tarief_per_hl_abv, x.tarief_per_hl])).toEqual([[2026, 7.51, 26.13], [2027, 7.71, 26.13]])
    expect(metJuistMinimum({tarief_per_hl: 25})).toEqual({tarief_per_hl: 25})
    expect(inst.tarief_per_hl).toBe(24.17)
  })
})

describe('tariefVoorDatum', () => {
  const inst: any = {
    tarief_per_hl_abv: 8, tarief_per_hl: 25,
    tarieven_historie: [{jaar: 2024, tarief_per_hl_abv: 7, tarief_per_hl: 23}],
  }
  it('gebruikt de jaarhistorie wanneer aanwezig', () => {
    expect(tariefVoorDatum(inst, '2024-06-01')).toMatchObject({r1: 7, r2: 23})
  })
  it('valt terug op het root-tarief zonder jaar-entry of datum', () => {
    expect(tariefVoorDatum(inst, '2026-06-01')).toMatchObject({r1: 8, r2: 25})
    expect(tariefVoorDatum(inst, null)).toMatchObject({r1: 8, r2: 25})
    expect(tariefVoorDatum(null, '2026-06-01')).toMatchObject({r1: 7.51, r2: 26.13})
  })
  it('laat een jaartarief vanaf 2027 doorlopen tot het volgende jaar in de lijst', () => {
    const door: any = {...inst, tarieven_historie: [
      {jaar: 2030, tarief_per_hl_abv: 9, tarief_per_hl: 27},
      {jaar: 2027, tarief_per_hl_abv: 7.71, tarief_per_hl: 26.13},
      {jaar: 2024, tarief_per_hl_abv: 7, tarief_per_hl: 23},
    ]}
    expect(['2026-12-31', '2027-01-01', '2028-06-01', '2029-12-31', '2030-01-01', '2035-01-01'].map(d => tariefVoorDatum(door, d).r1))
      .toEqual([8, 7.71, 7.71, 7.71, 9, 9])
    expect(tariefVoorDatum(door, '2028-06-01').entry?.jaar).toBe(2027)
  })
  it('laat een regel van vóór 2027 alleen voor dat jaar gelden', () => {
    const oud: any = {...inst, tarieven_historie: [{jaar: 2026, tarief_per_hl_abv: 7, tarief_per_hl: 23}]}
    expect(tariefVoorDatum(oud, '2026-06-01').r1).toBe(7)
    expect(tariefVoorDatum(oud, '2027-06-01')).toMatchObject({r1: 8, r2: 25})
  })
})

describe('accijnsVoorLiters', () => {
  const inst: any = {tarief_per_hl_abv: 7.51, tarief_per_hl: 26.13, tarieven_historie: [{jaar: 2027, tarief_per_hl_abv: 7.71, tarief_per_hl: 26.13}]}
  it('geeft het bedrag met de grondslag voor het record', () => {
    const r = accijnsVoorLiters(33, 6.27, 0, inst, '2027-03-01')
    expect(r.bedrag).toBeCloseTo(0.33 * 6.2 * 7.71, 8)
    expect(r.grondslag.abv_accijns).toBe(6.2)
    expect(r.grondslag.accijns_per_hl).toBeCloseTo(6.2 * 7.71, 8)
  })
  it('legt bij een eigen formule geen grondslag vast', () => {
    const r = accijnsVoorLiters(33, 6.27, 0, {...inst, customFormulaEnabled: true, customFormula: 'liter * 2'}, '2027-03-01')
    expect(r).toEqual({bedrag: 66, grondslag: {}})
  })
})

describe('berekenVoorcalcVoorAfvulling — tarief van de afvuldatum', () => {
  const inst: any = {
    tarief_per_hl_abv: 8, tarief_per_hl: 0,
    tarieven_historie: [
      {jaar: 2026, tarief_per_hl_abv: 10, tarief_per_hl: 0},
      {jaar: 2027, tarief_per_hl_abv: 20, tarief_per_hl: 0},
    ],
  }
  const afv = {inhoud_per_eenheid: 0.5, hoeveelheid: 100, aantal: 100}
  const batch = {ABV: 6, platogehalte: 0}

  // De voorcalculatie is de beste schatting op het moment van afvullen, dus
  // hoort hij op het tarief van de afvuldatum te staan.
  it('gebruikt het jaartarief van de afvuldatum', () => {
    const r = berekenVoorcalcVoorAfvulling(afv, batch, inst, '2027-02-01')
    expect(r.perEenheid).toBeCloseTo(0.005 * 6 * 20, 6)
    expect(r.totaal).toBeCloseTo(0.005 * 6 * 20 * 100, 6)
    expect(r.snapshot).toMatchObject({r1: 20, abv: 6})
  })

  it('gebruikt een ander jaartarief bij een afvulling in een ander jaar', () => {
    expect(berekenVoorcalcVoorAfvulling(afv, batch, inst, '2026-12-20').perEenheid)
      .toBeCloseTo(0.005 * 6 * 10, 6)
  })

  it('valt zonder datum terug op het hoofdtarief', () => {
    expect(berekenVoorcalcVoorAfvulling(afv, batch, inst).perEenheid).toBeCloseTo(0.005 * 6 * 8, 6)
  })
})

describe('AGP-waardering — tarief van de peildatum, niet van de brouwdatum', () => {
  const inst: any = {
    tarief_per_hl_abv: 8, tarief_per_hl: 0,
    tarieven_historie: [
      {jaar: 2026, tarief_per_hl_abv: 10, tarief_per_hl: 0},
      {jaar: 2027, tarief_per_hl_abv: 20, tarief_per_hl: 0},
    ],
  }
  const batches = [{id: 1, naam: 'Blond', status: 'Afgevuld', ABV: 6, datum: '2026-11-01', liter_vergist: 100}]
  const afvullingen: any = [{id: 10, batch_id: 1, aantal: 200, hoeveelheid: 200, inhoud_per_eenheid: 0.5, datum: '2026-11-05'}]
  const locaties: any = [{id: 1, naam: 'AGP', is_agp: true}, {id: 2, naam: 'Depot'}]

  it('waardeert de voorraad op peildatum D tegen het tarief van D', () => {
    // 200 × 0,5 L = 100 L = 1 hl × 6% ABV
    expect(agpValueAt('2026-12-01', batches, afvullingen, [], [], [], locaties, inst).verpakt)
      .toBeCloseTo(1 * 6 * 10, 4)
    expect(agpValueAt('2027-01-05', batches, afvullingen, [], [], [], locaties, inst).verpakt)
      .toBeCloseTo(1 * 6 * 20, 4)
  })

  it('waardeert de AGP-tegels tegen het tarief van vandaag', () => {
    const jaarNu = new Date().getFullYear()
    const instNu: any = {
      tarief_per_hl_abv: 8, tarief_per_hl: 0,
      tarieven_historie: [
        {jaar: jaarNu, tarief_per_hl_abv: 30, tarief_per_hl: 0},
        {jaar: 2026, tarief_per_hl_abv: 10, tarief_per_hl: 0},
      ],
    }
    const ovz = agpOverzicht(batches, afvullingen, [], [], [], locaties, instNu)
    expect(ovz.totaal_accijns_agp).toBeCloseTo(1 * 6 * 30, 4)
  })
})

describe('berekenAccijnsImpact — uitslagen in het jaar, niet batches', () => {
  const inst: any = {tarief_per_hl_abv: 10, tarief_per_hl: 0}
  const nieuw = {tarief_per_hl_abv: 15, tarief_per_hl: 0}
  const batches = [
    {id: 1, naam: 'Blond', batch_nummer: '2431', ABV: 6, platogehalte: 0, datum: '2026-11-01'},
  ]
  // Batch is in 2026 gebrouwen; de uitslagen vallen in 2026 én 2027.
  const acc = [
    {id: 100, batch_id: 1, datum: '2026-12-10', liter: 100, abv: 6, accijns: 60, bron: 'uitlevering'},
    {id: 101, batch_id: 1, datum: '2027-02-10', liter: 50, abv: 6, accijns: 30, bron: 'verplaatsing'},
    {id: 102, batch_id: 1, datum: '2027-03-05', liter: 20, abv: 6, accijns: 12, bron: 'afboeking'},
  ]

  it('neemt de uitslagen van het gekozen jaar, ongeacht het brouwjaar', () => {
    const r = berekenAccijnsImpact(acc, batches, inst, 2027, nieuw)
    expect(r.rijen.map(x => x.record_id)).toEqual([101, 102])
    // 50 L = 0,5 hl × 6 × 15 = 45 (was 30); 20 L = 0,2 hl × 6 × 15 = 18 (was 12)
    expect(r.totaalOud).toBeCloseTo(42, 4)
    expect(r.totaalNieuw).toBeCloseTo(63, 4)
    expect(r.totaalVerschil).toBeCloseTo(21, 4)
  })

  it('een batch uit 2026 met alleen uitslagen in 2027 telt niet mee in 2026', () => {
    const r = berekenAccijnsImpact(acc, batches, inst, 2026, nieuw)
    expect(r.rijen.map(x => x.record_id)).toEqual([100])
    expect(r.totaalVerschil).toBeCloseTo(1 * 6 * 15 - 60, 4)
  })

  it('vergelijkt tegen het geboekte bedrag, niet tegen een herberekening', () => {
    // Een record met een afwijkend (handmatig/legacy) bedrag blijft "oud".
    const afwijkend = [{id: 200, batch_id: 1, datum: '2027-04-01', liter: 100, abv: 6, accijns: 999, bron: 'uitlevering'}]
    const r = berekenAccijnsImpact(afwijkend, batches, inst, 2027, nieuw)
    expect(r.rijen[0].oudAccijns).toBe(999)
    expect(r.rijen[0].nieuwAccijns).toBeCloseTo(1 * 6 * 15, 4)
  })

  it('splitst het verschil in al aangegeven en nog open maanden', () => {
    const aangiftes = [{maand: '2027-02', status: 'ingediend'}]
    const r = berekenAccijnsImpact(acc, batches, inst, 2027, nieuw, aangiftes)
    expect(r.rijen.find(x => x.record_id === 101)!.aangegeven).toBe(true)
    expect(r.rijen.find(x => x.record_id === 102)!.aangegeven).toBe(false)
    expect(r.verschilAangegeven).toBeCloseTo(15, 4)   // 45 − 30
    expect(r.verschilOpen).toBeCloseTo(6, 4)          // 18 − 12
  })

  it('gebruikt het Plato-gehalte uit de batch, dat niet op het record staat', () => {
    const platoBatch = [{id: 2, naam: 'Tripel', ABV: 1, platogehalte: 20, datum: '2026-01-01'}]
    const rec = [{id: 300, batch_id: 2, datum: '2027-05-01', liter: 100, abv: 1, accijns: 10, bron: 'uitlevering'}]
    const r = berekenAccijnsImpact(rec, platoBatch, inst, 2027, {...nieuw, tarief_per_hl_plato: 2})
    // Plato wint: 1 hl × 20 Plato × 2 = 40 (ABV-tarief zou 1 × 1 × 15 = 15 zijn)
    expect(r.rijen[0].plato).toBe(20)
    expect(r.rijen[0].nieuwAccijns).toBeCloseTo(40, 4)
  })

  // Hetzelfde tarief voorstellen mag nooit een verschil geven, ook niet door de
  // afronding die er bij oude boekingen nog niet was.
  it('laat alleen het verschil in tarief zien, niet dat van de afronding', () => {
    const recs = [
      {id: 1, batch_id: 1, datum: '2027-01-05', liter: 100, abv: 6.27, accijns: 6.27 * 10},
      {id: 2, batch_id: 1, datum: '2027-01-06', liter: 100, abv: 6.27, abv_accijns: 6.2, accijns_per_hl: 62, accijns: 6.2 * 10},
    ]
    expect(berekenAccijnsImpact(recs, batches, inst, 2027, {tarief_per_hl_abv: 10, tarief_per_hl: 0}).rijen.map(x => Math.abs(x.verschil) < 1e-9))
      .toEqual([true, true])
  })

  it('slaat records zonder liters over en sorteert op datum', () => {
    const rommel = [
      {id: 1, batch_id: 1, datum: '2027-06-01', liter: 0, accijns: 0},
      {id: 2, batch_id: 1, datum: '2027-01-01', liter: 10, abv: 6, accijns: 6},
    ]
    const r = berekenAccijnsImpact(rommel, batches, inst, 2027, nieuw)
    expect(r.rijen.map(x => x.record_id)).toEqual([2])
  })
})

describe('accijnsMaandGesloten', () => {
  const aangiftes = [{maand: '2026-05', status: 'ingediend'}, {maand: '2026-04', status: 'berekend'}]
  it('sluit alleen ingediende/betaalde maanden', () => {
    expect(accijnsMaandGesloten('2026-05-10', aangiftes)).toBe(true)
    expect(accijnsMaandGesloten('2026-04-10', aangiftes)).toBe(false)
    expect(accijnsMaandGesloten('2026-06-10', aangiftes)).toBe(false)
  })
})

describe('berekenWinstVerlies (live-variant)', () => {
  it('telt omzet, kostensoorten en accijns binnen de periode', () => {
    const wv = berekenWinstVerlies(
      [{datum: '2026-06-10', netto: 48}, {datum: '2026-01-01', netto: 99}],
      [{datum: '2026-06-05', regels: [
        {type: 'ingredient', netto: 50}, {type: 'verpakking', netto: 20}, {netto: 5, kostensoort: 'Energie'},
      ]}],
      [{datum: '2026-06-20', totaal_accijns: 3}],
      '2026-06-01', '2026-06-30',
    )
    expect(wv.omzet).toBe(48)
    expect(wv.inkoopPerKostensoort).toEqual({Grondstoffen: 50, Verpakkingsmateriaal: 20, Energie: 5})
    expect(wv.brutowinst).toBe(-22)
    expect(wv.nettowinst).toBe(48 - 75 - 3)
  })
})

describe('voorraadPerLocatie', () => {
  const locaties: any = [{id: 1, naam: 'AGP', is_agp: true}, {id: 2, naam: 'Opslag'}]
  const afv: any = {id: 11, hoeveelheid: 100}

  it('start op AGP en verwerkt verplaatsing, uitlevering en afboeking', () => {
    const r = voorraadPerLocatie(afv, locaties,
      [{id: 1, batch_id: 1, afvulling_id: 11, aantal: 10} as any],
      [{id: 1, afvulling_id: 11, batch_id: 1, datum: '2026-01-02', aantal: 30, van_locatie_id: 1, naar_locatie_id: 2} as any],
      [{afvulling_id: 11, aantal: 5} as any])
    expect(r[1]).toBe(55)  // 100 − 30 verplaatst − 10 uitgeleverd − 5 afgeboekt
    expect(r[2]).toBe(30)
  })
  it('capt een verplaatsing op de werkelijke bron-voorraad (geen phantom voorraad)', () => {
    const r = voorraadPerLocatie({id: 11, hoeveelheid: 1} as any, locaties, [],
      [{id: 1, afvulling_id: 11, batch_id: 1, datum: '2026-01-02', aantal: 2, van_locatie_id: 1, naar_locatie_id: 2} as any])
    expect(r[1]).toBe(0)
    expect(r[2]).toBe(1)
    expect(Object.values(r).reduce((s, v) => s + v, 0)).toBe(1)
  })
  it('verwerkt bewegingen op datum, niet per soort', () => {
    // 10 afgevuld. Eerst gaan er 8 de deur uit (5 jan), pas daarna worden er 5
    // verplaatst (10 jan) — er liggen er dan nog maar 2, dus er kunnen er maar
    // 2 mee. Werden eerst álle verplaatsingen verwerkt, dan putte die van de
    // 10e uit voorraad die op de 5e al weg was en bleven er 5 op de opslag
    // staan die er nooit zijn geweest.
    const r = voorraadPerLocatie({id: 11, hoeveelheid: 10} as any, locaties,
      [{id: 1, afvulling_id: 11, batch_id: 1, aantal: 8, datum: '2026-01-05', bron_locatie_id: 1} as any],
      [{id: 1, afvulling_id: 11, batch_id: 1, datum: '2026-01-10', aantal: 5, van_locatie_id: 1, naar_locatie_id: 2} as any])
    expect(r[2]).toBe(2)
    expect(r[1]).toBe(0)
    expect(Object.values(r).reduce((s, v) => s + v, 0)).toBe(2)
  })
  it('boekt een afboeking die niet op de AGP past af op de locatie waar het bier staat', () => {
    // Afvulling #117 uit de praktijk: 47 afgevuld, 43 uitgeleverd, 3 naar de
    // Bijkeuken verplaatst en 4 afgeboekt (1 overig + 3 vermis). Die laatste 3
    // stonden in de Bijkeuken, maar een afboeking legt geen locatie vast en
    // ging dus van de AGP af. Die zakte daardoor naar −3 terwijl de Bijkeuken
    // 3 flesjes bleef tonen die er niet meer waren.
    const locs: any = [{id: 1, naam: 'AGP', is_agp: true}, {id: 2, naam: 'Bijkeuken'}]
    const r = voorraadPerLocatie({id: 117, hoeveelheid: 47} as any, locs,
      [{id: 1, afvulling_id: 117, aantal: 43, datum: '2026-06-01', bron_locatie_id: 1} as any],
      [{id: 1, afvulling_id: 117, batch_id: 1, datum: '2026-06-15', aantal: 3, van_locatie_id: 1, naar_locatie_id: 2} as any],
      [{afvulling_id: 117, aantal: 1, datum: '2026-07-14'} as any,
       {afvulling_id: 117, aantal: 3, datum: '2026-09-12'} as any])
    expect(r[1]).toBe(0)
    expect(r[2]).toBe(0)
    // 47 − 43 − 4 = 0: de optelling over alle locaties sluit weer aan op de boeken.
    expect(Object.values(r).reduce((s, v) => s + v, 0)).toBe(0)
  })
  it('boekt een afboeking mét locatie precies daar af, zonder doorschuiven', () => {
    // Nieuwe afboekingen leggen vast waar het bier lag. Dan is er niets meer
    // te raden: de 2 gaan van de bijkeuken af, de AGP blijft ongemoeid.
    const locs: any = [{id: 1, naam: 'AGP', is_agp: true}, {id: 2, naam: 'Bijkeuken'}]
    const r = voorraadPerLocatie({id: 5, hoeveelheid: 10} as any, locs, [],
      [{id: 1, afvulling_id: 5, batch_id: 1, datum: '2026-02-01', aantal: 4, van_locatie_id: 1, naar_locatie_id: 2} as any],
      [{afvulling_id: 5, aantal: 2, datum: '2026-03-01', bron_locatie_id: 2} as any])
    expect(r[1]).toBe(6)
    expect(r[2]).toBe(2)
  })
})

describe('ouderdomsAnalyse (ERP 2.5)', () => {
  const vandaag = '2026-07-16'
  it('bucket per relatie, creditnota negatief, cent-exact', () => {
    const a = ouderdomsAnalyse([
      {relatie: 'Café Test', bedrag: 58.08, datum: '2026-07-10'},   // 0-30
      {relatie: 'café TEST', bedrag: -10, datum: '2026-07-01'},     // zelfde relatie, credit
      {relatie: 'Bar Alfa', bedrag: 25, datum: '2026-04-20'},       // 61-90
      {relatie: 'Bar Beta', bedrag: 25, datum: '2026-01-01'},       // 90+
    ], vandaag)
    expect(a.rijen).toHaveLength(3)
    expect(a.rijen[0]).toMatchObject({relatie: 'Café Test', b0_30: 48.08, totaal: 48.08})
    expect(a.totalen.b90plus).toBe(25)
    expect(a.totalen.totaal).toBe(98.08)
  })
  it('bucketgrens ligt op precies 30/31 dagen', () => {
    const a = ouderdomsAnalyse([
      {relatie: 'X', bedrag: 1, datum: '2026-06-16'},
      {relatie: 'X', bedrag: 2, datum: '2026-06-15'},
    ], vandaag)
    expect(a.rijen[0].b0_30).toBe(1)
    expect(a.rijen[0].b31_60).toBe(2)
  })
})

describe('batchkostprijs en COGS (ERP 2.6)', () => {
  const batches = [
    {id: 1, product_id: 9, overige_kosten: 60, electra_kosten: 20, water_kosten: 10, schoonmaak_kosten: 10},
    {id: 2, product_id: 9, overige_kosten: 50},  // geen afvullingen
  ]
  const bi = [{batch_id: 1, lot_id: 5, hoeveelheid: 10}]
  const lots = [{id: 5, prijs_per_eenheid: 2}]
  const afvullingen = [
    {id: 11, batch_id: 1, verpakking_type: 'Fles 33', inhoud_per_eenheid: 0.33, hoeveelheid: 100},
    {id: 12, batch_id: 1, verpakking_type: 'Fust 20', inhoud_per_eenheid: 20, hoeveelheid: 1},
  ]

  it('berekenBatchKostprijs: splitst de accijns uit de kostprijs', () => {
    const batch = {id: 501, datum: '2026-03-01', ABV: 8.1, liter_vergist: 400}
    const afv = [{id: 1, batch_id: 501, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 1000}]

    // Zonder uitslag, zonder snapshot en zonder instellingen: accijns telt nul.
    const kaal = berekenBatchKostprijs(batch, [], [], afv, [], [], [])
    expect(kaal.accijns).toBe(0)
    expect(kaal.accijns_bron).toBe('geen')

    // Met de accijnsinstellingen erbij wordt hij alsnog geschat.
    const geschat = berekenBatchKostprijs(batch, [], [], afv, [], [], [], {})
    expect(geschat.accijns).toBeCloseTo(330 * 0.6083, 1)
    expect(geschat.accijns_bron).toBe('geschat')
    expect(geschat.totaal_kosten_excl_accijns).toBe(0)
    expect(geschat.kostprijs_per_liter_excl_accijns).toBe(0)
    expect(geschat.kostprijs_per_liter).toBeCloseTo(0.6083, 3)
  })

  it('berekenBatchKostprijs: geboekte accijns wint van de snapshot en van een schatting', () => {
    const batch = {id: 502, datum: '2026-03-01', ABV: 8.1}
    const afv = [{id: 1, batch_id: 502, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33,
                  hoeveelheid: 1000, voorcalc_accijns_totaal: 150}]
    const metSnapshot = berekenBatchKostprijs(batch, [], [], afv, [], [], [], {})
    expect(metSnapshot.accijns).toBe(150)
    expect(metSnapshot.accijns_bron).toBe('voorcalc')

    const acc = [{batch_id: 502, verpakking_type: 'Fles 33cL', accijns: 175}]
    const metUitslag = berekenBatchKostprijs(batch, [], [], afv, [], [], acc, {})
    expect(metUitslag.accijns).toBe(175)
    expect(metUitslag.accijns_bron).toBe('geboekt')
  })

  it('berekenBatchKostprijs: bij meerdere verpakkingen wint de zwakste bron', () => {
    const batch = {id: 503, datum: '2026-03-01', ABV: 8.1}
    const afv = [
      {id: 1, batch_id: 503, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 900, voorcalc_accijns_totaal: 180},
      {id: 2, batch_id: 503, verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 5},
    ]
    const uit = berekenBatchKostprijs(batch, [], [], afv, [], [], [], {})
    expect(uit.accijns_bron).toBe('geschat')
    expect(uit.accijns).toBeCloseTo(180 + 100 * 0.6083, 1)
  })

  it('berekenBatchKostprijs: schat niets zonder ABV en zonder Plato', () => {
    const batch = {id: 504, datum: '2026-03-01'}
    const afv = [{id: 1, batch_id: 504, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 1000}]
    const uit = berekenBatchKostprijs(batch, [], [], afv, [], [], [], {})
    expect(uit.accijns).toBe(0)
    expect(uit.accijns_bron).toBe('geen')
  })

  it('berekenBatchKostprijs: kosten en liters van één batch', () => {
    const bk = berekenBatchKostprijs(batches[0], bi, lots, afvullingen, [], [], [])
    expect(bk.totaal_kosten).toBe(120)   // 100 utility + 10 × €2 ingrediënt
    expect(bk.totaal_liter).toBeCloseTo(53, 9)
    expect(bk.kostprijs_per_liter).toBeCloseTo(120 / 53, 9)
  })
  it('berekenProductKostprijs: batches zonder afvullingen tellen niet mee (refactor-pariteit)', () => {
    const pk = berekenProductKostprijs(9, batches, bi, lots, afvullingen, [], [], [])
    expect(pk.kostprijs_per_liter).toBeCloseTo(120 / 53, 9)
  })
  it('splitst de verpakkingskosten af, zodat een fust niet voor flesjes betaalt', () => {
    // Eén brouwsel, twee verpakkingen: 47 flesjes van 0,3 L en één fust van
    // 20 L. Verpakking is de enige post die niet met het volume meeschaalt,
    // dus die hoort níét in de prijs per liter uitgesmeerd te worden.
    const batch = {id: 700, datum: '2026-03-01', overige_kosten: 100}
    const afv = [
      {id: 1, batch_id: 700, verpakking_id: 1, verpakking_type: 'Fles 30cL', inhoud_per_eenheid: 0.3, hoeveelheid: 47},
      {id: 2, batch_id: 700, verpakking_id: 2, verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 1},
    ]
    const vps = [
      {id: 1, naam: 'Fles 30cL', inhoud_liter: 0.3, kosten_verpakking: 0.30},
      {id: 2, naam: 'Fust 20L', inhoud_liter: 20, kosten_verpakking: 3},
    ]
    const r = berekenBatchKostprijs(batch, [], [], afv, vps, [], [])
    const liters = 47 * 0.3 + 20            // 34,1 L
    const verpakking = 47 * 0.30 + 1 * 3    // € 17,10
    expect(r.verpakking_kosten).toBeCloseTo(verpakking, 9)
    expect(r.totaal_kosten).toBeCloseTo(100 + verpakking, 9)
    expect(r.kostprijs_per_liter_excl_verpakking).toBeCloseTo(100 / liters, 9)

    // Zo hoort de kostprijs van één fust eruit te zien: bier per liter over de
    // 20 L, plus de prijs van dát fust — niet een deel van het flessenglas.
    const fustEcht = (r.kostprijs_per_liter_excl_verpakking || 0) * 20 + 3
    const fustOud = r.kostprijs_per_liter * 20
    expect(fustEcht).toBeCloseTo(100 / liters * 20 + 3, 9)
    expect(fustOud).toBeGreaterThan(fustEcht)  // het fust betaalde mee aan de flesjes
  })
  it('berekenCogs: periode-filter, intern uitgesloten, onbekende kostprijs apart', () => {
    const uit = [
      {batch_id: 1, afvulling_id: 11, aantal: 24, datum: '2026-06-10'},
      {batch_id: 1, afvulling_id: 12, aantal: 1, inhoud_liter: 20, datum: '2026-06-20'},
      {batch_id: 1, afvulling_id: 11, aantal: 99, datum: '2026-01-01'},
      {batch_id: 1, afvulling_id: 11, aantal: 6, datum: '2026-06-15', type_uitlevering: 'intern'},
      {batch_id: 2, aantal: 10, inhoud_liter: 1, datum: '2026-06-16'},
    ]
    const c = berekenCogs(uit, batches, bi, lots, afvullingen, [], [], [], '2026-06-01', '2026-06-30')
    expect(c.liters).toBeCloseTo(24 * 0.33 + 20 + 10, 9)
    expect(c.cogs).toBeCloseTo((24 * 0.33 + 20) * (120 / 53), 9)
    expect(c.litersZonderKostprijs).toBe(10)
    expect(c.aantalUitleveringen).toBe(3)
  })
  it('berekenCogs: telt een uitlevering zoals de app hem wegschrijft niet dubbel', () => {
    // De bestellingen- en kassaflow zetten in `inhoud_liter` het regeltotaal
    // (aantal × inhoud) én in `inhoud_per_eenheid` de inhoud per stuk. Werd
    // het eerste veld als per-stuk gelezen, dan kwam er `aantal` keer te veel
    // uit: 24 flesjes telden als 190 L in plaats van 7,92 L.
    const uit = [
      {batch_id: 1, afvulling_id: 11, aantal: 24, inhoud_per_eenheid: 0.33, inhoud_liter: 24 * 0.33,
       datum: '2026-06-10', type_uitlevering: 'binnenland'},
      {batch_id: 1, afvulling_id: 12, aantal: 3, inhoud_per_eenheid: 20, inhoud_liter: 60,
       datum: '2026-06-12', type_uitlevering: 'binnenland'},
    ]
    const c = berekenCogs(uit, batches, bi, lots, afvullingen, [], [], [], '2026-06-01', '2026-06-30')
    expect(c.liters).toBeCloseTo(24 * 0.33 + 3 * 20, 9)
    expect(c.cogs).toBeCloseTo((24 * 0.33 + 3 * 20) * (120 / 53), 9)
    expect(c.aantalUitleveringen).toBe(2)
  })
})

describe('ingrediëntkosten: lotprijs omgerekend naar de eenheid van de regel', () => {
  // Hop uit een recept staat in g, een hoplot uit de inkoop meestal in kg.
  // Zonder omrekening kostte 100 g hop van € 40/kg € 4000 in plaats van € 4.
  it('lotKostenVoorRegel: kg-lot en g-regel', () => {
    expect(lotKostenVoorRegel({hoeveelheid: 100, eenheid: 'g'}, {prijs_per_eenheid: 40, eenheid: 'kg'})).toBeCloseTo(4, 9)
  })
  it('lotKostenVoorRegel: g-lot en kg-regel', () => {
    expect(lotKostenVoorRegel({hoeveelheid: 2, eenheid: 'kg'}, {prijs_per_eenheid: 0.05, eenheid: 'g'})).toBeCloseTo(100, 9)
    expect(lotKostenVoorRegel({hoeveelheid: 250, eenheid: 'mL'}, {prijs_per_eenheid: 8, eenheid: 'L'})).toBeCloseTo(2, 9)
  })
  it('lotKostenVoorRegel: een andere grootheid telt niet mee in plaats van fout', () => {
    expect(lotKostenVoorRegel({hoeveelheid: 3, eenheid: 'pkg'}, {prijs_per_eenheid: 4, eenheid: 'g'})).toBeNull()
  })
  it('lotKostenVoorRegel: zonder eenheid of met dezelfde eenheid rekent hij zoals altijd', () => {
    expect(lotKostenVoorRegel({hoeveelheid: 10}, {prijs_per_eenheid: 2})).toBe(20)
    expect(lotKostenVoorRegel({hoeveelheid: 10, eenheid: 'kg'}, {prijs_per_eenheid: 2, eenheid: 'kg'})).toBe(20)
    expect(lotKostenVoorRegel({hoeveelheid: 10, eenheid: 'kg'}, {prijs_per_eenheid: null})).toBeNull()
    expect(lotKostenVoorRegel({hoeveelheid: 10, eenheid: 'kg'}, null)).toBeNull()
  })

  it('batchRegelKosten: vastgelegde kosten gaan voor, 0 telt als niet vastgelegd', () => {
    const lots = [{id: 5, prijs_per_eenheid: 40, eenheid: 'kg'}]
    expect(batchRegelKosten({lot_id: 5, hoeveelheid: 500, eenheid: 'g', kosten: 21.5}, lots)).toBe(21.5)
    expect(batchRegelKosten({lot_id: 5, hoeveelheid: 500, eenheid: 'g', kosten: 0}, lots)).toBeCloseTo(20, 9)
    expect(batchRegelKosten({lot_id: '5', hoeveelheid: 500, eenheid: 'g'}, lots)).toBeCloseTo(20, 9)
    expect(batchRegelKosten({lot_id: 9, hoeveelheid: 500, eenheid: 'g'}, lots)).toBeNull()
  })
  it('batchRegelKosten: herkent een bij een deel-afboeking onomgerekend vastgelegd bedrag', () => {
    // Vóór deze correctie legde de gesplitste afboeking 40 × 500 = 20000 vast.
    const lots = [{id: 5, prijs_per_eenheid: 40, eenheid: 'kg'}]
    expect(batchRegelKosten({lot_id: 5, hoeveelheid: 500, eenheid: 'g', kosten: 20000}, lots)).toBeCloseTo(20, 9)
    // Een goed omgerekend bedrag blijft staan.
    expect(batchRegelKosten({lot_id: 5, hoeveelheid: 500, eenheid: 'g', kosten: 20}, lots)).toBe(20)
    // Bij gelijke eenheden is prijs × hoeveelheid gewoon juist.
    expect(batchRegelKosten({lot_id: 5, hoeveelheid: 2, eenheid: 'kg', kosten: 80}, lots)).toBe(80)
  })

  it('berekenBatchKostprijs: rekent de lotprijs om en telt een onomrekenbare regel niet mee', () => {
    const batch = {id: 600}
    const bi = [
      {batch_id: 600, lot_id: 7, hoeveelheid: 500, eenheid: 'g'},   // 500 g × € 40/kg = € 20
      {batch_id: 600, lot_id: 8, hoeveelheid: 2, eenheid: 'kg'},    // 2 kg × € 0,05/g = € 100
      {batch_id: 600, lot_id: 9, hoeveelheid: 3, eenheid: 'pkg'},   // pkg ↔ g: telt niet mee
    ]
    const lots = [
      {id: 7, prijs_per_eenheid: 40, eenheid: 'kg'},
      {id: 8, prijs_per_eenheid: 0.05, eenheid: 'g'},
      {id: 9, prijs_per_eenheid: 4, eenheid: 'g'},
    ]
    const afv = [{id: 1, batch_id: 600, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 300}]
    const r = berekenBatchKostprijs(batch, bi, lots, afv, [], [], [])
    expect(r.ingredienten_kosten).toBeCloseTo(120, 9)
    expect(r.totaal_kosten).toBeCloseTo(120, 9)
    expect(r.kostprijs_per_liter).toBeCloseTo(120 / 99, 9)
  })
  it('berekenBatchKostprijs: geeft de opbouw per post en vergelijkt id\'s als tekst', () => {
    const batch = {id: 601, electra_kosten: 10, water_kosten: 5}
    const bi = [{batch_id: '601', lot_id: '7', hoeveelheid: 4, eenheid: 'kg'}]
    const lots = [{id: 7, prijs_per_eenheid: 2, eenheid: 'kg'}]
    const afv = [{id: 1, batch_id: '601', verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 1}]
    const r = berekenBatchKostprijs(batch, bi, lots, afv, [], [], [])
    expect(r.ingredienten_kosten).toBe(8)
    expect(r.overhead_kosten).toBe(15)
    expect(r.totaal_liter).toBe(20)
    expect(r.totaal_kosten).toBe(23)
  })
})

describe('accijns in de kostprijs bij een gedeeltelijke uitslag', () => {
  // 300 flesjes van 0,33 L = 99 L, voorcalculatie € 99. Uitslaan gaat in
  // porties: na de eerste 10 flesjes zakte de accijns in de kostprijs van € 99
  // naar € 3,30 — de voorcalculatie van het bier dat nog in de AGP ligt viel weg.
  const batch = {id: 900, datum: '2026-03-01', ABV: 6, overige_kosten: 100}
  const afv = [{id: 1, batch_id: 900, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33,
                hoeveelheid: 300, voorcalc_accijns_totaal: 99}]
  const uitslag = (n: number, bedrag: number, extra: Record<string, unknown> = {}) =>
    ({batch_id: 900, verpakking_type: 'Fles 33cL', liter: n * 0.33, accijns: bedrag, bron: 'verplaatsing', ...extra})

  it('telt de geboekte accijns plus de voorcalculatie van de rest', () => {
    const r = berekenBatchKostprijs(batch, [], [], afv, [], [], [uitslag(10, 3.3)])
    expect(r.accijns).toBeCloseTo(3.3 + 99 * 290 / 300, 9)   // = 99
    expect(r.accijns_bron).toBe('voorcalc')
    const zonder = berekenBatchKostprijs(batch, [], [], afv, [], [], [])
    expect(r.kostprijs_per_liter).toBeCloseTo(zonder.kostprijs_per_liter, 9)
  })
  it('een tariefwijziging tussen afvullen en uitslag: geboekt deel tegen het nieuwe tarief', () => {
    const r = berekenBatchKostprijs(batch, [], [], afv, [], [], [uitslag(10, 3.6)])
    expect(r.accijns).toBeCloseTo(3.6 + 99 * 290 / 300, 9)
  })
  it('pas als alle liters geboekt zijn is het de werkelijke accijns', () => {
    const r = berekenBatchKostprijs(batch, [], [], afv, [], [], [uitslag(100, 34), uitslag(200, 70)])
    expect(r.accijns).toBeCloseTo(104, 9)
    expect(r.accijns_bron).toBe('geboekt')
  })
  it('een vermissing uit de AGP telt als geboekte liters', () => {
    const acc = [uitslag(10, 3.3), uitslag(5, 1.65, {bron: 'afboeking'})]
    const r = berekenBatchKostprijs(batch, [], [], afv, [], [], acc)
    expect(r.accijns).toBeCloseTo(4.95 + 99 * 285 / 300, 9)
  })
  it('een oud record zonder liters houdt het oude gedrag: geboekt wint', () => {
    const r = berekenBatchKostprijs(batch, [], [], afv, [], [], [{batch_id: 900, verpakking_type: 'Fles 33cL', accijns: 3.3}])
    expect(r.accijns).toBe(3.3)
    expect(r.accijns_bron).toBe('geboekt')
  })
  it('flessen volledig geboekt, fust nog in de AGP: beide tellen mee', () => {
    const afv2 = [
      {id: 1, batch_id: 901, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 100, voorcalc_accijns_totaal: 10},
      {id: 2, batch_id: 901, verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 3, voorcalc_accijns_totaal: 20},
    ]
    const acc = [{batch_id: 901, verpakking_type: 'Fles 33cL', liter: 33, accijns: 10}]
    const r = berekenBatchKostprijs({id: 901}, [], [], afv2, [], [], acc)
    expect(r.accijns).toBeCloseTo(30, 9)
    expect(r.accijns_bron).toBe('voorcalc')
  })
  it('verdeelt oude records zonder verpakkingstype naar rato van de liters', () => {
    const afv2 = [
      {id: 1, batch_id: 902, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.5, hoeveelheid: 120, voorcalc_accijns_totaal: 60},
      {id: 2, batch_id: 902, verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 2, voorcalc_accijns_totaal: 40},
    ]
    // 50 L uitgeslagen, maar niet te zeggen van welke verpakking: de helft van
    // de 100 L, dus de helft van de voorcalculatie blijft staan.
    const acc = [{batch_id: 902, liter: 50, accijns: 55}]
    const r = berekenBatchKostprijs({id: 902}, [], [], afv2, [], [], acc)
    expect(r.accijns).toBeCloseTo(55 + 50, 9)
  })
  it('schat alleen de nog niet geboekte liters (schermen met accijnsInst)', () => {
    const afv2 = [{id: 1, batch_id: 903, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 1000}]
    const acc = [{batch_id: 903, verpakking_type: 'Fles 33cL', liter: 33, accijns: 25}]
    const b = {id: 903, datum: '2026-03-01', ABV: 8.1}
    const r = berekenBatchKostprijs(b, [], [], afv2, [], [], acc, {})
    expect(r.accijns).toBeCloseTo(25 + 297 * 0.6083, 1)
    expect(r.accijns_bron).toBe('geschat')
    // Zonder instellingen (W&V/COGS): geen schatting, alleen wat geboekt is.
    const kaal = berekenBatchKostprijs(b, [], [], afv2, [], [], acc)
    expect(kaal.accijns).toBe(25)
    expect(kaal.accijns_bron).toBe('geen')
  })
  it('accijnsVoorKostprijs: de rest in liters en de bron', () => {
    const rows = [{inhoud_per_eenheid: 0.33, hoeveelheid: 300, voorcalc_accijns_totaal: 99}]
    const deel = accijnsVoorKostprijs(rows, [{liter: 33, accijns: 11}])
    expect(deel.restLiter).toBeCloseTo(66, 9)
    expect(deel.geboekt).toBe(11)
    expect(deel.accijns).toBeCloseTo(11 + 66, 9)
    expect(deel.bron).toBe('voorcalc')
    expect(accijnsVoorKostprijs(rows, []).accijns).toBe(99)
    expect(accijnsVoorKostprijs([{inhoud_per_eenheid: 1, hoeveelheid: 10}], [], l => l * 2))
      .toEqual({accijns: 20, geboekt: 0, restLiter: 10, bron: 'geschat'})
  })
  it('berekenCogs: de COGS van 10 geleverde flesjes verschuift niet door een uitslag', () => {
    const uit = [{batch_id: 900, afvulling_id: 1, aantal: 10, inhoud_per_eenheid: 0.33, datum: '2026-04-02'}]
    const voor = berekenCogs(uit, [batch], [], [], afv, [], [], [], '2026-04-01', '2026-04-30')
    const na = berekenCogs(uit, [batch], [], [], afv, [], [], [uitslag(10, 3.3)], '2026-04-01', '2026-04-30')
    expect(na.cogs).toBeCloseTo(voor.cogs, 9)
    expect(na.cogs).toBeCloseTo(3.3 * (100 + 99) / 99, 9)
  })
})

describe('berekenCogs: verpakking per geleverde eenheid', () => {
  // Eén brouwsel van € 100 bier, half in flesjes (glas € 0,40 per stuk) en half
  // in een fust (€ 4). Met de prijs per liter (waarin het glas over alle liters
  // is uitgesmeerd) betaalde het fust mee aan de flesjes.
  const batch = {id: 800, overige_kosten: 100}
  const afv = [
    {id: 1, batch_id: 800, verpakking_id: 1, verpakking_type: 'Fles 33cL', inhoud_per_eenheid: 0.33, hoeveelheid: 150},
    {id: 2, batch_id: 800, verpakking_id: 2, verpakking_type: 'Fust 50L', inhoud_per_eenheid: 50, hoeveelheid: 1},
  ]
  const vps = [
    {id: 1, naam: 'Fles 33cL', inhoud_liter: 0.33, kosten_verpakking: 0.40},
    {id: 2, naam: 'Fust 50L', inhoud_liter: 50, kosten_verpakking: 4},
  ]
  const uit = [
    {batch_id: 800, afvulling_id: 1, aantal: 150, inhoud_per_eenheid: 0.33, datum: '2026-04-10'},
    {batch_id: 800, afvulling_id: 2, aantal: 1, inhoud_per_eenheid: 50, datum: '2026-05-10'},
  ]
  const bierPerLiter = 100 / 99.5

  it('een periode met alleen flesjes draagt het flessenglas', () => {
    const c = berekenCogs(uit, [batch], [], [], afv, vps, [], [], '2026-04-01', '2026-04-30')
    expect(c.cogs).toBeCloseTo(49.5 * bierPerLiter + 150 * 0.40, 9)
  })
  it('een periode met alleen het fust draagt alleen het fust', () => {
    const c = berekenCogs(uit, [batch], [], [], afv, vps, [], [], '2026-05-01', '2026-05-31')
    expect(c.cogs).toBeCloseTo(50 * bierPerLiter + 4, 9)
  })
  it('samen is het precies de kostprijs van de batch', () => {
    const c = berekenCogs(uit, [batch], [], [], afv, vps, [], [], '2026-01-01', '2026-12-31')
    const r = berekenBatchKostprijs(batch, [], [], afv, vps, [], [])
    expect(c.cogs).toBeCloseTo(r.totaal_kosten, 9)
    expect(r.totaal_kosten).toBeCloseTo(164, 9)
  })
  it('zonder afvulling (oud record) blijft het de prijs per liter', () => {
    const oud = [{batch_id: 800, aantal: 10, inhoud_liter: 1, datum: '2026-04-10'}]
    const c = berekenCogs(oud, [batch], [], [], afv, vps, [], [], '2026-04-01', '2026-04-30')
    expect(c.cogs).toBeCloseTo(10 * 164 / 99.5, 9)
  })
})

describe('berekenProductKostprijs — verdeling naar afgevuld volume per product', () => {
  it('noemt waar de kostprijs op rust: de batches met liters, en of vaste kosten afgeleid zijn', () => {
    const batches = [
      {id: 1, product_id: 9, overige_kosten: 100},
      {id: 2, product_id: 9},                        // geen kosten: telt niet mee
      {id: 3, product_id: 8, overige_kosten: 50},    // ander product
    ]
    const afvullingen = [
      {id: 11, batch_id: 1, product_id: 9, inhoud_per_eenheid: 1, hoeveelheid: 100},
      {id: 12, batch_id: 1, product_id: 9, inhoud_per_eenheid: 20, hoeveelheid: 1},
      {id: 13, batch_id: 2, product_id: 9, inhoud_per_eenheid: 1, hoeveelheid: 50},
      {id: 14, batch_id: 3, product_id: 8, inhoud_per_eenheid: 1, hoeveelheid: 50},
    ]
    const pk = berekenProductKostprijs(9, batches, [], [], afvullingen, [], [], [])
    expect(pk.batch_ids).toEqual([1])
    expect(pk.totaal_liter).toBeCloseTo(120, 9)
    expect(pk.vaste_kosten_afgeleid).toBe(false)
    // Met afgeleide vaste kosten (alleen schermen): een post die de batch niet noteert.
    const afgeleid = brouwKosten({batches: [
      {id: 5, datum: '2026-05-01', status: 'Gesloten', liter_vergist: 100, electra_kosten: 20},
      {id: 6, datum: '2026-06-01', status: 'Gesloten', liter_vergist: 100, electra_kosten: 20},
    ]})
    const eigen = [{id: 1, product_id: 9, datum: '2026-07-01', status: 'Gesloten', liter_vergist: 100, overige_kosten: 10}]
    expect(berekenProductKostprijs(9, eigen, [], [], afvullingen.slice(0, 1), [], [], []).vaste_kosten_afgeleid).toBe(false)
    const met = berekenProductKostprijs(9, eigen, [], [], afvullingen.slice(0, 1), [], [], [], {vasteKosten: afgeleid})
    expect(met.batch_ids).toEqual([1])
    expect(met.vaste_kosten_afgeleid).toBe(true)
  })

  it('splitst het batchvolume over de producten van de afvullingen (rebrand)', () => {
    // Eén batch, kostprijs 120 over 53 L. 33 L is als product 8 ge-rebrand;
    // de 20 L-afvulling heeft geen eigen product en valt terug op batch.product_id (9).
    const batches = [{id: 1, product_id: 9, overige_kosten: 60, electra_kosten: 20, water_kosten: 10, schoonmaak_kosten: 10}]
    const bi = [{batch_id: 1, lot_id: 5, hoeveelheid: 10}]
    const lots = [{id: 5, prijs_per_eenheid: 2}]
    const afvullingen = [
      {id: 11, batch_id: 1, product_id: 8, inhoud_per_eenheid: 0.33, hoeveelheid: 100},  // → product 8
      {id: 12, batch_id: 1, inhoud_per_eenheid: 20, hoeveelheid: 1},                      // → product 9 (batch)
    ]
    const p9 = berekenProductKostprijs(9, batches, bi, lots, afvullingen, [], [], [])
    const p8 = berekenProductKostprijs(8, batches, bi, lots, afvullingen, [], [], [])
    expect(p9.totaal_liter).toBeCloseTo(20, 9)
    expect(p8.totaal_liter).toBeCloseTo(33, 9)
    // Per-liter blijft de batch-kostprijs (120/53) voor beide producten.
    expect(p9.kostprijs_per_liter).toBeCloseTo(120 / 53, 9)
    expect(p8.kostprijs_per_liter).toBeCloseTo(120 / 53, 9)
    // Geen dubbeltelling: som van de toegerekende kosten = de batchkosten.
    expect(p8.totaal_kosten + p9.totaal_kosten).toBeCloseTo(120, 9)
  })

  it('middelt de kostprijs/liter gewogen over batches die hetzelfde product voeden', () => {
    const batches = [
      {id: 1, product_id: 9, overige_kosten: 100},  // 100 / 100 L = 1.0 /L
      {id: 2, product_id: 9, overige_kosten: 300},  // 300 / 100 L = 3.0 /L
    ]
    const afvullingen = [
      {id: 11, batch_id: 1, product_id: 9, inhoud_per_eenheid: 1, hoeveelheid: 100},
      {id: 12, batch_id: 2, product_id: 9, inhoud_per_eenheid: 1, hoeveelheid: 100},
    ]
    const pk = berekenProductKostprijs(9, batches, [], [], afvullingen, [], [], [])
    expect(pk.totaal_liter).toBeCloseTo(200, 9)
    expect(pk.totaal_kosten).toBeCloseTo(400, 9)
    expect(pk.kostprijs_per_liter).toBeCloseTo(2.0, 9)  // gewogen gemiddelde
  })

  it('telt liters uit batches zonder bekende kostprijs niet mee', () => {
    const batches = [{id: 1, product_id: 9}]  // geen kosten → kostprijs/liter 0
    const afvullingen = [{id: 11, batch_id: 1, product_id: 9, inhoud_per_eenheid: 1, hoeveelheid: 50}]
    const pk = berekenProductKostprijs(9, batches, [], [], afvullingen, [], [], [])
    expect(pk.kostprijs_per_liter).toBe(0)
    expect(pk.totaal_liter).toBe(0)
  })
})

describe('productIdsVoorBatch / batchHoortBijProduct', () => {
  it('combineert primair product_id met extra product_ids en ontdubbelt', () => {
    expect(productIdsVoorBatch({product_id: 3, product_ids: [5, 3, 7]})).toEqual([3, 5, 7])
  })
  it('werkt met alleen product_id, alleen product_ids of geen van beide', () => {
    expect(productIdsVoorBatch({product_id: 4})).toEqual([4])
    expect(productIdsVoorBatch({product_ids: [8, 9]})).toEqual([8, 9])
    expect(productIdsVoorBatch({})).toEqual([])
  })
  it('negeert lege/ongeldige waarden en normaliseert strings', () => {
    expect(productIdsVoorBatch({product_id: '', product_ids: ['6', null, undefined, 6]})).toEqual([6])
  })
  it('batchHoortBijProduct herkent primaire en extra koppelingen', () => {
    const b = {product_id: 3, product_ids: [7]}
    expect(batchHoortBijProduct(b, 3)).toBe(true)
    expect(batchHoortBijProduct(b, 7)).toBe(true)
    expect(batchHoortBijProduct(b, 9)).toBe(false)
  })
})

describe('telThtAlerts', () => {
  const vandaag = new Date('2026-07-20T12:00:00Z')

  it('telt verlopen en binnenkort-verlopende lots apart', () => {
    const lots = [
      { beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2026-07-01' },  // al verlopen
      { beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2026-08-01' },  // binnen 30 dagen
      { beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2027-01-01' },  // ver weg, telt niet mee
    ]
    expect(telThtAlerts(lots, vandaag)).toEqual({ verlopen: 1, binnenkort: 1 })
  })

  it('negeert lots zonder voorraad, niet-beschikbare lots en lots zonder houdbaarheidsdatum', () => {
    const lots = [
      { beschikbaar: true, hoeveelheid: 0, houdbaarheid: '2026-07-01' },   // geen voorraad meer
      { beschikbaar: false, hoeveelheid: 5, houdbaarheid: '2026-07-01' },  // niet beschikbaar
      { beschikbaar: true, hoeveelheid: 5, houdbaarheid: null },           // geen THT bekend
    ]
    expect(telThtAlerts(lots, vandaag)).toEqual({ verlopen: 0, binnenkort: 0 })
  })

  it('respecteert een aangepaste binnenDagen-drempel', () => {
    const lots = [{ beschikbaar: true, hoeveelheid: 1, houdbaarheid: '2026-07-25' }] // 5 dagen
    expect(telThtAlerts(lots, vandaag, 3).binnenkort).toBe(0)
    expect(telThtAlerts(lots, vandaag, 7).binnenkort).toBe(1)
  })

  it('is robuust voor lege input', () => {
    expect(telThtAlerts([], vandaag)).toEqual({ verlopen: 0, binnenkort: 0 })
  })
})

describe('thtAlertLots', () => {
  const vandaag = new Date('2026-07-20T12:00:00Z')

  it('geeft de lots zelf terug, per groep en op THT-datum gesorteerd, met dagen tot/sinds de THT', () => {
    const lots = [
      { id: 1, beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2026-08-01' },  // over 12 dagen
      { id: 2, beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2026-07-01' },  // 19 dagen verlopen
      { id: 3, beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2026-07-25' },  // over 5 dagen
      { id: 4, beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2026-07-15' },  // 5 dagen verlopen
      { id: 5, beschikbaar: true, hoeveelheid: 5, houdbaarheid: '2027-01-01' },  // ver weg
      { id: 6, beschikbaar: true, hoeveelheid: 0, houdbaarheid: '2026-07-01' },  // leeg
    ]
    const r = thtAlertLots(lots, vandaag)
    expect(r.verlopen.map(x => [x.lot.id, x.dagen])).toEqual([[2, -19], [4, -5]])
    expect(r.binnenkort.map(x => [x.lot.id, x.dagen])).toEqual([[3, 5], [1, 12]])
  })

  it('een THT van vandaag telt als binnenkort (0 dagen), niet als verlopen', () => {
    const lots = [{ id: 1, beschikbaar: true, hoeveelheid: 1, houdbaarheid: '2026-07-20' }]
    const r = thtAlertLots(lots, vandaag)
    expect(r.verlopen).toEqual([])
    expect(r.binnenkort.map(x => x.dagen)).toEqual([0])
  })

  it('slaat een onleesbare datum over', () => {
    const lots = [{ id: 1, beschikbaar: true, hoeveelheid: 1, houdbaarheid: 'geen datum' }]
    expect(thtAlertLots(lots, vandaag)).toEqual({ verlopen: [], binnenkort: [] })
  })
})

describe('laatsteOpenAccijnsMaand', () => {
  const vandaag = new Date('2026-07-20T12:00:00Z') // vorige maand = 2026-06

  it('geeft de vorige maand als er accijns is geboekt en nog geen aangifte staat', () => {
    const acc = [{ datum: '2026-06-15' }]
    expect(laatsteOpenAccijnsMaand([], acc, vandaag)).toEqual({ maand: '2026-06' })
  })

  it('geeft null zodra de aangifte is ingediend of betaald', () => {
    const acc = [{ datum: '2026-06-15' }]
    expect(laatsteOpenAccijnsMaand([{ maand: '2026-06', status: 'ingediend' }], acc, vandaag)).toBeNull()
    expect(laatsteOpenAccijnsMaand([{ maand: '2026-06', status: 'betaald' }], acc, vandaag)).toBeNull()
  })

  it('geeft null als er niets te declareren viel die maand', () => {
    expect(laatsteOpenAccijnsMaand([], [], vandaag)).toBeNull()
  })

  it('geeft de meest recente openstaande maand, ook als dat niet de vorige kalendermaand is', () => {
    const acc = [{ datum: '2026-01-15' }, { datum: '2026-03-02' }]
    expect(laatsteOpenAccijnsMaand([], acc, vandaag)).toEqual({ maand: '2026-03' })
  })

  it('negeert de lopende maand: die kan nog niet aangegeven worden', () => {
    expect(laatsteOpenAccijnsMaand([], [{ datum: '2026-07-01' }], vandaag)).toBeNull()
  })
})

describe('openAccijnsMaanden / telOpenAccijnsMaanden', () => {
  const vandaag = new Date('2026-07-20T12:00:00Z')

  it('geeft elke afgelopen maand met uitslagen en zonder ingediende/betaalde aangifte, nieuwste eerst', () => {
    const acc = [
      { datum: '2026-02-03' }, { datum: '2026-02-20' },
      { datum: '2026-04-10' },
      { created_at: '2026-06-01T10:00:00' }, // oudere records zonder datumveld
      { datum: '2026-07-05' },               // lopende maand
    ]
    const aangiftes = [{ maand: '2026-04', status: 'betaald' }, { maand: '2026-02', status: 'berekend' }]
    expect(openAccijnsMaanden(aangiftes, acc, vandaag)).toEqual(['2026-06', '2026-02'])
    expect(telOpenAccijnsMaanden(aangiftes, acc, vandaag)).toBe(2)
  })

  it('kijkt niet verder terug dan het vorige kalenderjaar', () => {
    const acc = [{ datum: '2024-12-15' }, { datum: '2025-01-15' }]
    expect(openAccijnsMaanden([], acc, vandaag)).toEqual(['2025-01'])
  })

  it('is leeg zonder uitslagen of met rommelige datums', () => {
    expect(openAccijnsMaanden([], [], vandaag)).toEqual([])
    expect(openAccijnsMaanden([], [{ datum: '' }, { datum: 'gisteren' }, {}], vandaag)).toEqual([])
  })
})


describe('vrijeTanksMetStatus', () => {
  const tanks = [
    { id: 'T1', naam: 'Unitank 1' },
    { id: 'T2', naam: 'Unitank 2' },
    { id: 'T3', naam: 'Bright tank' },
    { id: 'T4', naam: 'Lagertank' },
  ]
  const batches = [
    { id: 1, tank: 'T1', status: 'Vergisten' },
    { id: 2, tank: 'T4', status: 'Gesloten' },
    // Brouwdag bezig: de tank is gereserveerd maar nog leeg — hij moet juist
    // nú nog gereinigd en ontsmet kunnen worden.
    { id: 3, tank: 'T3', status: 'Brouwen', naam: 'Tripel', datum: '2026-09-17' },
  ]
  const statussen = {
    T2: { status: 'Ontsmet', sinds: '2026-07-01' },
    T3: { status: 'Vuil', sinds: '2026-07-20' },
  }

  it('laat tanks met bier erin weg en lege tanks staan', () => {
    const res = vrijeTanksMetStatus(tanks, batches, statussen)
    expect(res.map(r => r.tank.id)).toEqual(['T3', 'T4', 'T2'])
  })

  it('een tank van een batch in Brouwen blijft vrij (gereserveerd, nog leeg)', () => {
    const res = vrijeTanksMetStatus(tanks, batches, statussen)
    const t3 = res.find(r => r.tank.id === 'T3')!
    expect(t3.status).toBe('Vuil')
    expect(t3.reserveringen.map((b: any) => b.id)).toEqual([3])
    expect(res.find(r => r.tank.id === 'T2')!.reserveringen).toEqual([])
  })

  it('zet vuil bovenaan, dan onbekend, dan schoon/ontsmet', () => {
    const res = vrijeTanksMetStatus(tanks, batches, statussen)
    expect(res[0].status).toBe('Vuil')
    expect(res[1].status).toBeNull()   // T4: nooit geregistreerd
    expect(res[2].status).toBe('Ontsmet')
  })

  it('geeft de datum sinds wanneer de status geldt mee', () => {
    const res = vrijeTanksMetStatus(tanks, batches, statussen)
    expect(res[0].sinds).toBe('2026-07-20')
  })

  it('is robuust voor lege input', () => {
    expect(vrijeTanksMetStatus([], [], null)).toEqual([])
    expect(vrijeTanksMetStatus(tanks, [], undefined)).toHaveLength(4)
  })
})

describe('batchesBuitenTanks — "Buiten de tanks" op de brouwzaal', () => {
  const tanks = [{ id: 'FV1' }, { id: 'FV2' }, { id: 'BBT1' }]
  const batches = [
    { id: 1, status: 'Gesloten', tank: 'FV1', datum: '2026-05-01' },
    { id: 2, status: 'Afgevuld', tank: 'FV1', datum: '2026-09-01' },
    { id: 3, status: 'Gepland', tank: 'FV2', datum: '2026-10-14' },
    { id: 4, status: 'Brouwen', tank: 'FV2', datum: '2026-10-07' },
    { id: 5, status: 'Vergisten', tank: 'FV1', datum: '2026-09-30' },     // tankkaart FV1
    { id: 6, status: 'Conditioneren', tank: 'BBT1', datum: '2026-09-10' }, // tankkaart BBT1
    { id: 7, status: 'Vergisten', tank: '', datum: '2026-10-01' },         // zonder tank
    { id: 8, status: 'Conditioneren', tank: 'FV9', datum: '2026-09-20' },  // tank bestaat niet
    { id: 9, status: 'Vergisten', tank: 'FV1', datum: '2026-10-02' },      // FV1 toont al #5
    { id: 10, status: 'Verpakt', datum: '2026-08-01' },
    { id: 11, status: 'Vergisten', datum: '2026-10-03' },                  // geen tank-veld
  ]

  it('Gepland, Brouwen en Afgevuld/Verpakt — en elke lopende batch zonder tankkaart', () => {
    const res = batchesBuitenTanks(batches, tanks)
    expect(res.map(r => r.batch.id)).toEqual([4, 7, 9, 11, 8, 3, 10, 2])
  })

  it('zegt waarom een batch in Vergisten/Conditioneren geen tankkaart heeft', () => {
    const reden = Object.fromEntries(batchesBuitenTanks(batches, tanks).map(r => [r.batch.id, r.reden]))
    expect(reden).toMatchObject({ 7: 'geen_tank', 11: 'geen_tank', 8: 'tank_onbekend', 9: 'tank_gedeeld' })
    expect(reden[4]).toBeNull()
    expect(reden[3]).toBeNull()
  })

  it('een batch met een tankkaart en gesloten batches staan er niet in', () => {
    const ids = batchesBuitenTanks(batches, tanks).map(r => r.batch.id)
    expect(ids).not.toContain(5)
    expect(ids).not.toContain(6)
    expect(ids).not.toContain(1)
  })

  it('zonder tanks staat elke lopende batch hier', () => {
    const res = batchesBuitenTanks(batches, [])
    expect(res.find(r => r.batch.id === 5)?.reden).toBe('tank_onbekend')
    expect(batchesBuitenTanks(null, null)).toEqual([])
  })
})

describe('tankbezetting: gereserveerd versus bezet', () => {
  const batches = [
    { id: 1, tank: 'T1', status: 'Vergisten', naam: 'IPA' },
    { id: 2, tank: 'T2', status: 'Conditioneren', naam: 'Stout' },
    { id: 3, tank: 'T3', status: 'Brouwen', naam: 'Tripel', datum: '2026-09-17' },
    { id: 4, tank: 'T3', status: 'Gepland', naam: 'Blond', datum: '2026-10-01' },
    { id: 5, tank: 'T3', status: 'Gepland', naam: 'Weizen', datum: '2026-09-24' },
    { id: 6, tank: 'T1', status: 'Gesloten', naam: 'Oud' },
    { id: 7, tank: 'T1', status: 'Gepland', naam: 'Volgende', datum: '2026-11-01' },
  ]

  it('alleen Vergisten en Conditioneren tellen als bezet', () => {
    expect(isTankBezetStatus('Vergisten')).toBe(true)
    expect(isTankBezetStatus('Conditioneren')).toBe(true)
    expect(isTankBezetStatus('Brouwen')).toBe(false)
    expect(isTankBezetStatus('Gepland')).toBe(false)
    expect(isTankBezetStatus('Afgevuld')).toBe(false)
  })

  it('tankBezetter vindt de batch met bier erin, niet de reservering', () => {
    expect(tankBezetter('T1', batches)?.id).toBe(1)
    expect(tankBezetter('T2', batches)?.id).toBe(2)
    expect(tankBezetter('T3', batches)).toBeNull()      // alleen Brouwen/Gepland
    expect(tankBezetter('T9', batches)).toBeNull()
    expect(tankBezetter('', batches)).toBeNull()
    expect(tankBezetter('T1', null)).toBeNull()
  })

  it('tankBezetter sluit de vragende batch zelf uit', () => {
    expect(tankBezetter('T1', batches, 1)).toBeNull()
    expect(tankBezetter('T1', batches, 7)?.id).toBe(1)
  })

  it('tankReserveringen geeft Gepland/Brouwen op brouwdatum, zonder de batch zelf', () => {
    expect(tankReserveringen('T3', batches).map(b => b.id)).toEqual([3, 5, 4])
    expect(tankReserveringen('T3', batches, 3).map(b => b.id)).toEqual([5, 4])
    expect(tankReserveringen('T1', batches).map(b => b.id)).toEqual([7])  // niet de bezetter, niet Gesloten
    expect(tankReserveringen('T2', batches)).toEqual([])
    expect(tankReserveringen(null, batches)).toEqual([])
  })

  describe('tankClaimCheck — het moment dat het wort de tank in gaat', () => {
    const statussen = { T1: { status: 'Ontsmet' }, T3: { status: 'Vuil' }, T4: { status: 'Ontsmet' } }

    it('blokkeert hard op een tank waar een andere batch in zit', () => {
      const r = tankClaimCheck('T1', 7, batches, statussen)
      expect(r.ok).toBe(false)
      expect(r.reden).toBe('bezet')
      expect(r.bezetter?.id).toBe(1)
    })

    it('een reservering van een andere batch blokkeert niet', () => {
      // T3 is gereserveerd door 4 en 5, maar leeg: batch 3 mag erin — alleen
      // de ontsmet-status staat nog in de weg.
      const r = tankClaimCheck('T3', 3, batches, statussen)
      expect(r.reden).toBe('niet_ontsmet')
      expect(r.status).toBe('Vuil')
      expect(r.bezetter).toBeNull()
    })

    it('zonder geregistreerde status is de tank niet aantoonbaar ontsmet', () => {
      const r = tankClaimCheck('T9', 3, batches, statussen)
      expect(r.ok).toBe(false)
      expect(r.reden).toBe('niet_ontsmet')
      expect(r.status).toBeNull()
    })

    it('is in orde bij een lege, ontsmette tank', () => {
      expect(tankClaimCheck('T4', 3, batches, statussen)).toEqual({ ok: true, reden: null, bezetter: null, status: 'Ontsmet' })
    })

    it('de eigen tank telt niet als bezet (statuswissel Vergisten → Conditioneren)', () => {
      expect(tankClaimCheck('T1', 1, batches, statussen).ok).toBe(true)
    })

    it('zonder tank valt er niets te claimen', () => {
      expect(tankClaimCheck('', 3, batches, statussen).ok).toBe(true)
      expect(tankClaimCheck(undefined, 3, batches, null).ok).toBe(true)
    })
  })
})

describe('markTankVuilBijVertrek', () => {
  it('zet de tank op Vuil met een automatische logregel', () => {
    const res = markTankVuilBijVertrek('T1', { T1: { status: 'Ontsmet', sinds: '2026-09-01' } }, [], '2026-09-17')
    expect(res.changed).toBe(true)
    expect(res.statussen.T1).toEqual({ status: 'Vuil', sinds: '2026-09-17', laatste_log_id: 1 })
    expect(res.log).toHaveLength(1)
    expect(res.log[0]).toMatchObject({ tank_id: 'T1', nieuwe_status: 'Vuil', uitgevoerd_door: 'systeem', oorzaak: 'automatisch_leeg' })
  })

  it('is idempotent: een tank die al Vuil is krijgt geen tweede logregel', () => {
    const log = [{ id: 3, tank_id: 'T1', datum: '2026-09-10', uitgevoerd_door: 'systeem', nieuwe_status: 'Vuil' as const }]
    const res = markTankVuilBijVertrek('T1', { T1: { status: 'Vuil', sinds: '2026-09-10', laatste_log_id: 3 } }, log, '2026-09-17')
    expect(res.changed).toBe(false)
    expect(res.log).toHaveLength(1)
  })

  it('doet niets zonder tank', () => {
    expect(markTankVuilBijVertrek('', {}, [], '2026-09-17').changed).toBe(false)
    expect(markTankVuilBijVertrek(null, {}, [], '2026-09-17').changed).toBe(false)
  })
})

describe('markTankVuilBijVerwijderen — batch verwijderen met bier in de tank', () => {
  const statussen = { T1: { status: 'Ontsmet' as const, sinds: '2026-09-01', laatste_log_id: 1 } }
  const log = [{ id: 1, tank_id: 'T1', datum: '2026-09-01', uitgevoerd_door: 'Jasper', nieuwe_status: 'Ontsmet' as const }]

  it('zet de tank op Vuil bij Vergisten', () => {
    const res = markTankVuilBijVerwijderen({ tank: 'T1', status: 'Vergisten' }, statussen, log, '2026-09-17')
    expect(res.changed).toBe(true)
    expect(res.statussen.T1).toEqual({ status: 'Vuil', sinds: '2026-09-17', laatste_log_id: 2 })
    expect(res.log).toHaveLength(2)
    expect(res.log[1]).toMatchObject({ id: 2, tank_id: 'T1', nieuwe_status: 'Vuil', oorzaak: 'automatisch_leeg', datum: '2026-09-17' })
  })

  it('zet de tank op Vuil bij Conditioneren', () => {
    const res = markTankVuilBijVerwijderen({ tank: 'T1', status: 'Conditioneren' }, statussen, log, '2026-09-17')
    expect(res.changed).toBe(true)
    expect(res.statussen.T1.status).toBe('Vuil')
  })

  it.each(['Gepland', 'Brouwen', 'Afgevuld', 'Gesloten'])('laat een tank met rust bij status %s', (status) => {
    // Gepland/Brouwen: tank alleen gereserveerd, nog leeg. Afgevuld/Gesloten:
    // de tank is al verlaten en toen al op Vuil gezet.
    const res = markTankVuilBijVerwijderen({ tank: 'T1', status }, statussen, log, '2026-09-17')
    expect(res.changed).toBe(false)
    expect(res.statussen.T1.status).toBe('Ontsmet')
    expect(res.log).toHaveLength(1)
  })

  it('doet niets zonder tank of zonder batch', () => {
    expect(markTankVuilBijVerwijderen({ tank: '', status: 'Vergisten' }, statussen, log, '2026-09-17').changed).toBe(false)
    expect(markTankVuilBijVerwijderen({ status: 'Vergisten' }, statussen, log, '2026-09-17').changed).toBe(false)
    expect(markTankVuilBijVerwijderen(null, statussen, log, '2026-09-17').changed).toBe(false)
    expect(markTankVuilBijVerwijderen(undefined, null, null, '2026-09-17')).toEqual({ statussen: {}, log: [], changed: false })
  })

  it('muteert de invoer niet', () => {
    markTankVuilBijVerwijderen({ tank: 'T1', status: 'Vergisten' }, statussen, log, '2026-09-17')
    expect(statussen.T1.status).toBe('Ontsmet')
    expect(log).toHaveLength(1)
  })

  it('is idempotent als de tank al Vuil staat', () => {
    const vuil = { T1: { status: 'Vuil' as const, sinds: '2026-09-10', laatste_log_id: 5 } }
    const res = markTankVuilBijVerwijderen({ tank: 'T1', status: 'Vergisten' }, vuil, [], '2026-09-17')
    expect(res.changed).toBe(false)
    expect(res.log).toHaveLength(0)
  })
})

describe('registreerTankReiniging', () => {
  const basis = { datum: '2026-07-30', uitgevoerd_door: 'Jasper', middel: 'Chemipro OXI', cip: true }

  it('zet de status en schrijft een handmatige log-entry', () => {
    const res = registreerTankReiniging('T1', 'Ontsmet', basis, { T1: { status: 'Vuil', sinds: '2026-07-20' } }, [])
    expect(res.changed).toBe(true)
    expect(res.statussen.T1).toEqual({ status: 'Ontsmet', sinds: '2026-07-30', laatste_log_id: 1 })
    expect(res.log).toHaveLength(1)
    expect(res.log[0]).toMatchObject({
      tank_id: 'T1', nieuwe_status: 'Ontsmet', uitgevoerd_door: 'Jasper',
      middel: 'Chemipro OXI', cip: true, oorzaak: 'handmatig',
    })
  })

  it('telt het log-id door op bestaande entries', () => {
    const res = registreerTankReiniging('T2', 'Schoon', basis, {}, [{ id: 7, tank_id: 'T1', datum: '2026-07-01', uitgevoerd_door: 'systeem', nieuwe_status: 'Vuil' }])
    expect(res.log[1].id).toBe(8)
    expect(res.statussen.T2.laatste_log_id).toBe(8)
  })

  it('weigert een registratie zonder tank, datum of uitvoerder', () => {
    expect(registreerTankReiniging(null, 'Schoon', basis, {}, []).changed).toBe(false)
    expect(registreerTankReiniging('T1', 'Schoon', { ...basis, datum: '' }, {}, []).changed).toBe(false)
    expect(registreerTankReiniging('T1', 'Schoon', { ...basis, uitgevoerd_door: '  ' }, {}, []).changed).toBe(false)
  })

  it('laat lege optionele velden weg in plaats van ze leeg op te slaan', () => {
    const res = registreerTankReiniging('T1', 'Schoon', { datum: '2026-07-30', uitgevoerd_door: 'Jasper' }, {}, [])
    expect(res.log[0].middel).toBeUndefined()
    expect(res.log[0].cip).toBeUndefined()
    expect(res.log[0].opmerking).toBeUndefined()
  })
})

describe('laatsteTankReiniging', () => {
  const log = [
    { id: 1, tank_id: 'T1', datum: '2026-07-01', uitgevoerd_door: 'Jasper', nieuwe_status: 'Ontsmet' as const },
    { id: 2, tank_id: 'T1', datum: '2026-07-20', uitgevoerd_door: 'systeem', nieuwe_status: 'Vuil' as const },
    { id: 3, tank_id: 'T1', datum: '2026-07-18', uitgevoerd_door: 'Jasper', nieuwe_status: 'Schoon' as const },
    { id: 4, tank_id: 'T2', datum: '2026-07-25', uitgevoerd_door: 'Jasper', nieuwe_status: 'Ontsmet' as const },
  ]

  it('geeft de nieuwste reiniging en negeert vuil-meldingen', () => {
    expect(laatsteTankReiniging('T1', log)?.id).toBe(3)
  })

  it('geeft null als er nooit gereinigd is', () => {
    expect(laatsteTankReiniging('T3', log)).toBeNull()
    expect(laatsteTankReiniging('T1', null)).toBeNull()
  })
})


describe('abvBalling en schatABV', () => {
  it('rekent volgens Balling — dezelfde getallen als de etiketkaart', () => {
    expect(abvBalling(1.064, 1.012)?.abv.toFixed(2)).toBe('6.96')
    expect(abvBalling(1.090, 1.018)?.abv.toFixed(2)).toBe('9.76')
    expect(abvBalling(1.050, 1.010)?.abv.toFixed(2)).toBe('5.32')
  })
  it('weigert onzin: FG niet lager dan OG, OG ≤ 1 of > 1,2, FG onder 0,98', () => {
    expect(abvBalling(1.012, 1.064)).toBeNull()
    expect(abvBalling(1, 0.99)).toBeNull()
    expect(abvBalling(1.25, 1.01)).toBeNull()
    expect(abvBalling(1.05, 0.97)).toBeNull()
  })
  it('een heel droog bier (FG onder 1.000) telt het negatieve extract mee', () => {
    expect(abvBalling(1.050, 0.998)!.abv).toBeGreaterThan(abvBalling(1.050, 1.000)!.abv)
  })
  it('schatABV: de vastgezette ABV, anders de gemeten FG (Balling), anders OG − 1.010', () => {
    expect(schatABV({ABV: 7.1, OG: 1.064, FG: 1.012})).toEqual({abv: 7.1, geschat: false})
    const metFg = schatABV({OG: 1.064, FG: 1.012})
    expect(metFg.geschat).toBe(true)
    expect(metFg.abv.toFixed(2)).toBe('6.96')
    expect(schatABV({OG: 1.064})).toEqual({abv: (1.064 - 1.010) * 131.25, geschat: true})
    expect(schatABV({})).toEqual({abv: 0, geschat: true})
  })
  it('de accijnswaarde in de tank rekent met die schatting', () => {
    const b = {id: 1, OG: 1.064, FG: 1.012, liter_vergist: 100}
    expect(tankAccijnsWaarde(b, []).abv.toFixed(2)).toBe('6.96')
  })
})

describe('vaste brouwkosten — alleen voor schermen (opzet hoofdstuk 7)', () => {
  // Twee eerdere brouwsels noteerden elektra; de energiefactuur staat in de
  // boekhouding. Batch 3 noteert zelf niets.
  const batches = [
    {id: 1, datum: '2026-05-01', status: 'Gesloten', liter_vergist: 300, electra_kosten: 30},
    {id: 2, datum: '2026-06-01', status: 'Gesloten', liter_vergist: 300, electra_kosten: 36},
    {id: 3, datum: '2026-07-01', status: 'Gesloten', liter_vergist: 150},
  ]
  const facturen = [{datum: '2026-06-15', regels: [{kostensoort: 'Water', netto: 30}]}]
  const afgeleid = brouwKosten({batches, inkoopFacturen: facturen})

  it('per post: genoteerd op de batch wint, anders de afleiding met zijn bron', () => {
    const posten = vasteKostenVoorBatch(batches[2], afgeleid)
    expect(posten.find(p => p.key === 'elektra')).toMatchObject({bron: 'gemeten', geschaald: true, bedrag: 16.5})
    // € 30 water over de 750 L van het venster: € 0,04/L × 150 L.
    expect(posten.find(p => p.key === 'water')).toMatchObject({bron: 'boekhouding', geschaald: true, bedrag: 6})
    expect(posten.find(p => p.key === 'schoonmaak')).toMatchObject({bron: 'geen', bedrag: 0})
    // Een bewuste 0 op de batch is een overschrijving.
    expect(vasteKostenVoorBatch({...batches[2], electra_kosten: 0}, afgeleid).find(p => p.key === 'elektra'))
      .toMatchObject({bron: 'batch', bedrag: 0})
  })

  it('zonder afleiding: precies de oude optelling van de batchvelden', () => {
    expect(vasteKostenVoorBatch({electra_kosten: 10, water_kosten: '5'}).map(p => p.bedrag)).toEqual([10, 5, 0, 0])
  })

  it('berekenBatchKostprijs telt de afleiding alleen mee als je hem meegeeft', () => {
    const afv = [{id: 1, batch_id: 3, verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 5}]
    const zonder = berekenBatchKostprijs(batches[2], [], [], afv, [], [], [])
    const met = berekenBatchKostprijs(batches[2], [], [], afv, [], [], [], null, afgeleid)
    expect(zonder.overhead_kosten).toBe(0)
    expect(met.overhead_kosten).toBeCloseTo(22.5, 9)
    expect(met.totaal_kosten - zonder.totaal_kosten).toBeCloseTo(22.5, 9)
    expect(met.overhead_posten?.map(p => p.bron)).toEqual(['gemeten', 'boekhouding', 'geen', 'geen'])
  })

  it('berekenProductKostprijs geeft de afleiding door, en zonder opties is alles als vanouds', () => {
    const b = {...batches[2], product_id: 9}
    const afv = [{id: 1, batch_id: 3, product_id: 9, verpakking_type: 'Fust 20L', inhoud_per_eenheid: 20, hoeveelheid: 5}]
    const bi = [{batch_id: 3, kosten: 100}]
    const zonder = berekenProductKostprijs(9, [b], bi, [], afv, [], [], [])
    const met = berekenProductKostprijs(9, [b], bi, [], afv, [], [], [], {vasteKosten: afgeleid})
    expect(zonder.kostprijs_per_liter).toBeCloseTo(100 / 100, 9)
    expect(met.kostprijs_per_liter).toBeCloseTo(122.5 / 100, 9)
  })
})

import { describe, it, expect } from 'vitest'
import {
  kasOntvangsten, kasStand, kasBoek, kasBedragCent, kasInvoerFout, bouwKasBoeking, kasBoekingVerwijderbaar,
  kasVerschilBoeking, gekoppeldeKasIds, kasKandidaatVoorTx, kasBoekingVoorTx, isContant, KOSTENSOORT_KASVERSCHIL, KAS_BANK_MAX_DAGEN,
  type KasBoeking,
} from '../kas'

const ts = (iso: string) => new Date(iso).toISOString()
/** Een id zoals `newId` hem uitgeeft: het aanmaakmoment in ms × 1000. */
const idOp = (iso: string, n = 0) => new Date(iso).getTime() * 1000 + n

const contant = (id: number, datum: string, bruto: number, extra: any = {}) => ({
  id, factuurnummer: `F-${id}`, datum, betaald_datum: datum, status: 'betaald', betaalwijze: 'contant',
  bruto, bruto_cent: Math.round(bruto * 100), ...extra,
})
const begin = (id: number, op: string, geteld: number): KasBoeking =>
  ({ id, op: ts(op), datum: op.slice(0, 10), soort: 'begin', bedrag_cent: 0, geteld_cent: geteld })

describe('contante ontvangsten', () => {
  it('telt alleen betaalde contante facturen', () => {
    const lijst = [
      contant(1, '2026-12-01', 12.5),
      { ...contant(2, '2026-12-01', 30), betaalwijze: 'pin' },
      { ...contant(3, '2026-12-01', 40), betaalwijze: 'rekening', status: 'open' },
      { ...contant(4, '2026-12-01', 8), betaalwijze: 'Contant ' },
    ]
    expect(kasOntvangsten(lijst).map(o => [o.factuur_id, o.cent])).toEqual([[1, 1250], [4, 800]])
    expect(isContant({ betaalwijze: 'CASH' })).toBe(true)
    expect(isContant({ betaalwijze: 'pin' })).toBe(false)
  })

  it('een creditnota van een contante bon haalt het geld weer uit de la', () => {
    const lijst = [
      contant(1, '2026-12-01', 20),
      { id: 2, datum: '2026-12-02', status: 'credit', credit_van_factuur_id: 1, bruto: -20, bruto_cent: -2000 },
      // Creditnota van een pinbon: niet uit de la.
      { ...contant(3, '2026-12-01', 15), betaalwijze: 'pin' },
      { id: 4, datum: '2026-12-02', status: 'credit', credit_van_factuur_id: 3, bruto: -15, bruto_cent: -1500 },
    ]
    expect(kasOntvangsten(lijst).map(o => o.cent)).toEqual([2000, -2000])
  })

  it('het betaalmoment gaat voor het aanmaakmoment, en dat voor de dag', () => {
    const [a, b, c] = kasOntvangsten([
      contant(7, '2026-12-01', 5, { betaald_op: ts('2026-12-01T15:00:00') }),
      contant(idOp('2026-12-01T16:00:00'), '2026-12-01', 5),
      contant(9, '2026-12-01', 5),
    ].reverse())
    // Gesorteerd op moment: de dag-alleen-bon (begin van de dag) eerst.
    expect(a.precies).toBe(false)
    expect(b.precies && c.precies).toBe(true)
    expect(b.moment).toBe(new Date('2026-12-01T15:00:00').getTime())
    expect(c.moment).toBe(new Date('2026-12-01T16:00:00').getTime())
  })
})

describe('kasstand', () => {
  it('zonder beginstand is de kas niet in gebruik', () => {
    const s = kasStand([], [contant(1, '2026-12-01', 50)])
    expect(s.inGebruik).toBe(false)
    expect(s.cent).toBe(0)
  })

  it('beginstand + verkopen − afstorting + opname − uitgave', () => {
    const boekingen: KasBoeking[] = [
      begin(1, '2026-12-01T09:00:00', 10000),
      { id: 2, op: ts('2026-12-01T18:00:00'), datum: '2026-12-01', soort: 'afstorting', bedrag_cent: -15000 },
      { id: 3, op: ts('2026-12-02T09:00:00'), datum: '2026-12-02', soort: 'opname', bedrag_cent: 5000 },
      { id: 4, op: ts('2026-12-02T12:00:00'), datum: '2026-12-02', soort: 'uitgave', bedrag_cent: -1250 },
    ]
    const facturen = [
      contant(idOp('2026-12-01T08:00:00'), '2026-12-01', 99),      // vóór het tellen: zat al in de la
      contant(idOp('2026-12-01T11:00:00'), '2026-12-01', 120),
      contant(idOp('2026-12-01T14:00:00', 1), '2026-12-01', 80.5),
    ]
    const s = kasStand(boekingen, facturen)
    expect(s.inGebruik).toBe(true)
    expect(s.sinds).toEqual({ ontvangen_cent: 20050, bonnen: 2, afgestort_cent: 15000, opgenomen_cent: 5000, uitgegeven_cent: 1250 })
    expect(s.cent).toBe(10000 + 20050 - 15000 + 5000 - 1250)
  })

  it('een telling is het nieuwe anker: wat ervoor lag telt niet meer mee', () => {
    const boekingen: KasBoeking[] = [
      begin(1, '2026-12-01T09:00:00', 10000),
      { id: 2, op: ts('2026-12-01T18:00:00'), datum: '2026-12-01', soort: 'telling', bedrag_cent: -200, geteld_cent: 21800, verwacht_cent: 22000 },
    ]
    const facturen = [
      contant(idOp('2026-12-01T11:00:00'), '2026-12-01', 120),
      contant(idOp('2026-12-01T19:00:00'), '2026-12-01', 10),     // na de telling
    ]
    const s = kasStand(boekingen, facturen)
    expect(s.anker?.id).toBe(2)
    expect(s.cent).toBe(21800 + 1000)
    expect(s.sinds.bonnen).toBe(1)
  })

  it('een bon met alleen een dag telt pas vanaf de dag na de telling', () => {
    const boekingen = [begin(1, '2026-12-01T09:00:00', 5000)]
    expect(kasStand(boekingen, [contant(11, '2026-12-01', 20)]).cent).toBe(5000)
    expect(kasStand(boekingen, [contant(11, '2026-12-02', 20)]).cent).toBe(7000)
  })

  it('op een peildatum: alleen wat er toen was', () => {
    const boekingen: KasBoeking[] = [
      begin(1, '2026-11-01T09:00:00', 10000),
      { id: 2, op: ts('2026-11-20T18:00:00'), datum: '2026-11-20', soort: 'afstorting', bedrag_cent: -8000 },
      { id: 3, op: ts('2026-12-01T18:00:00'), datum: '2026-12-01', soort: 'telling', bedrag_cent: 0, geteld_cent: 6000, verwacht_cent: 6000 },
    ]
    const facturen = [contant(idOp('2026-11-10T12:00:00'), '2026-11-10', 30), contant(idOp('2026-11-25T12:00:00'), '2026-11-25', 10)]
    expect(kasStand(boekingen, facturen, '2026-10-31').inGebruik).toBe(false)
    expect(kasStand(boekingen, facturen, '2026-11-15').cent).toBe(13000)
    expect(kasStand(boekingen, facturen, '2026-11-30').cent).toBe(10000 + 3000 - 8000 + 1000)
    expect(kasStand(boekingen, facturen, '2026-12-01').cent).toBe(6000)
    expect(kasStand(boekingen, facturen).cent).toBe(6000)
  })
})

describe('kasboek', () => {
  it('loopt van de beginstand af met de stand na elke regel', () => {
    const boekingen: KasBoeking[] = [
      begin(1, '2026-12-01T09:00:00', 10000),
      { id: 2, op: ts('2026-12-01T13:00:00'), datum: '2026-12-01', soort: 'afstorting', bedrag_cent: -5000 },
      { id: 3, op: ts('2026-12-02T18:00:00'), datum: '2026-12-02', soort: 'telling', bedrag_cent: -100, geteld_cent: 9400, verwacht_cent: 9500 },
    ]
    const facturen = [
      contant(idOp('2026-12-01T11:00:00'), '2026-12-01', 20),
      contant(idOp('2026-12-01T12:00:00'), '2026-12-01', 10),
      contant(idOp('2026-12-01T15:00:00'), '2026-12-01', 5),
      contant(idOp('2026-12-02T10:00:00'), '2026-12-02', 10),
      contant(idOp('2026-12-02T19:00:00'), '2026-12-02', 7),
    ]
    const boek = kasBoek(boekingen, facturen)
    expect(boek.map(r => [r.soort, r.cent, r.stand_cent, r.bonnen ?? null])).toEqual([
      ['begin', 0, 10000, null],
      ['verkoop', 3000, 13000, 2],          // twee bonnen vóór de afstorting
      ['afstorting', -5000, 8000, null],
      ['verkoop', 500, 8500, 1],            // dezelfde dag, na de afstorting: eigen regel
      ['verkoop', 1000, 9500, 1],
      ['telling', -100, 9400, null],
      ['verkoop', 700, 10100, 1],
    ])
    // De laatste regel is de kasstand.
    expect(boek[boek.length - 1].stand_cent).toBe(kasStand(boekingen, facturen).cent)
    expect(new Set(boek.map(r => r.sleutel)).size).toBe(boek.length)
  })

  it('zonder beginstand geen kasboek', () => {
    expect(kasBoek([], [contant(1, '2026-12-01', 5)])).toEqual([])
  })
})

describe('vastleggen', () => {
  const stand = kasStand([begin(1, '2026-12-01T09:00:00', 10000)], [])
  const leeg = kasStand([], [])

  it('leest bedragen in beide notaties', () => {
    expect(kasBedragCent('12,50')).toBe(1250)
    expect(kasBedragCent('12.5')).toBe(1250)
    expect(kasBedragCent('1.234,56')).toBe(123456)
    expect(kasBedragCent('€ 20')).toBe(2000)
    expect(kasBedragCent(0.1 + 0.2)).toBe(30)
    for (const fout of ['', 'abc', '12,345', '1,2,3', null, undefined]) expect(kasBedragCent(fout)).toBeNull()
  })

  it('zegt waarom iets niet kan', () => {
    const basis = { soort: 'afstorting' as const, bedrag: '50', datum: '2026-12-02' }
    expect(kasInvoerFout(basis, stand, '2026-12-02')).toBeNull()
    expect(kasInvoerFout(basis, leeg, '2026-12-02')).toBe('kas_fout_geen_begin')
    expect(kasInvoerFout({ ...basis, bedrag: '' }, stand, '2026-12-02')).toBe('kas_fout_bedrag')
    expect(kasInvoerFout({ ...basis, bedrag: '0' }, stand, '2026-12-02')).toBe('kas_fout_bedrag')
    expect(kasInvoerFout({ ...basis, bedrag: '100,01' }, stand, '2026-12-02')).toBe('kas_fout_meer_dan_kas')
    expect(kasInvoerFout({ ...basis, datum: '2026-12-03' }, stand, '2026-12-02')).toBe('kas_fout_toekomst')
    expect(kasInvoerFout({ ...basis, datum: '2026-11-30' }, stand, '2026-12-02')).toBe('kas_fout_voor_telling')
    expect(kasInvoerFout({ ...basis, datum: 'gisteren' }, stand, '2026-12-02')).toBe('kas_fout_datum')
    // Een opname mag meer zijn dan er in de kas zit.
    expect(kasInvoerFout({ ...basis, soort: 'opname', bedrag: '500' }, stand, '2026-12-02')).toBeNull()
    // Een uitgave vraagt een omschrijving of een factuur.
    expect(kasInvoerFout({ ...basis, soort: 'uitgave' }, stand, '2026-12-02')).toBe('kas_fout_omschrijving')
    expect(kasInvoerFout({ ...basis, soort: 'uitgave', omschrijving: 'IJs' }, stand, '2026-12-02')).toBeNull()
    expect(kasInvoerFout({ ...basis, soort: 'uitgave', inkoop_factuur_id: 9 }, stand, '2026-12-02')).toBeNull()
    // Beginstand en telling: nul mag, negatief niet.
    expect(kasInvoerFout({ soort: 'begin', bedrag: '0', datum: '2026-12-02' }, leeg, '2026-12-02')).toBeNull()
    expect(kasInvoerFout({ soort: 'telling', bedrag: '0', datum: '2026-12-02' }, leeg, '2026-12-02')).toBe('kas_fout_geen_begin')
    expect(kasInvoerFout({ soort: 'telling', bedrag: '-1', datum: '2026-12-02' }, stand, '2026-12-02')).toBe('kas_fout_bedrag')
  })

  it('bouwt de boeking met het juiste teken', () => {
    const nu = ts('2026-12-02T18:00:00')
    expect(bouwKasBoeking({ soort: 'begin', bedrag: '100', datum: '2026-12-02', door: 'jan' }, leeg, 5, nu))
      .toEqual({ id: 5, op: nu, datum: '2026-12-02', soort: 'begin', door: 'jan', bedrag_cent: 0, geteld_cent: 10000 })
    expect(bouwKasBoeking({ soort: 'afstorting', bedrag: '40', datum: '2026-12-02' }, stand, 6, nu).bedrag_cent).toBe(-4000)
    expect(bouwKasBoeking({ soort: 'opname', bedrag: '40', datum: '2026-12-02' }, stand, 7, nu).bedrag_cent).toBe(4000)
    const uit = bouwKasBoeking({ soort: 'uitgave', bedrag: '12,50', datum: '2026-12-02', omschrijving: ' IJs ', inkoop_factuur_id: 9 }, stand, 8, nu)
    expect(uit).toMatchObject({ bedrag_cent: -1250, omschrijving: 'IJs', inkoop_factuur_id: 9 })
  })

  it('een telling bevriest wat verwacht werd en het verschil', () => {
    const nu = ts('2026-12-02T18:00:00')
    const t = bouwKasBoeking({ soort: 'telling', bedrag: '98,50', datum: '2026-12-02' }, stand, 9, nu)
    expect(t).toMatchObject({ soort: 'telling', verwacht_cent: 10000, geteld_cent: 9850, bedrag_cent: -150 })
    // Na de telling is de stand wat er geteld is.
    expect(kasStand([begin(1, '2026-12-01T09:00:00', 10000), t], []).cent).toBe(9850)
  })

  it('alleen een mutatie van na de laatste telling mag nog weg', () => {
    const b1 = begin(1, '2026-12-01T09:00:00', 10000)
    const af1: KasBoeking = { id: 2, op: ts('2026-12-01T12:00:00'), datum: '2026-12-01', soort: 'afstorting', bedrag_cent: -1000 }
    const tel: KasBoeking = { id: 3, op: ts('2026-12-01T18:00:00'), datum: '2026-12-01', soort: 'telling', bedrag_cent: 0, geteld_cent: 9000, verwacht_cent: 9000 }
    const af2: KasBoeking = { id: 4, op: ts('2026-12-02T12:00:00'), datum: '2026-12-02', soort: 'afstorting', bedrag_cent: -1000 }
    const alle = [b1, af1, tel, af2]
    expect(kasBoekingVerwijderbaar(af1, alle)).toBe(false)
    expect(kasBoekingVerwijderbaar(af2, alle)).toBe(true)
    expect(kasBoekingVerwijderbaar(tel, alle)).toBe(false)
    expect(kasBoekingVerwijderbaar(b1, alle)).toBe(false)
  })
})

describe('kasverschil in het journaal', () => {
  const tel = (verschil: number): KasBoeking =>
    ({ id: 3, op: ts('2026-12-01T18:00:00'), datum: '2026-12-01', soort: 'telling', bedrag_cent: verschil, geteld_cent: 9000 + verschil, verwacht_cent: 9000 })

  it('een tekort is een kostenpost, een overschot een negatieve', () => {
    const [tekort] = kasVerschilBoeking(tel(-150), 'Kasverschil 1 december')
    expect(tekort).toMatchObject({
      datum: '2026-12-01', dagboek: 'memoriaal', bron: 'kas', bron_id: 3, kostensoort: KOSTENSOORT_KASVERSCHIL,
      netto_cent: 150, btw_cent: 0, bruto_cent: 150,
    })
    expect(kasVerschilBoeking(tel(40), 'x')[0].netto_cent).toBe(-40)
  })

  it('geen verschil of geen telling = geen regel', () => {
    expect(kasVerschilBoeking(tel(0), 'x')).toEqual([])
    expect(kasVerschilBoeking({ ...tel(-10), soort: 'afstorting' }, 'x')).toEqual([])
  })
})

describe('bank: afstorting of opname bij een transactie', () => {
  const af = (id: number, datum: string, cent: number): KasBoeking =>
    ({ id, op: ts(`${datum}T17:00:00`), datum, soort: 'afstorting', bedrag_cent: -cent })
  const op = (id: number, datum: string, cent: number): KasBoeking =>
    ({ id, op: ts(`${datum}T09:00:00`), datum, soort: 'opname', bedrag_cent: cent })

  it('vindt de afstorting van hetzelfde bedrag, kort ervoor', () => {
    const boekingen = [af(1, '2026-11-20', 30000), af(2, '2026-12-01', 30000), af(3, '2026-12-01', 25000)]
    const tx = { type: 'C', bedrag: 300, datum: '2026-12-03' }
    expect(kasKandidaatVoorTx(tx, boekingen, {})?.id).toBe(2)             // de dichtstbijzijnde
    expect(kasKandidaatVoorTx(tx, boekingen, { a: { soort: 'kas', kasId: 2 } })?.id).toBe(1)   // die hangt al ergens aan
    expect(kasKandidaatVoorTx({ ...tx, bedrag: 300.01 }, boekingen, {})).toBeNull()
  })

  it('niet te lang geleden, niet na de bijschrijving, geen storno, geen afschrijving', () => {
    const boekingen = [af(1, '2026-11-01', 10000)]
    expect(kasKandidaatVoorTx({ type: 'C', bedrag: 100, datum: '2026-11-15' }, boekingen, {})?.id).toBe(1)
    expect(kasKandidaatVoorTx({ type: 'C', bedrag: 100, datum: `2026-11-${1 + KAS_BANK_MAX_DAGEN + 1}` }, boekingen, {})).toBeNull()
    expect(kasKandidaatVoorTx({ type: 'C', bedrag: 100, datum: '2026-10-31' }, boekingen, {})).toBeNull()
    expect(kasKandidaatVoorTx({ type: 'C', bedrag: 100, datum: '2026-11-02', storno: true }, boekingen, {})).toBeNull()
    expect(kasKandidaatVoorTx({ type: 'D', bedrag: 100, datum: '2026-11-02' }, boekingen, {})).toBeNull()
  })

  it('een afschrijving hoort bij een opname die er daarna in ging', () => {
    const boekingen = [op(5, '2026-12-02', 20000)]
    expect(kasKandidaatVoorTx({ type: 'D', bedrag: 200, datum: '2026-12-01' }, boekingen, {})?.id).toBe(5)
    expect(kasKandidaatVoorTx({ type: 'D', bedrag: 200, datum: '2026-12-03' }, boekingen, {})).toBeNull()
  })

  it('leest de gekoppelde kasboekingen uit bank_koppelingen', () => {
    expect([...gekoppeldeKasIds({ a: { soort: 'kas', kasId: 4 }, b: { soort: 'verkoop', factuurId: 4 }, c: null })]).toEqual([4])
    expect(gekoppeldeKasIds(null).size).toBe(0)
  })
})

describe('een banktransactie die nog niet in de kas stond', () => {
  const b1 = begin(1, '2026-12-01T09:00:00', 50000)
  const nu = ts('2026-12-10T10:00:00')
  const o = { door: 'jan', correctieOmschrijving: 'Kasverschil gecorrigeerd' }

  it('na de laatste telling: een gewone afstorting, de kas zakt', () => {
    const stand = kasStand([b1], [])
    const r = kasBoekingVoorTx({ type: 'C', bedrag: 300, datum: '2026-12-05', omschrijving: 'Storting' }, stand, 9, nu, o)!
    expect(r.achteraf).toBe(false)
    expect(r.correctie).toEqual([])
    expect(r.boeking).toMatchObject({ id: 9, op: nu, datum: '2026-12-05', soort: 'afstorting', bedrag_cent: -30000, via_bank: true, door: 'jan', omschrijving: 'Storting' })
    expect(kasStand([b1, r.boeking], []).cent).toBe(20000)
  })

  it('van vóór de telling: de stand blijft, het kasverschil wordt gecorrigeerd', () => {
    const tel: KasBoeking = { id: 2, op: ts('2026-12-06T18:00:00'), datum: '2026-12-06', soort: 'telling', bedrag_cent: -30000, geteld_cent: 20000, verwacht_cent: 50000 }
    const stand = kasStand([b1, tel], [])
    const r = kasBoekingVoorTx({ type: 'C', bedrag: 300, datum: '2026-12-05' }, stand, 9, nu, o)!
    expect(r.achteraf).toBe(true)
    expect(Date.parse(r.boeking.op)).toBeLessThan(Date.parse(tel.op))
    // De la is al geteld: er verandert niets aan wat er nu in ligt.
    expect(kasStand([b1, tel, r.boeking], []).cent).toBe(20000)
    // Het tekort van € 300 was geen kostenpost: tekort + correctie = 0.
    const [tekort] = kasVerschilBoeking(tel, 'x')
    expect(r.correctie).toHaveLength(1)
    expect(r.correctie[0]).toMatchObject({ dagboek: 'memoriaal', bron: 'kas', bron_id: 9, kostensoort: KOSTENSOORT_KASVERSCHIL, datum: '2026-12-06' })
    expect(tekort.netto_cent + r.correctie[0].netto_cent).toBe(0)
  })

  it('op de dag van de telling zelf telt hij als ervoor', () => {
    const tel: KasBoeking = { id: 2, op: ts('2026-12-06T08:00:00'), datum: '2026-12-06', soort: 'telling', bedrag_cent: 0, geteld_cent: 50000, verwacht_cent: 50000 }
    const r = kasBoekingVoorTx({ type: 'C', bedrag: 100, datum: '2026-12-06' }, kasStand([b1, tel], []), 9, nu, o)!
    expect(r.achteraf).toBe(true)
    expect(Date.parse(r.boeking.op)).toBeLessThan(Date.parse(tel.op))
  })

  it('vóór de beginstand: geen correctie (er is geen kasverschil geboekt)', () => {
    const r = kasBoekingVoorTx({ type: 'C', bedrag: 100, datum: '2026-11-30' }, kasStand([b1], []), 9, nu, o)!
    expect(r.achteraf).toBe(true)
    expect(r.correctie).toEqual([])
    expect(kasStand([b1, r.boeking], []).cent).toBe(50000)
  })

  it('een afschrijving wordt een opname; de correctie draait om', () => {
    const tel: KasBoeking = { id: 2, op: ts('2026-12-06T18:00:00'), datum: '2026-12-06', soort: 'telling', bedrag_cent: 20000, geteld_cent: 70000, verwacht_cent: 50000 }
    const r = kasBoekingVoorTx({ type: 'D', bedrag: 200, datum: '2026-12-04' }, kasStand([b1, tel], []), 9, nu, o)!
    expect(r.boeking).toMatchObject({ soort: 'opname', bedrag_cent: 20000 })
    expect(kasVerschilBoeking(tel, 'x')[0].netto_cent + r.correctie[0].netto_cent).toBe(0)
  })

  it('zonder kas, zonder bedrag of zonder datum: niets', () => {
    expect(kasBoekingVoorTx({ type: 'C', bedrag: 100, datum: '2026-12-05' }, kasStand([], []), 9, nu, o)).toBeNull()
    expect(kasBoekingVoorTx({ type: 'C', bedrag: 0, datum: '2026-12-05' }, kasStand([b1], []), 9, nu, o)).toBeNull()
    expect(kasBoekingVoorTx({ type: 'C', bedrag: 100, datum: '' }, kasStand([b1], []), 9, nu, o)).toBeNull()
  })
})

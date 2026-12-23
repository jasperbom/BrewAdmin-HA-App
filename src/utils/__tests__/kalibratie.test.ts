import { describe, it, expect } from 'vitest'
import {
  MEETMIDDEL_SOORTEN, KALIBRATIE_INTERVAL, KALIBRATIE_WAARSCHUW_DAGEN, intervalVan, laatsteControle,
  kalibratieStatus, beoordeelMeting, voorgesteldOordeel, controleFout, bouwControle, metControle,
  meetmiddelenMetAandacht, meetmiddelFout, type Meetmiddel,
} from '../kalibratie'

const VANDAAG = '2026-12-02'
const mm = (over: Partial<Meetmiddel> = {}): Meetmiddel => ({
  id: 1, naam: 'pH-meter', soort: 'ph', interval_dagen: 30, tolerantie: 0.05, controles: [], ...over,
})

describe('interval en laatste controle', () => {
  it('elke soort heeft een voorgesteld interval; het ingestelde gaat voor', () => {
    for (const s of MEETMIDDEL_SOORTEN) expect(KALIBRATIE_INTERVAL[s]).toBeGreaterThan(0)
    expect(intervalVan(mm({ interval_dagen: 7 }))).toBe(7)
    expect(intervalVan(mm({ interval_dagen: 0 }))).toBe(30)            // ongeldig: het voorstel van de soort
    expect(intervalVan({ soort: 'thermometer', interval_dagen: NaN })).toBe(365)
  })
  it('de laatste controle is de jongste datum; bij gelijke datum de laatst vastgelegde', () => {
    const m = mm({ controles: [
      { datum: '2026-10-01', oordeel: 'goed' },
      { datum: '2026-11-15', oordeel: 'afgekeurd', opmerking: 'drift' },
      { datum: '2026-11-15', oordeel: 'bijgesteld', opmerking: 'opnieuw gekalibreerd' },
      { datum: 'onzin', oordeel: 'goed' },
    ] })
    expect(laatsteControle(m)?.oordeel).toBe('bijgesteld')
    expect(laatsteControle(mm())).toBeNull()
    expect(laatsteControle(null)).toBeNull()
  })
})

describe('kalibratieStatus', () => {
  const met = (datum: string, oordeel: any = 'goed', interval = 30) =>
    kalibratieStatus(mm({ interval_dagen: interval, controles: [{ datum, oordeel }] }), VANDAAG)
  it('nog nooit gecontroleerd', () => {
    expect(kalibratieStatus(mm(), VANDAAG)).toEqual({ stand: 'nooit', volgende: null, dagen: null, laatste: null })
  })
  it('in orde, binnenkort en verlopen op de dag nauwkeurig', () => {
    expect(met('2026-11-30')).toMatchObject({ stand: 'in_orde', volgende: '2026-12-30', dagen: 28 })
    expect(met('2026-11-16')).toMatchObject({ stand: 'binnenkort', volgende: '2026-12-16', dagen: KALIBRATIE_WAARSCHUW_DAGEN })
    expect(met('2026-11-02')).toMatchObject({ stand: 'binnenkort', volgende: '2026-12-02', dagen: 0 })   // vandaag is de laatste dag
    expect(met('2026-11-01')).toMatchObject({ stand: 'verlopen', volgende: '2026-12-01', dagen: -1 })
  })
  it('over een jaargrens en een schrikkeldag', () => {
    expect(kalibratieStatus(mm({ soort: 'thermometer', interval_dagen: 365, controles: [{ datum: '2027-12-31', oordeel: 'goed' }] }), '2028-01-01').volgende).toBe('2028-12-30')
    expect(kalibratieStatus(mm({ interval_dagen: 1, controles: [{ datum: '2028-02-28', oordeel: 'goed' }] }), '2028-02-28').volgende).toBe('2028-02-29')
  })
  it('afgekeurd blijft afgekeurd tot een nieuwe controle goed is', () => {
    expect(met('2026-12-01', 'afgekeurd').stand).toBe('afgekeurd')
    const hersteld = kalibratieStatus(mm({ controles: [{ datum: '2026-12-01', oordeel: 'afgekeurd' }, { datum: '2026-12-02', oordeel: 'bijgesteld' }] }), VANDAAG)
    expect(hersteld.stand).toBe('in_orde')
  })
})

describe('de meting', () => {
  it('afwijking en tolerantie', () => {
    expect(beoordeelMeting(7, 7.03, 0.05)).toEqual({ afwijking: 0.03, binnen: true })
    expect(beoordeelMeting(7, 6.9, 0.05)).toEqual({ afwijking: -0.1, binnen: false })
    expect(beoordeelMeting(0, 0.5, 0.5)).toEqual({ afwijking: 0.5, binnen: true })       // precies op de grens
    expect(beoordeelMeting('1,000', '1,002', '0,001')).toEqual({ afwijking: 0.002, binnen: false })
    expect(beoordeelMeting(0.1, 0.3, 0.2)).toEqual({ afwijking: 0.2, binnen: true })     // 0,3 − 0,1 is geen 0,19999…
  })
  it('zonder meting of tolerantie geen oordeel', () => {
    expect(beoordeelMeting('', 7, 0.05)).toEqual({ afwijking: null, binnen: null })
    expect(beoordeelMeting(7, 7.1, '')).toEqual({ afwijking: 0.1, binnen: null })
    expect(voorgesteldOordeel({ afwijking: 0.1, binnen: null })).toBeNull()
    expect(voorgesteldOordeel({ afwijking: 0.01, binnen: true })).toBe('goed')
    expect(voorgesteldOordeel({ afwijking: 0.5, binnen: false })).toBe('afgekeurd')
  })
})

describe('een controle vastleggen', () => {
  it('fouten: datum, toekomst, en een afkeuring of bijstelling zonder uitleg', () => {
    expect(controleFout({ datum: '', oordeel: 'goed' }, VANDAAG)).toBe('kal_fout_datum')
    expect(controleFout({ datum: '2026-12-03', oordeel: 'goed' }, VANDAAG)).toBe('kal_fout_toekomst')
    expect(controleFout({ datum: VANDAAG, oordeel: 'afgekeurd' }, VANDAAG)).toBe('kal_fout_opmerking')
    expect(controleFout({ datum: VANDAAG, oordeel: 'bijgesteld', opmerking: '  ' }, VANDAAG)).toBe('kal_fout_opmerking')
    expect(controleFout({ datum: VANDAAG, oordeel: 'x' as any }, VANDAAG)).toBe('kal_fout_oordeel')
    expect(controleFout({ datum: VANDAAG, oordeel: 'goed' }, VANDAAG)).toBeNull()
    expect(controleFout({ datum: VANDAAG, oordeel: 'afgekeurd', opmerking: 'elektrode versleten' }, VANDAAG)).toBeNull()
  })
  it('bevriest afwijking en tolerantie; lege velden komen niet mee', () => {
    expect(bouwControle({ datum: '2026-12-02', referentie: '7', gemeten: '7,03', oordeel: 'goed', door: ' Jasper ' }, mm())).toEqual({
      datum: '2026-12-02', referentie: 7, gemeten: 7.03, afwijking: 0.03, tolerantie: 0.05, oordeel: 'goed', door: 'Jasper',
    })
    expect(bouwControle({ datum: '2026-12-02T10:00', oordeel: 'goed' }, mm())).toEqual({ datum: '2026-12-02', oordeel: 'goed' })
  })
  it('komt op het juiste meetmiddel, de rest blijft zoals het is', () => {
    const lijst = [mm(), mm({ id: 2, naam: 'Thermometer', soort: 'thermometer' })]
    const na = metControle(lijst, 2, { datum: VANDAAG, oordeel: 'goed' })
    expect(na[0]).toBe(lijst[0])
    expect(na[1].controles).toEqual([{ datum: VANDAAG, oordeel: 'goed' }])
    expect(lijst[1].controles).toEqual([])                              // de invoer is niet aangeraakt
  })
})

describe('wat aandacht vraagt', () => {
  it('afgekeurd, verlopen, nooit en binnenkort — het dringendste eerst; in orde en gearchiveerd niet', () => {
    const lijst = [
      mm({ id: 1, naam: 'In orde', controles: [{ datum: '2026-11-30', oordeel: 'goed' }] }),
      mm({ id: 2, naam: 'Binnenkort', controles: [{ datum: '2026-11-10', oordeel: 'goed' }] }),
      mm({ id: 3, naam: 'Nooit' }),
      mm({ id: 4, naam: 'Verlopen', controles: [{ datum: '2026-09-01', oordeel: 'goed' }] }),
      mm({ id: 5, naam: 'Afgekeurd', controles: [{ datum: '2026-12-01', oordeel: 'afgekeurd' }] }),
      mm({ id: 6, naam: 'Weg', gearchiveerd: true }),
      mm({ id: 7, naam: '  ' }),
    ]
    expect(meetmiddelenMetAandacht(lijst, VANDAAG).map(x => [x.meetmiddel.naam, x.status.stand])).toEqual([
      ['Afgekeurd', 'afgekeurd'], ['Verlopen', 'verlopen'], ['Nooit', 'nooit'], ['Binnenkort', 'binnenkort'],
    ])
    expect(meetmiddelenMetAandacht(null, VANDAAG)).toEqual([])
  })
})

describe('een meetmiddel opslaan', () => {
  it('naam, soort, interval en tolerantie', () => {
    expect(meetmiddelFout({ naam: ' ', soort: 'ph', interval_dagen: 30 }, [])).toBe('kal_fout_naam')
    expect(meetmiddelFout({ naam: 'x', soort: 'laser' as any, interval_dagen: 30 }, [])).toBe('kal_fout_soort')
    expect(meetmiddelFout({ naam: 'x', soort: 'ph', interval_dagen: 0 }, [])).toBe('kal_fout_interval')
    expect(meetmiddelFout({ naam: 'x', soort: 'ph', interval_dagen: 30, tolerantie: -1 }, [])).toBe('kal_fout_tolerantie')
    expect(meetmiddelFout({ naam: 'x', soort: 'ph', interval_dagen: 30, tolerantie: null }, [])).toBeNull()
  })
  it('een naam die al bestaat (hoofdletters tellen niet); zichzelf en een gearchiveerde mag', () => {
    const bestaande = [mm(), mm({ id: 2, naam: 'Oud', gearchiveerd: true })]
    expect(meetmiddelFout({ naam: 'PH-METER', soort: 'ph', interval_dagen: 30 }, bestaande)).toBe('kal_fout_dubbel')
    expect(meetmiddelFout({ id: 1, naam: 'pH-meter', soort: 'ph', interval_dagen: 30 }, bestaande)).toBeNull()
    expect(meetmiddelFout({ naam: 'oud', soort: 'ph', interval_dagen: 30 }, bestaande)).toBeNull()
  })
})

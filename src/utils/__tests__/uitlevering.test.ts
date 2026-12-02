import { describe, it, expect } from 'vitest'
import { bouwVerkoopUitleveringen } from '../uitlevering'
import type { Locatie } from '../../types'

const LOCATIES: Locatie[] = [
  { id: 1, naam: 'AGP', is_agp: true },
  { id: 2, naam: 'Proeflokaal' },
  { id: 3, naam: 'Depot' },
]
const afv: any = { id: 10, batch_id: 100, hoeveelheid: 48, aantal: 48, verpakking_type: 'fles', inhoud_per_eenheid: 0.33, tht: '2027-01-01' }
const batch: any = { id: 100, naam: 'Blond', ABV: 6 }
// 30 naar het proeflokaal en 6 naar het depot uitgeslagen: 12 in de AGP.
const verplaatsingen: any[] = [
  { id: 1, afvulling_id: 10, batch_id: 100, aantal: 30, van_locatie_id: 1, naar_locatie_id: 2, datum: '2026-09-01' },
  { id: 2, afvulling_id: 10, batch_id: 100, aantal: 6, van_locatie_id: 1, naar_locatie_id: 3, datum: '2026-09-01' },
]
const ctx = (over: any = {}) => ({
  afvullingen: [afv], batches: [batch], locaties: LOCATIES, uit: [], verplaatsingen, afboekingen: [],
  datum: '2026-09-23', nu: '2026-09-23T10:00:00.000Z', ...over,
})
const pick = (over: any = {}) => ({ id: 1, afvulling_id: 10, batch_id: 100, aantal: 10, ...over })

describe('bouwVerkoopUitleveringen', () => {
  it('binnenland levert uit vrije voorraad, over meerdere locaties', () => {
    const r = bouwVerkoopUitleveringen([pick({ aantal: 34 })], { type_uitlevering: 'binnenland', bestemming_naam: 'Café' }, ctx(), 500)
    expect(r.tekort).toBe(0)
    expect(r.uitleveringen.map(u => [u.id, u.bron_locatie_id, u.aantal, u.accijns_betaald])).toEqual([[500, 2, 30, true], [501, 3, 4, true]])
    expect(r.pickResult[1]).toEqual({ uitlevering_ids: [500, 501], accijns_ids: [] })
    expect(r.uitleveringen[0]).toMatchObject({ type_uitlevering: 'binnenland', bestemming_naam: 'Café', datum: '2026-09-23' })
  })

  it('bier dat niet verkocht mag worden levert niets uit, ook niet met een oude reservering', () => {
    // De picklijst reserveerde 10 stuks; daarna zette een incident het lot op slot.
    for (const vlag of [{ geblokkeerd: true, geblokkeerd_reden: 'incident' }, { in_quarantaine: true }, { etiket_volgt: true }]) {
      const r = bouwVerkoopUitleveringen([pick()], { type_uitlevering: 'binnenland' }, ctx({ afvullingen: [{ ...afv, ...vlag }] }), 1)
      expect(r.uitleveringen).toEqual([])
      expect(r.tekort).toBe(10)
      expect(r.nietVrij).toEqual([10])
      expect(r.pickResult[1]).toBeUndefined()
    }
    // Ook export gaat niet uit een geblokkeerd lot.
    const exp = bouwVerkoopUitleveringen([pick()], { type_uitlevering: 'export' }, ctx({ afvullingen: [{ ...afv, geblokkeerd: true }] }), 1)
    expect(exp.uitleveringen).toEqual([])
    // Een vrij lot naast een geblokkeerd lot: alleen het vrije levert uit.
    const ander = { ...afv, id: 11, geblokkeerd: true }
    const mix = bouwVerkoopUitleveringen([pick(), pick({ id: 2, afvulling_id: 11, aantal: 6 })], {}, ctx({ afvullingen: [afv, ander] }), 1)
    expect(mix.uitleveringen.map(u => u.afvulling_id)).toEqual([10])
    expect(mix.tekort).toBe(6)
    expect(mix.nietVrij).toEqual([11])
    // Gewoon vrij: geen melding.
    expect(bouwVerkoopUitleveringen([pick()], {}, ctx(), 1).nietVrij).toEqual([])
  })

  it('binnenland pakt nooit uit de AGP, ook niet zakelijk: het tekort blijft staan', () => {
    const r = bouwVerkoopUitleveringen([pick({ aantal: 40 })], { type_uitlevering: 'binnenland' }, ctx(), 1)
    expect(r.uitleveringen.every(u => u.bron_locatie_id !== 1)).toBe(true)
    expect(r.tekort).toBe(4)
  })

  it('een expliciet gekozen AGP-bron wordt bij binnenland geweigerd', () => {
    const r = bouwVerkoopUitleveringen([pick({ bron_locatie_id: 1 })], {}, ctx(), 1)
    expect(r.uitleveringen).toEqual([])
    expect(r.tekort).toBe(10)
  })

  it('export mag de rest uit de AGP halen, zonder accijns', () => {
    const r = bouwVerkoopUitleveringen([pick({ aantal: 40 })], { type_uitlevering: 'export', bestemming_land: 'BE' }, ctx(), 1)
    expect(r.tekort).toBe(0)
    expect(r.uitleveringen.map(u => [u.bron_locatie_id, u.aantal, u.accijns_betaald])).toEqual([[2, 30, true], [3, 6, true], [1, 4, false]])
    expect(r.pickResult[1].accijns_ids).toEqual([])
  })

  it('twee picks op dezelfde afvulling zien elkaars uitlevering', () => {
    const r = bouwVerkoopUitleveringen([pick({ id: 1, aantal: 30 }), pick({ id: 2, aantal: 6 })], {}, ctx(), 1)
    expect(r.uitleveringen.map(u => [u.bron_locatie_id, u.aantal])).toEqual([[2, 30], [3, 6]])
    expect(r.tekort).toBe(0)
  })

  it('onbekende afvulling telt als tekort', () => {
    expect(bouwVerkoopUitleveringen([pick({ afvulling_id: 99 })], {}, ctx(), 1).tekort).toBe(10)
  })

  // Een vooruitgedateerde uitslag ligt op de verkoopdatum nog niet vrij. Werd
  // hij toch meegeteld, dan zette voorraadPerLocatie de verkoop (die vóór de
  // uitslag gesorteerd wordt) stil op nul en bleef de voorraad staan.
  it('put niet uit een uitslag die pas na de verkoopdatum gedateerd is', () => {
    const later = [{ id: 3, afvulling_id: 10, batch_id: 100, aantal: 24, van_locatie_id: 1, naar_locatie_id: 2, datum: '2026-09-24' }]
    const r = bouwVerkoopUitleveringen([pick({ aantal: 24 })], {}, ctx({ verplaatsingen: later }), 1)
    expect(r.uitleveringen).toEqual([])
    expect(r.tekort).toBe(24)
    // Op of na de uitslagdatum wel.
    expect(bouwVerkoopUitleveringen([pick({ aantal: 24 })], {}, ctx({ verplaatsingen: later, datum: '2026-09-24' }), 1).tekort).toBe(0)
  })
})

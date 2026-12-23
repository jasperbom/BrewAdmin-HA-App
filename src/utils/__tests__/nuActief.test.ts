import { describe, it, expect } from 'vitest'
import { nuActiefZichtbaar, attentieIngekort, ATTENTIE_KORT } from '../nuActief'

describe('nuActiefZichtbaar', () => {
  const chips = [
    { key: 'a', soort: 'stap', batchId: 10 },
    { key: 'b', soort: 'brouwen', batchId: 11 },
    { key: 'c', soort: 'alarm', batchId: 10 },
    { key: 'd', soort: 'webshop' },
    { key: 'e', soort: 'carboniseren', batchId: 10 },
    { key: 'f', soort: 'waarschuwing', batchId: 10 },
  ]
  it('buiten een batchpagina staat alles er', () => {
    expect(nuActiefZichtbaar(chips, null)).toEqual(chips)
    expect(nuActiefZichtbaar(chips, undefined)).toEqual(chips)
    expect(nuActiefZichtbaar(null, 10)).toEqual([])
  })
  it('op de batchpagina verdwijnen de chips over díe batch, behalve een storing', () => {
    expect(nuActiefZichtbaar(chips, 10).map(c => c.key)).toEqual(['b', 'c', 'd', 'f'])
    expect(nuActiefZichtbaar(chips, 11).map(c => c.key)).toEqual(['a', 'c', 'd', 'e', 'f'])
    expect(nuActiefZichtbaar(chips, 99)).toEqual(chips)
  })
})

describe('attentieIngekort', () => {
  const punten = (n: number, rood = 0) => Array.from({ length: n }, (_, i) => ({ id: i, ...(i < rood ? { kleur: 'rood' } : {}) }))
  it('tot en met vier punten staat alles open (voor één extra klap je niet in)', () => {
    for (const n of [0, 1, 3, 4]) expect(attentieIngekort(punten(n))).toEqual({ zichtbaar: punten(n), rest: [] })
  })
  it('daarboven drie zichtbaar en de rest achter "nog n"', () => {
    const r = attentieIngekort(punten(7))
    expect(r.zichtbaar).toHaveLength(ATTENTIE_KORT)
    expect(r.rest).toHaveLength(4)
    expect([...r.zichtbaar, ...r.rest]).toEqual(punten(7))     // niets kwijt, zelfde volgorde
  })
  it('een rood punt wordt nooit verborgen', () => {
    const r = attentieIngekort(punten(8, 5))
    expect(r.zichtbaar).toHaveLength(5)
    expect(r.rest.every(p => p.kleur !== 'rood')).toBe(true)
    // Vijf rode en één oranje: alles open.
    expect(attentieIngekort(punten(6, 5)).rest).toEqual([])
  })
  it('leeg of ontbrekend', () => {
    expect(attentieIngekort(null)).toEqual({ zichtbaar: [], rest: [] })
  })
})

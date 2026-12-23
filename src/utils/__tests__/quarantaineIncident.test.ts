import { describe, it, expect } from 'vitest'
import { magAfvullingRegistreren } from '../afvulsessie'
import { afvulVlaggen, houdtestVoorBatch, houdtestAanDeBeurt, teEtiketteren } from '../houdtest'
import { blokkeerVoorIncident, deblokkeerIncident, blokkeerNieuweAfvulling, herblokkeer } from '../incident'
import { afvullingenSindsLaatsteGoedkeuring, afvullingVerkoopbaar } from '../haccp'
import { lokaleDag } from '../format'

const sessie: any = {id: 1, batch_id: 10, lotcode: 'L10', status: 'open', start: '2026-12-01T09:00:00.000Z', ccp2: 'lege_flessen', houdtest_dagen: 14, etiketteren: 'na_vrijgave'}
const veilig = (id: number, extra: any = {}): any => ({id, batch_id: 10, sessie_ids: [1], soort: 'veiligheid', status: 'open', ...extra})
const afv = (id: number, extra: any = {}): any => ({id, batch_id: 10, sessie_id: 1, aantal: 50, ...extra})

describe('etiketteren na de vrijgave', () => {
  it('vraagt tijdens het afvullen niet om een etiketcontrole', () => {
    expect(magAfvullingRegistreren(sessie, [], [], 5)).toEqual(magAfvullingRegistreren(sessie, [], [], ''))
    const tijdens = magAfvullingRegistreren({...sessie, etiketteren: 'afvullen'}, [], [], 5)
    expect(tijdens).not.toEqual(magAfvullingRegistreren(sessie, [], [], 5))
  })
})

describe('veiligheidsincident', () => {
  it('blokkeert ook bier dat daarna nog wordt afgevuld', () => {
    const nieuw = blokkeerNieuweAfvulling(afv(2), [veilig(100)])
    expect(nieuw.geblokkeerd).toBe(true)
    expect(nieuw.geblokkeerd_incident_id).toBe(100)
    expect(afvullingVerkoopbaar(nieuw)).toBe(false)
  })
  it('laat een kwaliteitsklacht, een onterechte melding en een andere batch erbuiten', () => {
    const a = afv(2)
    expect(blokkeerNieuweAfvulling(a, [veilig(1, {soort: 'kwaliteit'}), veilig(2, {onterecht: true}), veilig(3, {batch_id: 11, sessie_ids: [9]})]).geblokkeerd).toBeFalsy()
    expect(blokkeerNieuweAfvulling(a, null)).toEqual(a)
  })
  it('het ene opheffen maakt bier onder het andere niet vrij', () => {
    const beide = [veilig(100), veilig(101)]
    let lijst: any[] = beide.reduce((l, i) => blokkeerVoorIncident(l, i), [afv(1)])
    lijst = herblokkeer(deblokkeerIncident(lijst, 100, '2026-12-02'), beide, 100)
    expect(lijst[0].geblokkeerd).toBe(true)
    expect(lijst[0].geblokkeerd_incident_id).toBe(101)
    lijst = herblokkeer(deblokkeerIncident(lijst, 101, '2026-12-03'), [veilig(100, {onterecht: true}), veilig(101)], 101)
    expect(lijst[0].geblokkeerd).toBeFalsy()
  })
})

describe('afgebroken sessie met bier in quarantaine', () => {
  const af = {...sessie, status: 'afgebroken'}
  const bier = afv(1, afvulVlaggen(sessie, {}))
  it('blijft bij de houdtest en bij het etiketteren staan', () => {
    expect(houdtestVoorBatch(10, [af], [], [bier])).not.toBeNull()
    expect(houdtestAanDeBeurt([{id: 10}] as any, [af], [], '2027-02-01', [bier])).toHaveLength(1)
    expect(teEtiketteren(10, [af], [{...bier, in_quarantaine: false}])).toHaveLength(1)
  })
  it('telt niet zonder afgevuld bier', () => {
    expect(houdtestVoorBatch(10, [af], [], [])).toBeNull()
  })
})

describe('afkeur bij de sluitcontrole', () => {
  const s: any = {id: 1, batch_id: 10, start: '2026-12-01T08:00:10.000', ccp2: 'sluitcontrole'}
  const goed: any = {id: 1, sessie_id: 1, aanleiding: 'start', resultaat: 'goedgekeurd', paraaf: {tijdstip: '2026-12-01T10:30:20.000'}}
  it('neemt mee wat in dezelfde minuut als de laatste goedkeuring gevuld is, en wat geen tijd heeft', () => {
    const vul: any[] = [
      {id: 6, sessie_id: 1, datum: '2026-12-01', tijd: '10:29'}, {id: 7, sessie_id: 1, datum: '2026-12-01', tijd: '10:30'},
      {id: 8, sessie_id: 1, datum: '2026-12-01', tijd: '10:45'}, {id: 9, sessie_id: 1, datum: '', tijd: ''}]
    const uit = afvullingenSindsLaatsteGoedkeuring(s, vul, [goed], '2026-12-01T11:00:00.000')
    expect(uit.map((x: any) => x.id ?? x)).toEqual([7, 8, 9])
  })
})

describe('lokaleDag', () => {
  it('geeft de dag van hier, niet die van UTC', () => {
    const d = new Date(2026, 11, 2, 0, 30)
    expect(lokaleDag(d.toISOString())).toBe('2026-12-02')
    expect(lokaleDag('2026-12-02')).toBe('2026-12-02')
    expect(lokaleDag(null)).toBe('')
  })
})

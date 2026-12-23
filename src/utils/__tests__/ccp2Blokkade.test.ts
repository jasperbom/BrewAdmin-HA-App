import { describe, it, expect } from 'vitest'
import { ccp2AlsBlokkade, ccp2Blokkades, geefCcp2Vrij, isCcp2Geblokkeerd } from '../ccp2Blokkade'
import { afvullingNietVrij, afvullingVerkoopbaar, bouwAfwijking } from '../haccp'
import nl from '../../i18n/nl.json'

const ccp2 = (id: number, extra: any = {}): any => ({
  id, batch_id: 10, sessie_id: 1, lotcode: 'L10', hoeveelheid: 50,
  geblokkeerd: true, geblokkeerd_reden: 'ccp2_afgekeurd', geblokkeerd_controle_id: 7, ...extra,
})
const veilig = (extra: any = {}): any => ({id: 100, batch_id: 10, sessie_ids: [1], soort: 'veiligheid', status: 'open', ...extra})

describe('ccp2Blokkades', () => {
  it('bundelt per lotcode, met wat er nog is en de maatregel van de afkeuring', () => {
    const uit = ccp2Blokkades(10, {
      afvullingen: [ccp2(1), ccp2(2, {hoeveelheid: 20}), ccp2(3, {sessie_id: 2, lotcode: 'L10-B2'}), ccp2(4, {batch_id: 11})],
      sluitcontroles: [{id: 7, capa_id: 33} as any],
      uit: [{id: 1, afvulling_id: 1, hoeveelheid: 5} as any],
      afboekingen: [{id: 1, afvulling_id: 2, hoeveelheid: 2} as any],
    })
    expect(uit.map(b => [b.lotcode, b.stuks, b.afvullingIds, b.capaId])).toEqual([
      ['L10', 63, [1, 2], 33], ['L10-B2', 50, [3], 33],
    ])
  })
  it('noemt niets wat al vernietigd is of om een andere reden dicht staat', () => {
    expect(ccp2Blokkades(10, {
      afvullingen: [ccp2(1), ccp2(2, {geblokkeerd_reden: 'incident'}), ccp2(3, {geblokkeerd_reden: 'houdtest'}), ccp2(4, {geblokkeerd: false})],
      afboekingen: [{id: 1, afvulling_id: 1, hoeveelheid: 50} as any],
    })).toEqual([])
    expect(ccp2Blokkades(10, {})).toEqual([])
  })
  it('een oude blokkade zonder reden is een CCP 2-blokkade', () => {
    expect(isCcp2Geblokkeerd({geblokkeerd: true})).toBe(true)
    expect(isCcp2Geblokkeerd({geblokkeerd: false, geblokkeerd_reden: 'ccp2_afgekeurd'})).toBe(false)
  })
})

describe('geefCcp2Vrij', () => {
  it('maakt alleen de genoemde afvullingen verkoopbaar en onthoudt de afwijking', () => {
    const [a, b] = geefCcp2Vrij([ccp2(1), ccp2(2)], [1], 5, '2026-12-23T10:00:00.000Z')
    expect(afvullingVerkoopbaar(a)).toBe(true)
    expect(a).toMatchObject({geblokkeerd: false, deblokkeerd_afwijking_id: 5, deblokkeerd_op: '2026-12-23T10:00:00.000Z'})
    expect(a).not.toHaveProperty('geblokkeerd_reden')
    expect(a).not.toHaveProperty('geblokkeerd_controle_id')
    expect(b.geblokkeerd).toBe(true)
  })
  it('houdt bier onder een veiligheidsincident dicht, op naam van dat incident', () => {
    const [a] = geefCcp2Vrij([ccp2(1)], [1], 5, 'nu', [veilig()])
    expect(a).toMatchObject({geblokkeerd: true, geblokkeerd_reden: 'incident', geblokkeerd_incident_id: 100})
    expect(geefCcp2Vrij([ccp2(1)], [1], 5, 'nu', [veilig({onterecht: true})])[0].geblokkeerd).toBe(false)
  })
  it('laat een afgekeurde houdtest, de quarantaine en het etiket staan', () => {
    const houdtest = ccp2(1, {geblokkeerd_reden: 'houdtest'})
    expect(geefCcp2Vrij([houdtest], [1], 5, 'nu')[0]).toBe(houdtest)
    expect(afvullingNietVrij(geefCcp2Vrij([ccp2(1, {in_quarantaine: true})], [1], 5, 'nu')[0])).toBe('quarantaine')
    expect(afvullingNietVrij(geefCcp2Vrij([ccp2(1, {etiket_volgt: true})], [1], 5, 'nu')[0])).toBe('etiket')
  })
})

describe('de afwijking', () => {
  const blok = ccp2AlsBlokkade({sleutel: '1', sessieId: 1, lotcode: 'L10', afvullingIds: [1], stuks: 50})
  const paraaf: any = {gebruiker: 'demo', tijdstip: '2026-12-23T10:00:00.000Z'}
  it('kan niet zonder onderbouwing', () => {
    expect(bouwAfwijking(1, 'ccp2_sluitcontrole', blok, {batch_id: 10}, 'ok', '', paraaf)).toBeNull()
    expect(bouwAfwijking(1, 'ccp2_sluitcontrole', blok, {batch_id: 10, sessie_id: 1},
      'Alle vijftig flessen opnieuw omgekeerd, geen enkele lekt.', '', paraaf))
      .toMatchObject({bron: 'ccp2_sluitcontrole', blokkade_codes: ['ccp2_geblokkeerd'], batch_id: 10, sessie_id: 1})
  })
  it('heeft een tekst met lotcode en aantal', () => {
    const tekst = (nl as Record<string, string>)[blok.redenen[0].i18nKey]
    expect(tekst).toContain('{lotcode}')
    expect(tekst).toContain('{n}')
  })
})

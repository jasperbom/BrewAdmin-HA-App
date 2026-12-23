// Bier dat na een afgekeurde sluitcontrole (CCP 2) geblokkeerd is, en de weg
// eruit: per lotcode vrijgeven met een onderbouwing en een paraaf, vastgelegd
// als afwijking (`haccp_afwijkingen`, append-only). De andere uitweg is
// vernietigen, via de gewone afboeking.
//
// Alleen de CCP 2-blokkade gaat eraf. Een afgekeurde houdtest en een
// veiligheidsincident hebben hun eigen vrijgave en blijven staan.
//
// Puur en zonder React.

import type { Afboeking, Afvulling, HaccpIncident, SluitControle, Uitlevering } from '../types'
import type { BlokkadeResultaat } from './haccp'
import { herblokkeer } from './incident'

/** Geblokkeerd door CCP 2. Een oude blokkade zonder reden is er ook een: toen
 *  was de sluitcontrole de enige die blokkeerde. */
export const isCcp2Geblokkeerd = (a: Partial<Afvulling> | null | undefined): boolean =>
  !!a?.geblokkeerd && a.geblokkeerd_reden !== 'incident' && a.geblokkeerd_reden !== 'houdtest'

export interface Ccp2Blokkade {
  sleutel: string
  sessieId?: number
  lotcode: string
  afvullingIds: number[]
  /** Stuks die er nog zijn (niet uitgeleverd, niet afgeboekt). */
  stuks: number
  /** De maatregel die bij de afkeuring is aangemaakt. */
  capaId?: number
}

export interface Ccp2BlokkadeData {
  afvullingen?: readonly Afvulling[] | null
  sluitcontroles?: readonly SluitControle[] | null
  uit?: readonly Uitlevering[] | null
  afboekingen?: readonly Afboeking[] | null
}

const stuksVan = (r: {aantal?: unknown; hoeveelheid?: unknown}): number =>
  Number(r.hoeveelheid ?? r.aantal) || 0

/** De geblokkeerde lotcodes van een batch waar nog bier van is. */
export const ccp2Blokkades = (batchId: number, data: Ccp2BlokkadeData): Ccp2Blokkade[] => {
  const af = new Map<number, number>()
  for (const r of [...(data.uit || []), ...(data.afboekingen || [])]) {
    if (r?.afvulling_id != null) af.set(Number(r.afvulling_id), (af.get(Number(r.afvulling_id)) || 0) + stuksVan(r))
  }
  const uit = new Map<string, Ccp2Blokkade>()
  for (const a of data.afvullingen || []) {
    if (!a || a.batch_id !== batchId || !isCcp2Geblokkeerd(a)) continue
    const rest = stuksVan(a) - (af.get(Number(a.id)) || 0)
    if (rest <= 0) continue
    const sleutel = String(a.sessie_id ?? a.lotcode ?? a.id)
    const blok = uit.get(sleutel) || {
      sleutel, sessieId: a.sessie_id, lotcode: a.lotcode || '', afvullingIds: [], stuks: 0,
    }
    blok.afvullingIds.push(a.id)
    blok.stuks += rest
    const controle = (data.sluitcontroles || []).find(c => c && c.id === a.geblokkeerd_controle_id)
    if (controle?.capa_id != null) blok.capaId = controle.capa_id
    uit.set(sleutel, blok)
  }
  return [...uit.values()]
}

/** De blokkade in de vorm van een CCP-blokkade, voor het afwijkingsvenster. */
export const ccp2AlsBlokkade = (b: Ccp2Blokkade): BlokkadeResultaat => ({
  toegestaan: false,
  redenen: [{
    code: 'ccp2_geblokkeerd', i18nKey: 'haccp_ccp2_blok_reden',
    params: {lotcode: b.lotcode, n: b.stuks},
  }],
})

/** Geef de genoemde afvullingen vrij onder een vastgelegde afwijking. Rust er
 *  ook een veiligheidsincident op, dan blijft het bier dicht op naam daarvan;
 *  quarantaine en een etiket dat nog volgt blijven gewoon gelden. */
export const geefCcp2Vrij = <T extends Afvulling>(
  afvullingen: readonly T[] | null | undefined,
  ids: readonly number[],
  afwijkingId: number,
  op: string,
  incidenten?: readonly HaccpIncident[] | null,
): T[] => {
  const raak = new Set(ids)
  const vrij = (a: T): T => {
    const {geblokkeerd_reden: _r, geblokkeerd_controle_id: _c, ...rest} = a
    return {...rest, geblokkeerd: false, deblokkeerd_op: op, deblokkeerd_afwijking_id: afwijkingId} as T
  }
  return (afvullingen || []).map(a => a && raak.has(a.id) && isCcp2Geblokkeerd(a)
    ? herblokkeer([vrij(a)], incidenten, -1)[0]
    : a)
}

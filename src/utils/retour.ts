// Retour en deelcreditnota.
//
// Een creditnota kon alleen ontstaan door een hele bestelling te annuleren.
// Komt er één krat terug, of zijn er twee flessen gebroken aangekomen, dan
// viel er niets te boeken: de omzet en de BTW bleven te hoog staan en het
// bier dat terugkwam lag niet meer in de voorraad.
//
// Deze module bouwt de documenten van een retour:
//
//   - een **betaalde** factuur krijgt een creditnota voor precies de gekozen
//     regels en aantallen (het geld gaat terug naar de klant);
//   - een factuur die nog **open** staat wordt helemaal gecrediteerd en krijgt
//     een nieuwe factuur voor wat overblijft. De app kent geen half betaalde
//     factuur: zo klopt het bedrag dat de klant nog moet betalen overal — in de
//     herinnering, bij het koppelen van de betaling en op de balans;
//   - wat terugkomt en nog verkocht kan worden gaat terug in de voorraad, op
//     een vrije locatie (de accijns is bij het uitslaan al betaald): een
//     bijboeking op het lot waaruit het geleverd was. Wat gebroken of weg is,
//     wordt alleen gecrediteerd.
//
// Alles in centen; een regel wordt nooit verder gecrediteerd dan hij is
// gefactureerd, ook niet over meer creditnota's heen.

import { toCent, centNaarEuro } from './centen'
import { isVerkoopFactuurOpen, creditnotasVan } from './facturen'
import { bouwCreditnota, btwOverzicht } from './orderFactuur'

const getal = (x: unknown): number => {
  const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const zelfdeId = (a: unknown, b: unknown): boolean => a != null && b != null && String(a) === String(b)
const centVan = (cent: unknown, euro: unknown): number => {
  const c = Number(cent)
  return cent !== null && cent !== undefined && cent !== '' && Number.isFinite(c) ? Math.round(c) : toCent(getal(euro))
}

/** Het aantal op een factuurregel; een regel zonder aantal (verzendkosten) telt als één. */
const regelAantal = (r: any): number => {
  const n = Math.abs(getal(r?.hoeveelheid))
  return n > 0 ? n : 1
}
const regelNetto = (r: any): number => toCent(getal(r?.netto))
const regelBtw = (r: any): number => toCent(getal(r?.btw_bedrag))

export interface CrediteerbareRegel {
  /** De plek van de regel op de factuur. */
  index: number
  omschrijving: string
  /** Gefactureerd aantal. */
  aantal: number
  /** Al gecrediteerd (eerdere creditnota's op deze factuur). */
  gecrediteerd: number
  /** Wat er nog te crediteren valt. */
  max: number
  btw_pct: number
  /** De bedragen van de hele regel, in centen. */
  netto_cent: number
  btw_cent: number
  /** Al gecrediteerd bedrag (positief), in centen. */
  gecrediteerd_netto_cent: number
  gecrediteerd_btw_cent: number
}

/**
 * De regels van een factuur met wat er nog te crediteren valt. Eerdere
 * creditnota's tellen mee: een deelcreditnota per regel (`credit_regel_index`),
 * een creditnota van de hele factuur regel voor regel.
 */
export function crediteerbareRegels(factuur: any, verkoopFacturen: readonly any[] | null | undefined): CrediteerbareRegel[] {
  const regels: any[] = Array.isArray(factuur?.regels) ? factuur.regels : []
  const uit: CrediteerbareRegel[] = regels.map((r, index) => ({
    index, omschrijving: String(r?.omschrijving ?? ''), aantal: regelAantal(r), gecrediteerd: 0, max: 0,
    btw_pct: getal(r?.btw_pct), netto_cent: regelNetto(r), btw_cent: regelBtw(r),
    gecrediteerd_netto_cent: 0, gecrediteerd_btw_cent: 0,
  }))
  for (const c of creditnotasVan(factuur, verkoopFacturen)) {
    const cRegels: any[] = Array.isArray(c?.regels) ? c.regels : []
    cRegels.forEach((cr, i) => {
      // Een creditnota van de hele factuur heeft geen index: zijn regels staan op dezelfde plek.
      const index = cr?.credit_regel_index != null ? Number(cr.credit_regel_index) : i
      const doel = uit[index]
      if (!doel) return
      doel.gecrediteerd += Math.abs(getal(cr?.hoeveelheid)) || (cr?.credit_regel_index == null ? doel.aantal : 0)
      doel.gecrediteerd_netto_cent += Math.abs(regelNetto(cr))
      doel.gecrediteerd_btw_cent += Math.abs(regelBtw(cr))
    })
  }
  for (const r of uit) {
    r.gecrediteerd = Math.min(r.aantal, Math.round(r.gecrediteerd * 1000) / 1000)
    r.max = Math.max(0, Math.round((r.aantal - r.gecrediteerd) * 1000) / 1000)
  }
  return uit
}

export interface CreditKeuze {
  index: number
  aantal: number
}

/** De keuze opgeschoond: alleen bestaande regels, nooit meer dan er nog te crediteren valt. */
export function geldigeKeuze(regels: readonly CrediteerbareRegel[], keuze: readonly CreditKeuze[] | null | undefined): CreditKeuze[] {
  const uit: CreditKeuze[] = []
  for (const k of keuze || []) {
    const r = regels.find(x => x.index === Number(k?.index))
    const aantal = Math.min(r?.max ?? 0, Math.max(0, getal(k?.aantal)))
    if (r && aantal > 0 && !uit.some(x => x.index === r.index)) uit.push({ index: r.index, aantal })
  }
  return uit
}

/** Het bedrag van één gekozen regel, in centen (positief). Het laatste stuk van een regel krijgt de rest: samen nooit meer dan de regel. */
const creditBedrag = (r: CrediteerbareRegel, aantal: number): { netto: number, btw: number } => {
  const rond = aantal >= r.max - 1e-9
  if (rond) {
    return { netto: r.netto_cent - r.gecrediteerd_netto_cent, btw: r.btw_cent - r.gecrediteerd_btw_cent }
  }
  return { netto: Math.round(r.netto_cent * aantal / r.aantal), btw: Math.round(r.btw_cent * aantal / r.aantal) }
}

export interface CreditTotaal { netto_cent: number, btw_cent: number, bruto_cent: number }

/** Wat de keuze crediteert, in centen (positief). */
export function creditTotaal(regels: readonly CrediteerbareRegel[], keuze: readonly CreditKeuze[] | null | undefined): CreditTotaal {
  let netto = 0, btw = 0
  for (const k of geldigeKeuze(regels, keuze)) {
    const b = creditBedrag(regels.find(x => x.index === k.index)!, k.aantal)
    netto += b.netto
    btw += b.btw
  }
  return { netto_cent: netto, btw_cent: btw, bruto_cent: netto + btw }
}

const klantVelden = (factuur: any): Record<string, unknown> =>
  Object.fromEntries(Object.entries(factuur || {}).filter(([k]) => k.startsWith('klant_')))

const metTotalen = (regels: any[]): Record<string, unknown> => {
  const netto = regels.reduce((s, r) => s + regelNetto(r), 0)
  const btw = regels.reduce((s, r) => s + regelBtw(r), 0)
  return {
    regels, btw_overzicht: btwOverzicht(regels),
    netto: centNaarEuro(netto), btw: centNaarEuro(btw), bruto: centNaarEuro(netto + btw),
    netto_cent: netto, btw_cent: btw, bruto_cent: netto + btw,
  }
}

export interface DocumentOpties { id: number, nummer: string, datum: string }

/**
 * De creditnota voor de gekozen regels en aantallen: dezelfde regels met het
 * omgekeerde teken, naar rato van het aantal. `deel_credit` zolang de factuur
 * daarmee nog niet helemaal is gecrediteerd. Zonder geldige keuze: null.
 */
export function bouwDeelCreditnota(
  factuur: any,
  keuze: readonly CreditKeuze[] | null | undefined,
  verkoopFacturen: readonly any[] | null | undefined,
  o: DocumentOpties,
): any | null {
  const basis = crediteerbareRegels(factuur, verkoopFacturen)
  const gekozen = geldigeKeuze(basis, keuze)
  if (!gekozen.length) return null
  const bron: any[] = Array.isArray(factuur?.regels) ? factuur.regels : []
  const regels = gekozen.map(k => {
    const r = basis.find(x => x.index === k.index)!
    const b = creditBedrag(r, k.aantal)
    const { wc_netto: _n, wc_btw: _b, ...rest } = bron[k.index] || {}
    return {
      ...rest,
      hoeveelheid: -k.aantal,
      netto: centNaarEuro(-b.netto),
      btw_bedrag: centNaarEuro(-b.btw),
      bruto: centNaarEuro(-(b.netto + b.btw)),
      credit_regel_index: k.index,
    }
  })
  const alles = basis.every(r => {
    const k = gekozen.find(x => x.index === r.index)
    return (k ? k.aantal : 0) >= r.max - 1e-9
  })
  return {
    id: o.id,
    datum: o.datum,
    factuurnummer: o.nummer,
    ...klantVelden(factuur),
    ...(factuur?.bestelling_id != null ? { bestelling_id: factuur.bestelling_id } : {}),
    credit_van_factuur_id: factuur?.id ?? null,
    ...metTotalen(regels),
    status: 'credit',
    definitief: true,
    ...(alles ? {} : { deel_credit: true }),
  }
}

/**
 * De nieuwe factuur voor wat er van een open factuur overblijft: dezelfde
 * regels met het aantal en de bedragen min wat er gecrediteerd wordt. Blijft
 * er niets over, dan null.
 */
export function bouwVervangendeFactuur(
  factuur: any,
  keuze: readonly CreditKeuze[] | null | undefined,
  verkoopFacturen: readonly any[] | null | undefined,
  o: DocumentOpties,
): any | null {
  const basis = crediteerbareRegels(factuur, verkoopFacturen)
  const gekozen = geldigeKeuze(basis, keuze)
  const bron: any[] = Array.isArray(factuur?.regels) ? factuur.regels : []
  const regels: any[] = []
  for (const r of basis) {
    const k = gekozen.find(x => x.index === r.index)
    const weg = k ? creditBedrag(r, k.aantal) : { netto: 0, btw: 0 }
    const rest = Math.round((r.max - (k ? k.aantal : 0)) * 1000) / 1000
    if (rest <= 0) continue
    const netto = r.netto_cent - r.gecrediteerd_netto_cent - weg.netto
    const btw = r.btw_cent - r.gecrediteerd_btw_cent - weg.btw
    const { wc_netto: _n, wc_btw: _b, ...oud } = bron[r.index] || {}
    regels.push({
      ...oud,
      hoeveelheid: rest,
      netto: centNaarEuro(netto),
      btw_bedrag: centNaarEuro(btw),
      bruto: centNaarEuro(netto + btw),
    })
  }
  if (!regels.length) return null
  return {
    id: o.id,
    datum: o.datum,
    factuurnummer: o.nummer,
    ...klantVelden(factuur),
    ...(factuur?.bestelling_id != null ? { bestelling_id: factuur.bestelling_id } : {}),
    ...(factuur?.order_datum ? { order_datum: factuur.order_datum } : {}),
    vervangt_factuur_id: factuur?.id ?? null,
    ...metTotalen(regels),
    status: 'open',
    definitief: true,
  }
}

/**
 * De creditnota voor wat er van een factuur nog niet gecrediteerd is. Zonder
 * eerdere creditnota de hele factuur (`bouwCreditnota`); is er al een deel
 * gecrediteerd, dan alleen de rest — anders zou annuleren na een retour meer
 * crediteren dan er gefactureerd is. Niets meer te crediteren: null.
 */
export function bouwRestCreditnota(factuur: any, verkoopFacturen: readonly any[] | null | undefined, o: DocumentOpties): any | null {
  if (!creditnotasVan(factuur, verkoopFacturen).length) return bouwCreditnota(factuur, o)
  const rest = crediteerbareRegels(factuur, verkoopFacturen).map(r => ({ index: r.index, aantal: r.max }))
  const c = bouwDeelCreditnota(factuur, rest, verkoopFacturen, o)
  if (!c) return null
  // Met deze creditnota is de factuur helemaal gecrediteerd.
  const { deel_credit: _deel, ...heel } = c
  return heel
}

export interface RetourDocumenten {
  /** `open`: de factuur was nog niet betaald (helemaal gecrediteerd + een nieuwe factuur). */
  wijze: 'betaald' | 'open'
  creditnota: any
  /** Alleen bij `open` en als er iets overblijft. */
  vervangend: any | null
  /** Alleen bij `open`: de oude factuur, voldaan door de creditnota. */
  origineel: any | null
}

export interface RetourOpties {
  datum: string
  credit: { id: number, nummer: string }
  /** Het nummer voor de nieuwe factuur (alleen nodig bij een open factuur waar iets van overblijft). */
  vervangend?: { id: number, nummer: string } | null
}

/** Is er voor deze keuze een nieuwe factuur nodig (open factuur, er blijft iets over)? */
export function retourVraagtNieuweFactuur(factuur: any, keuze: readonly CreditKeuze[] | null | undefined, verkoopFacturen: readonly any[] | null | undefined): boolean {
  if (!isVerkoopFactuurOpen(factuur)) return false
  const basis = crediteerbareRegels(factuur, verkoopFacturen)
  const gekozen = geldigeKeuze(basis, keuze)
  return gekozen.length > 0 && basis.some(r => r.max - (gekozen.find(x => x.index === r.index)?.aantal ?? 0) > 1e-9)
}

/**
 * De documenten van een retour. Betaald: één creditnota voor de keuze. Open:
 * een creditnota van de hele factuur, de oude factuur voldaan door die
 * creditnota, en een nieuwe factuur voor de rest. Zonder geldige keuze: null.
 */
export function bouwRetour(
  factuur: any,
  keuze: readonly CreditKeuze[] | null | undefined,
  verkoopFacturen: readonly any[] | null | undefined,
  o: RetourOpties,
): RetourDocumenten | null {
  if (!factuur || factuur.status === 'credit') return null
  const basis = crediteerbareRegels(factuur, verkoopFacturen)
  if (!geldigeKeuze(basis, keuze).length) return null
  if (!isVerkoopFactuurOpen(factuur)) {
    const creditnota = bouwDeelCreditnota(factuur, keuze, verkoopFacturen, { ...o.credit, datum: o.datum })
    return creditnota ? { wijze: 'betaald', creditnota, vervangend: null, origineel: null } : null
  }
  const creditnota = bouwRestCreditnota(factuur, verkoopFacturen, { id: o.credit.id, nummer: o.credit.nummer, datum: o.datum })
  if (!creditnota) return null
  const vervangend = o.vervangend
    ? bouwVervangendeFactuur(factuur, keuze, verkoopFacturen, { ...o.vervangend, datum: o.datum })
    : null
  return {
    wijze: 'open',
    creditnota,
    vervangend,
    origineel: { ...factuur, status: 'betaald', betaald_datum: o.datum, betaald_door_creditnota: creditnota.id },
  }
}

// ── Terug in de voorraad ────────────────────────────────────────────────────

export interface RetourLot {
  afvulling_id: number
  batch_id: number
  naam: string
  /** Geleverd op deze bestelling. */
  geleverd: number
  /** Al eerder teruggeboekt. */
  terug: number
  max: number
  /** De vrije locatie waar het terugkomt. */
  locatie_id: number
}

export interface RetourLotsData {
  picks?: readonly any[] | null
  uitleveringen?: readonly any[] | null
  afvullingen?: readonly any[] | null
  afboekingen?: readonly any[] | null
  locaties?: readonly any[] | null
  batches?: readonly any[] | null
}

/**
 * De lots die op de bestelling van deze factuur zijn geleverd en dus terug
 * kunnen komen. Het bier gaat naar een vrije locatie — waar het vandaan kwam,
 * anders de eerste vrije locatie; nooit terug de AGP in (de accijns is al
 * betaald). Zonder bestelling, zonder uitleveringen of zonder vrije locatie:
 * een lege lijst.
 */
export function retourLots(factuur: any, d: RetourLotsData): RetourLot[] {
  if (factuur?.bestelling_id == null) return []
  const vrij = (d.locaties || []).filter((l: any) => l && !l.is_agp)
  if (!vrij.length) return []
  const ids = new Set<string>()
  for (const p of d.picks || []) {
    if (!zelfdeId(p?.bestelling_id, factuur.bestelling_id)) continue
    for (const id of [p.uitlevering_id, ...(Array.isArray(p.uitlevering_ids) ? p.uitlevering_ids : [])]) {
      if (id != null) ids.add(String(id))
    }
  }
  const perLot = new Map<number, RetourLot>()
  for (const u of d.uitleveringen || []) {
    if (!u || !ids.has(String(u.id))) continue
    const n = getal(u.aantal)
    if (n <= 0) continue
    const afv: any = (d.afvullingen || []).find((a: any) => a?.id === u.afvulling_id)
    const batch: any = (d.batches || []).find((b: any) => b?.id === u.batch_id)
    const locatie = vrij.find((l: any) => zelfdeId(l.id, u.bron_locatie_id)) || vrij[0]
    const naam = [u.batch_naam || batch?.naam, u.verpakking_type || u.verpakking_naam || afv?.verpakking_type, afv?.lotcode]
      .filter(Boolean).join(' · ')
    const rij = perLot.get(Number(u.afvulling_id))
      || { afvulling_id: Number(u.afvulling_id), batch_id: Number(u.batch_id), naam, geleverd: 0, terug: 0, max: 0, locatie_id: Number(locatie.id) }
    rij.geleverd += n
    perLot.set(rij.afvulling_id, rij)
  }
  for (const a of d.afboekingen || []) {
    if (!a || !zelfdeId(a.retour_bestelling_id, factuur.bestelling_id)) continue
    const rij = perLot.get(Number(a.afvulling_id))
    if (rij) rij.terug += Math.max(0, -getal(a.aantal))
  }
  return [...perLot.values()].map(r => ({ ...r, max: Math.max(0, r.geleverd - r.terug) })).filter(r => r.max > 0)
}

export interface RetourLotKeuze { afvulling_id: number, aantal: number }

export interface RetourBoekingen {
  /** Bijboekingen voor `afboekingen` (negatief aantal = erbij), met id. */
  afboekingen: any[]
  /** Regels voor `voorraad_log` (zonder id). */
  logRegels: any[]
  stuks: number
}

/**
 * De bijboekingen die het teruggekomen bier weer in de voorraad zetten: per
 * lot een afboeking met een negatief aantal op de vrije locatie (reden
 * `overig`: geen accijns), en een regel in het voorraadlog.
 */
export function bouwRetourBoekingen(
  keuze: readonly RetourLotKeuze[] | null | undefined,
  lots: readonly RetourLot[],
  o: { eersteId: number, datum: string, nu: string, referentie: string, bestellingId: number | string, factuurId: number | string, opmerking: string },
): RetourBoekingen {
  const afboekingen: any[] = []
  const logRegels: any[] = []
  let id = o.eersteId
  let stuks = 0
  for (const k of keuze || []) {
    const lot = lots.find(l => l.afvulling_id === Number(k?.afvulling_id))
    const aantal = Math.min(lot?.max ?? 0, Math.max(0, Math.floor(getal(k?.aantal))))
    if (!lot || aantal <= 0 || afboekingen.some(a => a.afvulling_id === lot.afvulling_id)) continue
    afboekingen.push({
      id: id++, afvulling_id: lot.afvulling_id, batch_id: lot.batch_id, datum: o.datum, aantal: -aantal,
      reden: 'overig', opmerking: o.opmerking, bron_locatie_id: lot.locatie_id, created_at: o.nu,
      retour_bestelling_id: o.bestellingId, retour_factuur_id: o.factuurId,
    })
    logRegels.push({
      datum: o.datum, type: 'afboeking', batch_id: lot.batch_id, afvulling_id: lot.afvulling_id,
      hoeveelheid: -aantal, eenheid: 'stuks', reden: 'overig', referentie: o.referentie, omschrijving: o.opmerking,
    })
    stuks += aantal
  }
  return { afboekingen, logRegels, stuks }
}

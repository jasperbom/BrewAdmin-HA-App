// BTW-periode helpers — gebruikt door Administratie (Aangiftes, de rollover in
// pages/admin/AdministratiePage.tsx), Bestellingen en Statiegeld.
// Een periodeKey is altijd 'YYYY-Qn' (kwartaal) of 'YYYY-Mnn' (maand).

import type { InkoopFactuur } from '../types'
import { toCent, centNaarEuro } from './centen'

export type BtwPeriodeType = 'kwartaal' | 'maand'

// Bepaal de periodeKey waarin een factuurdatum valt.
export function datumToPeriodeKey(datum: string, periode: BtwPeriodeType = 'kwartaal'): string {
  if (!datum || datum.length < 7) return ''
  const y = datum.slice(0, 4)
  const m = datum.slice(5, 7)
  if (periode === 'maand') return `${y}-M${m}`
  const q = Math.floor((parseInt(m, 10) - 1) / 3) + 1
  return `${y}-Q${q}`
}

// Mens-leesbaar label, bv. '2026-Q2' → 'Q2 2026', '2026-M04' → '04/2026'.
export function periodeKeyLabel(periodeKey: string): string {
  if (!periodeKey) return ''
  const y = periodeKey.slice(0, 4)
  const rest = periodeKey.slice(5)
  if (rest.startsWith('Q')) return `${rest} ${y}`
  if (rest.startsWith('M')) return `${rest.slice(1)}/${y}`
  return periodeKey
}

// PeriodeKey die de huidige datum bevat (gebruikt als rollover-bestemming).
export function huidigePeriodeKey(periode: BtwPeriodeType = 'kwartaal', today: Date = new Date()): string {
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return datumToPeriodeKey(iso, periode)
}

// Een periode heet "gesloten" zodra de aangifte ingediend is óf de betaling
// is gekoppeld. In beide gevallen mag een nieuw geboekte factuur de periode
// niet meer wijzigen — de BTW rolt door naar de huidige openstaande periode.
export function isPeriodeGesloten(
  periodeKey: string,
  ingediendeKeys: Set<string>,
  betaaldeKeys: Set<string>,
): boolean {
  if (!periodeKey) return false
  return ingediendeKeys.has(periodeKey) || betaaldeKeys.has(periodeKey)
}

// Geeft de effectieve periodeKey waarin de BTW van een factuur thuishoort:
// expliciete `btw_periode` als die gezet is, anders afgeleid uit de datum.
export function effectievePeriodeKey(
  factuur: Pick<InkoopFactuur, 'datum' | 'btw_periode'>,
  periode: BtwPeriodeType = 'kwartaal',
): string {
  return factuur.btw_periode || datumToPeriodeKey(factuur.datum || '', periode)
}

// Bouw de sets van ingediende en betaalde periodeKeys uit de ruwe stores,
// zodat elke pagina (Administratie, Bestellingen, …) dezelfde periode-lock
// kan afleiden zonder eigen memo-logica te dupliceren.
export function geslotenPeriodeSets(
  btwAangiftes: any[],
  bankKoppelingen: Record<string, any>,
): { ingediend: Set<string>; betaald: Set<string> } {
  const ingediend = new Set<string>()
  ;(btwAangiftes || []).forEach((a: any) => { if (a?.periodeKey) ingediend.add(a.periodeKey) })
  const betaald = new Set<string>()
  Object.values(bankKoppelingen || {}).forEach((k: any) => {
    if (k?.soort === 'btw' && k.periodeKey) betaald.add(k.periodeKey)
  })
  return { ingediend, betaald }
}

// Harde periode-lock (ERP-plan 0.4): mag deze factuur nog inhoudelijk
// gewijzigd of verwijderd worden? Nee zodra de BTW-periode waarin de factuur
// meetelt (effectievePeriodeKey, dus incl. rollover) is ingediend of betaald.
// Correcties horen daarna via een nieuwe boeking/creditnota in de huidige
// periode te lopen — nooit door de ingediende cijfers te veranderen.
export function magFactuurMuteren(
  factuur: Pick<InkoopFactuur, 'datum' | 'btw_periode'>,
  periode: BtwPeriodeType,
  ingediendeKeys: Set<string>,
  betaaldeKeys: Set<string>,
): boolean {
  return !isPeriodeGesloten(effectievePeriodeKey(factuur, periode), ingediendeKeys, betaaldeKeys)
}

// ── Periodeberekening ───────────────────────────────────────────────────────
// Kwartaal- of maandperiodes van een jaar, met datumbereik en periodeKey.
// Voorheen gedupliceerd in BoekhoudingPage en StatiegeldPage (ERP-plan 3.5).
// Met `locale` krijgen maanden een gelokaliseerde naam (bv. "Januari"),
// zonder locale het neutrale '<jaar>-<mm>'.
export interface BtwPeriode {
  label: string
  from: string
  to: string
  key: string
}

export function getPeriodes(year: number, periode: BtwPeriodeType, locale?: string): BtwPeriode[] {
  if (periode === 'maand') {
    return Array.from({length: 12}, (_, i) => {
      const m = String(i + 1).padStart(2, '0')
      const lastDay = new Date(year, i + 1, 0).getDate()
      let label = `${year}-${m}`
      if (locale) {
        const raw = new Date(year, i, 1).toLocaleString(locale, {month: 'long'})
        label = raw.charAt(0).toUpperCase() + raw.slice(1)
      }
      return {label, from: `${year}-${m}-01`, to: `${year}-${m}-${String(lastDay).padStart(2, '0')}`, key: `${year}-M${m}`}
    })
  }
  return [
    {label: 'Q1', from: `${year}-01-01`, to: `${year}-03-31`, key: `${year}-Q1`},
    {label: 'Q2', from: `${year}-04-01`, to: `${year}-06-30`, key: `${year}-Q2`},
    {label: 'Q3', from: `${year}-07-01`, to: `${year}-09-30`, key: `${year}-Q3`},
    {label: 'Q4', from: `${year}-10-01`, to: `${year}-12-31`, key: `${year}-Q4`},
  ]
}

// ── Verschuldigde BTW op grondslag per tarief (ERP-plan 2.2) ────────────────
// De Belastingdienst berekent de verschuldigde BTW in de aangifte over de
// (som van de) grondslag per tarief — niet als optelsom van per regel
// afgeronde BTW-bedragen. Die twee kunnen centen verschillen (drie regels van
// € 1,03 à 21%: 3 × € 0,22 = € 0,66, maar 21% over € 3,09 = € 0,65). Deze
// functie telt daarom eerst de netto-grondslag per exact tarief op (in hele
// centen) en berekent de BTW pas over dat totaal.
//
// Verwacht al op periode/status gefilterde invoer. WooCommerce-orders leveren
// de grondslag via hun tax_lines (rate_percent); orders zonder tax_lines
// vallen terug op hun werkelijke totalen in het hoge tarief (het tarief is
// dan onbekend, dus herberekenen zou gokken zijn). Buckets volgen de
// aangifterubrieken: hoog (≥20%, rubriek 1a) en laag (>0%, rubriek 1b);
// 0%-regels dragen geen BTW en tellen hier niet mee.
export interface OmzetBtwResultaat {
  hoog: { netto: number; btw: number }
  laag: { netto: number; btw: number }
}

export function omzetBtwOpGrondslag(verkoopFacturen: any[], wcOrders: any[]): OmzetBtwResultaat {
  const grondslagCent: Record<string, number> = {}
  ;(verkoopFacturen || []).forEach((f: any) => (f?.regels || []).forEach((r: any) => {
    const pct = Number(r?.btw_pct) || 0
    if (pct <= 0) return
    grondslagCent[pct] = (grondslagCent[pct] || 0) + toCent(r?.netto)
  }))
  const fallback = { nettoCent: 0, btwCent: 0 }
  ;(wcOrders || []).forEach((o: any) => {
    const taxLines: any[] = o?.tax_lines || []
    if (taxLines.length > 0) {
      taxLines.forEach((tl: any) => {
        const pct = parseFloat(tl?.rate_percent || 0)
        if (pct <= 0) return
        const btwCent = toCent(parseFloat(tl?.tax_total || 0) + parseFloat(tl?.shipping_tax_total || 0))
        grondslagCent[pct] = (grondslagCent[pct] || 0) + Math.round(btwCent * 100 / pct)
      })
    } else {
      const btw = parseFloat(o?.total_tax || 0)
      fallback.btwCent += toCent(btw)
      fallback.nettoCent += toCent(parseFloat(o?.total || 0)) - toCent(btw)
    }
  })
  const cent = { hoog: { netto: 0, btw: 0 }, laag: { netto: 0, btw: 0 } }
  Object.entries(grondslagCent).forEach(([pctStr, nettoCent]) => {
    const pct = Number(pctStr)
    const bucket = pct >= 20 ? cent.hoog : cent.laag
    bucket.netto += nettoCent
    bucket.btw += Math.round(nettoCent * pct / 100)
  })
  cent.hoog.netto += fallback.nettoCent
  cent.hoog.btw += fallback.btwCent
  return {
    hoog: { netto: centNaarEuro(cent.hoog.netto), btw: centNaarEuro(cent.hoog.btw) },
    laag: { netto: centNaarEuro(cent.laag.netto), btw: centNaarEuro(cent.laag.btw) },
  }
}

// ── Eén bron per verkoop: webshoporder óf verkoopfactuur ────────────────────
// Een geïmporteerde webshoporder die in Bestellingen wordt afgerond krijgt
// een eigen verkoopfactuur (met `bestelling_id`). Diezelfde order komt via
// "Verkoop ophalen" op Aangiftes → BTW nog eens binnen als WooCommerce-order. Tel
// je beide mee, dan staat de omzet-BTW van het hele webshopkanaal er dubbel.
// De verkoopfactuur is het fiscale document en daarmee de enige bron: een
// order telt alleen nog mee zolang er in de app geen factuur voor bestaat.
//
// Bewust zonder datumfilter: een factuur uit een andere periode (afgerond in
// het volgende kwartaal) sluit de order ook uit, anders verspreidt dezelfde
// omzet zich over twee periodes. Id's worden als string vergeleken — de
// WooCommerce-API geeft getallen, oudere data soms strings.
export function wcOrdersNogNietGefactureerd(
  wcOrders: any[],
  bestellingen: any[],
  verkoopFacturen: any[],
): any[] {
  const bestellingMetFactuur = new Set<string>()
  ;(verkoopFacturen || []).forEach((f: any) => {
    if (f?.bestelling_id != null) bestellingMetFactuur.add(String(f.bestelling_id))
  })
  const gefactureerd = new Set<string>()
  ;(bestellingen || []).forEach((b: any) => {
    if (b?.wc_order_id == null || b.wc_order_id === '') return
    if (b.factuur_id != null || (b.id != null && bestellingMetFactuur.has(String(b.id)))) {
      gefactureerd.add(String(b.wc_order_id))
    }
  })
  return (wcOrders || []).filter((o: any) => !gefactureerd.has(String(o?.id)))
}

// ── Webshoporder aangegeven vóór hij een factuur kreeg ─────────────────────
// Een webshoporder telt op zijn betaaldatum mee zolang hij geen factuur heeft.
// Dien je het kwartaal in en rond je de order pas daarna af (de klant haalde
// zijn bier later op), dan kreeg de factuur de datum van afronden: de BTW
// stond in het ingediende kwartaal én telde in het volgende nog een keer.
//
// Daarom legt de indiening vast wélke webshoporders in het bedrag zaten
// (`wc_order_ids` op het record in `btw_aangiftes`). Krijgt zo'n order later
// zijn factuur, dan hoort de BTW bij de periode waarin hij is aangegeven: de
// factuur krijgt die periode als `btw_periode`. Zo telt hij daar (de
// herberekening van de ingediende periode blijft gelijk) en nergens anders.
// Een order die níét in een indiening zat (de webshopverkopen waren toen niet
// opgehaald) telt gewoon op zijn factuurdatum — dan is hij nog niet aangegeven.

/** De id's van webshoporders als tekst, zonder dubbelen (WooCommerce geeft getallen, oudere data tekst). */
export function wcOrderIds(orders: readonly any[] | null | undefined): string[] {
  const uit = new Set<string>()
  for (const o of orders || []) {
    if (o?.id !== undefined && o.id !== null && o.id !== '') uit.add(String(o.id))
  }
  return [...uit]
}

/** In welke ingediende periode zat deze webshoporder in het aangegeven bedrag? `null` = in geen enkele. */
export function aangegevenPeriodeVanOrder(
  wcOrderId: unknown,
  btwAangiftes: readonly any[] | null | undefined,
): string | null {
  if (wcOrderId === undefined || wcOrderId === null || wcOrderId === '') return null
  const id = String(wcOrderId)
  for (const a of btwAangiftes || []) {
    if (a?.periodeKey && Array.isArray(a.wc_order_ids) && a.wc_order_ids.some((x: unknown) => String(x) === id)) {
      return String(a.periodeKey)
    }
  }
  return null
}

/**
 * De `btw_periode` voor de factuur van een bestelling: de ingediende periode
 * waarin de webshoporder al is aangegeven, of `undefined` als de factuur
 * gewoon op zijn eigen datum telt (geen webshoporder, nergens aangegeven, of
 * aangegeven in de periode van de factuurdatum zelf).
 */
export function btwPeriodeVoorOrderFactuur(
  order: { wc_order_id?: unknown } | null | undefined,
  factuurDatum: string,
  periode: BtwPeriodeType,
  btwAangiftes: readonly any[] | null | undefined,
): string | undefined {
  const aangegeven = aangegevenPeriodeVanOrder(order?.wc_order_id, btwAangiftes)
  if (!aangegeven || aangegeven === datumToPeriodeKey(factuurDatum, periode)) return undefined
  return aangegeven
}

/** Een factuur die mogelijk twee keer is aangegeven, met de periode van de betaling. */
export interface MogelijkDubbel {
  factuur: any
  /** De al ingediende periode waarin de webshoporder betaald is. */
  betaalPeriode: string
  /** De betaaldatum 'JJJJ-MM-DD'. */
  betaaldOp: string
}

/**
 * Indieningen van vóór deze vastlegging weten niet welke webshoporders erin
 * zaten. Voor zo'n periode valt niet te zeggen of een later gefactureerde
 * order er al in stond — dat weet alleen wie de aangifte deed. Deze functie
 * geeft de facturen in `periodeKey` waarvoor dat speelt: de factuur van een
 * webshoporder die betaald is in een ándere, al ingediende periode zonder
 * lijst, zonder eigen `btw_periode` en nog niet beoordeeld
 * (`btw_periode_beoordeeld`). De gebruiker beslist per factuur: "al aangegeven
 * in <periode>" (dan krijgt hij die `btw_periode`) of "telt hier".
 */
export function mogelijkDubbelAangegeven(
  periodeKey: string,
  bron: {
    verkoopFacturen: readonly any[] | null | undefined
    bestellingen: readonly any[] | null | undefined
    btwAangiftes: readonly any[] | null | undefined
    periodeType: BtwPeriodeType
  },
): MogelijkDubbel[] {
  if (!periodeKey) return []
  const zonderLijst = new Set<string>()
  for (const a of bron.btwAangiftes || []) {
    if (a?.periodeKey && !Array.isArray(a.wc_order_ids)) zonderLijst.add(String(a.periodeKey))
  }
  if (!zonderLijst.size) return []
  const perId = new Map<string, any>()
  for (const b of bron.bestellingen || []) if (b?.id !== undefined && b.id !== null) perId.set(String(b.id), b)
  const uit: MogelijkDubbel[] = []
  for (const f of bron.verkoopFacturen || []) {
    if (!f || f.status === 'credit' || f.btw_periode || f.btw_periode_beoordeeld) continue
    if (f.bestelling_id === undefined || f.bestelling_id === null) continue
    if (effectievePeriodeKey(f, bron.periodeType) !== periodeKey) continue
    const order = perId.get(String(f.bestelling_id))
    if (!order || order.wc_order_id === undefined || order.wc_order_id === null || order.wc_order_id === '') continue
    const betaald = String(f.wc_betaald_datum || order.wc_betaald_datum || '').slice(0, 10)
    const betaalPeriode = datumToPeriodeKey(betaald, bron.periodeType)
    if (!betaalPeriode || betaalPeriode === periodeKey || !zonderLijst.has(betaalPeriode)) continue
    uit.push({ factuur: f, betaalPeriode, betaaldOp: betaald })
  }
  return uit
}

/**
 * Wijkt de herberekening van een ingediende periode af van wat er is
 * ingediend? Het ingediende bedrag staat in hele euro's, dus pas een verschil
 * van meer dan één euro telt. `null` = geen verschil (of niets ingediend).
 * Positief = er is te weinig aangegeven, negatief = te veel.
 */
export function ingediendVerschilCent(
  herberekendCent: number,
  ingediendEuro: unknown,
): number | null {
  if (ingediendEuro === undefined || ingediendEuro === null || ingediendEuro === '') return null
  const ingediend = Number(ingediendEuro)
  if (!Number.isFinite(ingediend) || !Number.isFinite(herberekendCent)) return null
  const verschil = Math.round(herberekendCent) - Math.round(ingediend * 100)
  return Math.abs(verschil) > 100 ? verschil : null
}

// ── Periodetoets per factuur ────────────────────────────────────────────────
// Telt de BTW van deze factuur mee in periode `key`? Kijkt naar de effectieve
// periode (incl. rollover via `btw_periode`), niet naar de kale datum — zo
// valt een teruggedateerde factuur in een al ingediende periode in de lopende
// aangifte in plaats van stil in de al ingediende. Geldt voor inkoop én
// verkoop; zonder `btw_periode` is het precies de oude datumtoets.
export function inBtwPeriode(
  factuur: Pick<InkoopFactuur, 'datum' | 'btw_periode'>,
  periode: BtwPeriodeType,
  key: string,
): boolean {
  return !!key && effectievePeriodeKey(factuur, periode) === key
}

// Zelfde toets voor een heel aangiftejaar (het jaartotaal op Aangiftes → BTW,
// zie utils/aangifteStappen.ts).
export function inBtwJaar(
  factuur: Pick<InkoopFactuur, 'datum' | 'btw_periode'>,
  periode: BtwPeriodeType,
  jaar: number | string,
): boolean {
  return effectievePeriodeKey(factuur, periode).startsWith(`${jaar}-`)
}

// Bepaalt of een factuur met deze datum naar de huidige periode moet rollen,
// en zo ja: naar welke periodeKey. Geeft `null` terug wanneer geen rollover
// nodig is (datum valt in een open of toekomstige periode).
export function bepaalRollover(
  datum: string,
  periode: BtwPeriodeType,
  ingediendeKeys: Set<string>,
  betaaldeKeys: Set<string>,
  today: Date = new Date(),
): { rolloverNaar: string; vanafPeriode: string } | null {
  if (!datum) return null
  const datumKey = datumToPeriodeKey(datum, periode)
  if (!isPeriodeGesloten(datumKey, ingediendeKeys, betaaldeKeys)) return null
  const huidig = huidigePeriodeKey(periode, today)
  // Als de huidige periode toevallig zélf ook al gesloten is, geen rollover —
  // anders zouden we de factuur in een óók afgesloten periode plaatsen.
  if (isPeriodeGesloten(huidig, ingediendeKeys, betaaldeKeys)) return null
  if (huidig === datumKey) return null
  return { rolloverNaar: huidig, vanafPeriode: datumKey }
}

// Periodes waarin daadwerkelijk iets te declareren viel: elke datum die naar
// een periodeKey mapt via datumToPeriodeKey. `facturen` = verkoop- +
// inkoopfacturen samen (alleen .datum nodig) — de aanroeper voegt ze samen.
const periodesMetActiviteit = (facturen: any[], periode: BtwPeriodeType): Set<string> =>
  new Set((facturen || []).map(f => datumToPeriodeKey(f?.datum || '', periode)).filter(Boolean))

// ── Werkruimte-badge (Administratie) ────────────────────────────────────────
// Telt periodes met status "Openstaand" (Administratie → Aangiftes): de periode is al
// voorbij (p.to < vandaag), er is nog geen aangifte ingediend of betaling
// gekoppeld, ÉN er was daadwerkelijk activiteit in die periode (minstens één
// verkoop- of inkoopfactuur) — anders zou een jonge onderneming kwartalen van
// vóór de oprichting als openstaand te zien krijgen (er is dan immers nooit
// iets ingediend of betaald voor een periode die nooit bestond). Zelfde
// principe als laatsteOpenAccijnsMaand (calculations.ts). `vandaag` als
// 'YYYY-MM-DD'-string, zelfde formaat als `p.to` — laat de aanroeper meerdere
// jaren opgeven (bv. huidig + vorig) zodat een periode die over de
// jaarwisseling nog open staat niet gemist wordt.
export function telOpenstaandeBtwPerioden(
  jaren: number[],
  periode: BtwPeriodeType,
  btwAangiftes: any[],
  bankKoppelingen: Record<string, any>,
  facturen: any[],
  vandaag: string,
): number {
  const { ingediend, betaald } = geslotenPeriodeSets(btwAangiftes, bankKoppelingen)
  const actief = periodesMetActiviteit(facturen, periode)
  let n = 0
  for (const jaar of jaren) {
    for (const p of getPeriodes(jaar, periode)) {
      if (p.to < vandaag && !betaald.has(p.key) && !ingediend.has(p.key) && actief.has(p.key)) n++
    }
  }
  return n
}

// Meest recente periode met status Openstaand (of null): voor een
// dashboard-widget die één concrete actie toont i.p.v. alleen een telling.
export function laatsteOpenstaandeBtwPeriode(
  jaren: number[],
  periode: BtwPeriodeType,
  btwAangiftes: any[],
  bankKoppelingen: Record<string, any>,
  facturen: any[],
  vandaag: string,
): BtwPeriode | null {
  const { ingediend, betaald } = geslotenPeriodeSets(btwAangiftes, bankKoppelingen)
  const actief = periodesMetActiviteit(facturen, periode)
  const open = jaren
    .flatMap(jaar => getPeriodes(jaar, periode))
    .filter(p => p.to < vandaag && !betaald.has(p.key) && !ingediend.has(p.key) && actief.has(p.key))
    .sort((a, b) => b.to.localeCompare(a.to))
  return open[0] || null
}

// ---------------------------------------------------------------------------
// Standaard BTW-percentage (instelling `btw_instellingen.standaard_btw`)
// ---------------------------------------------------------------------------

// Terugval wanneer er niets is ingesteld: het algemene tarief (bier is in NL
// 21%). De gebruiker kiest in Instellingen → BTW-tarieven welk actief tarief
// standaard voorgesteld wordt bij nieuwe artikelen en verkoopregels.
export const STANDAARD_BTW_FALLBACK = 21

// Het voor te stellen BTW-percentage. Een ingestelde waarde telt alleen zolang
// dat tarief ook actief is; anders 21% (als dat actief is) en anders het
// hoogste actieve tarief — zo staat er nooit een uitgeschakeld tarief in een
// nieuw formulier.
export function standaardBtwPct(
  btwInst?: { standaard_btw?: number | string | null } | null,
  btwTarieven?: Array<number | string> | null,
): number {
  const actief = (btwTarieven || []).map(Number).filter(v => Number.isFinite(v))
  const rauw = btwInst?.standaard_btw
  const gekozen = rauw === null || rauw === undefined || rauw === '' ? null : Number(rauw)
  if (gekozen != null && Number.isFinite(gekozen) && (actief.length === 0 || actief.includes(gekozen))) {
    return gekozen
  }
  if (actief.includes(STANDAARD_BTW_FALLBACK) || actief.length === 0) return STANDAARD_BTW_FALLBACK
  return Math.max(...actief)
}

// Het eigen BTW-tarief van een artikel: `btw_pct`, anders het oude veld `btw`
// (legacy artikelen); leeg of geen getal = geen eigen tarief (null). 0% is een
// echt tarief en blijft 0 — een `||`-terugval maakte er eerder 9% van.
export function artikelEigenBtwPct(
  art?: { btw_pct?: number | string | null; btw?: number | string | null } | null,
): number | null {
  for (const rauw of [art?.btw_pct, art?.btw]) {
    if (rauw === null || rauw === undefined || rauw === '') continue
    const n = Number(rauw)
    if (Number.isFinite(n)) return n
  }
  return null
}

// Het tarief van een artikel op een nieuwe kassabon- of orderregel: het eigen
// tarief, anders het standaardtarief (`standaardBtwPct`).
export function artikelBtwPct(
  art: { btw_pct?: number | string | null; btw?: number | string | null } | null | undefined,
  standaard: number,
): number {
  return artikelEigenBtwPct(art) ?? standaard
}

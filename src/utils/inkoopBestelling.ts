// Besteld en onderweg (inkooporders).
//
// De bestellijst liet zien wat er tekortkomt voor de geplande brouwsels, met
// een vinkje "besteld" dat verdween zodra je het venster sloot. Een week later
// stond dezelfde mout dus weer als tekort in beeld — besteld of niet. Deze
// module bewaart wat er besteld is, bij wie en wanneer het komt:
//
//   - een bestelregel telt mee in het tekort ("25 kg onderweg, verwacht 12-12");
//   - boek je de inkoopfactuur of de ontvangst, dan sluit de regel vanzelf
//     (een deellevering laat de rest open staan);
//   - een levering die over zijn datum is, vraagt om aandacht.
//
// Verpakkingsmateriaal staat op dezelfde lijst: wat de batches die eraan komen
// aan flessen, kroonkurken en dozen vragen, tegen wat er ligt.
//
// Eén key: `inkoop_bestellingen` (één record per besteld artikel).

import { convertEenheid } from './constants'
import type { VoorraadVergelijking } from './calculations'

export type BestelSoort = 'ingredient' | 'onderdeel'
export type BestelStatus = 'open' | 'ontvangen' | 'vervallen'

export interface InkoopBestelling {
  id: number
  soort: BestelSoort
  ingredient_id?: number
  onderdeel_id?: number
  /** De naam op het moment van bestellen (ook de sleutel als het artikel nog niet bestaat). */
  naam: string
  /** Besteld, in `eenheid`. */
  hoeveelheid: number
  eenheid: string
  /** Al binnengekomen (deellevering), in `eenheid`. */
  ontvangen?: number
  leverancier?: string
  /** 'JJJJ-MM-DD'. */
  besteld_op: string
  verwacht_op?: string
  status: BestelStatus
  /** De dag waarop de regel dichtging (ontvangen of vervallen). */
  afgehandeld_op?: string
  /** De factuurnummers waarmee (een deel van) de levering is geboekt. */
  factuur_nummers?: string[]
  opmerking?: string
  door?: string
}

const ISO_DAG = /^\d{4}-\d{2}-\d{2}$/
const laag = (x: unknown): string => String(x ?? '').trim().toLowerCase()
const getal = (x: unknown): number => {
  const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
/** Afronden op drie decimalen: 0,1 + 0,2 kg is 0,3 kg. */
const rond = (n: number): number => Math.round(n * 1000) / 1000

export const isOpen = (b: InkoopBestelling | null | undefined): boolean => !!b && b.status === 'open'

/** Wat er van deze regel nog moet komen, in zijn eigen eenheid. */
export const nogVerwacht = (b: InkoopBestelling): number =>
  isOpen(b) ? Math.max(0, rond(getal(b.hoeveelheid) - getal(b.ontvangen))) : 0

/** Waar een bestelregel of een ontvangst over gaat. */
export interface BestelDoel {
  soort: BestelSoort
  ingredient_id?: number | null
  onderdeel_id?: number | null
  naam?: string | null
}

/** Gaat deze regel over hetzelfde artikel? Op id als beide die hebben, anders op naam. */
export function zelfdeArtikel(b: InkoopBestelling, doel: BestelDoel): boolean {
  if (!b || b.soort !== doel.soort) return false
  const bId = b.soort === 'ingredient' ? b.ingredient_id : b.onderdeel_id
  const dId = doel.soort === 'ingredient' ? doel.ingredient_id : doel.onderdeel_id
  if (bId != null && dId != null) return Number(bId) === Number(dId)
  return laag(b.naam) !== '' && laag(b.naam) === laag(doel.naam)
}

/** Omrekenen naar een andere eenheid; gelijk = zelfde getal, onverenigbaar = null. */
const naarEenheid = (n: number, van: string, naar: string): number | null => {
  if (laag(van) === laag(naar)) return n
  const c = convertEenheid(n, van, naar)
  return c == null ? null : c
}

export interface Onderweg {
  /** Wat er nog moet komen, in de gevraagde eenheid. */
  hoeveelheid: number
  /** De eerste verwachte dag (leeg als geen regel een datum heeft). */
  verwacht_op: string
  regels: InkoopBestelling[]
}

/** Wat er voor dit artikel besteld is en nog moet komen, omgerekend naar `eenheid`. */
export function onderwegVoor(
  bestellingen: readonly InkoopBestelling[] | null | undefined,
  doel: BestelDoel,
  eenheid: string,
): Onderweg {
  let totaal = 0
  let eerst = ''
  const regels: InkoopBestelling[] = []
  for (const b of bestellingen || []) {
    if (!isOpen(b) || !zelfdeArtikel(b, doel)) continue
    const rest = naarEenheid(nogVerwacht(b), b.eenheid, eenheid)
    if (rest === null || rest <= 0) continue
    totaal += rest
    regels.push(b)
    const d = String(b.verwacht_op || '')
    if (ISO_DAG.test(d) && (!eerst || d < eerst)) eerst = d
  }
  return { hoeveelheid: rond(totaal), verwacht_op: eerst, regels }
}

export interface TekortMetBestelling extends VoorraadVergelijking {
  /** Besteld en nog niet binnen, in de eenheid van het tekort. */
  onderweg: number
  verwacht_op: string
  /** Wat er na de lopende bestellingen nog te bestellen valt. */
  nogBestellen: number
}

/** De tekorten van de planning met wat er al besteld is. */
export function tekortenMetBestellingen(
  vergelijking: readonly VoorraadVergelijking[] | null | undefined,
  bestellingen: readonly InkoopBestelling[] | null | undefined,
): TekortMetBestelling[] {
  return (vergelijking || []).map(v => {
    const o = onderwegVoor(bestellingen, { soort: 'ingredient', ingredient_id: v.ingredient_id ?? null, naam: v.naam }, v.eenheid)
    return { ...v, onderweg: o.hoeveelheid, verwacht_op: o.verwacht_op, nogBestellen: Math.max(0, rond(v.tekort - o.hoeveelheid)) }
  })
}

// ── Verpakkingsmateriaal voor wat eraan komt ────────────────────────────────

/** Een batch die afgevuld gaat worden, met het geschatte aantal stuks per verpakking (`komtEraan`). */
export interface AfvulVerwachting {
  batchId: number
  stuksPerVerpakking: readonly { verpakkingId: number | null, stuks: number }[]
}

export interface MateriaalTekort {
  onderdeel_id: number
  naam: string
  nodig: number
  opVoorraad: number
  tekort: number
  onderweg: number
  verwacht_op: string
  nogBestellen: number
  /** In hoeveel batches dit onderdeel nodig is. */
  batches: number
}

/**
 * Wat de batches die eraan komen aan verpakkingsmateriaal vragen (flessen,
 * kroonkurken, etiketten, dozen: de onderdelen van elke verpakking × het
 * geschatte aantal stuks), tegen de voorraad en wat er besteld is. Een batch
 * telt één keer, ook als hij bij twee producten hoort. Alleen onderdelen met
 * een tekort komen terug, het grootste tekort eerst.
 */
export function materiaalTekorten(
  verwachtingen: readonly AfvulVerwachting[] | null | undefined,
  verpakkingen: readonly any[] | null | undefined,
  onderdelen: readonly any[] | null | undefined,
  bestellingen: readonly InkoopBestelling[] | null | undefined,
): MateriaalTekort[] {
  const gezien = new Set<number>()
  const nodig = new Map<number, { stuks: number, batches: Set<number> }>()
  for (const v of verwachtingen || []) {
    if (!v || gezien.has(Number(v.batchId))) continue
    gezien.add(Number(v.batchId))
    for (const s of v.stuksPerVerpakking || []) {
      const vp = (verpakkingen || []).find((x: any) => x?.id === s.verpakkingId)
      for (const o of (Array.isArray(vp?.onderdelen) ? vp.onderdelen : [])) {
        const per = getal(o?.aantal_per_stuk)
        const id = Number(o?.onderdeel_id)
        if (!Number.isFinite(id) || per <= 0 || !(s.stuks > 0)) continue
        const rij = nodig.get(id) || { stuks: 0, batches: new Set<number>() }
        rij.stuks += per * s.stuks
        rij.batches.add(Number(v.batchId))
        nodig.set(id, rij)
      }
    }
  }
  const uit: MateriaalTekort[] = []
  for (const [id, rij] of nodig) {
    const od = (onderdelen || []).find((x: any) => x?.id === id)
    if (!od) continue
    const opVoorraad = getal(od.voorraad)
    const behoefte = Math.ceil(rij.stuks - 1e-9)
    const tekort = Math.max(0, behoefte - opVoorraad)
    if (tekort <= 0) continue
    const o = onderwegVoor(bestellingen, { soort: 'onderdeel', onderdeel_id: id, naam: od.naam }, 'stuks')
    uit.push({
      onderdeel_id: id, naam: String(od.naam ?? ''), nodig: behoefte, opVoorraad, tekort,
      onderweg: o.hoeveelheid, verwacht_op: o.verwacht_op, nogBestellen: Math.max(0, rond(tekort - o.hoeveelheid)),
      batches: rij.batches.size,
    })
  }
  return uit.sort((a, b) => b.nogBestellen - a.nogBestellen || b.tekort - a.tekort || a.naam.localeCompare(b.naam))
}

// ── Vastleggen ──────────────────────────────────────────────────────────────

export interface BestelInvoer extends BestelDoel {
  hoeveelheid: unknown
  eenheid: string
  leverancier?: string
  besteld_op: string
  verwacht_op?: string
  opmerking?: string
  door?: string
}

/** Waarom dit nog niet vastgelegd kan worden (i18n-sleutel), of null. */
export function bestelFout(invoer: BestelInvoer): string | null {
  if (!laag(invoer.naam)) return 'ibst_fout_naam'
  if (!(getal(invoer.hoeveelheid) > 0)) return 'ibst_fout_hoeveelheid'
  if (!ISO_DAG.test(String(invoer.besteld_op || ''))) return 'ibst_fout_datum'
  const v = String(invoer.verwacht_op || '')
  if (v && !ISO_DAG.test(v)) return 'ibst_fout_datum'
  if (v && v < invoer.besteld_op) return 'ibst_fout_verwacht'
  return null
}

/** De bestelregel zoals hij in `inkoop_bestellingen` komt. */
export function bouwBestelling(invoer: BestelInvoer, id: number): InkoopBestelling {
  const tekst = (x: unknown) => String(x ?? '').trim()
  return {
    id,
    soort: invoer.soort,
    ...(invoer.soort === 'ingredient' && invoer.ingredient_id != null ? { ingredient_id: Number(invoer.ingredient_id) } : {}),
    ...(invoer.soort === 'onderdeel' && invoer.onderdeel_id != null ? { onderdeel_id: Number(invoer.onderdeel_id) } : {}),
    naam: tekst(invoer.naam),
    hoeveelheid: rond(getal(invoer.hoeveelheid)),
    eenheid: tekst(invoer.eenheid),
    ...(tekst(invoer.leverancier) ? { leverancier: tekst(invoer.leverancier) } : {}),
    besteld_op: invoer.besteld_op,
    ...(tekst(invoer.verwacht_op) ? { verwacht_op: tekst(invoer.verwacht_op) } : {}),
    status: 'open',
    ...(tekst(invoer.opmerking) ? { opmerking: tekst(invoer.opmerking) } : {}),
    ...(tekst(invoer.door) ? { door: tekst(invoer.door) } : {}),
  }
}

/** Een open regel dichtzetten: alles binnen (zonder factuur) of vervallen. */
export function sluitBestelling(
  bestellingen: readonly InkoopBestelling[] | null | undefined,
  id: number,
  status: 'ontvangen' | 'vervallen',
  datum: string,
): InkoopBestelling[] {
  return (bestellingen || []).map(b => {
    if (b.id !== id || !isOpen(b)) return b
    return {
      ...b, status, afgehandeld_op: datum,
      ...(status === 'ontvangen' ? { ontvangen: getal(b.hoeveelheid) } : {}),
    }
  })
}

// ── Een levering verwerken ──────────────────────────────────────────────────

export interface Ontvangen extends BestelDoel {
  hoeveelheid: number
  eenheid: string
}

export interface OntvangstUitkomst {
  bestellingen: InkoopBestelling[]
  /** De regels die door deze levering veranderd zijn. */
  geraakt: number[]
  /** Daarvan: helemaal binnen. */
  gesloten: number[]
}

/**
 * Een levering tegen de open bestelregels leggen: per ontvangen artikel de
 * regels van dat artikel, eerst die van dezelfde leverancier en dan de oudste.
 * Komt er minder binnen dan besteld, dan blijft de rest open staan; komt er
 * meer binnen, dan gaat het teveel naar de volgende regel van dat artikel (en
 * wat dan over is hoort bij geen bestelling). Een eenheid die niet om te
 * rekenen is slaat de regel over — liever een regel te lang open dan een
 * verkeerde dicht.
 */
export function verwerkOntvangst(
  bestellingen: readonly InkoopBestelling[] | null | undefined,
  ontvangen: readonly Ontvangen[] | null | undefined,
  o: { datum: string, leverancier?: string, factuurNummer?: string | null },
): OntvangstUitkomst {
  let lijst = [...(bestellingen || [])]
  const geraakt: number[] = []
  const gesloten: number[] = []
  const lev = laag(o.leverancier)
  for (const item of ontvangen || []) {
    let rest = getal(item?.hoeveelheid)
    if (!item || rest <= 0) continue
    const kandidaten = lijst
      .filter(b => isOpen(b) && zelfdeArtikel(b, item))
      .sort((a, b) =>
        Number(laag(b.leverancier) === lev && lev !== '') - Number(laag(a.leverancier) === lev && lev !== '')
        || String(a.besteld_op).localeCompare(String(b.besteld_op)) || a.id - b.id)
    for (const b of kandidaten) {
      if (rest <= 1e-9) break
      const open = nogVerwacht(b)
      const binnen = naarEenheid(rest, item.eenheid, b.eenheid)
      if (binnen === null || open <= 0) continue
      const erbij = Math.min(open, binnen)
      const nieuwOntvangen = rond(getal(b.ontvangen) + erbij)
      const klaar = nieuwOntvangen >= getal(b.hoeveelheid) - 1e-9
      const nummer = String(o.factuurNummer ?? '').trim()
      const facturen = nummer
        ? [...new Set([...(b.factuur_nummers || []), nummer])]
        : b.factuur_nummers
      const bijgewerkt: InkoopBestelling = {
        ...b, ontvangen: nieuwOntvangen,
        ...(facturen ? { factuur_nummers: facturen } : {}),
        ...(klaar ? { status: 'ontvangen' as const, afgehandeld_op: o.datum } : {}),
      }
      lijst = lijst.map(x => (x.id === b.id ? bijgewerkt : x))
      geraakt.push(b.id)
      if (klaar) gesloten.push(b.id)
      // Wat van deze levering overblijft, terug in de eenheid van de levering.
      const verbruikt = naarEenheid(erbij, b.eenheid, item.eenheid)
      rest = verbruikt === null ? 0 : rest - verbruikt
    }
  }
  return { bestellingen: lijst, geraakt, gesloten }
}

/**
 * De regels van een inkoopformulier als ontvangst: productregels (ingrediënt,
 * met de hoeveelheid over alle lots) en verpakkingsmateriaal (onderdelen, in
 * stuks). Zelfde vorm als `bouwIngredientOntvangst`/`boekOnderdelenOntvangst`
 * in utils/inkoopOntvangst.ts krijgen.
 */
export function ontvangstUitInkoop(productLijst: readonly any[] | null | undefined, verpakkingLijst: readonly any[] | null | undefined): Ontvangen[] {
  const uit: Ontvangen[] = []
  for (const p of productLijst || []) {
    const delen: any[] = Array.isArray(p?.lots) && p.lots.length > 1 ? p.lots : [{ qty: p?.qty }]
    const hoeveelheid = delen.reduce((s, d) => s + getal(d?.qty), 0)
    if (!(hoeveelheid > 0)) continue
    uit.push({
      soort: 'ingredient', ingredient_id: p?.ing_id ? Number(p.ing_id) : null,
      naam: String(p?._naam || p?.naam || p?.nieuw || ''), hoeveelheid, eenheid: String(p?.eenh || ''),
    })
  }
  for (const v of verpakkingLijst || []) {
    const aantal = getal(v?.aantal)
    if (!(aantal > 0)) continue
    uit.push({
      soort: 'onderdeel', onderdeel_id: v?.od_id ? Number(v.od_id) : null,
      naam: String(v?._naam || v?.naam || ''), hoeveelheid: aantal, eenheid: 'stuks',
    })
  }
  return uit
}

// ── Aandacht en weergave ────────────────────────────────────────────────────

/** Open regels waarvan de verwachte dag voorbij is, de langst wachtende eerst. */
export function leveringenTeLaat(bestellingen: readonly InkoopBestelling[] | null | undefined, vandaag: string): InkoopBestelling[] {
  return (bestellingen || [])
    .filter(b => isOpen(b) && ISO_DAG.test(String(b.verwacht_op || '')) && String(b.verwacht_op) < vandaag && nogVerwacht(b) > 0)
    .sort((a, b) => String(a.verwacht_op).localeCompare(String(b.verwacht_op)) || a.id - b.id)
}

/** De open regels voor de lijst "Besteld en onderweg": eerst wat het eerst komt, zonder datum achteraan. */
export function openBestellingen(bestellingen: readonly InkoopBestelling[] | null | undefined): InkoopBestelling[] {
  return (bestellingen || [])
    .filter(b => isOpen(b) && nogVerwacht(b) > 0)
    .sort((a, b) => {
      const da = String(a.verwacht_op || ''), db = String(b.verwacht_op || '')
      if (da && db) return da.localeCompare(db) || a.id - b.id
      if (da) return -1
      if (db) return 1
      return String(a.besteld_op).localeCompare(String(b.besteld_op)) || a.id - b.id
    })
}

/** De leverancier van het nieuwste lot van een ingrediënt (voorstel bij het bestellen). */
export function laatsteLeverancier(ingredientId: number | null | undefined, lots: readonly any[] | null | undefined): string {
  if (ingredientId == null) return ''
  const rel = (lots || [])
    .filter((l: any) => l && l.ingredient_id === ingredientId && l.leverancier)
    .sort((a: any, b: any) => String(b.aankoop_datum || b.aankoopdatum || b.created_at || '')
      .localeCompare(String(a.aankoop_datum || a.aankoopdatum || a.created_at || '')))
  return String(rel[0]?.leverancier || '')
}

// De kas (Administratie › Bank › Kas).
//
// Een contante verkoop in de kassa werd een betaalde factuur — en daarna wist
// de administratie niet meer waar het geld was. Het lag in de la, maar stond
// op geen enkele balanspost: het eigen vermogen (de sluitpost) viel precies
// zoveel te laag uit. Deze module houdt de la bij:
//
//   kasstand = de laatste telling (of de beginstand)
//            + contante verkopen sindsdien (− contant terugbetaalde creditnota's)
//            − afstortingen naar de bank + opnames (wisselgeld) − uitgaven uit de kas
//
// Een telling is het anker: wat er geteld is, ís de stand. Het verschil met
// wat de app verwachtte is het kasverschil (een kostenpost in de W&V, of een
// meevaller). Zonder beginstand is de kas niet in gebruik: dan telt hij
// nergens mee en verandert er niets aan de balans van wie geen kas bijhoudt.
//
// Eén key: `kas_boekingen` (financieel). Contante ontvangsten staan daar niet
// in: die komen uit de verkoopfacturen zelf (één bron, geen tweede telling).

import type { JournaalRegelData } from './journaal'
import { toCent } from './centen'

export type KasSoort = 'begin' | 'telling' | 'afstorting' | 'opname' | 'uitgave'

/** Soorten die je met de hand boekt (naast tellen). */
export const KAS_MUTATIE_SOORTEN: readonly KasSoort[] = ['afstorting', 'opname', 'uitgave']

export interface KasBoeking {
  id: number
  /** Moment van vastleggen (ISO): de volgorde ten opzichte van een telling op dezelfde dag. */
  op: string
  /** 'JJJJ-MM-DD' (lokale dag). */
  datum: string
  soort: KasSoort
  /**
   * Wat er in de la bij komt (+) of uit gaat (−), in centen. Bij een telling
   * het kasverschil (geteld − verwacht); bij de beginstand 0.
   */
  bedrag_cent: number
  /** Begin/telling: wat er in de la lag. */
  geteld_cent?: number
  /** Telling: wat de app verwachtte. */
  verwacht_cent?: number
  omschrijving?: string
  /** Wie het vastlegde (de ingelogde gebruiker). */
  door?: string
  /** Uitgave: de inkoopfactuur die uit de kas is betaald. */
  inkoop_factuur_id?: number
  /** Ontstaan bij het koppelen van een banktransactie: ontkoppelen haalt hem weer weg. */
  via_bank?: boolean
}

/** Betaalwijzen waarbij het geld in de la belandde. */
const CONTANT = new Set(['contant', 'kas', 'cash'])

export const isContant = (f: any): boolean => CONTANT.has(String(f?.betaalwijze ?? '').trim().toLowerCase())

const ISO_DAG = /^\d{4}-\d{2}-\d{2}$/
const dag = (x: unknown): string => String(x ?? '').slice(0, 10)

const centVan = (cent: unknown, euro: unknown): number => {
  const c = Number(cent)
  return Number.isFinite(c) && cent !== null && cent !== undefined && cent !== '' ? Math.round(c) : toCent(Number(euro) || 0)
}

/** Een id van `newId` draagt zijn aanmaakmoment (ms × 1000 + willekeurig); een oud volgnummer niet. */
const momentVanId = (id: unknown): number | null => {
  const n = Number(id)
  if (!Number.isFinite(n) || n < 1.5e15 || n > 9e15) return null
  return Math.floor(n / 1000)
}

/** Het begin van een lokale dag in ms, of null. */
const dagStart = (iso: string): number | null => {
  if (!ISO_DAG.test(iso)) return null
  const ms = new Date(`${iso}T00:00:00`).getTime()
  return Number.isFinite(ms) ? ms : null
}

const tijdstip = (op: unknown): number | null => {
  const ms = typeof op === 'string' && op ? Date.parse(op) : NaN
  return Number.isFinite(ms) ? ms : null
}

export interface KasOntvangst {
  factuur_id: number
  nummer: string
  datum: string
  /** Volgorde-moment in ms: het betaalmoment, anders het aanmaakmoment, anders het begin van de dag. */
  moment: number
  /** Staat het moment vast op de seconde (anders alleen de dag)? */
  precies: boolean
  /** Positief = ontvangen, negatief = contant terugbetaald (creditnota). */
  cent: number
}

/**
 * Wat er contant binnenkwam: betaalde facturen met betaalwijze contant, en de
 * creditnota's van zulke facturen (het geld gaat dan weer uit de la).
 */
export function kasOntvangsten(verkoopFacturen: readonly any[] | null | undefined): KasOntvangst[] {
  const lijst = verkoopFacturen || []
  const contantIds = new Set<string>()
  for (const f of lijst) if (f && isContant(f)) contantIds.add(String(f.id))
  const uit: KasOntvangst[] = []
  for (const f of lijst) {
    if (!f) continue
    const credit = f.credit_van_factuur_id != null && contantIds.has(String(f.credit_van_factuur_id))
    const ontvangen = isContant(f) && f.status === 'betaald'
    if (!credit && !ontvangen) continue
    const cent = centVan(f.bruto_cent, f.bruto)
    if (!cent) continue
    const datum = dag(credit ? f.datum : (f.betaald_datum || f.datum))
    const exact = tijdstip(f.betaald_op) ?? momentVanId(f.id)
    const moment = exact ?? dagStart(datum)
    if (moment === null) continue
    uit.push({
      factuur_id: Number(f.id), nummer: String(f.factuurnummer ?? ''), datum,
      moment, precies: exact !== null, cent,
    })
  }
  return uit.sort((a, b) => a.moment - b.moment || a.factuur_id - b.factuur_id)
}

const boekingMoment = (b: KasBoeking): number => tijdstip(b.op) ?? dagStart(dag(b.datum)) ?? 0

const isAnker = (b: KasBoeking): boolean => b.soort === 'begin' || b.soort === 'telling'

const gesorteerd = (boekingen: readonly KasBoeking[] | null | undefined): KasBoeking[] =>
  [...(boekingen || [])].filter(b => b && typeof b === 'object')
    .sort((a, b) => boekingMoment(a) - boekingMoment(b) || Number(a.id) - Number(b.id))

/**
 * Valt deze ontvangst ná het anker? Met een betaalmoment op de seconde telt
 * dat; staat alleen de dag vast, dan pas vanaf de dag ná de telling (wat op de
 * dag van de telling zelf is ontvangen, zat al in de getelde la).
 */
const naAnker = (o: KasOntvangst, anker: KasBoeking): boolean =>
  o.precies ? o.moment > boekingMoment(anker) : o.datum > dag(anker.datum)

export interface KasSinds {
  /** Contant ontvangen (creditnota's eraf), en het aantal bonnen. */
  ontvangen_cent: number
  bonnen: number
  afgestort_cent: number
  opgenomen_cent: number
  uitgegeven_cent: number
}

export interface KasStand {
  /** Is er een beginstand? Zonder is de kas niet in gebruik. */
  inGebruik: boolean
  /** Wat er nu in de la hoort te liggen. */
  cent: number
  /** De laatste telling of de beginstand. */
  anker: KasBoeking | null
  /** Wat er sinds dat anker gebeurde. */
  sinds: KasSinds
}

const LEEG_SINDS: KasSinds = { ontvangen_cent: 0, bonnen: 0, afgestort_cent: 0, opgenomen_cent: 0, uitgegeven_cent: 0 }

/**
 * De kasstand. Met `peildatum` de stand aan het eind van die dag (voor de
 * balans): alleen wat op of vóór die dag is vastgelegd of ontvangen.
 */
export function kasStand(
  boekingen: readonly KasBoeking[] | null | undefined,
  verkoopFacturen: readonly any[] | null | undefined,
  peildatum?: string,
): KasStand {
  const tot = peildatum && ISO_DAG.test(peildatum) ? peildatum : null
  const eigen = gesorteerd(boekingen).filter(b => !tot || dag(b.datum) <= tot)
  let ankerIndex = -1
  eigen.forEach((b, i) => { if (isAnker(b)) ankerIndex = i })
  if (ankerIndex < 0) return { inGebruik: false, cent: 0, anker: null, sinds: { ...LEEG_SINDS } }
  const anker = eigen[ankerIndex]
  const sinds: KasSinds = { ...LEEG_SINDS }
  for (const o of kasOntvangsten(verkoopFacturen)) {
    if (tot && o.datum > tot) continue
    if (!naAnker(o, anker)) continue
    sinds.ontvangen_cent += o.cent
    sinds.bonnen += 1
  }
  for (const b of eigen.slice(ankerIndex + 1)) {
    const c = Math.round(Number(b.bedrag_cent) || 0)
    if (b.soort === 'afstorting') sinds.afgestort_cent += -c
    else if (b.soort === 'opname') sinds.opgenomen_cent += c
    else if (b.soort === 'uitgave') sinds.uitgegeven_cent += -c
  }
  const cent = Math.round(Number(anker.geteld_cent) || 0)
    + sinds.ontvangen_cent - sinds.afgestort_cent + sinds.opgenomen_cent - sinds.uitgegeven_cent
  return { inGebruik: true, cent, anker, sinds }
}

// ── Het kasboek ─────────────────────────────────────────────────────────────

export interface KasRegel {
  /** Unieke sleutel voor de lijst. */
  sleutel: string
  datum: string
  soort: KasSoort | 'verkoop'
  /** De boeking zelf (niet bij `verkoop`). */
  boeking?: KasBoeking
  /** Verkoop: het aantal bonnen van die dag. */
  bonnen?: number
  /** Wat er bij kwam (+) of uit ging (−). Bij begin: 0. */
  cent: number
  /** De stand in de la ná deze regel. */
  stand_cent: number
}

/**
 * Het kasboek vanaf de beginstand, oudste eerst: elke boeking, en de contante
 * verkopen per dag bij elkaar (een telling midden op de dag splitst die dag in
 * tweeën). Elke regel draagt de stand erna; na een telling is dat wat er
 * geteld is.
 */
export function kasBoek(
  boekingen: readonly KasBoeking[] | null | undefined,
  verkoopFacturen: readonly any[] | null | undefined,
): KasRegel[] {
  const eigen = gesorteerd(boekingen)
  const eersteBegin = eigen.findIndex(isAnker)
  if (eersteBegin < 0) return []
  const lijn = eigen.slice(eersteBegin)
  const ontvangsten = kasOntvangsten(verkoopFacturen)
  const regels: KasRegel[] = []
  let stand = 0
  // Na elk anker: de ontvangsten tot het volgende anker (of tot nu), per dag.
  const boekTot = (anker: KasBoeking, volgende: KasBoeking | null, tussen: KasBoeking[]) => {
    const mijn = ontvangsten.filter(o => naAnker(o, anker) && (!volgende || !naAnker(o, volgende)))
    type Gebeurtenis = { moment: number, boeking?: KasBoeking, ontvangst?: KasOntvangst }
    const alles: Gebeurtenis[] = [
      ...tussen.map(b => ({ moment: boekingMoment(b), boeking: b })),
      ...mijn.map(o => ({ moment: o.moment, ontvangst: o })),
    ].sort((a, b) => a.moment - b.moment)
    let open: KasRegel | null = null
    for (const g of alles) {
      if (g.ontvangst) {
        stand += g.ontvangst.cent
        if (open && open.datum === g.ontvangst.datum) {
          open.cent += g.ontvangst.cent
          open.bonnen = (open.bonnen || 0) + 1
          open.stand_cent = stand
        } else {
          open = {
            sleutel: `v-${anker.id}-${g.ontvangst.datum}-${regels.length}`, datum: g.ontvangst.datum,
            soort: 'verkoop', bonnen: 1, cent: g.ontvangst.cent, stand_cent: stand,
          }
          regels.push(open)
        }
      } else if (g.boeking) {
        open = null
        const c = Math.round(Number(g.boeking.bedrag_cent) || 0)
        stand += c
        regels.push({ sleutel: `b-${g.boeking.id}`, datum: dag(g.boeking.datum), soort: g.boeking.soort, boeking: g.boeking, cent: c, stand_cent: stand })
      }
    }
  }
  let i = 0
  while (i < lijn.length) {
    const anker = lijn[i]
    stand = Math.round(Number(anker.geteld_cent) || 0)
    regels.push({
      sleutel: `b-${anker.id}`, datum: dag(anker.datum), soort: anker.soort, boeking: anker,
      cent: anker.soort === 'telling' ? Math.round(Number(anker.bedrag_cent) || 0) : 0, stand_cent: stand,
    })
    let j = i + 1
    while (j < lijn.length && !isAnker(lijn[j])) j++
    boekTot(anker, j < lijn.length ? lijn[j] : null, lijn.slice(i + 1, j))
    i = j
  }
  return regels
}

// ── Vastleggen ──────────────────────────────────────────────────────────────

/** "12,50" of "12.50" → 1250; leeg of onzin → null. */
export function kasBedragCent(invoer: unknown): number | null {
  if (typeof invoer === 'number') return Number.isFinite(invoer) ? Math.round(invoer * 100) : null
  const tekst = String(invoer ?? '').trim().replace(/\s|€/g, '')
  if (!tekst) return null
  // "1.234,56" (punt als duizendtal) of "1234.56" / "1234,56".
  const norm = /,\d{1,2}$/.test(tekst) ? tekst.replace(/\./g, '').replace(',', '.') : tekst.replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(norm)) return null
  return Math.round(parseFloat(norm) * 100)
}

export interface KasInvoer {
  soort: KasSoort
  /** Het bedrag zoals ingetypt (altijd positief; de soort bepaalt de richting). */
  bedrag: unknown
  datum: string
  omschrijving?: string
  door?: string
  inkoop_factuur_id?: number | null
}

/** Waarom dit nog niet vastgelegd kan worden (i18n-sleutel), of null. */
export function kasInvoerFout(invoer: KasInvoer, stand: KasStand, vandaag: string): string | null {
  const cent = kasBedragCent(invoer.bedrag)
  if (!ISO_DAG.test(dag(invoer.datum))) return 'kas_fout_datum'
  if (dag(invoer.datum) > vandaag) return 'kas_fout_toekomst'
  if (cent === null) return 'kas_fout_bedrag'
  if (invoer.soort === 'begin' || invoer.soort === 'telling') {
    if (cent < 0) return 'kas_fout_bedrag'
    if (invoer.soort === 'telling' && !stand.inGebruik) return 'kas_fout_geen_begin'
    return null
  }
  if (!stand.inGebruik) return 'kas_fout_geen_begin'
  if (cent <= 0) return 'kas_fout_bedrag'
  // Wat vóór de laatste telling ligt, is met die telling afgesloten.
  if (stand.anker && dag(invoer.datum) < dag(stand.anker.datum)) return 'kas_fout_voor_telling'
  if ((invoer.soort === 'afstorting' || invoer.soort === 'uitgave') && cent > stand.cent) return 'kas_fout_meer_dan_kas'
  if (invoer.soort === 'uitgave' && !String(invoer.omschrijving ?? '').trim() && !invoer.inkoop_factuur_id) return 'kas_fout_omschrijving'
  return null
}

/** De boeking zoals hij in `kas_boekingen` komt. `nu` = het moment van vastleggen (ISO). */
export function bouwKasBoeking(invoer: KasInvoer, stand: KasStand, id: number, nu: string): KasBoeking {
  const cent = kasBedragCent(invoer.bedrag) ?? 0
  const omschrijving = String(invoer.omschrijving ?? '').trim()
  const door = String(invoer.door ?? '').trim()
  const basis = {
    id, op: nu, datum: dag(invoer.datum), soort: invoer.soort,
    ...(omschrijving ? { omschrijving } : {}),
    ...(door ? { door } : {}),
  }
  if (invoer.soort === 'begin') return { ...basis, bedrag_cent: 0, geteld_cent: cent }
  if (invoer.soort === 'telling') {
    return { ...basis, bedrag_cent: cent - stand.cent, geteld_cent: cent, verwacht_cent: stand.cent }
  }
  return {
    ...basis,
    bedrag_cent: invoer.soort === 'opname' ? cent : -cent,
    ...(invoer.soort === 'uitgave' && invoer.inkoop_factuur_id ? { inkoop_factuur_id: Number(invoer.inkoop_factuur_id) } : {}),
  }
}

/**
 * Mag deze boeking nog weg? Alleen een afstorting, opname of uitgave van ná
 * de laatste telling: een telling legt vast wat ervoor lag, en een telling
 * zelf corrigeer je met een nieuwe telling.
 */
export function kasBoekingVerwijderbaar(b: KasBoeking, boekingen: readonly KasBoeking[] | null | undefined): boolean {
  if (!b || isAnker(b)) return false
  const eigen = gesorteerd(boekingen)
  const laatsteAnker = [...eigen].reverse().find(isAnker)
  return !laatsteAnker || boekingMoment(b) > boekingMoment(laatsteAnker)
    || (boekingMoment(b) === boekingMoment(laatsteAnker) && Number(b.id) > Number(laatsteAnker.id))
}

// ── Kasverschil in het journaal ─────────────────────────────────────────────

export const KOSTENSOORT_KASVERSCHIL = 'Kasverschil'

/**
 * De journaalregel bij een telling met een verschil: een tekort is een
 * kostenpost, een overschot een negatieve (memoriaal, zonder BTW). Geen
 * verschil = geen regel.
 */
export function kasVerschilBoeking(telling: KasBoeking, omschrijving: string): JournaalRegelData[] {
  if (!telling || telling.soort !== 'telling') return []
  const verschil = Math.round(Number(telling.bedrag_cent) || 0)
  if (!verschil) return []
  return [{
    datum: dag(telling.datum),
    dagboek: 'memoriaal',
    bron: 'kas',
    bron_id: telling.id,
    omschrijving,
    kostensoort: KOSTENSOORT_KASVERSCHIL,
    netto_cent: -verschil,
    btw_cent: 0,
    bruto_cent: -verschil,
  }]
}

// ── Bank: een afstorting of opname aan een transactie hangen ────────────────

/** Hoeveel dagen er tussen het wegbrengen van het geld en de bijschrijving mogen zitten. */
export const KAS_BANK_MAX_DAGEN = 14

/** De kasboekingen die al aan een banktransactie hangen (`{soort:'kas', kasId}`). */
export function gekoppeldeKasIds(bankKoppelingen: Record<string, any> | null | undefined): Set<number> {
  const uit = new Set<number>()
  for (const k of Object.values(bankKoppelingen || {})) {
    if (k && typeof k === 'object' && k.soort === 'kas' && k.kasId != null) uit.add(Number(k.kasId))
  }
  return uit
}

const dagenTussen = (van: string, tot: string): number | null => {
  const a = dagStart(van), b = dagStart(tot)
  return a === null || b === null ? null : Math.round((b - a) / 86_400_000)
}

/**
 * De kasboeking die bij deze banktransactie hoort: een bijschrijving bij een
 * afstorting van hetzelfde bedrag (hooguit `KAS_BANK_MAX_DAGEN` dagen eerder
 * uit de la gehaald), een afschrijving bij een opname (hooguit zoveel dagen
 * later in de la gelegd). Bij meer kandidaten de dichtstbijzijnde; null als er
 * geen is.
 */
export function kasKandidaatVoorTx(
  tx: any,
  boekingen: readonly KasBoeking[] | null | undefined,
  bankKoppelingen: Record<string, any> | null | undefined,
): KasBoeking | null {
  if (!tx || tx.storno) return null
  const cent = toCent(Number(tx.bedrag) || 0)
  if (cent <= 0) return null
  const soort: KasSoort = tx.type === 'C' ? 'afstorting' : 'opname'
  const bezet = gekoppeldeKasIds(bankKoppelingen)
  let beste: { b: KasBoeking, afstand: number } | null = null
  for (const b of boekingen || []) {
    if (!b || b.soort !== soort || bezet.has(Number(b.id))) continue
    if (Math.abs(Math.round(Number(b.bedrag_cent) || 0)) !== cent) continue
    // Afstorting: eerst uit de la, dan op de bank. Opname: eerst van de bank, dan in de la.
    const d = soort === 'afstorting' ? dagenTussen(dag(b.datum), dag(tx.datum)) : dagenTussen(dag(tx.datum), dag(b.datum))
    if (d === null || d < 0 || d > KAS_BANK_MAX_DAGEN) continue
    if (!beste || d < beste.afstand) beste = { b, afstand: d }
  }
  return beste ? beste.b : null
}

export interface KasVanBank {
  boeking: KasBoeking
  /** Correctie op het kasverschil (alleen bij `achteraf` na een telling). */
  correctie: JournaalRegelData[]
  /** De transactie is van op of vóór de dag van de laatste telling: de la is daarna al geteld. */
  achteraf: boolean
}

/**
 * De kasboeking bij een banktransactie die nog nergens in de kas staat: een
 * bijschrijving wordt een afstorting, een afschrijving een opname, op de dag
 * van de transactie.
 *
 * Ligt die dag op of vóór de laatste telling, dan is de la daarna al geteld:
 * de boeking komt er achteraf vóór te staan en verandert de stand van nu
 * niet. Het geld dat toen "ontbrak" (of over was) zat in het kasverschil van
 * die telling — dat wordt met hetzelfde bedrag gecorrigeerd, zodat een
 * vergeten afstorting geen kostenpost blijft. Zonder kas in gebruik: null.
 */
export function kasBoekingVoorTx(
  tx: any,
  stand: KasStand,
  id: number,
  nu: string,
  o: { door?: string, correctieOmschrijving: string },
): KasVanBank | null {
  if (!tx || !stand.inGebruik || !stand.anker) return null
  const cent = toCent(Number(tx.bedrag) || 0)
  const datum = dag(tx.datum)
  if (cent <= 0 || !ISO_DAG.test(datum)) return null
  const soort: KasSoort = tx.type === 'C' ? 'afstorting' : 'opname'
  const anker = stand.anker
  const achteraf = datum <= dag(anker.datum)
  // Achteraf: vóór het anker in de tijd (hooguit de middag van die dag).
  const middag = new Date(`${datum}T12:00:00`).getTime()
  const op = achteraf ? new Date(Math.min(boekingMoment(anker) - 1000, middag)).toISOString() : nu
  const omschrijving = String(tx.omschrijving || tx.tegenpartij || '').trim().slice(0, 140)
  const door = String(o.door ?? '').trim()
  const boeking: KasBoeking = {
    id, op, datum, soort,
    bedrag_cent: soort === 'opname' ? cent : -cent,
    ...(omschrijving ? { omschrijving } : {}),
    ...(door ? { door } : {}),
    via_bank: true,
  }
  const correctie: JournaalRegelData[] = achteraf && anker.soort === 'telling' ? [{
    datum: dag(anker.datum),
    dagboek: 'memoriaal',
    bron: 'kas',
    bron_id: id,
    omschrijving: o.correctieOmschrijving,
    kostensoort: KOSTENSOORT_KASVERSCHIL,
    // Een vergeten afstorting stond als tekort (kosten) geboekt: die kosten gaan eraf.
    netto_cent: soort === 'afstorting' ? -cent : cent,
    btw_cent: 0,
    bruto_cent: soort === 'afstorting' ? -cent : cent,
  }] : []
  return { boeking, correctie, achteraf }
}

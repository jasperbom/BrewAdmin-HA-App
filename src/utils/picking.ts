// Koppelt een orderregel aan beschikbare afvullingen (voorraad).
//
// De koppeling gaat primair via SKU (de `artikel_sku` die bij het afvullen op
// de afvulling is bevroren). SKU's kunnen echter in het verleden gewijzigd
// zijn: de afvulling draagt dan nog de OUDE artikel_sku terwijl de order de
// NIEUWE SKU heeft. Klopt de SKU niet (meer), dan matchen we alsnog op het
// PRODUCT (product_id) + verpakking — dat blijft stabiel bij een SKU-wijziging
// — zodat al-uitgeslagen voorraad toch te picken is.
//
// Tiers (eerste niet-lege wint):
//   1. exacte artikel_sku-match (nieuwe afvullingen)
//   2. oude afvullingen zónder artikel_sku, via artikel-SKU + verpakking
//   3. product-fallback: zelfde product_id + verpakking (vangt SKU-wijziging)
//   (geen SKU) → match op bier-/batchnaam + verpakking (ook via product_id)

import { productVoorRegel, normSku } from './sku'
import { verkoopbareAfvullingen } from './haccp'
import { lotcodeVanAfvulling } from './afvulsessie'
import type { AfvulSessie } from '../types'

export interface PickRefData {
  bat?: any[]
  artikelen?: any[]
  producten?: any[]
  productArtikelen?: any[]
  verpakkingen?: any[]
}

const lower = (x: any): string => String(x ?? '').toLowerCase()

// FEFO: eerst de kortste houdbaarheid (tht); afvullingen zonder tht achteraan.
const fefo = (a: any, b: any): number => {
  if (!a.tht && !b.tht) return 0
  if (!a.tht) return 1
  if (!b.tht) return -1
  return String(a.tht).localeCompare(String(b.tht))
}

// Hoort de verpakking van een afvulling bij het gevraagde verpakkingstype?
// Losse vergelijking: exact, of via de verpakkingsnamen die bij dat type horen
// (bijv. type "fles" → naam "Vichy 33cL").
const verpakkingMatcht = (avVerpakkingType: any, regelVerpakking: string, verpakkingen: any[]): boolean => {
  const avp = lower(avVerpakkingType)
  const doel = lower(regelVerpakking)
  // Order specificeert geen verpakking (bv. een WooCommerce-artikel zonder
  // verpakking_type): dan kan verpakking geen discriminator zijn — product-id
  // en/of naam identificeren het bier al. Niet wegfilteren.
  if (!doel) return true
  if (avp === doel) return true
  const namen = (verpakkingen || [])
    .filter((v: any) => lower(v.type) === doel)
    .map((v: any) => lower(v.naam))
    .filter(Boolean)
  return namen.includes(avp) || namen.some((n: string) => avp.includes(n) || n.includes(avp))
}

// Resolve het product-id waar een orderregel bij hoort (voor de product-fallback):
// via de huidige SKU-mapping (productArtikelen), anders via het artikel → biernaam,
// anders via de biernaam van de regel zelf. Draagt dezelfde SKU per ongeluk aan
// twéé producten, dan beslist de biernaam — zie utils/sku.ts.
export const orderProductId = (orderSku: string | null, regelBierNaam: string, data: PickRefData): number | null =>
  productVoorRegel(orderSku, regelBierNaam, data)

// `beschikbaar` = reeds op voorraad>0 gefilterde afvullingen. Geeft de gesorteerde
// (FEFO) lijst afvullingen die bij deze orderregel horen.
export const matchAfvullingenVoorRegel = (
  beschikbaar: any[],
  regelBierNaam: string,
  regelVerpakking: string,
  orderSku: string | null,
  data: PickRefData,
): any[] => {
  const { bat = [], artikelen = [], producten = [], verpakkingen = [] } = data
  const filtered = beschikbaar || []

  if (orderSku) {
    // Tier 1: exacte artikel_sku-match (nieuwe afvullingen).
    const t1 = filtered.filter((a: any) => !!a.artikel_sku && normSku(a.artikel_sku) === normSku(orderSku))
    if (t1.length) return t1.slice().sort(fefo)

    // Tier 2: oude afvullingen zonder artikel_sku — via artikel-SKU + verpakking.
    // (batchnaam irrelevant; als batch.biernaam gezet is, moet die kloppen)
    const t2 = filtered.filter((a: any) => {
      if (a.artikel_sku) return false
      const matchArt = artikelen.find((art: any) =>
        normSku(art.artikelnummer) === normSku(orderSku) &&
        lower(art.verpakking_type) === lower(a.verpakking_type))
      if (!matchArt) return false
      const batch = bat.find((b: any) => b.id === a.batch_id)
      if (batch?.biernaam) return batch.biernaam === matchArt.biernaam
      return true
    })
    if (t2.length) return t2.slice().sort(fefo)

    // Tier 3: SKU is in het verleden gewijzigd — de afvulling draagt nog de
    // oude artikel_sku maar hoort bij hetzelfde product. Match op product_id
    // (van de afvulling of anders de batch) + verpakking.
    const pid = orderProductId(orderSku, regelBierNaam, data)
    if (pid != null) {
      const t3 = filtered.filter((a: any) => {
        const batch = bat.find((b: any) => b.id === a.batch_id)
        const avPid = a.product_id ?? batch?.product_id ?? null
        if (avPid !== pid) return false
        return verpakkingMatcht(a.verpakking_type, regelVerpakking, verpakkingen)
      })
      if (t3.length) return t3.slice().sort(fefo)
    }
    return []
  }

  // Geen SKU: fallback op bier_naam + verpakking (ook via product_id).
  const prod = producten.find((p: any) => lower(p.naam) === lower(regelBierNaam))
  return filtered
    .filter((a: any) => {
      if (!verpakkingMatcht(a.verpakking_type, regelVerpakking, verpakkingen)) return false
      const batch = bat.find((b: any) => b.id === a.batch_id)
      if (!batch) return false
      if (lower(batch.naam) === lower(regelBierNaam)) return true
      if (batch.biernaam && lower(batch.biernaam) === lower(regelBierNaam)) return true
      if (prod && (a.product_id === prod.id || batch.product_id === prod.id)) return true
      return false
    })
    .slice()
    .sort(fefo)
}

// Catalogus-/voorraadweergave (POS, Producten): hoort deze afvulling bij het
// bier met naam `bierNaam`? Anders dan het pícken (fulfillment) is een
// EXPLICIET `product_id` op de afvulling hier autoritatief: na een rebrand
// hangt de voorraad onder precies één product en mag hij niet meer via de
// oude batchnaam/biernaam of het oude batch-product_id terugvallen op het
// oude product. Zonder deze regel telt gerebrande voorraad dubbel — onder de
// oude én de nieuwe biernaam (kassa toont schijnbaar dubbele voorraad).
//
// Zelfde semantiek als ProductenPage's productStats (`a.product_id === p.id`
// of, alleen als de afvulling géén product_id draagt, via de batch). Een leeg/
// nul `product_id` telt als "niet gezet" (afvullen zet 0 bij geen product).
export const afvullingHoortBijBierNaam = (
  a: any,
  bierNaam: string,
  producten: any[],
  bat: any[],
): boolean => {
  const prod = (producten || []).find((p: any) => lower(p.naam) === lower(bierNaam))
  if (a && a.product_id) {
    // Rebrand: expliciet product_id wint. Alleen bij dat product tonen.
    return !!prod && a.product_id === prod.id
  }
  const batch = (bat || []).find((b: any) => b.id === a?.batch_id)
  if (!batch) return false
  if (lower(batch.naam) === lower(bierNaam)) return true
  if (batch.biernaam && lower(batch.biernaam) === lower(bierNaam)) return true
  if (prod && batch.product_id === prod.id) return true
  return false
}

// ── Werkruimte-badge & -dashboard (Verkoop) ─────────────────────────────────
// Bestellingen die nog gepickt moeten worden: status nieuw/bevestigd (nog
// niet naar 'gepickt' gezet) mét minstens één bierregel. Meestal zit de
// gepickte hoeveelheid dan nog onder het bestelde aantal, maar na "Picks
// terugdraaien" of het afdrukken van de picklijst (reservering) dekken de
// concept-picks alle regels al terwijl de order op 'nieuw' staat — ook die
// moet nog bevestigd worden en mag niet uit beeld verdwijnen (opslaan in de
// pickmodal zet een volledig gepickte order meteen op 'gepickt'). De
// verzamelpicklijst toont zo'n order met zijn gereserveerde afvullingen.
// Oudste datum eerst — dat is de meest urgente om als eerste te picken.
export const bestellingenOmTePicken = (
  bestellingen: any[],
  _bestellingPicks: any[],
): any[] =>
  (bestellingen || [])
    .filter((b: any) =>
      b && (b.status === 'nieuw' || b.status === 'bevestigd') &&
      (b.regels || []).some((r: any) => (r?.type || 'bier') === 'bier' && Number(r?.aantal || 0) > 0)
    )
    .sort((a: any, b: any) => String(a?.datum || '').localeCompare(String(b?.datum || '')))

// ── Ordernummer ─────────────────────────────────────────────────────────────
// Het zichtbare nummer van een bestelling, overal gelijk (lijst, kopbalk,
// pakbon, klantkaart). Een WooCommerce-order toont zijn winkelnummer, een
// handmatige order zijn korte, oplopende bestelnummer uit de serverreeks
// ("M-0015"); een oudere handmatige order zonder bestelnummer valt terug op
// M-<id>.
export interface OrderNummerBron {
  id?: number | string | null
  wc_order_nummer?: string | number | null
  bestel_nummer?: string | null
}

export const orderNummer = (b: OrderNummerBron | null | undefined): string => {
  if (!b) return ''
  if (b.wc_order_nummer != null && String(b.wc_order_nummer) !== '') return `WC-${b.wc_order_nummer}`
  if (b.bestel_nummer) return String(b.bestel_nummer)
  return b.id != null && String(b.id) !== '' ? `M-${b.id}` : ''
}

// ── Herkomst van een pick: lotcode, batch en THT ────────────────────────────
// Waar het bier de deur uitgaat, staat de lotcode van de afvulling zoals hij
// op de verpakking staat: de eigen `lotcode` van de afvulling, anders die van
// de afvulsessie (`L<batch>-B<n>`). Het batchnummer staat er apart naast
// ("#2607"); een afvulling zonder lotcode krijgt nooit het batchnummer als
// "lot". Eén afleiding voor de pickmodal, het pickoverzicht van de
// bestelling, de pakbon en de picklijst.
export interface PickHerkomst {
  /** "L2607-B1"; leeg als de afvulling (nog) geen lotcode heeft. */
  lotcode: string
  batchId: number | null
  /** Batchnummer zonder "#" ("2607"); leeg als onbekend. */
  batchNummer: string
  /** `YYYY-MM-DD`; leeg als onbekend. */
  tht: string
}

export interface PickHerkomstData {
  afvullingen?: any[] | null
  batches?: any[] | null
  afvulSessies?: ReadonlyArray<Pick<AfvulSessie, 'id' | 'lotcode'>> | null
}

/** Herkomst van een afvulling (of van een pick via zijn `afvulling_id`). */
export const herkomstVanAfvulling = (afvulling: any, data: PickHerkomstData): PickHerkomst => {
  const batchId = afvulling?.batch_id ?? null
  const batch = batchId != null ? (data.batches || []).find((b: any) => b && b.id === batchId) : null
  return {
    lotcode: lotcodeVanAfvulling(afvulling, data.afvulSessies),
    batchId: Number(batchId) > 0 ? Number(batchId) : null,
    batchNummer: String(batch?.batch_nummer ?? '').trim().replace(/^#/, ''),
    tht: String(afvulling?.tht ?? '').trim(),
  }
}

/** Herkomst van een pick: zijn afvulling, anders (oude pick zonder afvulling) zijn batch. */
export const herkomstVanPick = (pick: any, data: PickHerkomstData): PickHerkomst => {
  const afvulling = (data.afvullingen || []).find((a: any) => a && a.id === pick?.afvulling_id)
  if (afvulling) return herkomstVanAfvulling(afvulling, data)
  return herkomstVanAfvulling({ batch_id: pick?.batch_id ?? null }, data)
}

// ── Pakbon vóór het picken ──────────────────────────────────────────────────
// Het nog niet gepickte restant per bierregel van één bestelling: de bestelde
// hoeveelheid min wat er al in `bestellingPicks` voor die regel staat. Vrije
// regels, merch, verzendkosten en korting tellen niet mee (die worden nooit
// gepickt). De pakbon zet deze regels onder de echte picks, zonder batch/THT,
// zodat hij ook als picklijst dienst kan doen; zolang er zo'n regel is, is
// het document een concept.
export const onGepickteRegels = (bestelling: any, picks: any[]): any[] =>
  (bestelling?.regels || [])
    .filter((r: any) => r && (r.type || 'bier') === 'bier')
    .map((r: any) => {
      const gepickt = (picks || [])
        .filter((p: any) => p?.regel_id === r.id)
        .reduce((s: number, p: any) => s + Number(p?.aantal || 0), 0)
      return {...r, aantal: Number(r.aantal || 0) - gepickt}
    })
    .filter((r: any) => r.aantal > 0)

// ── Verzamelpicklijst over meerdere bestellingen ────────────────────────────
// Eén rondje door de koeling voor alle open orders: de nog te picken
// hoeveelheden van alle bestellingen "om te picken" opgeteld per bier +
// verpakking, met daaronder de verdeling per bestelling en uit welke
// afvulling(en) je pakt. Wat al gereserveerd is (een pick zonder uitlevering,
// zie `reserveerVoorPicklijst`) staat er met zijn eigen afvulling op; voor de
// rest een FEFO-suggestie (dezelfde matcher als de pickmodal). Eén afvulling
// wordt over de regels heen niet dubbel uitgedeeld. Bevestigen blijft per
// order (de pickmodal); dit is het papier dat je meeneemt.
export interface PicklijstOrderDeel {
  bestelling_id: number
  ref: string
  klant: string
  aantal: number
  /** Privéorder: mag wettelijk niet uit de AGP-voorraad geleverd worden. */
  prive: boolean
}

export interface PicklijstSuggestie {
  afvulling_id: any
  batch_id: any
  batch_nummer: string
  /** Lotcode zoals op de verpakking (`herkomstVanAfvulling`); leeg als die er niet is. */
  lotcode: string
  tht: string
  beschikbaar: number
  aantal: number
}

export interface PicklijstRegel {
  bier_naam: string
  verpakking_type: string
  sku: string | null
  totaal: number
  orders: PicklijstOrderDeel[]
  suggesties: PicklijstSuggestie[]
  /** Wat er na de suggesties nog ontbreekt (0 = alles op voorraad). */
  tekort: number
}

export interface PicklijstOrder {
  bestelling_id: number
  ref: string
  klant: string
  levering: 'afhalen' | 'verzenden' | ''
  afhaalmoment: string
  prive: boolean
  regels: number
  stuks: number
  opmerkingen: string
}

export interface Picklijst {
  regels: PicklijstRegel[]
  orders: PicklijstOrder[]
  totaal: number
}

export interface PicklijstOpties {
  afvullingen: any[]
  /** Beschikbare voorraad van een afvulling, exclusief de picks van open orders. */
  beschikbaar: (afvulling: any) => number
  data: PickRefData
  orderRef?: (bestelling: any) => string
  isPrive?: (bestelling: any) => boolean
  /** Afvulsessies: de lotcode van een afvulling zonder eigen code. */
  afvulSessies?: PickHerkomstData['afvulSessies']
  /** De SKU van een orderregel zoals de pickmodal hem bepaalt; standaard `regel.sku`. */
  skuVoorRegel?: (regel: any) => string | null
}

const standaardOrderRef = (b: any): string =>
  b?.wc_order_nummer ? `WC-${b.wc_order_nummer}` : (b?.bestel_nummer || `M-${b?.id}`)

const standaardIsPrive = (b: any): boolean =>
  b?.klant_type === 'prive' || (!b?.klant_type && !String(b?.klant_bedrijf || '').trim())

const standaardSku = (r: any): string | null => r?.sku || null

/** Een pick zonder uitlevering: het bier ligt vast voor de bestelling, maar staat nog in de voorraad. */
const isReservering = (p: any): boolean =>
  p?.uitlevering_id == null && !(Array.isArray(p?.uitlevering_ids) && p.uitlevering_ids.length > 0)

export const verzamelPicklijst = (
  bestellingen: any[],
  bestellingPicks: any[],
  opts: PicklijstOpties,
): Picklijst => {
  const orderRef = opts.orderRef || standaardOrderRef
  const isPrive = opts.isPrive || standaardIsPrive
  const skuVoor = opts.skuVoorRegel || standaardSku
  const bat = opts.data?.bat || []
  const groepen = new Map<string, PicklijstRegel>()
  // Per groep: wat nog níét gereserveerd is — daarvoor komt een FEFO-suggestie.
  const openPerGroep = new Map<PicklijstRegel, number>()
  const orders: PicklijstOrder[] = []

  // Eén regel "pak uit" per afvulling: een reservering en een suggestie uit
  // dezelfde afvulling worden samen één aantal.
  const pakUit = (g: PicklijstRegel, a: any, batchId: any, aantal: number, beschikbaar: number) => {
    const afvullingId = a?.id ?? null
    const bestaand = afvullingId != null ? g.suggesties.find(s => s.afvulling_id === afvullingId) : undefined
    if (bestaand) { bestaand.aantal += aantal; return }
    const batch = bat.find((x: any) => x.id === batchId)
    g.suggesties.push({afvulling_id: afvullingId, batch_id: batchId ?? null, batch_nummer: String(batch?.batch_nummer || ''),
      lotcode: a ? lotcodeVanAfvulling(a, opts.afvulSessies) : '', tht: String(a?.tht || ''), beschikbaar, aantal})
  }

  for (const b of bestellingenOmTePicken(bestellingen, bestellingPicks)) {
    const orderPicks = (bestellingPicks || []).filter((p: any) => p?.bestelling_id === b.id)
    const open = onGepickteRegels(b, orderPicks)
    const gereserveerd = orderPicks.filter(isReservering)
    const teDoen = (b.regels || [])
      .filter((r: any) => r && (r.type || 'bier') === 'bier')
      .map((r: any) => {
        const res = gereserveerd.filter((p: any) => p.regel_id === r.id)
        const openN = open.find((o: any) => o.id === r.id)?.aantal || 0
        return {r, res, openN, aantal: openN + res.reduce((s: number, p: any) => s + Number(p.aantal || 0), 0)}
      })
      .filter((x: any) => x.aantal > 0)
    if (!teDoen.length) continue
    const klant = String(b.klant_bedrijf || b.klant_naam || '')
    const prive = isPrive(b)
    orders.push({
      bestelling_id: b.id,
      ref: orderRef(b),
      klant,
      levering: b.wc_levering === 'afhalen' || b.wc_levering === 'verzenden' ? b.wc_levering : '',
      afhaalmoment: String(b.wc_afhaalmoment || ''),
      prive,
      regels: teDoen.length,
      stuks: teDoen.reduce((s: number, x: any) => s + x.aantal, 0),
      opmerkingen: String(b.opmerkingen || ''),
    })
    for (const {r, res, openN, aantal} of teDoen) {
      const key = `${lower(r.bier_naam)}|${lower(r.verpakking_type)}`
      const sku = skuVoor(r)
      let g = groepen.get(key)
      if (!g) {
        g = {bier_naam: String(r.bier_naam || ''), verpakking_type: String(r.verpakking_type || ''),
          sku: sku || null, totaal: 0, orders: [], suggesties: [], tekort: 0}
        groepen.set(key, g)
      }
      if (!g.sku && sku) g.sku = sku
      g.totaal += aantal
      g.orders.push({bestelling_id: b.id, ref: orderRef(b), klant, aantal, prive})
      openPerGroep.set(g, (openPerGroep.get(g) || 0) + openN)
      for (const p of res) {
        const a = (opts.afvullingen || []).find((x: any) => x && x.id === p.afvulling_id)
        pakUit(g, a, a?.batch_id ?? p.batch_id, Number(p.aantal || 0), Number(p.aantal || 0))
      }
    }
  }

  // FEFO-suggestie voor wat nog niet gereserveerd is; wat aan de ene groep is
  // toegewezen is voor de volgende niet meer beschikbaar (een regel zonder
  // verpakking matcht breed).
  const gebruikt = new Map<any, number>()
  const voorraad = verkoopbareAfvullingen(opts.afvullingen).filter((a: any) => opts.beschikbaar(a) > 0)
  const regels = [...groepen.values()].sort((a, b) =>
    a.bier_naam.localeCompare(b.bier_naam) || a.verpakking_type.localeCompare(b.verpakking_type))
  for (const g of regels) {
    let rest = openPerGroep.get(g) || 0
    for (const a of matchAfvullingenVoorRegel(voorraad, g.bier_naam, g.verpakking_type, g.sku, opts.data)) {
      if (rest <= 0) break
      const vrij = opts.beschikbaar(a) - (gebruikt.get(a.id) || 0)
      if (vrij <= 0) continue
      const n = Math.min(rest, vrij)
      pakUit(g, a, a.batch_id, n, vrij)
      gebruikt.set(a.id, (gebruikt.get(a.id) || 0) + n)
      rest -= n
    }
    g.tekort = rest
    // Kortste THT bovenaan, ook als een reservering en een suggestie door elkaar staan.
    g.suggesties.sort((x, y) => (x.tht || '9999').localeCompare(y.tht || '9999'))
  }

  return {regels, orders, totaal: regels.reduce((s, g) => s + g.totaal, 0)}
}

// ── Reservering bij het afdrukken van de picklijst ─────────────────────────
// Wie de picklijst afdrukt, pakt daarna in. Daarom legt het afdrukken per
// bestelling vast uit welke afvulling het bier komt: een pick zonder
// uitlevering (zoals na "Picks terugdraaien"). Dan staan lot, THT en batch op
// de pakbon in de doos en op de picklijst dezelfde, ligt de voorraad vast
// voor die bestelling, en staat de pickmodal daarna al ingevuld — bevestigen
// maakt pas de uitlevering. Oudste bestelling eerst, per regel FEFO uit de
// vrije voorraad buiten de AGP (`beschikbaar`); wat er niet is blijft open
// (tekort: eerst uitslaan). Een bestelling waarvan al iets is uitgeleverd
// krijgt er niets bij: die moet eerst teruggedraaid worden.
export interface PickReservering {
  bestelling_id: number
  regel_id: number
  afvulling_id: any
  batch_id: number
  aantal: number
}

export const reserveerVoorPicklijst = (
  bestellingen: any[],
  bestellingPicks: any[],
  opts: PicklijstOpties,
): PickReservering[] => {
  const skuVoor = opts.skuVoorRegel || standaardSku
  const gebruikt = new Map<any, number>()
  const voorraad = verkoopbareAfvullingen(opts.afvullingen).filter((a: any) => opts.beschikbaar(a) > 0)
  const reservering: PickReservering[] = []
  for (const b of bestellingenOmTePicken(bestellingen, bestellingPicks)) {
    const orderPicks = (bestellingPicks || []).filter((p: any) => p?.bestelling_id === b.id)
    if (orderPicks.some((p: any) => !isReservering(p))) continue
    for (const r of onGepickteRegels(b, orderPicks)) {
      let rest = r.aantal
      for (const a of matchAfvullingenVoorRegel(voorraad, r.bier_naam, r.verpakking_type, skuVoor(r), opts.data)) {
        if (rest <= 0) break
        const vrij = opts.beschikbaar(a) - (gebruikt.get(a.id) || 0)
        if (vrij <= 0) continue
        const n = Math.min(rest, vrij)
        reservering.push({bestelling_id: b.id, regel_id: r.id, afvulling_id: a.id, batch_id: Number(a.batch_id) || 0, aantal: n})
        gebruikt.set(a.id, (gebruikt.get(a.id) || 0) + n)
        rest -= n
      }
    }
  }
  return reservering
}

/** Picklijst ná de reservering: eerst `reserveerVoorPicklijst`, dan de lijst met
 * die picks erbij (de beschikbaarheid min wat net gereserveerd is). De
 * aanroeper bewaart `reservering` pas als het afdrukken gelukt is. */
export const picklijstMetReservering = (
  bestellingen: any[],
  bestellingPicks: any[],
  opts: PicklijstOpties,
): {lijst: Picklijst, reservering: PickReservering[]} => {
  const reservering = reserveerVoorPicklijst(bestellingen, bestellingPicks, opts)
  const vast = new Map<any, number>()
  for (const r of reservering) vast.set(r.afvulling_id, (vast.get(r.afvulling_id) || 0) + r.aantal)
  const lijst = verzamelPicklijst(bestellingen, [...(bestellingPicks || []), ...reservering], {
    ...opts,
    beschikbaar: (a: any) => opts.beschikbaar(a) - (vast.get(a?.id) || 0),
  })
  return {lijst, reservering}
}

export const telOpenstaandeBestellingen = (
  bestellingen: any[],
  bestellingPicks: any[],
): number => bestellingenOmTePicken(bestellingen, bestellingPicks).length

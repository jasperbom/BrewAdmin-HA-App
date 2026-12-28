// Voorcalculatie: wat kost een liter bier volgens dít recept?
//
// De batchkostprijs (`calculations.ts`) rekent achteraf: wat heeft deze brouw
// gekost, gedeeld door wat er daadwerkelijk is afgevuld. Bij het recept wil je
// het andersom weten — vóórdat je brouwt, op basis van de hoeveelheden in het
// recept en de prijzen die je nu betaalt.
//
// Drie dingen maken het eerlijk:
//
//  1. **De prijs die je nu betaalt.** Die staat op de lots die je in huis hebt,
//     niet in het recept. Zie `ingredientPrijs`.
//  2. **Je verliest bier onderweg.** Tankrest, leiding, schuim, monsters: van
//     400 liter in de gistkuip komt er misschien 370 in de fles. Rekenen met de
//     brouwzaalliters maakt je kostprijs structureel te laag. `gemiddeldVerlies`
//     haalt dat percentage uit je eigen brouwhistorie.
//  3. **De verpakking kost vaak meer dan het bier.** Een fles met kroonkurk en
//     etiket is zo €0,32; op 33 cl is dat bijna een euro per liter. Welke
//     verpakking dit bier krijgt zegt het recept niet, maar je eigen
//     afvullingen wel — zie `verpakkingMix` in `utils/verpakkingKosten.ts`.
//
// Puur rekenwerk: geen React, geen opslag.

import { convertEenheid } from './constants'
import { tod } from './format'
import { accijnsCalc, abvVoorAccijns, tariefVoorDatum, sgToPlato } from './calculations'

const getal = (x: any): number | null => {
  if (x === null || x === undefined || String(x).trim() === '') return null
  const n = Number(String(x).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

const rond = (n: number, decimalen: number): number => {
  const f = 10 ** decimalen
  return Math.round(n * f) / f
}

// ── Wat kost een ingrediënt op dit moment? ──────────────────────────────────

export interface IngredientPrijs {
  /** Prijs per `eenheid`. */
  prijs: number
  eenheid: string
  /**
   * Waar de prijs vandaan komt:
   * `voorraad` = gewogen gemiddelde over de lots die je nog hebt liggen —
   * dat is wat deze brouw je werkelijk kost;
   * `laatste`  = de prijs van het laatst ingekochte lot, wanneer er niets
   * meer op voorraad is.
   */
  bron: 'voorraad' | 'laatste'
  /** Aantal lots waarop de prijs is gebaseerd. */
  lots: number
}

const lotDatum = (l: any): string => String(l?.aankoop_datum || l?.aankoopdatum || '')

/**
 * De prijs per eenheid van één ingrediënt, uit de lots. Lots zonder prijs
 * tellen niet mee; lots in een andere eenheid worden omgerekend.
 */
export function ingredientPrijs(
  ingredientId: number | null | undefined,
  lots?: any[] | null,
  eenheid?: string,
): IngredientPrijs | null {
  if (!ingredientId) return null
  const eigen = (lots || []).filter((l: any) =>
    Number(l?.ingredient_id) === Number(ingredientId) && getal(l?.prijs_per_eenheid) !== null)
  if (!eigen.length) return null

  const doel = eenheid || String(eigen[0].eenheid || '')

  // Alles omrekenen naar de doel-eenheid; wat niet converteert (andere
  // grootheid) laten we buiten beschouwing in plaats van fout te rekenen.
  const omgerekend = eigen.map((l: any) => {
    const van = String(l.eenheid || doel)
    // Eén eenheid van het lot komt overeen met `factor` doel-eenheden.
    const factor = van === doel ? 1 : convertEenheid(1, van, doel)
    if (factor === null || factor === 0) return null
    return {
      // prijs per lot-eenheid → prijs per doel-eenheid
      prijs: Number(l.prijs_per_eenheid) / factor,
      // voorraad in doel-eenheden
      hoeveelheid: Math.max(0, (getal(l.hoeveelheid) ?? 0) * factor),
      datum: lotDatum(l),
      beschikbaar: l.beschikbaar !== false,
    }
  }).filter(Boolean) as {prijs: number, hoeveelheid: number, datum: string, beschikbaar: boolean}[]
  if (!omgerekend.length) return null

  const opVoorraad = omgerekend.filter(l => l.beschikbaar && l.hoeveelheid > 0)
  if (opVoorraad.length) {
    const totaal = opVoorraad.reduce((s, l) => s + l.hoeveelheid, 0)
    const som = opVoorraad.reduce((s, l) => s + l.prijs * l.hoeveelheid, 0)
    return {prijs: rond(som / totaal, 4), eenheid: doel, bron: 'voorraad', lots: opVoorraad.length}
  }

  // Niets meer op voorraad: reken met wat je er de laatste keer voor betaalde.
  const laatste = [...omgerekend].sort((a, b) => a.datum.localeCompare(b.datum)).pop()!
  return {prijs: rond(laatste.prijs, 4), eenheid: doel, bron: 'laatste', lots: 1}
}

// ── Hoeveel bier raak je onderweg kwijt? ────────────────────────────────────

export interface VerliesCijfer {
  /** Gemiddeld verlies, als percentage van de vergiste liters. */
  pct: number
  /** Aantal batches waarop het gemiddelde berust (0 = aanname). */
  batches: number
  /** Totaal vergiste en afgevulde liters waarop het gemiddelde berust. */
  vergist: number
  afgevuld: number
  /** Uitsplitsing per verliesbron in procentpunten, uit de verliesregistraties. */
  perBron: Record<string, number>
  /**
   * `gemeten`    = uit je eigen brouwhistorie (vergist versus afgevuld);
   * `registraties` = alleen uit de verliesposten die je zelf noteerde;
   * `aanname`    = geen bruikbare historie, dus het standaardpercentage.
   */
  bron: 'gemeten' | 'registraties' | 'aanname'
}

export interface VerliesInvoer {
  /** De batches waarover gemiddeld wordt (bijv. die van dit recept). */
  batches?: any[] | null
  afvullingen?: any[] | null
  verliesRegistraties?: any[] | null
  /** Percentage wanneer er niets te meten valt. Standaard 8%. */
  standaardPct?: number
}

/**
 * Afgevulde liters van één batch: aantal × inhoud per eenheid. Historisch
 * bestaan twee schrijfwijzen voor beide velden; een nul telt als "niet
 * ingevuld" zodat een oud record met alleen `aantal` niet op nul uitkomt.
 */
export const afgevuldeLiters = (batchId: any, afvullingen?: any[] | null): number =>
  (afvullingen || [])
    .filter((a: any) => Number(a?.batch_id) === Number(batchId))
    .reduce((s: number, a: any) => {
      const inhoud = (getal(a?.inhoud_per_eenheid) || 0) || (getal(a?.inhoud_liter) || 0)
      const stuks = (getal(a?.hoeveelheid) || 0) || (getal(a?.aantal) || 0)
      return s + inhoud * stuks
    }, 0)

/**
 * Het gemiddelde verlies tussen gistkuip en verpakking, gewogen op liters —
 * één grote batch met veel verlies telt zwaarder dan een kleine proefbrouw.
 *
 * Alleen batches die én vergiste liters én afvullingen hebben doen mee: een
 * batch die nog gist heeft nu eenmaal 100% "verlies" en zou het beeld
 * verpesten.
 */
export function gemiddeldVerlies(invoer: VerliesInvoer): VerliesCijfer {
  const standaard = invoer.standaardPct ?? 8
  const batches = (invoer.batches || []).filter(Boolean)

  const meetellend: any[] = []
  let vergist = 0, afgevuld = 0
  for (const b of batches) {
    const lv = getal(b?.liter_vergist) ?? 0
    if (lv <= 0) continue
    const av = afgevuldeLiters(b.id, invoer.afvullingen)
    if (av <= 0) continue
    vergist += lv
    afgevuld += av
    meetellend.push(b)
  }

  /**
   * Uitsplitsing per bron: welk deel van de vergiste liters ging waaraan op?
   * Teller en noemer moeten over dezelfde batches gaan — een verliespost van
   * een batch die nog gist hoort niet gedeeld te worden door liters waar hij
   * niet in zit. Optellen gebeurt in liters; pas het eindpercentage wordt
   * afgerond, anders verdwijnen kleine posten in de afronding.
   */
  const perBronVoor = (lijst: any[], noemer: number): Record<string, number> => {
    const ids = new Set(lijst.map((b: any) => Number(b?.id)))
    const liters: Record<string, number> = {}
    for (const r of (invoer.verliesRegistraties || [])) {
      if (!ids.has(Number(r?.batch_id))) continue
      const l = getal(r?.liter) ?? 0
      if (l <= 0) continue
      const bron = String(r.bron || 'overig')
      liters[bron] = (liters[bron] || 0) + l
    }
    const uit: Record<string, number> = {}
    if (noemer > 0) {
      for (const [bron, l] of Object.entries(liters)) uit[bron] = rond((l / noemer) * 100, 1)
    }
    return uit
  }

  if (vergist > 0 && afgevuld > 0) {
    return {
      pct: rond(Math.max(0, (1 - afgevuld / vergist) * 100), 1),
      batches: meetellend.length, vergist: rond(vergist, 1), afgevuld: rond(afgevuld, 1),
      perBron: perBronVoor(meetellend, vergist), bron: 'gemeten',
    }
  }

  // Geen afgeronde brouw, maar wel genoteerde verliesposten? Reken daarmee —
  // over alle batches waarvan de vergiste liters bekend zijn.
  const metLiters = batches.filter((b: any) => (getal(b?.liter_vergist) ?? 0) > 0)
  const noemer = metLiters.reduce((s: number, b: any) => s + (getal(b.liter_vergist) ?? 0), 0)
  const ids = new Set(metLiters.map((b: any) => Number(b?.id)))
  const registratieLiters = (invoer.verliesRegistraties || [])
    .filter((r: any) => ids.has(Number(r?.batch_id)))
    .reduce((s: number, r: any) => s + Math.max(0, getal(r?.liter) ?? 0), 0)

  if (registratieLiters > 0 && noemer > 0) {
    return {
      pct: rond((registratieLiters / noemer) * 100, 1),
      batches: 0, vergist: rond(noemer, 1), afgevuld: 0,
      perBron: perBronVoor(metLiters, noemer), bron: 'registraties',
    }
  }

  return {pct: standaard, batches: 0, vergist: 0, afgevuld: 0, perBron: {}, bron: 'aanname'}
}

// ── De kostprijs van het recept ─────────────────────────────────────────────

export interface ReceptRegelKosten {
  naam: string
  /** mout / hop / gist / overig — waar de regel in het recept stond. */
  soort: string
  hoeveelheid: number
  eenheid: string
  /** Prijs per eenheid van de regel, of null als die niet bekend is. */
  prijsPerEenheid: number | null
  kosten: number | null
  prijsBron: IngredientPrijs['bron'] | null
}

export interface ReceptKostprijs {
  regels: ReceptRegelKosten[]
  /** Kosten van de regels waarvan de prijs bekend is. */
  ingredientKosten: number
  /** Kosten per soort (mout, hop, gist, overig). */
  perSoort: Record<string, number>
  /** Regels zonder bekende prijs — zoveel ontbreekt er nog aan het beeld. */
  onbekend: number
  /** Vaste kosten per brouw (energie, water, schoonmaak, overig). */
  overigeKosten: number
  /**
   * Verpakking van de liters die je overhoudt (fles, kroonkurk, etiket, fust).
   * Rekent over `litersNaVerlies`: wat in de tank achterblijft verpak je niet.
   */
  verpakkingKosten: number
  /** Ingrediënten + vaste kosten + verpakking. Zonder accijns. */
  totaal: number
  /**
   * Accijns over de verkoopbare liters. Bewust géén onderdeel van `totaal`:
   * het is geen productiekostenpost maar een belasting die pas bij uitslag
   * ontstaat — op export of eigen gebruik betaal je hem niet.
   */
  accijns: number
  totaalMetAccijns: number
  /** Batchgrootte volgens het recept, in liters. */
  liters: number
  verliesPct: number
  /** Wat je na verlies overhoudt om te verkopen. */
  litersNaVerlies: number
  /** Kostprijs per liter uit de gistkuip, en per liter die je écht verkoopt. */
  perLiterBrouwzaal: number | null
  perLiterVerkoopbaar: number | null
  perLiterVerkoopbaarMetAccijns: number | null
}

export interface ReceptKostprijsInvoer {
  recept: any
  ingredienten?: any[] | null
  lots?: any[] | null
  /** Verliespercentage; standaard 0 (dan reken je met de brouwzaalliters). */
  verliesPct?: number
  /** Vaste kosten per brouw: energie, water, schoonmaak, overig. */
  overigeKosten?: number
  /**
   * Verpakkingskosten per afgevulde liter (uit `utils/verpakkingKosten.ts`).
   * Wordt toegepast op de liters die na verlies overblijven.
   */
  verpakkingPerLiter?: number
  /** Accijns per liter (uit `receptAccijns`), over de verkoopbare liters. */
  accijnsPerLiter?: number
  /** Batchgrootte overschrijven (bijv. om een grotere brouw door te rekenen). */
  liters?: number
}

const SOORTEN: {sleutel: string, soort: string}[] = [
  {sleutel: 'mout',   soort: 'mout'},
  {sleutel: 'hop',    soort: 'hop'},
  {sleutel: 'gist',   soort: 'gist'},
  {sleutel: 'overig', soort: 'overig'},
]

/** Zoek het ingrediënt bij een receptregel: op id, anders op naam. */
const vindIngredient = (regel: any, ingredienten?: any[] | null): any => {
  const lijst = ingredienten || []
  if (regel?.ingredient_id) {
    const opId = lijst.find((i: any) => Number(i?.id) === Number(regel.ingredient_id))
    if (opId) return opId
  }
  const naam = String(regel?.naam || '').trim().toLowerCase()
  if (!naam) return null
  return lijst.find((i: any) => String(i?.naam || '').trim().toLowerCase() === naam) || null
}

/**
 * De voorcalculatie van één recept. Regels waarvan de prijs onbekend is tellen
 * niet mee in het bedrag maar worden wél geteld, zodat de UI kan zeggen dat de
 * uitkomst nog niet compleet is.
 */
export function receptKostprijs(invoer: ReceptKostprijsInvoer): ReceptKostprijs {
  const r = invoer.recept || {}
  const regels: ReceptRegelKosten[] = []
  const perSoort: Record<string, number> = {}
  let ingredientKosten = 0
  let onbekend = 0

  for (const {sleutel, soort} of SOORTEN) {
    for (const regel of (r[sleutel] || [])) {
      const hoeveelheid = getal(regel?.hoeveelheid) ?? 0
      const eenheid = String(regel?.eenheid || '')
      const ing = vindIngredient(regel, invoer.ingredienten)
      const prijs = ing ? ingredientPrijs(ing.id, invoer.lots, eenheid || ing.eenheid) : null

      // Prijs staat in de eenheid van de regel wanneer die converteerbaar was;
      // zo niet, dan kunnen we deze regel niet meerekenen.
      let kosten: number | null = null
      let prijsPerEenheid: number | null = null
      if (prijs && hoeveelheid > 0) {
        const inRegelEenheid = eenheid && prijs.eenheid !== eenheid
          ? (() => {
              const f = convertEenheid(1, eenheid, prijs.eenheid)
              return f === null ? null : prijs.prijs * f
            })()
          : prijs.prijs
        if (inRegelEenheid !== null) {
          prijsPerEenheid = rond(inRegelEenheid, 4)
          kosten = rond(inRegelEenheid * hoeveelheid, 2)
        }
      }

      if (kosten === null) onbekend++
      else {
        ingredientKosten += kosten
        perSoort[soort] = rond((perSoort[soort] || 0) + kosten, 2)
      }

      regels.push({
        naam: String(regel?.naam || ''), soort, hoeveelheid, eenheid,
        prijsPerEenheid, kosten, prijsBron: prijs?.bron ?? null,
      })
    }
  }

  const liters = invoer.liters ?? (getal(r.batch_size) ?? 0)
  const overigeKosten = rond(invoer.overigeKosten ?? 0, 2)
  const verliesPct = Math.max(0, Math.min(99, invoer.verliesPct ?? 0))
  const litersNaVerlies = rond(liters * (1 - verliesPct / 100), 1)
  // Alleen wat je daadwerkelijk afvult kost verpakking.
  const verpakkingKosten = rond(Math.max(0, invoer.verpakkingPerLiter ?? 0) * litersNaVerlies, 2)
  const totaal = rond(ingredientKosten + overigeKosten + verpakkingKosten, 2)
  const accijns = rond(Math.max(0, invoer.accijnsPerLiter ?? 0) * litersNaVerlies, 2)
  const totaalMetAccijns = rond(totaal + accijns, 2)

  return {
    regels,
    ingredientKosten: rond(ingredientKosten, 2),
    perSoort,
    onbekend,
    overigeKosten,
    verpakkingKosten,
    totaal,
    accijns,
    totaalMetAccijns,
    liters: rond(liters, 1),
    verliesPct: rond(verliesPct, 1),
    litersNaVerlies,
    perLiterBrouwzaal: liters > 0 ? rond(totaal / liters, 3) : null,
    perLiterVerkoopbaar: litersNaVerlies > 0 ? rond(totaal / litersNaVerlies, 3) : null,
    perLiterVerkoopbaarMetAccijns: litersNaVerlies > 0 ? rond(totaalMetAccijns / litersNaVerlies, 3) : null,
  }
}

// ── Wat kost één fles? ──────────────────────────────────────────────────────

export interface EenheidKostprijs {
  /** Naam van de verpakking, of leeg bij de standaardeenheid. */
  naam: string
  /** Inhoud van één eenheid in liters. */
  inhoud: number
  /** Aandeel van deze verpakking in je afvullingen (0–1); 0 = standaardeenheid. */
  aandeel: number
  /** Het bier zelf: ingrediënten en vaste kosten over deze inhoud. */
  bier: number
  /** De verpakking zelf: fles + kroonkurk + etiket, of het fust. */
  verpakking: number
  /** Bier + verpakking, zonder accijns. */
  totaal: number
  /** Accijns over deze inhoud. */
  accijns: number
  totaalMetAccijns: number
}

/** Eén verpakking om mee te rekenen. `VerpakkingMixRegel` past hier zo in. */
export interface EenheidInvoer {
  naam: string
  inhoud: number
  kostenPerStuk: number
  aandeel?: number
}

/**
 * De kostprijs per verpakte eenheid — "wat kost één fles" leest nu eenmaal
 * makkelijker dan een prijs per liter.
 *
 * Bewust niet simpelweg de literprijs × 0,33: de verpakking verschilt per
 * eenheid. Een fles kost €0,32 aan glas, kroonkurk en etiket, een liter uit een
 * fust maar €0,125. Dus rekenen we het bier per liter (ingrediënten en vaste
 * kosten over de verkoopbare liters) en tellen we de échte verpakkingsprijs van
 * díe eenheid erbij.
 *
 * Geef één eenheid mee (de referentieverpakking bij een recept) of meerdere
 * (bijvoorbeeld je hele afvulmix). Geen enkele bruikbare eenheid? Dan blijft er
 * één standaardeenheid over (33 cl) met alleen het bier — de verpakking is dan
 * immers onbekend.
 */
export function kostprijsPerEenheid(
  kostprijs: ReceptKostprijs,
  eenheden?: EenheidInvoer[] | null,
  standaardInhoud = 0.33,
): EenheidKostprijs[] {
  const liters = kostprijs.litersNaVerlies
  if (liters <= 0) return []
  const bierPerLiter = (kostprijs.ingredientKosten + kostprijs.overigeKosten) / liters

  const accijnsPerLiter = kostprijs.litersNaVerlies > 0 ? kostprijs.accijns / kostprijs.litersNaVerlies : 0

  const regels = (eenheden || []).filter(r => r && r.inhoud > 0)
  if (!regels.length) {
    const bier = rond(bierPerLiter * standaardInhoud, 3)
    const accijns = rond(accijnsPerLiter * standaardInhoud, 3)
    return [{naam: '', inhoud: standaardInhoud, aandeel: 0, bier, verpakking: 0,
             totaal: bier, accijns, totaalMetAccijns: rond(bier + accijns, 3)}]
  }

  return regels.map(r => {
    const bier = rond(bierPerLiter * r.inhoud, 3)
    const verpakking = rond(r.kostenPerStuk, 3)
    const accijns = rond(accijnsPerLiter * r.inhoud, 3)
    const totaal = rond(bier + verpakking, 3)
    return {
      naam: r.naam, inhoud: r.inhoud, aandeel: r.aandeel ?? 0,
      bier, verpakking, totaal, accijns, totaalMetAccijns: rond(totaal + accijns, 3),
    }
  })
}

// ── Accijns ─────────────────────────────────────────────────────────────────

export interface ReceptAccijns {
  /** Accijns per liter, tegen het geldende tarief. */
  perLiter: number
  /** Waar de berekening op steunt. */
  abv: number
  plato: number
  r1: number
  r2: number
  /**
   * Welke grondslag de hoogste uitkomst gaf — de wet rekent met de hoogste:
   * `abv` = per volumeprocent, `plato` = per graad Plato, `minimum` = het
   * vaste minimumtarief, `formule` = je eigen formule, `geen` = te weinig
   * gegevens (geen ABV en geen Plato).
   */
  grondslag: 'abv' | 'plato' | 'minimum' | 'formule' | 'geen'
}

/**
 * De accijns per liter volgens dit recept, tegen het tarief van `datum`
 * (standaard vandaag, dus het tarief van het lopende jaar).
 *
 * Het alcoholpercentage komt uit het recept (het doel-ABV), het Plato-gehalte
 * uit het begin-SG. Zonder allebei valt er niets te rekenen: dan zou alleen het
 * minimumtarief overblijven en dat is geen voorspelling maar een ondergrens.
 *
 * Let op: accijns is geen productiekostenpost. De schuld ontstaat pas bij
 * uitslag uit het AGP; op export en op wat je onder schorsing verplaatst betaal
 * je hem niet. Daarom telt de voorcalculatie hem apart — zie
 * `ReceptKostprijs.accijns` naast `totaal`.
 */
export function receptAccijns(
  recept: any,
  accijnsInst?: any | null,
  datum: string = tod(),
): ReceptAccijns {
  const tar = tariefVoorDatum(accijnsInst, datum)
  const abv = getal(recept?.ABV) ?? 0
  const og = getal(recept?.OG) ?? 0
  const plato = getal(recept?.platogehalte) ?? (og > 1 ? rond(sgToPlato(og), 1) : 0)
  const leeg: ReceptAccijns = {perLiter: 0, abv, plato, r1: tar.r1, r2: tar.r2, grondslag: 'geen'}
  if (abv <= 0 && plato <= 0) return leeg

  const eff = {...(accijnsInst || {}), tarief_per_hl_plato: tar.r3}
  const perLiter = accijnsCalc(1, abv, tar.r1, tar.r2, eff, plato)
  if (!(perLiter > 0)) return leeg

  // Welke grondslag won? Zelfde termen als in `accijnsCalc`.
  const hl = 0.01
  const abvBased = hl * abvVoorAccijns(abv) * tar.r1
  const platoBased = tar.r3 && plato ? hl * plato * tar.r3 : 0
  const grondslag: ReceptAccijns['grondslag'] =
    accijnsInst?.customFormulaEnabled && accijnsInst?.customFormula ? 'formule'
      : platoBased >= abvBased && platoBased >= hl * tar.r2 ? 'plato'
      : abvBased >= hl * tar.r2 ? 'abv'
      : 'minimum'

  return {perLiter: rond(perLiter, 4), abv, plato, r1: tar.r1, r2: tar.r2, grondslag}
}

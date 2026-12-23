// Afvulsessie — lotcode, houdbaarheidsdatum en de blokkades eromheen
//
// Eén tank wordt vaak in meerdere sessies afgevuld, soms met een verstelling
// van de canner ertussen. Zonder sessie-aanduiding in de lotcode moet bij een
// sluitprobleem de hele batch teruggehaald worden in plaats van alleen de
// betrokken sessie — het verschil tussen een recall van tweehonderd blikken en
// een van tweeduizend (HACCP-handboek §11.1).
//
// Net als in `haccp.ts` geeft deze module i18n-sleutels terug, geen tekst.

import type {
  AfvulSessie, Batch, HaccpInst, HaccpVrijgave, SluitControle, ThtKlasse,
} from '../types'
import type { BlokkadeReden, BlokkadeResultaat, EtiketDekking, RisicoResultaat } from './haccp'
import { etiketDektProduct, haccpInst, isLegacyBatch, magAfvullen, sessieCcp2, sessieEtiketteren } from './haccp'

const blokkade = (redenen: BlokkadeReden[]): BlokkadeResultaat =>
  ({toegestaan: redenen.length === 0, redenen})

// ── Sessienummering en lotcode ──────────────────────────────────────────────

/** Sessienummers worden nooit hergebruikt, ook niet na een afgebroken sessie:
 *  een lotcode die twee keer bestaat maakt tracering onmogelijk. */
export const volgendSessieNr = (sessies: AfvulSessie[], batchId: number): number => {
  const eigen = (sessies || []).filter(s => s.batch_id === batchId)
  return eigen.reduce((max, s) => Math.max(max, Number(s.sessie_nr) || 0), 0) + 1
}

/** Partij-aanduiding conform Richtlijn 2011/91/EU: de letter L en het
 *  batchnummer — bijvoorbeeld `L2431`. Wordt dezelfde batch op een tweede
 *  moment afgevuld, dan krijgt dat moment zijn eigen code: `L2431-B2`, `-B3`
 *  enzovoort. Zo blijft de gewone code kort, en kan een terugroepactie zich
 *  toch tot één afvulmoment beperken. Sessies van vóór 1.13.49 heten
 *  `L2431-B1`; die codes staan op de verpakking en veranderen nooit. Zonder
 *  batchnummer valt de code terug op het interne batch-id, zodat er altijd een
 *  code is. */
export const lotcodeVoorSessie = (
  batch: Pick<Batch, 'id' | 'batch_nummer'> | null | undefined,
  sessieNr: number
): string => {
  const ruw = String(batch?.batch_nummer || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const kern = ruw || String(batch?.id ?? '')
  return sessieNr > 1 ? `L${kern}-B${sessieNr}` : `L${kern}`
}

export const lotcodeIsUniek = (code: string, sessies: AfvulSessie[]): boolean =>
  !(sessies || []).some(s => s.lotcode === code)

/** Sessienummer en lotcode voor een nieuwe sessie van deze batch: het
 *  volgende nummer, opgehoogd tot de code nergens anders voorkomt (ook niet
 *  bij een andere batch met hetzelfde batchnummer). Eén plek voor het starten
 *  van een sessie, het achteraf vastleggen en de voorvertoning in het
 *  formulier. Uniek tegen de stand die je meegeeft — dat de code óók op de
 *  server uniek is, bewaakt de server zelf (een tweede apparaat met een oude
 *  stand kiest anders hetzelfde nummer). */
export const nieuweLotcode = (
  sessies: AfvulSessie[] | null | undefined,
  batch: Pick<Batch, 'id' | 'batch_nummer'>,
): {sessie_nr: number; lotcode: string} => {
  const lijst = sessies || []
  // Draagt een andere batch per ongeluk hetzelfde batchnummer en heeft die al
  // `L2431-B…`, dan is `L2431` ook niet vrij: een terugroepactie op L2431 zou
  // anders twee bieren raken.
  const bezet = (code: string, nr: number): boolean => !lotcodeIsUniek(code, lijst)
    || (nr === 1 && lijst.some(s => s.batch_id !== batch.id
      && String(s.lotcode || '').toUpperCase().startsWith(`${code}-B`)))
  let nr = volgendSessieNr(lijst, batch.id)
  let code = lotcodeVoorSessie(batch, nr)
  while (bezet(code, nr)) {
    nr += 1
    code = lotcodeVoorSessie(batch, nr)
  }
  return {sessie_nr: nr, lotcode: code}
}

/** De lotcode van een afvulling zoals hij op de verpakking staat: haar eigen
 *  `lotcode` (bevroren bij het afvullen), anders die van haar afvulsessie.
 *  Leeg voor een afvulling van vóór de sessies zonder eigen code — dan is er
 *  geen lotcode, en het batchnummer is iets anders: dat hoort er nooit voor in
 *  de plaats te staan. Voor alles in de verkoop dat de lotcode toont (de
 *  pickmodal, straks pakbon en picklijst); de tracering (trace.ts) volgt
 *  dezelfde regel. */
export const lotcodeVanAfvulling = (
  afvulling: {lotcode?: string | null; sessie_id?: number | null} | null | undefined,
  sessies: ReadonlyArray<Pick<AfvulSessie, 'id' | 'lotcode'>> | null | undefined,
): string => {
  if (!afvulling) return ''
  const eigen = String(afvulling.lotcode ?? '').trim()
  if (eigen) return eigen
  if (afvulling.sessie_id == null) return ''
  const sessie = (sessies || []).find(s => !!s && s.id === afvulling.sessie_id)
  return String(sessie?.lotcode ?? '').trim()
}

// ── Houdbaarheidsdatum (handboek §3.3) ──────────────────────────────────────

/** De THT is een garantie, geen inschatting. Omdat het product levend is en er
 *  na het verpakken geen afdodingsstap volgt, is hij bewust conservatief:
 *
 *    ≥ 10 % vol                          geen THT (bijlage X, Vo. 1169/2011)
 *    vers fruit / hout / ongekookt        3 maanden — hoogste kans op nagisting
 *    gepasteuriseerde purée               6 maanden
 *    standaardbier                        9 maanden
 *
 *  Het alcoholpercentage gaat vóór: boven de grens vervalt de THT-plicht
 *  ongeacht de toevoegingen. */
export const thtKlasseVoorBatch = (
  abv: number | string | null | undefined,
  risico: Pick<RisicoResultaat, 'ongekookt' | 'gepasteuriseerd'>,
  instRaw?: Partial<HaccpInst> | null
): ThtKlasse => {
  const inst = haccpInst(instRaw)
  const pct = Number(abv)
  if (isFinite(pct) && pct >= inst.tht_abv_grens_geen) return 'geen'
  if ((risico?.ongekookt || []).length) return 'm3'
  if ((risico?.gepasteuriseerd || []).length) return 'm6'
  return 'm9'
}

export const thtMaanden = (
  klasse: ThtKlasse,
  instRaw?: Partial<HaccpInst> | null
): number | null => {
  const inst = haccpInst(instRaw)
  if (klasse === 'geen') return null
  if (klasse === 'm3') return inst.tht_maanden_ongekookt
  if (klasse === 'm6') return inst.tht_maanden_gepasteuriseerd
  return inst.tht_maanden_standaard
}

/** Datum plus een aantal maanden, met clamping op het maandeinde: 30 november
 *  plus 3 maanden wordt 28 (of 29) februari, niet 2 of 3 maart. */
export const datumPlusMaanden = (datum: string, maanden: number): string => {
  const d = new Date(`${datum}T00:00:00`)
  if (isNaN(d.getTime())) return ''
  const dag = d.getDate()
  const doel = new Date(d.getTime())
  doel.setDate(1)
  doel.setMonth(doel.getMonth() + maanden)
  const laatsteDag = new Date(doel.getFullYear(), doel.getMonth() + 1, 0).getDate()
  doel.setDate(Math.min(dag, laatsteDag))
  const mm = String(doel.getMonth() + 1).padStart(2, '0')
  const dd = String(doel.getDate()).padStart(2, '0')
  return `${doel.getFullYear()}-${mm}-${dd}`
}

export const berekenTht = (
  startdatum: string,
  klasse: ThtKlasse,
  instRaw?: Partial<HaccpInst> | null
): {tht: string | null; maanden: number | null; klasse: ThtKlasse} => {
  const maanden = thtMaanden(klasse, instRaw)
  if (maanden == null) return {tht: null, maanden: null, klasse}
  const tht = datumPlusMaanden(startdatum, maanden)
  return {tht: tht || null, maanden, klasse}
}

/** Een handmatige THT overschrijft de berekening, maar schakelt de THT-plicht
 *  niet uit: onder de alcoholgrens (klasse ≠ 'geen') is een geldige datum
 *  verplicht, anders start de sessie zonder THT en erven alle afvullingen dat.
 *  Een reden is altijd verplicht. Geeft terug wat er ontbreekt, of null. */
export const thtHandmatigBlokkade = (
  handmatig: boolean,
  datum: string | null | undefined,
  reden: string | null | undefined,
  klasse: ThtKlasse,
): 'reden' | 'datum' | null => {
  if (!handmatig) return null
  if (!String(reden || '').trim()) return 'reden'
  const d = String(datum || '').trim()
  if (d) {
    // Een ingevulde datum moet een echte datum zijn, ook boven de grens.
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(`${d}T00:00:00`).getTime())
      ? null : 'datum'
  }
  return klasse === 'geen' ? null : 'datum'
}

// ── Blokkades rond de sessie ────────────────────────────────────────────────

/** Alle lopende sessies van een batch. Eén tank gaat vaak in twee verpakkingen
 *  tegelijk de deur uit (fust én fles); elk verpakkingstype heeft zijn eigen
 *  sluitcontrole en dus zijn eigen sessie met eigen lotcode. Ze lopen daarom
 *  naast elkaar in plaats van na elkaar. */
export const openSessiesVoorBatch = (
  sessies: AfvulSessie[],
  batchId: number
): AfvulSessie[] =>
  (sessies || []).filter(s => s.batch_id === batchId && s.status === 'open')

export const openSessieVoorBatch = (
  sessies: AfvulSessie[],
  batchId: number
): AfvulSessie | null => openSessiesVoorBatch(sessies, batchId)[0] || null

/** De sessie waarin nú geregistreerd wordt: de gekozen sessie zolang die
 *  openstaat, anders de eerst lopende. Zo blijft er altijd een sessie
 *  geselecteerd, ook nadat de gekozen sessie is afgesloten. */
export const actieveSessie = (
  sessies: AfvulSessie[],
  batchId: number,
  actiefId?: number | null
): AfvulSessie | null => {
  const open = openSessiesVoorBatch(sessies, batchId)
  return open.find(s => s.id === actiefId) || open[0] || null
}

/**
 * "ABV vastzetten" is verplicht vóór de eerste afvulsessie, net als de CCP 1-
 * vrijgave: de voorcalculatie bij het afvullen, de uitslagaccijns, het
 * accijnsrecord en de THT-klasse lezen `batch.ABV` (met 0 als terugval), dus
 * die mag dan niet leeg zijn of nog een schatting (opzet 5.3). Een batch die
 * al een sessie of een afvulling heeft, wordt niet met terugwerkende kracht
 * geblokkeerd — net als een legacy-batch bij CCP 1. Geen afwijkingsroute:
 * vastzetten kan altijd (de berekende waarde, of een labwaarde).
 */
export const abvVastgezetBlokkade = (
  batch: (Pick<Batch, 'id'> & Partial<Pick<Batch, 'ABV' | 'abv_definitief'>>) | null | undefined,
  sessies: Array<{batch_id?: number | string | null}> | null | undefined,
  afvullingen?: Array<{batch_id?: number | string | null}> | null,
): BlokkadeReden | null => {
  if (!batch) return null
  if (batch.abv_definitief && Number(batch.ABV) > 0) return null
  const vanBatch = (r: {batch_id?: number | string | null} | null | undefined) =>
    !!r && r.batch_id != null && String(r.batch_id) === String(batch.id)
  if ((sessies || []).some(vanBatch) || (afvullingen || []).some(vanBatch)) return null
  return {code: 'abv_niet_vastgezet', i18nKey: 'haccp_blok_abv_niet_vastgezet'}
}

/**
 * Mag de batch naar de fase Afvullen? Dezelfde twee poorten als de eerste
 * sessie: de CCP 1-vrijgave (behalve voor een legacy-batch, afgevuld vóór de
 * sessies) en de vastgezette ABV. De knop "Naar afvullen" staat uit met deze
 * redenen erbij; doorgaan langs CCP 1 kan alleen via de afwijking op het
 * vrijgaveformulier zelf.
 */
export const magNaarAfvullen = (
  batch: (Pick<Batch, 'id'> & Partial<Pick<Batch, 'ABV' | 'abv_definitief'>>) | null | undefined,
  ctx: {
    vrijgaven?: HaccpVrijgave[] | null
    sessies?: Array<{batch_id?: number | string | null}> | null
    afvullingen?: Array<{batch_id: number; sessie_id?: number}> | null
  },
): BlokkadeResultaat => {
  if (!batch) return blokkade([])
  const redenen: BlokkadeReden[] = []
  const abv = abvVastgezetBlokkade(batch, ctx.sessies, ctx.afvullingen)
  if (abv) redenen.push(abv)
  if (!isLegacyBatch(batch.id, ctx.afvullingen || [])) {
    redenen.push(...magAfvullen(batch.id, ctx.vrijgaven || []).redenen)
  }
  return blokkade(redenen)
}

/** Een sessie kan niet gestart worden zonder vrijgave (CCP 1) en zonder
 *  bevestigde reiniging en desinfectie van de afvuller. Per verpakkingstype
 *  loopt er hooguit één sessie: twee open sessies op hetzelfde type maken
 *  onnavolgbaar bij welke lotcode een sluitcontrole hoort. Met `abv` erbij
 *  geldt ook de poort van de vastgezette ABV (`abvVastgezetBlokkade`). */
export const magSessieStarten = (
  batchId: number,
  vrijgaven: HaccpVrijgave[],
  invoer: {reiniging_bevestigd?: boolean; verpakking_id?: number | null},
  sessies: AfvulSessie[],
  abv?: {
    batch: (Pick<Batch, 'id'> & Partial<Pick<Batch, 'ABV' | 'abv_definitief'>>) | null | undefined
    afvullingen?: Array<{batch_id?: number | string | null}> | null
  } | null,
): BlokkadeResultaat => {
  const redenen: BlokkadeReden[] = [...magAfvullen(batchId, vrijgaven).redenen]
  const abvReden = abv ? abvVastgezetBlokkade(abv.batch, sessies, abv.afvullingen) : null
  if (abvReden) redenen.unshift(abvReden)
  if (!invoer.reiniging_bevestigd) {
    redenen.push({code: 'reiniging_niet_bevestigd', i18nKey: 'haccp_blok_reiniging'})
  }
  if (!invoer.verpakking_id) {
    redenen.push({code: 'geen_verpakking', i18nKey: 'haccp_blok_geen_verpakking'})
  } else if (openSessiesVoorBatch(sessies, batchId)
      .some(s => Number(s.verpakking_id) === Number(invoer.verpakking_id))) {
    redenen.push({code: 'verpakking_al_open', i18nKey: 'haccp_blok_verpakking_al_open'})
  }
  return blokkade(redenen)
}

/** Afvullen mag alleen binnen een open sessie waarvan de startcontrole is
 *  gedaan en waarin geen afkeuring openstaat.
 *
 *  Met `etiketcontroles` erbij geldt ook CCP 3: het product dat je afvult moet
 *  in deze sessie een goedgekeurde etiketcontrole hebben (of een met een
 *  vastgelegde afwijking). Anders kon je flessen als 'IPA' registreren terwijl
 *  de allergenen van 'Milkshake IPA' waren vergeleken. Zolang er nog geen
 *  product gekozen is, zegt deze toets niets — dat vraagt het formulier zelf. */
export const magAfvullingRegistreren = (
  sessie: AfvulSessie | null,
  controles: SluitControle[],
  etiketcontroles?: EtiketDekking[] | null,
  productId?: number | string | null,
): BlokkadeResultaat => {
  if (!sessie) {
    return blokkade([{code: 'geen_open_sessie', i18nKey: 'haccp_blok_geen_open_sessie'}])
  }
  const eigen = (controles || []).filter(c => c.sessie_id === sessie.id)
  const redenen: BlokkadeReden[] = []
  // Alleen de sluitcontrole vraagt een controle vóór de eerste verpakking. De
  // lege-flesseninspectie gebeurt fles voor fles tijdens het vullen; die leg je
  // vast vóór het afsluiten (`magSessieAfsluiten`).
  if (sessieCcp2(sessie) === 'sluitcontrole') {
    if (!eigen.some(c => c.aanleiding === 'start' && c.resultaat === 'goedgekeurd')) {
      redenen.push({code: 'geen_startcontrole', i18nKey: 'haccp_blok_geen_startcontrole'})
    }
    const laatste = eigen.slice().sort((a, b) =>
      String(a.paraaf?.tijdstip || '').localeCompare(String(b.paraaf?.tijdstip || '')))
    if (laatste.length && laatste[laatste.length - 1].resultaat === 'afgekeurd') {
      redenen.push({code: 'open_afkeur', i18nKey: 'haccp_blok_open_afkeur_afvullen'})
    }
  }
  // Gaat het etiket er pas na de vrijgave op, dan is er tijdens het afvullen nog
  // geen etiketcontrole te doen (de afvulling krijgt `etiket_volgt`).
  if (etiketcontroles && productId != null && productId !== '' && sessieEtiketteren(sessie) !== 'na_vrijgave'
      && !etiketDektProduct(etiketcontroles, sessie.id, productId)) {
    redenen.push({code: 'geen_etiketcontrole_product', i18nKey: 'haccp_blok_geen_etiketcontrole_product'})
  }
  return blokkade(redenen)
}

/** Het product van de laatste etiketcontrole in deze sessie die het afvullen
 *  toestaat — het voor de hand liggende product voor de volgende afvulling. */
export const productVanLaatsteEtiketcontrole = (
  etiketcontroles: Array<EtiketDekking & {paraaf?: {tijdstip?: string}}> | null | undefined,
  sessieId: number,
): number | null => {
  const geldig = (etiketcontroles || [])
    .filter(e => !!e && e.sessie_id === sessieId && !!Number(e.product_id)
      && (e.resultaat === 'goedgekeurd' || e.afwijking_id != null))
    .sort((a, b) => String(a.paraaf?.tijdstip || '').localeCompare(String(b.paraaf?.tijdstip || '')))
  return geldig.length ? Number(geldig[geldig.length - 1].product_id) : null
}

// ── Dekking van de sluitcontroles (handboek §9.2) ───────────────────────────

/** De momenten waarop er tijdens een sessie een sluitcontrole hoort te zijn:
 *  bij de start, daarna elk halfuur, en aan het eind. Puur rekenwerk over de
 *  klok — het zegt niets over wat er werkelijk gedaan is. */
export const verwachteControleMomenten = (
  startTijd: string,
  eindTijd: string,
  intervalMin: number
): string[] => {
  const naarMin = (hhmm: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim())
    if (!m) return null
    const u = Number(m[1]); const min = Number(m[2])
    return u >= 0 && u < 24 && min >= 0 && min < 60 ? u * 60 + min : null
  }
  const van = naarMin(startTijd)
  const tot = naarMin(eindTijd)
  const stap = Math.max(1, Math.round(intervalMin) || 30)
  if (van == null || tot == null || tot < van) return []
  const uit: string[] = []
  for (let m = van; m <= tot; m += stap) {
    uit.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  }
  // Het eindmoment hoort er altijd bij, ook als het niet op een heel interval
  // valt: de laatste verpakking van de sessie moet gecontroleerd zijn.
  const laatste = `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`
  if (uit[uit.length - 1] !== laatste) uit.push(laatste)
  return uit
}

/** Hoeveel controles er bij deze sessieduur horen tegenover hoeveel er zijn
 *  vastgelegd. Bedoeld om te waarschuwen, niet om te blokkeren: ontbrekende
 *  controles achteraf bijmaken zou het bewijs juist waardeloos maken. */
export const controleDekking = (
  startTijd: string,
  eindTijd: string,
  aantalVastgelegd: number,
  intervalMin: number
): {verwacht: number; vastgelegd: number; tekort: number} => {
  const verwacht = verwachteControleMomenten(startTijd, eindTijd, intervalMin).length
  const vastgelegd = Math.max(0, Number(aantalVastgelegd) || 0)
  return {verwacht, vastgelegd, tekort: Math.max(0, verwacht - vastgelegd)}
}

// ── Lots van de verpakking ──────────────────────────────────────────────────

/** De lots van de vorige afvulling als voorstel: het flessenlot van de laatste
 *  sessie met dezelfde verpakking (33 en 75 cl komen uit andere leveringen), het
 *  kroonkurkenlot van de laatste sessie die er een had (dezelfde zak gaat over
 *  formaten heen). Leeg als er niets is — nooit een gok. */
export const vorigeLots = (
  sessies: ReadonlyArray<Pick<AfvulSessie, 'verpakking_id' | 'start' | 'flessenlot' | 'kroonkurkenlot'>> | null | undefined,
  verpakkingId: number | string | null | undefined,
): {flessenlot: string; kroonkurkenlot: string} => {
  const nieuwsteEerst = (sessies || []).filter(Boolean).slice()
    .sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')))
  const fles = verpakkingId == null || verpakkingId === '' ? undefined
    : nieuwsteEerst.find(s => Number(s.verpakking_id) === Number(verpakkingId) && String(s.flessenlot || '').trim())
  const kurk = nieuwsteEerst.find(s => String(s.kroonkurkenlot || '').trim())
  return {
    flessenlot: String(fles?.flessenlot || '').trim(),
    kroonkurkenlot: String(kurk?.kroonkurkenlot || '').trim(),
  }
}

/** Batches die geselecteerd mogen worden voor een nieuwe afvulsessie. */
export const vrijgegevenBatches = (
  batches: Batch[],
  vrijgaven: HaccpVrijgave[]
): Batch[] =>
  (batches || []).filter(b => magAfvullen(b.id, vrijgaven).toegestaan)

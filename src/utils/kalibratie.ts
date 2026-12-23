// Kalibratie van meetmiddelen (HACCP › Registers › Meetmiddelen).
//
// CCP 1 leunt op twee SG-metingen en een forceertest, de reiniging op de pH
// van het naspoelwater en een retourtemperatuur, de afvuldag op de druk in de
// tank. Een grens is zo goed als het instrument waarmee je hem meet: een
// auditor vraagt dan ook wanneer de thermometer, de pH-meter en de hydrometer
// voor het laatst zijn gecontroleerd. Dit register houdt per meetmiddel bij
// hoe vaak dat moet, wanneer het is gedaan en wat eruit kwam.
//
// Eén key: `haccp_meetmiddelen`, met de controles op het meetmiddel zelf. Er
// staan geen merken of typen in de code; de lijst is van de brouwerij.

export type MeetmiddelSoort =
  | 'thermometer' | 'ph' | 'hydrometer' | 'refractometer' | 'druk' | 'weegschaal' | 'overig'

export const MEETMIDDEL_SOORTEN: readonly MeetmiddelSoort[] =
  ['thermometer', 'ph', 'hydrometer', 'refractometer', 'druk', 'weegschaal', 'overig']

/** Voorgesteld interval per soort, in dagen — een pH-meter verloopt snel, de rest jaarlijks. */
export const KALIBRATIE_INTERVAL: Record<MeetmiddelSoort, number> = {
  thermometer: 365, ph: 30, hydrometer: 365, refractometer: 90, druk: 365, weegschaal: 365, overig: 365,
}

/** Zoveel dagen vóór de volgende controle wordt het een aandachtspunt. */
export const KALIBRATIE_WAARSCHUW_DAGEN = 14

export type KalibratieOordeel = 'goed' | 'bijgesteld' | 'afgekeurd'
export const KALIBRATIE_OORDELEN: readonly KalibratieOordeel[] = ['goed', 'bijgesteld', 'afgekeurd']

export interface KalibratieControle {
  /** 'JJJJ-MM-DD'. */
  datum: string
  /** De waarde die het instrument had moeten aanwijzen (ijswater 0 °C, buffer pH 7,00, water SG 1,000). */
  referentie?: number | null
  /** Wat het instrument aanwees. */
  gemeten?: number | null
  /** gemeten − referentie, bevroren bij het vastleggen. */
  afwijking?: number | null
  /** De tolerantie van dat moment (bevroren: een later aangepaste grens verandert het oordeel niet). */
  tolerantie?: number | null
  oordeel: KalibratieOordeel
  opmerking?: string
  /** Wie de controle deed (de ingelogde gebruiker). */
  door?: string
}

export interface Meetmiddel {
  id: number
  naam: string
  soort: MeetmiddelSoort
  /** Waar het voor gebruikt wordt ("SG voor CCP 1"). */
  waarvoor?: string
  eenheid?: string
  interval_dagen: number
  /** Toegestane afwijking van de referentie, in de eenheid van het instrument. */
  tolerantie?: number | null
  controles?: KalibratieControle[]
  gearchiveerd?: boolean
}

const ISO_DAG = /^(\d{4})-(\d{2})-(\d{2})$/

/** 'JJJJ-MM-DD' → dagnummer (hele dagen sinds 1970, zonder tijdzone). */
const dagNr = (iso: unknown): number | null => {
  const m = ISO_DAG.exec(String(iso ?? '').slice(0, 10))
  if (!m) return null
  const n = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000
  return Number.isFinite(n) ? n : null
}

const dagIso = (nr: number): string => new Date(nr * 86_400_000).toISOString().slice(0, 10)

const getal = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Het interval van een meetmiddel: het ingestelde, anders het voorstel van zijn soort. */
export const intervalVan = (m: Pick<Meetmiddel, 'soort' | 'interval_dagen'> | null | undefined): number => {
  const n = Math.round(Number(m?.interval_dagen))
  if (Number.isFinite(n) && n >= 1) return n
  return KALIBRATIE_INTERVAL[(m?.soort as MeetmiddelSoort)] ?? KALIBRATIE_INTERVAL.overig
}

/** De laatste controle (op datum; bij gelijke datum de laatst vastgelegde). */
export function laatsteControle(m: Pick<Meetmiddel, 'controles'> | null | undefined): KalibratieControle | null {
  let beste: KalibratieControle | null = null
  for (const c of m?.controles || []) {
    if (!c || dagNr(c.datum) === null) continue
    if (!beste || String(c.datum) >= String(beste.datum)) beste = c
  }
  return beste
}

export type KalibratieStand = 'nooit' | 'afgekeurd' | 'verlopen' | 'binnenkort' | 'in_orde'

export interface KalibratieStatus {
  stand: KalibratieStand
  /** De dag waarop de volgende controle uiterlijk moet, of null (nog nooit gecontroleerd). */
  volgende: string | null
  /** Dagen tot die dag; negatief = zoveel dagen te laat. */
  dagen: number | null
  laatste: KalibratieControle | null
}

/**
 * Hoe het meetmiddel ervoor staat. Een afgekeurd instrument blijft afgekeurd
 * tot een nieuwe controle goed is — ook als het interval nog niet om is.
 */
export function kalibratieStatus(m: Meetmiddel | null | undefined, vandaag: string): KalibratieStatus {
  const laatste = laatsteControle(m)
  if (!laatste) return { stand: 'nooit', volgende: null, dagen: null, laatste: null }
  const start = dagNr(laatste.datum) as number
  const volgendeNr = start + intervalVan(m)
  const nu = dagNr(vandaag)
  const dagen = nu === null ? null : volgendeNr - nu
  const volgende = dagIso(volgendeNr)
  if (laatste.oordeel === 'afgekeurd') return { stand: 'afgekeurd', volgende, dagen, laatste }
  if (dagen !== null && dagen < 0) return { stand: 'verlopen', volgende, dagen, laatste }
  if (dagen !== null && dagen <= KALIBRATIE_WAARSCHUW_DAGEN) return { stand: 'binnenkort', volgende, dagen, laatste }
  return { stand: 'in_orde', volgende, dagen, laatste }
}

export interface MetingOordeel {
  /** gemeten − referentie, afgerond op vier decimalen; null als een van beide ontbreekt. */
  afwijking: number | null
  /** Binnen de tolerantie? null = niet te zeggen (geen meting of geen tolerantie). */
  binnen: boolean | null
}

/** De afwijking van een meting tegen de referentie, en of die binnen de tolerantie valt. */
export function beoordeelMeting(referentie: unknown, gemeten: unknown, tolerantie: unknown): MetingOordeel {
  const r = getal(referentie), g = getal(gemeten), t = getal(tolerantie)
  if (r === null || g === null) return { afwijking: null, binnen: null }
  const afwijking = Math.round((g - r) * 10_000) / 10_000
  if (t === null || t < 0) return { afwijking, binnen: null }
  // Een kleine marge voor het afronden van kommagetallen (0,1 + 0,2).
  return { afwijking, binnen: Math.abs(afwijking) <= t + 1e-9 }
}

/** Het oordeel dat de meting zelf suggereert: binnen de tolerantie = goed, erbuiten = afgekeurd. */
export const voorgesteldOordeel = (o: MetingOordeel): KalibratieOordeel | null =>
  o.binnen === null ? null : o.binnen ? 'goed' : 'afgekeurd'

export interface ControleInvoer {
  datum: string
  referentie?: unknown
  gemeten?: unknown
  oordeel: KalibratieOordeel
  opmerking?: string
  door?: string
}

/** Waarom de controle nog niet vastgelegd kan worden (i18n-sleutel), of null. */
export function controleFout(invoer: ControleInvoer, vandaag: string): string | null {
  const d = dagNr(invoer.datum)
  if (d === null) return 'kal_fout_datum'
  const nu = dagNr(vandaag)
  if (nu !== null && d > nu) return 'kal_fout_toekomst'
  if (!KALIBRATIE_OORDELEN.includes(invoer.oordeel)) return 'kal_fout_oordeel'
  // Een afkeuring zonder uitleg zegt een auditor niets.
  if (invoer.oordeel !== 'goed' && !String(invoer.opmerking ?? '').trim()) return 'kal_fout_opmerking'
  return null
}

/** De controle zoals hij op het meetmiddel komt: met afwijking en de tolerantie van dat moment. */
export function bouwControle(invoer: ControleInvoer, m: Pick<Meetmiddel, 'tolerantie'>): KalibratieControle {
  const o = beoordeelMeting(invoer.referentie, invoer.gemeten, m.tolerantie)
  const opmerking = String(invoer.opmerking ?? '').trim()
  const door = String(invoer.door ?? '').trim()
  const tol = getal(m.tolerantie)
  return {
    datum: String(invoer.datum).slice(0, 10),
    ...(getal(invoer.referentie) !== null ? { referentie: getal(invoer.referentie) } : {}),
    ...(getal(invoer.gemeten) !== null ? { gemeten: getal(invoer.gemeten) } : {}),
    ...(o.afwijking !== null ? { afwijking: o.afwijking } : {}),
    ...(tol !== null && o.afwijking !== null ? { tolerantie: tol } : {}),
    oordeel: invoer.oordeel,
    ...(opmerking ? { opmerking } : {}),
    ...(door ? { door } : {}),
  }
}

/** De lijst met de controle erbij op het juiste meetmiddel (de andere blijven zoals ze zijn). */
export function metControle<T extends Meetmiddel>(meetmiddelen: readonly T[] | null | undefined, id: number, controle: KalibratieControle): T[] {
  return (meetmiddelen || []).map(m => (m.id === id ? { ...m, controles: [...(m.controles || []), controle] } : m))
}

export interface MeetmiddelAandacht {
  meetmiddel: Meetmiddel
  status: KalibratieStatus
}

const AANDACHT_VOLGORDE: Record<KalibratieStand, number> = { afgekeurd: 0, verlopen: 1, nooit: 2, binnenkort: 3, in_orde: 9 }

/**
 * De meetmiddelen die aandacht vragen: afgekeurd, over de datum, nog nooit
 * gecontroleerd of binnenkort aan de beurt. Gearchiveerde tellen niet. Het
 * dringendste eerst.
 */
export function meetmiddelenMetAandacht(meetmiddelen: readonly Meetmiddel[] | null | undefined, vandaag: string): MeetmiddelAandacht[] {
  return (meetmiddelen || [])
    .filter(m => m && !m.gearchiveerd && String(m.naam ?? '').trim())
    .map(m => ({ meetmiddel: m, status: kalibratieStatus(m, vandaag) }))
    .filter(x => x.status.stand !== 'in_orde')
    .sort((a, b) => AANDACHT_VOLGORDE[a.status.stand] - AANDACHT_VOLGORDE[b.status.stand]
      || (a.status.dagen ?? 0) - (b.status.dagen ?? 0)
      || String(a.meetmiddel.naam).localeCompare(String(b.meetmiddel.naam)))
}

/** Waarom het meetmiddel nog niet opgeslagen kan worden (i18n-sleutel), of null. */
export function meetmiddelFout(m: Partial<Meetmiddel>, bestaande: readonly Meetmiddel[] | null | undefined): string | null {
  const naam = String(m.naam ?? '').trim()
  if (!naam) return 'kal_fout_naam'
  if (!MEETMIDDEL_SOORTEN.includes(m.soort as MeetmiddelSoort)) return 'kal_fout_soort'
  const dubbel = (bestaande || []).some(x => x.id !== m.id && !x.gearchiveerd && String(x.naam ?? '').trim().toLowerCase() === naam.toLowerCase())
  if (dubbel) return 'kal_fout_dubbel'
  const interval = Number(m.interval_dagen)
  if (!Number.isFinite(interval) || interval < 1 || interval > 3650) return 'kal_fout_interval'
  const tol = getal(m.tolerantie)
  if (m.tolerantie !== undefined && m.tolerantie !== null && String(m.tolerantie) !== '' && (tol === null || tol < 0)) return 'kal_fout_tolerantie'
  return null
}

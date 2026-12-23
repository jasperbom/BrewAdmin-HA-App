// Waarden uit data in een API-adres: nooit ongecontroleerd.
//
// Een bestandsnaam, een WooCommerce-id of een HA-entiteit komt uit de opslag,
// en dus van iedereen die daar mag schrijven (een collega met een lagere rol,
// een webshoporder, een backup). Staat zo'n waarde kaal in een adres, dan
// bepaalt hij de route mee: de browser werkt `..` in een pad weg vóór hij het
// verzoek verstuurt. Een inkoopfactuur met de bijlage `../data/gebruikers_rollen`
// maakte van "bijlage verwijderen" (`api/delete_upload/<bestand>`, body `{}`)
// een POST naar `api/data/gebruikers_rollen` — door de beheerder die op
// Verwijderen klikte, met zijn rechten. Lege rollen = iedereen beheer.
//
// Daarom twee regels, op één plek:
//  - een bijlage gaat alleen in een adres als de naam eruitziet zoals de
//    server hem uitgeeft (`_valid_upload_filename` in server.py), en dan
//    ge-encodeerd — anders het vaste woord `ongeldig` (de server geeft 404);
//  - een pad naar een proxy (WooCommerce, Brewfather, Home Assistant) mag
//    geen `.`/`..`-deel, backslash of stuurteken bevatten, ook niet verpakt
//    als `%2e` — anders gaat er geen verzoek de deur uit.

/** Extensies die de server als bijlage kent (= `_ALLOWED_EXTENSIONS`, pytest bewaakt dat). Ruimer dan
 *  wat de app nu nog uploadt (`UPLOAD_EXTENSIES`): een oude .heic- of .tiff-bijlage moet te openen blijven. */
export const BIJLAGE_EXTENSIES: readonly string[] =
  ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'tiff', 'bmp', 'heic', 'heif']

/** Ziet deze naam eruit als een bijlage die de server zelf heeft opgeslagen? */
export const bijlageNaamGeldig = (naam: unknown): naam is string => {
  if (typeof naam !== 'string' || !naam || naam.length > 200 || naam.startsWith('.')) return false
  if (!/^[A-Za-z0-9._-]+$/.test(naam)) return false
  const punt = naam.lastIndexOf('.')
  if (punt <= 0) return false
  return BIJLAGE_EXTENSIES.includes(naam.slice(punt + 1).toLowerCase())
}

/** Het pad-deel voor een bijlage; een naam die de route zou veranderen wordt `ongeldig`. */
export const bijlagePadDeel = (naam: unknown): string =>
  bijlageNaamGeldig(naam) ? encodeURIComponent(naam) : 'ongeldig'

/** Eén keer decoderen zoals een server dat doet; kapotte codering = onveilig. */
const gedecodeerd = (tekst: string): string | null => {
  try { return decodeURIComponent(tekst) } catch { return null }
}

/**
 * Blijft dit pad binnen de route waar het achter komt? Kijkt naar het deel
 * vóór een eventuele `?`. Een leeg pad, een pad dat met `/` begint, een
 * `.`/`..`-deel (ook als `%2e%2e` of achter `%2f`), een backslash en
 * stuurtekens zijn niet veilig.
 */
export const proxyPadVeilig = (pad: unknown): pad is string => {
  if (typeof pad !== 'string' || !pad) return false
  const route = pad.split('?')[0].split('#')[0]
  if (!route || route.startsWith('/')) return false
  for (const vorm of [route, gedecodeerd(route)]) {
    if (vorm === null) return false
    // eslint-disable-next-line no-control-regex
    if (/[\\\u0000-\u001f\u007f]/.test(vorm)) return false
    if (vorm.split('/').some(deel => deel === '.' || deel === '..')) return false
  }
  return true
}

/** Fout die een onveilig pad meldt; de aanroeper toont zijn gewone foutmelding. */
export class OnveiligPadFout extends Error {
  constructor(pad: unknown) {
    super(`onveilig pad: ${String(pad).slice(0, 80)}`)
    this.name = 'OnveiligPadFout'
  }
}

/** Het pad zelf als het veilig is, anders een `OnveiligPadFout`. */
export const veiligProxyPad = (pad: unknown): string => {
  if (!proxyPadVeilig(pad)) throw new OnveiligPadFout(pad)
  return pad
}

/** Eén los pad-deel (een id, een entiteit): veilig én ge-encodeerd. */
export const veiligPadDeel = (deel: unknown): string => {
  const tekst = String(deel ?? '')
  if (!tekst || tekst === '.' || tekst === '..' || /[\\/\u0000-\u001f\u007f]/.test(tekst)) throw new OnveiligPadFout(deel)
  return encodeURIComponent(tekst)
}

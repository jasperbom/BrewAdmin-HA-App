// Bijlagen (foto of PDF) bij een afboeking of vernietiging — POST /api/upload.
// Eén helper voor de batchflow (VernietigingSection) en de productenpagina:
// die hadden elk een eigen kopie die een mislukte upload stil liet wegvallen.
// De gebruiker zag dan "verklaring-bijlage verplicht" terwijl hij er net één
// had gekozen.
import { ADDON_BASE, _wachtOpVerzending } from './api'
import { bijlageNaamGeldig, bijlagePadDeel } from './apiPad'

export interface Bijlage {
  naam: string
  bestand: string
}

// Plat (geen discriminated union): de pagina's draaien zonder strict, en daar
// vernauwt TypeScript niet op `ok`.
export interface UploadUitkomst {
  ok: boolean
  naam: string       // bestandsnaam zoals gekozen (voor de melding)
  status: number     // HTTP-status; 0 = netwerk, UPLOAD_TYPE_ONBEKEND = type
  bijlage?: Bijlage  // alleen bij ok
}

// Dezelfde lijst als de server (`_valid_upload_filename`): wat hier niet in
// staat weigert hij toch, dus liever meteen zeggen.
export const UPLOAD_EXTENSIES = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp']

// Status van een upload die niet eens verstuurd is: bestandstype niet toegestaan.
export const UPLOAD_TYPE_ONBEKEND = 415

// Grootste bestand dat de server aanneemt: een upload gaat als base64 in een
// JSON-body van hooguit 10 MB (MAX_CONTENT_LENGTH in server.py), dat is ruim
// 7 MB aan bestand. Groter = meteen zeggen, niet pas na het versturen.
export const UPLOAD_MAX_BYTES = 7 * 1024 * 1024
export const UPLOAD_TE_GROOT = 413

export const bijlageExtensie = (bestandsnaam: string): string =>
  (bestandsnaam.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')

const naarBase64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)))
  }
  return btoa(bin)
}

/** Het adres van een opgeslagen bijlage. Een naam die niet van de server komt
 *  (zie `utils/apiPad.ts`) wijst naar `ongeldig` en dus naar een 404. */
export const bijlageUrl = (bestand: unknown): string =>
  `${ADDON_BASE}api/file/${bijlagePadDeel(bestand)}`

/** Zo lang duurt het voor een wijziging bij de volgende render de verzendketen in gaat. */
const NA_DE_SAVE_MS = 1500

/**
 * Verwijder een opgeslagen bijlage, nádat de wijziging die hem loslaat is
 * weggeschreven. De server weigert (409) zolang een record er nog naar verwijst;
 * vertrok dit verzoek tegelijk met de save, dan won het vaak en bleef het
 * bestand voorgoed staan. Mislukt de save, dan blijft het bestand terecht staan:
 * dezelfde 409. Een naam die de route zou veranderen gaat de deur niet uit.
 */
export const verwijderBijlage = async (bestand: unknown): Promise<void> => {
  if (!bijlageNaamGeldig(bestand)) return
  await new Promise(r => setTimeout(r, NA_DE_SAVE_MS))
  await _wachtOpVerzending()
  await fetch(`${ADDON_BASE}api/delete_upload/${bijlagePadDeel(bestand)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  }).then(() => undefined, () => undefined)
}

// Upload één bestand. De server wijkt bij een naambotsing uit naar een vrije
// naam (`bestand` in het antwoord) — díé naam bewaren we.
export const uploadBijlage = async (file: File, prefix: string): Promise<UploadUitkomst> => {
  const ext = bijlageExtensie(file.name)
  if (!UPLOAD_EXTENSIES.includes(ext)) return { ok: false, status: UPLOAD_TYPE_ONBEKEND, naam: file.name }
  if (file.size > UPLOAD_MAX_BYTES) return { ok: false, status: UPLOAD_TE_GROOT, naam: file.name }
  const filename = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 9999)}.${ext}`
  try {
    const data = naarBase64(await file.arrayBuffer())
    const resp = await fetch(`${ADDON_BASE}api/upload/${filename}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    })
    if (!resp.ok) return { ok: false, status: resp.status, naam: file.name }
    const d = await resp.json().catch(() => ({}))
    const bestand = d && typeof d.bestand === 'string' && d.bestand ? d.bestand : filename
    return { ok: true, status: resp.status, naam: file.name, bijlage: { naam: file.name, bestand } }
  } catch {
    return { ok: false, status: 0, naam: file.name }
  }
}

// i18n-sleutel voor een mislukte upload; de melding krijgt {naam} mee.
export const uploadFoutSleutel = (status: number): string =>
  status === 403 ? 'err_upload_geweigerd_rol'
    : status === UPLOAD_TYPE_ONBEKEND ? 'err_upload_type'
      : status === UPLOAD_TE_GROOT ? 'err_upload_te_groot'
        : 'err_upload_mislukt'

import React from 'react'
import { t } from '../../i18n'
import Blad from '../../components/ui/Blad'
import Btn from '../../components/ui/Btn'
import Inp from '../../components/ui/Inp'
import Sel from '../../components/ui/Sel'
import LegeStaat from '../../components/ui/LegeStaat'
import RowActions from '../../components/ui/RowActions'
import StatusPil from '../../components/ui/StatusPil'
import ResponsiveLijst, { KAART_INTERACTIEF, type LijstKolom } from '../../components/ui/ResponsiveLijst'
import { useUndo } from '../../components/ui/UndoBar'
import { newId } from '../../utils/api'
import { fmtD, tod } from '../../utils/format'
import { logAudit } from '../../utils/audit'
import { voegBoekingToe } from '../../utils/journaal'
import { openInkoopFacturen } from '../../utils/facturen'
import { inkoopCenten } from '../../utils/factuurFilter'
import {
  kasStand, kasBoek, kasBedragCent, kasInvoerFout, bouwKasBoeking, kasBoekingVerwijderbaar, kasVerschilBoeking,
  gekoppeldeKasIds, type KasBoeking, type KasRegel, type KasSoort,
} from '../../utils/kas'
import { fmt, useAdmin } from './adminContext'

// De kas (Administratie › Bank › Kas): wat er in de la hoort te liggen, de
// telling aan het eind van de dag en wat er naar de bank ging. De regels
// staan in utils/kas.ts; contante verkopen komen uit de facturen van de kassa.

const geld = (cent: number): string => fmt((Number(cent) || 0) / 100)
const metTeken = (cent: number): string => `${cent < 0 ? '−' : '+'} ${geld(Math.abs(cent))}`

interface Concept {
  soort: KasSoort
  bedrag: string
  datum: string
  omschrijving: string
  factuurId: string
}

const SOORT_SLEUTEL: Record<KasRegel['soort'], string> = {
  begin: 'kas_soort_begin', telling: 'kas_soort_telling', afstorting: 'kas_soort_afstorting',
  opname: 'kas_soort_opname', uitgave: 'kas_soort_uitgave', verkoop: 'kas_soort_verkoop',
}

const BLAD_TITEL: Record<KasSoort, string> = {
  begin: 'kas_blad_begin', telling: 'kas_blad_telling', afstorting: 'kas_blad_afstorting',
  opname: 'kas_blad_opname', uitgave: 'kas_blad_uitgave',
}

function KasSectie() {
  const {
    kasBoekingen, setKasBoekingen, verkoopFacturen, inkoopFacturen, setInkoopFacturen, setJournaal,
    bankKoppelingen, auditLog, setAuditLog, whoami, gaNaarDoel,
  } = useAdmin()
  const undo = useUndo()
  const vandaag = tod()

  const stand = React.useMemo(() => kasStand(kasBoekingen, verkoopFacturen), [kasBoekingen, verkoopFacturen])
  const boek = React.useMemo(() => [...kasBoek(kasBoekingen, verkoopFacturen)].reverse(), [kasBoekingen, verkoopFacturen])
  const opDeBank = React.useMemo(() => gekoppeldeKasIds(bankKoppelingen), [bankKoppelingen])

  const [concept, setConcept] = React.useState<Concept | null>(null)
  const [fout, setFout] = React.useState('')
  const open = (soort: KasSoort) => {
    setFout('')
    setConcept({ soort, bedrag: '', datum: vandaag, omschrijving: '', factuurId: '' })
  }
  const zet = (deel: Partial<Concept>) => { setFout(''); setConcept(c => (c ? { ...c, ...deel } : c)) }

  // Uit de kas betaald: de open inkoopfacturen (de bon die je als factuur boekte).
  const openInkoop = React.useMemo(() => openInkoopFacturen(inkoopFacturen || [])
    .filter((f: any) => inkoopCenten(f).bruto_cent > 0).slice(-60).reverse(), [inkoopFacturen])
  const kiesFactuur = (id: string) => {
    const f = openInkoop.find((x: any) => String(x.id) === id)
    if (!f) { zet({ factuurId: '' }); return }
    zet({
      factuurId: id,
      bedrag: (inkoopCenten(f).bruto_cent / 100).toFixed(2).replace('.', ','),
      omschrijving: [f.leverancier, f.factuurnummer].filter(Boolean).join(' · '),
    })
  }

  const bewaar = () => {
    if (!concept) return
    const invoer = {
      soort: concept.soort, bedrag: concept.bedrag, datum: concept.datum, omschrijving: concept.omschrijving,
      door: whoami?.gebruiker || '',
      inkoop_factuur_id: concept.factuurId ? Number(concept.factuurId) : null,
    }
    const reden = kasInvoerFout(invoer, stand, vandaag)
    if (reden) { setFout(t(reden)); return }
    const nieuw = bouwKasBoeking(invoer, stand, newId(kasBoekingen || []), new Date().toISOString())
    setKasBoekingen((prev: KasBoeking[]) => [...(prev || []), nieuw])
    if (nieuw.soort === 'telling') {
      const regels = kasVerschilBoeking(nieuw, t('kas_verschil_omschrijving').replace('{datum}', fmtD(nieuw.datum) || nieuw.datum))
      if (regels.length) setJournaal((prev: any[]) => voegBoekingToe(prev || [], regels))
    }
    if (nieuw.soort === 'uitgave' && nieuw.inkoop_factuur_id) {
      setInkoopFacturen((prev: any[]) => (prev || []).map((f: any) => f.id === nieuw.inkoop_factuur_id
        ? { ...f, status: 'betaald', betaald_datum: nieuw.datum, betaald_uit_kas: nieuw.id } : f))
      logAudit(auditLog, setAuditLog, { entiteit: 'Inkoopfactuur', entiteit_id: nieuw.inkoop_factuur_id, actie: 'gewijzigd', omschrijving: 'Status → betaald (uit de kas)' })
    }
    logAudit(auditLog, setAuditLog, {
      entiteit: 'Kas', entiteit_id: nieuw.id, actie: 'aangemaakt',
      omschrijving: nieuw.soort === 'telling'
        ? `Kas geteld: ${geld(nieuw.geteld_cent || 0)} (verwacht ${geld(nieuw.verwacht_cent || 0)}, verschil ${metTeken(nieuw.bedrag_cent)})`
        : nieuw.soort === 'begin' ? `Kas in gebruik genomen met ${geld(nieuw.geteld_cent || 0)}`
        : `${nieuw.soort} ${geld(Math.abs(nieuw.bedrag_cent))}${nieuw.omschrijving ? ` — ${nieuw.omschrijving}` : ''}`,
    })
    setConcept(null)
  }

  // Verwijderen met vijf seconden terugweg; een uitgave zet zijn factuur weer open.
  const verwijder = (b: KasBoeking) => {
    undo.plan(`kas-weg-${b.id}`, t('kas_undo_verwijderd'), () => {
      setKasBoekingen((prev: KasBoeking[]) => (prev || []).filter(x => x.id !== b.id))
      if (b.soort === 'uitgave' && b.inkoop_factuur_id) {
        setInkoopFacturen((prev: any[]) => (prev || []).map((f: any) => {
          if (f.id !== b.inkoop_factuur_id || f.betaald_uit_kas !== b.id) return f
          const { betaald_uit_kas: _weg, betaald_datum: _datum, ...rest } = f
          return { ...rest, status: 'open' }
        }))
      }
      logAudit(auditLog, setAuditLog, { entiteit: 'Kas', entiteit_id: b.id, actie: 'verwijderd', omschrijving: `${b.soort} ${geld(Math.abs(b.bedrag_cent))} verwijderd` })
    })
  }

  // ── Het kasboek ───────────────────────────────────────────────────────────
  const omschrijving = (r: KasRegel): React.ReactNode => {
    const naam = t(SOORT_SLEUTEL[r.soort])
    if (r.soort === 'verkoop') {
      const n = r.bonnen || 0
      return <>{naam} <span className="text-gray-500">· {n === 1 ? t('kas_bon_1') : t('kas_bonnen').replace('{n}', String(n))}</span></>
    }
    const b = r.boeking
    // Bij een telling of de beginstand: wat er geteld is (en een opmerking als die er is).
    const extra = r.soort === 'telling' || r.soort === 'begin'
      ? [geld(b?.geteld_cent || 0), b?.omschrijving].filter(Boolean).join(' · ')
      : (b?.omschrijving || '')
    return <>{naam}{extra && <span className="text-gray-500"> · {extra}</span>}</>
  }
  const bankPil = (r: KasRegel) => {
    if (!r.boeking || (r.soort !== 'afstorting' && r.soort !== 'opname')) return null
    return opDeBank.has(Number(r.boeking.id))
      ? <StatusPil kleur="groen">{t('kas_pil_bank')}</StatusPil>
      : <StatusPil kleur="grijs">{t('kas_pil_bank_open')}</StatusPil>
  }
  const magWeg = (r: KasRegel): boolean =>
    !!r.boeking && kasBoekingVerwijderbaar(r.boeking, kasBoekingen) && !opDeBank.has(Number(r.boeking.id))
  const acties = (r: KasRegel) => {
    const b = r.boeking
    if (!b) return null
    const lijst = [
      ...((r.soort === 'afstorting' || r.soort === 'opname') && !opDeBank.has(Number(b.id))
        ? [{ id: 'bank', label: t('kas_naar_bank'), onClick: () => gaNaarDoel({ pagina: 'bank', filter: 'te_koppelen' }) }] : []),
      ...(magWeg(r) ? [{ id: 'weg', label: t('btn_delete'), soort: 'gevaar' as const, onClick: () => verwijder(b) }] : []),
    ]
    return lijst.length ? <RowActions acties={lijst} /> : null
  }
  const bedragCel = (r: KasRegel) => r.soort === 'begin'
    ? <span className="text-gray-400">—</span>
    : <span className={r.cent < 0 ? 'text-red-700' : r.cent > 0 ? 'text-green-700' : 'text-gray-500'}>{metTeken(r.cent)}</span>

  const kolommen: LijstKolom<KasRegel>[] = [
    { id: 'datum', kop: t('lbl_datum'), klasse: 'whitespace-nowrap w-28', cel: r => fmtD(r.datum) || '—' },
    { id: 'wat', kop: t('lbl_omschrijving'), cel: r => <span className="break-words">{omschrijving(r)}</span> },
    { id: 'bank', kop: '', klasse: 'whitespace-nowrap', breed: true, cel: r => bankPil(r) },
    { id: 'bedrag', kop: t('kas_kol_bedrag'), rechts: true, klasse: 'whitespace-nowrap', cel: bedragCel },
    { id: 'stand', kop: t('kas_kol_stand'), rechts: true, klasse: 'whitespace-nowrap', cel: r => <span className="font-medium text-gray-900">{geld(r.stand_cent)}</span> },
    { id: 'acties', kop: '', klasse: 'w-10', cel: r => <div className="flex justify-end">{acties(r)}</div> },
  ]
  const kaart = (r: KasRegel) => (
    <div className="flex items-start gap-3 min-w-0">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-gray-900 break-words">{omschrijving(r)}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
          <span>{fmtD(r.datum) || '—'}</span>
          {bankPil(r)}
        </div>
      </div>
      <div className="text-right flex-shrink-0">
        <div className="text-sm cijfer">{bedragCel(r)}</div>
        <div className="text-xs text-gray-500 cijfer">{geld(r.stand_cent)}</div>
      </div>
      {acties(r) && <div className={KAART_INTERACTIEF}>{acties(r)}</div>}
    </div>
  )

  // ── Het blad: tellen of boeken ────────────────────────────────────────────
  const geteld = concept ? kasBedragCent(concept.bedrag) : null
  const verschil = concept?.soort === 'telling' && geteld !== null ? geteld - stand.cent : null
  const blad = concept && (
    <Blad titel={t(BLAD_TITEL[concept.soort])} onSluit={() => setConcept(null)} onKlaar={bewaar} klaarLabel={t('btn_save')} laag>
      <div className="space-y-3">
      {concept.soort === 'begin' && <p className="text-sm text-gray-600">{t('kas_leeg_tekst')}</p>}
      {concept.soort === 'afstorting' && <p className="text-sm text-gray-600">{t('kas_uitleg_afstorting')}</p>}
      {concept.soort === 'opname' && <p className="text-sm text-gray-600">{t('kas_uitleg_opname')}</p>}
      {concept.soort === 'uitgave' && openInkoop.length > 0 && (
        <Sel label={t('kas_veld_factuur')} value={concept.factuurId} onChange={kiesFactuur} ph={t('kas_factuur_geen')}
          opts={openInkoop.map((f: any) => ({
            v: String(f.id),
            l: `${[f.leverancier, f.factuurnummer].filter(Boolean).join(' · ') || t('lbl_naamloos')} — ${geld(inkoopCenten(f).bruto_cent)}`,
          }))} />
      )}
      {concept.soort === 'uitgave' && <p className="text-sm text-gray-600">{t('kas_uitleg_uitgave')}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Inp label={t(concept.soort === 'begin' || concept.soort === 'telling' ? 'kas_veld_geteld' : 'lbl_bedrag')}
          value={concept.bedrag} onChange={v => zet({ bedrag: v })} placeholder="0,00" req autoComplete="off" />
        <Inp label={t('lbl_datum')} type="date" value={concept.datum} onChange={v => zet({ datum: v })} max={vandaag} cls="min-w-0" />
      </div>
      {concept.soort === 'telling' && (
        <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm">
          <div className="text-gray-700">{t('kas_tel_verwacht').replace('{bedrag}', geld(stand.cent))}</div>
          {verschil !== null && (
            <div className={`mt-0.5 font-medium ${verschil === 0 ? 'text-green-700' : verschil < 0 ? 'text-red-700' : 'text-orange-700'}`}>
              {verschil === 0 ? t('kas_tel_klopt')
                : t(verschil < 0 ? 'kas_tel_tekort' : 'kas_tel_over').replace('{bedrag}', geld(Math.abs(verschil)))}
            </div>
          )}
        </div>
      )}
      <Inp label={t(concept.soort === 'begin' || concept.soort === 'telling' ? 'lbl_opmerking' : 'lbl_omschrijving')}
        value={concept.omschrijving} onChange={v => zet({ omschrijving: v })} req={concept.soort === 'uitgave' && !concept.factuurId} />
      {fout && <p role="alert" className="text-sm text-red-700">{fout}</p>}
      </div>
    </Blad>
  )

  if (!stand.inGebruik) {
    return (
      <div className="space-y-4 min-w-0">
        <LegeStaat titel={t('kas_leeg_titel')} tekst={t('kas_leeg_tekst')} icoon="bank">
          <Btn onClick={() => open('begin')}>{t('kas_btn_begin')}</Btn>
        </LegeStaat>
        {blad}
      </div>
    )
  }

  const s = stand.sinds
  const sinds: string[] = [
    t(stand.anker?.soort === 'telling' ? 'kas_sinds_telling' : 'kas_sinds_begin')
      .replace('{datum}', fmtD(stand.anker?.datum || '') || '—').replace('{bedrag}', geld(stand.anker?.geteld_cent || 0)),
    ...(s.bonnen ? [t('kas_sinds_ontvangen').replace('{bedrag}', geld(s.ontvangen_cent))
      .replace('{bonnen}', s.bonnen === 1 ? t('kas_bon_1') : t('kas_bonnen').replace('{n}', String(s.bonnen)))] : []),
    ...(s.afgestort_cent ? [t('kas_sinds_afgestort').replace('{bedrag}', geld(s.afgestort_cent))] : []),
    ...(s.opgenomen_cent ? [t('kas_sinds_opgenomen').replace('{bedrag}', geld(s.opgenomen_cent))] : []),
    ...(s.uitgegeven_cent ? [t('kas_sinds_uitgegeven').replace('{bedrag}', geld(s.uitgegeven_cent))] : []),
  ]

  return (
    <div className="space-y-4 min-w-0">
      <div className="rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-5 flex flex-col md:flex-row md:items-center gap-4 min-w-0">
        <div className="flex-1 min-w-0">
          <div className="text-sm text-gray-600">{t('kas_in_de_kas')}</div>
          <div className="text-2xl font-bold text-gray-900 cijfer">{geld(stand.cent)}</div>
          <div className="mt-1 text-xs text-gray-500 break-words">{sinds.join(' · ')}</div>
        </div>
        <div className="flex items-center gap-2">
          <Btn onClick={() => open('telling')} cls="flex-1 md:flex-none">{t('kas_btn_tellen')}</Btn>
          <Btn v="secondary" onClick={() => open('afstorting')} cls="flex-1 md:flex-none">{t('kas_btn_afstorten')}</Btn>
          <RowActions acties={[
            { id: 'opname', label: t('kas_btn_opname'), onClick: () => open('opname') },
            { id: 'uitgave', label: t('kas_btn_uitgave'), onClick: () => open('uitgave') },
          ]} />
        </div>
      </div>

      <ResponsiveLijst<KasRegel>
        rijen={boek} sleutel={r => r.sleutel} kolommen={kolommen} kaart={kaart} label={t('kas_titel')} />
      {blad}
    </div>
  )
}

export default KasSectie

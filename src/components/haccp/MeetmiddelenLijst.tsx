import React from 'react'
import { t } from '../../i18n'
import Blad from '../ui/Blad'
import Btn from '../ui/Btn'
import Inp from '../ui/Inp'
import Sel from '../ui/Sel'
import StatusPil, { type PilKleur } from '../ui/StatusPil'
import RowActions from '../ui/RowActions'
import LegeStaat from '../ui/LegeStaat'
import { useUndo } from '../ui/UndoBar'
import { newId } from '../../utils/api'
import { fmtD, tod } from '../../utils/format'
import { logAudit } from '../../utils/audit'
import {
  MEETMIDDEL_SOORTEN, KALIBRATIE_INTERVAL, KALIBRATIE_OORDELEN, kalibratieStatus, beoordeelMeting, voorgesteldOordeel,
  controleFout, bouwControle, metControle, meetmiddelFout, intervalVan,
  type Meetmiddel, type MeetmiddelSoort, type KalibratieOordeel, type KalibratieStand, type KalibratieControle,
} from '../../utils/kalibratie'

// Kalibratie van meetmiddelen (HACCP › Registers): per thermometer, pH-meter,
// hydrometer of druksensor hoe vaak hij gecontroleerd moet worden, wanneer dat
// is gedaan en wat eruit kwam. De regels staan in utils/kalibratie.ts; de
// lijst vult de brouwerij zelf.

interface MeetmiddelenLijstProps {
  meetmiddelen: Meetmiddel[]
  setMeetmiddelen: (fn: (prev: Meetmiddel[]) => Meetmiddel[]) => void
  auditLog?: any[]
  setAuditLog?: any
  /** De ingelogde gebruiker: komt als "door" op de controle. */
  gebruiker?: string
  alleenLezen?: boolean
}

const STAND_KLEUR: Record<KalibratieStand, PilKleur> = {
  nooit: 'oranje', afgekeurd: 'rood', verlopen: 'rood', binnenkort: 'oranje', in_orde: 'groen',
}

interface MiddelConcept {
  id?: number
  naam: string
  soort: MeetmiddelSoort
  waarvoor: string
  eenheid: string
  interval_dagen: string
  tolerantie: string
}

interface ControleConcept {
  meetmiddel: Meetmiddel
  datum: string
  referentie: string
  gemeten: string
  /** Leeg = het voorstel uit de meting volgen. */
  oordeel: KalibratieOordeel | ''
  opmerking: string
}

const getalTekst = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : String(n).replace('.', ',')

const metTeken = (n: number): string => `${n > 0 ? '+' : ''}${getalTekst(n)}`

const MeetmiddelenLijst: React.FC<MeetmiddelenLijstProps> = ({
  meetmiddelen, setMeetmiddelen, auditLog, setAuditLog, gebruiker = '', alleenLezen = false,
}) => {
  const undo = useUndo()
  const vandaag = tod()
  const [concept, setConcept] = React.useState<MiddelConcept | null>(null)
  const [controle, setControle] = React.useState<ControleConcept | null>(null)
  const [fout, setFout] = React.useState('')
  const [open, setOpen] = React.useState<number | null>(null)
  const [metArchief, setMetArchief] = React.useState(false)

  const actief = (meetmiddelen || []).filter(m => !m.gearchiveerd)
  const archief = (meetmiddelen || []).filter(m => m.gearchiveerd)

  const nieuw = () => {
    setFout('')
    setConcept({ naam: '', soort: 'thermometer', waarvoor: '', eenheid: '', interval_dagen: String(KALIBRATIE_INTERVAL.thermometer), tolerantie: '' })
  }
  const bewerk = (m: Meetmiddel) => {
    setFout('')
    setConcept({
      id: m.id, naam: m.naam, soort: m.soort, waarvoor: m.waarvoor || '', eenheid: m.eenheid || '',
      interval_dagen: String(intervalVan(m)), tolerantie: getalTekst(m.tolerantie ?? null),
    })
  }

  const bewaar = () => {
    if (!concept) return
    const tol = concept.tolerantie.trim() === '' ? null : parseFloat(concept.tolerantie.replace(',', '.'))
    const kandidaat: Partial<Meetmiddel> = {
      id: concept.id, naam: concept.naam.trim(), soort: concept.soort, interval_dagen: Number(concept.interval_dagen),
      tolerantie: concept.tolerantie.trim() === '' ? null : (Number.isFinite(tol as number) ? tol : (concept.tolerantie as any)),
    }
    const reden = meetmiddelFout(kandidaat, meetmiddelen)
    if (reden) { setFout(t(reden)); return }
    const velden = {
      naam: concept.naam.trim(), soort: concept.soort, interval_dagen: Math.round(Number(concept.interval_dagen)),
      ...(concept.waarvoor.trim() ? { waarvoor: concept.waarvoor.trim() } : {}),
      ...(concept.eenheid.trim() ? { eenheid: concept.eenheid.trim() } : {}),
      ...(tol !== null ? { tolerantie: tol } : {}),
    }
    const id = concept.id ?? newId(meetmiddelen || [])
    setMeetmiddelen(prev => {
      const lijst = prev || []
      const bestaand = lijst.find(x => x.id === id)
      if (!bestaand) return [...lijst, { id, ...velden, controles: [] }]
      // Bewerken: de controles blijven, lege velden vallen weg.
      const { waarvoor: _w, eenheid: _e, tolerantie: _t, ...rest } = bestaand
      return lijst.map(x => (x.id === id ? { ...rest, ...velden } : x))
    })
    if (setAuditLog) logAudit(auditLog, setAuditLog, {
      entiteit: 'Meetmiddel', entiteit_id: id, actie: concept.id ? 'gewijzigd' : 'aangemaakt',
      omschrijving: `${velden.naam} (${velden.soort}, elke ${velden.interval_dagen} dagen)`,
    })
    setConcept(null)
  }

  const archiveer = (m: Meetmiddel, aan: boolean) => {
    const doe = () => {
      setMeetmiddelen(prev => (prev || []).map(x => {
        if (x.id !== m.id) return x
        if (aan) return { ...x, gearchiveerd: true }
        const { gearchiveerd: _g, ...rest } = x
        return rest
      }))
      if (setAuditLog) logAudit(auditLog, setAuditLog, {
        entiteit: 'Meetmiddel', entiteit_id: m.id, actie: 'gewijzigd', omschrijving: `${m.naam}: ${aan ? 'gearchiveerd' : 'terug in gebruik'}`,
      })
    }
    if (aan) undo.plan(`meetmiddel-${m.id}`, t('kal_undo_archief').replace('{naam}', m.naam), doe)
    else doe()
  }

  const startControle = (m: Meetmiddel) => {
    setFout('')
    setControle({ meetmiddel: m, datum: vandaag, referentie: '', gemeten: '', oordeel: '', opmerking: '' })
  }

  const meting = controle ? beoordeelMeting(controle.referentie, controle.gemeten, controle.meetmiddel.tolerantie) : null
  const voorstel = meting ? voorgesteldOordeel(meting) : null
  const gekozenOordeel: KalibratieOordeel = controle?.oordeel || voorstel || 'goed'

  const legControleVast = () => {
    if (!controle) return
    const invoer = {
      datum: controle.datum, referentie: controle.referentie, gemeten: controle.gemeten,
      oordeel: gekozenOordeel, opmerking: controle.opmerking, door: gebruiker,
    }
    const reden = controleFout(invoer, vandaag)
    if (reden) { setFout(t(reden)); return }
    const rec = bouwControle(invoer, controle.meetmiddel)
    setMeetmiddelen(prev => metControle(prev, controle.meetmiddel.id, rec))
    if (setAuditLog) logAudit(auditLog, setAuditLog, {
      entiteit: 'Meetmiddel', entiteit_id: controle.meetmiddel.id, actie: 'gewijzigd',
      omschrijving: `${controle.meetmiddel.naam}: controle ${rec.datum} — ${rec.oordeel}${rec.afwijking !== undefined && rec.afwijking !== null ? ` (afwijking ${metTeken(rec.afwijking)})` : ''}`,
    })
    setControle(null)
  }

  const controleRegel = (c: KalibratieControle, eenheid?: string): string => [
    fmtD(c.datum),
    t(`kal_oordeel_${c.oordeel}`),
    c.afwijking !== undefined && c.afwijking !== null
      ? t('kal_afwijking').replace('{afwijking}', `${metTeken(c.afwijking)}${eenheid ? ` ${eenheid}` : ''}`) : '',
    c.door || '',
    c.opmerking || '',
  ].filter(Boolean).join(' · ')

  const rij = (m: Meetmiddel) => {
    const s = kalibratieStatus(m, vandaag)
    const pil = s.stand === 'nooit' ? t('kal_stand_nooit')
      : s.stand === 'afgekeurd' ? t('kal_stand_afgekeurd')
      : s.stand === 'verlopen' ? t('kal_stand_verlopen').replace('{datum}', fmtD(s.volgende || ''))
      : s.stand === 'binnenkort' ? t('kal_stand_binnenkort').replace('{datum}', fmtD(s.volgende || ''))
      : t('kal_stand_in_orde').replace('{datum}', fmtD(s.volgende || ''))
    const historie = (m.controles || []).slice().sort((a, b) => String(b.datum).localeCompare(String(a.datum)))
    const isOpen = open === m.id
    return (
      <div key={m.id} className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-semibold text-gray-800 break-words">{m.naam}</span>
              <span className="text-xs text-gray-500">{t(`kal_soort_${m.soort}`)}</span>
              {!m.gearchiveerd && <StatusPil kleur={STAND_KLEUR[s.stand]}>{pil}</StatusPil>}
            </div>
            <div className="text-xs text-gray-600 break-words">
              {[
                m.waarvoor || '',
                t('kal_elke_n_dagen').replace('{n}', String(intervalVan(m))),
                m.tolerantie !== undefined && m.tolerantie !== null
                  ? t('kal_tolerantie_kort').replace('{tolerantie}', `${getalTekst(m.tolerantie)}${m.eenheid ? ` ${m.eenheid}` : ''}`) : '',
              ].filter(Boolean).join(' · ')}
            </div>
            {s.laatste && <div className="text-xs text-gray-600 break-words">{t('kal_laatste')}: {controleRegel(s.laatste, m.eenheid)}</div>}
            {historie.length > 1 && (
              <button type="button" onClick={() => setOpen(isOpen ? null : m.id)} aria-expanded={isOpen}
                className="text-xs font-medium t-accent-text hover:underline min-h-tap sm:min-h-0">
                {isOpen ? t('kal_historie_dicht') : t('kal_historie_open').replace('{n}', String(historie.length))}
              </button>
            )}
            {isOpen && (
              <ul className="text-xs text-gray-600 space-y-0.5">
                {historie.map((c, i) => <li key={`${c.datum}-${i}`} className="break-words">{controleRegel(c, m.eenheid)}</li>)}
              </ul>
            )}
          </div>
          {!alleenLezen && (
            <RowActions
              primair={m.gearchiveerd ? undefined : { id: 'controle', label: t('kal_btn_controle'), onClick: () => startControle(m) }}
              acties={m.gearchiveerd
                ? [{ id: 'terug', label: t('kal_btn_terug'), onClick: () => archiveer(m, false) }]
                : [
                  { id: 'bewerk', label: t('btn_edit'), onClick: () => bewerk(m) },
                  { id: 'archief', label: t('kal_btn_archiveer'), onClick: () => archiveer(m, true) },
                ]}
            />
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      {!alleenLezen && actief.length > 0 && (
        <div className="flex justify-end mb-2">
          <Btn s="sm" onClick={nieuw}>{t('kal_nieuw')}</Btn>
        </div>
      )}
      {!actief.length && (
        <LegeStaat titel={t('kal_geen')} tekst={t('kal_geen_tekst')}>
          {!alleenLezen && <Btn onClick={nieuw}>{t('kal_nieuw')}</Btn>}
        </LegeStaat>
      )}
      <div className="space-y-2">{actief.map(rij)}</div>
      {archief.length > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => setMetArchief(v => !v)} aria-expanded={metArchief}
            className="text-xs font-medium t-accent-text hover:underline min-h-tap sm:min-h-0">
            {(metArchief ? t('kal_archief_dicht') : t('kal_archief_open')).replace('{n}', String(archief.length))}
          </button>
          {metArchief && <div className="space-y-2 mt-2">{archief.map(rij)}</div>}
        </div>
      )}

      {concept && (
        <Blad titel={concept.id ? t('kal_bewerk_titel') : t('kal_nieuw')} onSluit={() => setConcept(null)} onKlaar={bewaar} klaarLabel={t('btn_save')}>
          <div className="space-y-3">
            <Inp label={t('kal_naam')} value={concept.naam} onChange={v => setConcept({ ...concept, naam: v })} req placeholder={t('kal_naam_ph')} />
            <Sel label={t('kal_soort')} value={concept.soort}
              opts={MEETMIDDEL_SOORTEN.map(s => ({ v: s, l: t(`kal_soort_${s}`) }))}
              onChange={v => setConcept({
                ...concept, soort: v as MeetmiddelSoort,
                // Een nieuw meetmiddel volgt het voorgestelde interval van zijn soort.
                ...(concept.id ? {} : { interval_dagen: String(KALIBRATIE_INTERVAL[v as MeetmiddelSoort] ?? 365) }),
              })} />
            <Inp label={t('kal_waarvoor')} value={concept.waarvoor} onChange={v => setConcept({ ...concept, waarvoor: v })} placeholder={t('kal_waarvoor_ph')} />
            <div className="grid grid-cols-2 gap-3">
              <Inp label={t('kal_interval')} type="number" min={1} max={3650} step={1} value={concept.interval_dagen} onChange={v => setConcept({ ...concept, interval_dagen: v })} req />
              <Inp label={t('kal_eenheid')} value={concept.eenheid} onChange={v => setConcept({ ...concept, eenheid: v })} placeholder="°C" />
            </div>
            <Inp label={t('kal_tolerantie')} value={concept.tolerantie} onChange={v => setConcept({ ...concept, tolerantie: v })} placeholder="0,5" />
            <p className="text-xs text-gray-500">{t('kal_tolerantie_uitleg')}</p>
            {fout && <p role="alert" className="text-sm text-red-700">{fout}</p>}
          </div>
        </Blad>
      )}

      {controle && (
        <Blad titel={t('kal_controle_titel').replace('{naam}', controle.meetmiddel.naam)} onSluit={() => setControle(null)}
          onKlaar={legControleVast} klaarLabel={t('kal_btn_vastleggen')}>
          <div className="space-y-3">
            <Inp label={t('lbl_datum')} type="date" value={controle.datum} max={vandaag} onChange={v => setControle({ ...controle, datum: v })} req />
            <div className="grid grid-cols-2 gap-3">
              <Inp label={t('kal_referentie')} value={controle.referentie} onChange={v => setControle({ ...controle, referentie: v })} placeholder="0" />
              <Inp label={t('kal_gemeten')} value={controle.gemeten} onChange={v => setControle({ ...controle, gemeten: v })} />
            </div>
            <p className="text-xs text-gray-500">{t('kal_referentie_uitleg')}</p>
            {meting && meting.afwijking !== null && (
              <p className={`text-sm rounded-lg px-3 py-2 border ${meting.binnen === false ? 'bg-red-50 border-red-200 text-red-800' : meting.binnen ? 'bg-green-50 border-green-200 text-green-800' : 'bg-gray-50 border-gray-200 text-gray-700'}`}>
                {t('kal_afwijking').replace('{afwijking}', `${metTeken(meting.afwijking)}${controle.meetmiddel.eenheid ? ` ${controle.meetmiddel.eenheid}` : ''}`)}
                {meting.binnen !== null && ` — ${t(meting.binnen ? 'kal_binnen' : 'kal_buiten').replace('{tolerantie}', getalTekst(controle.meetmiddel.tolerantie ?? null))}`}
              </p>
            )}
            <Sel label={t('kal_oordeel')} value={gekozenOordeel}
              opts={KALIBRATIE_OORDELEN.map(o => ({ v: o, l: t(`kal_oordeel_${o}`) }))}
              onChange={v => setControle({ ...controle, oordeel: v as KalibratieOordeel })} />
            <Inp label={t('lbl_opmerking')} value={controle.opmerking} onChange={v => setControle({ ...controle, opmerking: v })}
              placeholder={gekozenOordeel === 'goed' ? '' : t('kal_opmerking_ph')} req={gekozenOordeel !== 'goed'} />
            {fout && <p role="alert" className="text-sm text-red-700">{fout}</p>}
          </div>
        </Blad>
      )}
    </div>
  )
}

export default MeetmiddelenLijst

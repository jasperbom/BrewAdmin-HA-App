import React, { useState } from 'react'
import { t } from '../i18n'
import Modal from './ui/Modal'
import Btn from './ui/Btn'
import StatusPil from './ui/StatusPil'
import OnderwegLijst, { hoeveelheidTekst } from './inkoop/OnderwegLijst'
import { newId } from '../utils/api'
import { fmtD, tod } from '../utils/format'
import { logAudit } from '../utils/audit'
import type { VoorraadVergelijking, ReceptCategorie } from '../utils/calculations'
import {
  tekortenMetBestellingen, materiaalTekorten, bestelFout, bouwBestelling, laatsteLeverancier,
  type InkoopBestelling, type AfvulVerwachting, type BestelDoel,
} from '../utils/inkoopBestelling'

// De bestellijst: wat er tekortkomt voor de aangevinkte brouwdagen, en het
// verpakkingsmateriaal voor de batches die eraan komen. "Besteld" legt vast
// hoeveel, bij wie en wanneer het komt (utils/inkoopBestelling.ts); dat telt
// daarna mee, ook na het sluiten van dit venster.

interface BestellijstModalProps {
  shortages: VoorraadVergelijking[]
  lots?: any[]
  onderdelen?: any[]
  verpakkingen?: any[]
  /** De batches die afgevuld gaan worden, met het geschatte aantal stuks per verpakking. */
  afvulVerwachtingen?: AfvulVerwachting[]
  inkoopBestellingen?: InkoopBestelling[]
  /** Zonder: alleen lezen (geen knop Besteld). */
  setInkoopBestellingen?: (fn: (prev: InkoopBestelling[]) => InkoopBestelling[]) => void
  gebruiker?: string
  auditLog?: any[]
  setAuditLog?: any
  onClose: () => void
}

const CATEGORIE_LABEL_KEY: Record<ReceptCategorie, string> = {
  mout: 'ing_type_mout',
  hop: 'ing_type_hop',
  gist: 'ing_type_gist',
  overig: 'ing_type_overig',
}

/** Eén regel op de lijst: een ingrediënt of een onderdeel dat tekortkomt. */
interface Rij {
  sleutel: string
  doel: BestelDoel
  naam: string
  eenheid: string
  tekort: number
  onderweg: number
  verwacht_op: string
  nogBestellen: number
  leverancier: string
}

interface Concept {
  sleutel: string
  hoeveelheid: string
  leverancier: string
  verwacht_op: string
}

const BestellijstModal: React.FC<BestellijstModalProps> = ({
  shortages, lots = [], onderdelen = [], verpakkingen = [], afvulVerwachtingen = [],
  inkoopBestellingen = [], setInkoopBestellingen, gebruiker = '', auditLog = [], setAuditLog = () => {}, onClose,
}) => {
  const [concept, setConcept] = useState<Concept | null>(null)
  const [fout, setFout] = useState('')

  const ingRijen = React.useMemo(() => tekortenMetBestellingen((shortages || []).filter(s => s.tekort > 0), inkoopBestellingen),
    [shortages, inkoopBestellingen])
  const materiaal = React.useMemo(() => materiaalTekorten(afvulVerwachtingen, verpakkingen, onderdelen, inkoopBestellingen),
    [afvulVerwachtingen, verpakkingen, onderdelen, inkoopBestellingen])

  const perCategorie = (cat: ReceptCategorie): Rij[] => ingRijen.filter(r => r.categorie === cat).map(r => ({
    sleutel: `i::${r.categorie}::${r.naam.toLowerCase()}::${r.eenheid.toLowerCase()}`,
    doel: { soort: 'ingredient', ingredient_id: r.ingredient_id ?? null, naam: r.naam },
    naam: r.naam, eenheid: r.eenheid, tekort: r.tekort, onderweg: r.onderweg, verwacht_op: r.verwacht_op,
    nogBestellen: r.nogBestellen, leverancier: laatsteLeverancier(r.ingredient_id, lots),
  }))
  const materiaalRijen: Rij[] = materiaal.map(m => ({
    sleutel: `o::${m.onderdeel_id}`,
    doel: { soort: 'onderdeel', onderdeel_id: m.onderdeel_id, naam: m.naam },
    naam: m.naam, eenheid: 'stuks', tekort: m.tekort, onderweg: m.onderweg, verwacht_op: m.verwacht_op,
    nogBestellen: m.nogBestellen,
    leverancier: String((onderdelen || []).find((o: any) => o?.id === m.onderdeel_id)?.leverancier || ''),
  }))

  const open = (r: Rij) => {
    setFout('')
    setConcept({
      sleutel: r.sleutel,
      hoeveelheid: String(r.nogBestellen > 0 ? r.nogBestellen : r.tekort).replace('.', ','),
      leverancier: r.leverancier, verwacht_op: '',
    })
  }
  const bewaar = (r: Rij) => {
    if (!concept || !setInkoopBestellingen) return
    const invoer = {
      ...r.doel, hoeveelheid: concept.hoeveelheid, eenheid: r.eenheid, leverancier: concept.leverancier,
      besteld_op: tod(), verwacht_op: concept.verwacht_op, door: gebruiker,
    }
    const reden = bestelFout(invoer)
    if (reden) { setFout(t(reden)); return }
    const nieuw = bouwBestelling(invoer, newId(inkoopBestellingen || []))
    setInkoopBestellingen(prev => [...(prev || []), nieuw])
    logAudit(auditLog, setAuditLog, {
      entiteit: 'Inkoopbestelling', entiteit_id: nieuw.id, actie: 'aangemaakt',
      omschrijving: `${nieuw.naam}: ${hoeveelheidTekst(nieuw.hoeveelheid, nieuw.eenheid)} besteld${nieuw.leverancier ? ` bij ${nieuw.leverancier}` : ''}`,
    })
    setConcept(null)
  }

  const veld = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm min-h-tap sm:min-h-0 bg-white t-input outline-none shadow-sm'
  const rij = (r: Rij) => {
    const gedekt = r.nogBestellen <= 0
    const bezig = concept?.sleutel === r.sleutel
    return (
      <li key={r.sleutel} className="px-3 py-2.5 sm:px-4 min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-gray-900 break-words">{r.naam}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
              <span className={gedekt || r.onderweg > 0 ? '' : 'text-red-700 font-medium'}>{t('ibst_tekort').replace('{hoeveelheid}', hoeveelheidTekst(r.tekort, r.eenheid))}</span>
              {r.onderweg > 0 && (
                <StatusPil kleur="blauw">
                  {(r.verwacht_op ? t('ibst_onderweg_op') : t('ibst_onderweg'))
                    .replace('{hoeveelheid}', hoeveelheidTekst(r.onderweg, r.eenheid)).replace('{datum}', fmtD(r.verwacht_op))}
                </StatusPil>
              )}
              {r.onderweg > 0 && !gedekt && (
                <span className="text-red-700 font-medium">{t('ibst_nog_bestellen').replace('{hoeveelheid}', hoeveelheidTekst(r.nogBestellen, r.eenheid))}</span>
              )}
              {r.leverancier && <span className="break-words">{r.leverancier}</span>}
            </div>
          </div>
          {!bezig && (gedekt
            ? <span className="flex-shrink-0 text-sm text-green-700 whitespace-nowrap">✓ {t('ibst_besteld')}</span>
            : setInkoopBestellingen && (
              <button type="button" onClick={() => open(r)}
                className="flex-shrink-0 px-3 min-h-tap sm:min-h-[30px] rounded-lg text-sm font-medium whitespace-nowrap bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)]">
                {t('ibst_btn_besteld')}
              </button>
            ))}
        </div>
        {bezig && concept && (
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-sm font-medium text-gray-700 min-w-0">
              <span className="block mb-1">{t('ibst_veld_hoeveelheid').replace('{eenheid}', r.eenheid)}</span>
              <input value={concept.hoeveelheid} inputMode="decimal" autoFocus
                onChange={e => { setFout(''); setConcept({ ...concept, hoeveelheid: e.target.value }) }} className={veld} />
            </label>
            <label className="text-sm font-medium text-gray-700 min-w-0">
              <span className="block mb-1">{t('lbl_supplier')}</span>
              <input value={concept.leverancier} onChange={e => setConcept({ ...concept, leverancier: e.target.value })} className={veld} />
            </label>
            <label className="text-sm font-medium text-gray-700 min-w-0">
              <span className="block mb-1">{t('ibst_veld_verwacht')}</span>
              <input type="date" value={concept.verwacht_op} min={tod()}
                onChange={e => { setFout(''); setConcept({ ...concept, verwacht_op: e.target.value }) }} className={veld} />
            </label>
            {fout && <p role="alert" className="sm:col-span-3 text-sm text-red-700">{fout}</p>}
            <div className="sm:col-span-3 flex justify-end gap-2">
              <Btn v="secondary" onClick={() => setConcept(null)}>{t('btn_cancel')}</Btn>
              <Btn onClick={() => bewaar(r)}>{t('ibst_btn_vastleggen')}</Btn>
            </div>
          </div>
        )}
      </li>
    )
  }
  const blok = (titel: string, rijen: Rij[], uitleg?: string) => rijen.length === 0 ? null : (
    <div key={titel}>
      <div className="text-sm font-semibold text-gray-800 mb-1">{titel}</div>
      {uitleg && <p className="text-xs text-gray-500 mb-2">{uitleg}</p>}
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">{rijen.map(rij)}</ul>
    </div>
  )

  const categorieen: ReceptCategorie[] = ['mout', 'hop', 'gist', 'overig']
  const leeg = ingRijen.length === 0 && materiaalRijen.length === 0

  return (
    <Modal title={t('plan_bestellijst_titel')} onClose={onClose} wide>
      <div className="space-y-4 min-w-0">
        {leeg && (
          <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-3">
            {t('plan_geen_tekorten')}
          </div>
        )}
        {categorieen.map(cat => blok(t(CATEGORIE_LABEL_KEY[cat]), perCategorie(cat)))}
        {blok(t('ibst_materiaal_titel'), materiaalRijen, t('ibst_materiaal_uitleg'))}
        <OnderwegLijst bestellingen={inkoopBestellingen} setBestellingen={setInkoopBestellingen}
          auditLog={auditLog} setAuditLog={setAuditLog}
          kop={<div className="text-sm font-semibold text-gray-800">{t('ibst_onderweg_titel')}</div>} />
      </div>
      <div className="flex justify-end mt-5">
        <Btn v="secondary" onClick={onClose}>{t('plan_sluiten')}</Btn>
      </div>
    </Modal>
  )
}

export default BestellijstModal

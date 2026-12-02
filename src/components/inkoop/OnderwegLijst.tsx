import React from 'react'
import { t } from '../../i18n'
import Btn from '../ui/Btn'
import RowActions from '../ui/RowActions'
import StatusPil from '../ui/StatusPil'
import { useUndo } from '../ui/UndoBar'
import { fmtD, tod } from '../../utils/format'
import { logAudit } from '../../utils/audit'
import {
  openBestellingen, nogVerwacht, sluitBestelling, type InkoopBestelling,
} from '../../utils/inkoopBestelling'

// Besteld en onderweg: de open bestelregels, met wat er nog moet komen, van
// wie en wanneer. Een regel sluit vanzelf als de levering geboekt wordt
// (utils/inkoopBestelling.ts → verwerkOntvangst); hier kun je hem met de hand
// afsluiten, laten vervallen of een andere datum geven.

interface OnderwegLijstProps {
  bestellingen: InkoopBestelling[]
  setBestellingen?: (fn: (prev: InkoopBestelling[]) => InkoopBestelling[]) => void
  auditLog?: any[]
  setAuditLog?: any
  /** Kop boven de lijst (de lijst zelf staat er alleen als er iets open staat). */
  kop?: React.ReactNode
}

export const hoeveelheidTekst = (n: number, eenheid: string): string =>
  `${Number(n).toLocaleString('nl-NL', { maximumFractionDigits: 3 })} ${eenheid}`.trim()

const OnderwegLijst: React.FC<OnderwegLijstProps> = ({ bestellingen, setBestellingen, auditLog = [], setAuditLog = () => {}, kop }) => {
  const undo = useUndo()
  const vandaag = tod()
  const open = React.useMemo(() => openBestellingen(bestellingen), [bestellingen])
  const [datumVan, setDatumVan] = React.useState<{ id: number, datum: string } | null>(null)
  if (!open.length) return null

  const sluit = (b: InkoopBestelling, status: 'ontvangen' | 'vervallen') => {
    if (!setBestellingen) return
    undo.plan(`ibst-${status}-${b.id}`, `${t(status === 'ontvangen' ? 'ibst_undo_binnen' : 'ibst_undo_vervallen')} · ${b.naam}`, () => {
      setBestellingen(prev => sluitBestelling(prev, b.id, status, tod()))
      logAudit(auditLog, setAuditLog, {
        entiteit: 'Inkoopbestelling', entiteit_id: b.id, actie: 'gewijzigd',
        omschrijving: `${b.naam}: ${status === 'ontvangen' ? 'afgesloten als binnen' : 'vervallen'}`,
      })
    })
  }
  const bewaarDatum = () => {
    if (!datumVan || !setBestellingen) return
    const { id, datum } = datumVan
    setBestellingen(prev => (prev || []).map(b => {
      if (b.id !== id) return b
      const { verwacht_op: _oud, ...rest } = b
      return datum ? { ...rest, verwacht_op: datum } : rest
    }))
    setDatumVan(null)
  }

  return (
    <div className="space-y-2 min-w-0">
      {kop}
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        {open.map(b => {
          const teLaat = !!b.verwacht_op && b.verwacht_op < vandaag
          const deels = Number(b.ontvangen) > 0
          // Een andere datum: in de regel zelf (deze lijst staat ook in een venster).
          if (datumVan?.id === b.id) {
            return (
              <li key={b.id} className="flex flex-wrap items-end gap-2 px-3 py-2.5 sm:px-4 min-w-0">
                <label className="flex-1 min-w-[10rem] text-sm font-medium text-gray-700">
                  <span className="block mb-1 break-words">{t('ibst_veld_verwacht')} · {b.naam}</span>
                  <input type="date" value={datumVan.datum} onChange={e => setDatumVan({ id: b.id, datum: e.target.value })}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm min-h-tap sm:min-h-0 bg-white t-input outline-none shadow-sm" />
                </label>
                <Btn v="secondary" onClick={() => setDatumVan(null)}>{t('btn_cancel')}</Btn>
                <Btn onClick={bewaarDatum}>{t('btn_save')}</Btn>
              </li>
            )
          }
          return (
            <li key={b.id} className="flex items-start gap-3 px-3 py-2.5 sm:px-4 min-w-0">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-900 break-words">
                  {b.naam} <span className="font-normal text-gray-600">· {hoeveelheidTekst(nogVerwacht(b), b.eenheid)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                  {b.leverancier && <span className="break-words">{b.leverancier}</span>}
                  <span>{t('ibst_besteld_op').replace('{datum}', fmtD(b.besteld_op) || '—')}</span>
                  {deels && <span>{t('ibst_deels_binnen').replace('{hoeveelheid}', hoeveelheidTekst(Number(b.ontvangen), b.eenheid))}</span>}
                </div>
              </div>
              <div className="flex-shrink-0 text-right">
                {b.verwacht_op
                  ? <StatusPil kleur={teLaat ? 'rood' : 'blauw'}>{t(teLaat ? 'ibst_te_laat' : 'ibst_verwacht').replace('{datum}', fmtD(b.verwacht_op))}</StatusPil>
                  : <StatusPil kleur="grijs">{t('ibst_geen_datum')}</StatusPil>}
              </div>
              {setBestellingen && datumVan?.id !== b.id && (
                <RowActions acties={[
                  { id: 'datum', label: t('ibst_act_datum'), onClick: () => setDatumVan({ id: b.id, datum: b.verwacht_op || '' }) },
                  { id: 'binnen', label: t('ibst_act_binnen'), toelichting: t('ibst_act_binnen_sub'), onClick: () => sluit(b, 'ontvangen') },
                  { id: 'weg', label: t('ibst_act_vervalt'), soort: 'gevaar', onClick: () => sluit(b, 'vervallen') },
                ]} />
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default OnderwegLijst

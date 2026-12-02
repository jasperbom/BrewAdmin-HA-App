import React from 'react'
import { t } from '../../../i18n'
import { periodeKeyLabel, type MogelijkDubbel as Rij } from '../../../utils/btw'
import { toCent } from '../../../utils/centen'
import { dagNotatie } from '../../../utils/periode'
import RowActions from '../../../components/ui/RowActions'
import { fmtCent } from './onderdelen'

interface MogelijkDubbelProps {
  rijen: Rij[]
  magSchrijven: boolean
  /** De BTW van deze factuur zat al in de aangifte van `periode`. */
  onAlAangegeven: (factuur: any, periode: string) => void
  /** De order zat niet in die aangifte: de factuur telt in deze periode. */
  onTeltHier: (factuur: any) => void
}

/**
 * Facturen van webshopbestellingen die betaald zijn in een al ingediende
 * periode waarvan niet is vastgelegd welke orders erin zaten (een indiening
 * van vóór 1.13.64). Alleen wie de aangifte deed weet of de order er toen in
 * stond; per factuur één keuze (`mogelijkDubbelAangegeven` in utils/btw.ts).
 */
const MogelijkDubbel: React.FC<MogelijkDubbelProps> = ({ rijen, magSchrijven, onAlAangegeven, onTeltHier }) => {
  if (!rijen.length) return null
  return (
    <section aria-label={t('agf_dubbel_titel')} className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 space-y-2">
      <h3 className="text-sm font-semibold text-gray-800">{t('agf_dubbel_titel')}</h3>
      <p className="text-xs text-gray-700">{t('agf_dubbel_uitleg')}</p>
      <ul className="space-y-1.5">
        {rijen.map(({ factuur: f, betaalPeriode, betaaldOp }) => (
          <li key={f.id} className="space-y-1.5 text-sm">
            <span className="block min-w-0 break-words">
              <span className="font-medium text-gray-900">{f.factuurnummer || `#${f.id}`}</span>
              {' · '}{f.klant_bedrijf || f.klant_naam || t('lbl_onbekend')}
              <span className="block text-xs text-gray-600">
                {t('agf_dubbel_regel').replace('{datum}', dagNotatie(betaaldOp)).replace('{btw}', fmtCent(toCent(f.btw)))}
              </span>
            </span>
            {magSchrijven && (
              <div className="flex justify-end">
              <RowActions
                primair={{
                  id: 'al', onClick: () => onAlAangegeven(f, betaalPeriode),
                  label: t('agf_dubbel_al_aangegeven').replace('{periode}', periodeKeyLabel(betaalPeriode)),
                }}
                acties={[{ id: 'hier', label: t('agf_dubbel_telt_hier'), onClick: () => onTeltHier(f) }]}
              />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default MogelijkDubbel

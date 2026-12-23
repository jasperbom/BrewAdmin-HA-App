import React from 'react'
import { t } from '../../../i18n'
import Blad from '../../../components/ui/Blad'
import {
  crediteerbareRegels, creditTotaal, retourVraagtNieuweFactuur,
  type CreditKeuze, type RetourLot, type RetourLotKeuze,
} from '../../../utils/retour'
import { isVerkoopFactuurOpen } from '../../../utils/facturen'
import { fmt } from '../adminContext'

// Retour of creditnota bij een verkoopfactuur (utils/retour.ts): kies per regel
// hoeveel je crediteert, en per geleverd lot hoeveel er terug in de voorraad
// gaat. Een factuur die nog open staat wordt helemaal gecrediteerd en krijgt een
// nieuwe factuur voor wat overblijft; dat zegt het blad vooraf.

export interface RetourInvoer {
  keuze: CreditKeuze[]
  terug: RetourLotKeuze[]
}

interface RetourBladProps {
  factuur: any
  verkoopFacturen: any[]
  /** De lots die op de bestelling zijn geleverd (leeg = niets terug te boeken). */
  lots: RetourLot[]
  bezig?: boolean
  /** Waarom opslaan niet lukte (het creditnotanummer). */
  fout?: string
  onBewaar: (invoer: RetourInvoer) => void
  onSluit: () => void
}

const geld = (cent: number): string => fmt((Number(cent) || 0) / 100)
const getal = (x: string): number => {
  const n = parseFloat(String(x || '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}
const aantalTekst = (n: number): string => String(n).replace('.', ',')
const veld = 'w-20 border border-gray-200 rounded-lg px-2 py-2 text-sm text-right min-h-tap sm:min-h-0 bg-white t-input outline-none shadow-sm'

const RetourBlad: React.FC<RetourBladProps> = ({ factuur, verkoopFacturen, lots, bezig = false, fout = '', onBewaar, onSluit }) => {
  const regels = React.useMemo(() => crediteerbareRegels(factuur, verkoopFacturen).filter(r => r.max > 0), [factuur, verkoopFacturen])
  const [aantallen, setAantallen] = React.useState<Record<number, string>>({})
  const [terug, setTerug] = React.useState<Record<number, string>>({})
  const [melding, setMelding] = React.useState('')

  const keuze: CreditKeuze[] = regels
    .map(r => ({ index: r.index, aantal: Math.min(r.max, getal(aantallen[r.index] || '')) }))
    .filter(k => k.aantal > 0)
  const totaal = creditTotaal(crediteerbareRegels(factuur, verkoopFacturen), keuze)
  const open = isVerkoopFactuurOpen(factuur)
  const nieuw = retourVraagtNieuweFactuur(factuur, keuze, verkoopFacturen)
  const terugKeuze: RetourLotKeuze[] = lots
    .map(l => ({ afvulling_id: l.afvulling_id, aantal: Math.min(l.max, Math.floor(getal(terug[l.afvulling_id] || ''))) }))
    .filter(k => k.aantal > 0)

  const allesKiezen = () => {
    setMelding('')
    setAantallen(Object.fromEntries(regels.map(r => [r.index, aantalTekst(r.max)])))
  }
  const bewaar = () => {
    if (bezig) return
    if (!keuze.length) { setMelding(t('ret_fout_niets')); return }
    onBewaar({ keuze, terug: terugKeuze })
  }

  return (
    <Blad titel={t('ret_titel').replace('{nummer}', factuur?.factuurnummer || '')} onSluit={onSluit}
      onKlaar={bewaar} klaarLabel={t(bezig ? 'ret_bezig' : 'ret_btn_maken')} wide>
      <div className="space-y-4">
      <p className="text-sm text-gray-600">{t(open ? 'ret_uitleg_open' : 'ret_uitleg_betaald')}</p>

      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="text-sm font-semibold text-gray-800">{t('ret_regels_titel')}</div>
          {regels.length > 1 && (
            <button type="button" onClick={allesKiezen}
              className="text-sm font-medium t-accent-text hover:underline min-h-tap sm:min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)] rounded">
              {t('ret_alles')}
            </button>
          )}
        </div>
        {regels.length === 0
          ? <p className="text-sm text-gray-500">{t('ret_niets_meer')}</p>
          : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
              {regels.map(r => {
                const id = `ret-regel-${r.index}`
                return (
                  <li key={r.index} className="flex items-center gap-3 px-3 py-2 sm:px-4 min-w-0">
                    <label htmlFor={id} className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-gray-900 break-words">{r.omschrijving || t('lbl_naamloos')}</span>
                      <span className="block text-xs text-gray-500">
                        {t(r.gecrediteerd > 0 ? 'ret_regel_max_eerder' : 'ret_regel_max')
                          .replace('{max}', aantalTekst(r.max)).replace('{eerder}', aantalTekst(r.gecrediteerd))}
                      </span>
                    </label>
                    <input id={id} inputMode="decimal" value={aantallen[r.index] || ''} placeholder="0"
                      onChange={e => { setMelding(''); setAantallen(a => ({ ...a, [r.index]: e.target.value })) }} className={veld} />
                  </li>
                )
              })}
            </ul>
          )}
      </div>

      {lots.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-gray-800 mb-1">{t('ret_voorraad_titel')}</div>
          <p className="text-xs text-gray-500 mb-2">{t('ret_voorraad_uitleg')}</p>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
            {lots.map(l => {
              const id = `ret-lot-${l.afvulling_id}`
              return (
                <li key={l.afvulling_id} className="flex items-center gap-3 px-3 py-2 sm:px-4 min-w-0">
                  <label htmlFor={id} className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-gray-900 break-words">{l.naam || t('lbl_naamloos')}</span>
                    <span className="block text-xs text-gray-500">{t('ret_lot_max').replace('{max}', String(l.max))}</span>
                  </label>
                  <input id={id} inputMode="numeric" value={terug[l.afvulling_id] || ''} placeholder="0"
                    onChange={e => setTerug(a => ({ ...a, [l.afvulling_id]: e.target.value }))} className={veld} />
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm space-y-0.5">
        <div className="flex justify-between gap-3">
          <span className="text-gray-700">{t(open ? 'ret_som_teruggenomen' : 'ret_som_creditnota')}</span>
          <span className="font-semibold text-gray-900 cijfer whitespace-nowrap">− {geld(totaal.bruto_cent)}</span>
        </div>
        {open && keuze.length > 0 && (
          <div className="text-xs text-gray-500">{t(nieuw ? 'ret_som_nieuwe_factuur' : 'ret_som_geen_nieuwe')}</div>
        )}
        {terugKeuze.length > 0 && (
          <div className="text-xs text-gray-500">
            {t('ret_som_voorraad').replace('{n}', String(terugKeuze.reduce((s, k) => s + k.aantal, 0)))}
          </div>
        )}
      </div>
      {(melding || fout) && <p role="alert" className="text-sm text-red-700">{melding || fout}</p>}
      </div>
    </Blad>
  )
}

export default RetourBlad

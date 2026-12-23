import React from 'react'
import { t } from '../../i18n'
import type { Afvulling, CorrigierendeActie, HaccpAfwijking, HaccpIncident } from '../../types'
import type { Ccp2Blokkade } from '../../utils/ccp2Blokkade'
import { ccp2AlsBlokkade, geefCcp2Vrij } from '../../utils/ccp2Blokkade'
import { bouwAfwijking, capaUitAfwijking, maakParaaf } from '../../utils/haccp'
import { logAudit } from '../../utils/audit'
import { newId } from '../../utils/api'
import { blokkadeSamenvatting } from '../haccp/BlokkadeKaart'
import AfwijkingModal from '../haccp/AfwijkingModal'
import Btn from '../ui/Btn'

// Bier dat na een afgekeurde sluitcontrole (CCP 2) dicht staat, bovenaan de
// batch: per lotcode vrijgeven met een onderbouwing. De regels staan in
// utils/ccp2Blokkade.ts.

type Zet<T> = (fn: (prev: T[]) => T[]) => void

interface Ccp2BlokkadesProps {
  batch: { id: number, naam?: string }
  blokkades: Ccp2Blokkade[]
  setAv: Zet<Afvulling>
  afwijkingen: HaccpAfwijking[] | null | undefined
  setAfwijkingen: Zet<HaccpAfwijking>
  capa: CorrigierendeActie[] | null | undefined
  setCapa: Zet<CorrigierendeActie>
  incidenten?: HaccpIncident[] | null
  whoami: Parameters<typeof maakParaaf>[0]
  auditLog: any[]
  setAuditLog: any
}

const Ccp2Blokkades: React.FC<Ccp2BlokkadesProps> = p => {
  const [open, setOpen] = React.useState<Ccp2Blokkade | null>(null)
  if (!p.blokkades.length) return null

  const geefVrij = (onderbouwing: string) => {
    if (!open) return
    const blok = ccp2AlsBlokkade(open)
    const paraaf = maakParaaf(p.whoami)
    const id = newId(p.afwijkingen || [])
    const afw = bouwAfwijking(id, 'ccp2_sluitcontrole', blok,
      { batch_id: p.batch.id, sessie_id: open.sessieId }, onderbouwing, blokkadeSamenvatting(blok), paraaf)
    if (!afw) return
    // De afkeuring maakte al een maatregel aan: die krijgt de onderbouwing. Een
    // tweede maatregel voor dezelfde afwijking is er alleen als die er niet meer is.
    const bestaand = (p.capa || []).find(c => c?.id === open.capaId)
    const capaId = bestaand ? bestaand.id : newId(p.capa || [])
    p.setAfwijkingen(prev => [...(prev || []), { ...afw, capa_id: capaId }])
    p.setCapa(prev => bestaand
      ? (prev || []).map(c => c.id === capaId ? { ...c, afwijking_id: id, actie: c.actie || afw.onderbouwing } : c)
      : [...(prev || []), { ...capaUitAfwijking(afw, capaId), bron: 'ccp2' }])
    p.setAv(prev => geefCcp2Vrij(prev, open.afvullingIds, id, paraaf.tijdstip, p.incidenten))
    logAudit(p.auditLog, p.setAuditLog, {
      entiteit: 'SluitControle', entiteit_id: id, actie: 'gewijzigd',
      omschrijving: `${open.lotcode || p.batch.naam || ''}: ${t('haccp_ccp2_vrijgegeven').replace('{n}', String(id))}`,
    })
    setOpen(null)
  }

  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-red-800">{t('haccp_ccp2_blok_titel')}</h2>
        <p className="text-sm text-red-700">{t('haccp_ccp2_blok_uitleg')}</p>
      </div>
      {p.blokkades.map(b => (
        <div key={b.sleutel} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span className="text-sm text-gray-900">
            {b.lotcode && <><span className="font-mono font-medium">{b.lotcode}</span> · </>}
            {t('haccp_ccp2_blok_stuks').replace('{n}', String(b.stuks))}
          </span>
          <Btn s="sm" v="secondary" onClick={() => setOpen(b)}>{t('haccp_ccp2_vrijgeven')}</Btn>
        </div>
      ))}
      {open && (
        <AfwijkingModal blok={ccp2AlsBlokkade(open)} titel={open.lotcode || t('haccp_ccp2_titel')}
          onBevestig={geefVrij} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}

export default Ccp2Blokkades

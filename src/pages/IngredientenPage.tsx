import React, { useState, useRef } from 'react'
import { t } from '../i18n'
import { newId, bfGetIngredients, bfPushInventory, extractBfProps } from '../utils/api'
import { bfMag } from '../utils/bfRichting'
import { bfFermType } from '../utils/ingTypes'
import { fmt, fmtD, tod, fmtQty, r3 } from '../utils/format'
import { thtAlertLots } from '../utils/calculations'
import type { AttentieDoel } from '../utils/attentie'
import { verpakkingKostenPerStuk } from '../utils/verpakkingKosten'
import { verpakkingVoorraad } from '../utils/verpakkingVoorraad'
import { convertEenheid, compatibeleEenheden, BUILTIN_ING_TYPES, BUILTIN_KOSTEN_SOORTEN, EENHEDEN, ONDERDEEL_TYPES, onderdeelTypeLabel, VERPAKKING_DEFAULTS, LOT_BREW_FIELDS_PER_TYPE, BREW_PROP_UNITS } from '../utils/constants'
import { getEffectiveBrewProps, getEffectiveBrewProp, stripEmptyBrewProps, formatBrewValue } from '../utils/brewProps'
import StatusChips from '../components/ui/StatusChips'
import Modal from '../components/ui/Modal'
import Btn from '../components/ui/Btn'
import Inp from '../components/ui/Inp'
import Sel from '../components/ui/Sel'
import InkoopFactuurModal from '../components/InkoopFactuurModal'
import LotEtiket, { type LotFoto } from '../components/inkoop/LotEtiket'
import { uploadBijlage, uploadFoutSleutel } from '../utils/bijlage'
import { alsBestand } from '../utils/afbeelding'
import { registreerScanCorrectie, leerKoppelingen } from '../utils/scanGeheugen'
import SectionHeader from '../components/ui/SectionHeader'
import SearchInput from '../components/ui/SearchInput'
import { useUndo } from '../components/ui/UndoBar'
import PaginaMelding from '../components/bestelling/PaginaMelding'
import { useStore } from '../utils/api'
import { logAudit } from '../utils/audit'
import { bepaalRollover } from '../utils/btw'
import { inkoopFactuurBoeking, voegBoekingToe } from '../utils/journaal'
import { inkoopRegelsMetCorrectie } from '../utils/centen'
import { bouwInkoopRegels, bouwIngredientOntvangst, boekOnderdelenOntvangst } from '../utils/inkoopOntvangst'
import { lotVoorraadTotaal, bfVoorraadHoeveelheid } from '../utils/ingredientVoorraad'
import { ontvangstUitInkoop, verwerkOntvangst, materiaalTekorten, openBestellingen, bestelFout, bouwBestelling } from '../utils/inkoopBestelling'
import OnderwegLijst, { hoeveelheidTekst } from '../components/inkoop/OnderwegLijst'

interface Props {
  ing: any[]
  setIng: (v: any) => void
  lots: any[]
  setLots: (v: any) => void
  verpakkingen: any[]
  setVerpakkingen: (v: any) => void
  onderdelen?: any[]
  setOnderdelen: (v: any) => void
  log: any[]
  setLog: (v: any) => void
  bi?: any[]
  bat?: any[]
  inkoopFacturen?: any[]
  setInkoopFacturen?: (v: any) => void
  setJournaal?: (v: any) => void
  claudeCreds?: any
  ingTypes?: string[]
  ingTypeBtw?: Record<string, any>
  kostenSoorten?: string[]
  bfCreds?: any
  auditLog?: any[]
  setAuditLog?: (v: any) => void
  btwInst?: any
  btwAangiftes?: any[]
  bankKoppelingen?: Record<string, any>
  scanCorrecties?: any[]
  setScanCorrecties?: (v: any) => void
  /** Deep-link vanuit de attentie-badge of het dashboard: tabblad, THT-filter
      (`tht_verlopen`/`tht_binnenkort`) en/of één lot om direct te openen.
      Eenmalig signaal — de pagina consumeert en wist het via onNavDoelConsumed. */
  navDoel?: AttentieDoel | null
  onNavDoelConsumed?: () => void
  /** Besteld en onderweg (utils/inkoopBestelling.ts). */
  inkoopBestellingen?: any[]
  setInkoopBestellingen?: (fn: (prev: any[]) => any[]) => void
  /** De batches die afgevuld gaan worden met het geschatte aantal stuks per verpakking. */
  afvulVerwachtingen?: any[]
  whoami?: { gebruiker?: string, rol?: string } | null
}

type ThtFilter = 'alle' | 'verlopen' | 'binnenkort'

// Id's van de terugweg (UndoBar) bij verwijderen: prefix + id van het record.
const ING_UNDO = 'ingredient-verwijder-'
const VERPAKKING_UNDO = 'verpakking-verwijder-'
const ONDERDEEL_UNDO = 'onderdeel-verwijder-'

const IngredientenPage: React.FC<Props> = ({
  ing, setIng, lots, setLots, verpakkingen, setVerpakkingen,
  onderdelen = [], setOnderdelen, log, setLog,
  bi = [], bat = [], inkoopFacturen = [], setInkoopFacturen = () => {}, setJournaal = () => {}, claudeCreds = null,
  ingTypes = BUILTIN_ING_TYPES, ingTypeBtw = {}, kostenSoorten = BUILTIN_KOSTEN_SOORTEN,
  bfCreds = null, auditLog = [], setAuditLog = () => {},
  btwInst = {}, btwAangiftes = [], bankKoppelingen = {},
  scanCorrecties = [], setScanCorrecties = () => {},
  navDoel = null, onNavDoelConsumed = () => {},
  inkoopBestellingen = [], setInkoopBestellingen, afvulVerwachtingen = [], whoami = null,
}) => {
  const btwPeriodeType = (btwInst?.periode === 'maand' ? 'maand' : 'kwartaal') as 'maand'|'kwartaal'
  const btwIngediendeKeys = React.useMemo(
    () => new Set((btwAangiftes||[]).map((a: any) => a?.periodeKey).filter(Boolean) as string[]),
    [btwAangiftes]
  )
  const btwBetaaldeKeys = React.useMemo(() => {
    const s = new Set<string>()
    Object.values(bankKoppelingen||{}).forEach((k: any) => {
      if (k?.soort === 'btw' && k.periodeKey) s.add(k.periodeKey)
    })
    return s
  }, [bankKoppelingen])
  const getRolloverInfo = React.useCallback((datum: string) =>
    bepaalRollover(datum, btwPeriodeType, btwIngediendeKeys, btwBetaaldeKeys),
    [btwPeriodeType, btwIngediendeKeys, btwBetaaldeKeys]
  )
  // App.tsx rendert deze pagina conditioneel (mount per navigatie), dus de
  // useState-initializers volstaan om het navigatiedoel te lezen; de
  // consumed-callback wist alleen het App-signaal (zie pages/admin/AdministratiePage.tsx).
  const [tab, setTab] = useState(navDoel?.tab || 'ingredienten')
  const [sel, setSel] = useState<number | null>(null)
  // THT-overzicht: álle lots die verlopen zijn of binnen 30 dagen verlopen,
  // in één lijst — zodat je niet per ingrediënt hoeft te zoeken welk lot de
  // waarschuwing veroorzaakt. Ingeklapt-stand wordt onthouden; komt de
  // gebruiker via de attentie-badge binnen, dan staat hij hoe dan ook open
  // met het filter van die melding.
  const [thtOpenStore, setThtOpenStore] = useStore('ing_tht_open', true)
  const [thtForceOpen, setThtForceOpen] = useState(String(navDoel?.filter || '').startsWith('tht_') || !!navDoel?.lotId)
  const thtOpen = thtForceOpen || !!thtOpenStore
  const [thtFilter, setThtFilter] = useState<ThtFilter>(
    navDoel?.filter === 'tht_verlopen' ? 'verlopen' : navDoel?.filter === 'tht_binnenkort' ? 'binnenkort' : 'alle')
  const thtAlerts = React.useMemo(() => thtAlertLots(lots), [lots])
  // Verpakkingsmateriaal dat de komende afvullingen vragen en dat nog niet besteld is.
  const materiaalNogBestellen = React.useMemo(
    () => materiaalTekorten(afvulVerwachtingen, verpakkingen, onderdelen, inkoopBestellingen).filter(m => m.nogBestellen > 0),
    [afvulVerwachtingen, verpakkingen, onderdelen, inkoopBestellingen])
  // "Besteld": het hele tekort, bij de leverancier van de vorige keer. Een
  // andere datum of afsluiten kan daarna in de lijst erboven.
  const bestelMateriaal = (m: { onderdeel_id: number, naam: string, nogBestellen: number }) => {
    if (!setInkoopBestellingen) return
    const od = (onderdelen || []).find((o: any) => o?.id === m.onderdeel_id)
    const invoer = {
      soort: 'onderdeel' as const, onderdeel_id: m.onderdeel_id, naam: m.naam, hoeveelheid: m.nogBestellen, eenheid: 'stuks',
      leverancier: String(od?.leverancier || ''), besteld_op: tod(), door: whoami?.gebruiker || '',
    }
    if (bestelFout(invoer)) return
    const nieuw = bouwBestelling(invoer, newId(inkoopBestellingen || []))
    setInkoopBestellingen((prev: any[]) => [...(prev || []), nieuw])
    logAudit(auditLog, setAuditLog, { entiteit: 'Inkoopbestelling', entiteit_id: nieuw.id, actie: 'aangemaakt',
      omschrijving: `${nieuw.naam}: ${hoeveelheidTekst(nieuw.hoeveelheid, nieuw.eenheid)} besteld` })
  }
  const thtRijen = React.useMemo(() => {
    const rijen = thtFilter === 'verlopen' ? thtAlerts.verlopen
      : thtFilter === 'binnenkort' ? thtAlerts.binnenkort
      : [...thtAlerts.verlopen, ...thtAlerts.binnenkort]
    return rijen.map(r => ({ ...r, ing: ing.find((i: any) => i.id === r.lot.ingredient_id) }))
  }, [thtAlerts, thtFilter, ing])
  const thtDagenLabel = (dagen: number) =>
    dagen < 0 ? t('ing_tht_dagen_geleden').replace('{n}', String(-dagen))
      : dagen === 0 ? t('ing_tht_vandaag')
      : t('ing_tht_over_dagen').replace('{n}', String(dagen))
  const [showO, setShowO] = useState(false)
  const [ontvangstInitTab, setOntvangstInitTab] = useState('ingredienten')
  const [ontvangstInitIngId, setOntvangstInitIngId] = useState('')
  const knownLeveranciers = React.useMemo(() => [...new Set(lots.map((l: any) => l.leverancier).filter(Boolean))].sort(), [lots])
  const [showLot, setShowLot] = useState<any>(null)
  const [archiefOpen, setArchiefOpen] = useStore('ing_archief_open', {})
  const [bfPanelOpen, setBfPanelOpen] = useStore('ing_bf_panel_open', false)
  const [lotBrewOpen, setLotBrewOpen] = useStore('lot_brew_open', true)
  const [showNote, setShowNote] = useState<{ label: string; text: string } | null>(null)
  const [lotEdit, setLotEdit] = useState<any>({})
  // Nieuwe etiketfoto's in het lotvenster: pas bij Opslaan naar de server.
  const [lotFotos, setLotFotos] = useState<LotFoto[]>([])
  const [lotFout, setLotFout] = useState<string | null>(null)
  const [lotBezig, setLotBezig] = useState(false)
  const [lotCorr, setLotCorr] = useState({ delta: '', richting: '+', reden: '', eenheid: '' })
  const [ingZoek, setIngZoek] = useState('')
  const [alleenOpVoorraad, setAlleenOpVoorraad] = useStore('ing_alleen_voorraad', false)
  const [groepDicht, setGroepDicht] = useStore('ing_groep_dicht', {})
  const [showIngEdit, setShowIngEdit] = useState(false)
  const [ingEditForm, setIngEditForm] = useState({ naam: '', type: '', fabrikant: '' })
  const [vtIngeklapt, setVtIngeklapt] = useStore('verpakkingen_vt_ingeklapt', false)
  const [odIngeklapt, setOdIngeklapt] = useStore('verpakkingen_od_ingeklapt', false)
  const [showVOntv, setShowVOntv] = useState(false)
  const emptyVO = { od_id: '', verpakking_id: '', naam: '', inhoud_liter: '', type: '', lotnr: '', aantal: '', preset: '', kosten_verpakking: '', kosten_afsluiting: '', kosten_label: '', leverancier: '', factuurnummer: '', prijs_per_stuk: '', totaalprijs: '', btw_tarief: '21' }
  const [vOntvForm, setVOntvForm] = useState(emptyVO)
  const [showVEdit, setShowVEdit] = useState<any>(null)
  const emptyVE = { naam: '', inhoud_liter: '', type: '', kosten_verpakking: '', kosten_afsluiting: '', kosten_label: '', leverancier: '', factuurnummer: '' }
  const [vEditForm, setVEditForm] = useState(emptyVE)
  const emptyOD = { od_id: '', naam: '', type: '', lotnr: '', kosten_per_stuk: '', leverancier: '', factuurnummer: '', voorraad: '' }
  const [showODEdit, setShowODEdit] = useState<any>(null)
  const [odEditForm, setOdEditForm] = useState(emptyOD)
  const [showODAdd, setShowODAdd] = useState(false)
  const [odAddForm, setOdAddForm] = useState(emptyOD)
  const [odQty, setOdQty] = useState('')
  const [odPrijs, setOdPrijs] = useState('')
  const [odTotaalprijs, setOdTotaalprijs] = useState('')
  const emptyVT = { naam: '', inhoud_liter: '', type: '', onderdelen: [] as any[], statiegeld_bedrag: '', statiegeld_soort: '' }
  const [showVTAdd, setShowVTAdd] = useState(false)
  const [vtForm, setVtForm] = useState(emptyVT)
  const [vtOnderdeel, setVtOnderdeel] = useState({ onderdeel_id: '', aantal: '1' })

  const [bfSyncing, setBfSyncing] = useState(false)
  const [bfMsg, setBfMsg] = useState('')
  const [bfPushing, setBfPushing] = useState(false)

  // Meldingen in de pagina in plaats van alert(): de fout van het open
  // formulier (er is er steeds één open), van de lotcorrectie en van
  // ingrediënt verwijderen. Ze verdwijnen bij de volgende handeling.
  const [formFout, setFormFout] = useState('')
  const [corrFout, setCorrFout] = useState('')
  const [ingFout, setIngFout] = useState('')
  // Een ander venster open of dicht: de melding van het vorige formulier
  // hoort daar niet meer bij. Idem bij een ander ingrediënt.
  React.useEffect(() => { setFormFout('') }, [showIngEdit, showODEdit, showODAdd, showVTAdd, showVEdit, showVOntv])
  React.useEffect(() => { setIngFout('') }, [sel])

  // Verwijderen zonder vraag vooraf: vijf seconden "Ongedaan maken" (UndoBar).
  // Wat nog terug kan, staat al niet meer in de lijst.
  const undo = useUndo()
  const wachtendOp = (prefix: string): number | null => {
    const id = String(undo.actie?.id || '')
    return id.startsWith(prefix) ? Number(id.slice(prefix.length)) : null
  }
  const ingWeg = wachtendOp(ING_UNDO)
  const verpakkingWeg = wachtendOp(VERPAKKING_UNDO)
  const onderdeelWeg = wachtendOp(ONDERDEEL_UNDO)

  const addLog = (entry: any) => setLog((prev: any[]) => [...prev, { id: newId(prev || []), datum: tod(), ...entry }])

  // Id's vergelijken als getal: een lot uit een import of oudere versie kan
  // ingredient_id als tekst dragen ("15"), en dan viel hij hier buiten — ook
  // buiten de controle bij verwijderen, waardoor hij als wees achterbleef.
  const vanIng = (l: any, iid: any) => Number(l.ingredient_id) === Number(iid)
  const activeLots = (iid: number) => lots.filter((l: any) => vanIng(l, iid) && l.beschikbaar && Number(l.hoeveelheid || 0) > 0)
  const archiefLots = (iid: number) => lots.filter((l: any) => vanIng(l, iid) && (!l.beschikbaar || Number(l.hoeveelheid || 0) === 0))
  // Lots van één ingrediënt kunnen in verschillende eenheden staan (kg naast
  // g): eerst omrekenen, nooit rauw optellen (utils/ingredientVoorraad.ts).
  const voorraadTotaal = (iid: number) => lotVoorraadTotaal(activeLots(iid))
  const totalQty = (iid: number) => voorraadTotaal(iid).totaal

  // Op een breed scherm meteen het eerste ingrediënt openen, zodat de rechter
  // helft van de pagina niet leeg staat — hetzelfde gedrag als de
  // productenpagina, die dezelfde lijst-plus-detail-indeling heeft. Mobiel
  // houdt de lijst-eerst-flow. Eenmalig per mount.
  const autoSelGedaan = useRef(false)
  React.useEffect(() => {
    if (autoSelGedaan.current) return
    if (typeof window === 'undefined' || window.innerWidth < 768) return
    if (sel !== null || tab !== 'ingredienten') return
    const kandidaten = (ing || [])
      .filter((i: any) => !alleenOpVoorraad || totalQty(i.id) > 0)
      .sort((a: any, b: any) => String(a.naam || '').localeCompare(String(b.naam || ''), 'nl'))
    if (kandidaten.length === 0) return
    autoSelGedaan.current = true
    setSel(kandidaten[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ing, tab])

  // Brewfather per onderdeel (utils/bfRichting.ts): de ingrediëntenlijst
  // ophalen en de voorraad terugsturen staan elk apart aan of uit.
  const bfIngLezen = bfMag(bfCreds, 'ingredienten', 'lezen')
  const bfVoorraadSchrijven = bfMag(bfCreds, 'voorraad', 'schrijven')
  const ingRef = React.useRef(ing)
  ingRef.current = ing
  const runBfIngSync = async () => {
    if (!bfIngLezen) {
      setBfMsg('⚠ ' + t('settings_brewfather_section')); return
    }
    setBfSyncing(true); setBfMsg('')
    try {
      const { fermentables, hops, yeasts, miscs } = await bfGetIngredients()
      // Op de lijst zoals hij bij het opslaan is: het ophalen duurt even, en wat er
      // intussen is vastgelegd (allergenen, een nieuw ingrediënt) mag niet verdwijnen.
      const voegSamen = (lijst: any[]) => {
      let updated = [...lijst]
      let nieuw = 0, gekoppeld = 0
      const processItem = (bfItem: any, appType: string, cat: string) => {
        const naam = (bfItem.name || '').trim()
        if (!naam) return
        const fabrikant = typeof bfItem.supplier === 'object' ? (bfItem.supplier?.name || '') : (bfItem.supplier || '')
        const bfProps = extractBfProps(bfItem)
        let existing = updated.find((i: any) => i.brewfather_id === bfItem._id)
        if (!existing) existing = updated.find((i: any) => i.naam.toLowerCase() === naam.toLowerCase())
        if (existing) {
          const upd: any = { bf_props: bfProps }
          if (!existing.brewfather_id) upd.brewfather_id = bfItem._id
          if (!existing.brewfather_cat) upd.brewfather_cat = cat
          if (!existing.fabrikant && fabrikant) upd.fabrikant = fabrikant
          updated = updated.map((i: any) => i.id === existing.id ? { ...i, ...upd } : i)
          gekoppeld++
        } else {
          updated.push({ id: newId(updated), naam, type: appType, fabrikant: fabrikant || undefined, beschikbaar: true, brewfather_id: bfItem._id, brewfather_cat: cat, bf_props: bfProps })
          nieuw++
        }
      }
      fermentables.forEach((f: any) => processItem(f, bfFermType(f.type), 'fermentables'))
      hops.forEach((h: any) => processItem(h, 'Hop', 'hops'))
      yeasts.forEach((y: any) => processItem(y, 'Gist', 'yeasts'))
      miscs.forEach((m: any) => processItem(m, 'Overig', 'miscs'))
      return { updated, nieuw, gekoppeld }
      }
      const { nieuw, gekoppeld } = voegSamen(ingRef.current || [])
      setIng((prev: any[]) => voegSamen(prev || []).updated)
      logAudit(auditLog, setAuditLog, { entiteit: 'Ingrediënt', entiteit_id: 0, actie: 'gewijzigd', omschrijving: `Brewfather ingrediënt sync: ${nieuw} nieuw, ${gekoppeld} gekoppeld` })
      setBfMsg(t('msg_bf_ing_sync_success').replace('{n}', String(nieuw)).replace('{m}', String(gekoppeld)))
    } catch (e: any) { setBfMsg(t('msg_bf_sync_failed').replace('{msg}', e.message || String(e))) }
    setBfSyncing(false)
  }

  const pushBfStock = async (ingredient: any) => {
    if (!ingredient.brewfather_id || !ingredient.brewfather_cat) return
    // In de eenheid die Brewfather verwacht (hop in g, mout in kg); lots die
    // niet om te rekenen zijn → niet pushen, anders staat de voorraad daar
    // stil een factor 1000 mis.
    const amount = bfVoorraadHoeveelheid(ingredient.brewfather_cat, activeLots(ingredient.id), ingredient.bf_props?.unit)
    if (amount === null) { setBfMsg(t('msg_bf_push_eenheid')); return }
    setBfPushing(true); setBfMsg('')
    try {
      const res = await bfPushInventory(ingredient.brewfather_cat, ingredient.brewfather_id, amount)
      setBfMsg(res.ok ? t('msg_bf_push_success') : t('msg_bf_push_failed').replace('{msg}', res.melding || ''))
    } catch (e: any) { setBfMsg(t('msg_bf_push_failed').replace('{msg}', e.message || String(e))) }
    setBfPushing(false)
  }

  const lotBatches = (lotId: number) => {
    const usages = bi.filter((x: any) => x.lot_id === lotId && x.afgeboekt)
    return usages.map((x: any) => ({ ...x, batch: bat.find((b: any) => b.id === x.batch_id) }))
  }

  const sluitLot = () => {
    lotFotos.forEach(f => URL.revokeObjectURL(f.url))
    setLotFotos([])
    setLotFout(null)
    setCorrFout('')
    setShowLot(null)
  }

  const openLot = (lot: any) => {
    lotFotos.forEach(f => URL.revokeObjectURL(f.url))
    setLotFotos([])
    setLotFout(null)
    setCorrFout('')
    setShowLot(lot)
    setLotEdit({
      lotnummer: lot.lotnummer || '',
      leverancier: lot.leverancier || '',
      factuur_nummer: lot.factuur_nummer || '',
      aankoop_datum: lot.aankoop_datum || '',
      eenheid: lot.eenheid || '',
      hoeveelheid: String(lot.hoeveelheid || ''),
      houdbaarheid: lot.houdbaarheid || '',
      prijs_per_eenheid: lot.prijs_per_eenheid != null ? String(lot.prijs_per_eenheid) : '',
      gn_code: lot.gn_code || '',
      bf_props: { ...(lot.bf_props || {}) },
    })
    setLotCorr({ delta: '', richting: '+', reden: '', eenheid: lot.eenheid || '' })
  }

  // Eén specifiek lot openen (deep-link vanaf het dashboard): selecteer het
  // ingrediënt én open de lot-modal. Daarna het App-signaal wissen, zodat een
  // latere gewone navigatie naar Ingrediënten niet hetzelfde lot heropent.
  React.useEffect(() => {
    if (!navDoel) return
    if (navDoel.lotId != null) {
      const lot = lots.find((l: any) => l.id === navDoel.lotId)
      if (lot) { setSel(lot.ingredient_id); openLot(lot) }
    }
    onNavDoelConsumed()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveLot = async () => {
    if (lotBezig) return
    // Eerst de nieuwe etiketfoto's: een mislukte upload meldt zich, het lot blijft open.
    const nieuweFotos: any[] = []
    if (lotFotos.length) {
      setLotBezig(true)
      setLotFout(null)
      for (const f of lotFotos) {
        const u = await uploadBijlage(alsBestand(f.archief.blob, f.naam), 'etiket')
        if (!u.ok || !u.bijlage) {
          setLotBezig(false)
          setLotFout(t(uploadFoutSleutel(u.status)).replace('{naam}', u.naam))
          return
        }
        nieuweFotos.push(u.bijlage)
      }
      setLotBezig(false)
    }
    const cleanBrewProps = stripEmptyBrewProps(lotEdit.bf_props)
    const oudeQty = Number(showLot.hoeveelheid) || 0
    const nieuweQty = Number(lotEdit.hoeveelheid) || 0
    const qtyGewijzigd = nieuweQty !== oudeQty
    setLots((prev: any[]) => prev.map((l: any) => {
      if (l.id !== showLot.id) return l
      const next: any = {
        ...l,
        lotnummer: lotEdit.lotnummer,
        leverancier: lotEdit.leverancier,
        factuur_nummer: lotEdit.factuur_nummer,
        aankoop_datum: lotEdit.aankoop_datum,
        eenheid: lotEdit.eenheid,
        // Alleen als hij hier gewijzigd is: anders zette het opslaan van een THT
        // de voorraad terug naar de stand van toen het venster openging.
        ...(qtyGewijzigd ? { hoeveelheid: Number(lotEdit.hoeveelheid) || 0, beschikbaar: (Number(lotEdit.hoeveelheid) || 0) > 0 } : {}),
        houdbaarheid: lotEdit.houdbaarheid || null,
        prijs_per_eenheid: lotEdit.prijs_per_eenheid !== '' ? Number(lotEdit.prijs_per_eenheid) : null,
        gn_code: lotEdit.gn_code || undefined,
      }
      if (Object.keys(cleanBrewProps).length > 0) next.bf_props = cleanBrewProps
      else delete next.bf_props
      if (nieuweFotos.length) next.etiket_fotos = [...(Array.isArray(l.etiket_fotos) ? l.etiket_fotos : []), ...nieuweFotos]
      return next
    }))
    // Mutatielog sluitend houden (ERP-plan 0.7): een voorraadwijziging via het
    // bewerkformulier is een correctie en hoort — net als doCorrectie — in
    // voorraad_log, anders ontstaat een niet-verklaard verschil in het verloop.
    if (qtyGewijzigd) {
      addLog({
        ingredient_id: showLot.ingredient_id,
        ingredient_naam: ing.find((i: any) => i.id === showLot.ingredient_id)?.naam || '',
        lot_id: showLot.id,
        lotnummer: lotEdit.lotnummer || showLot.lotnummer || '',
        type: 'correctie',
        hoeveelheid: r3(nieuweQty - oudeQty),
        eenheid: lotEdit.eenheid || showLot.eenheid || '',
        referentie: t('lot_bewerk_correctie_ref'),
      })
    }
    logAudit(auditLog, setAuditLog, { entiteit: 'Lot', entiteit_id: showLot.id, actie: 'gewijzigd', omschrijving: showLot.lotnummer || `Lot #${showLot.id}` })
    sluitLot()
  }

  const doCorrectie = (lot: any) => {
    setCorrFout('')
    const delta = Number(lotCorr.delta)
    if (!delta || delta <= 0) { setCorrFout(t('err_valid_qty')); return }
    const corrEenh = lotCorr.eenheid || lot.eenheid
    const deltaInLot = convertEenheid(delta, corrEenh, lot.eenheid)
    if (deltaInLot === null) { setCorrFout(t('err_convert_units').replace('{from}', corrEenh).replace('{to}', lot.eenheid)); return }
    if (lotCorr.richting === '-' && deltaInLot > Number(lot.hoeveelheid)) { setCorrFout(t('agp_voorraad_ontoereikend').replace('{beschikbaar}', `${fmtQty(lot.hoeveelheid)} ${lot.eenheid}`)); return }
    const nieuweQty = r3(lotCorr.richting === '+' ? Number(lot.hoeveelheid) + deltaInLot : Number(lot.hoeveelheid) - deltaInLot)
    setLots((prev: any[]) => prev.map((l: any) => l.id !== lot.id ? l : { ...l, hoeveelheid: nieuweQty, beschikbaar: nieuweQty > 0 }))
    logAudit(auditLog, setAuditLog, { entiteit: 'Lot', entiteit_id: lot.id, actie: 'gewijzigd', omschrijving: `Correctie ${lotCorr.richting}${delta} ${corrEenh}` })
    addLog({ ingredient_id: lot.ingredient_id, ingredient_naam: ing.find((i: any) => i.id === lot.ingredient_id)?.naam || '', lot_id: lot.id, lotnummer: lot.lotnummer || '', type: 'correctie', hoeveelheid: lotCorr.richting === '-' ? -delta : delta, eenheid: corrEenh, referentie: lotCorr.reden || 'Handmatige correctie' })
    setLotCorr({ delta: '', richting: '+', reden: '', eenheid: lot.eenheid })
    setShowLot((prev: any) => ({ ...prev, hoeveelheid: nieuweQty, beschikbaar: nieuweQty > 0 }))
    setLotEdit((prev: any) => ({ ...prev, hoeveelheid: String(nieuweQty) }))
  }

  // Zelfde telling als het afvulformulier (utils/verpakkingVoorraad.ts).
  const vpVoorraad = (vp: any) => verpakkingVoorraad(vp, onderdelen)
  const vpKosten = (vp: any) => verpakkingKostenPerStuk(vp, onderdelen)

  const onPreset = (preset: string) => {
    if (!preset) { setVOntvForm((f: any) => ({ ...f, preset: '', naam: '', inhoud_liter: '', type: '' })); return }
    const p = VERPAKKING_DEFAULTS.find((d: any) => d.naam === preset)
    setVOntvForm((f: any) => ({ ...f, preset, naam: p?.naam || preset, inhoud_liter: String(p?.inhoud_liter || ''), type: p?.type || '', verpakking_id: '' }))
  }

  const saveVOntvangst = () => {
    setFormFout('')
    const n = Number(vOntvForm.aantal)
    if (!n || n <= 0) { setFormFout(t('err_count_required')); return }
    if (vOntvForm.verpakking_id) {
      setVerpakkingen((prev: any[]) => prev.map((v: any) => v.id === Number(vOntvForm.verpakking_id) ? { ...v, voorraad: Number(v.voorraad || 0) + n, leverancier: vOntvForm.leverancier || v.leverancier || '', factuurnummer: vOntvForm.factuurnummer || v.factuurnummer || '' } : v))
      logAudit(auditLog, setAuditLog, { entiteit: 'Verpakking', entiteit_id: Number(vOntvForm.verpakking_id), actie: 'gewijzigd', omschrijving: `Ontvangst +${n}` })
    } else {
      if (!vOntvForm.naam.trim()) { setFormFout(t('err_name_required')); return }
      setVerpakkingen((prev: any[]) => {
        const id = newId(prev)
        logAudit(auditLog, setAuditLog, { entiteit: 'Verpakking', entiteit_id: id, actie: 'aangemaakt', omschrijving: vOntvForm.naam.trim() })
        return [...prev, { id, naam: vOntvForm.naam.trim(), inhoud_liter: Number(vOntvForm.inhoud_liter || 0), type: vOntvForm.type || '', voorraad: n, kosten_verpakking: vOntvForm.kosten_verpakking ? Number(vOntvForm.kosten_verpakking) : 0, kosten_afsluiting: vOntvForm.kosten_afsluiting ? Number(vOntvForm.kosten_afsluiting) : 0, kosten_label: vOntvForm.kosten_label ? Number(vOntvForm.kosten_label) : 0, leverancier: vOntvForm.leverancier || '', factuurnummer: vOntvForm.factuurnummer || '' }]
      })
    }
    setShowVOntv(false); setVOntvForm(emptyVO)
  }

  const openVEdit = (v: any) => {
    setVEditForm({ naam: v.naam, inhoud_liter: String(v.inhoud_liter || ''), type: v.type || '', kosten_verpakking: String(v.kosten_verpakking || ''), kosten_afsluiting: String(v.kosten_afsluiting || ''), kosten_label: String(v.kosten_label || ''), leverancier: v.leverancier || '', factuurnummer: v.factuurnummer || '' })
    setShowVEdit(v)
  }

  const saveVEdit = () => {
    setFormFout('')
    if (!vEditForm.naam.trim()) { setFormFout(t('err_name_required')); return }
    setVerpakkingen((prev: any[]) => prev.map((v: any) => v.id === showVEdit.id ? { ...v, naam: vEditForm.naam.trim(), inhoud_liter: Number(vEditForm.inhoud_liter || 0), type: vEditForm.type || v.type || '', kosten_verpakking: Number(vEditForm.kosten_verpakking || 0), kosten_afsluiting: Number(vEditForm.kosten_afsluiting || 0), kosten_label: Number(vEditForm.kosten_label || 0), leverancier: vEditForm.leverancier || '', factuurnummer: vEditForm.factuurnummer || '' } : v))
    logAudit(auditLog, setAuditLog, { entiteit: 'Verpakking', entiteit_id: showVEdit.id, actie: 'gewijzigd', omschrijving: vEditForm.naam.trim() })
    setShowVEdit(null)
  }

  const saveODEdit = () => {
    setFormFout('')
    if (!odEditForm.naam.trim()) { setFormFout(t('err_name_required')); return }
    setOnderdelen((prev: any[]) => prev.map((o: any) => o.id === showODEdit.id ? { ...o, ...odEditForm, kosten_per_stuk: odEditForm.kosten_per_stuk ? Number(odEditForm.kosten_per_stuk) : 0, voorraad: odEditForm.voorraad !== '' ? Number(odEditForm.voorraad) : Number(o.voorraad || 0) } : o))
    logAudit(auditLog, setAuditLog, { entiteit: 'Onderdeel', entiteit_id: showODEdit.id, actie: 'gewijzigd', omschrijving: odEditForm.naam.trim() })
    setShowODEdit(null)
  }

  const saveODAdd = () => {
    setFormFout('')
    if (!odAddForm.od_id && !odAddForm.naam.trim()) { setFormFout(t('err_name_required')); return }
    if (!odQty || Number(odQty) <= 0) { setFormFout(t('err_qty_required')); return }
    if (odAddForm.od_id) {
      setOnderdelen((prev: any[]) => prev.map((o: any) => o.id === Number(odAddForm.od_id) ? { ...o, voorraad: Number(o.voorraad || 0) + Number(odQty), lotnr: odAddForm.lotnr || o.lotnr || '', ...(odPrijs ? { kosten_per_stuk: Number(odPrijs) } : {}) } : o))
      logAudit(auditLog, setAuditLog, { entiteit: 'Onderdeel', entiteit_id: Number(odAddForm.od_id), actie: 'gewijzigd', omschrijving: `Ontvangst +${odQty}` })
    } else {
      setOnderdelen((prev: any[]) => {
        const id = newId(prev)
        logAudit(auditLog, setAuditLog, { entiteit: 'Onderdeel', entiteit_id: id, actie: 'aangemaakt', omschrijving: odAddForm.naam.trim() })
        return [...prev, { id, naam: odAddForm.naam.trim(), type: odAddForm.type || 'overig', lotnr: odAddForm.lotnr || '', kosten_per_stuk: odPrijs ? Number(odPrijs) : 0, leverancier: odAddForm.leverancier || '', factuurnummer: odAddForm.factuurnummer || '', voorraad: Number(odQty) }]
      })
    }
    setOdAddForm(emptyOD); setOdQty(''); setOdPrijs(''); setOdTotaalprijs(''); setShowODAdd(false)
  }

  const saveVTAdd = () => {
    setFormFout('')
    if (!vtForm.naam.trim()) { setFormFout(t('err_name_required')); return }
    const stBedrag = Number(vtForm.statiegeld_bedrag || 0)
    const stSoort: 'snd' | 'fust' | null = vtForm.statiegeld_soort === 'snd' || vtForm.statiegeld_soort === 'fust' ? vtForm.statiegeld_soort : null
    if (showVEdit) {
      setVerpakkingen((prev: any[]) => prev.map((v: any) => v.id === showVEdit.id ? { ...v, naam: vtForm.naam.trim(), inhoud_liter: Number(vtForm.inhoud_liter || 0), type: vtForm.type || '', onderdelen: vtForm.onderdelen, statiegeld_bedrag: stBedrag, statiegeld_soort: stSoort } : v))
      logAudit(auditLog, setAuditLog, { entiteit: 'Verpakking', entiteit_id: showVEdit.id, actie: 'gewijzigd', omschrijving: vtForm.naam.trim() })
    } else {
      setVerpakkingen((prev: any[]) => {
        const id = newId(prev)
        logAudit(auditLog, setAuditLog, { entiteit: 'Verpakking', entiteit_id: id, actie: 'aangemaakt', omschrijving: vtForm.naam.trim() })
        return [...prev, { id, naam: vtForm.naam.trim(), inhoud_liter: Number(vtForm.inhoud_liter || 0), type: vtForm.type || '', onderdelen: vtForm.onderdelen, voorraad: 0, statiegeld_bedrag: stBedrag, statiegeld_soort: stSoort }]
      })
    }
    setVtForm(emptyVT); setVtOnderdeel({ onderdeel_id: '', aantal: '1' }); setShowVTAdd(false); setShowVEdit(null)
  }

  const openVTEdit = (v: any) => {
    setVtForm({ naam: v.naam, inhoud_liter: String(v.inhoud_liter || ''), type: v.type || '', onderdelen: Array.isArray(v.onderdelen) ? v.onderdelen : [], statiegeld_bedrag: v.statiegeld_bedrag != null ? String(v.statiegeld_bedrag) : '', statiegeld_soort: v.statiegeld_soort || '' })
    setShowVEdit(v); setShowVTAdd(true)
  }

  const selIng = ing.find((i: any) => i.id === sel)

  const openIngEdit = () => {
    if (!selIng) return
    setIngEditForm({ naam: selIng.naam, type: selIng.type || '', fabrikant: selIng.fabrikant || '' })
    setShowIngEdit(true)
  }
  const saveIngEdit = () => {
    setFormFout('')
    if (!ingEditForm.naam.trim()) { setFormFout(t('err_name_required')); return }
    const dup = ing.find((i: any) => i.id !== sel && i.naam.toLowerCase().trim() === ingEditForm.naam.trim().toLowerCase())
    if (dup) { setFormFout(t('agp_duplicaat_ingrediënt')); return }
    setIng((prev: any[]) => prev.map((i: any) => i.id === sel ? { ...i, naam: ingEditForm.naam.trim(), type: ingEditForm.type, fabrikant: ingEditForm.fabrikant } : i))
    logAudit(auditLog, setAuditLog, { entiteit: 'Ingrediënt', entiteit_id: sel!, actie: 'gewijzigd', omschrijving: ingEditForm.naam.trim() })
    setShowIngEdit(false)
  }
  const deleteIng = () => {
    if (!selIng) return
    setIngFout('')
    if (activeLots(sel!).length > 0) { setIngFout(t('err_cannot_delete_active_lots')); return }
    // Een lot dat in een batch is gebruikt is de herkomst van die batch
    // (traceerbaarheid, één stap terug): het ingrediënt verwijderen zou die
    // lot meenemen en de batchregel laten wijzen naar een lot dat niet meer
    // bestaat.
    const gebruikt = lots.some((l: any) => vanIng(l, sel) && (bi || []).some((b: any) => b?.lot_id != null && String(b.lot_id) === String(l.id)))
    if (gebruikt) { setIngFout(t('err_ingredient_lot_in_batch')); return }
    // Geen vraag vooraf: het ingrediënt verdwijnt meteen uit de lijst, het
    // echte verwijderen (met zijn lots) volgt na vijf seconden "Ongedaan
    // maken". Alles hangt aan het id van nú, niet aan wat er dan open staat.
    const id = sel!
    const naam = selIng.naam
    undo.plan(`${ING_UNDO}${id}`, t('undo_ingredient_verwijderd', 'Ingrediënt verwijderd: {naam}').replace('{naam}', naam || t('lbl_naamloos')), () => {
      logAudit(auditLog, setAuditLog, { entiteit: 'Ingrediënt', entiteit_id: id, actie: 'verwijderd', omschrijving: naam })
      setIng((prev: any[]) => prev.filter((i: any) => i.id !== id))
      setLots((prev: any[]) => prev.filter((l: any) => !vanIng(l, id)))
    })
    setSel(null)
  }

  // Verpakking of onderdeel verwijderen: meteen uit de lijst, echt weg na
  // vijf seconden "Ongedaan maken".
  const verwijderVerpakking = (v: any) => {
    const id = v.id
    undo.plan(`${VERPAKKING_UNDO}${id}`, t('undo_verpakking_verwijderd', 'Verpakking verwijderd: {naam}').replace('{naam}', v.naam || t('lbl_naamloos')), () => {
      logAudit(auditLog, setAuditLog, { entiteit: 'Verpakking', entiteit_id: id, actie: 'verwijderd', omschrijving: v.naam })
      setVerpakkingen((prev: any[]) => prev.filter((x: any) => x.id !== id))
    })
  }
  const verwijderOnderdeel = (od: any) => {
    const id = od.id
    undo.plan(`${ONDERDEEL_UNDO}${id}`, t('undo_onderdeel_verwijderd', 'Onderdeel verwijderd: {naam}').replace('{naam}', od.naam || t('lbl_naamloos')), () => {
      logAudit(auditLog, setAuditLog, { entiteit: 'Onderdeel', entiteit_id: id, actie: 'verwijderd', omschrijving: od.naam })
      setOnderdelen((prev: any[]) => prev.filter((x: any) => x.id !== id))
    })
  }
  const zichtbareVerpakkingen = verpakkingen.filter((v: any) => verpakkingWeg == null || Number(v.id) !== verpakkingWeg)
  const zichtbareOnderdelen = onderdelen.filter((od: any) => onderdeelWeg == null || Number(od.id) !== onderdeelWeg)

  // Validatiefout van het open formulier, vlak boven de knoppen.
  const formFoutRegel = formFout ? <p role="alert" className="text-sm text-red-600 mt-1">{formFout}</p> : null

  const saveOntvangst = ({ factuurForm, productLijst, verpakkingLijst, vrijeRegels, bijlage, totaalManual }: any): boolean => {
    // Lots en ontvangst-log via dezelfde bouwer als Administratie (Facturen, Bank)
    // (utils/inkoopOntvangst.ts): een regel met meer lotnummers wordt meer
    // lots, en etiketfoto's komen bij elk lot van die regel.
    const ontvangst = bouwIngredientOntvangst(productLijst || [], factuurForm, ing, lots, { datum: tod(), nu: new Date().toISOString() })
    const bestaandeIng = new Set(ing.map((i: any) => i.id))
    ontvangst.ing.filter((i: any) => !bestaandeIng.has(i.id))
      .forEach((n: any) => logAudit(auditLog, setAuditLog, { entiteit: 'Ingrediënt', entiteit_id: n.id, actie: 'aangemaakt', omschrijving: n.naam }))
    ontvangst.nieuweLots.forEach((lot: any) => logAudit(auditLog, setAuditLog, {
      entiteit: 'Lot', entiteit_id: lot.id, actie: 'aangemaakt',
      omschrijving: `${ontvangst.ing.find((i: any) => i.id === lot.ingredient_id)?.naam || ''} ${lot.hoeveelheid} ${lot.eenheid}`,
    }))
    if ((productLijst || []).length) {
      setIng(ontvangst.ing)
      setLots((prev: any[]) => [...prev, ...ontvangst.nieuweLots])
      ontvangst.logRegels.forEach((l: any) => addLog(l))
    }
    if ((verpakkingLijst || []).length) {
      const na = boekOnderdelenOntvangst(onderdelen, verpakkingLijst, factuurForm)
      for (const o of na) {
        const voor = onderdelen.find((x: any) => x.id === o.id)
        if (!voor) logAudit(auditLog, setAuditLog, { entiteit: 'Onderdeel', entiteit_id: o.id, actie: 'aangemaakt', omschrijving: o.naam })
        else if (Number(voor.voorraad || 0) !== Number(o.voorraad || 0)) {
          logAudit(auditLog, setAuditLog, { entiteit: 'Onderdeel', entiteit_id: o.id, actie: 'gewijzigd', omschrijving: `Ontvangst +${Number(o.voorraad || 0) - Number(voor.voorraad || 0)} ${o.naam}` })
        }
      }
      setOnderdelen(na)
    }
    // Wat hiervan besteld was, is nu binnen: de bestelregel sluit (een deellevering
    // laat de rest open staan) — zelfde regel als bij een inkoopfactuur in Administratie.
    const binnen = ontvangstUitInkoop(productLijst, verpakkingLijst)
    if (binnen.length && setInkoopBestellingen) setInkoopBestellingen((prev: any[]) => {
      const r = verwerkOntvangst(prev || [], binnen, { datum: tod(), leverancier: factuurForm?.leverancier, factuurNummer: factuurForm?.factuur })
      return r.geraakt.length ? r.bestellingen : (prev || [])
    })
    const verlegd = (factuurForm.btw_soort || 'binnenlands') !== 'binnenlands'
    // Factuurregels via dezelfde bouwer als Administratie (Facturen, Bank)
    // (utils/inkoopOntvangst.ts): het regelbedrag is de ingevoerde totaalprijs
    // (de stuksprijs in het formulier is afgerond op 4 decimalen) en een vrije
    // regel houdt zijn kostensoort — anders boeken journaal en W&V hem onder
    // 'Overig' en vinden de afgeleide brouwkosten een energierekening niet.
    // Merch is hier niet te koppelen (geen merchArtikelen aan de modal), dus
    // er ontstaan geen merch-inkopen.
    const { regels: factuurRegels } = bouwInkoopRegels({ productLijst, verpakkingLijst, vrijeRegels }, factuurForm, ing, { datum: tod() })
    // Sla alleen een inkoopfactuur op als er factuurgegevens zijn ingevuld.
    // Zonder leverancier én factuurnummer wordt de ontvangst beschouwd als
    // voorraadcorrectie (lots + voorraad_log blijven staan, geen boekhouding).
    const heeftFactuurData = !!(factuurForm.leverancier?.trim() || factuurForm.factuur?.trim())
    if (factuurRegels.length > 0 && heeftFactuurData) {
      // Totalen cent-exact (ERP-plan 2.2); cent-velden zijn de canonieke waarde.
      // Handmatige factuurtotalen worden een correctieregel, zodat journaal,
      // W&V en BTW-aangifte dezelfde cijfers tellen als de factuur.
      const { regels: regelsMetCorrectie, totalen } = inkoopRegelsMetCorrectie(factuurRegels, totaalManual, { naam: t('lbl_correctie_factuurtotaal'), verlegd })
      const factuurDatum = factuurForm.datum || tod()
      const rollover = getRolloverInfo(factuurDatum)
      const nieuweFactuur = { id: newId(inkoopFacturen || []), datum: factuurDatum, factuurnummer: factuurForm.factuur || '', leverancier: factuurForm.leverancier || '', regels: regelsMetCorrectie, totaal_netto: totalen.netto, totaal_btw: totalen.btw, totaal_bruto: totalen.bruto, totaal_netto_cent: totalen.netto_cent, totaal_btw_cent: totalen.btw_cent, totaal_bruto_cent: totalen.bruto_cent, bijlage, ...(rollover ? {btw_periode: rollover.rolloverNaar} : {}) }
      setInkoopFacturen((prev: any[]) => [...prev, nieuweFactuur])
      // Journaal (ERP-plan 2.1): inkoopfactuur uit ontvangst boeken.
      setJournaal((prev: any[]) => voegBoekingToe(prev || [], inkoopFactuurBoeking(nieuweFactuur, btwPeriodeType)))
    }
    setShowO(false)
    return true
  }

  const verpakkingLeegChip = <span className="text-xs font-semibold text-red-700 bg-red-100 rounded px-1.5 py-0.5">{t('ing_verpakking_leeg_chip')}</span>

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 min-w-0">
          <h2 className="text-xl font-bold text-gray-800 mr-4 flex items-center gap-1.5">
            {tab === 'verpakkingen' ? t('ing_tab_packaging') : tab === 'mutaties' ? t('ing_tab_mutations') : t('ing_tab_ingredients')}
            {tab === 'verpakkingen' && verpakkingen.some((v: any) => Number(v.voorraad || 0) === 0) && verpakkingLeegChip}
          </h2>
          <StatusChips label={t('ing_tab_ingredients')} waarde={tab} onKies={setTab} cls="w-full sm:w-auto" chips={[
            {id: 'ingredienten', label: t('ing_tab_ingredients')},
            {id: 'verpakkingen', label: t('ing_tab_packaging'), extra: verpakkingen.some((v: any) => Number(v.voorraad || 0) === 0) ? verpakkingLeegChip : undefined},
            {id: 'mutaties', label: t('ing_tab_mutations')},
          ]} />
        </div>
        {tab === 'ingredienten' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {bfMsg && <span className={`text-xs ${bfMsg.startsWith('✓') ? 'text-green-600' : 'text-orange-600'}`}>{bfMsg}</span>}
            {bfIngLezen && <Btn v="secondary" onClick={runBfIngSync} disabled={bfSyncing}>{bfSyncing ? t('ing_bf_syncing') : t('ing_bf_sync')}</Btn>}
            <Btn onClick={() => { setOntvangstInitTab('ingredienten'); setOntvangstInitIngId(''); setShowO(true) }}>{t('btn_ontvangst')}</Btn>
          </div>
        )}
        {tab === 'verpakkingen' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Btn onClick={() => { setOntvangstInitTab('verpakkingen'); setOntvangstInitIngId(''); setShowO(true) }}>{t('btn_ontvangst')}</Btn>
          </div>
        )}
        {tab === 'mutaties' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Btn onClick={() => { setOntvangstInitTab('ingredienten'); setOntvangstInitIngId(''); setShowO(true) }}>{t('btn_ontvangst')}</Btn>
          </div>
        )}
      </div>

      {/* Besteld en onderweg: wat er nog moet komen, en het verpakkingsmateriaal
          dat de batches die eraan komen vragen (utils/inkoopBestelling.ts). */}
      {(tab === 'ingredienten' || tab === 'verpakkingen') && (openBestellingen(inkoopBestellingen).length > 0 || materiaalNogBestellen.length > 0) && (
        <div className="mb-4 space-y-3">
          <OnderwegLijst bestellingen={inkoopBestellingen} setBestellingen={setInkoopBestellingen}
            auditLog={auditLog} setAuditLog={setAuditLog}
            kop={<div className="text-[15px] font-semibold text-gray-900">{t('ibst_onderweg_titel')}</div>} />
          {materiaalNogBestellen.length > 0 && (
            <div className="space-y-2">
              <div className="text-[15px] font-semibold text-gray-900">{t('ibst_materiaal_titel')}</div>
              <p className="text-xs text-gray-500">{t('ibst_materiaal_uitleg')}</p>
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
                {materiaalNogBestellen.map(m => (
                  <li key={m.onderdeel_id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4 min-w-0">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-900 break-words">{m.naam}</div>
                      <div className="text-xs text-gray-500">
                        {t('ibst_materiaal_regel').replace('{nodig}', hoeveelheidTekst(m.nodig, '')).replace('{voorraad}', hoeveelheidTekst(m.opVoorraad, ''))
                          .replace('{tekort}', hoeveelheidTekst(m.nogBestellen, ''))}
                      </div>
                    </div>
                    {setInkoopBestellingen && (
                      <button type="button" onClick={() => bestelMateriaal(m)}
                        className="flex-shrink-0 px-3 min-h-tap sm:min-h-[30px] rounded-lg text-sm font-medium whitespace-nowrap bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)]">
                        {t('ibst_btn_besteld')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === 'ingredienten' && (thtAlerts.verlopen.length > 0 || thtAlerts.binnenkort.length > 0) && (
        <div className="bg-white rounded-xl shadow-card overflow-hidden mb-4">
          <SectionHeader
            title={t('ing_tht_overzicht')}
            open={thtOpen}
            onToggle={() => { setThtForceOpen(false); setThtOpenStore(!thtOpen) }}
            rounded={thtOpen ? 'top' : 'full'}
            info={<>
              {thtAlerts.verlopen.length > 0 && <span className="bg-red-500 text-white rounded-full px-1.5 py-0.5 text-[11px] font-semibold">{thtAlerts.verlopen.length}</span>}
              {thtAlerts.binnenkort.length > 0 && <span className="bg-yellow-400 text-yellow-900 rounded-full px-1.5 py-0.5 text-[11px] font-semibold">{thtAlerts.binnenkort.length}</span>}
            </>}
          />
          {thtOpen && (
            <div>
              <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-gray-100">
                {([
                  ['alle', thtAlerts.verlopen.length + thtAlerts.binnenkort.length],
                  ['verlopen', thtAlerts.verlopen.length],
                  ['binnenkort', thtAlerts.binnenkort.length],
                ] as [ThtFilter, number][]).map(([f, n]) => (
                  <button key={f} type="button" onClick={() => setThtFilter(f)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${thtFilter === f ? 'tbtn text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                    {t(`ing_tht_filter_${f}`)} <span className="opacity-70">({n})</span>
                  </button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-gray-500 bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left">{t('lbl_name')}</th>
                      <th className="px-3 py-2 text-left">{t('lbl_lot_short')}</th>
                      <th className="px-3 py-2 text-right">{t('lbl_quantity_short')}</th>
                      <th className="px-3 py-2 text-left">{t('lbl_tht')}</th>
                      <th className="px-3 py-2 text-left"><span className="sr-only">{t('lbl_acties')}</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {thtRijen.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-gray-400">{t('ing_tht_leeg')}</td></tr>}
                    {thtRijen.map(({ lot, dagen, ing: li }) => {
                      const exp = dagen < 0
                      return (
                        <tr key={lot.id} className={`cursor-pointer t-hover transition-colors ${exp ? 'bg-red-50' : 'bg-yellow-50'}`}
                          onClick={() => { setSel(lot.ingredient_id); openLot(lot) }}>
                          <td className="px-3 py-2">
                            <div className="font-medium leading-snug">{li?.naam || t('lbl_onbekend')}</div>
                            {(li?.fabrikant || lot.leverancier) && <div className="text-xs text-gray-500 leading-snug">{li?.fabrikant || lot.leverancier}</div>}
                          </td>
                          <td className="px-3 py-2 text-xs">{lot.lotnummer || '—'}</td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmtQty(lot.hoeveelheid)} <span className="text-xs text-gray-400">{lot.eenheid}</span></td>
                          <td className={`px-3 py-2 text-xs whitespace-nowrap ${exp ? 'text-red-600 font-semibold' : 'text-yellow-700'}`}>{fmtD(lot.houdbaarheid)}{exp ? ' ⚠' : ''}</td>
                          <td className={`px-3 py-2 text-xs whitespace-nowrap ${exp ? 'text-red-600' : 'text-yellow-700'}`}>{thtDagenLabel(dagen)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'ingredienten' && (
        <div className="flex flex-col md:flex-row gap-4 md:items-start">
          <div className={`w-full md:w-60 md:flex-shrink-0${sel ? ' hidden md:block' : ''}`}>
            <div className="mb-2 space-y-1.5">
              <SearchInput placeholder={t('search_ingredient')} value={ingZoek} onChange={v => { setIngZoek(v); setSel(null) }} />
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input type="checkbox" className="t-checkbox" checked={alleenOpVoorraad} onChange={e => { setAlleenOpVoorraad(e.target.checked); setSel(null) }} />
                <span className="text-xs text-gray-500">{t('lbl_only_in_stock')}</span>
              </label>
            </div>
            <div className="bg-white rounded-xl shadow-card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50/80 text-xs text-gray-500 tracking-widest border-b border-gray-100">
                  <tr><th className="px-3 py-1.5 text-left font-normal">{t('lbl_name')}</th><th className="px-3 py-1.5 text-right font-normal whitespace-nowrap">{t('lbl_stock')}</th></tr>
                </thead>
                {ing.length === 0
                  ? <tbody><tr><td colSpan={2} className="px-3 py-6 text-center text-gray-400">{t('msg_no_ingredients')}</td></tr></tbody>
                  : (() => {
                    const zoek = ingZoek.trim().toLowerCase()
                    let filtered = zoek ? ing.filter((i: any) => i.naam.toLowerCase().includes(zoek) || (i.type || '').toLowerCase().includes(zoek) || (i.fabrikant || '').toLowerCase().includes(zoek)) : ing
                    if (alleenOpVoorraad) filtered = filtered.filter((i: any) => totalQty(i.id) > 0)
                    if (ingWeg != null) filtered = filtered.filter((i: any) => Number(i.id) !== ingWeg)
                    if (filtered.length === 0) return <tbody><tr><td colSpan={2} className="px-3 py-6 text-center text-gray-400">{t('msg_geen_zoekresultaten')}</td></tr></tbody>
                    const allTypes = [...ingTypes, ...filtered.map((i: any) => i.type || 'Overig').filter((tp: string) => !ingTypes.includes(tp)).filter((tp: string, i: number, a: string[]) => a.indexOf(tp) === i)]
                    return allTypes.map((ingTyp: string) => {
                      const groep = [...filtered.filter((i: any) => (i.type || 'Overig') === ingTyp)].sort((a: any, b: any) => a.naam.localeCompare(b.naam, 'nl'))
                      if (groep.length === 0) return null
                      const dicht = groepDicht[ingTyp] && !zoek
                      const typeLabel = BUILTIN_ING_TYPES.includes(ingTyp) ? t('ing_type_' + ingTyp.toLowerCase()) : ingTyp
                      return (
                        <tbody key={ingTyp} className="divide-y divide-gray-100">
                          <tr className="bg-gray-50 cursor-pointer select-none hover:bg-gray-100" onClick={() => setGroepDicht((p: any) => ({ ...p, [ingTyp]: !p[ingTyp] }))}>
                            <td colSpan={2} className="px-3 py-1.5 text-xs font-medium text-gray-500">
                              <div className="flex items-center">
                                <span className="mr-1.5 text-gray-400">{dicht ? '▶' : '▼'}</span>{typeLabel}
                                <span className="ml-1.5 font-normal text-gray-400">({groep.length})</span>
                              </div>
                            </td>
                          </tr>
                          {!dicht && groep.map((i: any) => {
                            const { totaal: tot, eenheid: eenh, mismatch } = voorraadTotaal(i.id)
                            return <tr key={i.id} onClick={() => setSel(sel === i.id ? null : i.id)} className={`cursor-pointer t-hover transition-colors ${sel === i.id ? 't-sel' : ''}`}>
                              <td className="px-3 py-2 align-top">
                                <div className="font-medium leading-snug">{i.naam}</div>
                                {i.fabrikant && <div className="text-xs text-gray-500 leading-snug mt-0.5">{i.fabrikant}</div>}
                              </td>
                              <td className={`px-3 py-2 text-right align-top whitespace-nowrap ${tot === 0 ? 'text-red-400' : ''}`}>
                                <span className="font-mono tabular-nums">{fmtQty(tot)}</span>
                                {eenh && <span className="text-xs text-gray-400 ml-1">{eenh}</span>}
                                {mismatch && <span className="text-xs text-orange-600 ml-1" title={t('ing_voorraad_eenheden_gemengd')}>⚠</span>}
                              </td>
                            </tr>
                          })}
                        </tbody>
                      )
                    })
                  })()
                }
              </table>
            </div>
          </div>
          {sel && selIng && (<>
            <button className="md:hidden mb-2 flex items-center gap-1 text-sm font-semibold t-back border rounded-xl px-3 py-2 w-full transition-colors" onClick={() => setSel(null)}>{t('btn_back')}</button>
            <div className="flex-1 min-w-0">
            <PaginaMelding tekst={ingFout} onSluit={() => setIngFout('')} cls="mb-2" />
            <div className="bg-white rounded-xl shadow-card overflow-x-auto">
              <SectionHeader
                title={<>{selIng.naam}{selIng.fabrikant && <span className="font-normal opacity-70 ml-1">· {selIng.fabrikant}</span>} — {t('ing_lots')}</>}
                info={<>
                  {selIng.brewfather_id && selIng.brewfather_cat && bfVoorraadSchrijven && (
                    <Btn s="sm" v="header" onClick={() => pushBfStock(selIng)} disabled={bfPushing}>{bfPushing ? '...' : t('btn_push_bf_stock')}</Btn>
                  )}
                  <Btn s="sm" v="header" onClick={openIngEdit}>{t('btn_edit')}</Btn>
                  <button title={activeLots(sel).length > 0 ? t('err_delete_has_active_lots') : t('title_delete_ingredient')} onClick={deleteIng} disabled={activeLots(sel).length > 0} className={`text-xs px-2 py-1 rounded transition-colors ${activeLots(sel).length > 0 ? 'opacity-40 cursor-not-allowed text-white/60' : 'text-white/80 hover:text-white hover:bg-white/20'}`}>{t('btn_delete')}</button>
                  <Btn s="sm" v="header" onClick={() => { setOntvangstInitTab('ingredienten'); setOntvangstInitIngId(String(sel)); setShowO(true) }}>{t('btn_add_lot')}</Btn>
                </>}
              />
              <table className="w-full text-sm">
                <thead className="text-xs text-gray-500 bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left">{t('lbl_lot_short')}</th>
                    <th className="px-3 py-2 text-right">{t('lbl_quantity_short')}</th>
                    {selIng.type === 'Hop' && <th className="px-3 py-2 text-right">{t('bf_alpha')}</th>}
                    {selIng.type === 'Hop' && <th className="px-3 py-2 text-right">{t('bf_year')}</th>}
                    <th className="px-3 py-2 text-left">{t('lbl_tht')}</th>
                    <th className="px-3 py-2 text-right">€/E</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(() => { const cols = selIng.type === 'Hop' ? 6 : 4; return <>
                  {activeLots(sel).length === 0 && <tr><td colSpan={cols} className="px-3 py-4 text-center text-gray-400">{t('msg_no_active_lots')}</td></tr>}
                  {activeLots(sel).map((lot: any) => {
                    const days = lot.houdbaarheid ? Math.ceil((new Date(lot.houdbaarheid).getTime() - new Date().getTime()) / 86400000) : null
                    const exp = days !== null && days < 0; const soon = days !== null && days >= 0 && days <= 30
                    const alpha = selIng.type === 'Hop' ? getEffectiveBrewProp(lot, selIng, 'alpha') : undefined
                    const year = selIng.type === 'Hop' ? getEffectiveBrewProp(lot, selIng, 'year') : undefined
                    return <tr key={lot.id} className={`cursor-pointer t-hover transition-colors ${exp ? 'bg-red-50' : soon ? 'bg-yellow-50' : ''}`} onClick={() => openLot(lot)}>
                      <td className="px-3 py-2">{lot.lotnummer || '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtQty(lot.hoeveelheid)} {lot.eenheid}</td>
                      {selIng.type === 'Hop' && <td className="px-3 py-2 text-right text-xs font-mono">{alpha !== undefined ? `${formatBrewValue(alpha)}%` : '—'}</td>}
                      {selIng.type === 'Hop' && <td className="px-3 py-2 text-right text-xs font-mono">{year !== undefined ? formatBrewValue(year) : '—'}</td>}
                      <td className={`px-3 py-2 text-xs ${exp ? 'text-red-600' : soon ? 'text-yellow-600' : 'text-gray-500'}`}>
                        {lot.houdbaarheid ? fmtD(lot.houdbaarheid) : '—'}{exp ? ' ⚠' : soon ? ` (${days}d)` : ''}
                      </td>
                      <td className="px-3 py-2 text-right text-xs">{lot.prijs_per_eenheid ? fmt(lot.prijs_per_eenheid) : '—'}</td>
                    </tr>
                  })}
                  {archiefLots(sel).length > 0 && (
                    <tr><td colSpan={cols} className="px-3 py-1">
                      <button className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700 py-1" onClick={() => setArchiefOpen((p: any) => ({ ...p, [sel]: !p[sel] }))}>
                        <span className="text-gray-400">{archiefOpen[sel] ? '▼' : '▶'}</span>
                        <span>{t('ing_archived_lots').replace('{n}', String(archiefLots(sel).length))}</span>
                      </button>
                    </td></tr>
                  )}
                  {archiefOpen[sel] && archiefLots(sel).map((lot: any) => {
                    const alpha = selIng.type === 'Hop' ? getEffectiveBrewProp(lot, selIng, 'alpha') : undefined
                    const year = selIng.type === 'Hop' ? getEffectiveBrewProp(lot, selIng, 'year') : undefined
                    return (
                      <tr key={lot.id} className="bg-gray-50 cursor-pointer hover:bg-gray-100 opacity-70" onClick={() => openLot(lot)}>
                        <td className="px-3 py-2 text-gray-500">{lot.lotnummer || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono text-gray-400">{fmtQty(lot.hoeveelheid)} {lot.eenheid} <span className="text-xs text-gray-300">({t('lbl_empty')})</span></td>
                        {selIng.type === 'Hop' && <td className="px-3 py-2 text-right text-xs font-mono text-gray-400">{alpha !== undefined ? `${formatBrewValue(alpha)}%` : '—'}</td>}
                        {selIng.type === 'Hop' && <td className="px-3 py-2 text-right text-xs font-mono text-gray-400">{year !== undefined ? formatBrewValue(year) : '—'}</td>}
                        <td className="px-3 py-2 text-xs text-gray-400">{lot.houdbaarheid ? fmtD(lot.houdbaarheid) : '—'}</td>
                        <td className="px-3 py-2 text-right text-xs text-gray-400">{lot.prijs_per_eenheid ? fmt(lot.prijs_per_eenheid) : '—'}</td>
                      </tr>
                    )
                  })}
                  </> })()}
                </tbody>
              </table>
            </div>
            {selIng.bf_props && Object.keys(selIng.bf_props).length > 0 && (
              <div className="bg-white rounded-xl shadow-card mt-3 overflow-hidden">
                <button type="button"
                  onClick={() => setBfPanelOpen((o: boolean) => !o)}
                  className="w-full px-4 py-2 bg-gray-50 border-b border-gray-100 flex items-center justify-between hover:bg-gray-100 transition-colors">
                  <span className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                    <span className="text-gray-400">{bfPanelOpen ? '▼' : '▶'}</span>
                    Brewfather
                  </span>
                  <span className="text-xs text-gray-400">{Object.keys(selIng.bf_props).length}</span>
                </button>
                {bfPanelOpen && (
                  <div className="px-4 py-2 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5">
                    {Object.entries(selIng.bf_props).map(([k, v]: [string, any]) => {
                      if (typeof v === 'object' && v !== null) return null
                      const label = t('bf_' + k) !== 'bf_' + k ? t('bf_' + k) : k
                      const unit = BREW_PROP_UNITS[k] || ''
                      const display = formatBrewValue(v)
                      const isLong = typeof v === 'string' && (v.length > 60 || /^note/i.test(k))
                      return (
                        <div key={k} className="flex flex-col min-w-0">
                          <span className="text-xs text-gray-400">{label}</span>
                          {isLong ? (
                            <button type="button"
                              onClick={() => setShowNote({ label, text: display })}
                              className="text-sm text-blue-600 hover:text-blue-700 underline-offset-2 hover:underline truncate text-left cursor-pointer">
                              {t('lbl_view_note')} →
                            </button>
                          ) : (
                            <span className="text-sm text-gray-700 truncate" title={`${display}${unit ? ' ' + unit : ''}`}>{display}{unit ? ` ${unit}` : ''}</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
            </div>
          </>)}
        </div>
      )}

      {tab === 'verpakkingen' && (
        <div className="space-y-6">
          <div>
            <div className="bg-white rounded-xl shadow-card overflow-x-auto">
              <SectionHeader
                open={!vtIngeklapt}
                onToggle={() => setVtIngeklapt((v: boolean) => !v)}
                rounded={vtIngeklapt ? 'full' : 'top'}
                title={t('verpakking_components_section')}
                info={<span onClick={(e: any) => e.stopPropagation()}><Btn s="sm" v="header" onClick={() => { setVtForm(emptyVT); setVtOnderdeel({ onderdeel_id: '', aantal: '1' }); setShowVEdit(null); setShowVTAdd(true) }}>{t('verpakking_add_btn')}</Btn></span>}
              />
              {!vtIngeklapt && <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2 text-left">{t('lbl_packaging')}</th>
                    <th className="px-3 py-2 text-right">{t('lbl_content')}</th>
                    <th className="px-3 py-2 text-left">{t('packaging_components')}</th>
                    <th className="px-3 py-2 text-right">{t('packaging_available')}</th>
                    <th className="px-3 py-2 text-right font-semibold text-gray-600">{t('packaging_cost_per_unit')}</th>
                    <th className="px-3 py-2"><span className="sr-only">{t('lbl_acties')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {zichtbareVerpakkingen.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-400">{t('msg_no_packaging')}</td></tr>}
                  {zichtbareVerpakkingen.map((v: any) => {
                    const stock = vpVoorraad(v)
                    const totk = vpKosten(v)
                    return (
                      <tr key={v.id} className={stock === 0 ? 'bg-red-50' : stock <= 5 ? 'bg-yellow-50' : ''}>
                        <td className="px-3 py-2.5 font-medium">{v.naam}{v.type && <span className="ml-1.5 text-xs text-gray-400 capitalize">{v.type}</span>}</td>
                        <td className="px-3 py-2.5 text-right text-gray-500">{Number(v.inhoud_liter || 0)}L</td>
                        <td className="px-3 py-2.5 text-xs text-gray-500">
                          {(Array.isArray(v.onderdelen) ? v.onderdelen : []).length === 0 ? <span className="text-gray-400">{t('packaging_no_components')}</span> : (Array.isArray(v.onderdelen) ? v.onderdelen : []).map((o: any) => { const od = onderdelen.find((d: any) => d.id === o.onderdeel_id); return od ? <span key={o.onderdeel_id} className="inline-block mr-2">{o.aantal}× {od.naam}</span> : null })}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span className={`font-mono font-semibold ${stock === 0 ? 'text-red-600' : stock <= 5 ? 'text-yellow-600' : 'text-gray-800'}`}>{stock}</span>
                          {stock === 0 && <span className="ml-1 text-xs text-red-400 font-normal">{t('packaging_empty')}</span>}
                          {stock > 0 && stock <= 5 && <span className="ml-1 text-xs text-yellow-500 font-normal">{t('packaging_low')}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-sm">{totk > 0 ? <span className="t-accent-text">{fmt(totk)}</span> : <span className="text-gray-300">—</span>}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex gap-1 justify-end">
                            <Btn s="sm" v="ghost" onClick={() => openVTEdit(v)}>✎</Btn>
                            <button onClick={() => verwijderVerpakking(v)} className="text-red-400 hover:text-red-600 text-xs">✕</button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>}
            </div>
          </div>
          <div>
            <div className="bg-white rounded-xl shadow-card overflow-x-auto">
              <SectionHeader
                open={!odIngeklapt}
                onToggle={() => setOdIngeklapt((v: boolean) => !v)}
                rounded={odIngeklapt ? 'full' : 'top'}
                title={t('tab_onderdelen')}
                info={<span onClick={(e: any) => e.stopPropagation()}><Btn s="sm" v="header" onClick={() => { setOdAddForm(emptyOD); setOdQty(''); setOdPrijs(''); setOdTotaalprijs(''); setShowODAdd(true) }}>{t('onderdeel_add_btn')}</Btn></span>}
              />
              {!odIngeklapt && <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2 text-left">{t('lbl_onderdeel')}</th>
                    <th className="px-3 py-2 text-left">{t('onderdeel_type')}</th>
                    <th className="px-3 py-2 text-right">{t('lbl_stock')}</th>
                    <th className="px-3 py-2 text-right">{t('packaging_cost_per_unit')}</th>
                    <th className="px-3 py-2"><span className="sr-only">{t('lbl_acties')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {zichtbareOnderdelen.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-400">{t('onderdeel_none')}</td></tr>}
                  {zichtbareOnderdelen.map((od: any) => (
                    <tr key={od.id} className={Number(od.voorraad || 0) === 0 ? 'bg-red-50' : ''}>
                      <td className="px-3 py-2.5 font-medium">
                        {od.naam}
                        {(od.leverancier || od.factuurnummer) && <div className="text-xs text-gray-400 font-normal mt-0.5">{od.leverancier}{od.leverancier && od.factuurnummer && ' · '}{od.factuurnummer && `F: ${od.factuurnummer}`}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-gray-500 text-xs capitalize">{od.type ? (onderdeelTypeLabel(od.type) ? t(onderdeelTypeLabel(od.type) as string) : od.type) : '—'}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={`font-mono font-semibold ${Number(od.voorraad || 0) === 0 ? 'text-red-600' : 'text-gray-800'}`}>{Number(od.voorraad || 0)}</span>
                        {Number(od.voorraad || 0) === 0 && <span className="ml-1 text-xs text-red-400">{t('packaging_empty')}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs text-gray-500">{Number(od.kosten_per_stuk || 0) > 0 ? fmt(od.kosten_per_stuk) : <span className="text-gray-300">—</span>}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1 justify-end">
                          <Btn s="sm" v="ghost" onClick={() => { setOdEditForm({ od_id: String(od.id ?? ''), lotnr: od.lotnr || '', naam: od.naam, type: od.type || '', kosten_per_stuk: String(od.kosten_per_stuk || ''), leverancier: od.leverancier || '', factuurnummer: od.factuurnummer || '', voorraad: String(od.voorraad || 0) }); setShowODEdit(od) }}>✎</Btn>
                          <button onClick={() => verwijderOnderdeel(od)} className="text-red-400 hover:text-red-600 text-xs">✕</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>}
            </div>
          </div>
        </div>
      )}

      {tab === 'mutaties' && (
        <div>
          <div className="bg-white rounded-xl shadow-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">{t('lbl_date')}</th>
                  <th className="px-3 py-2 text-left">{t('log_ingredient')}</th>
                  <th className="px-3 py-2 text-left">{t('lbl_lot')}</th>
                  <th className="px-3 py-2 text-left">{t('lbl_type')}</th>
                  <th className="px-3 py-2 text-right">{t('lbl_quantity')}</th>
                  <th className="px-3 py-2 text-left">{t('lbl_reference')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(log || []).length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-400">{t('msg_no_mutations')}</td></tr>}
                {[...(log || [])].reverse().map((entry: any) => {
                  const isCorrPos = entry.type === 'correctie' && Number(entry.hoeveelheid) > 0
                  const isIn = entry.type === 'ontvangst' || entry.type === 'terugboeking' || isCorrPos
                  const clr: Record<string, string> = { ontvangst: 'text-green-600 bg-green-50', gebruik: 'text-red-600 bg-red-50', afboeking: 'text-orange-600 bg-orange-50', terugboeking: 'text-blue-600 bg-blue-50', correctie: 'text-purple-600 bg-purple-50' }
                  const lbl: Record<string, string> = { ontvangst: '↑ ' + t('mut_receipt'), gebruik: '↓ ' + t('mut_usage'), afboeking: '↓ ' + t('mut_booking'), terugboeking: '↑ ' + t('mut_return'), correctie: isCorrPos ? '↑ ' + t('mut_correction') : '↓ ' + t('mut_correction') }
                  return <tr key={entry.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">{fmtD(entry.datum)}</td>
                    <td className="px-3 py-2 font-medium">{entry.ingredient_naam}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{entry.lotnummer || '—'}</td>
                    <td className="px-3 py-2"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${clr[entry.type] || 'text-gray-600 bg-gray-100'}`}>{lbl[entry.type] || entry.type}</span></td>
                    <td className={`px-3 py-2 text-right font-mono text-xs font-semibold ${isIn ? 'text-green-600' : 'text-red-600'}`}>{isIn ? '+' : '-'}{fmtQty(Math.abs(Number(entry.hoeveelheid)))} {entry.eenheid}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{entry.referentie || '—'}</td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODALS */}
      {showO && (
        <InkoopFactuurModal
          knownLeveranciers={knownLeveranciers}
          ing={ing}
          lots={lots}
          onderdelen={onderdelen}
          initialTab={ontvangstInitTab}
          initialIngId={ontvangstInitIngId}
          onSave={saveOntvangst}
          onClose={() => setShowO(false)}
          claudeCreds={claudeCreds}
          ingTypes={ingTypes}
          ingTypeBtw={ingTypeBtw}
          kostenSoorten={kostenSoorten}
          getRolloverInfo={getRolloverInfo}
          scanCorrecties={scanCorrecties}
          onScanCorrectie={(c: any) => setScanCorrecties((prev: any) => registreerScanCorrectie(prev || [], c))}
          onLeer={(k: any) => setScanCorrecties((prev: any) => leerKoppelingen(prev || [], k))}
          inkoopFacturen={inkoopFacturen}
          btwPeriodeType={btwPeriodeType}
        />
      )}

      {showLot && (() => {
        const l = showLot
        const lotIng = ing.find((i: any) => i.id === l.ingredient_id)
        const ingNaam = lotIng?.naam || ''
        const gebruiktIn = lotBatches(l.id)
        const isArchief = !l.beschikbaar || Number(l.hoeveelheid || 0) === 0
        const logOntvangst = log.filter((e: any) => e.lot_id === l.id && e.type === 'ontvangst')
        const origQty = logOntvangst.reduce((s: number, e: any) => s + Number(e.hoeveelheid || 0), 0)
        const le = (k: string) => lotEdit[k] ?? ''
        const setLe = (k: string, v: string) => setLotEdit((p: any) => ({ ...p, [k]: v }))
        const setBp = (k: string, v: any) => setLotEdit((p: any) => ({ ...p, bf_props: { ...(p.bf_props || {}), [k]: v } }))
        const brewFields = LOT_BREW_FIELDS_PER_TYPE[lotIng?.type || ''] || []
        const previewLot = { ...l, bf_props: lotEdit.bf_props || {} }
        const effective = getEffectiveBrewProps(previewLot, lotIng)
        return (
          <Modal title={t('ing_lot_titel').replace('{naam}', ingNaam)} onClose={sluitLot}>
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <Inp label={t('ing_lot_number')} value={le('lotnummer')} onChange={(v: string) => setLe('lotnummer', v)} placeholder="—" />
                <Inp label={t('lbl_supplier')} value={le('leverancier')} onChange={(v: string) => setLe('leverancier', v)} placeholder="—" />
                <Inp label={t('lbl_invoice')} value={le('factuur_nummer')} onChange={(v: string) => setLe('factuur_nummer', v)} placeholder="—" />
                <Inp label={t('ing_buy_date')} type="date" value={le('aankoop_datum')} onChange={(v: string) => setLe('aankoop_datum', v)} />
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1">{t('lbl_quantity')}</label>
                  <div className="flex gap-2">
                    <input aria-label={t('lbl_quantity')} type="number" className="flex-1 border rounded px-2 py-1.5 text-sm" value={le('hoeveelheid')} onChange={e => setLe('hoeveelheid', e.target.value)} placeholder="0" />
                    <select className="border rounded px-2 py-1.5 text-sm" value={le('eenheid')} onChange={e => setLe('eenheid', e.target.value)}>
                      {EENHEDEN.map((e: string) => <option key={e} value={e}>{t('unit_' + e.toLowerCase())}</option>)}
                    </select>
                  </div>
                </div>
                <Inp label={t('lbl_tht')} type="date" value={le('houdbaarheid')} onChange={(v: string) => setLe('houdbaarheid', v)} />
                <Inp label={t('modal_price_per_unit')} type="number" value={le('prijs_per_eenheid')} onChange={(v: string) => setLe('prijs_per_eenheid', v)} placeholder="—" />
                {origQty > 0 && <div><div className="text-xs text-gray-400">{t('ing_original_received')}</div><div className="font-medium text-gray-700">{origQty} {l.eenheid}</div></div>}
              </div>
              <div className="border-t pt-3">
                <LotEtiket bestaand={Array.isArray(l.etiket_fotos) ? l.etiket_fotos : []} nieuw={lotFotos} setNieuw={setLotFotos}
                  waarden={{ lotnummer: lotEdit.lotnummer || '', houdbaarheid: lotEdit.houdbaarheid || '', bf_props: lotEdit.bf_props || {} }}
                  onToepassen={w => setLotEdit((p: any) => ({ ...p, lotnummer: w.lotnummer, houdbaarheid: w.houdbaarheid, bf_props: w.bf_props }))}
                  type={lotIng?.type || ''} ingNaam={ingNaam} ingTypes={ingTypes}
                  heeftSleutel={!!claudeCreds?.apiKey && claudeCreds?.enabled !== false} />
              </div>
              {brewFields.length > 0 && (
                <div className="border-t pt-3">
                  <button type="button"
                    onClick={() => setLotBrewOpen((o: boolean) => !o)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-2 hover:text-gray-700">
                    <span className="text-gray-400">{lotBrewOpen ? '▼' : '▶'}</span>
                    <span>{t('brew_props_section')}</span>
                  </button>
                  {lotBrewOpen && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {brewFields.map((fld: any) => {
                          const label = t('bf_' + fld.key) !== 'bf_' + fld.key ? t('bf_' + fld.key) : fld.key
                          const unit = BREW_PROP_UNITS[fld.key]
                          const labelWithUnit = unit ? `${label} (${unit})` : label
                          const val = lotEdit.bf_props?.[fld.key] ?? ''
                          const ingFallback = !val && lotIng ? getEffectiveBrewProp(null, lotIng, fld.key) : undefined
                          const hint = ingFallback !== undefined
                            ? t('brew_props_fallback_hint').replace('{value}', formatBrewValue(ingFallback))
                            : null
                          if (fld.kind === 'select') {
                            return (
                              <div key={fld.key}>
                                <label className="block text-xs font-medium text-gray-600 mb-1">{labelWithUnit}</label>
                                <select aria-label={labelWithUnit} value={String(val)} onChange={e => setBp(fld.key, e.target.value)}
                                  className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-sm t-input focus:outline-none">
                                  <option value="">—</option>
                                  {(fld.options || []).map((o: string) => <option key={o} value={o}>{o}</option>)}
                                </select>
                                {hint && (
                                  <button type="button"
                                    onClick={() => setBp(fld.key, formatBrewValue(ingFallback))}
                                    title={t('btn_use_bf_value')}
                                    className="text-xs text-gray-400 hover:text-blue-600 mt-0.5 underline-offset-2 hover:underline cursor-pointer">
                                    {hint}
                                  </button>
                                )}
                              </div>
                            )
                          }
                          return (
                            <div key={fld.key}>
                              <Inp label={labelWithUnit}
                                type={fld.kind === 'number' ? 'number' : 'text'}
                                value={String(val)}
                                onChange={(v: string) => setBp(fld.key, v)}
                                placeholder="" />
                              {hint && (
                                <button type="button"
                                  onClick={() => {
                                    const fmtVal = formatBrewValue(ingFallback)
                                    setBp(fld.key, fld.kind === 'number' ? Number(fmtVal) : fmtVal)
                                  }}
                                  title={t('btn_use_bf_value')}
                                  className="text-xs text-gray-400 hover:text-blue-600 mt-0.5 underline-offset-2 hover:underline cursor-pointer">
                                  {hint}
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      {Object.keys(effective).length > 0 && (
                        <div className="mt-3 bg-gray-50 rounded-lg px-3 py-2">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5">
                            {Object.entries(effective).map(([k, info]: [string, any]) => {
                              if (typeof info.value === 'object' && info.value !== null) return null
                              const label = t('bf_' + k) !== 'bf_' + k ? t('bf_' + k) : k
                              const unit = BREW_PROP_UNITS[k] || ''
                              const display = formatBrewValue(info.value)
                              const isLong = typeof info.value === 'string' && (info.value.length > 60 || /^note/i.test(k))
                              const badge = info.source === 'lot' ? t('src_lot') : t('src_ingredient')
                              const badgeCls = info.source === 'lot' ? 'bg-blue-100 text-blue-700' : 'bg-gray-200 text-gray-600'
                              return (
                                <div key={k} className="flex flex-col min-w-0">
                                  <span className="text-xs text-gray-400">{label}</span>
                                  <span className="text-sm text-gray-700 flex items-center gap-1.5">
                                    {isLong ? (
                                      <button type="button"
                                        onClick={() => setShowNote({ label, text: display })}
                                        className="text-blue-600 hover:text-blue-700 underline-offset-2 hover:underline truncate text-left cursor-pointer">
                                        {t('lbl_view_note')} →
                                      </button>
                                    ) : (
                                      <span className="truncate">{display}{unit ? ` ${unit}` : ''}</span>
                                    )}
                                    <span className={`text-xs px-1 py-0.5 rounded ${badgeCls} tracking-wide flex-shrink-0`}>{badge}</span>
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              <div>
                <div className="text-xs font-semibold text-gray-500 mb-1.5">{t('ing_used_in_batches')}</div>
                {gebruiktIn.length === 0 ? <p className="text-gray-400 text-xs italic">{t('ing_not_used')}</p> : <div className="space-y-1">{gebruiktIn.map((u: any, i: number) => <div key={i} className="flex items-center justify-between bg-gray-50 rounded px-3 py-1.5"><span className="font-medium">{u.batch?.naam || t('lbl_onbekend')}{u.batch?.batch_nummer ? ` #${u.batch.batch_nummer}` : ''}</span><span className="font-mono text-gray-600 text-xs">{u.hoeveelheid} {u.eenheid}</span></div>)}</div>}
              </div>
              {!isArchief && (
                <div className="border-t pt-3">
                  <div className="text-xs font-semibold text-gray-500 mb-2">{t('ing_correction')}</div>
                  <div className="flex gap-2 items-end flex-wrap">
                    <div className="flex rounded overflow-hidden border text-sm">
                      <button className={`px-3 py-1.5 font-bold ${lotCorr.richting === '+' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-500'}`} onClick={() => setLotCorr(p => ({ ...p, richting: '+' }))}>+</button>
                      <button className={`px-3 py-1.5 font-bold ${lotCorr.richting === '-' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-500'}`} onClick={() => setLotCorr(p => ({ ...p, richting: '-' }))}>−</button>
                    </div>
                    <div className="flex gap-1 items-end flex-1 min-w-0">
                      <div className="flex-1 min-w-0"><input type="number" min="0" placeholder={t('lbl_quantity')} className="w-full border rounded px-2 py-1.5 text-sm" value={lotCorr.delta} onChange={e => setLotCorr(p => ({ ...p, delta: e.target.value }))} /></div>
                      <div><select className="border rounded px-2 py-1.5 text-sm" value={lotCorr.eenheid} onChange={e => setLotCorr(p => ({ ...p, eenheid: e.target.value }))}>{(compatibeleEenheden(l.eenheid) || [l.eenheid]).map((e: string) => <option key={e}>{e}</option>)}</select></div>
                    </div>
                    <Btn s="sm" onClick={() => doCorrectie(l)}>{t('ing_correct_btn')}</Btn>
                  </div>
                  {corrFout && <p role="alert" className="text-sm text-red-600 mt-1">{corrFout}</p>}
                  <div className="mt-2"><input type="text" placeholder={t('ing_correction_reason')} className="w-full border rounded px-2 py-1.5 text-sm text-gray-700" value={lotCorr.reden} onChange={e => setLotCorr(p => ({ ...p, reden: e.target.value }))} /></div>
                </div>
              )}
              {lotFout && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">⚠ {lotFout}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <Btn v="secondary" onClick={sluitLot}>{t('btn_cancel')}</Btn>
                <Btn onClick={() => { void saveLot() }} disabled={lotBezig}>{lotBezig ? t('btn_uploading') : t('btn_save')}</Btn>
              </div>
            </div>
          </Modal>
        )
      })()}

      {showNote && (
        <Modal title={showNote.label} onClose={() => setShowNote(null)}>
          <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed max-h-[60vh] overflow-y-auto">{showNote.text}</div>
          <div className="flex justify-end mt-3">
            <Btn v="secondary" onClick={() => setShowNote(null)}>{t('btn_close')}</Btn>
          </div>
        </Modal>
      )}

      {showIngEdit && selIng && (
        <Modal title={t('ing_edit_titel').replace('{naam}', selIng.naam || '')} onClose={() => setShowIngEdit(false)} wide>
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Inp label={t('lbl_name') + ' *'} value={ingEditForm.naam} onChange={(v: string) => setIngEditForm(f => ({ ...f, naam: v }))} />
              <Sel label={t('lbl_type')} value={ingEditForm.type} onChange={(v: string) => setIngEditForm(f => ({ ...f, type: v }))} opts={ingTypes.map((tp: string) => ({ v: tp, l: BUILTIN_ING_TYPES.includes(tp) ? t('ing_type_' + tp.toLowerCase()) : tp }))} ph={t('packaging_choose_type')} />
              <Inp label={t('ing_manufacturer')} value={ingEditForm.fabrikant} onChange={(v: string) => setIngEditForm(f => ({ ...f, fabrikant: v }))} placeholder={t('ph_manufacturer')} />
            </div>
            {formFoutRegel}
            <div className="flex justify-end gap-2">
              <Btn v="secondary" onClick={() => setShowIngEdit(false)}>{t('btn_cancel')}</Btn>
              <Btn onClick={saveIngEdit}>{t('btn_save')}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {showODEdit && (
        <Modal title={t('onderdeel_edit_titel').replace('{naam}', showODEdit.naam || '')} onClose={() => setShowODEdit(null)} wide>
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Inp label={t('lbl_name') + ' *'} value={odEditForm.naam} onChange={(v: string) => setOdEditForm(f => ({ ...f, naam: v }))} />
              <Sel label={t('onderdeel_type')} value={odEditForm.type} onChange={(v: string) => setOdEditForm(f => ({ ...f, type: v }))} opts={ONDERDEEL_TYPES.map((ot: any) => ({ v: ot.type, l: t(ot.label) }))} ph={t('packaging_choose_type')} />
              <Inp label={t('lbl_stock')} type="number" value={odEditForm.voorraad} onChange={(v: string) => setOdEditForm(f => ({ ...f, voorraad: v }))} placeholder="0" />
              <Inp label={t('onderdeel_cost')} type="number" value={odEditForm.kosten_per_stuk} onChange={(v: string) => setOdEditForm(f => ({ ...f, kosten_per_stuk: v }))} placeholder="0.00" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Inp label={t('lbl_supplier')} value={odEditForm.leverancier} onChange={(v: string) => setOdEditForm(f => ({ ...f, leverancier: v }))} placeholder={t('ph_supplier')} />
              <Inp label={t('lbl_invoice')} value={odEditForm.factuurnummer} onChange={(v: string) => setOdEditForm(f => ({ ...f, factuurnummer: v }))} placeholder="F-2025-001" />
            </div>
            {formFoutRegel}
            <div className="flex justify-end gap-2">
              <Btn v="secondary" onClick={() => setShowODEdit(null)}>{t('btn_cancel')}</Btn>
              <Btn onClick={saveODEdit}>{t('btn_save')}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {showODAdd && (
        <Modal title={t('onderdeel_add_btn')} onClose={() => setShowODAdd(false)} wide>
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('lbl_bestaand_onderdeel')}</label>
                <select aria-label={t('lbl_bestaand_onderdeel')} className="w-full border rounded px-2 py-1.5 text-sm" value={odAddForm.od_id} onChange={e => { const od = onderdelen.find((o: any) => o.id === Number(e.target.value)); od ? setOdAddForm((f: any) => ({ ...f, od_id: String(od.id), naam: od.naam, type: od.type || '' })) : setOdAddForm((f: any) => ({ ...f, od_id: '', naam: '', type: '' })) }}>
                  <option value="">— {t('lbl_or_new_ingredient')} —</option>
                  {[...onderdelen].sort((a: any, b: any) => a.naam.localeCompare(b.naam, 'nl')).map((o: any) => <option key={o.id} value={String(o.id)}>{o.naam}</option>)}
                </select>
              </div>
              {!odAddForm.od_id && <Inp label={t('lbl_or_new_ingredient') + ' *'} value={odAddForm.naam} onChange={(v: string) => setOdAddForm((f: any) => ({ ...f, naam: v }))} placeholder="Fles 33cL" />}
            </div>
            {!odAddForm.od_id && <Sel label={t('onderdeel_type')} value={odAddForm.type} onChange={(v: string) => setOdAddForm((f: any) => ({ ...f, type: v }))} opts={ONDERDEEL_TYPES.map((ot: any) => ({ v: ot.type, l: t(ot.label) }))} ph={t('packaging_choose_type')} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Inp label={t('ing_lot_number')} value={odAddForm.lotnr} onChange={(v: string) => setOdAddForm((f: any) => ({ ...f, lotnr: v }))} placeholder="L-2025-001" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Inp label={t('lbl_qty_received') + ' *'} type="number" value={odQty} onChange={(v: string) => { if (odPrijs && v) { setOdQty(v); setOdTotaalprijs(String((Number(odPrijs) * Number(v)).toFixed(2))) } else if (!odPrijs && odTotaalprijs && v) { setOdQty(v); setOdPrijs(String((Number(odTotaalprijs) / Number(v)).toFixed(4))) } else { setOdQty(v) } }} placeholder="24" />
              <Inp label={t('modal_price_per_unit')} type="number" value={odPrijs} onChange={(v: string) => { setOdPrijs(v); if (v && odQty) setOdTotaalprijs(String((Number(v) * Number(odQty)).toFixed(2))) }} placeholder="0.00" />
              <Inp label={t('lbl_totaalprijs_ex_btw')} type="number" value={odTotaalprijs} onChange={(v: string) => { setOdTotaalprijs(v); if (v && odQty) setOdPrijs(String((Number(v) / Number(odQty)).toFixed(4))) }} placeholder="0.00" />
            </div>
            {formFoutRegel}
            <div className="flex justify-end gap-2">
              <Btn v="secondary" onClick={() => setShowODAdd(false)}>{t('btn_cancel')}</Btn>
              <Btn onClick={saveODAdd}>{t('btn_save')}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {showVTAdd && (
        <Modal title={t('modal_title_packaging_type')} onClose={() => { setShowVTAdd(false); setShowVEdit(null) }} wide>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Inp label={t('lbl_name') + ' *'} value={vtForm.naam} onChange={(v: string) => setVtForm(f => ({ ...f, naam: v }))} placeholder="Fles 33cL compleet" />
              <Inp label={t('packaging_content')} type="number" value={vtForm.inhoud_liter} onChange={(v: string) => setVtForm(f => ({ ...f, inhoud_liter: v }))} placeholder="0.33" />
              <Sel label={t('lbl_type')} value={vtForm.type} onChange={(v: string) => setVtForm(f => ({ ...f, type: v }))} opts={[{ v: 'fles', l: t('pkg_fles') }, { v: 'blik', l: t('pkg_blik') }, { v: 'fust', l: t('pkg_fust') }, { v: 'overig', l: t('ing_type_overig') }]} ph={t('packaging_choose_type')} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Sel label={t('statiegeld_soort')} value={vtForm.statiegeld_soort} onChange={(v: string) => setVtForm(f => ({ ...f, statiegeld_soort: v }))} opts={[{ v: 'snd', l: t('statiegeld_snd') }, { v: 'fust', l: t('statiegeld_fust') }]} ph={t('statiegeld_geen')} />
              <Inp label={t('statiegeld_bedrag')} type="number" value={vtForm.statiegeld_bedrag} onChange={(v: string) => setVtForm(f => ({ ...f, statiegeld_bedrag: v }))} placeholder="0.00" />
            </div>
            <div className="border-t pt-3">
              <p className="text-xs font-medium text-gray-500 mb-2">{t('packaging_components')}</p>
              {(Array.isArray(vtForm.onderdelen) ? vtForm.onderdelen : []).length > 0 && (
                <div className="mb-3 space-y-1">
                  {(Array.isArray(vtForm.onderdelen) ? vtForm.onderdelen : []).map((o: any, i: number) => {
                    const od = onderdelen.find((d: any) => d.id === o.onderdeel_id)
                    return <div key={i} className="flex items-center gap-2 text-sm bg-gray-50 rounded px-2 py-1"><span className="flex-1">{o.aantal}× {od?.naam || '?'}</span><button onClick={() => setVtForm(f => ({ ...f, onderdelen: f.onderdelen.filter((_: any, j: number) => j !== i) }))} className="text-red-400 hover:text-red-600 text-xs">✕</button></div>
                  })}
                </div>
              )}
              {onderdelen.length === 0 ? <p className="text-sm text-gray-400">{t('onderdeel_none')}</p> : (
                <div className="flex gap-2 items-end">
                  <div className="flex-1"><Sel label={t('packaging_add_component')} value={vtOnderdeel.onderdeel_id} onChange={(v: string) => setVtOnderdeel(f => ({ ...f, onderdeel_id: v }))} opts={onderdelen.map((o: any) => ({ v: String(o.id), l: o.naam }))} ph={t('err_no_component_selected')} /></div>
                  <div className="w-24"><Inp label={t('lbl_qty_needed')} type="number" value={vtOnderdeel.aantal} onChange={(v: string) => setVtOnderdeel(f => ({ ...f, aantal: v }))} placeholder="1" /></div>
                  <Btn s="sm" onClick={() => { if (!vtOnderdeel.onderdeel_id) return; const id = Number(vtOnderdeel.onderdeel_id); setVtForm(f => ({ ...f, onderdelen: [...f.onderdelen.filter((o: any) => o.onderdeel_id !== id), { onderdeel_id: id, aantal: Number(vtOnderdeel.aantal) || 1 }] })); setVtOnderdeel({ onderdeel_id: '', aantal: '1' }) }}>{t('packaging_add_component')}</Btn>
                </div>
              )}
            </div>
            {formFoutRegel}
            <div className="flex justify-end gap-2">
              <Btn v="secondary" onClick={() => { setShowVTAdd(false); setShowVEdit(null) }}>{t('btn_cancel')}</Btn>
              <Btn onClick={saveVTAdd}>{t('btn_save')}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default IngredientenPage

import React, { useState } from 'react'
import { t, getLang } from '../i18n'
import { newId, haGetState, haCallService } from '../utils/api'
import { bfOntkoppelen } from '../utils/bfTerugschrijven'
import { bfVerschilOvernemen, bfVerschilHouden, BF_VELD_LABEL } from '../utils/bfBatchSync'
import type { BfVeld, BfOvername } from '../utils/bfBatchSync'
import { bfKoppelGevolgen, BF_RICHTING_STANDAARD } from '../utils/bfRichting'
import type { BfRichtingen } from '../utils/bfRichting'
import { bfKoppelWijziging } from '../utils/bfKoppeling'
import type { BfKandidaat } from '../utils/bfKoppeling'
import { rolMagKey } from '../utils/rollen'
import BfMelding from '../components/batch/BfMelding'
import BfKoppelVenster from '../components/batch/BfKoppelVenster'
import { toonMelding } from '../components/ui/AppMelding'
import { tod, fmtD, fmt, r3, fmtSg } from '../utils/format'
import {
  STATUSSEN, TANK_REINIGING_LABEL_KEY, VERLIES_BRONNEN, convertEenheid,
  DEFAULT_BATCH_TAKEN_ITEMS, DEFAULT_BATCH_TAKEN_GROEPEN, groepFase,
  BUILTIN_ING_TYPES, EENHEDEN,
} from '../utils/constants'
import {
  markTankVuilBijVertrek, markTankVuilBijVerwijderen, tankRestVolume, appendTankHistorie,
  carbDrukBar, barToPsi, co2GramOpgelost, co2GramTotaalVerbruik, defaultCarbVols,
  carbRangeForStyle, CARB_STYLE_OPTIONS,
  berekenVoorcalcVoorAfvulling, berekenTanktijd, sumVergistingDagen,
  tankBezetter, tankClaimCheck, laatsteTankReiniging,
  lotKostenVoorRegel, batchRegelKosten, berekenBatchKostprijs, productIdsVoorBatch,
} from '../utils/calculations'
import type { VasteKostenPost } from '../utils/calculations'
import { brouwKosten } from '../utils/brouwKosten'
import { etiketWaarden, etiketDoelStrook, fmtAbv, abvVastzetten } from '../utils/etiket'
import { websiteOordeelVoorProduct } from '../utils/etiketKaart'
import type { EtiketKaartData } from '../utils/etiketKaart'
import { verwachteAfvulDatum, volgendeStap } from '../utils/volgendeStap'
import { balkStap } from '../utils/batchActieBalk'
import type { BalkStap } from '../utils/batchActieBalk'
import { afvulControle, afvulMeldingTekst } from '../utils/afvulControle'
import type { AfvulControle } from '../utils/afvulControle'
import { logAudit, logAuditVeld } from '../utils/audit'
import { getEffectiveBrewProp } from '../utils/brewProps'
import { ingredientenVoorType } from '../utils/ingTypes'
import type { AttentieDoel } from '../utils/attentie'
import type { GaNaar, GaNaarOpties } from '../utils/route'
import { batchAankomst, batchSectieAnker, batchEtiket, lijstVerwijderBlokkade, planOverTijd } from '../utils/batchesLijst'
import type { LijstVerwijderReden } from '../utils/batchesLijst'
import { _fetchedKeys } from '../utils/api'
import LegeStaat from '../components/ui/LegeStaat'
import { registreerOntsmetting, taakReinigingStatus, taakSchoonmaakTaakId } from '../utils/ontsmetting'
import {
  vergistProjectie, huidigeStapStartMs, stapDoelDagen, stapIsGereed, dagenInStap, verpakProjectie,
  bouwBatchTijdlijn,
} from '../utils/vergisting'
import Btn from '../components/ui/Btn'
import Inp from '../components/ui/Inp'
import Sel from '../components/ui/Sel'
import Blad from '../components/ui/Blad'
import SectionHeader from '../components/ui/SectionHeader'
import BatchNotitiesSection from '../components/batch/BatchNotitiesSection'
import BrouwlogSectie from '../components/batch/BrouwlogSectie'
import { brouwlogAangevinkt } from '../utils/brouwlog'
import VernietigingSection from '../components/batch/VernietigingSection'
import FermentatieGrafiek from '../components/batch/FermentatieGrafiek'
import KernKaart from '../components/batch/KernKaart'
import { batchKerncijfers, laatsteMetingMet } from '../utils/batchKerncijfers'
import { setpointTrappen, drukSetpointTrappen, beschikbareLijnen, type GrafiekLijn } from '../utils/grafiekLijnen'
import { schemaDoel } from '../utils/tankbewaking'
import MetingLog from '../components/batch/MetingLog'
import BrouwdagWizard from '../components/batch/BrouwdagWizard'
import DryHopSection from '../components/batch/DryHopSection'
import VrijgaveSectie from '../components/batch/VrijgaveSectie'
import AfvulSessieSectie from '../components/batch/AfvulSessieSectie'
import TankReinigingForm from '../components/TankReinigingForm'
import BlokkadeKaart, { blokkadeSamenvatting } from '../components/haccp/BlokkadeKaart'
import { magAfvullen, isLegacyBatch, actueleVrijgave, maakParaaf } from '../utils/haccp'
import { IncidentBlad, IncidentKaart, IncidentLijst } from '../components/batch/Incident'
import Ccp2Blokkades from '../components/batch/Ccp2Blokkades'
import { ccp2Blokkades } from '../utils/ccp2Blokkade'
import { nieuwIncident, sluitIncident, blokkeerVoorIncident, blokkeerNieuweAfvulling, herblokkeer, deblokkeerIncident, type IncidentInvoer } from '../utils/incident'
import { traceBatch } from '../utils/trace'
import { retourSensorVoorTank } from '../utils/reinigingsmiddelen'
import type { HaccpIncident } from '../types'
import { afvulVlaggen, houdtestVoorBatch, teEtiketteren } from '../utils/houdtest'
import { bouwBatchRapport } from '../utils/batchRapport'
import { downloadBatchDossierPdf, printBatchDossier } from '../components/BatchRapportExport'
import { actieveSessie, magAfvullingRegistreren, magNaarAfvullen, abvVastgezetBlokkade, productVanLaatsteEtiketcontrole } from '../utils/afvulsessie'
import { ingredientVoorBatchRegel, afgeboekteRegels } from '../utils/batchIngredienten'
import { receptNaarBatch } from '../utils/receptNaarBatch'
import ReceptKiezer from '../components/recept/ReceptKiezer'
import { brouwPlanVoor, productKeuzeNaKies, schaalVoorPlan } from '../utils/nieuweBatch'
import { batchNummer, batchTitel, nieuwProductUitBatch, productVoorBatch, receptVoorBatch } from '../utils/productKeten'
import {
  batchKeten, besluitProduct, productBijPlannen, productenVoorBatchKeuze, productNaamBezet,
} from '../utils/batchKeten'
import type { ProductKeuzeWaarde } from '../utils/batchKeten'
import { batchEbc } from '../utils/bierKleur'
import BatchKop from '../components/batch/BatchKop'
import FaseKop from '../components/batch/FaseKop'
import MetingBlad from '../components/batch/MetingBlad'
import ActieBalk from '../components/ui/ActieBalk'
import RowActions from '../components/ui/RowActions'
import type { RowActie } from '../components/ui/RowActions'
import { useSmalScherm } from '../components/ui/useSmalScherm'
import { stapDetail, vul } from '../components/batches/batchTekst'
import KetenRegel from '../components/batch/KetenRegel'
import EtiketKaart from '../components/batch/EtiketKaart'
import { useEtiketBijwerken } from '../components/batch/EtiketBijwerken'
import AbvVastzetten from '../components/batch/AbvVastzetten'
import PlanProductKeuze from '../components/batch/PlanProductKeuze'
import ProductKiezenModal from '../components/batch/ProductKiezenModal'
import { ProductOpties } from '../components/batch/ProductOpties'
import { afvullingVerwijderBlokkade, batchVerwijderBlokkade, isFiscaleReden } from '../utils/afvullingVerwijderen'
import type { VerwijderReden } from '../utils/afvullingVerwijderen'
import {
  verpakkingVoorraad, onderdelenNaMutatie, verpakkingenNaMutatie, verpakkingGebruiktOnderdelen,
} from '../utils/verpakkingVoorraad'
import { useUndo } from '../components/ui/UndoBar'
import { useProductKoppeling } from '../components/batch/useProductKoppeling'
import { tankKeuzeOpties, tankKeuzeOptiesOpDatum } from '../components/batch/tankOpties'
import BevestigKnop from '../components/ui/BevestigKnop'
import PrimingSugarCalc from '../components/batch/PrimingSugarCalc'
import { metingWaarde, metingenMetFg } from '../utils/metingen'
import { standaardBtwPct } from '../utils/btw'
import { skuConflicten, vrijeSku } from '../utils/sku'
import Icon from '../components/ui/Icon'

// Bijhoudwerk dat de app zelf zet en dat elders al zichtbaar is; daar is een
// auditregel per wijziging alleen ruis.
const GEEN_AUDIT_VELDEN = new Set([
  'vergisting_stap_idx', 'vergisting_stap_start', 'cold_crash_laatste_stap',
  'taken_checks', 'hygiene_checks', 'brouwdag_checks', 'botteldag_checks',
])

interface BatchFlowPageProps {
  bat: any[], setBat: any,
  bi: any[], setBi: any,
  ing: any[], setIng: any,
  lots: any[], setLots: any,
  av: any[], setAv: any,
  uit: any[],
  /** Wat er nog aan een afvulling hangt en haar dus niet laat verwijderen:
   *  uitslagen (verplaatsingen), afboekingen en picks van open bestellingen
   *  (utils/afvullingVerwijderen.ts). */
  verplaatsingen?: any[],
  afboekingen?: any[],
  bestellingPicks?: any[],
  bestellingen?: any[],
  verpakkingen: any[], setVerpakkingen: any,
  onderdelen: any[], setOnderdelen: any,
  producten: any[], setProducten: any,
  productArtikelen: any[], setProductArtikelen?: any,
  artikelen: any[],
  /** Voor de SKU-controle van het snel-SKU-formulier (utils/sku.ts). */
  merchArtikelen?: any[],
  /** Standaard-BTW van een nieuw artikel (utils/btw.ts → standaardBtwPct). */
  btwInst?: any,
  btwTarieven?: Array<number | string>,
  accijnsInst: any,
  acc: any[],
  /** Inkoopfacturen: bron van de vaste brouwkosten in Gereed (brouwKosten.ts,
   *  stap `boekhouding`). Alleen tonen, nooit op de batch geschreven. */
  inkoopFacturen?: any[],
  recepten: any[],
  /** `recepten_verborgen` en `recepten_gearchiveerde_tags`: de receptkeuze
   *  (nieuwe batch, recept opnieuw toepassen) laat die recepten weg, net als
   *  de receptenpagina (utils/receptLijst.ts). */
  receptenVerborgen?: any[],
  receptenGearchiveerdeTags?: string[],
  gistMetingen: any[], setGistMetingen: any,
  carbSessies: any[], setCarbSessies: any,
  verliesRegistraties: any[], setVerliesRegistraties: any,
  dryHops: any[], setDryHops: any,
  brouwdagStappen: any[], setBrouwdagStappen: any,
  waterAddities: any[], setWaterAddities: any,
  koelLogs: any[], setKoelLogs: any,
  batchNotities: any[], setBatchNotities: any,
  batchTakenItems: any[], batchTakenGroepen: any[],
  brouwprocesInst: any,
  coldcrashInst: any,
  planningInst: any,
  haInst: any, haTankTemps: Record<string, number>,
  /** Druk per tank (bar) uit de druksensoren in Home Assistant. */
  haTankDruk?: Record<string, number>,
  tanks: any[], tankStatussen: any, setTankStatussen: any,
  tankLog: any[], setTankLog: any,
  log: any[], setLog: any,
  auditLog: any[], setAuditLog: any,
  // HACCP — kritische beheerspunten
  haccpVrijgaven: any[], setHaccpVrijgaven: any,
  afvulSessies: any[], setAfvulSessies: any,
  /** Verse serverstand van de afvulsessies vóór een lotcode wordt uitgegeven. */
  refreshAfvulSessies?: () => Promise<any>,
  haccpSluitcontroles: any[], setHaccpSluitcontroles: any,
  haccpEtiketcontroles: any[], setHaccpEtiketcontroles: any,
  /** Houdtest en vrijgave voor verkoop (`haccp_verkoopvrijgaven`). */
  verkoopVrijgaven?: any[], setVerkoopVrijgaven?: any,
  haccpAfwijkingen: any[], setHaccpAfwijkingen: any,
  haccpInst: any,
  /** "Er is iets mis": klachten en incidenten per batch (`haccp_incidenten`). */
  haccpIncidenten?: HaccpIncident[], setHaccpIncidenten?: any,
  /** De klanten: voor de afnemers (met telefoon en mail) bij een incident. */
  klanten?: any[],
  /** Is er een Claude-sleutel? Dan leest de AI de etiketfoto bij CCP 3 na. */
  heeftClaude?: boolean,
  /** De reinigingsmiddelen (utils/reinigingsmiddelen.ts) voor de gisttank. */
  reinigingsmiddelen?: any[],
  // HACCP-schoonmaakschema: nodig om een reinigingsvinkje op de batch ook als
  // uitvoering op de bijbehorende schoonmaaktaak te loggen.
  schoonmaakTaken?: any[], schoonmaakLog?: any[], setSchoonmaakLog?: any,
  capa: any[], setCapa: any,
  // Briefhoofd van het batchdossier (zelfde bron als pakbon en factuur).
  breweryDetails?: any,
  appName?: string,
  factuurLogo?: string | null,
  logo?: string | null,
  whoami: {gebruiker?: string, rol?: string} | null,
  setPage: (p: string) => void,
  /** Navigatie van de schil (App.tsx): ketenlinks naar recept, product, … */
  gaNaar?: GaNaar,
  /** De batch uit de route (`#/productie/batches/<id>`). De lijst is BatchesPage. */
  openBatchId?: number | null,
  /** Een batch openen of sluiten = de route wijzigen (een history-entry). */
  onOpenBatch?: (id: number | null, opties?: GaNaarOpties) => void,
  ccpMetingen?: any[], setCcpMetingen?: any,
  /** Waar de batch opent (de volgende stap uit de lijst Batches of een
      attentiepost): `tab` = de fase (een status), `filter` = de stap in die
      fase (utils/batchesLijst.ts → stapNaarBatchDoel/batchAankomst).
      Eenmalig signaal — de pagina consumeert en wist het via onNavDoelConsumed. */
  navDoel?: AttentieDoel | null,
  onNavDoelConsumed?: () => void,
  /** Brewfather staat aan en batches koppelen heeft zin: ⋯ → Koppel aan Brewfather (utils/bfKoppeling.ts). */
  bfAan?: boolean,
  /** Wat de app per onderdeel met Brewfather doet (utils/bfRichting.ts). */
  bfRichting?: BfRichtingen,
  /** De Brewfather-batches van de laatste sync (App.tsx); null = nog niet opgehaald. */
  bfBatchLijst?: any[] | null,
  vernieuwBfBatches?: () => Promise<{ok: boolean, fout?: string}>,
  /** De brouwlog op de webshop (utils/brouwlog.ts): `aan` = de functie staat
   *  aan, `zichtbaar` = er is een webshop gekoppeld (anders geen blok, tenzij
   *  de batch al iets voor de brouwlog heeft). */
  brouwlog?: { aan: boolean; zichtbaar: boolean },
}

interface ChecklistItem {
  key: string
  label: string
  done: boolean
  detail?: string
}

// Inline-invulveld dat lokaal bewerkt wordt en pas bij verlaten (onBlur) of
// Enter wordt opgeslagen — zo wordt de server niet bij elke toetsaanslag
// aangeroepen, maar blijft het overzicht (checklist) wel live bijwerken.
// Ongewijzigde waarden worden niet gecommit (geen overbodige writes).
const FlowVeld: React.FC<{
  label: string
  value: any
  onCommit: (v: string) => void
  step?: string
  placeholder?: string
  disabled?: boolean
  verwacht?: string | null
}> = ({ label, value, onCommit, step, placeholder, disabled, verwacht }) => {
  const ext = value != null && value !== '' ? String(value) : ''
  const [v, setV] = React.useState<string>(ext)
  React.useEffect(() => { setV(ext) }, [ext])
  const commit = () => { if (v.trim() !== ext.trim()) onCommit(v) }
  // Zolang het veld leeg is tonen we de verwachte (doel)waarde als placeholder —
  // deze is expliciet géén meting en moet door de gebruiker zelf ingevuld worden.
  const ph = verwacht != null && verwacht !== '' ? verwacht : placeholder
  return (
    <div>
      <label className="block text-xs font-semibold text-gray-500 mb-1">{label}</label>
      <input aria-label={label}
        type="number"
        value={v}
        step={step}
        placeholder={ph}
        disabled={disabled}
        onChange={e => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        className={`w-full border border-gray-200 rounded-lg px-3 py-2 text-sm t-input outline-none transition-all duration-150 shadow-sm placeholder-gray-300 ${disabled ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : 'bg-white'}`}
      />
      {verwacht != null && verwacht !== '' && ext === '' && (
        <div className="text-xs text-gray-400 mt-1">{t('flow_verwacht_hint').replace('{v}', verwacht)}</div>
      )}
    </div>
  )
}

// Eén inklapbaar "stap"-blok binnen een fase: de checklist-status én de velden/
// acties om die stap af te ronden zitten in hetzelfde blok. Afgeronde stappen
// klappen standaard dicht (open = !done) zodat je niet te veel tegelijk ziet.
const FlowStap: React.FC<{
  title: React.ReactNode
  done?: boolean
  optional?: boolean
  detail?: React.ReactNode
  open: boolean
  onToggle: () => void
  children: React.ReactNode
  /* Extra klassen op de buitenste kaart (escape hatch voor bijzondere
     plaatsing binnen een fase-indeling). */
  className?: string
  /** DOM-id: hier landt een volgende stap uit de lijst Batches (batchSectieAnker). */
  anker?: string
}> = ({ title, done, optional, detail, open, onToggle, children, className, anker }) => (
  <div id={anker} className={`border border-gray-200 rounded-lg overflow-hidden scroll-mt-24${className ? ` ${className}` : ''}`}>
    <button type="button" onClick={onToggle}
      className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50 transition-colors">
      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
        done ? 'bg-green-100 text-green-700 ring-1 ring-green-200'
             : optional ? 'bg-gray-100 text-gray-400'
             : 'bg-orange-100 text-orange-600 ring-1 ring-orange-200'}`}>
        {done ? '✓' : optional ? '·' : '○'}
      </span>
      <span className="text-sm font-semibold text-gray-700 flex-1 min-w-0">{title}</span>
      {detail != null && detail !== '' && <span className="text-xs text-gray-600 flex-shrink-0">{detail}</span>}
      <span aria-hidden="true" className={`text-gray-500 text-xs flex-shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}>▶</span>
    </button>
    {open && <div className="px-3 pb-3 pt-1 border-t border-gray-100 space-y-3">{children}</div>}
  </div>
)

// Bewerkbare batchvelden per fase. De checklist hierboven leest dezelfde velden,
// dus invullen vinkt de bijbehorende controle automatisch af.
// De Brouwen-velden (OG, liters, pH's) leven sinds de chronologische brouwdag-
// flow in de stappenlijst van de BrouwdagWizard — niet meer hier.
const FASE_VELDEN: Record<string, { key: string, labelKey: string, step: string, ph: string }[]> = {
  Vergisten: [
    { key: 'FG', labelKey: 'batch_info_fg', step: '0.001', ph: '1.012' },
  ],
  // De ABV staat hier niet meer: die zet je vast in de regel "Alcohol voor
  // accijns en THT" (AbvVastzetten), de enige plek waar hij wordt vastgelegd.
  Conditioneren: [
    { key: 'product_ph', labelKey: 'batch_info_product_ph', step: '0.01', ph: '4.30' },
  ],
}

// Legacy-status 'Verpakt' telt als 'Afgevuld' in de flow
const faseIndex = (status: string): number => {
  const s = status === 'Verpakt' ? 'Afgevuld' : status
  const i = STATUSSEN.indexOf(s)
  return i < 0 ? 0 : i
}

// ── Tanktemperatuur: HA-sensor lezen + climate-entity sturen ────────────────
// Toont gemeten temperatuur (sensor), doeltemperatuur (vergistingsschema), het
// huidige setpoint én de stand (hvac-modus) van de gekoppelde climate-entity.
// Setpoint sturen, aan/uit zetten en de modus kiezen kan direct vanaf hier —
// climate.set_temperature/turn_on/turn_off/set_hvac_mode staan op de
// server-whitelist.
const HVAC_LABEL_KEY: Record<string, string> = {
  off: 'hvac_off', heat: 'hvac_heat', cool: 'hvac_cool', auto: 'hvac_auto',
}
const hvacLabel = (mode: string): string =>
  HVAC_LABEL_KEY[mode] ? t(HVAC_LABEL_KEY[mode]) : mode

const TempControl: React.FC<{
  tank: string | null | undefined
  haInst: any
  haTankTemps: Record<string, number>
  doelTemp: number | null
  doelLabel: string
}> = ({ tank, haInst, haTankTemps, doelTemp, doelLabel }) => {
  const climatesAan = !!haInst?.enabled && !!haInst?.climates_enabled
  const climate = climatesAan && tank
    ? (haInst?.climates || []).find((c: any) => c.tank === tank)
    : null
  const gemetenRaw = tank != null ? haTankTemps?.[tank] : undefined
  const gemeten = typeof gemetenRaw === 'number' && !isNaN(gemetenRaw) ? gemetenRaw : null

  const [setpoint, setSetpoint] = useState<string>('')
  const [huidig, setHuidig] = useState<number | null>(null)
  const [hvac, setHvac] = useState<string | null>(null)
  const [hvacModes, setHvacModes] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const refresh = React.useCallback(async () => {
    if (!climate?.entity) return
    try {
      const st = await haGetState(climate.entity)
      const sp = st?.attributes?.temperature
      if (typeof sp === 'number' && !isNaN(sp)) setHuidig(sp)
      if (typeof st?.state === 'string' && st.state) setHvac(st.state)
      if (Array.isArray(st?.attributes?.hvac_modes)) setHvacModes(st.attributes.hvac_modes.filter((m: any) => typeof m === 'string'))
    } catch { /* stil — sensor kan tijdelijk weg zijn */ }
  }, [climate?.entity])

  React.useEffect(() => {
    if (!climate?.entity) return
    refresh()
    const id = setInterval(refresh, 60 * 1000)
    return () => clearInterval(id)
  }, [climate?.entity, refresh])

  const stuur = async (temp: number) => {
    if (!climate?.entity || isNaN(temp)) return
    setBusy(true)
    try {
      await haCallService('climate', 'set_temperature', { entity_id: climate.entity, temperature: temp })
      setMsg(t('flow_temp_gestuurd').replace('{t}', String(temp)))
      refresh()
    } catch (e: any) {
      setMsg(`⚠ ${e.message}`)
    }
    setBusy(false)
    setTimeout(() => setMsg(''), 4000)
  }

  // Aan/uit/modus van de climate-entity. Na de call even wachten met verversen:
  // HA heeft een moment nodig om de nieuwe stand terug te melden.
  const stuurStand = async (service: 'turn_on' | 'turn_off' | 'set_hvac_mode', data: any = {}) => {
    if (!climate?.entity) return
    setBusy(true)
    try {
      await haCallService('climate', service, { entity_id: climate.entity, ...data })
      setMsg(t('flow_temp_stand_gestuurd'))
      setTimeout(refresh, 800)
    } catch (e: any) {
      setMsg(`⚠ ${e.message}`)
    }
    setBusy(false)
    setTimeout(() => setMsg(''), 4000)
  }

  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <div className="text-xs font-semibold text-gray-500 mb-2">{t('flow_temp_titel')}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <div>
          <div className="text-xs text-gray-500">{t('flow_temp_gemeten')}</div>
          <div className="text-lg font-bold text-gray-800">{gemeten != null ? `${gemeten.toFixed(1)}°C` : '—'}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">{doelLabel}</div>
          <div className="text-lg font-bold" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>{doelTemp != null ? `${doelTemp}°C` : '—'}</div>
        </div>
        {climate && (
          <>
            <div>
              <div className="text-xs text-gray-500">{t('flow_temp_huidig')}</div>
              <div className="text-lg font-bold text-gray-800">{huidig != null ? `${huidig.toFixed(1)}°C` : '—'}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500">{t('flow_temp_setpoint')}</div>
              <div className="flex items-center gap-1.5">
                <input type="number" step="0.5" value={setpoint}
                  onChange={e => setSetpoint(e.target.value)}
                  placeholder={doelTemp != null ? String(doelTemp) : '18'}
                  className="w-16 border border-gray-200 rounded px-2 py-1 text-sm t-input" />
                <Btn s="sm" disabled={busy || setpoint === ''} onClick={() => stuur(Number(setpoint))}>
                  {t('flow_temp_stuur')}
                </Btn>
              </div>
            </div>
          </>
        )}
      </div>
      {climate && (
        <div className="mt-2 flex items-center gap-2 flex-wrap">
          {/* Huidige stand van de thermostaat + aan/uit + modus-keuze */}
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            hvac && hvac !== 'off' ? 'bg-green-100 text-green-700 ring-1 ring-green-200' : 'bg-gray-100 text-gray-500'}`}>
            {hvac ? hvacLabel(hvac) : '—'}
          </span>
          {hvac === 'off' ? (
            <Btn v="green" s="sm" disabled={busy} onClick={() => stuurStand('turn_on')}>{t('flow_temp_aan')}</Btn>
          ) : (
            <Btn v="secondary" s="sm" disabled={busy} onClick={() => stuurStand('turn_off')}>{t('flow_temp_uit')}</Btn>
          )}
          {hvacModes.length > 1 && (
            <select value={hvac || ''}
              onChange={e => { if (e.target.value) stuurStand('set_hvac_mode', { hvac_mode: e.target.value }) }}
              disabled={busy}
              className="border border-gray-200 rounded px-1.5 py-1 text-xs t-input">
              {!hvac && <option value="">{t('flow_temp_modus')}</option>}
              {hvacModes.map(m => <option key={m} value={m}>{hvacLabel(m)}</option>)}
            </select>
          )}
          {doelTemp != null && (
            <Btn v="secondary" s="sm" disabled={busy} onClick={() => stuur(doelTemp)}>
              {t('flow_temp_doel_btn').replace('{t}', String(doelTemp))}
            </Btn>
          )}
        </div>
      )}
      {msg && <div className="text-xs mt-2" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>{msg}</div>}
      {!climatesAan && (
        <div className="text-xs text-gray-400 mt-2">{t('flow_temp_geen_ha')}</div>
      )}
      {climatesAan && !climate && (
        <div className="text-xs text-gray-400 mt-2">{t('flow_temp_geen_climate')}</div>
      )}
    </div>
  )
}

const BatchFlowPage: React.FC<BatchFlowPageProps> = ({
  bat, setBat, bi, setBi, ing, setIng, lots, setLots, av, setAv, uit,
  verplaatsingen = [], afboekingen = [], bestellingPicks = [], bestellingen = [],
  verpakkingen, setVerpakkingen, onderdelen, setOnderdelen,
  producten, setProducten, productArtikelen, setProductArtikelen, artikelen,
  merchArtikelen = [], btwInst, btwTarieven,
  accijnsInst, acc, inkoopFacturen = [],
  recepten, receptenVerborgen = [], receptenGearchiveerdeTags = [], gistMetingen, setGistMetingen, carbSessies, setCarbSessies,
  verliesRegistraties, setVerliesRegistraties, dryHops, setDryHops,
  brouwdagStappen, setBrouwdagStappen, waterAddities, setWaterAddities,
  koelLogs, setKoelLogs, batchNotities, setBatchNotities,
  batchTakenItems, batchTakenGroepen, brouwprocesInst, coldcrashInst, planningInst, haInst, haTankTemps, haTankDruk,
  tanks, tankStatussen, setTankStatussen, tankLog, setTankLog,
  log, setLog, auditLog, setAuditLog,
  haccpVrijgaven, setHaccpVrijgaven, afvulSessies, setAfvulSessies, refreshAfvulSessies,
  haccpSluitcontroles, setHaccpSluitcontroles,
  haccpEtiketcontroles, setHaccpEtiketcontroles,
  verkoopVrijgaven = [], setVerkoopVrijgaven,
  haccpAfwijkingen, setHaccpAfwijkingen, haccpInst, heeftClaude = false,
  haccpIncidenten = [], setHaccpIncidenten, klanten = [], reinigingsmiddelen = [],
  schoonmaakTaken = [], schoonmaakLog = [], setSchoonmaakLog = () => {},
  capa, setCapa, whoami,
  breweryDetails, appName = '', factuurLogo, logo,
  setPage, gaNaar, openBatchId, onOpenBatch,
  ccpMetingen, setCcpMetingen,
  navDoel = null, onNavDoelConsumed = () => {},
  bfAan = false, bfRichting = BF_RICHTING_STANDAARD, bfBatchLijst = null, vernieuwBfBatches,
  brouwlog = { aan: false, zichtbaar: false },
}) => {
  // De geopende batch. De route is de bron (App.tsx, `#/productie/batches/<id>`):
  // `setSel` opent of sluit een batch via onOpenBatch — een history-entry, dus
  // de terugknop van het toestel en een gedeelde link werken — en de route komt
  // via openBatchId terug (effect hieronder).
  const [sel, setSelIntern] = useState<number | null>(openBatchId ?? null)
  const setSel = (id: number | null, opties?: GaNaarOpties) => {
    setSelIntern(id)
    if (onOpenBatch && id !== (openBatchId ?? null)) onOpenBatch(id, opties)
  }
  // Terugweg van vijf seconden voor destructieve acties (UndoBar in App.tsx).
  const undo = useUndo()
  // "Etiket bijwerken" en "Naar webshop" op de etiketkaart (één dialoog, App.tsx).
  const etiketDienst = useEtiketBijwerken()
  // Aankomen op een bepaalde plek: de fase (`tab`) en de stap (`filter`) uit
  // het signaal. Dat kan ook komen terwijl deze pagina al open staat — een
  // attentiepost voor een andere batch wisselt de batch zonder remount — dus
  // het volgt het signaal, niet alleen de eerste render. Het effect bij
  // openBatchId past het toe zodra de batch er is; staat dezelfde batch al
  // open, dan meteen (pasAankomstToe).
  const aankomstRef = React.useRef<{fase?: string, sectie?: string} | null>(null)
  React.useEffect(() => {
    if (!navDoel) return
    if (navDoel.tab || navDoel.filter) aankomstRef.current = {fase: navDoel.tab, sectie: navDoel.filter}
    onNavDoelConsumed()
    if (openBatchId != null && fasenVoorRef.current === openBatchId) pasAankomstToe(openBatchId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navDoel])
  const [openFasen, setOpenFasen] = useState<number[]>([])
  // Handmatig open/dicht-geklapte stappen. Zolang een stap hier niet in staat,
  // volgt hij de default (open = niet-afgerond).
  const [openStappen, setOpenStappen] = useState<Record<string, boolean>>({})
  // Zelden nodig, dus niet standaard in beeld: verlies registreren, de tank
  // verplaatsen en afgekeurd bier vernietigen. Ze komen erbij via het ⋯-menu
  // van de batch (of staan er al als er iets geregistreerd is). Per batch:
  // `<batch-id>:<wat>`.
  const [extraStappen, setExtraStappen] = useState<string[]>([])
  const [notitiesOpen, setNotitiesOpen] = useState(false)
  const [brouwlogOpen, setBrouwlogOpen] = useState(false)
  // Inklapbaar batch-gegevens-bewerkblok (naam/stijl/liters/product/gn-code),
  // het logboek en de recept-opnieuw-picker in de detail — overgenomen van de
  // oude Batches-pagina.
  const [gegevensOpen, setGegevensOpen] = useState(false)
  const [logIngeklapt, setLogIngeklapt] = useState(true)
  const [receptPickerOpen, setReceptPickerOpen] = useState(false)
  // Eerst een recept kiezen (de ReceptKiezer: Jouw producten, andere recepten
  // in gebruik, het archief via zoeken, versies als keuze bij het recept), dan
  // bevestigen in de knop (geen confirm()): wat er vervangen wordt staat erbij.
  // `pickerKeuze` = het receptrecord (een versie-id als er een versie gekozen is).
  const [pickerKeuze, setPickerKeuze] = useState<string | null>(null)
  // Het product bij het nieuwe recept (utils/batchKeten.ts → productBijPlannen):
  // een batch zonder product krijgt dat van het recept, met een keuze bij meer
  // of geen kandidaten. Leeg = het voorstel volgen.
  const [pickerProduct, setPickerProduct] = useState<ProductKeuzeWaarde | null>(null)
  const [pickerFout, setPickerFout] = useState<string | null>(null)
  const kiesPickerRecept = (id: string | null) => { setPickerKeuze(id); setPickerProduct(null); setPickerFout(null) }
  const openReceptPicker = () => { kiesPickerRecept(null); setReceptPickerOpen(true) }
  // "Product kiezen" vanuit de ketenregel van een batch zonder product.
  const [productKiezenOpen, setProductKiezenOpen] = useState(false)
  const [incidentBladOpen, setIncidentBladOpen] = useState(false)
  // Melding in de kop: waarom verwijderen niet kan, of dat het dossier mislukte
  // (in plaats van een alert()).
  const [kopMelding, setKopMelding] = useState<string | null>(null)
  const [bfKoppelOpen, setBfKoppelOpen] = useState(false)
  // Waarom een fase-overgang niet doorging (onderaan de fasekaart, in plaats
  // van een alert()).
  const [faseMelding, setFaseMelding] = useState<string | null>(null)
  // Het labveld bij "Alcohol voor accijns en THT", ook te openen vanuit het
  // ⋯-menu van de etiketkaart ("ABV handmatig (lab)").
  const [abvLabOpen, setAbvLabOpen] = useState(false)
  // Het batchdossier renderen duurt even (html2canvas + jsPDF); de knop zegt
  // dat en blokkeert een tweede klik.
  const [dossierBezig, setDossierBezig] = useState(false)
  const [mForm, setMForm] = useState({sg: '', temp: '', ph: ''})
  // Het metingenlog onder de grafiek staat standaard open: een verkeerd
  // ingevoerde meting moet je meteen terugzien én kunnen verwijderen. Na een
  // nieuwe meting gaat het log altijd open, ook als je het had dichtgeklapt.
  const [metingLogOpen, setMetingLogOpen] = useState(true)
  // Verliesregistratie (per fase hetzelfde formulier)
  const [verliesForm, setVerliesForm] = useState<any>({datum: tod(), bron: 'monster', liter: '', notitie: ''})
  // Carbonatie
  const emptyCarb = {methode: 'stone', doel_co2_vol: '', tank_temp_c: '', verlies_factor: '25'}
  const [carbForm, setCarbForm] = useState<any>(emptyCarb)
  const emptyCarbComplete = {werkelijke_druk_bar: '', verbruikt_co2_gram: '', gemeten_co2_vol: '', opmerking: ''}
  const [carbComplete, setCarbComplete] = useState<any>(emptyCarbComplete)
  // Lokale stijl-override voor de carbonatie-richtlijn (zoals BatchesPage): als de
  // batch geen (matchende) stijl heeft kan de gebruiker er hier eentje kiezen om
  // alsnog een CO₂-bereik te zien. Reset bij wisselen van batch.
  const [carbStyleOverride, setCarbStyleOverride] = useState<string>('')
  React.useEffect(() => { setCarbStyleOverride('') }, [sel])
  const [carbHistIngeklapt, setCarbHistIngeklapt] = useState(true)
  // Afvullen
  const emptyAvF = {product_id: '', verpakking_id: '', verpakking_type: '', inhoud_per_eenheid: '', hoeveelheid: '', datum: tod(), tht: '', gn_code: ''}
  const [avF, setAvF] = useState<any>(emptyAvF)
  // Er kunnen meerdere afvulsessies tegelijk openstaan (één per verpakkings-
  // type); dit is de sessie waarin nu geregistreerd wordt. Null = de eerst
  // lopende sessie.
  const [actieveSessieId, setActieveSessieId] = useState<number | null>(null)
  // Waarom een afvulling niet geregistreerd werd (in plaats van een alert()).
  const [afvulMelding, setAfvulMelding] = useState<string | null>(null)
  const [nieuwProductNaam, setNieuwProductNaam] = useState('')
  const [toonNieuwProduct, setToonNieuwProduct] = useState(false)
  // Waarom een nieuw product in het afvulformulier niet kon (dubbele naam).
  const [nieuwProductFout, setNieuwProductFout] = useState<string | null>(null)
  // SKU-toevoegen-formulier bij een afvulling (productArtikelen), overgenomen
  // van de Batches-pagina.
  const [avSkuForm, setAvSkuForm] = useState<any>(null)
  // Tankverplaatsing
  const [moveTankTarget, setMoveTankTarget] = useState('')
  // Rij-id van de batch-ingredient waarvan de koppel-picker openstaat (afboek-tabel).
  const [koppelRow, setKoppelRow] = useState<number | null>(null)
  // Terugkoppeling na een reinigingsvinkje: wát er is vastgelegd (tankstatus,
  // reinigingslogboek, schoonmaaktaken) of waarom niet.
  const [reinigingMsg, setReinigingMsg] = useState<{soort: 'ok' | 'info' | 'warn', tekst: string} | null>(null)
  // Handmatig een ingredient aan de brouwdag toevoegen (naast het recept).
  const emptyIForm = {ingredient_id: '', ingredient_naam: '', ingredient_type: 'Mout', hoeveelheid: '', eenheid: 'kg'}
  const [iForm, setIForm] = useState<any>(emptyIForm)
  const [ingFormOpen, setIngFormOpen] = useState(false)
  // Waarom een handeling niet doorging staat in de pagina, bij de knop — geen
  // alert(): een ingrediënt toevoegen, een regel afboeken, de tank verplaatsen,
  // een carbonatiesessie starten, een afvulling verwijderen.
  const [ingFout, setIngFout] = useState<string | null>(null)
  const [afboekFout, setAfboekFout] = useState<{id: number, tekst: string} | null>(null)
  const [tankMoveFout, setTankMoveFout] = useState<string | null>(null)
  const [carbFout, setCarbFout] = useState<string | null>(null)
  const [avLijstFout, setAvLijstFout] = useState<string | null>(null)
  // De ActieBalk onderin (telefoon) kan het meetblad van deze batch openen.
  const [metingBladOpen, setMetingBladOpen] = useState(false)
  const telefoon = useSmalScherm()

  // Open een batch: standaard alleen de actieve fase opengeklapt.
  // `fasenVoorRef` = voor welke batch de fasen al zijn klaargezet.
  const fasenVoorRef = React.useRef<number | null>(null)
  const openBatch = (id: number) => {
    const b = bat.find((x: any) => x.id === id)
    fasenVoorRef.current = b ? id : null
    setSel(id)
    setOpenFasen(b ? [faseIndex(b.status)] : [0])
    setOpenStappen({})
    setNotitiesOpen(false)
    setMoveTankTarget('')
    setAvF(emptyAvF)
    setActieveSessieId(null)
    // Wat bij de vorige batch half was ingevuld (meting, verlies, carbonatie,
    // ingrediënt, SKU) hoort niet bij deze. Sinds een batch altijd deze ene
    // pagina is (geen paneel per batch meer), kan een batch rechtstreeks op
    // een andere volgen — via de "Nu actief"-strook of de terugknop. De
    // secties zelf (CCP 1, afvulsessie, brouwdag) beginnen opnieuw via de key
    // op de detailweergave hieronder.
    setMForm({sg: '', temp: '', ph: ''})
    setVerliesForm({datum: tod(), bron: 'monster', liter: '', notitie: ''})
    setCarbForm(emptyCarb)
    setCarbComplete(emptyCarbComplete)
    setIForm(emptyIForm)
    setIngFormOpen(false)
    setAvSkuForm(null)
    setKoppelRow(null)
    setReinigingMsg(null)
    setNieuwProductNaam('')
    setToonNieuwProduct(false)
    setNieuwProductFout(null)
    setReceptPickerOpen(false)
    setProductKiezenOpen(false)
    setKopMelding(null)
    setFaseMelding(null)
    setAfvulMelding(null)
    setAbvLabOpen(false)
    setGegevensOpen(false)
    setIngFout(null)
    setAfboekFout(null)
    setTankMoveFout(null)
    setCarbFout(null)
    setAvLijstFout(null)
    setMetingBladOpen(false)
    // Een andere batch begint bovenaan, bij zijn kop en ketenregel — niet op
    // de hoogte waar je in de lijst (of het formulier) stond.
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0)
  }
  // De route volgen: een batch via een tankkaart, de 'stap gereed'-banner, een
  // link of de terugknop opent direct op zijn actieve fase. Een koud geopende
  // link (lege cache, herlaad) kent de batch nog niet: dan volgt de actuele
  // fase zodra de batch geladen is, in plaats van te blijven hangen op fase 1.
  // Kwam je met een plek (de volgende stap in de lijst Batches, een
  // attentiepost), dan gaat die fase open, met de stapkaart open, en scrolt
  // de pagina ernaartoe (utils/batchesLijst.ts → batchAankomst).
  const openBatchGeladen = openBatchId != null && (bat || []).some((x: any) => x.id === openBatchId)
  const pasAankomstToe = (id: number) => {
    const a = aankomstRef.current
    aankomstRef.current = null
    const b = (bat || []).find((x: any) => x.id === id)
    const plek = a && b ? batchAankomst(b.status, a.fase, a.sectie) : null
    if (!plek) return
    setOpenFasen([plek.faseIdx])
    if (plek.stap) setOpenStappen({[`${plek.faseIdx}:${plek.stap}`]: true})
    const anker = plek.anker
    if (anker && typeof document !== 'undefined') {
      setTimeout(() => document.getElementById(anker)?.scrollIntoView({behavior: 'smooth', block: 'start'}), 150)
    }
  }
  React.useEffect(() => {
    if (openBatchId == null) { fasenVoorRef.current = null; setSelIntern(null); return }
    if (!openBatchGeladen) { setSelIntern(openBatchId); return }
    if (fasenVoorRef.current === openBatchId) { setSelIntern(openBatchId); return }
    openBatch(openBatchId)
    pasAankomstToe(openBatchId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openBatchId, openBatchGeladen])
  // Eén fase tegelijk: een stap in de tijdlijn selecteren deselecteert de
  // vorige; nogmaals klikken klapt de geselecteerde fase weer dicht.
  const toggleFase = (i: number) =>
    setOpenFasen(prev => prev.includes(i) ? [] : [i])
  // Stap open/dicht: default = open zolang niet-afgerond; klikken zet expliciet.
  const stapOpen = (id: string, done: boolean) => id in openStappen ? openStappen[id] : !done
  const toggleStap = (id: string, done: boolean) =>
    setOpenStappen(prev => ({ ...prev, [id]: !(id in prev ? prev[id] : !done) }))

  // Fasenamen in de flow zijn actiegericht: "Afvullen" en "Gereed" i.p.v. de
  // toestandslabels "Afgevuld"/"Gesloten" die elders in de app gelden.
  const STATUS_LABELS: Record<string, string> = {
    Gepland: t('status_planning'), Brouwen: t('status_brewing'), Vergisten: t('status_fermenting'),
    Conditioneren: t('status_conditioning'), Afgevuld: t('flow_fase_afvullen'), Verpakt: t('flow_fase_afvullen'),
    Gesloten: t('flow_fase_gereed'),
  }

  const selB = bat.find((b: any) => b.id === sel) || null
  const huidigeFase = selB ? faseIndex(selB.status) : 0

  // De actieve afvulsessie bepaalt de verpakking: één sessie = één verpakkings-
  // type, want de sluitcontrole (omkeerproef, rolinstelling) hoort bij dat ene
  // type. Het formulier volgt de sessie dus in plaats van hem opnieuw te
  // vragen — net als bij de THT. Wil je twee verpakkingen tegelijk afvullen,
  // dan lopen er twee sessies naast elkaar en wisselt deze keuze ertussen.
  const openAvSessie = selB ? actieveSessie(afvulSessies || [], selB.id, actieveSessieId) : null
  React.useEffect(() => {
    if (!openAvSessie?.verpakking_id) return
    const vp = (verpakkingen || []).find((v: any) => v.id === Number(openAvSessie.verpakking_id))
    if (!vp) return
    setAvF((f: any) => Number(f.verpakking_id) === vp.id ? f : ({
      ...f, verpakking_id: String(vp.id), verpakking_type: vp.naam || '',
      inhoud_per_eenheid: vp.inhoud_liter || '',
    }))
  }, [openAvSessie?.id, openAvSessie?.verpakking_id, verpakkingen])
  // Het product van het afvulformulier begint bij de etiketcontrole (CCP 3)
  // van de sessie — afvullen mag alleen voor het product waarvan het etiket is
  // gecontroleerd — en anders bij het product van de batch (`product_id`; een
  // oude batch zonder koppeling: het product van zijn afvullingen, zie
  // productVoorBatch). Een eigen keuze van de gebruiker blijft staan; een
  // waarde die alleen voorgevuld was, volgt een nieuwe etiketcontrole.
  const etiketProduct = openAvSessie
    ? productVanLaatsteEtiketcontrole(haccpEtiketcontroles || [], openAvSessie.id) : null
  const batchProduct = selB ? productVoorBatch(selB, { afvullingen: av, producten }).productId : null
  const startProduct = etiketProduct || batchProduct || null
  const avProductAuto = React.useRef('')
  React.useEffect(() => {
    if (!startProduct) return
    const vorige = avProductAuto.current
    avProductAuto.current = String(startProduct)
    setAvF((f: any) => {
      const huidig = f.product_id == null ? '' : String(f.product_id)
      if (huidig && huidig !== vorige) return f
      return huidig === String(startProduct) ? f : ({...f, product_id: startProduct})
    })
  }, [sel, openAvSessie?.id, startProduct])

  // De titel van een batch, overal gelijk (utils/productKeten.ts → batchTitel):
  // productnaam wint (met het recept klein eronder), anders de receptnaam,
  // anders de eigen batchnaam. `label` = "Kadeblond #2609".
  const titelVan = (b: any) => batchTitel(b, { producten, recepten }, t('lbl_naamloos'))

  // ── Gedeelde helpers ───────────────────────────────────────────────────────
  const addLog = (entry: any) => setLog((prev: any[]) => [...(prev || []), {id: newId(prev || []), datum: tod(), ...entry}])

  // De tankkeuze op de brouwdag en bij het plannen (components/batch/tankOpties.ts):
  // een tank met bier erin is niet te kiezen, een gereserveerde wel (met een
  // waarschuwing). `behalveId` = de batch waarvoor gekozen wordt.
  const tankOptiesVoor = (behalveId: number | null) =>
    tankKeuzeOpties(tanks, bat, tankStatussen, behalveId, (b: any) => titelVan(b).label)
  // In Gepland telt de tank op de brouwdatum: dezelfde regel als het blad
  // "Wat brouw je?" (bezet op die datum of een lagertank = niet te kiezen).
  const tankOptiesOpDatum = (b: any) =>
    tankKeuzeOptiesOpDatum(tanks, bat, tankStatussen, b, (x: any) => titelVan(x).label,
      { vandaag: tod(), conditionerenDagen: Number(planningInst?.conditioneren_dagen ?? 14) })

  // Het product van een batch uit een recept: één kandidaat = automatisch met
  // een terugweg, anders de keuze; een nieuw product erft naam, stijl en
  // recept (components/batch/useProductKoppeling.ts — gedeeld met het
  // plannen van een nieuwe batch op Batches).
  const { besluitFoutTekst, nieuwProductRecord, voegProductToe, meldAutomatischeKoppeling } =
    useProductKoppeling({ producten, setProducten, recepten, bat, setBat, auditLog, setAuditLog })

  // Het recept van de batch: de gekozen versie (`recept_versie_id`) als die er
  // is, anders het hoofdrecept (utils/productKeten.ts → receptVoorBatch).
  const batchRecept: any = receptVoorBatch(selB, recepten || [])

  const takenItems = (batchTakenItems?.length ? batchTakenItems : DEFAULT_BATCH_TAKEN_ITEMS)
    .filter((it: any) => it.actief !== false)
  const takenGroepen = batchTakenGroepen?.length ? batchTakenGroepen : DEFAULT_BATCH_TAKEN_GROEPEN
  const taakLabel = (it: any) => it?.labelKey ? t(it.labelKey) : (it?.label || '')
  // Groepen per flow-fase: via het `fase`-veld op de groep (met legacy-fallback
  // op groep-ID voor oudere data — zie groepFase in constants).
  const groepenVoorFase = (fase: string) => takenGroepen
    .filter((g: any) => groepFase(g) === fase)
    .sort((a: any, b: any) => (a.volgorde || 0) - (b.volgorde || 0))
  const takenVoorFase = (fase: string) => {
    const groepIds = groepenVoorFase(fase).map((g: any) => g.id)
    return takenItems.filter((it: any) => it.type === 'check' && groepIds.includes(it.group_id))
  }
  const toggleCheck = (itemId: any) => {
    if (!selB) return
    const checks = selB.taken_checks || {}
    const aan = !checks[itemId]
    setBat((prev: any[]) => prev.map((b: any) => b.id === selB.id ? {...b, taken_checks: {...checks, [itemId]: aan}} : b))
    const item = takenItems.find((i: any) => i.id === itemId)
    const groep = item?.group_id ? takenGroepen.find((g: any) => g.id === item.group_id) : null
    const label = groep ? `${groep.naam} — ${taakLabel(item)}` : taakLabel(item) || `item ${itemId}`
    addLog({type: 'hygiene', batch_id: selB.id, referentie: `${aan ? '✓ Afgevinkt' : '✗ Ongedaan'}: ${label}`})
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', omschrijving: `Taken ${aan ? 'afgevinkt' : 'ongedaan'}: ${label}`})
    if (aan) registreerReinigingVoorTaak(item)
  }

  // Een reinigingsvinkje op de batch legt de reiniging/ontsmetting ook vast
  // waar het bewijs hoort te staan: de reinigingsstatus van de tank, het
  // tankreinigingslogboek en de bijbehorende HACCP-schoonmaaktaken. Uitvinken
  // haalt niets weg — een registratie in een logboek is bewijs.
  const registreerReinigingVoorTaak = (item: any) => {
    if (!selB) return
    const status = taakReinigingStatus(item)
    if (!status) return
    const res = registreerOntsmetting({
      status, tankId: selB.tank || null, batchId: selB.id, batchNaam: selB.naam,
      taakId: item.id, taakLabel: taakLabel(item),
      schoonmaakTaakId: taakSchoonmaakTaakId(item),
      datum: tod(), door: (whoami?.gebruiker || '').trim(),
      statussen: tankStatussen, tankLog,
      schoonmaakTaken, schoonmaakLog,
    })
    if (res.reden === 'geen_uitvoerder') { setReinigingMsg({soort: 'warn', tekst: t('flow_ontsmet_geen_gebruiker')}); return }
    if (res.reden === 'geen_doel') { setReinigingMsg({soort: 'warn', tekst: t('flow_ontsmet_geen_doel')}); return }
    if (res.reden === 'al_geregistreerd') { setReinigingMsg({soort: 'info', tekst: t('flow_ontsmet_al_vastgelegd')}); return }
    if (res.tankGeregistreerd) { setTankStatussen(res.statussen); setTankLog(res.tankLog) }
    if (res.schoonmaakTaakNamen.length) setSchoonmaakLog(res.schoonmaakLog)
    const tankNaam = (tanks || []).find((tk: any) => tk.id === selB.tank)?.naam || selB.tank || ''
    const statusLabel = t(TANK_REINIGING_LABEL_KEY[status] || '') || status
    const delen = [
      ...(res.tankGeregistreerd ? [t('flow_ontsmet_deel_tank').replace('{tank}', tankNaam).replace('{status}', statusLabel)] : []),
      ...(res.schoonmaakTaakNamen.length ? [t('flow_ontsmet_deel_schoonmaak').replace('{taken}', res.schoonmaakTaakNamen.join(', '))] : []),
    ]
    setReinigingMsg({soort: 'ok', tekst: `${t('flow_ontsmet_vastgelegd')} ${delen.join(' · ')}`})
    addLog({type: 'hygiene', batch_id: selB.id,
      referentie: `${statusLabel}${tankNaam ? ` — ${tankNaam}` : ''}: ${delen.join(' · ')}`})
    logAudit(auditLog, setAuditLog, {entiteit: 'Tank', entiteit_id: 0, actie: 'gewijzigd',
      omschrijving: `${tankNaam || '—'}: ${statusLabel} via batch-checklist (${selB.naam}) — ${whoami?.gebruiker || ''}`})
  }

  // Catalogus-ingredient bij een batch-regel: expliciet via ingredient_id, of
  // anders via naam-match. De voorraadcheck en de lot-keuze volgen deze match —
  // en de HACCP-regels (allergenen, risicoklasse) gebruiken dezelfde helper,
  // zodat wat hier wordt afgeboekt daar ook meetelt.
  const ingMatchVoor = (row: any): any => ingredientVoorBatchRegel(row, ing)

  // Beschikbare voorraad (alle lots samen) voor een batch-ingredient-regel,
  // omgerekend naar de eenheid van de regel. null = niet aan voorraad gekoppeld.
  const voorraadVoor = (row: any): number | null => {
    const ingMatch = ingMatchVoor(row)
    if (!ingMatch) return null
    return (lots || [])
      .filter((l: any) => l.ingredient_id === ingMatch.id && l.beschikbaar !== false && Number(l.hoeveelheid || 0) > 0)
      .reduce((s: number, l: any) => s + (convertEenheid(Number(l.hoeveelheid || 0), l.eenheid, row.eenheid) ?? 0), 0)
  }

  // FEFO: eerst de lots die het snelst verlopen (THT), daarna op leeftijd (id).
  const fefoSort = (a: any, b: any) => {
    if (a.houdbaarheid && b.houdbaarheid) return new Date(a.houdbaarheid).getTime() - new Date(b.houdbaarheid).getTime()
    if (a.houdbaarheid) return -1
    if (b.houdbaarheid) return 1
    return a.id - b.id
  }

  // Kiesbare lots voor een regel: alle lots van het gekoppelde ingredient met
  // voorraad (plus het al gekozen lot), FEFO gesorteerd.
  const lotsVoor = (row: any, ingMatch: any): any[] => ingMatch
    ? [...(lots || []).filter((l: any) => l.ingredient_id === ingMatch.id
        && ((l.beschikbaar !== false && Number(l.hoeveelheid || 0) > 0) || l.id === row.lot_id))].sort(fefoSort)
    : []

  // Lot kiezen op een regel. Voor hop nemen we α over uit het lot (of het
  // ingredient als het lot geen α heeft) zodat het hop-schema klopt.
  const kiesLot = (row: any, newLotId: number | null) => {
    const ingMatch = ingMatchVoor(row)
    setBi((prev: any[]) => prev.map((x: any) => {
      if (x.id !== row.id) return x
      const patch: any = {...x, lot_id: newLotId}
      if (String(x.ingredient_type).toLowerCase() === 'hop') {
        const newLot = newLotId ? (lots || []).find((l: any) => l.id === newLotId) : null
        const alpha = getEffectiveBrewProp(newLot, ingMatch, 'alpha')
        if (alpha != null && Number(alpha) > 0) patch.alpha_pct = Number(alpha)
      }
      return patch
    }))
  }

  // Receptregel zonder catalogus-match: maak het ingredient alsnog aan zodat er
  // lots aan gehangen (en van afgeboekt) kan worden.
  const addIngFromBatch = (row: any) => {
    const newIng = {id: newId(ing || []), naam: row.ingredient_naam, type: row.ingredient_type || 'Overig', fabrikant: ''}
    setIng((prev: any[]) => [...(prev || []), newIng])
    setBi((prev: any[]) => prev.map((x: any) => x.id === row.id ? {...x, ingredient_id: newIng.id} : x))
    logAudit(auditLog, setAuditLog, {entiteit: 'Ingrediënt', entiteit_id: newIng.id, actie: 'aangemaakt', omschrijving: newIng.naam})
  }

  // Regel verwijderen. Was hij al afgeboekt, dan gaat de hoeveelheid terug naar
  // het lot (terugboeking in het voorraadlog) — zelfde gedrag als op de
  // Batches-pagina, zodat een verkeerd lot te herstellen is. De vraag zit in
  // de knop (BevestigKnop, `verwijderBiVraag`): een afgeboekte regel zegt
  // hoeveel er naar welk lot teruggaat.
  const verwijderBiVraag = (row: any): string => {
    if (!(row.afgeboekt && row.lot_id)) return t('error_confirm_delete')
    const lot = (lots || []).find((l: any) => l.id === row.lot_id)
    return t('flow_ing_terugboek_confirm')
      .replace('{n}', String(r3(Number(row.hoeveelheid || 0)))).replace('{unit}', row.eenheid || '')
      .replace('{lot}', lot?.lotnummer || `#${row.lot_id}`)
  }
  const verwijderBi = (row: any) => {
    const lot = row.lot_id ? (lots || []).find((l: any) => l.id === row.lot_id) : null
    const qty = Number(row.hoeveelheid || 0)
    if (row.afgeboekt && row.lot_id) {
      const qtyInLot = convertEenheid(qty, row.eenheid, lot?.eenheid || row.eenheid) ?? qty
      setLots((prev: any[]) => prev.map((l: any) => l.id !== row.lot_id ? l : {...l,
        hoeveelheid: r3(Number(l.hoeveelheid || 0) + qtyInLot), beschikbaar: true,
      }))
      addLog({ingredient_id: ingMatchVoor(row)?.id || null, ingredient_naam: row.ingredient_naam,
        lot_id: row.lot_id, lotnummer: lot?.lotnummer || '', type: 'terugboeking',
        batch_id: row.batch_id, hoeveelheid: qty, eenheid: row.eenheid, referentie: t('flow_ing_terugboek_ref')})
    }
    setBi((prev: any[]) => prev.filter((x: any) => x.id !== row.id))
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: row.batch_id, actie: 'gewijzigd',
      omschrijving: `Ingredient verwijderd: ${row.ingredient_naam} (${qty} ${row.eenheid})`})
  }

  // Koppel alle nog niet afgeboekte batch-ingredient-regels in dezelfde groep
  // (binnen deze batch) aan een alternatief ingredient uit de catalogus — zelfde
  // gedrag als op de Batches-pagina. Match op groep via ingredient_id (als die
  // al gezet is) of op naam (lowercase). newIngId = null ontkoppelt (terug naar
  // automatische naam-match). Het gekozen lot wordt gewist omdat lots aan een
  // specifiek ingredient hangen.
  const koppelBatchIngGroep = (biRow: any, newIngId: number | null) => {
    setBi((prev: any[]) => prev.map((x: any) => {
      if (x.batch_id !== biRow.batch_id || x.afgeboekt) return x
      const sameGroep = biRow.ingredient_id
        ? x.ingredient_id === biRow.ingredient_id
        : (!x.ingredient_id && String(x.ingredient_naam || '').toLowerCase() === String(biRow.ingredient_naam || '').toLowerCase())
      return sameGroep ? {...x, ingredient_id: newIngId, lot_id: null} : x
    }))
  }

  // Lijst van ingredienten voor de koppel-dropdown, gefilterd op type.
  const batchIngOptions = (ingType: string): any[] => ingredientenVoorType(ing, ingType)

  const isDryHopRij = (row: any) => {
    const g = String(row.gebruik || '').toLowerCase()
    return g === 'dry hop' || g === 'dry-hop' || g === 'dryhop'
  }

  // Commit een handmatig aangepaste hoeveelheid op een nog niet afgeboekte
  // regel (zoals op de Batches-pagina: aanpasbaar tot het afboeken).
  const commitBiHoeveelheid = (rowId: number, val: string) => {
    const n = Number(val)
    setBi((prev: any[]) => prev.map((x: any) => x.id === rowId ? {...x, hoeveelheid: (isNaN(n) || n < 0) ? 0 : n} : x))
  }

  // Handmatig een ingredient aan de brouwdag toevoegen (naast het recept). De
  // regel komt onafgeboekt binnen; de gebruiker kiest een lot en boekt daarna
  // af — zo kan de hoeveelheid vooraf nog worden aangepast.
  const addBrouwIng = () => {
    if (!selB) return
    const ingObj = iForm.ingredient_id && iForm.ingredient_id !== 'custom'
      ? (ing || []).find((i: any) => i.id === Number(iForm.ingredient_id)) : null
    const naam = ingObj ? ingObj.naam : String(iForm.ingredient_naam || '').trim()
    const type = ingObj ? ingObj.type : iForm.ingredient_type
    if (!naam) { setIngFout(t('err_select_ingredient')); return }
    if (!iForm.hoeveelheid || Number(iForm.hoeveelheid) <= 0) { setIngFout(t('err_qty_required')); return }
    setIngFout(null)
    setBi((prev: any[]) => [...(prev || []), {
      id: newId(prev || []), batch_id: selB.id,
      ingredient_id: ingObj ? ingObj.id : null,
      ingredient_naam: naam, ingredient_type: type,
      hoeveelheid: Number(iForm.hoeveelheid), eenheid: iForm.eenheid,
      lot_id: null, kosten: null, afgeboekt: false,
    }])
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', omschrijving: `Ingredient toegevoegd: ${naam} (${iForm.hoeveelheid} ${iForm.eenheid})`})
    setIForm(emptyIForm); setIngFormOpen(false)
  }

  // Afboeken van één regel van de voorraad — zelfde lot/FEFO-gedrag als op de
  // Batches-pagina: dekt het lot de hele hoeveelheid niet, dan wordt de regel
  // gesplitst en blijft het restant open voor een volgend lot.
  const haalVanVoorraad = (biRow: any) => {
    // Waarom het niet kan staat onder de regel (afboekFout), niet in een alert().
    const fout = (tekst: string) => setAfboekFout({id: biRow.id, tekst})
    if (!biRow.lot_id) { fout(t('err_select_lot_first')); return }
    const lot = (lots || []).find((l: any) => l.id === biRow.lot_id)
    if (!lot) { fout(t('err_lot_not_found')); return }
    const qty = Number(biRow.hoeveelheid || 0)
    if (convertEenheid(qty, biRow.eenheid, lot.eenheid) === null) {
      fout(t('err_convert_units').replace('{from}', biRow.eenheid).replace('{to}', lot.eenheid)); return
    }
    setAfboekFout(null)
    const ingMatch = ingMatchVoor(biRow)
    const batchRef = selB ? `Batch: ${selB.naam}` : 'Batch'
    const availEenh = Number(lot.hoeveelheid || 0)
    const availBi = r3(convertEenheid(availEenh, lot.eenheid, biRow.eenheid) ?? availEenh)

    if (availBi >= qty - 0.001) {
      const qtyInLot = r3(convertEenheid(qty, biRow.eenheid, lot.eenheid) ?? qty)
      setLots((prev: any[]) => prev.map((l: any) => l.id !== biRow.lot_id ? l : {...l,
        hoeveelheid: r3(Math.max(0, Number(l.hoeveelheid || 0) - qtyInLot)),
        beschikbaar: r3(Number(l.hoeveelheid || 0) - qtyInLot) > 0,
      }))
      setBi((prev: any[]) => prev.map((x: any) => x.id === biRow.id ? {...x, afgeboekt: true} : x))
      addLog({ingredient_id: ingMatch?.id || null, ingredient_naam: biRow.ingredient_naam,
        lot_id: biRow.lot_id, lotnummer: lot.lotnummer || '', type: 'gebruik',
        batch_id: biRow.batch_id, hoeveelheid: qty, eenheid: biRow.eenheid, referentie: batchRef})
    } else {
      if (availBi <= 0.001) { fout(t('err_lot_no_stock').replace('{lot}', lot.lotnummer || '—')); return }
      const useQty = availBi
      const remainQ = r3(qty - useQty)
      const useInLotEenh = r3(convertEenheid(useQty, biRow.eenheid, lot.eenheid) ?? useQty)
      // Kosten van het afgeboekte deel: lotprijs omgerekend naar de eenheid
      // van de regel (hop in g uit een lot in kg).
      const deelKosten = lotKostenVoorRegel({hoeveelheid: useQty, eenheid: biRow.eenheid}, lot)
      setLots((prev: any[]) => prev.map((l: any) => l.id !== biRow.lot_id ? l : {...l,
        hoeveelheid: r3(Math.max(0, Number(l.hoeveelheid || 0) - useInLotEenh)),
        beschikbaar: false,
      }))
      setBi((prev: any[]) => {
        const nextId = prev.length ? Math.max(...prev.map((x: any) => x.id)) + 1 : 1
        return [
          ...prev.map((x: any) => x.id === biRow.id
            ? {...x, hoeveelheid: useQty, afgeboekt: true,
                kosten: deelKosten != null ? r3(deelKosten) : x.kosten}
            : x),
          // Restregel: neem de brouwkundige velden (α, tijdstip, temp, extract)
          // mee zodat het hop-/moutschema van de restregel blijft kloppen.
          {...biRow, id: nextId, hoeveelheid: remainQ,
            lot_id: null, kosten: null, afgevinkt: false, afgeboekt: false},
        ]
      })
      addLog({ingredient_id: ingMatch?.id || null, ingredient_naam: biRow.ingredient_naam,
        lot_id: biRow.lot_id, lotnummer: lot.lotnummer || '', type: 'gebruik',
        batch_id: biRow.batch_id, hoeveelheid: useQty, eenheid: biRow.eenheid, referentie: batchRef})
    }
  }

  // ── Checklist per fase, berekend uit de echte batchdata ───────────────────
  // Functie i.p.v. memo: elke fasekaart berekent zijn eigen checklist, ook de
  // fasen die nog niet (of niet meer) actief zijn.
  const berekenChecklist = (faseIdx: number): ChecklistItem[] => {
    if (!selB) return []
    const fase = STATUSSEN[faseIdx]
    const mijnBi = (bi || []).filter((x: any) => x.batch_id === selB.id)
    const mijnMetingen = (gistMetingen || []).filter((m: any) => m.batch_id === selB.id)
    const mijnAv = (av || []).filter((a: any) => a.batch_id === selB.id)
    const mijnCarb = (carbSessies || []).filter((c: any) => c.batch_id === selB.id)
    const mijnVerlies = (verliesRegistraties || []).filter((v: any) => v.batch_id === selB.id)
    const checks = selB.taken_checks || {}
    const faseTaken = takenVoorFase(fase)
    const takenGedaan = faseTaken.filter((i: any) => checks[i.id]).length
    const takenItem = (key: string, labelKey: string): ChecklistItem | null =>
      faseTaken.length === 0 ? null : {
        key, label: t(labelKey), done: takenGedaan === faseTaken.length,
        detail: `${takenGedaan}/${faseTaken.length}`,
      }

    if (fase === 'Gepland') {
      const tankOk = !!selB.tank
      const tankStatus = selB.tank ? tankStatussen?.[selB.tank]?.status : null
      const tankStatusLabel = tankStatus ? t(TANK_REINIGING_LABEL_KEY[tankStatus] || '') || tankStatus : null
      const items: (ChecklistItem | null)[] = [
        {key: 'recept', label: t('flow_chk_recept'), done: !!selB.recept_id || Number(selB.OG) > 1},
        {key: 'ingredienten', label: t('flow_chk_ingredienten'), done: mijnBi.length > 0,
         detail: mijnBi.length ? String(mijnBi.length) : undefined},
        {key: 'tank', label: t('flow_chk_tank'), done: tankOk,
         detail: tankOk ? `${selB.tank}${tankStatusLabel ? ` (${tankStatusLabel})` : ''}` : undefined},
        {key: 'datum', label: t('flow_chk_datum'), done: !!selB.datum,
         detail: selB.datum ? fmtD(selB.datum) : undefined},
        takenItem('taken', 'flow_chk_voorbereiding'),
      ]
      return items.filter(Boolean) as ChecklistItem[]
    }
    if (fase === 'Brouwen') {
      const brouwBi = mijnBi.filter((x: any) => !isDryHopRij(x))
      const afgeboekt = brouwBi.filter((x: any) => x.afgeboekt).length
      // De gisttank is op de brouwdag alleen gereserveerd — hij wordt tijdens
      // het brouwen gereinigd en ontsmet en pas bij de stap naar Vergisten
      // bezet. Dit vinkje is dus: tank gekozen én aantoonbaar ontsmet.
      const gistTankStatus = selB.tank ? tankStatussen?.[selB.tank]?.status : null
      const gistTankLabel = selB.tank
        ? (gistTankStatus ? (t(TANK_REINIGING_LABEL_KEY[gistTankStatus] || '') || gistTankStatus) : t('dash_tank_status_onbekend'))
        : null
      const items: (ChecklistItem | null)[] = [
        {key: 'tank', label: t('flow_chk_gisttank'), done: !!selB.tank && gistTankStatus === 'Ontsmet',
         detail: selB.tank ? `${selB.tank} · ${gistTankLabel}` : undefined},
        {key: 'afgeboekt', label: t('flow_chk_afgeboekt'), done: brouwBi.length > 0 && afgeboekt === brouwBi.length,
         detail: `${afgeboekt}/${brouwBi.length}`},
        {key: 'og', label: t('flow_chk_og'), done: Number(selB.OG) > 1,
         detail: Number(selB.OG) > 1 ? fmtSg(selB.OG) : undefined},
        {key: 'liter', label: t('flow_chk_liter'), done: Number(selB.liter_vergist) > 0,
         detail: Number(selB.liter_vergist) > 0 ? `${selB.liter_vergist} L` : undefined},
        takenItem('taken', 'flow_chk_taken'),
      ]
      return items.filter(Boolean) as ChecklistItem[]
    }
    // CCP 1 — één item voor Vergisten (waar hij hoort: vóór het koelen) en
    // Conditioneren (voor wie hem daar nog moet doen). Een vrijgave die onder
    // afwijking is doorgedrukt mag niet als een gewone "vrijgegeven" wegvallen
    // zodra de stap dichtklapt — juist die zichtbaarheid is het punt van de
    // afwijkingsregistratie.
    const vrijgaveItem = (): ChecklistItem => {
      const vrijgave = actueleVrijgave(haccpVrijgaven || [], selB.id)
      return {key: 'vrijgave', label: t('haccp_chk_vrijgave'),
        done: vrijgave?.oordeel === 'vrijgegeven',
        detail: vrijgave
          ? (vrijgave.afwijking_id != null
              ? `${t('haccp_ccp1_vrijgegeven')} · ${t('haccp_afw_kort')}`
              : t(vrijgave.oordeel === 'vrijgegeven'
                  ? 'haccp_ccp1_vrijgegeven' : 'haccp_ccp1_niet_vrijgegeven'))
          : undefined}
    }
    if (fase === 'Vergisten') {
      const handmatig = mijnMetingen.filter((m: any) => !m.auto).length
      const dryHopBi = mijnBi.filter((x: any) => isDryHopRij(x))
      const dhAfgeboekt = dryHopBi.filter((x: any) => x.afgeboekt).length
      const items: (ChecklistItem | null)[] = [
        // Het detail telt alleen de handmatige metingen: de HA-sensor schrijft
        // elke 10 minuten een temperatuurmeting weg, dus het totaal zou hier
        // een betekenisloos getal van honderden neerzetten.
        {key: 'metingen', label: t('flow_chk_metingen'), done: mijnMetingen.length >= 2,
         detail: handmatig > 0 ? String(handmatig) : undefined},
        {key: 'fg', label: t('flow_chk_fg'), done: Number(selB.FG) > 0,
         detail: Number(selB.FG) > 0 ? fmtSg(selB.FG) : undefined},
        // Uitgegist en stabiel = CCP 1 (forceertest + twee metingen); geen
        // tweede, eigen stabiliteitsregel ernaast.
        vrijgaveItem(),
        dryHopBi.length > 0 ? {key: 'dryhop', label: t('flow_chk_dryhop'), done: dhAfgeboekt === dryHopBi.length,
         detail: `${dhAfgeboekt}/${dryHopBi.length}`} : null,
        takenItem('taken', 'flow_chk_taken'),
      ]
      return items.filter(Boolean) as ChecklistItem[]
    }
    if (fase === 'Conditioneren') {
      const carbKlaar = mijnCarb.some((c: any) => c.status === 'voltooid')
      const items: (ChecklistItem | null)[] = [
        // CCP 1 hoort vóór het koelen; staat hij nog open, dan eerst dat.
        vrijgaveItem(),
        {key: 'carb', label: t('flow_chk_carb'), done: carbKlaar,
         detail: mijnCarb.length ? String(mijnCarb.length) : undefined},
        // Vastgezet = het oude vinkje "Definitieve ABV bevestigd" met een ABV
        // erbij (abv_definitief + ABV), zoals utils/etiket.ts het leest.
        {key: 'abv', label: t('flow_chk_abv'), done: !!selB.abv_definitief && Number(selB.ABV) > 0,
         detail: Number(selB.ABV) > 0 ? fmtAbv(selB.ABV, getLang()) : undefined},
        takenItem('taken', 'flow_chk_taken'),
      ]
      return items.filter(Boolean) as ChecklistItem[]
    }
    if (fase === 'Afgevuld') {
      const houdtestStand = houdtestVoorBatch(selB.id, afvulSessies, verkoopVrijgaven, av)
      const rest = tankRestVolume(selB, mijnAv as any, mijnVerlies as any)
      const afgevuldL = mijnAv.reduce((s: number, a: any) =>
        s + (Number(a.inhoud_per_eenheid ?? a.inhoud_liter) || 0) * (Number(a.hoeveelheid) || 0), 0)
      const mijnSessies = (afvulSessies || []).filter((s: any) => s.batch_id === selB.id)
      // Meerdere verpakkingstypes = meerdere sessies naast elkaar; de stap is
      // pas klaar als ze allemaal afgesloten zijn.
      const openSessiesB = mijnSessies.filter((s: any) => s.status === 'open')
      const afgeslotenSessies = mijnSessies.filter((s: any) => s.status === 'afgesloten')
      const items: (ChecklistItem | null)[] = [
        takenItem('taken', 'flow_chk_hygiene'),
        {key: 'sessie', label: t('haccp_chk_sessie'),
         done: mijnSessies.length > 0 && openSessiesB.length === 0,
         detail: openSessiesB.length
           ? `${openSessiesB.map((s: any) => s.lotcode).join(', ')} · ${t('haccp_sessie_open')}`
           : afgeslotenSessies.length
             ? afgeslotenSessies.map((s: any) => s.lotcode).join(', ')
             : undefined},
        {key: 'afvulling', label: t('flow_chk_afvulling'), done: mijnAv.length > 0,
         detail: mijnAv.length ? `${mijnAv.length} — ${afgevuldL.toFixed(1)} L` : undefined},
        {key: 'restvolume', label: t('flow_chk_restvolume'), done: rest <= 0.5,
         detail: `${rest.toFixed(1)} L`},
        // Na het afvullen: de houdtest en het etiket (als het er pas na de
        // vrijgave op gaat).
        houdtestStand ? {key: 'houdtest', label: t('haccp_houdtest_titel'),
         done: houdtestStand.stand !== 'quarantaine',
         detail: houdtestStand.stand === 'quarantaine'
           ? t('haccp_houdtest_vanaf').replace('{datum}', fmtD(houdtestStand.klaar_op)) : undefined} : null,
        mijnSessies.some((s: any) => s.etiketteren === 'na_vrijgave' && s.status !== 'afgebroken')
          ? {key: 'etiketteren', label: t('haccp_etiketteren_titel'),
             done: houdtestStand?.stand !== 'quarantaine' && teEtiketteren(selB.id, afvulSessies, av).length === 0} : null,
      ]
      return items.filter(Boolean) as ChecklistItem[]
    }
    if (fase === 'Gesloten') {
      const items: (ChecklistItem | null)[] = [
        takenItem('taken', 'flow_chk_taken'),
      ]
      return items.filter(Boolean) as ChecklistItem[]
    }
    return []
  }

  // ── Status-overgang (zelfde gedrag als BatchesPage: tank wordt vuil bij vertrek)
  // Wat een overgang tegenhoudt of een bevestiging vraagt, staat sinds de
  // ABV-poort bij de knop zelf (`faseOvergang` hieronder): een blokkade zet de
  // knop uit met de reden erbij, een bevestiging zit ín de knop (BevestigKnop).
  // Hier blijven de harde blokkades als vangnet — zonder alert(), met een
  // melding onder de fasekaart.
  const tankLabel = (status: string | null | undefined) => status
    ? (t(TANK_REINIGING_LABEL_KEY[status] || '') || status)
    : t('dash_tank_status_onbekend')
  const gaNaarFase = (nieuweIdx: number) => {
    if (!selB) return
    const nieuweStatus = STATUSSEN[nieuweIdx]
    const oudeStatus = selB.status
    if (oudeStatus === nieuweStatus) return
    setFaseMelding(null)
    // Dít is het moment waarop de tank geclaimd wordt: tot nu toe was hij
    // alleen gereserveerd (plannen en brouwen mag op elke tank, ontsmetten
    // gebeurt tijdens de brouwdag). Zit er al een andere batch in, dan kan het
    // wort er niet in — harde blokkade. Is de tank niet aantoonbaar ontsmet,
    // dan mag de gebruiker bewust doorgaan (bv. als de status niet is
    // bijgewerkt): dat vroeg de knop al.
    if (nieuweStatus === 'Vergisten' && nieuweIdx > faseIndex(oudeStatus) && selB.tank) {
      const claim = tankClaimCheck(selB.tank, selB.id, bat, tankStatussen)
      if (claim.reden === 'bezet') {
        setFaseMelding(t('err_tank_occupied').replace('{tank}', selB.tank).replace('{name}', claim.bezetter?.naam || ''))
        return
      }
    }
    // CCP 1 en de vastgezette ABV — de poort naar Afvullen. Zodra het bier in
    // een gesloten verpakking zit kan nagisting niet meer tegengehouden worden,
    // en accijns en THT-klasse rekenen met de ABV. Geen bevestiging om weg te
    // klikken: doorgaan langs CCP 1 kan alleen via een vastgelegde afwijking op
    // het vrijgaveformulier zelf; de ABV zet je vast in Conditioneren.
    if (nieuweStatus === 'Afgevuld' && nieuweIdx > faseIndex(oudeStatus)) {
      const blok = magNaarAfvullen(selB, {vrijgaven: haccpVrijgaven, sessies: afvulSessies, afvullingen: av})
      if (!blok.toegestaan) {
        setFaseMelding(`${t('flow_naar_afvullen_geblokkeerd')}: ${blokkadeSamenvatting(blok)}`)
        return
      }
    }
    if (nieuweStatus === 'Gesloten' && nieuweIdx > faseIndex(oudeStatus)) {
      const poort = gereedPoort()
      if (poort) { setFaseMelding(poort); return }
    }
    const leegtTank = ['Afgevuld', 'Gesloten'].includes(nieuweStatus)
      && !['Afgevuld', 'Verpakt', 'Gesloten'].includes(oudeStatus) && selB.tank
    if (leegtTank) {
      const res = markTankVuilBijVertrek(selB.tank, tankStatussen, tankLog, tod())
      if (res.changed) { setTankStatussen(res.statussen); setTankLog(res.log) }
    }
    setBat((prev: any[]) => prev.map((b: any) => b.id === selB.id ? {...b, status: nieuweStatus} : b))
    setLog((prev: any[]) => [...(prev || []), {id: newId(prev || []), datum: tod(), type: 'status', batch_id: selB.id, referentie: `${oudeStatus} → ${nieuweStatus}`}])
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', velden: {status: {oud: oudeStatus, nieuw: nieuweStatus}}, omschrijving: `Status: ${oudeStatus} → ${nieuweStatus}`})
    // De afgeronde fase klapt dicht; alleen de nieuwe actieve fase blijft open,
    // zodat je steeds maar één fase tegelijk ziet (de "flow"). Stap-status reset.
    setOpenFasen([nieuweIdx])
    setOpenStappen({})
  }

  // Naar Gereed pas als de houdtest beoordeeld is en het etiket erop zit: tot
  // dan staat het bier in quarantaine of wacht het op zijn etiket, en die
  // stappen staan in de fase Afvullen.
  const gereedPoort = (): string | null => {
    if (!selB) return null
    const h = houdtestVoorBatch(selB.id, afvulSessies, verkoopVrijgaven, av)
    if (h?.stand === 'quarantaine') return t('flow_poort_houdtest').replace('{datum}', fmtD(h.klaar_op))
    if (h?.stand !== 'afgekeurd') {
      const te = teEtiketteren(selB.id, afvulSessies, av)
      if (te.length) return t('flow_poort_etiketteren').replace('{lotcode}', te.map(x => x.sessie.lotcode).join(', '))
    }
    return null
  }

  // De knop naar de volgende fase: wat hem tegenhoudt (dan staat hij uit, met
  // de reden erbij) en wat hij eerst vraagt (de bevestiging zit in de knop).
  // Naar Afvullen: de vastgezette ABV en CCP 1 (`magNaarAfvullen`); naar
  // Vergisten: de tankclaim; altijd: nog open punten in de checklist.
  const faseOvergang = (): {volgende: number, blokkade: string | null, vraag: string | null} | null => {
    if (!selB || huidigeFase >= STATUSSEN.length - 1) return null
    const volgende = huidigeFase + 1
    const nieuweStatus = STATUSSEN[volgende]
    const fase = STATUS_LABELS[nieuweStatus]
    if (nieuweStatus === 'Afgevuld') {
      const blok = magNaarAfvullen(selB, {vrijgaven: haccpVrijgaven, sessies: afvulSessies, afvullingen: av})
      if (!blok.toegestaan) {
        const abv = blok.redenen.some(r => r.code === 'abv_niet_vastgezet')
        const ccp1 = blok.redenen.some(r => r.code !== 'abv_niet_vastgezet')
        return {volgende, vraag: null,
          blokkade: t(abv && ccp1 ? 'flow_poort_abv_ccp1' : abv ? 'flow_poort_abv' : 'flow_poort_ccp1')}
      }
    }
    if (nieuweStatus === 'Gesloten') {
      const poort = gereedPoort()
      if (poort) return {volgende, vraag: null, blokkade: poort}
    }
    const vragen: string[] = []
    const open = berekenChecklist(huidigeFase).filter(c => !c.done).length
    if (open > 0) vragen.push(t('flow_vraag_open').replace('{n}', String(open)))
    if (nieuweStatus === 'Vergisten' && selB.tank) {
      const claim = tankClaimCheck(selB.tank, selB.id, bat, tankStatussen)
      if (claim.reden === 'bezet') {
        return {volgende, vraag: null,
          blokkade: t('err_tank_occupied').replace('{tank}', selB.tank).replace('{name}', claim.bezetter?.naam || '')}
      }
      if (claim.reden === 'niet_ontsmet') {
        vragen.push(t('flow_vraag_tank').replace('{tank}', selB.tank).replace('{status}', tankLabel(claim.status)))
      }
    }
    return {volgende, blokkade: null,
      vraag: vragen.length ? `${vragen.join(' ')} ${t('flow_vraag_toch').replace('{fase}', fase)}` : null}
  }

  const addMeting = () => {
    if (!selB) return
    const sg = parseFloat(mForm.sg)
    if (isNaN(sg)) return
    const now = new Date()
    // Niet ingevulde velden blijven undefined (dus afwezig in de opslag) — een
    // lege string werd elders naar 0 gecoerceerd en dook als meetpunt op in de
    // fermentatiegrafiek.
    const nieuw = {
      id: newId(gistMetingen || []),
      batch_id: selB.id,
      datum: tod(),
      tijd: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      sg,
      ph: metingWaarde(mForm.ph) ?? undefined,
      temp: metingWaarde(mForm.temp) ?? undefined,
      opmerking: '',
    }
    setGistMetingen((prev: any[]) => [...(prev || []), nieuw])
    logAudit(auditLog, setAuditLog, {entiteit: 'Gistmeting', entiteit_id: nieuw.id, actie: 'aangemaakt',
      omschrijving: `Batch ${selB?.naam || ''}: SG=${nieuw.sg} pH=${nieuw.ph ?? '-'} T=${nieuw.temp ?? '-'}°C`})
    setMForm({sg: '', temp: '', ph: ''})
    setMetingLogOpen(true)
  }

  const deleteMeting = (id: number) => {
    logAudit(auditLog, setAuditLog, {entiteit: 'Gistmeting', entiteit_id: id, actie: 'verwijderd',
      omschrijving: `Batch ${selB?.naam || ''}`})
    setGistMetingen((prev: any[]) => (prev || []).filter((m: any) => m.id !== id))
  }

  // Wat er aan een afvulling of batch hangt en het verwijderen tegenhoudt
  // (utils/afvullingVerwijderen.ts), als leesbare opsomming.
  const verwijderData = {uit, verplaatsingen, afboekingen, picks: bestellingPicks, bestellingen, acc}
  const verwijderRedenTekst = (redenen: VerwijderReden[]): string =>
    redenen.map(r => t(`verwijder_gekoppeld_${r}`)).join(', ')

  // De verpakkingsvoorraad die afvullingen verbruikten weer terug — het
  // spiegelbeeld van de afboeking in boekAfvulling. Een afvulling zonder
  // verpakking-id (van vóór die koppeling) boekt niets terug: niet gokken.
  const boekVerpakkingTerug = (afvullingen: any[]) => {
    const terug = (afvullingen || [])
      .map((a: any) => ({
        vp: (verpakkingen || []).find((v: any) => a.verpakking_id != null && v.id === Number(a.verpakking_id)),
        n: Number(a.hoeveelheid ?? a.aantal ?? 0) || 0,
      }))
      .filter(x => x.vp && x.n > 0)
    if (terug.some(x => verpakkingGebruiktOnderdelen(x.vp))) {
      setOnderdelen((prev: any[]) => terug.reduce((lijst: any[], x) => onderdelenNaMutatie(lijst, x.vp, x.n), prev || []))
    }
    if (terug.some(x => !verpakkingGebruiktOnderdelen(x.vp))) {
      setVerpakkingen((prev: any[]) => terug.reduce((lijst: any[], x) => verpakkingenNaMutatie(lijst, x.vp, x.n), prev || []))
    }
  }

  // Batch verwijderen — 1-op-1 overgenomen van de oude Batches-pagina, incl.
  // de fiscale integriteitsguard (blokkeert bij uitleveringen/accijns) en de
  // cascade-cleanup van alle gekoppelde records (anders plakken verweesde
  // records via hergebruikte id's aan een volgende batch). Daarbovenop: geen
  // verwijdering zolang uitslagen, afboekingen of picks van open orders aan
  // een afvulling hangen, en de verpakkingsvoorraad komt terug.
  //
  // Verwijderen kan alleen bij Gepland (SPEC 0.12): ⋯ → Verwijderen, met vijf
  // seconden terugweg (`planVerwijderen` hieronder). Deze functie is wat er
  // ná die terugweg gebeurt; de pagina is dan al terug bij de lijst, dus hier
  // geen navigatie.
  const removeBatch = (id: number) => {
    const eigenAv = (av || []).filter((a: any) => a.batch_id === id)
    const redenen = batchVerwijderBlokkade(id, eigenAv.map((a: any) => a.id), verwijderData)
    // Waarom het niet kan staat in de kop, bij de knop (geen alert()).
    if (redenen.some(isFiscaleReden)) {
      setKopMelding(t('err_batch_delete_fiscaal'))
      return
    }
    if (redenen.length) {
      setKopMelding(t('err_batch_verwijder_gekoppeld').replace('{redenen}', verwijderRedenTekst(redenen)))
      return
    }
    setKopMelding(null)
    // Wacht een verwijderde afvulling van deze batch nog op haar terugweg
    // (UndoBar), voer die dan nu uit: zij boekt haar eigen verpakking terug.
    // Anders kwam dezelfde verpakking twee keer terug — hier én vijf seconden
    // later als haar geplande actie alsnog liep.
    const wachtend = eigenAv.find((a: any) => undo.actie?.id === afvullingUndoId(a.id))
    if (wachtend) undo.flush()
    boekVerpakkingTerug(eigenAv.filter((a: any) => a !== wachtend))
    const batch = bat.find((b: any) => b.id === id)
    const naam = batch?.naam || ''
    logAudit(auditLog, setAuditLog, { entiteit: 'Batch', entiteit_id: id, actie: 'verwijderd', omschrijving: naam })
    // Zat er bier in de tank (Vergisten/Conditioneren), dan verlaat het die
    // tank nu zonder afvulling: tank op Vuil, net als bij Afgevuld/Gesloten
    // en bij een verplaatsing (HACCP). Gepland/Brouwen = alleen gereserveerd,
    // nog leeg — die tank blijft met rust.
    const tankRes = markTankVuilBijVerwijderen(batch, tankStatussen, tankLog, tod())
    if (tankRes.changed) { setTankStatussen(tankRes.statussen); setTankLog(tankRes.log) }
    setBat((prev: any[]) => prev.filter((b: any) => b.id !== id))
    setBi((prev: any[]) => prev.filter((x: any) => x.batch_id !== id))
    setAv((prev: any[]) => (prev || []).filter((x: any) => x.batch_id !== id))
    setGistMetingen((prev: any[]) => (prev || []).filter((m: any) => m.batch_id !== id))
    setCarbSessies((prev: any[]) => (prev || []).filter((s: any) => s.batch_id !== id))
    setVerliesRegistraties((prev: any[]) => (prev || []).filter((r: any) => r.batch_id !== id))
    setCcpMetingen && setCcpMetingen((prev: any[]) => (prev || []).filter((m: any) => m.batch_id !== id))
    setLog((prev: any[]) => (prev || []).filter((l: any) => l.batch_id !== id))
  }

  // Wat een geplande batch niet laat verwijderen (dezelfde regel als de lijst
  // Batches): er is al afgevuld, er hangt iets aan, of er zijn al ingrediënten
  // van de lots afgeboekt (eerst terugboeken via ✕). Niet Gepland = geen
  // Verwijderen in het menu.
  const BATCH_VERWIJDER_UNDO = 'batch-verwijder-'
  const VERWIJDER_REDEN: Record<LijstVerwijderReden, string> = {
    niet_gepland: 'batches_verwijder_niet_gepland',
    afvullingen: 'batches_verwijder_afvullingen',
    gekoppeld: 'batches_verwijder_gekoppeld',
    afgeboekt: 'batches_verwijder_afgeboekt',
  }
  const verwijderBlokkade = (b: any): LijstVerwijderReden | null => {
    const eigenAv = (av || []).filter((a: any) => a.batch_id === b.id)
    const gekoppeld = batchVerwijderBlokkade(b.id, eigenAv.map((a: any) => a.id), verwijderData)
    return lijstVerwijderBlokkade(b, {afvullingen: av, gekoppeld, batchIngredienten: bi})
  }
  // Terug naar de lijst (de history-entry wordt vervangen, anders bracht
  // "terug" je bij een batch die er niet meer is); de lijst toont de batch al
  // niet meer zolang de terugweg loopt (BatchesPage, zelfde undo-id). Pas na
  // vijf seconden gaan de records echt weg.
  const planVerwijderen = () => {
    if (!selB || verwijderBlokkade(selB)) return
    const id = selB.id
    undo.plan(`${BATCH_VERWIJDER_UNDO}${id}`, vul(t('batches_verwijderd'), {batch: titelVan(selB).label}), () => removeBatch(id))
    setSel(null, { vervang: true })
  }

  // Recept opnieuw toepassen op een geplande batch — vervangt velden +
  // ingrediëntregels (1-op-1 van de Batches-pagina). Alleen bij status Gepland.
  //
  // Waarom het nu niet kan, staat in de picker zelf (geen alert()):
  // - alleen zolang de batch Gepland is;
  // - ook in Gepland kan er al afgeboekt zijn (terug van Brouwen, of vooraf
  //   afgewogen). Die regels vervangen zou de lots verlaagd laten zonder regel
  //   die ernaar wijst: dubbel afgeboekt bij de volgende afboeking, en het lot
  //   niet meer aan de batch te koppelen. Eerst terugboeken via ✕.
  const receptToepassenBlokkade = (): string | null => {
    if (!selB) return null
    if (selB.status !== 'Gepland') return t('batch_sync_recept_not_planned')
    const geboekt = afgeboekteRegels(bi || [], selB.id)
    if (geboekt.length) return t('batch_sync_recept_afgeboekt').replace('{n}', String(geboekt.length))
    return null
  }
  // De bevestiging zit in de knop van de picker (BevestigKnop); hier wordt
  // alleen nog uitgevoerd. Het product: een batch die er al een heeft houdt
  // het; anders hetzelfde als bij een nieuwe batch (één kandidaat =
  // automatisch met een terugweg, anders de keuze uit de picker).
  const applyReceptToBatch = (rOrigineel: any) => {
    if (!selB || !rOrigineel || receptToepassenBlokkade()) return
    // Was de batch bij het plannen geschaald naar zijn tank, dan opnieuw
    // schalen naar dezelfde liters en de installatie van die tank
    // (utils/receptSchalen.ts); anders gewoon het recept, en vervalt het plan.
    const vorigPlan = selB.brouwplan
    const planTank = String(vorigPlan?.tank || selB.tank || '')
    const schaal = vorigPlan?.geschaald
      ? schaalVoorPlan(rOrigineel, { liters: vorigPlan.batch_l, tank: (tanks || []).find((tk: any) => String(tk?.id) === planTank) || null })
      : null
    const r = schaal ? schaal.recept : rOrigineel
    const brouwplan = schaal ? brouwPlanVoor(rOrigineel, schaal, null, planTank) || undefined : undefined
    // Zelfde vertaling als een nieuwe batch (utils/receptNaarBatch): velden
    // uit het recept, meetvelden leeg, regels van deze batch vervangen.
    const opties = { batch: selB, ingredienten: ing || [] }
    const plan = productBijPlannen(r, { producten, batches: bat, recepten, batch: selB })
    const besluit = besluitProduct(plan, pickerProduct, { producten, standaardNaam: r.naam })
    const fout = besluitFoutTekst(besluit.fout)
    if (fout) { setPickerFout(fout); return }
    const zonderProduct = receptNaarBatch(r, opties).batch
    const nieuwProduct = besluit.nieuwNaam ? nieuwProductRecord({...selB, ...zonderProduct}, r, besluit.nieuwNaam) : null
    const product = nieuwProduct || besluit.product
    const patch = product ? receptNaarBatch(r, {...opties, product}).batch : zonderProduct
    if (nieuwProduct) voegProductToe(nieuwProduct)
    setBat((prev: any[]) => prev.map((b: any) => b.id === selB.id ? {...b, ...patch, brouwplan} : b))
    setBi((prev: any[]) => receptNaarBatch(r, {...opties, regels: prev || []}).alleRegels)
    addLog({type: 'gewijzigd', batch_id: selB.id, referentie: t('batch_sync_recept_log').replace('{recept}', r.naam || '')})
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', omschrijving: t('batch_sync_recept_log').replace('{recept}', r.naam || '')})
    if (besluit.automatisch && besluit.product) {
      meldAutomatischeKoppeling(selB.id, besluit.product, String(zonderProduct.naam || ''), selB.biernaam)
    }
    setPickerFout(null)
    setReceptPickerOpen(false)
  }

  // ── Product kiezen vanuit de ketenregel (batch zonder product) ────────────
  // Zelfde gedrag als de keuze in Batchgegevens: product_id, biernaam en stijl.
  const koppelProduct = (pid: number) => {
    if (!selB) return
    const prod = (producten || []).find((p: any) => p.id === pid)
    if (!prod) return
    updateBatch({ product_id: pid, biernaam: prod.naam || selB.biernaam, stijl: prod.stijl || selB.stijl })
    setProductKiezenOpen(false)
  }
  const maakEnKoppelProduct = (naam: string) => {
    if (!selB) return
    const p = nieuwProductRecord(selB, batchRecept, naam)
    voegProductToe(p)
    updateBatch({ product_id: p.id, biernaam: p.naam, ...(selB.stijl ? {} : p.stijl ? { stijl: p.stijl } : {}) })
    setProductKiezenOpen(false)
  }

  // ── Nieuw product in het afvulformulier ───────────────────────────────────
  // Erft naam, stijl en recept van de batch (nieuwProductUitBatch) — geen ABV
  // en geen allergenen: die gaan via het etiket, en CCP 3 ziet daardoor "nog
  // niet vastgelegd" in plaats van een stil overgenomen waarde. Leeg = de naam
  // van het recept. Had de batch nog geen product, dan krijgt hij dit.
  const nieuwAfvulProductNaam = selB ? nieuwProductUitBatch(selB, batchRecept, { vandaag: tod(), naam: '', recepten }).naam : ''
  const maakAfvulProduct = () => {
    if (!selB) return
    const naam = nieuwProductNaam.trim() || nieuwAfvulProductNaam
    if (!naam) { setNieuwProductFout(t('err_product_naam_leeg')); return }
    if (productNaamBezet(naam, producten)) { setNieuwProductFout(t('err_product_naam_duplicaat')); return }
    const p = nieuwProductRecord(selB, batchRecept, naam)
    voegProductToe(p)
    setAvF((f: any) => ({...f, product_id: p.id}))
    if (productVoorBatch(selB, { producten }).productId == null) {
      updateBatch({ product_id: p.id, biernaam: p.naam, ...(selB.stijl ? {} : p.stijl ? { stijl: p.stijl } : {}) })
    }
    setToonNieuwProduct(false); setNieuwProductNaam(''); setNieuwProductFout(null)
  }

  // Schrijf een veld direct naar de batch. Numerieke waarden worden als getal
  // opgeslagen, lege strings blijven leeg (zodat checklist-checks weer afgaan).
  const updateBatch = (patch: any) => {
    if (!selB) return
    // Deze velden slaan bij elke toetsaanslag op, dus de auditregel wordt
    // samengevoegd tot één per veld zodra de gebruiker even stopt (zie
    // logAuditVeld). Zonder dit stond een gewijzigde tank, brouwdatum of
    // biernaam nergens in het logboek.
    for (const [veld, waarde] of Object.entries(patch)) {
      if (GEEN_AUDIT_VELDEN.has(veld)) continue
      logAuditVeld(setAuditLog, {
        entiteit: 'Batch', entiteit_id: selB.id, veld,
        oud: (selB as any)[veld], nieuw: waarde, context: selB.naam || '',
      })
    }
    setBat((prev: any[]) => prev.map((b: any) => b.id === selB.id ? {...b, ...patch} : b))
  }
  const commitNum = (key: string) => (v: string) => {
    const s = (v ?? '').trim()
    const val = s === '' ? '' : (isNaN(Number(s)) ? s : Number(s))
    const patch: any = { [key]: val }
    // Zelfde gedrag als de Batches-pagina: OG invullen berekent ook het
    // platogehalte (kubische benadering, alleen bij plausibele OG).
    if (key === 'OG' && typeof val === 'number' && val >= 1 && val <= 1.2) {
      const og = val
      patch.platogehalte = String(Math.round((-616.868 + 1111.14*og - 630.272*og*og + 135.997*og*og*og) * 10) / 10)
    }
    updateBatch(patch)
    // De FG ís een SG-meting: leg hem meteen vast in de metingenreeks, zodat de
    // grafiek en de stabiliteitstoets hem meenemen en je hetzelfde getal niet
    // twee keer hoeft in te tikken.
    if (key === 'FG') syncFgMeting(typeof val === 'number' && val > 0 ? val : null)
  }

  // Houdt de van de FG afgeleide meting (bron: 'fg') synchroon met het veld.
  const syncFgMeting = (fg: number | null) => {
    if (!selB) return
    const now = new Date()
    const tijd = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    setGistMetingen((prev: any[]) => metingenMetFg(prev || [], {
      batchId: selB.id, fg, datum: tod(), tijd, nieuwId: newId(prev || []),
    }))
  }

  // ABV vastzetten (opzet 5.3): de ABV voor accijns, THT-klasse en etiket.
  // De enige plek waar hij wordt vastgelegd (AbvVastzetten in Conditioneren);
  // het patch-deel komt uit `abvVastzetten` in utils/etiket.ts. Zelfde
  // logregel als vroeger, met vijf seconden terugweg.
  const zetAbvVast = (patch: {ABV: any, abv_definitief: boolean, abv_bron: any}) => {
    if (!selB) return
    const b = selB
    const vorig = {ABV: b.ABV, abv_definitief: b.abv_definitief, abv_bron: b.abv_bron}
    const regel = {id: newId(log || []), datum: tod(), type: 'abv_definitief', batch_id: b.id,
      referentie: `${Number(patch.ABV).toFixed(2)}%`}
    updateBatch(patch)
    setLog((prev: any[]) => [...(prev || []), regel])
    undo.plan(`abv-${b.id}`, t('abv_vast_undo').replace('{abv}', fmtAbv(patch.ABV, getLang())), () => {}, () => {
      updateBatch(vorig)
      setLog((prev: any[]) => (prev || []).filter((l: any) => l.id !== regel.id))
    })
  }
  // Corrigeren: de vastgezette ABV weer los (de waarde blijft staan). De
  // bevestiging zit in de knop.
  const maakAbvLos = () => updateBatch({ abv_definitief: false })

  // GN-goederencodes (accijns) — zelfde 4 codes als de afvul-registratie op de
  // oude pagina, herbruikt voor zowel het batch-gegevens-veld als het afvullen.
  const GN_OPTIES = [
    {v: '2203 00 01', l: t('gn_2203_00_01')},
    {v: '2203 00 09', l: t('gn_2203_00_09')},
    {v: '2206', l: t('gn_2206')},
    {v: '2202 91 00', l: t('gn_2202_91_00')},
  ]

  // Een product in een keuzelijst: naam (stijl), en "(gearchiveerd)" voor een
  // gearchiveerd product dat al gekozen was (utils/productKeten.ts →
  // productenVoorKeuze; een nieuw gearchiveerd product kies je niet meer).
  const productOptieLabel = (p: any, gearchiveerd: boolean) => {
    const basis = `${p.naam || t('lbl_naamloos')}${p.stijl ? ` (${p.stijl})` : ''}`
    return gearchiveerd ? t('product_keuze_gearchiveerd').replace('{naam}', basis) : basis
  }
  // De productkeuze bij deze batch: de producten van zijn recept bovenaan
  // (utils/batchKeten.ts → productenVoorBatchKeuze), gearchiveerde eruit — een
  // al gekozen gearchiveerd product blijft als huidige waarde zichtbaar.
  const productKeuzesVoorBatch = (gekozenId: any) =>
    productenVoorBatchKeuze(selB, producten, { batches: bat, recepten, gekozenId })

  // ── Batch-gegevens bewerken (inline in de detail) ──────────────────────────
  // Overgenomen van de oude Batches-pagina: naam/biernaam/stijl/nummer/liters/
  // product-koppeling/GN-code direct bewerkbaar. Product kiezen vult biernaam
  // en stijl. De GN-code niet: die staat op het artikel (per verpakking), een
  // product heeft er geen — kopiëren schreef alleen een lege waarde weg.
  const renderBatchGegevens = () => {
    if (!selB) return null
    return (
      <div id="batch-gegevens" className="bg-white rounded-xl shadow-card overflow-hidden scroll-mt-24">
        <SectionHeader open={gegevensOpen} onToggle={() => setGegevensOpen(o => !o)}
          rounded={gegevensOpen ? 'top' : 'full'} title={t('flow_batchgegevens')} />
        {gegevensOpen && (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Inp label={t('lbl_batch_number')} value={selB.batch_nummer || ''} onChange={(v: string) => updateBatch({ batch_nummer: v })} placeholder="B-2025-001" />
              <Inp label={t('lbl_name')} value={selB.naam || ''} onChange={(v: string) => updateBatch({ naam: v })} placeholder={t('ph_beer_name')} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-0.5">{t('nav_producten')}</label>
              <div className="flex gap-1">
                <select aria-label={t('nav_producten')} value={selB.product_id || ''} onChange={e => {
                  const pid = e.target.value ? Number(e.target.value) : ''
                  const prod = (producten || []).find((p: any) => p.id === pid)
                  updateBatch({ product_id: pid || '', biernaam: prod?.naam || selB.biernaam, stijl: prod?.stijl || selB.stijl })
                }} className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1.5 text-sm bg-white t-input">
                  <option value="">{t('ph_biernaam_koppeling')}</option>
                  <ProductOpties keuzes={productKeuzesVoorBatch(selB.product_id)}
                    label={k => productOptieLabel(k.product, k.gearchiveerd)} />
                </select>
                {selB.product_id && (
                  <button type="button" onClick={() => updateBatch({ product_id: '', biernaam: '' })}
                    className="px-2 py-1 text-gray-400 hover:text-red-500 border border-gray-300 rounded text-sm">✕</button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Inp label={t('lbl_biernaam')} value={selB.biernaam || ''} onChange={(v: string) => updateBatch({ biernaam: v })} />
              <Inp label={t('lbl_style')} value={selB.stijl || ''} onChange={(v: string) => updateBatch({ stijl: v })} placeholder={t('ph_beer_style')} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Inp label={t('lbl_liters_fermented')} type="number" value={selB.liter_vergist ?? ''} onChange={commitNum('liter_vergist')} placeholder="0" />
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-0.5">{t('lbl_gn_code')}</label>
                <select aria-label={t('lbl_gn_code')} value={selB.gn_code || ''} onChange={e => updateBatch({ gn_code: e.target.value })}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm bg-white t-input">
                  <option value="">—</option>
                  {GN_OPTIES.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Logboek (activiteitenlog per batch) — overgenomen van de Batches-pagina ─
  const renderLogboek = () => {
    if (!selB) return null
    const TYPE: Record<string, any> = {
      gebruik:      {icon: <Icon n="package" />, label: t('batch_log_ingredient'),   cls: 'text-blue-700 bg-blue-50'},
      terugboeking: {icon: '↩',  label: t('batch_log_type_return'),  cls: 'text-orange-700 bg-orange-50'},
      afvullen:     {icon: <Icon n="beer" />, label: t('log_type_afvullen'),      cls: 'text-green-700 bg-green-50'},
      uitslaan:     {icon: <Icon n="truck" />, label: t('log_type_uitslaan'),      cls: 'text-purple-700 bg-purple-50'},
      verkoop:      {icon: <Icon n="receipt" />, label: t('log_type_verkoop'),     cls: 'text-emerald-700 bg-emerald-50'},
      afboeking:    {icon: <Icon n="trash" />, label: t('log_type_afboeking'),     cls: 'text-red-700 bg-red-50'},
      rebrand:      {icon: '↪',  label: t('log_type_rebrand'),       cls: 'text-blue-700 bg-blue-50'},
      status:       {icon: <Icon n="refresh" />, label: t('lbl_status'),             cls: 'text-gray-700 bg-gray-100'},
      aangemaakt:   {icon: <Icon n="sparkles" />, label: t('batch_log_type_created'), cls: 'text-indigo-700 bg-indigo-50'},
      gewijzigd:    {icon: '✎', label: t('batch_log_type_changed'), cls: 'text-orange-700 bg-orange-50'},
      hygiene:      {icon: <Icon n="brush" />, label: t('batch_log_type_hygiene'), cls: 'text-teal-700 bg-teal-50'},
      ccp:          {icon: <Icon n="target" />, label: 'CCP',                        cls: 'text-blue-700 bg-blue-50'},
    }
    const bLog = (log || []).filter((l: any) => l.batch_id === selB.id).slice().reverse()
    if (!bLog.length) return null
    return (
      <div className={`bg-white rounded-xl shadow-card ${logIngeklapt ? '' : 'overflow-hidden'}`}>
        <SectionHeader open={!logIngeklapt} onToggle={() => setLogIngeklapt(v => !v)}
          rounded={logIngeklapt ? 'full' : 'top'} title={t('batch_log')} info={bLog.length} />
        {!logIngeklapt && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500 bg-gray-50">
                <tr>
                  <th className="px-3 py-1.5 text-left">{t('lbl_date')}</th>
                  <th className="px-3 py-1.5 text-left">{t('lbl_type')}</th>
                  <th className="px-3 py-1.5 text-left">{t('batch_log_description')}</th>
                  <th className="px-3 py-1.5 text-right">{t('lbl_quantity')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {bLog.map((l: any) => {
                  const typeInfo = TYPE[l.type] || {icon: '•', label: l.type || '—', cls: 'text-gray-600 bg-gray-100'}
                  const omschr = l.ingredient_naam
                    ? l.ingredient_naam + (l.lotnummer ? ` · lot: ${l.lotnummer}` : '')
                    : l.verpakking_type || l.referentie || '—'
                  const qty = l.hoeveelheid != null
                    ? `${fmt(l.hoeveelheid)} ${l.eenheid || ''}${l.referentie && l.type !== 'gebruik' ? ` (${l.referentie})` : ''}`.trim()
                    : '—'
                  return (
                    <tr key={l.id} className="hover:bg-gray-50">
                      <td className="px-3 py-1.5 text-xs text-gray-500 whitespace-nowrap">{l.datum || '—'}</td>
                      <td className="px-3 py-1.5">
                        <span className={`inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded ${typeInfo.cls}`}>
                          {typeInfo.icon} {typeInfo.label}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-xs">{omschr}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-xs text-gray-700">{qty}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  // ── Recept opnieuw toepassen ──────────────────────────────────────────────
  // Eerst een recept kiezen met de gedeelde ReceptKiezer (dezelfde regel als
  // het blad "Wat brouw je?": je producten, de andere recepten in gebruik, het
  // archief via zoeken; een versie is een keuze bij het recept, nooit een eigen
  // regel). Dan staat in het blad wat er vervangen wordt en bevestig je in de
  // knop zelf. Het recept van de batch staat gemarkeerd.
  const renderReceptPicker = () => {
    if (!receptPickerOpen || !selB) return null
    const sluit = () => setReceptPickerOpen(false)
    const blokkade = receptToepassenBlokkade()
    if (blokkade) {
      return (
        <Blad titel={t('batch_kop_recept_opnieuw')} onSluit={sluit} laag>
          <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">{blokkade}</div>
        </Blad>
      )
    }
    const gekozen: any = pickerKeuze ? (recepten || []).find((r: any) => String(r.id) === pickerKeuze) || null : null
    if (!gekozen) {
      return (
        <ReceptKiezer titel={t('batch_kop_recept_opnieuw')} recepten={recepten} batches={bat} producten={producten}
          verborgen={receptenVerborgen} gearchiveerdeTags={receptenGearchiveerdeTags} metVersies metVerborgen
          gekozenId={selB.recept_versie_id || selB.recept_id || null}
          voorraad={{ lots, ingredienten: ing }} vandaag={tod()}
          onKies={k => {
            const id = k.versieId || k.receptId
            const r = (recepten || []).find((x: any) => String(x.id) === id) || null
            if (!r) return
            kiesPickerRecept(String(r.id))
            // Gekozen onder een product (Jouw producten): dat product, net als in het blad.
            if (k.productId != null) {
              setPickerProduct(productKeuzeNaKies(productBijPlannen(r, { producten, batches: bat, recepten, batch: selB }), k.productId, null))
            }
          }}
          onSluit={sluit} />
      )
    }
    const label = gekozen.versie && (gekozen.is_huidige === false || gekozen.parent_id)
      ? `${gekozen.naam || ''} · ${gekozen.versie}` : (gekozen.naam || '')
    return (
      <Blad titel={t('batch_kop_recept_opnieuw')} onSluit={sluit} laag>
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{t('batch_sync_recept_gevolg').replace('{recept}', label)}</p>
          <PlanProductKeuze
            plan={productBijPlannen(gekozen, { producten, batches: bat, recepten, batch: selB })}
            keuze={pickerProduct} onKeuze={k => { setPickerProduct(k); setPickerFout(null) }}
            standaardNaam={gekozen.naam || ''} recepten={recepten} producten={producten} />
          {pickerFout && (
            <div role="alert" className="text-xs px-2 py-1.5 rounded border border-orange-200 bg-orange-50 text-orange-700">{pickerFout}</div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Btn v="secondary" onClick={() => kiesPickerRecept(null)}>{t('batch_sync_ander_recept')}</Btn>
            <BevestigKnop v="primary" vraag={t('batch_sync_recept_vraag')}
              onBevestig={() => applyReceptToBatch(gekozen)}>{t('batch_sync_recept_toepassen')}</BevestigKnop>
          </div>
        </div>
      </Blad>
    )
  }

  // ── Vergistingsschema: stap-navigatie (zelfde gedrag als Dashboard) ────────
  const batchClimate = selB?.tank && haInst?.enabled && haInst?.climates_enabled
    ? (haInst?.climates || []).find((c: any) => c.tank === selB.tank)
    : null

  const stuurClimateTemp = async (temp: number) => {
    if (!batchClimate?.entity || isNaN(temp)) return
    try {
      await haCallService('climate', 'set_temperature', { entity_id: batchClimate.entity, temperature: temp })
    } catch { /* stil — TempControl toont fouten bij handmatig sturen */ }
  }

  const gaNaarStap = (nieuweIdx: number) => {
    if (!selB) return
    const profiel: any[] = Array.isArray(selB.vergistingsprofiel) ? selB.vergistingsprofiel : []
    if (nieuweIdx < 0 || nieuweIdx >= profiel.length) return
    const stap = profiel[nieuweIdx]
    const nowIso = new Date().toISOString()
    updateBatch({ vergisting_stap_idx: nieuweIdx, vergisting_stap_start: nowIso })
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', omschrijving: `Vergistingsstap → ${nieuweIdx + 1}: ${stap.type || ''} ${stap.temp}°C`})
    const tempNum = Number(stap.temp)
    if (!isNaN(tempNum) && stap.temp !== '' && stap.temp != null) stuurClimateTemp(tempNum)
  }

  // ── Cold-crash (zelfde gedrag als het Dashboard) ───────────────────────────
  // Start een cold-crash op de geselecteerde batch: legt target/ramp vast, zet
  // de eerste setpoint-stap en laat de server-tick daarna elk uur verder
  // afbouwen. Startpunt van de ramp: huidig climate-setpoint, anders de
  // gemeten tanktemperatuur, anders het target (nooit per ongeluk warmer).
  // De vraag vooraf zit in de knop (BevestigKnop, `coldCrashVraag`).
  const coldCrashVraag = (): string => {
    const vraag = coldcrashInst?.enabled
      ? t('dashboard_coldcrash_confirm').replace('{t}', String(coldcrashInst.target_temp))
      : t('dashboard_coldcrash_confirm_off')
    // CCP 1 hoort vóór het koelen: zeg het in de knop, blokkeer niet.
    const vrij = selB && actueleVrijgave(haccpVrijgaven || [], selB.id)?.oordeel === 'vrijgegeven'
    return vrij ? vraag : `${t('haccp_ccp1_koelen_eerst')} ${vraag}`
  }
  // Alleen met bier in de tank: elke fasekaart is te openen, en koelen zette ook
  // een geplande of afgevulde batch in Conditioneren.
  const magKoelen = selB?.status === 'Vergisten' || selB?.status === 'Conditioneren'
  const startColdCrash = async () => {
    if (!selB || !magKoelen) return
    const target = Number(coldcrashInst?.target_temp ?? 2)
    const ramp = Number(coldcrashInst?.ramp_per_uur ?? 1)
    const nowIso = new Date().toISOString()
    const tankTemp = selB.tank != null ? haTankTemps?.[selB.tank] : undefined
    let startTemp = (typeof tankTemp === 'number' && !isNaN(tankTemp)) ? tankTemp : target
    if (batchClimate?.entity) {
      try {
        const st = await haGetState(batchClimate.entity)
        const sp = st?.attributes?.temperature
        if (typeof sp === 'number' && !isNaN(sp)) startTemp = sp
      } catch { /* stil — val terug op tanktemp/target */ }
    }
    const firstStep = Math.max(target, Math.round((startTemp - ramp) * 100) / 100)
    // Vergistingsstap doorspoelen: alle stappen boven het target zijn door de
    // crash heen gehaald; spring naar de eerste stap op/onder target. Nooit
    // regresseren.
    const profiel: any[] = Array.isArray(selB.vergistingsprofiel) ? selB.vergistingsprofiel : []
    const huidigeIdx = Math.max(0, Math.min(Math.max(0, profiel.length - 1), Number(selB.vergisting_stap_idx ?? 0)))
    let stapPatch: Record<string, any> = {}
    if (profiel.length > 0) {
      const eersteOpTarget = profiel.findIndex((s: any) => {
        const tn = Number(s?.temp)
        return !isNaN(tn) && tn <= target
      })
      const doelIdx = eersteOpTarget >= 0 ? eersteOpTarget : profiel.length - 1
      const nieuweIdx = Math.max(huidigeIdx, doelIdx)
      if (nieuweIdx !== huidigeIdx) stapPatch = { vergisting_stap_idx: nieuweIdx, vergisting_stap_start: nowIso }
    }
    // Batch die nog in Vergisten staat gaat mee naar Conditioneren — de
    // server-tick verwerkt alleen batches in die status.
    const statusPatch = selB.status !== 'Conditioneren' ? { status: 'Conditioneren' } : {}
    updateBatch({ cold_crash_datum: nowIso, cold_crash_target: target, cold_crash_ramp: ramp, cold_crash_laatste_stap: nowIso, ...stapPatch, ...statusPatch })
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', omschrijving: `Cold-crash gestart → ${target}°C (${ramp}°C/u), eerste stap ${firstStep}°C`})
    if (batchClimate?.entity) stuurClimateTemp(firstStep)
  }

  const stopColdCrash = () => {
    if (!selB) return
    updateBatch({ cold_crash_datum: undefined, cold_crash_target: undefined, cold_crash_ramp: undefined, cold_crash_laatste_stap: undefined })
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', omschrijving: 'Cold-crash gestopt'})
  }

  // ── Tankverplaatsing ───────────────────────────────────────────────────────
  // Bier gaat een andere tank in: dezelfde claimregel als de stap naar
  // Vergisten (tankClaimCheck) — een tank zonder geregistreerde status is niet
  // aantoonbaar ontsmet. Anders dan daar blijft het bij een verplaatsing een
  // harde blokkade: er zit al bier in, en dat gaat alleen een ontsmette tank in.
  // Waarom de gekozen tank niet kan (bezet, niet aantoonbaar ontsmet) — de
  // knop staat dan uit met deze reden ernaast, in plaats van een alert().
  const tankMoveBlokkade = (doelId: string): string | null => {
    if (!selB || !doelId || doelId === selB.tank) return null
    const doelTank = (tanks || []).find((tk: any) => tk.id === doelId)
    if (!doelTank) return null
    const claim = tankClaimCheck(doelId, selB.id, bat, tankStatussen)
    if (claim.reden === 'bezet') {
      return t('err_tank_occupied').replace('{tank}', doelId).replace('{name}', claim.bezetter?.naam || '')
    }
    if (claim.reden === 'niet_ontsmet') {
      const stLabel = claim.status
        ? (t(TANK_REINIGING_LABEL_KEY[claim.status] || '') || claim.status)
        : t('dash_tank_status_onbekend')
      return t('err_tank_not_sanitized').replace('{tank}', doelTank.naam || doelId).replace('{status}', stLabel)
    }
    return null
  }
  // Tot de stap naar Vergisten is de tank alleen gereserveerd en vrij om te
  // wisselen. Daarna zit er bier in: dan loopt het via Tank verplaatsen (ontsmet?
  // oude tank vuil, historie), ook als je een eerdere fasekaart openklapt.
  const tankVrijTeKiezen = selB?.status === 'Gepland' || selB?.status === 'Brouwen'
  const tankVast = (
    <div>
      <p className="text-xs font-semibold text-gray-500 mb-1">{t('flow_chk_tank')}</p>
      <p className="text-sm text-gray-800">{selB?.tank || '—'}</p>
      <p className="text-xs text-gray-500 mt-0.5">{t('tank_wissel_via_verplaatsen')}</p>
    </div>
  )
  const verplaatsTank = () => {
    if (!selB || !moveTankTarget) return
    const doelTank = (tanks || []).find((tk: any) => tk.id === moveTankTarget)
    if (!doelTank) return
    const blokkade = tankMoveBlokkade(moveTankTarget)
    if (blokkade) { setTankMoveFout(blokkade); return }
    setTankMoveFout(null)
    const oudeTank = selB.tank || '—'
    const oudeStatus = selB.status
    const nieuweStatus = (doelTank.soort === 'bright' || doelTank.soort === 'barrel') && oudeStatus === 'Vergisten'
      ? 'Conditioneren'
      : oudeStatus
    const nieuweHistorie = appendTankHistorie(selB, moveTankTarget, tod(), nieuweStatus)
    if (selB.tank && selB.tank !== moveTankTarget) {
      const res = markTankVuilBijVertrek(selB.tank, tankStatussen, tankLog, tod())
      if (res.changed) { setTankStatussen(res.statussen); setTankLog(res.log) }
    }
    setBat((prev: any[]) => prev.map((b: any) => b.id === selB.id ? {...b, tank: moveTankTarget, status: nieuweStatus, tank_historie: nieuweHistorie} : b))
    const ref = nieuweStatus !== oudeStatus
      ? `${t('lbl_tank')}: ${oudeTank} → ${moveTankTarget} | ${oudeStatus} → ${nieuweStatus}`
      : `${t('lbl_tank')}: ${oudeTank} → ${moveTankTarget}`
    addLog({type: 'gewijzigd', batch_id: selB.id, referentie: ref})
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd', velden: {tank: {oud: oudeTank, nieuw: moveTankTarget}, ...(nieuweStatus !== oudeStatus ? {status: {oud: oudeStatus, nieuw: nieuweStatus}} : {})}, omschrijving: ref})
    setMoveTankTarget('')
  }

  // ── Verliesregistratie (compacte variant; vernietigingsflow via Batches) ──
  const addVerlies = () => {
    if (!selB) return
    const liter = Number(verliesForm.liter)
    if (!liter || isNaN(liter)) return
    const nieuw = {
      id: newId(verliesRegistraties || []),
      batch_id: selB.id,
      datum: verliesForm.datum || tod(),
      bron: verliesForm.bron,
      liter,
      notitie: verliesForm.notitie || '',
      created_at: new Date().toISOString(),
    }
    setVerliesRegistraties((prev: any[]) => [...(prev || []), nieuw])
    const bronLbl = VERLIES_BRONNEN.find(b => b.key === nieuw.bron)?.label
    logAudit(auditLog, setAuditLog, {entiteit: 'Verliesregistratie', entiteit_id: nieuw.id, actie: 'aangemaakt', omschrijving: `Batch ${selB?.naam || ''}: ${liter}L ${bronLbl ? t(bronLbl) : nieuw.bron}`})
    setVerliesForm({...verliesForm, liter: '', notitie: ''})
  }
  // De vraag zit in de knop (BevestigKnop).
  const deleteVerlies = (id: number) => {
    logAudit(auditLog, setAuditLog, {entiteit: 'Verliesregistratie', entiteit_id: id, actie: 'verwijderd', omschrijving: `Batch ${selB?.naam || ''}`})
    setVerliesRegistraties((prev: any[]) => (prev || []).filter((r: any) => r.id !== id))
  }

  // ── Carbonatie (compacte variant van de Batches-sessie-flow) ──────────────
  const co2SensorOn = !!(haInst?.co2_enabled && haInst?.co2_entity)
  // Tussen de controle hieronder en het opslaan zit een uitlezing van de weegschaal:
  // een tweede tik in die tijd gaf twee actieve sessies.
  const carbBezig = React.useRef(false)
  const startCarbSessie = async () => {
    if (carbBezig.current) return
    carbBezig.current = true
    try { await startCarbSessieEcht() } finally { carbBezig.current = false }
  }
  const startCarbSessieEcht = async () => {
    if (!selB) return
    const batchLiter = Number(selB.liter_vergist || 0)
    // Waarom er geen sessie start, staat onder de knop (carbFout).
    if (!batchLiter) { setCarbFout(t('carb_no_batch_liter')); return }
    const actief = (carbSessies || []).find((s: any) => s.batch_id === selB.id && s.status === 'actief')
    if (actief) { setCarbFout(t('carb_already_active')); return }
    setCarbFout(null)
    const sensorTempRaw = selB.tank != null ? haTankTemps?.[selB.tank] : undefined
    const sensorTemp = typeof sensorTempRaw === 'number' && !isNaN(sensorTempRaw) ? sensorTempRaw : null
    const vols = Number(carbForm.doel_co2_vol) || defaultCarbVols(selB.stijl)
    const temp = carbForm.tank_temp_c === '' ? (sensorTemp ?? 2) : Number(carbForm.tank_temp_c)
    const verliesFactor = (carbForm.methode === 'stone' ? (Number(carbForm.verlies_factor) || 0) : 0) / 100
    const now = new Date()
    const nieuw: any = {
      id: newId(carbSessies || []),
      batch_id: selB.id,
      methode: carbForm.methode,
      start_datum: tod(),
      start_tijd: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      doel_co2_vol: vols,
      tank_temp_c: temp,
      batch_liter: batchLiter,
      verlies_factor: verliesFactor,
      doel_druk_bar: carbDrukBar(vols, temp),
      doel_co2_gram_opgelost: co2GramOpgelost(vols, batchLiter),
      doel_co2_gram_verbruik: co2GramTotaalVerbruik(vols, batchLiter, verliesFactor),
      status: 'actief',
      created_at: new Date().toISOString(),
    }
    // CO₂-bewaking: leg het flesgewicht bij start vast (gram). Bij een mislukte
    // uitlezing vult de server het nulpunt later zelf in.
    if (co2SensorOn && carbForm.co2_bewaking !== false) {
      nieuw.co2_monitoring = true
      try {
        const d = await haGetState(haInst.co2_entity)
        const raw = parseFloat(d.state)
        // Standaard kg (consistent met de server); gram alleen als expliciet zo ingesteld.
        if (!isNaN(raw)) nieuw.start_cilinder_gram = (haInst.co2_unit || 'kg') === 'g' ? raw : raw * 1000
      } catch {}
    }
    setCarbSessies((prev: any[]) => (prev || []).some((s: any) => s.batch_id === nieuw.batch_id && s.status === 'actief') ? prev : [...(prev || []), nieuw])
    logAudit(auditLog, setAuditLog, {entiteit: 'Carbonatiesessie', entiteit_id: nieuw.id, actie: 'aangemaakt', omschrijving: `Batch ${selB.naam || ''}: ${vols} vols @ ${temp}°C (${carbForm.methode})`})
    setCarbForm(emptyCarb)
  }
  const voltooiCarbSessie = (actief: any) => {
    if (!actief || !selB) return
    const now = new Date()
    const patch: any = {
      status: 'voltooid',
      eind_datum: tod(),
      eind_tijd: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    }
    if (carbComplete.werkelijke_druk_bar !== '') patch.werkelijke_druk_bar = Number(carbComplete.werkelijke_druk_bar)
    if (carbComplete.verbruikt_co2_gram !== '') patch.verbruikt_co2_gram = Number(carbComplete.verbruikt_co2_gram)
    if (carbComplete.gemeten_co2_vol !== '') patch.gemeten_co2_vol = Number(carbComplete.gemeten_co2_vol)
    if (carbComplete.opmerking) patch.opmerking = carbComplete.opmerking
    setCarbSessies((prev: any[]) => (prev || []).map((s: any) => s.id === actief.id ? {...s, ...patch} : s))
    logAudit(auditLog, setAuditLog, {entiteit: 'Carbonatiesessie', entiteit_id: actief.id, actie: 'gewijzigd', velden: {status: {oud: 'actief', nieuw: 'voltooid'}}, omschrijving: `Batch ${selB.naam || ''}: voltooid`})
    setCarbComplete(emptyCarbComplete)
  }
  // Afbreken en verwijderen: de vraag zit in de knop (BevestigKnop).
  const afbreekCarbSessie = (actief: any) => {
    if (!actief || !selB) return
    const now = new Date()
    setCarbSessies((prev: any[]) => (prev || []).map((s: any) => s.id === actief.id ? {
      ...s, status: 'afgebroken', eind_datum: tod(),
      eind_tijd: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    } : s))
    logAudit(auditLog, setAuditLog, {entiteit: 'Carbonatiesessie', entiteit_id: actief.id, actie: 'gewijzigd', velden: {status: {oud: 'actief', nieuw: 'afgebroken'}}, omschrijving: `Batch ${selB.naam || ''}: afgebroken`})
    setCarbComplete(emptyCarbComplete)
  }
  const deleteCarbSessie = (id: number) => {
    if (!selB) return
    setCarbSessies((prev: any[]) => (prev || []).filter((s: any) => s.id !== id))
    logAudit(auditLog, setAuditLog, {entiteit: 'Carbonatiesessie', entiteit_id: id, actie: 'verwijderd', omschrijving: `Batch ${selB.naam || ''}`})
  }

  // ── Afvulregistratie (zelfde voorraad/voorcalc-gedrag als BatchesPage) ────
  const vpVoorraad = (vp: any) => verpakkingVoorraad(vp, onderdelen)

  /** Alle controles vóór een afvulling — product, verpakking en aantal,
   *  verpakkingsvoorraad (fout), tankvolume en de ABV (waarschuwing) — zonder
   *  iets weg te schrijven en zonder alert()/confirm() (utils/afvulControle.ts).
   *  Het achteraf vastleggen vraagt dit vóórdat het de sessie en de
   *  (append-only) CCP-registraties wegschrijft; een waarschuwing bevestig je
   *  daar, net als hier, in de knop. */
  const controleerAfvulling = (velden: any): AfvulControle => afvulControle(velden, {
    batch: selB, verpakkingen, onderdelen, afvullingen: av, verliesRegistraties, gistMetingen,
  })

  /** Schrijft één afvulling weg: verpakkingsvoorraad af, accijns-voorcalculatie
   *  bevriezen, log- en auditregels. Gedeeld door de live-registratie en het
   *  achteraf vastleggen van een hele sessie — die laatste levert zijn eigen
   *  sessie, datum en tijd aan, want dan is het afvullen al gebeurd. Vraagt
   *  zelf niets: de controles zitten in controleerAfvulling.
   *  Geeft false terug als er niets is weggeschreven. */
  const boekAfvulling = (velden: any, sessie: any): boolean => {
    if (!selB) return false
    const n = Number(velden.hoeveelheid)
    const vp = (verpakkingen || []).find((v: any) => v.id === Number(velden.verpakking_id))
    if (!vp || !(n > 0)) return false
    // Verpakkingsvoorraad af; verwijderen boekt met dezelfde helpers terug.
    if (verpakkingGebruiktOnderdelen(vp)) {
      setOnderdelen((prev: any[]) => onderdelenNaMutatie(prev, vp, -n))
    } else {
      setVerpakkingen((prev: any[]) => verpakkingenNaMutatie(prev, vp, -n))
    }
    const avId = newId(av || [])
    const prodId = Number(velden.product_id)
    const pArt = prodId ? (productArtikelen || []).find((a: any) => a.product_id === prodId && Number(a.verpakking_id) === Number(velden.verpakking_id)) : null
    const avArtKey = `${selB?.biernaam || selB?.naam || ''}|||${vp.naam || velden.verpakking_type || ''}`.toLowerCase()
    const avArt = pArt || (artikelen || []).find((a: any) => a.key?.toLowerCase() === avArtKey)
    const voorcalc = berekenVoorcalcVoorAfvulling(
      { inhoud_per_eenheid: Number(velden.inhoud_per_eenheid), hoeveelheid: n, aantal: n },
      selB,
      accijnsInst,
      velden.datum || tod()
    )
    // Rust er een veiligheidsincident op deze batch of lotcode, dan komt dit bier
    // geblokkeerd binnen (utils/incident.ts).
    setAv((prev: any[]) => [...(prev || []), blokkeerNieuweAfvulling({
      id: avId,
      batch_id: selB.id,
      ...velden,
      // Sessie, lotcode en tijdstip: nodig om bij een afgekeurde sluitcontrole
      // te bepalen welke verpakkingen sinds de laatste goedkeuring gemaakt zijn.
      sessie_id: sessie?.id,
      lotcode: sessie?.lotcode,
      // Achteraf vastleggen levert het werkelijke tijdstip aan; live is dat nu.
      tijd: velden.tijd || new Date().toTimeString().slice(0, 5),
      tht: sessie?.tht ?? velden.tht,
      product_id: prodId,
      artikel_sku: avArt?.artikelnummer || null,
      verpakking_id: Number(velden.verpakking_id),
      inhoud_per_eenheid: Number(velden.inhoud_per_eenheid),
      hoeveelheid: n,
      voorcalc_accijns_per_eenheid: voorcalc.perEenheid,
      voorcalc_accijns_totaal: voorcalc.totaal,
      voorcalc_tarief_snapshot: voorcalc.snapshot,
      // Quarantaine tot de houdtest, en een etiket dat er pas na de vrijgave
      // op gaat: niet te koop tot het zover is (utils/houdtest.ts).
      ...afvulVlaggen(sessie, {verkoopvrijgaven: verkoopVrijgaven, etiketcontroles: haccpEtiketcontroles, productId: prodId}),
    }, haccpIncidenten)])
    const prod = (producten || []).find((p: any) => p.id === prodId)
    addLog({type: 'afvullen', batch_id: selB.id, batch_naam: selB?.naam || '', afvulling_id: avId,
      verpakking_type: vp.naam || velden.verpakking_type, hoeveelheid: n, eenheid: 'stuks',
      referentie: `${(n * Number(velden.inhoud_per_eenheid || 0)).toFixed(1)}L`,
      omschrijving: `${selB?.naam || ''} — ${prod?.naam ? prod.naam + ' · ' : ''}${vp.naam || velden.verpakking_type || ''} × ${n} (${Number(velden.inhoud_per_eenheid || 0).toFixed(1)}L)`})
    logAudit(auditLog, setAuditLog, {entiteit: 'Afvulling', entiteit_id: avId, actie: 'aangemaakt', omschrijving: `${selB?.naam || ''}: ${n}× ${vp.naam || velden.verpakking_type || ''}`})
    return true
  }

  // `bevestigd`: de waarschuwingen van de controle (tankvolume, ABV) zijn in
  // de knop bevestigd.
  const doAfvullen = (bevestigd = false) => {
    if (!selB) return
    setAfvulMelding(null)
    // CCP 1 — geen verpakking zonder vrijgave. Batches die al afgevuld waren
    // vóór de invoering van dit systeem vallen buiten de blokkade.
    const legacy = isLegacyBatch(selB.id, av || [])
    const vrijgaveBlok = magAfvullen(selB.id, haccpVrijgaven || [])
    if (!vrijgaveBlok.toegestaan && !legacy) {
      setAfvulMelding(`${t('haccp_ccp1_titel')}: ${blokkadeSamenvatting(vrijgaveBlok)}`)
      return
    }
    // Verpakken gebeurt binnen een sessie: die draagt de lotcode en de
    // sluitcontroles waaraan de verpakkingen straks te koppelen zijn — en de
    // etiketcontrole (CCP 3) van precies het product dat je nu afvult.
    const sessie = actieveSessie(afvulSessies || [], selB.id, actieveSessieId)
    const sessieBlok = magAfvullingRegistreren(sessie, haccpSluitcontroles || [],
      haccpEtiketcontroles || [], avF.product_id)
    if (!sessieBlok.toegestaan && !legacy) {
      setAfvulMelding(`${t('haccp_sessie_titel')}: ${blokkadeSamenvatting(sessieBlok)}`)
      return
    }
    const controle = controleerAfvulling(avF)
    if (controle.fout) { setAfvulMelding(afvulMeldingTekst(controle.fout, t)); return }
    if (controle.waarschuwingen.length && !bevestigd) return
    if (!boekAfvulling(avF, sessie)) return
    // Binnen een sessie blijft de verpakking staan: die komt uit de sessie en
    // wordt niet per afvulling opnieuw gekozen.
    setAvF({...emptyAvF, product_id: avF.product_id, ...(sessie ? {
      verpakking_id: avF.verpakking_id, verpakking_type: avF.verpakking_type,
      inhoud_per_eenheid: avF.inhoud_per_eenheid,
    } : {})})
  }

  // Afvulling verwijderen — de enige correctieweg (een afvulling is niet te
  // bewerken). Niet zolang er uitleveringen, uitslagen, afboekingen of picks
  // van open orders aan hangen: dan verdween uitgeslagen bier uit de voorraad
  // terwijl de accijns bleef staan, of wees een pick naar niets. Geen vraag
  // vooraf maar vijf seconden terugweg (UndoBar); pas bij uitvoeren gaat de
  // afvulling weg, komt de verpakkingsvoorraad terug en verdwijnt de
  // 'afvullen'-regel uit het voorraadlog.
  const afvullingUndoId = (id: number) => `afvulling-${id}`
  const delAv = (id: number) => {
    const redenen = afvullingVerwijderBlokkade(id, verwijderData)
    // Waarom niet, staat onder de lijst (in plaats van een alert()).
    if (redenen.length) {
      setAvLijstFout(t('err_afvulling_verwijder_gekoppeld').replace('{redenen}', verwijderRedenTekst(redenen)))
      return
    }
    setAvLijstFout(null)
    const afv = (av || []).find((a: any) => a.id === id)
    if (!afv) return
    const batchNaam = selB?.naam || ''
    const label = t('undo_afvulling_verwijderd')
      .replace('{n}', String(afv.hoeveelheid ?? afv.aantal ?? ''))
      .replace('{verpakking}', afv.verpakking_naam || afv.verpakking_type || '')
    undo.plan(afvullingUndoId(id), label, () => {
      boekVerpakkingTerug([afv])
      setLog((prev: any[]) => (prev || []).filter((l: any) => !(l.type === 'afvullen' && l.afvulling_id === id)))
      logAudit(auditLog, setAuditLog, {entiteit: 'Afvulling', entiteit_id: id, actie: 'verwijderd', omschrijving: `Batch ${batchNaam}`})
      setAv((prev: any[]) => (prev || []).filter((a: any) => a.id !== id))
    })
  }

  // ── Een batch in de route die er niet (meer) is ───────────────────────────
  // Een oude of afgekapte link, of een batch die intussen verwijderd is: dat
  // zeggen, met de weg naar de lijst. Zolang de batches nog laden: niets.
  if (!selB && sel != null) {
    if (!_fetchedKeys.has('batches')) return null
    return (
      <LegeStaat icoon="search" titel={t('route_niet_gevonden_titel')} tekst={t('route_niet_gevonden_batch')}>
        <Btn v="secondary" onClick={() => setSel(null, { vervang: true })}>{t('route_naar_lijst').replace('{lijst}', t('nav_batches'))}</Btn>
      </LegeStaat>
    )
  }

  // Geen batch in de route: dan staat de lijst er (BatchesPage, App.tsx) — hier niets.
  if (!selB) return null

  // ── Detail: gedeelde afleidingen ──────────────────────────────────────────
  const mijnBi = (bi || []).filter((x: any) => x.batch_id === selB.id)
  const mijnMetingen = (gistMetingen || []).filter((m: any) => m.batch_id === selB.id)
  // Tellingen gaan over de metingen die je zélf hebt ingevoerd: de HA-sensor
  // schrijft elke 10 minuten een temperatuurmeting weg, dus het totaal zegt
  // niets over hoe vaak er echt gemeten is.
  const handmatigeMetingen = mijnMetingen.filter((m: any) => !m.auto)
  // Starttijdstip van de vergisting voor de X-as van de grafiek — zelfde
  // afleiding als op de Batches-pagina (tank_historie, anders batch.datum).
  const vergistStartTs: number | null = (() => {
    const hist: any[] = Array.isArray(selB.tank_historie) ? selB.tank_historie : []
    const entry = hist.find((h: any) => h?.status === 'Vergisten')
    const iso = entry?.from || selB.datum
    if (!iso) return null
    const ts = new Date(`${iso}T00:00`).getTime()
    return isNaN(ts) ? null : ts
  })()
  const mijnAv = (av || []).filter((a: any) => a.batch_id === selB.id)
  const mijnVerlies = (verliesRegistraties || []).filter((v: any) => v.batch_id === selB.id)
  const mijnCarb = (carbSessies || []).filter((c: any) => c.batch_id === selB.id)
  const afgevuldL = mijnAv.reduce((s: number, a: any) =>
    s + (Number(a.inhoud_per_eenheid ?? a.inhoud_liter) || 0) * (Number(a.hoeveelheid) || 0), 0)
  const afgevuldStuks = mijnAv.reduce((s: number, a: any) => s + (Number(a.hoeveelheid) || 0), 0)
  const verliesL = mijnVerlies.reduce((s: number, v: any) => s + (Number(v.liter) || 0), 0)

  // ── Etiket & website (opzet hoofdstuk 5) ──────────────────────────────────
  // De gegevens voor de etiketkaart, de regel "Alcohol voor accijns en THT" en
  // de strook in de kop. Alle getallen en oordelen komen uit utils/etiket.ts
  // (via utils/etiketKaart.ts); hier wordt alleen verzameld. De THT van de
  // eerste sessie wordt voorspeld op de verwachte afvuldatum — voor een batch
  // die over tijd is op vandaag, niet op een datum die al geweest is.
  const verwachtAfvullen = verwachteAfvulDatum(selB, Number(planningInst?.conditioneren_dagen ?? 14))
  const etiketData: EtiketKaartData = {
    recepten, batchIngredienten: bi, ingredienten: ing, lots, afvulSessies, afvullingen: av,
    productArtikelen, verpakkingen, haccpInst, batches: bat, producten, brouwerij: breweryDetails,
    afvulDatum: verwachtAfvullen && verwachtAfvullen > tod() ? verwachtAfvullen : tod(),
    vandaag: tod(),
  }
  const etiketW = etiketWaarden(selB, etiketData)
  // Loopt de webshop achter op het etiket van een product van deze batch?
  // Alleen te zeggen als er een bewaarde webshopstand is (anders onbekend).
  // De dienst vergelijkt met dezelfde Bevat-regel als de push (de etiketten
  // die nog op voorraad liggen).
  const etiketWebsite: Record<number, any> = Object.fromEntries((producten || [])
    .filter((p: any) => productIdsVoorBatch(selB).includes(Number(p.id)) || Number(p.id) === Number(batchProduct))
    .map((p: any) => [Number(p.id), etiketDienst
      ? etiketDienst.website(p)
      : websiteOordeelVoorProduct(p, productArtikelen, {recepten, ingredienten: ing})]))
  const doelStrook = ['Gepland', 'Brouwen', 'Vergisten'].includes(selB.status)
    ? etiketDoelStrook(etiketW, t, getLang()) : ''

  // ── De volgende stap (de ActieBalk op de telefoon) ────────────────────────
  // Dezelfde beslissing als de knop op de tankkaart en in de lijst Batches
  // (utils/volgendeStap.ts); hoe de balk hem hier uitvoert staat in
  // utils/batchActieBalk.ts. Een overgang gaat langs dezelfde toets als de
  // knop onder de fasekaart (`faseOvergang`).
  const stap = volgendeStap(selB, {
    vandaag: tod(), conditionerenDagen: Number(planningInst?.conditioneren_dagen ?? 14),
    batchTakenItems: batchTakenItems || [], batchTakenGroepen: batchTakenGroepen || [],
    batchIngredienten: bi, ingredienten: ing, lots, recepten, gistMetingen, dryHops,
    vrijgaven: haccpVrijgaven, afvulSessies, afvullingen: av, verkoopVrijgaven,
    etiketKleur: batchEtiket(selB, etiketData).status.kleur, abvWaarde: etiketW.abv.waarde,
  })
  const ovToets = (() => {
    const ov = faseOvergang()
    return ov ? {naar: STATUSSEN[ov.volgende], blokkade: ov.blokkade, vraag: ov.vraag} : null
  })()
  const balk: BalkStap | null = telefoon ? balkStap(stap, selB.status, ovToets) : null
  // Een plek op deze pagina: de fase open, de stapkaart open, erheen scrollen
  // (dezelfde aankomst als vanaf de lijst, utils/batchesLijst.ts → batchAankomst).
  const gaNaarPlek = (fase: string, sectie: string | null) => {
    const plek = batchAankomst(selB.status, fase, sectie)
    if (!plek) return
    setOpenFasen([plek.faseIdx])
    if (plek.stap) setOpenStappen(prev => ({...prev, [`${plek.faseIdx}:${plek.stap}`]: true}))
    const anker = plek.anker
    if (anker && typeof document !== 'undefined') {
      setTimeout(() => document.getElementById(anker)?.scrollIntoView({behavior: 'smooth', block: 'start'}), 150)
    }
  }
  const balkLabel = (b: BalkStap): string => b.actie.soort === 'abv' && etiketW.abv.waarde != null
    ? `${t('stap_abv_vastzetten')} · ${fmtAbv(etiketW.abv.waarde, getLang())}`
    : `${vul(t(stap.labelSleutel), stap.labelParams)}${b.opent ? ' ›' : ''}`
  const balkUitvoeren = (b: BalkStap) => {
    const a = b.actie
    if (a.soort === 'overgang') { gaNaarFase(STATUSSEN.indexOf(a.naar)); return }
    if (a.soort === 'meting') { setMetingBladOpen(true); return }
    if (a.soort === 'abv') {
      // Dezelfde handeling als de knop in de regel "Alcohol voor accijns en
      // THT" (met dezelfde terugweg); kan dat niet, dan naar die regel.
      const r = abvVastzetten(etiketW.abv)
      if (r.ok) zetAbvVast(r.patch)
      else gaNaarPlek(STATUSSEN[abvRegelFase], 'abv')
      return
    }
    if (a.soort === 'etiket') {
      // De dialoog voor het product van de batch; zonder product of dienst: naar de etiketkaart.
      const pid = batchProduct ?? productIdsVoorBatch(selB)[0] ?? null
      if (etiketDienst && pid != null) etiketDienst.open({productId: Number(pid), batchId: selB.id})
      else gaNaarPlek(stap.doel?.fase || selB.status, 'etiket')
      return
    }
    gaNaarPlek(a.fase, a.sectie)
  }

  // "Artikel maken" op de etiketkaart: een verpakking van deze batch heeft
  // voor het product nog geen artikel. Het artikel komt er meteen (zonder SKU
  // en prijs — die vul je aan op de productpagina), met vijf seconden terugweg.
  const maakArtikel = (productId: number, verpakkingId: number) => {
    if (!setProductArtikelen) return
    const vp = (verpakkingen || []).find((v: any) => Number(v.id) === Number(verpakkingId))
    const bestaat = (productArtikelen || []).some((a: any) =>
      Number(a.product_id) === Number(productId) && Number(a.verpakking_id) === Number(verpakkingId))
    if (!vp || bestaat) return
    const art = {
      id: newId(productArtikelen || []), product_id: Number(productId), verpakking_id: Number(verpakkingId),
      verpakking_naam: vp.naam || '', verpakking_type: vp.type || vp.naam || '', inhoud_liter: vp.inhoud_liter || '',
      artikelnummer: '', ean: '', verkoopprijs: '', btw_pct: standaardBtwPct(btwInst, btwTarieven),
      omschrijving: '', gn_code: '',
    }
    setProductArtikelen((prev: any[]) => [...(prev || []), art])
    const prodNaam = (producten || []).find((p: any) => Number(p.id) === Number(productId))?.naam || ''
    logAudit(auditLog, setAuditLog, {entiteit: 'Artikel', entiteit_id: art.id, actie: 'aangemaakt',
      omschrijving: `${prodNaam} — ${vp.naam || ''}`})
    undo.plan(`artikel-${art.id}`, t('etiket_artikel_gemaakt').replace('{verpakking}', vp.naam || ''), () => {}, () => {
      setProductArtikelen((prev: any[]) => (prev || []).filter((a: any) => a.id !== art.id))
      logAudit(auditLog, setAuditLog, {entiteit: 'Artikel', entiteit_id: art.id, actie: 'verwijderd',
        omschrijving: `${prodNaam} — ${vp.naam || ''}`})
    })
  }

  // De regel "Alcohol voor accijns en THT" staat bovenaan Conditioneren. Staat
  // de batch al in Afvullen zonder vastgezette ABV en zonder sessie of
  // afvulling (de Brewfather-sync zette de status door, of de batch stond daar
  // al vóór de poort), dan staat hij óók bovenaan Afvullen: daar houdt de poort
  // de eerste sessie tegen, en daar zet je hem dan vast. Er is steeds één fase
  // open, dus één element met dit id.
  const abvRegelInAfvullen = selB.status === 'Afgevuld' && !!abvVastgezetBlokkade(selB, afvulSessies, av)
  const abvRegelFase = STATUSSEN.indexOf(abvRegelInAfvullen ? 'Afgevuld' : 'Conditioneren')
  const abvRegel = () => (
    <div id="abv-vastzetten" className="scroll-mt-24">
      <AbvVastzetten abv={etiketW.abv} onVastzetten={zetAbvVast} onLosmaken={maakAbvLos}
        heeftAfvullingen={mijnAv.length > 0} labOpen={abvLabOpen} onLabOpen={setAbvLabOpen}
        alleenLezen={selB.status === 'Gesloten'} zonderKnop={balk?.actie.soort === 'abv'} />
    </div>
  )
  // "ABV handmatig (lab)" in het ⋯-menu van de kaart: open die regel met het
  // labveld.
  const openAbvLab = () => {
    setOpenFasen(prev => prev.includes(abvRegelFase) ? prev : [abvRegelFase])
    setAbvLabOpen(true)
    setTimeout(() => document.getElementById('abv-vastzetten')?.scrollIntoView({behavior: 'smooth', block: 'start'}), 50)
  }

  // De etiketkaart staat in Conditioneren zodra de FG gemeten is, bovenaan
  // Afvullen (boven de checklist) en in Gereed (alleen-lezen, vóór het
  // financieel resultaat). Van Gepland t/m Vergisten staat de strook in de kop.
  const etiketKaartVoor = (faseStatus: string) => {
    const toon = (faseStatus === 'Conditioneren' && Number(selB.FG) > 0)
      || faseStatus === 'Afgevuld' || faseStatus === 'Gesloten'
    if (!toon) return null
    const gereed = selB.status === 'Gesloten'
    return (
      <EtiketKaart modus="batch" batch={selB} data={etiketData} website={etiketWebsite}
        alleenLezen={gereed} inklapbaar
        onEtiketBijwerken={etiketDienst ? (pid: number | null) => {
          if (pid != null) etiketDienst.open({productId: pid, batchId: selB.id})
        } : undefined}
        onNaarWebshop={etiketDienst?.webshopAan ? (pid: number | null) => {
          if (pid != null) etiketDienst.open({productId: pid, batchId: selB.id, stap: 'webshop'})
        } : undefined}
        onArtikelMaken={setProductArtikelen ? maakArtikel : undefined}
        onAbvLab={!gereed && !(selB.abv_definitief && Number(selB.ABV) > 0) ? openAbvLab : undefined} />
    )
  }

  // De vaste brouwkosten (elektra, water, schoonmaak, overig) die de batch
  // niet zelf noteert, afgeleid uit de eigen brouwsels en de boekhouding
  // (utils/brouwKosten.ts: gemeten → boekhouding → handmatig → geen). Alleen
  // voor dit scherm en het dossier: nooit op de batch geschreven, nooit in de
  // W&V of de COGS (die rekenen zonder dit argument).
  const vasteKostenAfgeleid = () => brouwKosten({batches: bat, inkoopFacturen})

  // ── Batchdossier (PDF) ────────────────────────────────────────────────────
  // In de kop vanaf de brouwdag (SPEC E: ook tijdens het conditioneren, als
  // tussenstand — het dossier noemt de fase); compleet is het zodra het bier
  // in de verpakking zit (`batchIsAfgerond`). Een geplande batch heeft nog
  // niets om te rapporteren. Het rekenwerk staat in
  // utils/batchRapport.ts, de opmaak in components/BatchRapportExport.tsx —
  // hier alleen het verzamelen van de data en het afvangen van een fout.
  const dossierBeschikbaar = selB.status !== 'Gepland'
  const dossierRapport = () => bouwBatchRapport({
    batch: selB,
    batchIngredienten: bi, ingredienten: ing, lots,
    metingen: gistMetingen, afvullingen: av, verliesRegistraties,
    sessies: afvulSessies, sluitcontroles: haccpSluitcontroles,
    etiketcontroles: haccpEtiketcontroles, vrijgaven: haccpVrijgaven,
    verkoopvrijgaven: verkoopVrijgaven,
    afwijkingen: haccpAfwijkingen, notities: batchNotities,
    verpakkingen, onderdelen, producten, productArtikelen, artikelen,
    recepten, accijns: acc, log,
    // Voor de etiketkaart in het dossier en dezelfde vaste kosten als het
    // scherm (alleen hier en in Gereed, nooit in de W&V of de COGS).
    batches: bat, haccpInst, vasteKosten: vasteKostenAfgeleid(),
  })
  const dossierBriefhoofd = (): [any, string, string | null | undefined] =>
    [breweryDetails || {}, appName, factuurLogo || logo]

  const dossierPdf = async () => {
    if (dossierBezig) return
    setDossierBezig(true)
    setKopMelding(null)
    try {
      await downloadBatchDossierPdf(dossierRapport(), ...dossierBriefhoofd())
    } catch (e: any) {
      setKopMelding(t('batchdossier_fout').replace('{msg}', e?.message || String(e)))
    } finally {
      setDossierBezig(false)
    }
  }

  const fgDoel = Number(selB.FG) > 0 ? Number(selB.FG)
    : Number(selB.verwacht_fg) > 0 ? Number(selB.verwacht_fg)
    : (Number(batchRecept?.FG) > 0 ? Number(batchRecept?.FG) : null)

  // Verwachte (doel)waarde voor OG/FG/ABV: eerst het opgeslagen verwacht_*-veld
  // (recept-doel of Brewfather-schatting), anders het gekoppelde recept. Wordt
  // als placeholder getoond zolang de gebruiker de echte meetwaarde niet invult.
  const verwachtVoor = (key: string): string | null => {
    const vk: any = { OG: 'verwacht_og', FG: 'verwacht_fg', ABV: 'verwacht_abv' }[key]
    let v: any = vk && selB[vk] != null && selB[vk] !== '' ? selB[vk] : null
    if ((v == null || v === '') && batchRecept) v = ({ OG: batchRecept.OG, FG: batchRecept.FG, ABV: batchRecept.ABV } as any)[key]
    if (v == null || v === '' || !(Number(v) > 0)) return null
    // SG altijd met drie decimalen ("1.010", nooit "1.01").
    return key === 'ABV' ? String(v) : fmtSg(v)
  }

  // Doeltemperatuur uit het schema: cold-crash-target wint, anders de huidige
  // vergistingsstap.
  const schemaProfiel: any[] = Array.isArray(selB.vergistingsprofiel) ? selB.vergistingsprofiel : []
  const stapIdx = schemaProfiel.length
    ? Math.max(0, Math.min(schemaProfiel.length - 1, Number(selB.vergisting_stap_idx ?? 0)))
    : 0
  const doelTemp: number | null = selB.cold_crash_datum
    ? (Number(selB.cold_crash_target) || null)
    : (schemaProfiel.length && schemaProfiel[stapIdx]?.temp !== '' && schemaProfiel[stapIdx]?.temp != null
        ? Number(schemaProfiel[stapIdx].temp)
        : null)

  // ── Render-helpers per sectie ─────────────────────────────────────────────

  const renderTaken = (fase: string) => {
    const items = takenVoorFase(fase)
    if (!items.length) return null
    const checks = selB.taken_checks || {}
    const perGroep = groepenVoorFase(fase)
      .map((groep: any) => ({
        groep,
        items: items.filter((i: any) => i.group_id === groep.id).sort((a: any, b: any) => (a.volgorde || 0) - (b.volgorde || 0)),
      }))
      .filter(g => g.items.length > 0)
    const msgCls = reinigingMsg?.soort === 'warn'
      ? 'bg-orange-50 text-orange-700 border-orange-200'
      : reinigingMsg?.soort === 'info'
        ? 'bg-gray-50 text-gray-600 border-gray-200'
        : 'bg-green-50 text-green-700 border-green-200'
    return (
      <div className="space-y-3">
        {reinigingMsg && (
          <div className={`text-xs px-2 py-1.5 rounded border flex items-start gap-2 ${msgCls}`}>
            <span className="flex-1">{reinigingMsg.tekst}</span>
            <button onClick={() => setReinigingMsg(null)} className="opacity-60 hover:opacity-100">✕</button>
          </div>
        )}
        {perGroep.map(({groep, items: gItems}) => (
            <div key={groep?.id}>
              {perGroep.length > 1 && groep && (
                <div className="text-xs font-semibold text-gray-400 mb-1">{groep.naam}</div>
              )}
              <div className="space-y-1">
                {gItems.map((item: any) => {
                  // Legt dit vinkje ook een reiniging vast? Dan tonen we dat,
                  // zodat duidelijk is dat er in de logboeken wordt geschreven.
                  const regStatus = taakReinigingStatus(item)
                  return (
                    <label key={item.id} className="flex items-center gap-2 px-2 py-1.5 rounded border border-gray-100 bg-gray-50 cursor-pointer text-sm">
                      <input type="checkbox" checked={!!checks[item.id]} onChange={() => toggleCheck(item.id)} className="t-checkbox" />
                      <span className={checks[item.id] ? 'line-through text-gray-400' : 'text-gray-700'}>{taakLabel(item)}</span>
                      {regStatus && (
                        <span className="ml-auto text-[11px] px-1.5 py-0.5 rounded bg-green-100 text-green-700 whitespace-nowrap"
                          title={t('flow_ontsmet_registreert_title')}>
                          {t('flow_ontsmet_registreert').replace('{status}', t(TANK_REINIGING_LABEL_KEY[regStatus] || '') || regStatus)}
                        </span>
                      )}
                    </label>
                  )
                })}
              </div>
            </div>
          ))}
      </div>
    )
  }

  // Voorraadstatus-chip voor een ingredient-regel
  const VoorraadChip = ({row}: {row: any}) => {
    if (row.afgeboekt) {
      return <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700">✓ {t('ing_booked_suffix')}</span>
    }
    const voorraad = voorraadVoor(row)
    if (voorraad == null) {
      return <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">{t('flow_voorraad_onbekend')}</span>
    }
    const nodig = Number(row.hoeveelheid || 0)
    if (voorraad >= nodig - 0.001) {
      return <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700">{t('flow_voorraad_ok')}</span>
    }
    if (voorraad > 0.001) {
      return <span className="text-xs px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">
        {t('flow_voorraad_tekort').replace('{n}', r3(nodig - voorraad).toString()).replace('{unit}', row.eenheid || '')}
      </span>
    }
    return <span className="text-xs px-1.5 py-0.5 rounded bg-red-100 text-red-700">{t('flow_voorraad_geen')}</span>
  }

  // Koppel-pill achter de ingredientnaam in de afboek-tabel — afgekeken van de
  // Batches-pagina: koppel een receptregel aan een (alternatief) ingredient uit
  // de catalogus, zodat de voorraadcheck en lot-keuze dat ingredient volgen.
  const renderKoppelPill = (row: any) => {
    const explicit = !!row.ingredient_id
    const match = ingMatchVoor(row)
    if (row.afgeboekt) {
      // Historische regel: alleen tonen wat gekoppeld was, niet meer wijzigen.
      return explicit && match ? (
        <span className="text-xs px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 ml-2 align-middle"><Icon n="link" /> {match.naam}</span>
      ) : null
    }
    if (koppelRow === row.id) {
      return (
        <select autoFocus value={row.ingredient_id ?? ''}
          onClick={(e: any) => e.stopPropagation()}
          onBlur={() => setKoppelRow(null)}
          onChange={(e: any) => {
            const v = e.target.value
            koppelBatchIngGroep(row, v === '' ? null : Number(v))
            setKoppelRow(null)
          }}
          className="text-xs border rounded px-1 py-0.5 bg-white ml-2 align-middle">
          <option value="">{t('recipe_link_auto')}</option>
          {batchIngOptions(row.ingredient_type).map((i: any) => (
            <option key={i.id} value={i.id}>{i.naam}{i.fabrikant ? ` (${i.fabrikant})` : ''}</option>
          ))}
        </select>
      )
    }
    if (match && explicit) {
      return (
        <span onClick={(e: any) => { e.stopPropagation(); setKoppelRow(row.id) }}
          className="text-xs px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 cursor-pointer hover:bg-blue-100 ml-2 align-middle"
          title={t('recipe_link_edit')}>
          <Icon n="link" /> {match.naam}
        </span>
      )
    }
    if (!match) {
      // Geen catalogus-match: koppelen aan een bestaand ingredient, of het
      // ingredient direct aanmaken zodat er lots van afgeboekt kunnen worden.
      return (
        <>
          <button onClick={(e: any) => { e.stopPropagation(); setKoppelRow(row.id) }}
            className="text-xs px-1.5 py-0.5 rounded bg-orange-50 text-orange-600 hover:bg-orange-100 ml-2 align-middle">
            {t('recipe_link_none')}
          </button>
          <button onClick={(e: any) => { e.stopPropagation(); addIngFromBatch(row) }}
            title={t('batch_ingredient_add')}
            className="text-xs px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 ml-1 align-middle">
            + {t('batch_ingredient_add')}
          </button>
        </>
      )
    }
    return (
      <button onClick={(e: any) => { e.stopPropagation(); setKoppelRow(row.id) }}
        className="text-xs px-1 py-0.5 rounded text-gray-400 hover:bg-gray-100 ml-2 align-middle"
        title={t('recipe_link_edit')}><Icon n="link" /></button>
    )
  }

  // Normaliseer een gebruik-aanduiding ('Dry Hop' / 'dry-hop' → 'dryhop') zodat
  // recept- en batchregels op gebruik vergeleken kunnen worden.
  const normGebruik = (v: any) => String(v || '').toLowerCase().replace(/[^a-z]/g, '')

  // Bouw groepen van batch-ingredient-regels: alle regels van hetzelfde
  // ingredient (en hetzelfde gebruik) horen bij elkaar. Zo blijft een regel die
  // over meerdere lots is afgeboekt als één ingredient leesbaar.
  const bouwGroepen = (rows: any[]): any[] => {
    const groepen: any[] = []
    const index = new Map<string, any>()
    for (const x of rows) {
      const naamLc = String(x.ingredient_naam || '').toLowerCase()
      const key = `${x.ingredient_id ? `id:${x.ingredient_id}` : `naam:${naamLc}`}|${normGebruik(x.gebruik)}`
      let g = index.get(key)
      if (!g) {
        g = {key, naam: x.ingredient_naam, type: x.ingredient_type, eenheid: x.eenheid,
          gebruik: x.gebruik, rows: []}
        index.set(key, g)
        groepen.push(g)
      }
      g.rows.push(x)
    }
    return groepen
  }

  // Recept-hoeveelheid voor een groep (in de eenheid van de groep), zodat een
  // afwijkende batch-hoeveelheid subtiel zichtbaar wordt.
  const receptQtyVoorGroep = (g: any): number | null => {
    if (!batchRecept) return null
    const items = [
      ...(batchRecept.mout || []), ...(batchRecept.hop || []),
      ...(batchRecept.gist || []), ...(batchRecept.overig || []),
    ]
    const naamLc = String(g.naam || '').toLowerCase()
    const ids = new Set(g.rows.map((r: any) => r.ingredient_id).filter(Boolean))
    const gebruikG = normGebruik(g.gebruik)
    const match = items.filter((i: any) =>
      ((i.ingredient_id && ids.has(i.ingredient_id)) || String(i.naam || '').toLowerCase() === naamLc)
      && normGebruik(i.gebruik) === gebruikG)
    if (!match.length) return null
    let sum = 0
    for (const m of match) {
      const q = convertEenheid(Number(m.hoeveelheid || 0), m.eenheid || g.eenheid, g.eenheid)
      if (q === null) return null
      sum += q
    }
    return r3(sum)
  }

  const receptAfwijking = (afwijkend: boolean, receptQty: number | null, eenheid: string) => {
    if (!afwijkend || receptQty === null) return null
    return (
      <span className="text-xs t-accent-text whitespace-nowrap"
        title={t('batch_ing_recept_afwijking_title').replace('{n}', String(receptQty)).replace('{unit}', eenheid)}>
        ≠ {t('batch_ing_recept_afwijking').replace('{n}', String(receptQty)).replace('{unit}', eenheid)}
      </span>
    )
  }

  // Eén regel in de afboek-lijst: lot kiezen, (deels) afboeken en verwijderen.
  // `multi` = de regel zit in een groep die over meerdere lots verdeeld is; dan
  // staan naam en totalen al in de groepskop.
  const renderAfboekRij = (row: any, g: any, multi: boolean, afwijkend: boolean, receptQty: number | null) => {
    const ingMatch = ingMatchVoor(row)
    const rowLots = lotsVoor(row, ingMatch)
    const rowLot = (lots || []).find((l: any) => l.id === row.lot_id)
    // Kosten: vastgelegde kosten van de regel, of anders de lotprijs
    // (omgerekend naar de eenheid van de regel) × hoeveelheid.
    const kosten = batchRegelKosten(row, lots)
    // Dekt het gekozen lot de hele hoeveelheid? Zo niet: afboeken boekt het lot
    // leeg en laat een restregel achter voor een volgend lot.
    const selLotAvailBi = rowLot
      ? r3(convertEenheid(Number(rowLot.hoeveelheid || 0), rowLot.eenheid, row.eenheid) ?? Number(rowLot.hoeveelheid || 0))
      : 0
    const lotTekort = !!row.lot_id && !row.afgeboekt && selLotAvailBi < Number(row.hoeveelheid || 0) - 0.001
    return (
      <div key={row.id} className={`px-2 py-1.5 rounded border ${row.afgeboekt ? 'bg-green-50/50 border-green-100' : 'bg-white border-gray-200'}`}>
        <div className="flex items-center gap-2 text-sm">
          <span className="flex-1 min-w-0 truncate text-gray-700">
            {multi ? (
              <span className="text-xs text-gray-400">↳ {row.afgeboekt ? t('ing_booked_suffix') : t('flow_ing_deel_open')}</span>
            ) : (
              <>
                {row.ingredient_naam}
                {row.gebruik && <span className="ml-1 text-xs text-gray-400">({row.gebruik})</span>}
                {renderKoppelPill(row)}
              </>
            )}
          </span>
          {row.afgeboekt ? (
            <span className="text-gray-600 text-xs whitespace-nowrap">{row.hoeveelheid} {row.eenheid}</span>
          ) : (
            // Hoeveelheid aanpasbaar tot het afboeken (zoals in de batch flow).
            <span className="whitespace-nowrap text-xs text-gray-600">
              <input type="number" step="any" min="0" defaultValue={row.hoeveelheid}
                onBlur={e => commitBiHoeveelheid(row.id, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                title={t('batch_ing_qty_edit_title')}
                className="w-16 border border-gray-200 rounded px-1 py-0.5 text-right t-input" /> {row.eenheid}
            </span>
          )}
          {!multi && receptAfwijking(afwijkend, receptQty, g.eenheid)}
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {row.afgeboekt ? (
            <span className="text-xs text-green-700 font-medium">✓ {rowLot?.lotnummer || (row.lot_id ? `#${row.lot_id}` : '—')}</span>
          ) : rowLots.length > 0 ? (
            <select value={row.lot_id || ''}
              onChange={e => kiesLot(row, e.target.value ? Number(e.target.value) : null)}
              className={`border rounded px-1.5 py-0.5 text-xs bg-white t-input max-w-[14rem] ${lotTekort ? 'border-orange-300' : 'border-gray-200'}`}>
              <option value="">{t('ing_choose_lot')}</option>
              {rowLots.map((l: any) => {
                const avBi = r3(convertEenheid(Number(l.hoeveelheid || 0), l.eenheid, row.eenheid) ?? Number(l.hoeveelheid || 0))
                const dekt = avBi >= Number(row.hoeveelheid || 0) - 0.001
                const thtStr = l.houdbaarheid ? ` · ${t('lbl_tht')} ${l.houdbaarheid}` : ''
                return (
                  <option key={l.id} value={l.id}>
                    {dekt ? '' : '⚠ '}{l.lotnummer || `#${l.id}`} ({avBi} {row.eenheid}{thtStr})
                  </option>
                )
              })}
            </select>
          ) : (
            <span className="text-xs text-gray-400">—</span>
          )}
          {!row.afgeboekt && <VoorraadChip row={row} />}
          {lotTekort && (
            <span className="text-xs t-accent-text">
              {t('lot_partial_warning').replace('{n}', String(selLotAvailBi)).replace('{unit}', row.eenheid)}
            </span>
          )}
          <span className="ml-auto text-xs text-gray-600 whitespace-nowrap">{kosten !== null ? fmt(kosten) : ''}</span>
          {!row.afgeboekt && !!row.lot_id && (
            <button onClick={() => haalVanVoorraad(row)}
              className={`text-xs border rounded px-1.5 py-0.5 whitespace-nowrap ${lotTekort
                ? 't-back'
                : 'text-green-700 hover:text-green-900 bg-green-50 hover:bg-green-100 border-green-200'}`}>
              {lotTekort
                ? t('flow_lot_boek_deel').replace('{n}', String(selLotAvailBi)).replace('{unit}', row.eenheid)
                : t('batch_ingredient_book')}
            </button>
          )}
          {/* De vraag zit in de knop: een afgeboekte regel zegt wat er naar het lot teruggaat. */}
          <BevestigKnop v="ghost" s="sm" vraag={verwijderBiVraag(row)} onBevestig={() => verwijderBi(row)}
            title={t('flow_ing_verwijder_title')} cls="text-red-500 min-w-[40px] sm:min-w-0">✕</BevestigKnop>
        </div>
        {afboekFout?.id === row.id && (
          <div role="alert" className="mt-1 text-xs text-red-700">{afboekFout.tekst}</div>
        )}
      </div>
    )
  }

  // Afweeg/afboek-lijst: lot kiezen + per regel afboeken van de voorraad, met
  // groepering per ingredient zodat een over meerdere lots verdeelde regel
  // (deel-afboeking) als één geheel leesbaar blijft. Compacte twee-regel-rijen
  // i.p.v. een brede tabel, zodat alles ook op smalle schermen past.
  const renderAfboekTabel = (rows: any[], metToevoegen = false) => {
    // Totaal: som van bekende kosten over de getoonde regels.
    const totaal = rows.reduce((s: number, r: any) => s + (batchRegelKosten(r, lots) || 0), 0)
    return (
      <div>
        {rows.length === 0 && !metToevoegen ? (
          <div className="text-sm text-gray-400 italic">{t('flow_afboek_geen')}</div>
        ) : (
          <div className="space-y-1.5">
            {bouwGroepen(rows).map((g: any) => {
              const totalQty = r3(g.rows.reduce((s: number, r: any) => s + Number(r.hoeveelheid || 0), 0))
              const receptQty = receptQtyVoorGroep(g)
              const afwijkend = receptQty !== null && Math.abs(totalQty - receptQty) > 0.001
              const bookedQty = r3(g.rows.filter((r: any) => r.afgeboekt).reduce((s: number, r: any) => s + Number(r.hoeveelheid || 0), 0))
              const remainQty = r3(totalQty - bookedQty)
              const volledig = remainQty <= 0.001
              const multi = g.rows.length > 1
              if (!multi) return renderAfboekRij(g.rows[0], g, false, afwijkend, receptQty)
              const totalKost = g.rows.reduce((s: number, r: any) => s + (batchRegelKosten(r, lots) || 0), 0)
              return (
                <div key={g.key} className="rounded border border-orange-200 bg-orange-50/50">
                  <div className="px-2 pt-1.5 flex items-center gap-2 text-sm">
                    <span className="flex-1 min-w-0 truncate font-medium text-gray-800">
                      {g.naam}
                      {g.gebruik && <span className="ml-1 text-xs font-normal text-gray-400">({g.gebruik})</span>}
                      {renderKoppelPill(g.rows[0])}
                    </span>
                    <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">{totalQty} {g.eenheid}</span>
                  </div>
                  <div className="px-2 pb-1.5 pt-0.5 flex items-center gap-2 flex-wrap text-xs">
                    <span className="text-xs px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">
                      {t('flow_ing_lots_verdeeld').replace('{n}', String(g.rows.length))}
                    </span>
                    {bookedQty > 0 && <span className="text-green-700">✓ {bookedQty} {g.eenheid} {t('ing_booked_suffix')}</span>}
                    {volledig
                      ? <span className="text-green-600 font-semibold">· {t('batch_ingredient_all_booked')}</span>
                      : <span className="t-accent-text font-medium">· {t('batch_ingredient_still_needed')} {remainQty} {g.eenheid} {t('batch_ingredient_still_needed_text')}</span>}
                    {receptAfwijking(afwijkend, receptQty, g.eenheid)}
                    <span className="ml-auto font-semibold text-gray-700">{totalKost > 0 ? fmt(totalKost) : ''}</span>
                  </div>
                  <div className="px-1 pb-1 space-y-1">
                    {g.rows.map((row: any) => renderAfboekRij(row, g, true, afwijkend, receptQty))}
                  </div>
                </div>
              )
            })}
            {totaal > 0 && (
              <div className="flex items-center justify-end gap-2 pt-1 text-xs font-semibold">
                <span className="text-gray-500">{t('lbl_total')}</span>
                <span className="text-gray-700">{fmt(totaal)}</span>
              </div>
            )}
            {metToevoegen && (
              <div className="pt-1">
                <button type="button" onClick={() => setIngFormOpen(o => !o)}
                  className="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700">
                  <span className="text-gray-400">{ingFormOpen ? '▼' : '▶'}</span>
                  {t('batch_add_ingredient_btn')}
                </button>
                {ingFormOpen && (
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                    <select value={iForm.ingredient_id} onChange={e => {
                      const id = e.target.value
                      const o = (ing || []).find((i: any) => i.id === Number(id))
                      setIForm((f: any) => ({...f, ingredient_id: id, ingredient_naam: o ? o.naam : '', ingredient_type: o ? o.type : f.ingredient_type,
                        eenheid: o ? (String(o.type).toLowerCase() === 'mout' || String(o.type).toLowerCase() === 'suiker' ? 'kg' : 'g') : f.eenheid}))
                    }} className="col-span-2 sm:col-span-1 border border-gray-300 rounded px-2 py-1.5 text-sm bg-white t-input">
                      <option value="">{t('ing_choose_ingredient_opt')}</option>
                      {BUILTIN_ING_TYPES.map((ingTyp: string) => {
                        const r = [...(ing || []).filter((i: any) => i.type === ingTyp)].sort((a: any, b: any) => String(a.naam).localeCompare(String(b.naam), 'nl'))
                        return r.length ? <optgroup key={ingTyp} label={t('ing_type_' + ingTyp.toLowerCase())}>{r.map((i: any) => <option key={i.id} value={i.id}>{i.naam}{i.fabrikant ? ` (${i.fabrikant})` : ''}</option>)}</optgroup> : null
                      })}
                      <option value="custom">{t('ing_free_fill')}</option>
                    </select>
                    {iForm.ingredient_id === 'custom'
                      ? <Inp value={iForm.ingredient_naam} onChange={(v: string) => setIForm((f: any) => ({...f, ingredient_naam: v}))} placeholder={t('ph_ingredient_name')} />
                      : <div className="border border-gray-200 rounded px-2 py-1.5 text-sm text-gray-400 bg-gray-50 flex items-center">{iForm.ingredient_type ? t('ing_type_' + iForm.ingredient_type.toLowerCase()) : <span className="italic text-xs">type</span>}</div>}
                    <div className="flex gap-1">
                      <Inp type="number" value={iForm.hoeveelheid} onChange={(v: string) => setIForm((f: any) => ({...f, hoeveelheid: v}))} placeholder={t('ph_qty')} cls="flex-1" />
                      <Sel value={iForm.eenheid} onChange={(v: string) => setIForm((f: any) => ({...f, eenheid: v}))} opts={EENHEDEN.map((e: string) => ({v: e, l: t('unit_' + e.toLowerCase())}))} cls="w-20" />
                    </div>
                    <Btn s="sm" onClick={addBrouwIng}>{t('settings_tank_add_btn')}</Btn>
                    {ingFout && <div role="alert" className="col-span-2 sm:col-span-4 text-xs text-red-700">{ingFout}</div>}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  // Recept & doelen (Gepland) — receptinfo + ingrediëntenlijst met voorraadcheck.
  const renderReceptKaart = () => {
    const doelen: [string, any][] = batchRecept ? [
      [t('batch_info_og'), fmtSg(batchRecept.OG, '')], [t('batch_info_fg'), fmtSg(batchRecept.FG, '')],
      [t('bier_veld_abv'), Number(batchRecept.ABV) > 0 ? `${Number(batchRecept.ABV).toFixed(1)}%` : ''],
      [t('bier_veld_ibu'), batchRecept.IBU], [t('flow_recept_volume'), batchRecept.batch_size ? `${batchRecept.batch_size} L` : ''],
    ] : []
    return (
      <div className="space-y-3">
        {batchRecept ? (
          <>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-semibold text-gray-800">{batchRecept.naam}</span>
              {batchRecept.stijl && <span className="text-xs text-gray-500">{batchRecept.stijl}</span>}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {doelen.filter(([, v]) => v !== '' && v != null).map(([l, v]) => (
                <div key={l} className="rounded bg-gray-50 border border-gray-100 px-2 py-1.5">
                  <div className="text-xs font-semibold text-gray-400">{l}</div>
                  <div className="text-sm font-bold text-gray-700">{v}</div>
                </div>
              ))}
            </div>
            {Array.isArray(batchRecept.maischprofiel) && batchRecept.maischprofiel.length > 0 && (
              <div className="text-xs text-gray-500">
                <span className="font-semibold">{t('recipe_mash_profile')}:</span>{' '}
                {batchRecept.maischprofiel.map((s: any, i: number) =>
                  `${s.naam || s.type || t('lbl_stap_n').replace('{n}', String(i + 1))} ${s.temp}°C/${s.tijd}'`).join(' → ')}
              </div>
            )}
          </>
        ) : (
          <div className="text-sm text-gray-400 italic">{t('flow_recept_geen')}</div>
        )}
        {/* Ingrediënten met voorraadstatus */}
        <div>
          <div className="text-xs font-semibold text-gray-400 mb-1">{t('flow_sectie_ingredienten')}</div>
          {mijnBi.length === 0 ? (
            <div className="text-sm text-gray-400 italic">{t('flow_afboek_geen')}</div>
          ) : (
            // Compact: twee kolommen op desktop en per ingredient twee regels
            // (naam + hoeveelheid boven, type/gebruik + voorraadstatus onder),
            // zodat lange lijsten in één oogopslag passen.
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {mijnBi.map((row: any) => (
                <div key={row.id} className="px-2 py-1.5 rounded border border-gray-100 bg-gray-50 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-gray-700">{row.ingredient_naam}</span>
                    <span className="text-xs text-gray-500 whitespace-nowrap">{row.hoeveelheid} {row.eenheid}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-gray-400 truncate">{row.ingredient_type}{row.gebruik ? ` · ${row.gebruik}` : ''}</span>
                    <VoorraadChip row={row} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Vergistingsschema met stap-navigatie + dag-voortgang.
  const renderVergistingsSchema = () => {
    const profiel = schemaProfiel
    const receptProfiel: any[] = Array.isArray(batchRecept?.vergistingsprofiel) ? batchRecept!.vergistingsprofiel : []
    if (!profiel.length) {
      return (
        <div>
          <div className="text-sm text-gray-400 italic">{t('flow_schema_geen')}</div>
          {receptProfiel.length > 0 && (
            <div className="mt-2">
              <Btn s="sm" v="secondary" onClick={() => updateBatch({ vergistingsprofiel: receptProfiel })}>
                {t('flow_schema_overnemen')}
              </Btn>
            </div>
          )}
        </div>
      )
    }
    // Afgeleide tijdlijn via de gedeelde util: startmoment huidige stap,
    // dagen-in-stap, of de stap gereed is, en de geprojecteerde einddatums.
    const nu = Date.now()
    const stapStartMs = huidigeStapStartMs(selB)
    const doelDagen = stapDoelDagen(profiel[stapIdx])
    const dagen = dagenInStap(stapStartMs, nu)
    const gereed = stapIsGereed(stapStartMs, doelDagen, nu)
    const proj = vergistProjectie(profiel, stapIdx, stapStartMs)
    const laatsteStap = stapIdx >= profiel.length - 1
    const fmtMs = (ms: number | null): string => ms != null ? fmtD(new Date(ms).toISOString()) : ''
    const stapNaam = profiel[stapIdx]?.type || t('lbl_stap_n').replace('{n}', String(stapIdx + 1))
    return (
      <div>
        {/* 'Stap gereed'-oproep: de geplande duur is bereikt, controleer en ga door. */}
        {gereed && (
          <div className="mb-3 rounded-lg t-panel p-3">
            <div className="flex items-center gap-2 text-sm font-semibold" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>
              <span className="inline-block w-2 h-2 rounded-full animate-pulse" style={{backgroundColor: 'var(--t-accent)'}}></span>
              {t('flow_stap_gereed_titel').replace('{stap}', stapNaam)}
            </div>
            <div className="text-xs text-gray-600 mt-1">
              {laatsteStap
                ? t('flow_stap_gereed_laatste')
                : t('flow_stap_gereed_tekst').replace('{dagen}', String(doelDagen))}
            </div>
            {!laatsteStap && (
              <div className="mt-2">
                <Btn s="sm" onClick={() => gaNaarStap(stapIdx + 1)}>{t('flow_stap_gereed_knop')} →</Btn>
              </div>
            )}
          </div>
        )}
        {dagen != null && doelDagen != null && (
          <div className={`text-xs mb-2 ${gereed ? 'text-orange-600 font-medium' : 'text-gray-400'}`}>
            {t('flow_schema_dag_x').replace('{x}', String(Math.floor(dagen) + 1)).replace('{y}', String(doelDagen))}
            {proj.stappen[stapIdx]?.eindMs != null && (
              <span> · {t('flow_schema_stap_verwacht').replace('{datum}', fmtMs(proj.stappen[stapIdx].eindMs))}</span>
            )}
          </div>
        )}
        <div className="space-y-1">
          {profiel.map((s: any, i: number) => {
            const actief = i === stapIdx
            const gedaan = i < stapIdx
            const eindMs = proj.stappen[i]?.eindMs ?? null
            return (
              <div key={i} className={`flex items-center gap-2 px-2 py-1.5 rounded border text-sm ${
                actief ? 't-panel border-transparent font-medium' : gedaan ? 'bg-gray-50 border-gray-100 text-gray-400' : 'bg-white border-gray-100 text-gray-600'}`}>
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                  gedaan ? 'bg-green-100 text-green-700' : actief ? 't-btn-text' : 'bg-gray-100 text-gray-400'}`}
                  style={actief ? {backgroundColor: 'var(--t-accent)'} : undefined}>
                  {gedaan ? '✓' : i + 1}
                </span>
                <span className="flex-1">{s.type || t('lbl_stap_n').replace('{n}', String(i + 1))}</span>
                <span className="text-xs whitespace-nowrap">{s.temp !== '' && s.temp != null ? `${s.temp}°C` : '—'}</span>
                <span className="text-xs text-gray-400 whitespace-nowrap text-right">
                  <span>{s.tijd ? t('duur_dagen_kort').replace('{n}', String(s.tijd)) : ''}{s.ramp ? ` · ${t('duur_uren_kort').replace('{n}', String(s.ramp))}` : ''}</span>
                  {eindMs != null && <span className="block text-xs text-gray-400">→ {fmtMs(eindMs)}</span>}
                </span>
              </div>
            )
          })}
        </div>
        {proj.verwachtKlaarMs != null && (
          <div className="text-xs text-gray-500 mt-2">
            {t('flow_schema_verwacht_klaar').replace('{datum}', fmtMs(proj.verwachtKlaarMs))}
          </div>
        )}
        {(() => {
          // Volledige tijdpad tot verpakken: gistingsschema + conditioneringstijd.
          const vp = verpakProjectie(selB, Number(planningInst?.conditioneren_dagen ?? 14))
          if (vp.verpakkenMs == null) return null
          return (
            <div className="mt-1 text-xs font-semibold" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>
              {t('flow_verwacht_verpakken')}: {fmtMs(vp.verpakkenMs)}
              <span className="text-gray-400 font-normal"> · {t('flow_tijdpad_detail')
                .replace('{gist}', String(vp.fermentDagen)).replace('{cond}', String(vp.condDagen))}</span>
            </div>
          )
        })()}
        <div className="flex items-center gap-2 mt-2">
          {stapIdx > 0 && (
            <Btn v="secondary" s="sm" onClick={() => gaNaarStap(stapIdx - 1)}>← {t('flow_schema_vorige')}</Btn>
          )}
          {stapIdx < profiel.length - 1 && (
            <Btn s="sm" onClick={() => gaNaarStap(stapIdx + 1)}>{t('flow_schema_volgende')} →</Btn>
          )}
          {batchClimate && <span className="text-xs text-gray-400">{t('flow_schema_climate_hint')}</span>}
        </div>
      </div>
    )
  }

  // Bovenaan Vergisten en Conditioneren: per grootheid de meting met zijn doel
  // (utils/batchKerncijfers.ts), en die tegels zijn ook de knoppen van de
  // lijnen in de grafiek (utils/grafiekLijnen.ts).
  const renderKern = (faseStatus: string) => {
    const sensorRaw = selB.tank != null ? haTankTemps?.[selB.tank] : undefined
    const drukRaw = selB.tank != null ? haTankDruk?.[selB.tank] : undefined
    const og = Number(selB.OG) > 0 ? Number(selB.OG) : null
    // Het doel: het setpoint dat de server bij de laatste temperatuurmeting
    // van de koeling las (het werkelijke), anders het schema of de cold crash.
    const laatsteTemp = laatsteMetingMet(mijnMetingen, 'temp')
    const laatsteSp = laatsteMetingMet(mijnMetingen, 'setpoint')
    const spNu = laatsteSp && laatsteTemp && laatsteSp.datum === laatsteTemp.datum && laatsteSp.tijd === laatsteTemp.tijd
      ? laatsteSp.waarde : null
    // De doeldruk van nu: een lopende carbonatiesessie.
    const carbNu = (carbSessies || []).find((c: any) => c && c.batch_id === selB.id && c.status === 'actief')
    const metDruk = (haInst?.druk_sensors || [])
      .some((d: any) => d?.entity && selB.tank != null && String(d.tank) === String(selB.tank))
    const cijfers = batchKerncijfers({
      og, fgDoel, doelTemp: spNu ?? doelTemp,
      sg: laatsteMetingMet(mijnMetingen, 'sg'),
      sensorTemp: typeof sensorRaw === 'number' ? sensorRaw : null,
      metingTemp: laatsteTemp,
      // Live van de druksensor, anders de laatste automatische meting.
      druk: typeof drukRaw === 'number' ? drukRaw : null,
      metingDruk: laatsteMetingMet(mijnMetingen, 'druk'),
      drukDoel: carbNu ? Number(carbNu.doel_druk_bar) : null,
      ph: laatsteMetingMet(mijnMetingen, 'ph'),
    })
    // De lijnen naast SG en temperatuur: OG en (verwachte) FG, het setpoint
    // van de koeling (of het doel van nu), en de doeldruk van het carboneren.
    const tsLijst = mijnMetingen.map((m: any) => new Date(`${m.datum}T${m.tijd || '00:00'}`).getTime())
      .filter((x: number) => Number.isFinite(x))
    const eindMs = tsLijst.length ? Math.max(...tsLijst) : Date.now()
    const startMs = Math.min(vergistStartTs ?? Infinity, tsLijst.length ? Math.min(...tsLijst) : eindMs)
    const huidig = schemaDoel(selB)
    const fgGemeten = Number(selB.FG) > 0
    const setpoint = setpointTrappen(mijnMetingen, { doel: huidig.doel, sindsMs: huidig.doelSindsMs }, { startMs, eindMs })
    const drukSetpoint = drukSetpointTrappen(carbSessies, selB.id, eindMs)
    const beschikbaar = beschikbareLijnen({ metingen: mijnMetingen, og, fg: fgDoel, setpoint, drukSetpoint })
    const grafiek = mijnMetingen.length >= 2
      ? (uit: GrafiekLijn[]) => (
        <FermentatieGrafiek metingen={mijnMetingen} startTs={vergistStartTs} uit={uit}
          og={og} fg={fgDoel != null ? { waarde: fgDoel, verwacht: !fgGemeten } : null}
          setpoint={setpoint} drukSetpoint={drukSetpoint} />
      )
      : null
    return <KernKaart cijfers={cijfers} fg={fgDoel} grafiek={grafiek} beschikbaar={beschikbaar}
      metDruk={metDruk} zonderAbv={faseStatus === 'Conditioneren'} />
  }

  // Compacte verliesregistratie (bron 'afgekeurd' loopt via de Batches-pagina
  // vanwege de verplichte Douane-vernietigingsflow).
  const renderVerlies = (bronDefault: string) => {
    const bronnen = VERLIES_BRONNEN.filter(b => b.key !== 'afgekeurd')
    return (
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <input type="date" value={verliesForm.datum}
            onChange={e => setVerliesForm((f: any) => ({...f, datum: e.target.value}))}
            className="border border-gray-200 rounded px-2 py-1 text-xs t-input" />
          <Sel value={verliesForm.bron || bronDefault}
            onChange={(v: string) => setVerliesForm((f: any) => ({...f, bron: v || bronDefault}))}
            opts={bronnen.map(b => ({v: b.key, l: t(b.label)}))}
            cls="w-36" />
          <Inp type="number" step="0.1" placeholder={t('batch_verlies_liter_label')}
            value={verliesForm.liter}
            onChange={(v: string) => setVerliesForm((f: any) => ({...f, liter: v}))}
            cls="w-28" />
          <Inp placeholder={t('batch_verlies_notitie')} value={verliesForm.notitie}
            onChange={(v: string) => setVerliesForm((f: any) => ({...f, notitie: v}))}
            cls="flex-1 min-w-[140px]" />
          <Btn s="sm" onClick={addVerlies} disabled={!verliesForm.liter}>{t('batch_verlies_add')}</Btn>
        </div>
        {mijnVerlies.length > 0 && (
          <div className="space-y-1">
            {mijnVerlies.slice().sort((a: any, b: any) => String(b.datum || '').localeCompare(String(a.datum || ''))).map((r: any) => {
              const bronLbl = VERLIES_BRONNEN.find(b => b.key === r.bron)?.label
              return (
                <div key={r.id} className="flex items-center gap-2 px-2 py-1 rounded bg-gray-50 border border-gray-100 text-xs text-gray-600">
                  <span className="text-gray-400">{fmtD(r.datum)}</span>
                  <span className="font-medium">{bronLbl ? t(bronLbl) : r.bron}</span>
                  <span>{Number(r.liter).toFixed(1)} L</span>
                  {r.notitie && <span className="flex-1 truncate italic text-gray-400">{r.notitie}</span>}
                  {!r.vernietiging_status && (
                    <BevestigKnop v="ghost" s="sm" vraag={t('batch_verlies_confirm_delete')} onBevestig={() => deleteVerlies(r.id)}
                      title={t('btn_delete')} cls="ml-auto text-gray-400 hover:text-red-500 min-w-[40px] sm:min-w-0">✕</BevestigKnop>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {/* Afgekeurd bier gaat langs de Douane: een eigen stroom (VernietigingSection). */}
        {magBatchSchrijven && (
          <button type="button" onClick={() => toonExtra('afgekeurd')}
            className="mt-2 text-sm font-medium t-accent-text hover:underline min-h-tap sm:min-h-0">
            {t('batch_kop_afgekeurd')}
          </button>
        )}
      </div>
    )
  }

  // Volledige carbonatiesessie-flow (start → actief → voltooien/afbreken) met
  // stijl-richtlijn, CO₂-massa, live cilinderbewaking en sessiehistorie —
  // dezelfde gegevens en opties als de carbonatie op BatchesPage.
  const renderCarbonatie = () => {
    const actief = mijnCarb.find((c: any) => c.status === 'actief')
    const voltooid = mijnCarb.filter((c: any) => c.status === 'voltooid')
    const afgebroken = mijnCarb.filter((c: any) => c.status === 'afgebroken')
    const afgerond = [...voltooid, ...afgebroken].sort((a: any, b: any) => {
      const ka = (a.eind_datum || a.start_datum || '') + (a.eind_tijd || a.start_tijd || '')
      const kb = (b.eind_datum || b.start_datum || '') + (b.eind_tijd || b.start_tijd || '')
      return kb.localeCompare(ka)
    })

    // Pre-fill defaults voor een nieuwe sessie. De batch-stijl kan worden
    // overschreven met een handmatig gekozen BKG-preset zodat ook batches
    // zonder (matchende) stijl een richtlijn krijgen.
    const batchRange = carbRangeForStyle(selB.stijl)
    const overridePreset = carbStyleOverride
      ? (CARB_STYLE_OPTIONS as any[]).find((o: any) => o.value === carbStyleOverride)
      : null
    const effectiveStijl = (carbStyleOverride || selB.stijl || '').trim()
    const displayStijl = overridePreset ? overridePreset.label : effectiveStijl
    const styleRange = carbRangeForStyle(effectiveStijl)
    const defaultVols = defaultCarbVols(effectiveStijl)
    const curVols = Number(carbForm.doel_co2_vol) || defaultVols
    const userVolsRaw = carbForm.doel_co2_vol
    const userVolsTyped = userVolsRaw !== '' && !isNaN(Number(userVolsRaw))
    const outOfRange = userVolsTyped && styleRange.matched && (Number(userVolsRaw) < styleRange.min || Number(userVolsRaw) > styleRange.max)
    // Toon de stijl-kiezer als de batch zelf geen matchende stijl heeft.
    const showStylePicker = !batchRange.matched
    const sensorTempRaw = selB.tank != null ? haTankTemps?.[selB.tank] : undefined
    const sensorTemp = typeof sensorTempRaw === 'number' && !isNaN(sensorTempRaw) ? sensorTempRaw : null
    const curTemp = carbForm.tank_temp_c === '' ? (sensorTemp ?? 2) : (Number(carbForm.tank_temp_c) || 0)
    const curVerliesPct = carbForm.methode === 'stone' ? (Number(carbForm.verlies_factor) || 0) : 0
    const curVerlies = curVerliesPct / 100
    const batchLiter = Number(selB.liter_vergist || 0)
    const previewDruk = carbDrukBar(curVols, curTemp)
    const previewOpgelost = co2GramOpgelost(curVols, batchLiter)
    const previewVerbruik = co2GramTotaalVerbruik(curVols, batchLiter, curVerlies)

    // Indicator voor verbruikt_co2_gram tijdens een actieve sessie.
    const actieveIndicator = (() => {
      if (!actief) return null
      const verbruiktRaw = carbComplete.verbruikt_co2_gram
      if (verbruiktRaw === '' || verbruiktRaw == null) return null
      const verbruikt = Number(verbruiktRaw)
      const doel = Number(actief.doel_co2_gram_verbruik) || 0
      if (!doel) return null
      const afw = Math.abs(verbruikt - doel) / doel
      if (afw <= 0.10) return {cls: 'bg-green-100 text-green-700', label: t('carb_indicator_ok')}
      if (afw <= 0.25) return {cls: 'bg-yellow-100 text-yellow-700', label: t('carb_indicator_warn')}
      return {cls: 'bg-red-100 text-red-700', label: t('carb_indicator_off')}
    })()

    const fmtDuur = (s: any) => {
      if (!s.start_datum) return '—'
      const start = new Date(`${s.start_datum}T${s.start_tijd || '00:00'}`)
      const eind = s.eind_datum ? new Date(`${s.eind_datum}T${s.eind_tijd || '00:00'}`) : new Date()
      const uren = Math.max(0, Math.round((eind.getTime() - start.getTime()) / 3600000 * 10) / 10)
      return `${uren} ${t('carb_hours')}`
    }

    return (
      <div className="space-y-3">
        {actief ? (
          <div className="border border-green-200 bg-green-50 rounded-lg p-3 space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              <div>
                <div className="text-xs font-semibold text-gray-500">{t('carb_method')}</div>
                <div className="font-medium">{actief.methode === 'stone' ? t('carb_method_stone') : t('carb_method_kopdruk')}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-gray-500">{t('carb_started')}</div>
                <div className="font-medium">{fmtD(actief.start_datum)} {actief.start_tijd || ''}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-gray-500">{t('carb_target_label')}</div>
                <div className="font-medium">{Number(actief.doel_co2_vol).toFixed(1)} vols @ {Number(actief.tank_temp_c).toFixed(1)}°C</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-gray-500">{t('carb_pressure_label')}</div>
                <div className="font-medium" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>
                  {Number(actief.doel_druk_bar).toFixed(2)} bar <span className="text-xs">({barToPsi(actief.doel_druk_bar).toFixed(1)} PSI)</span>
                </div>
              </div>
              <div className="col-span-2 sm:col-span-4">
                <div className="text-xs font-semibold text-gray-500">{t('carb_co2_label')}</div>
                <div className="font-medium">
                  {Number(actief.doel_co2_gram_opgelost).toFixed(0)} {t('carb_g_dissolved_short')}
                  <span className="mx-2 text-gray-300">|</span>
                  ≈ {Number(actief.doel_co2_gram_verbruik).toFixed(0)} {t('carb_g_consumption_short')}
                </div>
              </div>
            </div>
            {actief.co2_monitoring && (() => {
              const doel = Number(actief.doel_co2_gram_verbruik) || 0
              const live = Number(actief.verbruikt_co2_gram_live) || 0
              const pct = doel > 0 ? Math.min(100, Math.round(live / doel * 100)) : 0
              const bereikt = !!actief.doel_bereikt_op
              // Flesgewicht wordt intern in gram bewaard; toon het in de eenheid
              // die de gebruiker bij de sensor koos.
              const co2Unit = haInst?.co2_unit || 'kg'
              const fmtCil = (g: number) => co2Unit === 'kg' ? `${(g / 1000).toFixed(2)} kg` : `${g.toFixed(0)} g`
              return (
                <div className="pt-2 border-t border-green-200">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-500">{t('carb_co2_monitor_label')}</span>
                    {bereikt
                      ? <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700 font-medium">{t('carb_co2_monitor_reached')}</span>
                      : <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-medium">{pct}%</span>}
                  </div>
                  <div className="h-2 w-full bg-gray-200 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${bereikt ? 'bg-green-500' : 'bg-blue-500'}`} style={{width: `${pct}%`}}></div>
                  </div>
                  <div className="mt-1 text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>{t('carb_co2_monitor_added').replace('{n}', live.toFixed(0))} / {doel.toFixed(0)} {t('carb_g_consumption_short')}</span>
                    {actief.start_cilinder_gram != null && <span>{t('carb_co2_monitor_start')}: {fmtCil(Number(actief.start_cilinder_gram))}</span>}
                    {actief.huidig_cilinder_gram != null && <span>{t('carb_co2_monitor_current')}: {fmtCil(Number(actief.huidig_cilinder_gram))}</span>}
                    {actief.laatste_meting_op && <span className="text-gray-400">{t('carb_co2_monitor_updated')}: {new Date(actief.laatste_meting_op).toLocaleTimeString('nl-NL', {hour: '2-digit', minute: '2-digit'})}</span>}
                  </div>
                  {actief.start_cilinder_gram == null && (
                    <div className="mt-1 text-xs text-orange-600">{t('carb_co2_monitor_waiting')}</div>
                  )}
                </div>
              )
            })()}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-green-200">
              <Inp label={t('carb_actual_pressure')} type="number" step="0.01" value={carbComplete.werkelijke_druk_bar}
                onChange={(v: string) => setCarbComplete((f: any) => ({...f, werkelijke_druk_bar: v}))}
                placeholder={Number(actief.doel_druk_bar).toFixed(2)} />
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1">{t('carb_co2_used_gram')}</label>
                <div className="flex items-center gap-2">
                  <input aria-label={t('carb_co2_used_gram')} type="number" value={carbComplete.verbruikt_co2_gram} onChange={e => setCarbComplete((f: any) => ({...f, verbruikt_co2_gram: e.target.value}))} placeholder={Number(actief.doel_co2_gram_verbruik).toFixed(0)} className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white t-input outline-none shadow-sm placeholder-gray-300" />
                  {actieveIndicator && <span className={`text-xs px-2 py-1 rounded ${actieveIndicator.cls} whitespace-nowrap`}>{actieveIndicator.label}</span>}
                </div>
              </div>
              <Inp label={t('carb_measured_co2')} type="number" step="0.1" value={carbComplete.gemeten_co2_vol}
                onChange={(v: string) => setCarbComplete((f: any) => ({...f, gemeten_co2_vol: v}))} placeholder="2.5" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">{t('carb_remark')}</label>
              <input aria-label={t('carb_remark')} type="text" value={carbComplete.opmerking} onChange={e => setCarbComplete((f: any) => ({...f, opmerking: e.target.value}))} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white t-input outline-none shadow-sm" />
            </div>
            <div className="flex gap-2 pt-1">
              <Btn v="green" s="sm" onClick={() => voltooiCarbSessie(actief)}>{t('carb_complete_btn')}</Btn>
              <BevestigKnop v="danger" s="sm" vraag={t('carb_abort_confirm')} onBevestig={() => afbreekCarbSessie(actief)}>{t('carb_abort_btn')}</BevestigKnop>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-gray-500">{t('carb_new_session')}</div>
            <div className="flex items-center gap-4 text-sm">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="flow_carb_methode" checked={carbForm.methode === 'stone'}
                  onChange={() => setCarbForm((f: any) => ({...f, methode: 'stone'}))} className="t-checkbox" />
                <span>{t('carb_method_stone')}</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="flow_carb_methode" checked={carbForm.methode === 'kopdruk'}
                  onChange={() => setCarbForm((f: any) => ({...f, methode: 'kopdruk'}))} className="t-checkbox" />
                <span>{t('carb_method_kopdruk')}</span>
              </label>
            </div>
            {co2SensorOn && (
              <label className="flex items-center gap-1.5 cursor-pointer text-sm" title={t('carb_co2_monitor_tooltip')}>
                <input type="checkbox" checked={carbForm.co2_bewaking !== false} onChange={e => setCarbForm((f: any) => ({...f, co2_bewaking: e.target.checked}))} className="t-checkbox" />
                <span>{t('carb_co2_monitor_enable')}</span>
              </label>
            )}
            <div className={`grid grid-cols-2 ${carbForm.methode === 'stone' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
              <div>
                <Inp label={t('carb_target_vols')} type="number" step="0.1" value={carbForm.doel_co2_vol}
                  onChange={(v: string) => setCarbForm((f: any) => ({...f, doel_co2_vol: v}))} placeholder={defaultVols.toFixed(1)} />
                {styleRange.matched ? (
                  <div className={`mt-1 text-xs ${outOfRange ? 'text-orange-600' : 'text-gray-500'}`} title={displayStijl}>
                    {(carbStyleOverride && !batchRange.matched ? t('carb_style_range_picked') : t('carb_style_range'))
                      .replace('{stijl}', displayStijl)
                      .replace('{min}', styleRange.min.toFixed(1))
                      .replace('{max}', styleRange.max.toFixed(1))}
                    {outOfRange && <span className="ml-1">⚠</span>}
                  </div>
                ) : (
                  <div className="mt-1 text-xs text-gray-500">
                    {t('carb_style_range_unknown')
                      .replace('{min}', styleRange.min.toFixed(1))
                      .replace('{max}', styleRange.max.toFixed(1))}
                  </div>
                )}
                {showStylePicker && (() => {
                  // Groepeer presets per groupKey met behoud van declaratie-
                  // volgorde voor een stabiele UI.
                  const groupOrder: string[] = []
                  const grouped: Record<string, typeof CARB_STYLE_OPTIONS> = {}
                  for (const opt of CARB_STYLE_OPTIONS) {
                    if (!grouped[opt.groupKey]) {
                      grouped[opt.groupKey] = []
                      groupOrder.push(opt.groupKey)
                    }
                    grouped[opt.groupKey].push(opt)
                  }
                  return (
                    <select
                      value={carbStyleOverride}
                      onChange={e => setCarbStyleOverride(e.target.value)}
                      className="mt-1 w-full border border-gray-200 rounded-lg px-2 py-1 min-h-tap sm:min-h-0 text-xs bg-white t-input outline-none shadow-sm"
                      title={t('carb_style_pick_tooltip')} aria-label={t('carb_style_pick_tooltip')}
                    >
                      <option value="">{t('carb_style_pick_placeholder')}</option>
                      {groupOrder.map(grpKey => (
                        <optgroup key={grpKey} label={t(grpKey)}>
                          {grouped[grpKey].map((opt: any) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  )
                })()}
              </div>
              <div>
                <Inp label={t('carb_tank_temp')} type="number" step="0.5" value={carbForm.tank_temp_c}
                  onChange={(v: string) => setCarbForm((f: any) => ({...f, tank_temp_c: v}))}
                  placeholder={sensorTemp != null ? sensorTemp.toFixed(1) : '2'} />
                {sensorTemp != null && (
                  <button type="button" onClick={() => setCarbForm((f: any) => ({...f, tank_temp_c: sensorTemp.toFixed(1)}))} className="mt-1 text-xs hover:underline" style={{color: 'var(--t-accent-text, var(--t-accent))'}} title={t('carb_use_sensor_tooltip')}>
                    <Icon n="thermometer" /> HA: {sensorTemp.toFixed(1)}°C
                  </button>
                )}
              </div>
              {carbForm.methode === 'stone' && (
                <Inp label={t('carb_loss_factor')} type="number" step="1" value={carbForm.verlies_factor}
                  onChange={(v: string) => setCarbForm((f: any) => ({...f, verlies_factor: v}))} placeholder="25" />
              )}
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-500">{t('carb_calculated_pressure')}</span>
                <span className="font-medium" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>
                  {previewDruk.toFixed(2)} bar <span className="text-xs">({barToPsi(previewDruk).toFixed(1)} PSI)</span>
                </span>
              </div>
              {batchLiter > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500">{t('carb_co2_label')}</span>
                  <span className="font-medium">
                    {previewOpgelost.toFixed(0)} {t('carb_g_dissolved_short')}
                    <span className="mx-2 text-gray-300">|</span>
                    ≈ {previewVerbruik.toFixed(0)} {t('carb_g_consumption_short')}
                  </span>
                </div>
              )}
            </div>
            <div>
              <Btn s="sm" onClick={startCarbSessie} disabled={!batchLiter}>{t('carb_start_btn')}</Btn>
              {!batchLiter && <div className="text-xs text-red-600 mt-1">{t('carb_no_batch_liter')}</div>}
              {batchLiter > 0 && carbFout && <div role="alert" className="text-xs text-red-600 mt-1">{carbFout}</div>}
            </div>
          </div>
        )}

        {afgerond.length > 0 && (
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-gray-50 text-xs font-semibold text-gray-600 flex items-center justify-between cursor-pointer select-none"
              onClick={() => setCarbHistIngeklapt((v: any) => !v)}>
              <span className="flex items-center gap-2">
                <span className="text-xs font-bold" style={{display: 'inline-block', transition: 'transform 0.15s', transform: !carbHistIngeklapt ? 'rotate(90deg)' : 'none'}}>▶</span>
                {t('carb_previous_sessions')}
              </span>
              <span className="opacity-75 font-normal">{t('carb_summary_counts').replace('{voltooid}', String(voltooid.length)).replace('{afgebroken}', String(afgebroken.length))}</span>
            </div>
            {!carbHistIngeklapt && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-gray-500 bg-gray-50 border-t border-gray-200">
                    <tr>
                      <th className="px-3 py-1.5 text-left">{t('lbl_date')}</th>
                      <th className="px-3 py-1.5 text-left">{t('carb_method')}</th>
                      <th className="px-3 py-1.5 text-right">{t('carb_target_label')}</th>
                      <th className="px-3 py-1.5 text-right">{t('carb_pressure_label')}</th>
                      <th className="px-3 py-1.5 text-right">{t('carb_co2_used_gram')}</th>
                      <th className="px-3 py-1.5 text-right">{t('carb_measured_co2')}</th>
                      <th className="px-3 py-1.5 text-left">{t('carb_duration')}</th>
                      <th className="px-3 py-1.5 text-center">{t('lbl_status') || 'Status'}</th>
                      <th className="px-3 py-1.5"><span className="sr-only">{t('lbl_acties')}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {afgerond.map((s: any) => (
                      <tr key={s.id} className="border-t border-gray-100">
                        <td className="px-3 py-1.5">{fmtD(s.start_datum)}</td>
                        <td className="px-3 py-1.5">{s.methode === 'stone' ? t('carb_method_stone') : t('carb_method_kopdruk')}</td>
                        <td className="px-3 py-1.5 text-right">{Number(s.doel_co2_vol).toFixed(1)} vols @ {Number(s.tank_temp_c).toFixed(1)}°C</td>
                        <td className="px-3 py-1.5 text-right">
                          {s.werkelijke_druk_bar != null ? `${Number(s.werkelijke_druk_bar).toFixed(2)}` : `${Number(s.doel_druk_bar).toFixed(2)}*`} bar
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {s.verbruikt_co2_gram != null ? `${Number(s.verbruikt_co2_gram).toFixed(0)} / ${Number(s.doel_co2_gram_verbruik).toFixed(0)}` : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-right">{s.gemeten_co2_vol != null ? Number(s.gemeten_co2_vol).toFixed(1) : '—'}</td>
                        <td className="px-3 py-1.5">{fmtDuur(s)}</td>
                        <td className="px-3 py-1.5 text-center">
                          <span className={`text-xs px-2 py-0.5 rounded ${s.status === 'voltooid' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                            {s.status === 'voltooid' ? t('carb_status_completed') : t('carb_status_aborted')}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <BevestigKnop v="ghost" s="sm" vraag={t('carb_delete_confirm')} onBevestig={() => deleteCarbSessie(s.id)}
                            title={t('btn_delete')} cls="text-gray-400 hover:text-red-500 min-w-[40px] sm:min-w-0">✕</BevestigKnop>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  // Tankverplaatsing (bright tank / lagering)
  const renderTankMove = () => {
    const blokkade = moveTankTarget ? tankMoveBlokkade(moveTankTarget) : null
    return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <Sel label={t('batch_move_tank_label')} value={moveTankTarget} onChange={v => { setMoveTankTarget(v); setTankMoveFout(null) }}
          cls="w-56"
          opts={[{v: '', l: t('batch_move_tank_choose')}, ...(tanks || []).filter((tk: any) => tk.id !== selB.tank).map((tk: any) => {
            const bezet = tankBezetter(tk.id, bat, selB.id)
            const st = tankStatussen?.[tk.id]?.status
            // Geen status = niet aantoonbaar ontsmet; dat zie je vóór het kiezen.
            const stLabel = st ? t(TANK_REINIGING_LABEL_KEY[st] || '') || st : t('dash_tank_status_onbekend')
            const extra = bezet ? ` — ${t('tank_bezet')} ${titelVan(bezet).label}` : ` — ${stLabel}`
            return {v: tk.id, l: `${tk.naam || tk.id}${tk.soort ? ` (${tk.soort})` : ''}${extra}`, d: !!bezet}
          })]} />
        <Btn s="sm" disabled={!moveTankTarget || !!blokkade} onClick={verplaatsTank}>{t('batch_move_tank_confirm')}</Btn>
      </div>
      {(blokkade || tankMoveFout) && (
        <div role="alert" className="mt-2 text-xs px-3 py-2 rounded-lg border border-orange-200 bg-orange-50 text-orange-800">{blokkade || tankMoveFout}</div>
      )}
      <div className="text-xs text-gray-400 mt-2">{t('flow_tankmove_hint')}</div>
    </div>
    )
  }

  // Afvulregistratie — het formulier draait binnen de open sessie (die de
  // lotcode, de verpakking en de THT levert); de lijst eronder staat los, zodat
  // hij ook zichtbaar blijft als er geen sessie loopt.
  const renderAfvulForm = () => {
    const rest = tankRestVolume(selB, mijnAv as any, mijnVerlies as any)
    const voorcalcPreview = avF.inhoud_per_eenheid && Number(avF.hoeveelheid) > 0
      ? berekenVoorcalcVoorAfvulling(
          { inhoud_per_eenheid: Number(avF.inhoud_per_eenheid), hoeveelheid: Number(avF.hoeveelheid), aantal: Number(avF.hoeveelheid) },
          selB, accijnsInst, avF.datum || tod())
      : null
    // Legacy-batches (afgevuld vóór dit systeem) mogen zonder sessie door.
    const legacy = isLegacyBatch(selB.id, av || [])
    const sessie = actieveSessie(afvulSessies || [], selB.id, actieveSessieId)
    // Ook CCP 3: het gekozen product moet in deze sessie een eigen
    // etiketcontrole hebben (zie magAfvullingRegistreren).
    const sessieBlok = magAfvullingRegistreren(sessie, haccpSluitcontroles || [],
      haccpEtiketcontroles || [], avF.product_id)
    const geblokkeerd = !sessieBlok.toegestaan && !legacy
    const controle = controleerAfvulling(avF)
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-end">
          <div className={`text-xs ${rest > 0.5 ? 'text-orange-600' : 'text-gray-400'}`}>
            {t('flow_restvolume')}: {rest.toFixed(1)} L
          </div>
        </div>
        {/* Product */}
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-0.5">{t('lbl_afvulling_product')} <span className="text-red-500">*</span></label>
          {!toonNieuwProduct ? (
            <select value={avF.product_id || ''} onChange={e => {
              if (e.target.value === '__new__') {
                setToonNieuwProduct(true); setNieuwProductNaam(''); setAvF((f: any) => ({...f, product_id: ''}))
              } else {
                setAvF((f: any) => ({...f, product_id: e.target.value ? Number(e.target.value) : ''}))
              }
            }} className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm bg-white t-input">
              <option value="">{t('ph_select_product')}</option>
              <ProductOpties keuzes={productKeuzesVoorBatch(avF.product_id)}
                label={k => productOptieLabel(k.product, k.gearchiveerd)} />
              <option value="__new__">{t('lbl_afvulling_nieuw_product')}</option>
            </select>
          ) : (
            <div className="flex gap-1">
              {/* Leeg = de naam van het recept (nieuwProductUitBatch). */}
              <input type="text" value={nieuwProductNaam} onChange={e => { setNieuwProductNaam(e.target.value); setNieuwProductFout(null) }}
                placeholder={nieuwAfvulProductNaam || t('ph_nieuw_product_naam')} aria-label={t('keten_product_nieuw_naam')}
                className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1.5 text-sm t-input" autoFocus />
              {/* Zonder naam (en zonder recept) kan het niet: de knop staat dan uit (geen alert). */}
              <Btn s="sm" disabled={!nieuwProductNaam.trim() && !nieuwAfvulProductNaam}
                title={nieuwProductNaam.trim() || nieuwAfvulProductNaam ? undefined : t('err_product_naam_leeg')}
                onClick={maakAfvulProduct}>{t('btn_product_toevoegen')}</Btn>
              <button type="button" onClick={() => { setToonNieuwProduct(false); setNieuwProductNaam(''); setNieuwProductFout(null) }}
                aria-label={t('btn_cancel')}
                className="px-2 py-1 text-gray-400 hover:text-red-500 border border-gray-300 rounded text-sm">✕</button>
            </div>
          )}
          {toonNieuwProduct && (
            <p className="text-xs text-gray-500 mt-1">{t('keten_product_nieuw_hint')}</p>
          )}
          {nieuwProductFout && (
            <div role="alert" className="mt-1 text-xs px-2 py-1.5 rounded border border-orange-200 bg-orange-50 text-orange-700">{nieuwProductFout}</div>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {/* De verpakking komt uit de sessie: één sessie vult één verpakkings-
              type, want de sluitcontrole hoort bij dat type. Zonder sessie
              (legacy-batch) blijft de keuze gewoon beschikbaar. */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-0.5">{t('lbl_packaging')} <span className="text-red-500">*</span></label>
            {sessie
              ? <div className="text-sm text-gray-700 py-2">
                  {sessie.verpakking_naam || sessie.verpakking_type || t('lbl_onbekend')}
                </div>
              : (verpakkingen || []).length === 0
              ? <div className="border border-dashed border-orange-300 bg-orange-50 rounded px-2 py-1.5 text-xs text-orange-600">{t('batch_add_packaging_hint')}</div>
              : <select value={avF.verpakking_id}
                  onChange={e => {
                    const vp = (verpakkingen || []).find((v: any) => v.id === Number(e.target.value))
                    setAvF((f: any) => ({...f, verpakking_id: e.target.value, verpakking_type: vp?.naam || '', inhoud_per_eenheid: vp?.inhoud_liter || ''}))
                  }}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm t-input bg-white">
                  <option value="">{t('batch_filling_select_ph')}</option>
                  {(verpakkingen || []).map((vp: any) => (
                    <option key={vp.id} value={vp.id} disabled={vpVoorraad(vp) === 0}>
                      {vp.naam} — {vpVoorraad(vp)} {t('unit_stuks')}
                    </option>
                  ))}
                </select>
            }
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-0.5">{t('batch_filling_content')}</label>
            <div className="border border-gray-200 bg-gray-50 rounded px-2 py-1.5 text-sm text-gray-700 min-h-[34px] flex items-center">
              {avF.inhoud_per_eenheid ? `${avF.inhoud_per_eenheid}L` : <span className="text-gray-400 text-xs">auto</span>}
            </div>
          </div>
          <Inp label={t('batch_filling_units')} type="number" value={avF.hoeveelheid} onChange={(v: string) => setAvF((f: any) => ({...f, hoeveelheid: v}))} placeholder="1" />
          <Inp label={t('batch_filling_date')} type="date" value={avF.datum} onChange={(v: string) => setAvF((f: any) => ({...f, datum: v}))} />
          {/* Loopt er een sessie, dan bepaalt die de THT (berekend uit
              producttype en alcoholgehalte, of handmatig met reden). Twee
              plekken waar je hem los kunt zetten zou het hele punt van de
              berekening ondergraven. */}
          {!sessie ? (
            <Inp label={t('batch_filling_tht')} type="date" value={avF.tht}
              onChange={(v: string) => setAvF((f: any) => ({...f, tht: v}))} />
          ) : (
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">
                {t('batch_filling_tht')}
              </label>
              <div className="text-sm text-gray-700 py-2">
                {sessie.tht ? fmtD(sessie.tht) : t('haccp_sessie_bewaaradvies_tekst')}
                <span className="text-gray-400 ml-1">({sessie.lotcode})</span>
              </div>
            </div>
          )}
        </div>
        {/* GN-code + SKU-koppeling (overgenomen van de Batches-pagina) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-0.5">{t('lbl_gn_code')}</label>
            <select aria-label={t('lbl_gn_code')} value={avF.gn_code || ''} onChange={e => setAvF((f: any) => ({...f, gn_code: e.target.value}))}
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm bg-white t-input">
              <option value="">—</option>
              {GN_OPTIES.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          </div>
          {avF.product_id && avF.verpakking_id && (() => {
            const matchedArt = (productArtikelen || []).find((a: any) => a.product_id === Number(avF.product_id) && Number(a.verpakking_id) === Number(avF.verpakking_id))
            if (matchedArt?.artikelnummer) {
              return (
                <div className="flex items-center gap-2 px-2.5 py-1.5 bg-green-50 border border-green-200 rounded text-sm">
                  <span className="font-medium text-green-700">SKU:</span>
                  <span className="font-mono text-green-800">{matchedArt.artikelnummer}</span>
                  {matchedArt.ean && <span className="text-green-600 text-xs ml-2">EAN: {matchedArt.ean}</span>}
                </div>
              )
            }
            if (avSkuForm) {
              // Eén SKU hoort bij één artikel — dezelfde controle als het
              // artikelformulier op de productenpagina (utils/sku.ts).
              const skuData = {producten, productArtikelen, artikelen, merchArtikelen}
              const skuEigen = {soort: 'artikel' as const, id: avSkuForm.id, product_id: avSkuForm.product_id}
              const conflicten = skuConflicten(avSkuForm.artikelnummer, skuEigen, skuData)
              const vrij = conflicten.length ? vrijeSku(avSkuForm.artikelnummer, skuEigen, skuData) : ''
              return (
                <div className="px-2.5 py-2 bg-orange-50 border border-orange-200 rounded space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <input type="text" value={avSkuForm.artikelnummer || ''} onChange={e => setAvSkuForm((f: any) => ({...f, artikelnummer: e.target.value}))} placeholder={t('ph_artikelnummer')} className={`border rounded px-2 py-1.5 text-sm t-input ${conflicten.length ? 'border-red-300 bg-red-50' : 'border-gray-300'}`} autoFocus />
                    <input type="text" value={avSkuForm.ean || ''} onChange={e => setAvSkuForm((f: any) => ({...f, ean: e.target.value}))} placeholder={t('ph_ean_optioneel')} className="border border-gray-300 rounded px-2 py-1.5 text-sm t-input" />
                    <div className="flex gap-1">
                      <Btn s="sm" disabled={conflicten.length > 0} onClick={() => {
                        if (!avSkuForm.artikelnummer?.trim() || conflicten.length) return
                        const vp = (verpakkingen || []).find((v: any) => v.id === Number(avF.verpakking_id))
                        const sku = avSkuForm.artikelnummer.trim()
                        const ean = avSkuForm.ean?.trim() || ''
                        const newArt = {...avSkuForm, artikelnummer: sku, ean, verpakking_naam: vp?.naam || '', verpakking_type: vp?.type || vp?.naam || '', inhoud_liter: vp?.inhoud_liter || ''}
                        // Bestaat het artikel voor dit product + deze verpakking
                        // al (zonder SKU), dan krijgt dát de SKU — geen tweede.
                        setProductArtikelen && setProductArtikelen((prev: any[]) =>
                          (prev || []).some((a: any) => a.id === avSkuForm.id)
                            ? (prev || []).map((a: any) => a.id === avSkuForm.id ? {...a, artikelnummer: sku, ean: ean || a.ean || ''} : a)
                            : [...(prev || []), newArt])
                        setAvSkuForm(null)
                      }}>{t('btn_sku_opslaan')}</Btn>
                      <button type="button" onClick={() => setAvSkuForm(null)} className="px-2 py-1 text-gray-400 hover:text-red-500 border border-gray-300 rounded text-sm">✕</button>
                    </div>
                  </div>
                  {conflicten.length > 0 && (
                    <div className="text-xs text-red-600">
                      {t('msg_sku_dubbel')
                        .replace('{sku}', String(avSkuForm.artikelnummer || ''))
                        .replace('{naam}', conflicten[0].naam || t('lbl_naamloos'))}
                      {vrij && (
                        <button type="button" onClick={() => setAvSkuForm((f: any) => ({...f, artikelnummer: vrij}))}
                          className="ml-1 font-medium underline t-accent-text">
                          {t('btn_sku_gebruik_vrij').replace('{sku}', vrij)}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            }
            return (
              <div className="flex items-center gap-2 px-2.5 py-1.5 bg-orange-50 border border-orange-200 rounded text-sm">
                <span className="t-accent-text">{t('lbl_geen_sku')}</span>
                <button type="button" onClick={() => {
                  // Nieuw artikel: het standaard-BTW-tarief uit de instellingen
                  // (was hard 9% — bier is in NL 21%, en het formulier toont
                  // het tarief niet eens).
                  setAvSkuForm(matchedArt
                    ? {...matchedArt, artikelnummer: '', ean: matchedArt.ean || ''}
                    : {id: newId(productArtikelen || []), product_id: Number(avF.product_id), verpakking_id: Number(avF.verpakking_id), artikelnummer: '', ean: '', verkoopprijs: '', btw_pct: standaardBtwPct(btwInst, btwTarieven), omschrijving: '', gn_code: avF.gn_code || ''})
                }} className="text-xs font-medium underline" style={{color: 'var(--t-accent-text, var(--t-accent))'}}>{t('btn_sku_toevoegen')}</button>
              </div>
            )
          })()}
        </div>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="text-sm text-gray-500">
            {avF.inhoud_per_eenheid && avF.hoeveelheid && (
              <span>{t('lbl_total_colon')} {(Number(avF.inhoud_per_eenheid) * Number(avF.hoeveelheid)).toFixed(1)}L · {avF.hoeveelheid}× {avF.verpakking_type}</span>
            )}
            {voorcalcPreview && voorcalcPreview.totaal > 0 && (
              <span className="ml-2 text-xs text-gray-400">{t('nav_accijns')}: {fmt(voorcalcPreview.totaal)}</span>
            )}
          </div>
          {controle.waarschuwingen.length > 0 && !controle.fout && !geblokkeerd
            ? <BevestigKnop v="primary" s="sm" vraag={t('afvul_toch_afvullen')} onBevestig={() => doAfvullen(true)}>
                {t('batch_filling_register_btn')}
              </BevestigKnop>
            : <Btn s="sm" disabled={geblokkeerd || !!controle.fout} onClick={() => doAfvullen()}>{t('batch_filling_register_btn')}</Btn>}
        </div>
        {/* Waarom de knop uit staat (pas zodra er iets is ingevuld), en wat hij
            eerst laat bevestigen. */}
        {controle.fout && !geblokkeerd && (avF.verpakking_id || avF.hoeveelheid) && (
          <div className="text-xs text-gray-600">{afvulMeldingTekst(controle.fout, t)}</div>
        )}
        {controle.waarschuwingen.length > 0 && !controle.fout && !geblokkeerd && (
          <div className="rounded-lg border border-orange-200 bg-orange-50 p-2.5 text-sm text-orange-800 space-y-1">
            {controle.waarschuwingen.map((w, i) => <div key={i}>{afvulMeldingTekst(w, t)}</div>)}
          </div>
        )}
        {afvulMelding && (
          <div role="alert" className="text-sm px-3 py-2 rounded-lg border border-orange-200 bg-orange-50 text-orange-800">{afvulMelding}</div>
        )}
        {geblokkeerd && <BlokkadeKaart blok={sessieBlok} compact />}
      </div>
    )
  }

  // Geregistreerde afvullingen van deze batch — staat los van het formulier,
  // zodat de lijst ook zichtbaar blijft zonder lopende sessie.
  const renderAfvulLijst = () => {
    return (
      <div className="space-y-3">
        {mijnAv.length === 0 ? (
          <div className="text-sm text-gray-400 italic">{t('flow_afvul_geen')}</div>
        ) : (
          <div className="space-y-1">
            {mijnAv.slice()
              // Wacht een verwijdering op zijn terugweg, dan is hij in beeld al weg.
              .filter((a: any) => undo.actie?.id !== afvullingUndoId(a.id))
              .sort((a: any, b: any) => String(b.datum || '').localeCompare(String(a.datum || ''))).map((a: any) => {
              const liters = (Number(a.inhoud_per_eenheid ?? a.inhoud_liter) || 0) * (Number(a.hoeveelheid) || 0)
              const prod = (producten || []).find((p: any) => p.id === a.product_id)
              return (
                <div key={a.id} className={`flex items-center gap-2 px-2 py-1.5 rounded border text-xs ${
                  a.geblokkeerd
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-gray-50 border-gray-100 text-gray-600'}`}>
                  <span className={a.geblokkeerd ? 'text-red-400' : 'text-gray-400'}>{a.datum ? fmtD(a.datum) : '—'}</span>
                  <span className="font-medium">{prod?.naam ? `${prod.naam} · ` : ''}{a.verpakking_naam || a.verpakking_type}</span>
                  <span>{a.hoeveelheid}× — {liters.toFixed(1)} L</span>
                  {a.lotcode && <span className="font-mono">{a.lotcode}</span>}
                  {a.tht && <span className={a.geblokkeerd ? 'text-red-400' : 'text-gray-400'}>THT {fmtD(a.tht)}</span>}
                  {/* Geblokkeerd bier blijft zichtbaar en telt door in de
                      accijnsvoorraad — het is niet verkoopbaar, wel aanwezig. */}
                  {a.geblokkeerd && (
                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-medium"
                      title={t('haccp_geblokkeerd_uitleg')}>
                      {t('haccp_geblokkeerd')}
                    </span>
                  )}
                  <button type="button" onClick={() => delAv(a.id)} title={t('btn_delete')} aria-label={t('btn_delete')}
                    className="ml-auto text-gray-400 hover:text-red-500 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0">✕</button>
                </div>
              )
            })}
          </div>
        )}
        {avLijstFout && (
          <div role="alert" className="text-xs px-3 py-2 rounded-lg border border-orange-200 bg-orange-50 text-orange-800">{avLijstFout}</div>
        )}
      </div>
    )
  }

  const VASTE_KOSTEN_BRON_SLEUTEL: Record<string, string> = {
    batch: 'flow_fin_bron_batch', gemeten: 'flow_fin_bron_gemeten', boekhouding: 'flow_fin_bron_boekhouding',
    handmatig: 'flow_fin_bron_handmatig', geen: 'flow_fin_bron_geen',
  }

  // Financieel resultaat (Gereed): kosten + potentiële opbrengst + marge.
  const renderFinancieel = () => {
    // Kosten uit dezelfde afleiding als het dossier, de productmarges en de
    // COGS: ingrediënten (lotprijs omgerekend), vaste kosten, verpakking per
    // afvulling en accijns — geboekt voor wat is uitgeslagen, voorcalc voor
    // wat nog in de AGP ligt. De vaste kosten die de batch niet noteert komen
    // uit de afleiding (alleen hier en in het dossier).
    const k = berekenBatchKostprijs(selB, mijnBi, lots, mijnAv, verpakkingen, onderdelen, acc, null, vasteKostenAfgeleid())
    const posten: VasteKostenPost[] = k.overhead_posten || []
    const totBrouw = (k.ingredienten_kosten || 0) + (k.overhead_kosten || 0)
    const verpK = k.verpakking_kosten || 0
    const accijnsK = k.accijns || 0
    const accIsVoorcalc = k.accijns_bron === 'voorcalc'
    const totaalKost = k.totaal_kosten
    // Potentiële opbrengst: afgevulde aantallen × verkoopprijs van het artikel.
    let opbrengst = 0
    let zonderPrijs = 0
    for (const a of mijnAv) {
      const pArt = (productArtikelen || []).find((x: any) => x.product_id === a.product_id && Number(x.verpakking_id) === Number(a.verpakking_id))
      const art = pArt || (a.artikel_sku ? (artikelen || []).find((x: any) => x.artikelnummer === a.artikel_sku) : null)
      const prijs = Number(art?.verkoopprijs || 0)
      if (prijs > 0) opbrengst += prijs * Number(a.hoeveelheid || 0)
      else zonderPrijs++
    }
    const marge = opbrengst - totaalKost
    return (
      <div className="border border-gray-200 rounded-lg p-3 space-y-2 text-sm">
        <div className="text-sm font-semibold text-gray-800">{t('flow_fin_titel')}</div>
        {/* Vaste kosten van de brouwdag: de app rekent ze zelf uit (met de bron
            eronder); een eigen bedrag op deze batch overschrijft dat alleen
            voor deze batch. Leeg laten = de afleiding. */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-sm font-medium text-gray-700">{t('flow_fin_vaste_kosten')}</span>
            <span className="text-xs text-gray-500">{t('flow_fin_vaste_kosten_hint')}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {posten.map(p => {
              const veld = ({elektra: 'electra_kosten', water: 'water_kosten', schoonmaak: 'schoonmaak_kosten', overig: 'overige_kosten'} as Record<string, string>)[p.key]
              const eigen = p.bron === 'batch'
              return (
                <div key={p.key} className="min-w-0">
                  <Inp label={`${t(p.label)} (€)`} type="number" value={selB[veld] ?? ''} onChange={commitNum(veld)}
                    placeholder={eigen ? '0' : p.bedrag.toFixed(2)} />
                  <div className="text-xs text-gray-500 mt-0.5 break-words">
                    {eigen ? t('flow_fin_bron_batch')
                      : p.bron === 'geen' ? t('flow_fin_bron_geen')
                      : `${fmt(p.bedrag)} · ${t(VASTE_KOSTEN_BRON_SLEUTEL[p.bron] || 'flow_fin_bron_geen')}${p.geschaald ? ` · ${t('recipe_cost_overhead_scaled')}` : ''}`}
                  </div>
                </div>
              )
            })}
          </div>
          {posten.every(p => p.bron === 'geen') && (
            <p className="text-xs text-gray-500">{t('recipe_cost_overhead_hint')}</p>
          )}
        </div>
        {mijnAv.length === 0 ? (
          <div className="text-sm text-gray-400 italic">{t('flow_fin_geen_afvullingen')}</div>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex justify-between text-gray-600"><span>{t('flow_fin_brouwkosten')}</span><span>{fmt(totBrouw)}</span></div>
              <div className="flex justify-between text-gray-600"><span>{t('flow_fin_verpakking')}</span><span>{verpK > 0 ? fmt(verpK) : <span className="text-gray-400">{t('lbl_not_specified')}</span>}</span></div>
              <div className="flex justify-between text-gray-600">
                <span>{t('flow_fin_accijns')}{accIsVoorcalc && <span className="ml-1 text-xs t-accent-text">({t('lbl_voorcalc')})</span>}</span>
                <span>{fmt(accijnsK)}</span>
              </div>
              <div className="flex justify-between font-semibold border-t pt-1"><span>{t('flow_fin_kostprijs_tot')}</span><span className="t-accent-text">{fmt(totaalKost)}</span></div>
              <div className="flex gap-6 text-xs text-gray-500">
                {afgevuldL > 0 && <span>{t('flow_fin_per_liter')}: <strong className="text-gray-700">{fmt(totaalKost / afgevuldL)}</strong></span>}
                {afgevuldStuks > 0 && <span>{t('flow_fin_per_stuk')}: <strong className="text-gray-700">{fmt(totaalKost / afgevuldStuks)}</strong></span>}
              </div>
            </div>
            <div className="border-t pt-2 space-y-1">
              <div className="flex justify-between text-gray-600">
                <span>{t('flow_fin_opbrengst')}</span>
                <span className="font-medium text-green-700">{opbrengst > 0 ? fmt(opbrengst) : '—'}</span>
              </div>
              {zonderPrijs > 0 && (
                <div className="text-xs text-orange-600">{t('flow_fin_geen_prijs').replace('{n}', String(zonderPrijs))}</div>
              )}
              {opbrengst > 0 && (
                <div className="flex justify-between font-bold border-t pt-1">
                  <span>{t('flow_fin_marge')}</span>
                  <span className={marge >= 0 ? 'text-green-700' : 'text-red-600'}>{fmt(marge)}</span>
                </div>
              )}
              <div className="text-xs text-gray-400">{t('flow_fin_opbrengst_hint')}</div>
            </div>
          </>
        )}
      </div>
    )
  }

  // Tijdlijn (Gereed): chronologische levensloop van de batch — brouwdag,
  // vergisting (met de temperatuurstappen uit het profiel), conditioneren en de
  // verpakdag. De fasedatums komen uit wat werkelijk is uitgevoerd (gedateerde
  // statusovergangen / tank_historie / cold_crash / de vroegste afvulling); de
  // stapdagen komen uit het gevolgde vergistingsprofiel.
  const renderTijdlijn = () => {
    const statusLog = (log || []).filter((l: any) => l.batch_id === selB.id && l.type === 'status')
    const tl = bouwBatchTijdlijn(selB, mijnAv, statusLog)
    if (!tl.brouwdatum && !tl.vergistStart && !tl.verpaktDatum) {
      return (
        <div className="border border-gray-200 rounded-lg p-3 text-sm">
          <div className="text-xs font-semibold text-gray-500 mb-1">{t('flow_tijdlijn_titel')}</div>
          <div className="text-sm text-gray-400 italic">{t('flow_tijdlijn_geen')}</div>
        </div>
      )
    }
    const dagenLabel = (n: number | null) => n == null ? null : t('flow_tijdlijn_dagen').replace('{n}', String(n))
    const nodes: Array<{key: string, kleur: string, titel: string, datum: string | null, dagen: string | null, stappen: any[] | null}> = [
      {key: 'brouwdag', kleur: 'var(--t-accent)', titel: t('flow_tijdlijn_brouwdag'), datum: tl.brouwdatum, dagen: null, stappen: null},
      {key: 'vergisten', kleur: '#3b82f6', titel: t('flow_tijdlijn_vergisten'), datum: tl.vergistStart, dagen: dagenLabel(tl.vergistDagen), stappen: tl.stappen},
      ...((tl.conditioneerStart || tl.conditioneerDagen != null)
        ? [{key: 'conditioneren', kleur: '#a855f7', titel: t('flow_tijdlijn_conditioneren'), datum: tl.conditioneerStart, dagen: dagenLabel(tl.conditioneerDagen), stappen: null}]
        : []),
      {key: 'verpakt', kleur: '#16a34a', titel: t('flow_tijdlijn_verpakt'), datum: tl.verpaktDatum, dagen: null, stappen: null},
    ]
    return (
      <div className="border border-gray-200 rounded-lg p-3 text-sm">
        <div className="text-xs font-semibold text-gray-500 mb-2">{t('flow_tijdlijn_titel')}</div>
        <div>
          {nodes.map((n, i) => (
            <div key={n.key} className="flex gap-3">
              {/* Rail: bolletje + verbindingslijn naar de volgende fase */}
              <div className="flex flex-col items-center">
                <div className="w-3 h-3 rounded-full border-2 border-white shadow-sm mt-1 flex-shrink-0" style={{backgroundColor: n.kleur}} />
                {i < nodes.length - 1 && <div className="w-px flex-1 bg-gray-200 my-1" />}
              </div>
              {/* Inhoud van de fase */}
              <div className={`flex-1 min-w-0 ${i < nodes.length - 1 ? 'pb-3' : ''}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-gray-800">{n.titel}</span>
                  <span className="text-xs text-gray-500 whitespace-nowrap">
                    {n.datum ? fmtD(n.datum) : '—'}{n.dagen ? ` · ${n.dagen}` : ''}
                  </span>
                </div>
                {Array.isArray(n.stappen) && n.stappen.length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {n.stappen.map((s: any, j: number) => (
                      <div key={j} className="flex items-baseline justify-between gap-2 text-xs text-gray-500">
                        <span className="truncate">
                          {s.temp != null && s.temp !== '' ? `${s.temp}°C` : '—'}{s.type ? ` · ${s.type}` : ''}
                        </span>
                        <span className="whitespace-nowrap">{s.dagen != null ? dagenLabel(s.dagen) : '—'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Numerieke fasevelden (OG/FG/ABV/pH). OG/FG/ABV tonen de verwachte doelwaarde
  // als placeholder — die is géén meting en moet door de gebruiker zelf ingevuld.
  const renderFaseVelden = (faseStatus: string) => FASE_VELDEN[faseStatus] ? (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {FASE_VELDEN[faseStatus].map(veld => (
        <FlowVeld key={veld.key} label={t(veld.labelKey)}
          value={veld.key === 'OG' || veld.key === 'FG' ? fmtSg(selB[veld.key], '') : selB[veld.key]}
          onCommit={commitNum(veld.key)} step={veld.step} placeholder={veld.ph}
          verwacht={['OG', 'FG', 'ABV'].includes(veld.key) ? verwachtVoor(veld.key) : null}
          disabled={veld.key === 'ABV' && !!selB.abv_definitief} />
      ))}
    </div>
  ) : null

  // Snelle SG-meting (vergisten/conditioneren). De tanktemperatuur kan met één
  // tik uit de HA-sensor van de tank worden overgenomen (al automatisch
  // opgehaald in haTankTemps) — zelfde patroon als de carbonatie-form.
  const renderMetingForm = () => {
    const mSensorRaw = selB && selB.tank != null ? haTankTemps?.[selB.tank] : undefined
    const mSensor = typeof mSensorRaw === 'number' && !isNaN(mSensorRaw) ? mSensorRaw : null
    return (
    <div className="space-y-2">
      {/* Op mobiel drie gelijke kolommen zodat de labels en velden op één lijn
          staan; vanaf sm weer een flexrij met vaste veldbreedtes. De
          HA-sensorknop hangt ónder het tempveld en verschuift de rij niet. */}
      <div className="grid grid-cols-3 gap-2 items-start sm:flex sm:flex-wrap sm:gap-3">
        <Inp label={t('flow_meting_sg')} value={mForm.sg} onChange={v => setMForm(f => ({...f, sg: v}))} type="number" step="0.001" placeholder="1.012" cls="min-w-0 sm:w-28" />
        <div className="min-w-0 sm:w-28">
          <Inp label={t('flow_meting_temp')} value={mForm.temp} onChange={v => setMForm(f => ({...f, temp: v}))} type="number" step="0.1" placeholder={mSensor != null ? mSensor.toFixed(1) : '19.5'} />
          {mSensor != null && (
            <button type="button" onClick={() => setMForm(f => ({...f, temp: mSensor.toFixed(1)}))}
              className="mt-1 text-xs hover:underline block truncate max-w-full text-left" style={{color: 'var(--t-accent-text, var(--t-accent))'}} title={t('carb_use_sensor_tooltip')}>
              <Icon n="thermometer" /> HA: {mSensor.toFixed(1)}°C
            </button>
          )}
        </div>
        <Inp label={t('flow_meting_ph')} value={mForm.ph} onChange={v => setMForm(f => ({...f, ph: v}))} type="number" step="0.1" placeholder="4.4" cls="min-w-0 sm:w-28" />
      </div>
      <Btn s="sm" cls="w-full sm:w-auto" onClick={addMeting} disabled={mForm.sg === ''} reden={t('flow_meting_add_reden')}>{t('flow_meting_add')}</Btn>
    </div>
    )
  }
  // Het formulier + het logje met de (handmatige) metingen — dezelfde band in
  // zowel de vergist- als de conditioneerfase. De grafiek staat bovenaan de
  // fase, in de kaart met de kerncijfers (renderKern).
  const renderMetingen = () => (
    <>
      {renderMetingForm()}
      <MetingLog metingen={mijnMetingen} onDelete={deleteMeting}
        open={metingLogOpen} onToggle={() => setMetingLogOpen(v => !v)} />
    </>
  )

  // Inhoud van één fasekaart. Elke stap combineert de checklist-status én de
  // velden/acties die nodig zijn om die stap af te ronden in één inklapbaar blok;
  // afgeronde stappen klappen standaard dicht zodat je niet te veel tegelijk ziet.
  const renderFaseInhoud = (i: number) => {
    const faseStatus = STATUSSEN[i]
    const cl = berekenChecklist(i)
    const clMap: Record<string, ChecklistItem> = Object.fromEntries(cl.map(c => [c.key, c]))
    const klaarN = cl.filter(c => c.done).length
    const isHuidig = i === huidigeFase
    const brouwBi = mijnBi.filter((x: any) => !isDryHopRij(x))
    const dryHopBi = mijnBi.filter((x: any) => isDryHopRij(x))
    // Stabiele open/dicht-props voor een FlowStap (id uniek per fase+stap),
    // en het anker waar een volgende stap uit de lijst Batches landt.
    const so = (id: string, done: boolean) => ({
      open: stapOpen(`${i}:${id}`, done),
      onToggle: () => toggleStap(`${i}:${id}`, done),
      anker: batchSectieAnker(faseStatus, id),
    })
    // CCP 1 — vrijgave vóór koelen. Eén kaart: aan het eind van Vergisten, en
    // bovenaan Conditioneren zolang hij daar nog open staat.
    const renderCcp1 = () => (
      <FlowStap title={t('haccp_ccp1_titel')} done={!!clMap.vrijgave?.done}
        detail={clMap.vrijgave?.detail} {...so('vrijgave', !!clMap.vrijgave?.done)}>
        <VrijgaveSectie
          batch={selB} bi={bi} ing={ing} lots={lots} gistMetingen={gistMetingen}
          setGistMetingen={setGistMetingen} updateBatch={updateBatch}
          vrijgaven={haccpVrijgaven} setVrijgaven={setHaccpVrijgaven}
          capa={capa} setCapa={setCapa}
          afwijkingen={haccpAfwijkingen} setAfwijkingen={setHaccpAfwijkingen}
          haccpInstellingen={haccpInst} whoami={whoami}
          auditLog={auditLog} setAuditLog={setAuditLog}
        />
      </FlowStap>
    )
    // Zelden nodig: alleen in beeld als er al iets staat of als het via het
    // ⋯-menu van de batch is gevraagd (`toonExtra`).
    const verliesZichtbaar = mijnVerlies.length > 0 || extraStappen.includes(`${selB.id}:verlies`)
    const tankmoveZichtbaar = extraStappen.includes(`${selB.id}:tankmove`)
    return (
      <div className="p-4 space-y-3">
        {/* Compacte kop — de fase is al geselecteerd via de fasebalk
            hierboven; geen zin die de kop herhaalt. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="text-[15px] font-semibold text-gray-900">{STATUS_LABELS[faseStatus]}</h2>
          {cl.length > 0 && (
            <span className="text-xs text-gray-600">
              {t('flow_klaar_n_van_m').replace('{n}', String(klaarN)).replace('{m}', String(cl.length))}
            </span>
          )}
        </div>
        {!isHuidig && (
          <div className="text-xs px-3 py-2 rounded-lg bg-gray-50 border border-gray-200 text-gray-500">
            {i < huidigeFase ? t('flow_fase_afgerond') : t('flow_fase_toekomstig')}
          </div>
        )}

        {/* Vergisten en Conditioneren: de kerncijfers en de grafiek bovenaan. */}
        {(faseStatus === 'Vergisten' || faseStatus === 'Conditioneren') && renderKern(faseStatus)}

        {/* Stappen: de kortere fases (Gepland/Afvullen/Gesloten) staan op desktop
            in twee kolommen (masonry via CSS columns), zodat je meer in één
            oogopslag ziet. Brouwen, Vergisten en Conditioneren verzorgen hun
            eigen vaste tweekoloms-indeling (zie hieronder) en staan hier dus in
            één verticale stroom — hun metingen/grafiek-kaarten krijgen een eigen
            volle-breedte band i.p.v. dwars door een masonry-kolom te snijden. */}
        {/* Afvullen is sinds de checklist één kaart: die hoort over de volle
            breedte, niet in een masonry-kolom van de halve breedte. */}
        <div className={['Brouwen', 'Vergisten', 'Conditioneren', 'Afgevuld'].includes(faseStatus)
          ? 'space-y-3'
          : 'lg:columns-2 lg:gap-3 [&>*]:mb-3 [&>*]:break-inside-avoid'}>

        {/* ── Gepland ─────────────────────────────────────────────────────── */}
        {faseStatus === 'Gepland' && (() => {
          const receptDone = !!clMap.recept?.done && !!clMap.ingredienten?.done
          const planningDone = !!clMap.tank?.done && !!clMap.datum?.done
          const planningDetail = [selB.tank || null, selB.datum ? fmtD(selB.datum) : null].filter(Boolean).join(' · ')
          return (
            <>
              <FlowStap title={t('flow_sectie_recept')} done={receptDone} detail={clMap.ingredienten?.detail} {...so('recept', receptDone)}>
                {renderReceptKaart()}
              </FlowStap>
              <FlowStap title={t('flow_stap_planning')} done={planningDone} detail={planningDetail || undefined} {...so('planning', planningDone)}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tankVrijTeKiezen
                    ? <Sel label={t('flow_chk_tank')} value={selB.tank || ''} onChange={v => updateBatch({ tank: v })}
                        opts={tankOptiesOpDatum(selB)} />
                    : tankVast}
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">{t('lbl_datum')}</label>
                    <input aria-label={t('lbl_datum')} type="date" value={selB.datum || ''} onChange={e => updateBatch({ datum: e.target.value })}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white t-input outline-none transition-all duration-150 shadow-sm" />
                  </div>
                  {/* Tanktijd + auto-bereken (overgenomen van de Batches-pagina) */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">{t('plan_tank_tijd')}</label>
                    <div className="flex items-center gap-1">
                      <input aria-label={t('plan_tank_tijd')} type="number" value={String(selB.tank_dagen ?? '')}
                        onChange={e => updateBatch({ tank_dagen: e.target.value === '' ? '' : Number(e.target.value) })}
                        placeholder={String(berekenTanktijd(selB.vergistingsprofiel, Number(planningInst?.conditioneren_dagen ?? 14)) || 14)}
                        className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-24 bg-white t-input outline-none shadow-sm" />
                      {(() => {
                        const profiel = selB.vergistingsprofiel
                        const berekend = berekenTanktijd(profiel, Number(planningInst?.conditioneren_dagen ?? 14))
                        const tooltip = `${t('plan_tanktijd_tooltip')}: ${sumVergistingDagen(profiel)}d + ${planningInst?.conditioneren_dagen ?? 14}d = ${berekend}d`
                        return (
                          <button type="button" onClick={() => updateBatch({ tank_dagen: berekend })}
                            disabled={!Array.isArray(profiel) || profiel.length === 0} title={tooltip}
                            className="text-xs px-2 py-1.5 rounded border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap">
                            <Icon n="hash" /> {t('plan_tanktijd_bereken')}
                          </button>
                        )
                      })()}
                    </div>
                  </div>
                </div>
                {selB.tank && tankStatussen?.[selB.tank]?.status && tankStatussen[selB.tank].status !== 'Ontsmet' && (
                  <div className="text-xs px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-orange-700">
                    {t('flow_tank_niet_ontsmet').replace('{status}', t(TANK_REINIGING_LABEL_KEY[tankStatussen[selB.tank].status] || '') || tankStatussen[selB.tank].status)}
                  </div>
                )}
              </FlowStap>
              {takenVoorFase('Gepland').length > 0 && (
                <FlowStap title={t('flow_chk_voorbereiding')} done={!!clMap.taken?.done} detail={clMap.taken?.detail} {...so('taken', !!clMap.taken?.done)}>
                  {renderTaken('Gepland')}
                </FlowStap>
              )}
            </>
          )
        })()}

        {/* ── Brouwen ─────────────────────────────────────────────────────── */}
        {/* Eén doorlopende brouwdag-flow: het afweeg/afboek-blok en de koel-log
            zitten verweven in de wizard (afboekSlot resp. koelstap), zodat je
            van boven naar beneden werkt. De losse Water-additie-sectie is
            vervallen — ingrediënten voeg je nu direct in het afboek-blok toe. */}
        {faseStatus === 'Brouwen' && (() => {
          // De gisttank is op de brouwdag alleen gereserveerd, nog niet bezet:
          // het wort gaat er pas na het koelen in. Tot die tijd kun je hem hier
          // (om)kiezen en de reiniging/ontsmetting vastleggen — precies wat je
          // tijdens het maischen en koken doet.
          const gistTank = selB.tank ? (tanks || []).find((tk: any) => tk.id === selB.tank) : null
          const gistEntry = selB.tank ? tankStatussen?.[selB.tank] : null
          const gistStatus = gistEntry?.status || null
          const gistLabel = gistStatus
            ? (t(TANK_REINIGING_LABEL_KEY[gistStatus] || '') || gistStatus)
            : t('dash_tank_status_onbekend')
          const gistPill = gistStatus === 'Ontsmet' ? 'bg-green-100 text-green-700'
            : gistStatus === 'Schoon' ? 'bg-blue-100 text-blue-700'
            : gistStatus === 'Vuil' ? 'bg-red-100 text-red-700'
            : 'bg-gray-100 text-gray-500'
          const laatsteReiniging = selB.tank ? laatsteTankReiniging(selB.tank, tankLog) : null
          const tankDone = !!clMap.tank?.done
          return (
            <>
              <FlowStap title={t('flow_stap_gisttank')} done={tankDone} detail={clMap.tank?.detail} {...so('gisttank', tankDone)}>
                <p className="text-xs text-gray-500">{t('flow_gisttank_uitleg')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tankVrijTeKiezen
                    ? <Sel label={t('flow_chk_tank')} value={selB.tank || ''} onChange={v => updateBatch({ tank: v })}
                        opts={tankOptiesVoor(selB.id)} />
                    : tankVast}
                  {selB.tank && (
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 mb-1">{t('lbl_status')}</label>
                      <div className="flex flex-wrap items-center gap-2 min-h-[38px]">
                        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${gistPill}`}>{gistLabel}</span>
                        {gistEntry?.sinds && <span className="text-xs text-gray-500">{t('dash_tank_sinds').replace('{d}', fmtD(gistEntry.sinds))}</span>}
                      </div>
                      {laatsteReiniging && (
                        <div className="text-xs text-gray-400 mt-1">
                          {t('dash_tank_laatste_reiniging')}: {fmtD(laatsteReiniging.datum)} · {laatsteReiniging.uitgevoerd_door}
                          {laatsteReiniging.middel ? ` · ${laatsteReiniging.middel}` : ''}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {selB.tank && gistStatus !== 'Ontsmet' && (
                  <div className="text-xs px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-orange-700">
                    {t('flow_tank_niet_ontsmet').replace('{status}', gistLabel)}
                  </div>
                )}
                {selB.tank && (
                  <TankReinigingForm tankId={selB.tank} tankNaam={gistTank?.naam}
                    tankStatussen={tankStatussen} setTankStatussen={setTankStatussen}
                    tankLog={tankLog} setTankLog={setTankLog}
                    auditLog={auditLog} setAuditLog={setAuditLog}
                    standaardDoor={(whoami?.gebruiker || '').trim()}
                    middelen={reinigingsmiddelen} retourEntity={retourSensorVoorTank(haInst, selB.tank)}
                    onOpgeslagen={(status) => addLog({type: 'hygiene', batch_id: selB.id,
                      referentie: `${t(TANK_REINIGING_LABEL_KEY[status] || '') || status} — ${gistTank?.naam || selB.tank}`})} />
                )}
              </FlowStap>
              {/* Ankers zonder eigen kaart staan absoluut: geen extra witruimte tussen de kaarten. */}
              <div id={batchSectieAnker('Brouwen', 'brouwdag')} className="absolute scroll-mt-24" aria-hidden="true" />
              <BrouwdagWizard batch={selB} setBat={setBat} bi={bi} setBi={setBi}
                auditLog={auditLog} setAuditLog={setAuditLog}
                stappen={brouwdagStappen} setStappen={setBrouwdagStappen}
                tanks={tanks} batches={bat} tankStatussen={tankStatussen}
                lots={lots} ingredienten={ing}
                hopStorageDefault={brouwprocesInst?.hop_storage}
                recepten={recepten}
                koelLogs={koelLogs} setKoelLogs={setKoelLogs}
                afboekSlot={
                  <div className="bg-white rounded-xl shadow-card overflow-hidden">
                    <SectionHeader title={t('flow_sectie_afboeken')} info={clMap.afgeboekt?.detail || null} />
                    <div className="p-4">{renderAfboekTabel(brouwBi, true)}</div>
                  </div>
                } />
              {takenVoorFase('Brouwen').length > 0 && (
                <FlowStap title={t('flow_chk_taken')} done={!!clMap.taken?.done} detail={clMap.taken?.detail} {...so('taken', !!clMap.taken?.done)}>
                  {renderTaken('Brouwen')}
                </FlowStap>
              )}
            </>
          )
        })()}

        {/* ── Vergisten ───────────────────────────────────────────────────── */}
        {/* Eén lijst van boven naar beneden, in de volgorde waarin je het
            doet: meten, het schema, dry hop, de taken; onderaan de FG en CCP 1
            (hieronder). Verlies alleen als er iets is of als het gevraagd is. */}
        {faseStatus === 'Vergisten' && (() => {
          // Dry hop is alleen relevant als het recept dry-hop-additions heeft
          // óf er al dry-hops voor deze batch geregistreerd zijn.
          const mijnDryHops = (dryHops || []).filter((h: any) => h.batch_id === selB.id)
          const dryHopVanToepassing = dryHopBi.length > 0 || mijnDryHops.length > 0
          return (
            <>
              <FlowStap title={t('flow_stap_metingen')} done={!!clMap.metingen?.done}
                detail={clMap.metingen?.detail ? `${clMap.metingen.detail}×` : undefined}
                {...so('metingen', !!clMap.metingen?.done)}>
                {renderMetingen()}
              </FlowStap>
              <FlowStap title={t('flow_sectie_schema')} optional done={schemaProfiel.length > 0} {...so('schema', true)}>
                {renderVergistingsSchema()}
                <div className="pt-1">
                  <TempControl tank={selB.tank} haInst={haInst} haTankTemps={haTankTemps}
                    doelTemp={doelTemp} doelLabel={t('flow_temp_doel')} />
                </div>
              </FlowStap>
              {dryHopBi.length > 0 && (
                <FlowStap title={t('flow_dryhop_afboek_titel')} done={!!clMap.dryhop?.done} detail={clMap.dryhop?.detail} {...so('dryhop', !!clMap.dryhop?.done)}>
                  {renderAfboekTabel(dryHopBi)}
                </FlowStap>
              )}
              {dryHopVanToepassing && (
                <DryHopSection auditLog={auditLog} setAuditLog={setAuditLog} batch={selB} dryHops={dryHops} setDryHops={setDryHops} ingredienten={ing} />
              )}
              {takenVoorFase('Vergisten').length > 0 && (
                <FlowStap title={t('flow_chk_taken')} done={!!clMap.taken?.done} detail={clMap.taken?.detail} {...so('taken', !!clMap.taken?.done)}>
                  {renderTaken('Vergisten')}
                </FlowStap>
              )}
              {verliesZichtbaar && (
                <FlowStap title={t('flow_sectie_verlies')} optional done={mijnVerlies.length > 0}
                  detail={mijnVerlies.length ? `${mijnVerlies.length} · ${verliesL.toFixed(1)} L` : undefined}
                  {...so('verlies', true)}>
                  {renderVerlies('monster')}
                </FlowStap>
              )}
            </>
          )
        })()}

        {/* ── Conditioneren ───────────────────────────────────────────────── */}
        {/* Eén lijst: temperatuur en cold crash, carbonatie, pH, de taken en
            de metingen. Verlies en tank verplaatsen alleen als er iets is of
            als het via het ⋯-menu gevraagd is. */}
        {faseStatus === 'Conditioneren' && (
          <>
            {/* CCP 1 hoort aan het eind van de gisting. Staat hij hier nog
                open (batch eerder doorgezet), dan bovenaan: eerst vrijgeven,
                dan koelen. Vrijgegeven = hier geen kaart meer. */}
            {!clMap.vrijgave?.done && renderCcp1()}
            {/* Alcohol voor accijns en THT — bovenaan: zonder vastgezette ABV
                geen afvulsessie (opzet 5.3). Dit was de taak "Definitieve ABV
                bevestigd" met een invulveld; één plek, geen tweede veld. */}
            {abvRegel()}
            <FlowStap title={t('flow_temp_titel')} optional done={!!selB.cold_crash_datum} {...so('temp', true)}>
              <TempControl tank={selB.tank} haInst={haInst} haTankTemps={haTankTemps}
                doelTemp={doelTemp} doelLabel={selB.cold_crash_datum ? t('flow_temp_doel_coldcrash') : t('flow_temp_doel')} />
              {/* Cold-crash — zelfde preset en server-ramp als op het Dashboard */}
              {(() => {
                const ccActive = !!selB.cold_crash_datum
                const ccTarget = Number(selB.cold_crash_target ?? coldcrashInst?.target_temp ?? 2)
                const ccRamp = Number(selB.cold_crash_ramp ?? coldcrashInst?.ramp_per_uur ?? 1)
                const tankTempRaw = selB.tank != null ? haTankTemps?.[selB.tank] : undefined
                const tankTemp = typeof tankTempRaw === 'number' && !isNaN(tankTempRaw) ? tankTempRaw : null
                const reached = ccActive && tankTemp != null && tankTemp <= ccTarget + 0.5
                return ccActive ? (
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                      reached ? 'bg-green-100 text-green-700 ring-1 ring-green-200' : 'bg-blue-100 text-blue-700 ring-1 ring-blue-200'}`}>
                      <Icon n="snowflake" /> {reached ? t('dashboard_coldcrash_reached') : t('dashboard_coldcrash_active')}
                    </span>
                    <span className="text-gray-500">→ {ccTarget}°C @ {ccRamp}°C/{t('lbl_uur')}</span>
                    <span className="text-gray-600">· {t('lbl_gestart')}: {fmtD(selB.cold_crash_datum)}</span>
                    <BevestigKnop v="secondary" s="sm" vraag={t('dashboard_coldcrash_stop_confirm')} onBevestig={stopColdCrash}>{t('dashboard_coldcrash_stop_btn')}</BevestigKnop>
                  </div>
                ) : !magKoelen ? null : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <BevestigKnop v="primary" s="sm" vraag={coldCrashVraag()} onBevestig={() => { void startColdCrash() }}><Icon n="snowflake" /> {t('dashboard_coldcrash_btn')}</BevestigKnop>
                    {coldcrashInst?.enabled && (
                      <span className="text-xs text-gray-600">→ {coldcrashInst.target_temp}°C @ {coldcrashInst.ramp_per_uur}°C/{t('lbl_uur')}</span>
                    )}
                  </div>
                )
              })()}
            </FlowStap>
            <FlowStap title={t('carb_title')} done={!!clMap.carb?.done} detail={clMap.carb?.detail} {...so('carb', !!clMap.carb?.done)}>
              {renderCarbonatie()}
            </FlowStap>
            <FlowStap title={t('batch_info_product_ph')} optional done={Number(selB.product_ph) > 0}
              detail={Number(selB.product_ph) > 0 ? String(selB.product_ph) : undefined}
              {...so('ph', Number(selB.product_ph) > 0)}>
              {renderFaseVelden('Conditioneren')}
            </FlowStap>
            {takenVoorFase('Conditioneren').length > 0 && (
              <FlowStap title={t('flow_chk_taken')} done={!!clMap.taken?.done} detail={clMap.taken?.detail} {...so('taken', !!clMap.taken?.done)}>
                {renderTaken('Conditioneren')}
              </FlowStap>
            )}
            <FlowStap title={t('flow_stap_metingen')} optional done={handmatigeMetingen.length >= 2}
              detail={handmatigeMetingen.length ? `${handmatigeMetingen.length}×` : undefined} {...so('meting', true)}>
              {renderMetingen()}
            </FlowStap>
            {verliesZichtbaar && (
              <FlowStap title={t('flow_sectie_verlies')} optional done={mijnVerlies.length > 0}
                detail={mijnVerlies.length ? `${mijnVerlies.length} · ${verliesL.toFixed(1)} L` : undefined}
                {...so('verlies', mijnVerlies.length > 0)}>
                {renderVerlies('gist_dump')}
              </FlowStap>
            )}
            {tankmoveZichtbaar && (
              <FlowStap title={t('flow_sectie_tankmove')} optional done={false} {...so('tankmove', true)}>
                {renderTankMove()}
              </FlowStap>
            )}
          </>
        )}

        {/* ── Afvullen ─────────────────────────────────────────────────────── */}
        {/* De hele fase is één checklist: hygiëne, sessie, de twee CCP's, het
            afvullen zelf en het restvolume staan als gelijkwaardige regels
            onder elkaar in plaats van als losse stapkaarten met panelen erin. */}
        {faseStatus === 'Afgevuld' && abvRegelInAfvullen && abvRegel()}
        {faseStatus === 'Afgevuld' && <div id={batchSectieAnker('Afgevuld', 'sessie')} className="absolute scroll-mt-24" aria-hidden="true" />}
        {faseStatus === 'Afgevuld' && (
          <AfvulSessieSectie
            batch={selB} bi={bi} ing={ing} lots={lots} abvBatch={etiketW.abv.waarde} av={av} setAv={setAv}
            producten={producten} verpakkingen={verpakkingen}
            recepten={recepten} batches={bat}
            vrijgaven={haccpVrijgaven}
            verkoopvrijgaven={verkoopVrijgaven} setVerkoopvrijgaven={setVerkoopVrijgaven}
            sessies={afvulSessies} setSessies={setAfvulSessies}
            sluitcontroles={haccpSluitcontroles} setSluitcontroles={setHaccpSluitcontroles}
            etiketcontroles={haccpEtiketcontroles} setEtiketcontroles={setHaccpEtiketcontroles}
            capa={capa} setCapa={setCapa}
            afwijkingen={haccpAfwijkingen} setAfwijkingen={setHaccpAfwijkingen}
            haccpInstellingen={haccpInst} whoami={whoami}
            auditLog={auditLog} setAuditLog={setAuditLog}
            actieveSessieId={actieveSessieId} setActieveSessieId={setActieveSessieId}
            onAchterafControleren={controleerAfvulling}
            onAchterafAfvullen={boekAfvulling}
            refreshSessies={refreshAfvulSessies}
            haInst={haInst} haTankTemps={haTankTemps} gistMetingen={gistMetingen}
            onderdelen={onderdelen} heeftClaude={heeftClaude}
            registratie={renderAfvulForm()}
            registratieZonderSessie={isLegacyBatch(selB.id, av || [])}
            lijst={renderAfvulLijst()}
            taken={takenVoorFase('Afgevuld').length > 0 ? renderTaken('Afgevuld') : null}
            takenDone={!!clMap.taken?.done} takenDetail={clMap.taken?.detail}
            verlies={renderVerlies('tankrest')}
            verliesDone={!!clMap.restvolume?.done} verliesDetail={clMap.restvolume?.detail}
          />
        )}
        {/* Priming sugar — alleen als de brouwerij hem in Instellingen aanzet
            (hergisting op fles); de schakelaar deed sinds de oude Batches-
            pagina niets meer. */}
        {faseStatus === 'Afgevuld' && brouwprocesInst?.priming_sugar_enabled && (
          <PrimingSugarCalc batch={selB} afvullingen={mijnAv} verliesRegistraties={mijnVerlies} />
        )}

        {/* ── Gereed: afsluitende taken ────────────────────────────────────── */}
        {faseStatus === 'Gesloten' && takenVoorFase('Gesloten').length > 0 && (
          <FlowStap title={t('flow_chk_taken')} done={!!clMap.taken?.done} detail={clMap.taken?.detail} {...so('taken', !!clMap.taken?.done)}>
            {renderTaken('Gesloten')}
          </FlowStap>
        )}
        </div>

        {/* ── Vergisten: FG-meting als sluitstuk (volle breedte, onderaan) ──── */}
        {faseStatus === 'Vergisten' && (() => {
          // De stap is afgevinkt zodra de FG is ingevuld. Of het bier
          // uitgegist en stabiel is, beoordeelt CCP 1 hieronder — één regel.
          const fgIngevuld = !!clMap.fg?.done
          return (
            <>
              <FlowStap title={t('flow_stap_fg')} done={fgIngevuld} detail={clMap.fg?.detail || undefined}
                {...so('fg', fgIngevuld)}>
                {renderFaseVelden('Vergisten')}
                <div className="text-xs text-gray-500">{t('flow_fg_auto_meting')}</div>
              </FlowStap>
              {/* CCP 1 — sluitstuk van de gisting: pas na de vrijgave koelen,
                  gist dumpen en carboneren. */}
              {renderCcp1()}
            </>
          )
        })()}

        {/* ── Gereed: samenvatting + financieel resultaat (volle breedte) ──── */}
        {faseStatus === 'Gesloten' && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {l: t('batch_info_og'), v: fmtSg(selB.OG)},
                {l: t('batch_info_fg'), v: fmtSg(selB.FG)},
                {l: t('etiket_regel_abv'), v: Number(selB.ABV) > 0 ? fmtAbv(selB.ABV, getLang()) : '—'},
                {l: t('flow_sum_rendement'), v: Number(selB.liter_vergist) > 0 && afgevuldL > 0
                  ? `${(afgevuldL / Number(selB.liter_vergist) * 100).toFixed(0)}%` : '—'},
                {l: t('flow_sum_vergist'), v: `${Number(selB.liter_vergist) || 0} L`},
                {l: t('flow_sum_afgevuld'), v: `${afgevuldL.toFixed(1)} L`},
                {l: t('flow_sum_verlies'), v: `${verliesL.toFixed(1)} L`},
                {l: t('flow_sum_stuks'), v: String(afgevuldStuks)},
              ].map(x => (
                <div key={x.l} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <div className="text-xs font-semibold text-gray-500">{x.l}</div>
                  <div className="text-lg font-bold text-gray-800">{x.v}</div>
                </div>
              ))}
            </div>
            {renderFinancieel()}
            {renderTijdlijn()}
          </>
        )}

        {/* Fase-acties — alleen op de actieve fase. Wat de stap tegenhoudt
            staat bij de knop (die staat dan uit); wat hij eerst vraagt zit in
            de knop (BevestigKnop) — geen alert() of confirm(). */}
        {isHuidig && (() => {
          const ov = faseOvergang()
          const vorigeLabel = huidigeFase > 0 ? STATUS_LABELS[STATUSSEN[huidigeFase - 1]] : ''
          const volgendeLabel = ov ? `${t('flow_volgende').replace('{fase}', STATUS_LABELS[STATUSSEN[ov.volgende]])} →` : ''
          // Telefoon: de ActieBalk onderin is de enige primaire knop. Voert hij
          // deze overgang zelf uit, dan staat hij hier niet nog eens; anders
          // (een andere stap, of de vraag die hier in de knop zit) secundair.
          const balkDoetHem = !!balk && balk.actie.soort === 'overgang' && !balk.blokkade && !!ov && balk.actie.naar === STATUSSEN[ov.volgende]
          const volgendeV: 'primary' | 'secondary' = balk ? 'secondary' : 'primary'
          return (
            <div id={batchSectieAnker(faseStatus, 'overgang')} className="space-y-2 pt-2 border-t border-gray-100 scroll-mt-24">
              {faseMelding && (
                <div role="alert" className="text-sm px-3 py-2 rounded-lg border border-orange-200 bg-orange-50 text-orange-800">{faseMelding}</div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-gray-500">
                  {cl.length === 0 ? '' : klaarN === cl.length
                    ? <span className="text-green-600 font-medium">{t('flow_alles_klaar')}</span>
                    : cl.length - klaarN === 1 ? t('flow_punt_open') : t('flow_punten_open').replace('{n}', String(cl.length - klaarN))}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {huidigeFase > 0 && (
                    <BevestigKnop v="secondary" s="sm" vraag={t('flow_confirm_vorige').replace('{fase}', vorigeLabel)}
                      onBevestig={() => gaNaarFase(huidigeFase - 1)}>
                      ← {vorigeLabel}
                    </BevestigKnop>
                  )}
                  {/* De reden staat vlak voor de knop en breekt er samen mee af. */}
                  {ov && !balkDoetHem && (
                    <span className="inline-flex flex-wrap items-center justify-end gap-2">
                      {ov.blokkade && <span className="text-xs text-gray-500">{ov.blokkade}</span>}
                      {ov.vraag && !ov.blokkade
                        ? <BevestigKnop v={volgendeV} s="sm" vraag={ov.vraag} onBevestig={() => gaNaarFase(ov.volgende)}>{volgendeLabel}</BevestigKnop>
                        : <Btn v={volgendeV} s="sm" disabled={!!ov.blokkade} onClick={() => gaNaarFase(ov.volgende)}>{volgendeLabel}</Btn>}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        })()}
      </div>
    )
  }

  // De kop: titel uit batchTitel (overal gelijk; op de telefoon staat hij in
  // de kopbalk), en de ketenregel Recept › Product › Tank in elke fase — het
  // recept stond vroeger alleen in Gepland, het product alleen in het
  // ingeklapte Batchgegevens.
  const kopTitel = titelVan(selB)
  // Het ⋯-menu van de kop: Batchdossier (telefoon; op het bureau staat het
  // als knop), Printen, Gegevens bewerken, en bij Gepland Recept opnieuw
  // toepassen en Verwijderen (met vijf seconden terugweg; kan het niet, dan
  // staat de reden onder de actie).
  const openGegevens = () => {
    setGegevensOpen(true)
    setTimeout(() => document.getElementById('batch-gegevens')?.scrollIntoView({behavior: 'smooth', block: 'start'}), 50)
  }
  const verwijderReden = selB.status === 'Gepland' ? verwijderBlokkade(selB) : null
  // ── Brewfather: koppelen, verschillen, verweesd (utils/bfKoppeling.ts,
  // utils/bfBatchSync.ts; App.tsx haalt op of schrijft terug, utils/bfRichting.ts) ──
  const magBatchSchrijven = rolMagKey(whoami?.rol, 'batches')
  const bfGevolgen = bfKoppelGevolgen(bfRichting)
  const bfVeldNamen = (velden: BfVeld[]) => velden.map(v => t(BF_VELD_LABEL[v])).join(', ')
  const pasBfToe = (id: number, ch: Record<string, unknown>, overgenomen: BfOvername[], omschrijving: string) => {
    setBat((prev: any[]) => prev.map((b: any) => b.id === id ? {...b, ...ch} : b))
    const velden: Record<string, {oud: any, nieuw: any}> = {}
    for (const o of overgenomen) velden[o.veld] = {oud: o.oud, nieuw: o.nieuw}
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: id, actie: 'gewijzigd',
      ...(Object.keys(velden).length ? {velden} : {}), omschrijving})
  }
  const bfOvernemen = (velden?: BfVeld[]) => {
    const u = bfVerschilOvernemen(selB, velden)
    pasBfToe(selB.id, u.ch, u.overgenomen, t('audit_brewfather_overgenomen').replace('{velden}', bfVeldNamen(u.overgenomen.map(o => o.veld))))
  }
  const bfHouden = (velden?: BfVeld[]) => {
    const gekozen = (velden || Object.keys(selB.bf_verschil || {})) as BfVeld[]
    pasBfToe(selB.id, bfVerschilHouden(selB, velden), [], t('audit_brewfather_gehouden').replace('{velden}', bfVeldNamen(gekozen)))
  }
  const bfKoppel = (k: BfKandidaat) => {
    const naam = k.batchNo ? `${k.naam} #${k.batchNo}` : k.naam
    setBat((prev: any[]) => prev.map((b: any) => b.id === selB.id ? {...b, ...bfKoppelWijziging(k.bf)} : b))
    logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: selB.id, actie: 'gewijzigd',
      omschrijving: t('audit_brewfather_gekoppeld').replace('{naam}', naam)})
    setBfKoppelOpen(false)
    toonMelding([t('bf_gekoppeld').replace('{naam}', naam), ...bfGevolgen.map(g => t(g))].join(' '))
  }
  const bfOntkoppel = () => {
    const id = selB.id
    undo.plan(`bf-ontkoppel-${id}`, t('bf_ontkoppeld_undo'), () => {
      setBat((prev: any[]) => prev.map((b: any) => b.id === id ? {...b, ...bfOntkoppelen()} : b))
      logAudit(auditLog, setAuditLog, {entiteit: 'Batch', entiteit_id: id, actie: 'gewijzigd', omschrijving: t('audit_brewfather_ontkoppeld')})
    })
  }
  const bfActies: RowActie[] = bfAan && magBatchSchrijven ? [
    selB.brewfather_id
      ? { id: 'bf-ontkoppel', label: t('bf_ontkoppel_actie'), onClick: bfOntkoppel }
      : { id: 'bf-koppel', label: t('bf_koppel_actie'), onClick: () => setBfKoppelOpen(true) },
  ] : []

  // ── "Er is iets mis" ────────────────────────────────────────────────────
  // Vastleggen: kwaliteit = een afgehandelde klacht; veiligheid = in dezelfde
  // handeling de voorraad van die lotcodes blokkeren en de NVWA-klok starten.
  const legIncidentVast = (invoer: IncidentInvoer, extra: { oorzaak: string }) => {
    if (!setHaccpIncidenten) return
    const paraaf = maakParaaf(whoami)
    let inc = nieuwIncident(newId(haccpIncidenten || []), invoer, paraaf)
    if (inc.soort === 'kwaliteit') inc = sluitIncident(inc, { oorzaak: extra.oorzaak }, paraaf)
    setHaccpIncidenten((prev: HaccpIncident[]) => [...(prev || []), inc])
    if (inc.soort === 'veiligheid') setAv((prev: any[]) => blokkeerVoorIncident(prev || [], inc))
    logAudit(auditLog, setAuditLog, {
      entiteit: 'Incident', entiteit_id: inc.id, actie: 'aangemaakt',
      omschrijving: `${kopTitel.titel} ${inc.lotcodes.join(', ')}: ${inc.soort}${inc.gevaar ? ` (${inc.gevaar})` : ''} — ${inc.omschrijving}`,
    })
    setIncidentBladOpen(false)
  }
  const wijzigIncident = (nieuw: HaccpIncident) => {
    if (!setHaccpIncidenten) return
    setHaccpIncidenten((prev: HaccpIncident[]) => (prev || []).map(i => i.id === nieuw.id ? nieuw : i))
    const wat = [nieuw.nvwa_gemeld_op && 'NVWA gemeld', nieuw.afnemers_gewaarschuwd_op && 'afnemers gewaarschuwd'].filter(Boolean).join(', ')
    logAudit(auditLog, setAuditLog, { entiteit: 'Incident', entiteit_id: nieuw.id, actie: 'gewijzigd', omschrijving: `${kopTitel.titel}: ${wat}` })
  }
  const sluitIncidentAf = (inc: HaccpIncident, invoer: { oorzaak: string; maatregel: string; onterecht: boolean }) => {
    if (!setHaccpIncidenten) return
    const paraaf = maakParaaf(whoami)
    const dicht = sluitIncident(inc, invoer, paraaf)
    setHaccpIncidenten((prev: HaccpIncident[]) => (prev || []).map(i => i.id === inc.id ? dicht : i))
    // Onterecht vermoeden: alleen wat dít incident blokkeerde komt weer vrij —
    // en niet wat ook onder een ander veiligheidsincident valt.
    if (invoer.onterecht) setAv((prev: any[]) => herblokkeer(deblokkeerIncident(prev || [], inc.id, paraaf.tijdstip), haccpIncidenten, inc.id))
    logAudit(auditLog, setAuditLog, {
      entiteit: 'Incident', entiteit_id: inc.id, actie: 'gewijzigd',
      omschrijving: `${kopTitel.titel}: ${invoer.onterecht ? 'afgesloten, vermoeden onterecht' : 'afgesloten'} — ${dicht.oorzaak}`,
    })
  }
  const incidentProduct = (producten || []).find((x: any) => x.id === selB.product_id)
  const incidentKaarten = (haccpIncidenten || [])
    .filter(i => i && i.batch_id === selB.id && i.status === 'open')
    .map(inc => {
      const trace = traceBatch(selB.id, inc.sessie_ids, {
        batches: bat, sessies: afvulSessies, afvullingen: av, uitleveringen: uit, afboekingen,
        klanten, bestellingPicks, bestellingen,
      })
      const tht = (afvulSessies || []).filter((x: any) => inc.sessie_ids.includes(x.id) && x.tht).map((x: any) => fmtD(x.tht))
      return (
        <IncidentKaart key={inc.id} inc={inc} trace={trace} tht={tht}
          bier={incidentProduct?.naam || kopTitel.titel}
          brouwerij={{ naam: breweryDetails?.naam, email: breweryDetails?.email }}
          onWijzig={wijzigIncident} onSluit={invoer => sluitIncidentAf(inc, invoer)}
          onNaarProduct={gaNaar && selB.product_id ? () => gaNaar({ pagina: 'producten', id: selB.product_id }) : undefined} />
      )
    })

  // Een zelden gebruikte stap in beeld zetten (⋯-menu): de fase open, de stap
  // open, en erheen scrollen.
  const toonExtra = (wat: 'verlies' | 'tankmove' | 'afgekeurd') => {
    const sleutel = `${selB.id}:${wat}`
    setExtraStappen(prev => prev.includes(sleutel) ? prev : [...prev, sleutel])
    const anker = wat === 'afgekeurd' ? 'batch-afgekeurd' : batchSectieAnker(STATUSSEN[huidigeFase], wat)
    if (wat !== 'afgekeurd') {
      setOpenFasen([huidigeFase])
      setOpenStappen(prev => ({...prev, [`${huidigeFase}:${wat}`]: true}))
    }
    setTimeout(() => document.getElementById(anker)?.scrollIntoView({behavior: 'smooth', block: 'start'}), 80)
  }
  const afgekeurdZichtbaar = (verliesRegistraties || []).some((r: any) => r.batch_id === selB.id && r.bron === 'afgekeurd')
    || extraStappen.includes(`${selB.id}:afgekeurd`)
  const kopActies: RowActie[] = [
    ...(dossierBeschikbaar && telefoon ? [{
      id: 'dossier', label: dossierBezig ? t('mail_generating_pdf') : t('batchdossier_knop'),
      onClick: () => { void dossierPdf() }, disabled: dossierBezig,
    }] : []),
    ...(dossierBeschikbaar ? [{
      id: 'print', label: t('batch_kop_printen'), title: t('batchdossier_print_uitleg'),
      onClick: () => printBatchDossier(dossierRapport(), ...dossierBriefhoofd()),
    }] : []),
    { id: 'gegevens', label: t('batch_kop_gegevens'), onClick: openGegevens },
    // Zelden nodig, daarom hier en niet als vaste stap op de pagina.
    ...(magBatchSchrijven && (selB.status === 'Vergisten' || selB.status === 'Conditioneren')
      ? [{ id: 'verlies', label: t('batch_kop_verlies'), onClick: () => toonExtra('verlies') }] : []),
    ...(magBatchSchrijven && selB.status === 'Conditioneren'
      ? [{ id: 'tankmove', label: t('flow_sectie_tankmove'), onClick: () => toonExtra('tankmove') }] : []),
    ...(magBatchSchrijven && selB.status !== 'Gepland'
      ? [{ id: 'afgekeurd', label: t('batch_kop_afgekeurd'), onClick: () => toonExtra('afgekeurd') }] : []),
    // "Er is iets mis": een klacht of incident bij deze batch (utils/incident.ts).
    ...(setHaccpIncidenten && magBatchSchrijven ? [{ id: 'incident', label: t('incident_actie'), onClick: () => setIncidentBladOpen(true) }] : []),
    ...bfActies,
    ...(selB.status === 'Gepland' ? [
      { id: 'recept', label: t('batch_kop_recept_opnieuw'), title: t('batch_sync_recept_title').replace('{recept}', kopTitel.receptNaam || ''), onClick: openReceptPicker },
      {
        id: 'verwijder', label: t('btn_delete'), soort: 'gevaar' as const, onClick: planVerwijderen,
        disabled: !!verwijderReden, toelichting: verwijderReden ? t(VERWIJDER_REDEN[verwijderReden]) : undefined,
      },
    ] : []),
  ]
  const keten = batchKeten(selB, {
    producten, recepten, afvullingen: mijnAv, tanks,
    statusLog: (log || []).filter((l: any) => l.batch_id === selB.id && l.type === 'status'),
    vandaag: tod(),
  })
  // De key per batch: een andere batch = de secties opnieuw (CCP 1, de
  // afvulsessie met CCP 2/3, de brouwdag, dry hop), zodat een half ingevuld
  // formulier van de ene batch nooit bij de volgende staat — zoals het oude
  // paneel per batch deed. De lijst (zoekterm, uitklapstand) blijft staan.
  return (
    <div className="space-y-4" key={`batch-${selB.id}`}>
      <BatchKop
        titel={kopTitel.titel} nummer={batchNummer(selB)} ebc={batchEbc(selB, producten || [], recepten || [])}
        status={selB.status} overTijd={planOverTijd(selB, tod())} stijl={selB.stijl} melding={kopMelding} strook={doelStrook}
        acties={<>
          {/* Geen eigen terugknop: terug gaat via de kopbalk (telefoon) of
              de tab en de history (bureau) — één terugweg. Eén zichtbare
              actie (het batchdossier, op het bureau); de rest in ⋯. */}
          {!telefoon && dossierBeschikbaar && (
            <Btn v="secondary" s="sm" onClick={dossierPdf} disabled={dossierBezig} title={t('batchdossier_uitleg')}>
              {dossierBezig ? t('mail_generating_pdf') : t('batchdossier_knop')}
            </Btn>
          )}
          <RowActions acties={kopActies} v="kaart" />
        </>}
        keten={
          <KetenRegel keten={keten}
            onRecept={gaNaar ? (id => gaNaar({ pagina: 'recepten', id })) : undefined}
            onProduct={gaNaar ? (id => gaNaar({ pagina: 'producten', id })) : undefined}
            onProductKiezen={() => setProductKiezenOpen(true)} />
        }>
        {/* De fases: op het bureau een stappenbalk die past, op de telefoon
            "Fase 4 van 6 · Conditioneren" met de lijst van de fases. Een fase
            kiezen klapt die fasekaart open. */}
        <FaseKop fases={STATUSSEN.map(s => ({status: s, label: STATUS_LABELS[s]}))} huidig={huidigeFase}
          open={openFasen.length ? openFasen[0] : null} onToggle={toggleFase} onKies={i => setOpenFasen([i])} />
      </BatchKop>

      {/* Een open veiligheidsincident gaat boven alles: de klok loopt. */}
      {incidentKaarten}
      <Ccp2Blokkades batch={selB} setAv={setAv}
        blokkades={ccp2Blokkades(selB.id, {afvullingen: av, sluitcontroles: haccpSluitcontroles, uit, afboekingen})}
        afwijkingen={haccpAfwijkingen} setAfwijkingen={setHaccpAfwijkingen} capa={capa} setCapa={setCapa}
        incidenten={haccpIncidenten} whoami={whoami} auditLog={auditLog} setAuditLog={setAuditLog} />
      {incidentBladOpen && (
        <IncidentBlad batchId={selB.id} klanten={klanten}
          sessies={(afvulSessies || []).filter((x: any) => x.batch_id === selB.id && x.status !== 'afgebroken')}
          onSluit={() => setIncidentBladOpen(false)} onVastleggen={legIncidentVast} />
      )}

      <BfMelding batch={selB} magWijzigen={magBatchSchrijven} bfAan={bfAan}
        toonVerschil={bfRichting.batch_metingen === 'lezen'} toonPushFout={bfRichting.batch_status === 'schrijven' || bfRichting.batch_metingen === 'schrijven'}
        onOvernemen={bfOvernemen} onHouden={bfHouden} onOntkoppelen={bfOntkoppel}
        onKoppelOpnieuw={() => setBfKoppelOpen(true)} />

      {bfKoppelOpen && vernieuwBfBatches && (
        <BfKoppelVenster batch={selB} alleBatches={bat || []} bfBatches={bfBatchLijst} gevolgen={bfGevolgen}
          namen={[kopTitel.titel, kopTitel.receptNaam || ''].filter(Boolean)}
          vernieuw={vernieuwBfBatches} onKoppel={bfKoppel} onSluit={() => setBfKoppelOpen(false)} />
      )}

      {productKiezenOpen && (
        <ProductKiezenModal batch={selB} producten={producten || []} batches={bat} recepten={recepten}
          standaardNaam={nieuwAfvulProductNaam}
          onKies={koppelProduct} onNieuw={maakEnKoppelProduct} onClose={() => setProductKiezenOpen(false)} />
      )}

      {/* Alleen de in de tijdlijn geselecteerde fase(n) — de stepper hierboven
          is de selector, dus een eigen (inklap)header per fase is overbodig. */}
      {/* De etiketkaart staat boven de fasekaart waar hij hoort (Conditioneren
          zodra de FG gemeten is, Afvullen, Gereed). */}
      {STATUSSEN.map((s, i) => openFasen.includes(i) && (
        <React.Fragment key={s}>
          <div id={batchSectieAnker(s, 'etiket')} className="absolute scroll-mt-24" aria-hidden="true" />
          {etiketKaartVoor(s)}
          <div className="bg-white rounded-xl shadow-card overflow-hidden t-card-l">
            {renderFaseInhoud(i)}
          </div>
        </React.Fragment>
      ))}

      {/* Batch-gegevens bewerken (naam/stijl/liters/product/GN-code) —
          ingeklapt onder de fase (SPEC E); ⋯ → Gegevens bewerken klapt hem open. */}
      {renderBatchGegevens()}

      {/* Brouwlog: het vinkje "Op de brouwlog", de publieke notitie en wat er
          publiek komt. Alleen als er een webshop is (of de batch al iets voor
          de brouwlog heeft); versturen doet de server (_brouwlog_tick). */}
      {(brouwlog.zichtbaar || brouwlogAangevinkt(selB) || !!selB.brouwlog_notitie) && (
        <BrouwlogSectie batch={selB} brouwlogAan={brouwlog.aan} magWijzigen={magBatchSchrijven}
          ctx={{producten, recepten, productArtikelen, afvullingen: av, afvulSessies, verpakkingen, tanks}}
          onWijzig={updateBatch} open={brouwlogOpen} onToggle={() => setBrouwlogOpen(o => !o)} />
      )}

      {/* Eerdere klachten en incidenten van deze batch. */}
      <IncidentLijst incidenten={(haccpIncidenten || []).filter(i => i && i.batch_id === selB.id && i.status === 'afgesloten')} />

      {/* Notities (gedeeld component met de batchpagina) */}
      <BatchNotitiesSection
        batch={selB}
        notities={batchNotities}
        setNotities={setBatchNotities}
        open={notitiesOpen}
        onToggle={() => setNotitiesOpen(o => !o)}
      />

      {/* Afgekeurd bier — Douane-vernietigingsflow (gedeeld component).
          Alleen als er iets is aangevraagd of via ⋯ → Afgekeurd bier. */}
      {afgekeurdZichtbaar && (
        <div id="batch-afgekeurd" className="scroll-mt-24">
          <VernietigingSection
            batch={selB}
            verliesRegistraties={verliesRegistraties}
            setVerliesRegistraties={setVerliesRegistraties}
            auditLog={auditLog}
            setAuditLog={setAuditLog}
            openBijStart={extraStappen.includes(`${selB.id}:afgekeurd`)}
          />
        </div>
      )}

      {/* Logboek (activiteitenlog) — overgenomen van de Batches-pagina */}
      {renderLogboek()}

      {/* Recept opnieuw toepassen (picker-modal) */}
      {renderReceptPicker()}

      {/* Het meetblad (de ActieBalk "Meting"): dezelfde handmatige meting als de lijst en de brouwzaal. */}
      {metingBladOpen && (
        <MetingBlad batch={selB} label={kopTitel.label}
          gistMetingen={gistMetingen} setGistMetingen={setGistMetingen}
          auditLog={auditLog} setAuditLog={setAuditLog}
          sensorTemp={selB.tank ? haTankTemps?.[selB.tank] ?? null : null}
          onSluit={() => { setMetingBladOpen(false); setMetingLogOpen(true) }} />
      )}

      {/* Telefoon: de stap van de fase vast onderin — één primaire knop. De
          knop van de etiketkaart blijft in de kaart. */}
      {balk && (
        <ActieBalk alleenTelefoon label={balkLabel(balk)} onClick={() => balkUitvoeren(balk)}
          disabled={!!balk.blokkade} title={balk.blokkade || undefined}
          info={balk.blokkade || (balk.actie.soort === 'abv' ? '' : stapDetail(stap)) || undefined} />
      )}
    </div>
  )
}

export default BatchFlowPage

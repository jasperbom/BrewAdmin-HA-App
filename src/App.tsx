import React, { useState, useRef } from 'react'
import { t, setLang as i18nSetLang } from './i18n'
import {
  WerkruimteId, WERKRUIMTE_IDS, Route, parseRoute, bouwHash, routeGelijk, isDetailRoute, lijstRoute, doelNaarRoute,
  canoniekePagina, historieMarkering, historieDiepte, historieStap, vorigeIsEigen, resolveerDoel,
  type GaNaar, type GaNaarOpties, type BatchesStand,
} from './utils/route'
import { detailTitel } from './utils/detailTitel'
import { afgeleideThemaKleuren } from './utils/kleurContrast'
import { useStore, bfGetBatches, bfPatchBatch, haGetState, API_BASE, _fetchedKeys, getWhoami, wcGet, wcPut, newId, ruimteklimaatStatus } from './utils/api'
import { wcVoorraadLijst, gewijzigdeVoorraad, pushWcVoorraad, metGepushteVoorraad, volgendeVoorraadPoging, vergeetGepushteVoorraad, WC_VOORRAAD_WACHT_MS } from './utils/wcVoorraad'
import type { WcVoorraadRegel } from './utils/wcVoorraad'
import { WC_AFGEBROKEN_STATUSSEN } from './utils/wcImport'
import { openBestellingReserveringen, drukNaarBar } from './utils/calculations'
import { beschikbaarVoorAfvulling as beschikbaarNaPicks } from './utils/beschikbaarheid'
import { merchGereserveerd } from './utils/merch'
import { maakAppIcoon } from './utils/icoon'
import { tod } from './utils/format'
import { crafteryLees } from './utils/craftery'
import { excelExport, excelImport, voegToeOpId } from './utils/excel'
import { logAudit, setAuditUser, auditGebruiker } from './utils/audit'
import { rolMagKey } from './utils/rollen'
import { bfTeSchrijven, bfNaPush } from './utils/bfTerugschrijven'
import { bfStatusOvergang, BF_NAAR_APP_STATUS } from './utils/bfStatus'
import { bfBatchWijzigingen, bfVerweesdeBatches, bfProfielen, BF_VELD_LABEL } from './utils/bfBatchSync'
import type { BfVeld, BfOvername } from './utils/bfBatchSync'
import { bfRichtingen, bfKoppelingAan, bfBatchesKoppelbaar, bfBatchesLezen, bfBatchesSchrijven } from './utils/bfRichting'
import { afgevuldeLiters } from './utils/batchesLijst'
import { migreerInternGebruik } from './utils/internGebruik'
import { findKlantVoorOrder, resolveKlantSnapshot } from './utils/klant'
import { autoMailReden, bouwOrderMail, naMailVerstuurd, mailAuditTekst, afhaalHerinneringPlan, afhaalSchema } from './utils/orderMail'
import { verzendMail } from './utils/mailVerzenden'
import {
  naAankoopInstellingen, naAankoopPlan, bouwNaAankoopMail, naNaAankoopVerstuurd, naAankoopAuditTekst,
  NA_AANKOOP_STANDAARD,
} from './utils/naAankoopMail'
import { verkoopFactuurBoeking, inkoopFactuurBoeking, accijnsAangifteBoeking, btwAangifteBoeking, voegBoekingToe } from './utils/journaal'
import { periodeKeyLabel, standaardBtwPct } from './utils/btw'
import { wcFoutMelding } from './utils/wcFout'
import {
  importeerWcOrders, pasImportToe, importAuditRegels, importMelding, telNieuweWebshopOrders,
  importLeaseVrij, leaseVerlengen, verwijderDubbeleWcOrders, WC_IMPORT_LEASE_MS,
} from './utils/wcOrderImport'
import { schoonTakenOp, deactiveerStandaardMetingen, deactiveerZelfVastgelegd } from './utils/taken'
import { batchStapGereed, huidigeStapIdx, huidigeStapStartMs, dagenInStap } from './utils/vergisting'
import { BEWAAKTE_STATUSSEN, beoordeelBatches, tankAlarmTekst } from './utils/tankbewaking'
import { aircoActief, type RuimteklimaatStatus } from './utils/ruimteklimaat'
import { attentiePosten, attentieDoel, AttentieDoel, attentieVoorPagina, attentieTotaal } from './utils/attentie'
import { nvwaNogMelden } from './utils/incident'
import { attentieLabel } from './utils/attentieTekst'
import type { VerkoopCtx } from './utils/verkoopOverzicht'
import { komtEraan } from './utils/verkoopOverzicht'
import { beslissingen } from './utils/beslissingen'
import { aangifteAlleen } from './utils/aangifteStappen'
import { nuActiefZichtbaar } from './utils/nuActief'
import { DEFAULT_HYGIENE_ITEMS, DEFAULT_HYGIENE_GROUPS, DEFAULT_BROUWDAG_CHECKLIST, DEFAULT_BOTTELDAG_CHECKLIST, DEFAULT_GN_CODES, DEFAULT_CCP_DEFINITIES, DEFAULT_BATCH_TAKEN_ITEMS, DEFAULT_BATCH_TAKEN_GROEPEN, DEFAULT_HACCP_INST, groepFase, NAV_THEMES, THEMA_STANDAARD, detectLang } from './utils/constants'
import { batchTitel } from './utils/productKeten'
import Rail from './components/ui/Rail'
import Onderbalk from './components/ui/Onderbalk'
import AttentieSheet from './components/ui/AttentieSheet'
import Kopbalk from './components/ui/Kopbalk'
import PaginaNav, { PaginaNavItem } from './components/ui/PaginaNav'
import UndoBar, { UndoProvider, useUitgesteldeActie } from './components/ui/UndoBar'
import Modal from './components/ui/Modal'
import AppMelding from './components/ui/AppMelding'
import Btn from './components/ui/Btn'
import EtiketBijwerken, { EtiketBijwerkenProvider, maakEtiketDienst } from './components/batch/EtiketBijwerken'
import type { EtiketBijwerkenData, EtiketVerzoek } from './components/batch/EtiketBijwerken'
import NieuweBatchBlad, { NieuweBatchProvider } from './components/batch/NieuweBatchBlad'
import AllergenenOpzoeken, { AllergenenOpzoekenProvider, type AllergenenOpzoekenDienst } from './components/AllergenenOpzoeken'
import type { NieuweBatchDienst, NieuweBatchVerzoek } from './components/batch/NieuweBatchBlad'
import { LaadFout } from './components/ui/FoutKaart'
import { useToetsenbordInset } from './components/ui/toetsenbord'
import MeerPage from './pages/MeerPage'
import ProductieDashboard from './pages/ProductieDashboard'
import VerkoopDashboard from './pages/VerkoopDashboard'
import AdministratieDashboard from './pages/AdministratieDashboard'
import AdministratiePage from './pages/admin/AdministratiePage'
import VoorraadPage from './pages/admin/VoorraadPage'
import IngredientenPage from './pages/IngredientenPage'
import BatchFlowPage from './pages/BatchFlowPage'
import BatchesPage from './pages/BatchesPage'
import BestellingenPage from './pages/BestellingenPage'
import KassaPage from './pages/KassaPage'
import KlantenPage from './pages/KlantenPage'
import StatiegeldPage from './pages/StatiegeldPage'
import ReceptenPage from './pages/ReceptenPage'
import InstellingenPage from './pages/InstellingenPage'
import ProductenPage from './pages/ProductenPage'
import HACCPPage from './pages/HACCPPage'
import GereedschapPage from './pages/GereedschapPage'
import { WEBSITE_TELEMETRIE_DEFAULT } from './utils/websiteTelemetrie'
import { BROUWLOG_DEFAULT, normaliseerBrouwlogInst } from './utils/brouwlog'
import { IMAP_DEFAULT, imapActief } from './utils/inkoopInbox'

// Home-screen-modus (iOS/Android-PWA). In de HA-companion-app/ingress draait
// de app in een iframe dat de safe-area-insets van de fullscreen webview
// erft — daar hoort de header géén statusbalk-padding te krijgen (HA regelt
// de statusbalk zelf). Alleen als geïnstalleerde webapp dus.
const IS_STANDALONE = typeof window !== 'undefined' && (
  window.matchMedia?.('(display-mode: standalone)')?.matches
  || (navigator as any).standalone === true
);

// Werkruimte-navigatie (ERP-plan navigatie-herstructurering): drie "petten"
// voor de eenmanszaak — Productie/Verkoop/Administratie. Dit zijn
// context-filters om snel te schakelen, GEEN toegangsbeheer (dat blijft
// volledig bij het bestaande rollensysteem in server.py). Elke pagina hoort
// bij precies één werkruimte (PAGINA_WERKRUIMTE in utils/route.ts);
// dashboard/instellingen/meer zijn werkruimte-loos en blijven altijd
// bereikbaar. De schil: op een bureau een rail links (hoofdmenu) met de
// pagina's als tabs bovenin, op een telefoon een onderbalk (hoofdmenu) met
// de pagina's als chips onder de kopbalk. Eén omslagpunt: 768 px.
const WERKRUIMTE_LABEL_KEYS: Record<WerkruimteId, string> = {
  productie: 'werkruimte_productie', verkoop: 'werkruimte_verkoop', administratie: 'werkruimte_administratie',
};
const WERKRUIMTE_ICOON = { productie: 'factory', verkoop: 'store', administratie: 'euro' } as const;
// Stipkleur per chip in de "Nu actief"-strook (lichte strook onder de
// bovenbalk): semantische statuskleuren uit CLAUDE.md, ambient wat rustiger.
const NU_ACTIEF_DOT: Record<string, string> = {
  brouwen: 'bg-blue-500', carboniseren: 'bg-purple-500',
  stap: 'bg-orange-600', carb_doel: 'bg-green-600', alarm: 'bg-red-600', waarschuwing: 'bg-orange-600', webshop: 'bg-blue-600',
  ruimteklimaat: 'bg-sky-500',
};
// Per-apparaat, bewust NIET via useStore/server gesynchroniseerd: rechtstreeks
// in localStorage (met try/catch — een privévenster kan het weigeren). Zo
// blijft de telefoon in de brouwerij op Productie staan terwijl de
// kantoorlaptop op Administratie blijft, elk met zijn eigen laatst gekozen
// werkruimte.
const WERKRUIMTE_KEY = 'brewadmin_werkruimte';
const leesWerkruimte = (): WerkruimteId => {
  try {
    const v = localStorage.getItem(WERKRUIMTE_KEY);
    if (v && (WERKRUIMTE_IDS as string[]).includes(v)) return v as WerkruimteId;
  } catch (_) { /* localStorage niet beschikbaar */ }
  return 'productie';
};

class PageErrorBoundary extends React.Component<{children: React.ReactNode, page: string}, {err: string|null}> {
  state = { err: null as string|null }
  static getDerivedStateFromError(e: Error) { return { err: e?.message || String(e) } }
  componentDidUpdate(pp: any) { if (pp.page !== this.props.page) this.setState({ err: null }) }
  render() {
    if (this.state.err) return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-red-50 rounded-xl border border-red-200">
        <div className="font-semibold text-red-700 mb-1">{t('err_boundary_titel')}</div>
        <div className="text-xs text-red-500 font-mono break-all mb-3">{this.state.err}</div>
        <button onClick={() => this.setState({err:null})} className="text-sm text-red-600 underline hover:text-red-800">{t('err_boundary_opnieuw')}</button>
      </div>
    )
    return this.props.children
  }
}


// Kenmerk van dít tabblad, voor de import-lease in `wc_import_status`: twee
// open tabbladen mogen niet allebei dezelfde webshoporders binnenhalen.
const TAB_ID: string = (typeof crypto !== 'undefined' && (crypto as any).randomUUID)
  ? (crypto as any).randomUUID() : String(Math.random()).slice(2)

function App() {
  const [ing, setIng] = useStore('ingredienten');
  const [lots, setLots] = useStore('lots');
  const [bat, setBat] = useStore('batches');
  // Altijd de verse batchlijst, ook binnen een effect waarvan de deps `bat`
  // niet noemen. De migraties hieronder draaien via een poller en zouden
  // anders met de stand van hun eigen render rekenen (1.12.66).
  const batRef = React.useRef<any[]>(bat);
  batRef.current = bat;
  const [bi, setBi] = useStore('batch_ingredienten');
  const [av, setAv, refreshAv] = useStore('afvullingen');
  const [uit, setUit, refreshUit] = useStore('uitleveringen');
  const [acc, setAcc] = useStore('accijns');
  const [verpakkingen, setVerpakkingen] = useStore('verpakkingen');
  const [onderdelen, setOnderdelen] = useStore('onderdelen', []);
  const [log, setLog] = useStore('voorraad_log');
  const [archief, setArchief] = useStore('voorraad_archief');
  const [geslotenBieren, setGeslotenBieren] = useStore('voorraad_gesloten_bieren', []);
  const [archiefIngeklapt, setArchiefIngeklapt] = useStore('voorraad_archief_ingeklapt', false);
  const [accijnsInst, setAccijnsInst] = useStore('accijns_instellingen', {tarief_per_hl_abv:7.51,tarief_per_hl:24.17});
  const [logo, setLogo] = useStore('app_logo', null);
  const [factuurLogo, setFactuurLogo] = useStore('factuur_logo', null);
  const [appName, setAppName] = useStore('app_name', '');
  const [navTheme, setNavTheme] = useStore('nav_theme', THEMA_STANDAARD);
  const [bfCreds, setBfCreds] = useStore('brewfather_creds', {userId:'', apiKey:'', enabled:false, lastSync:null}, {secure:true});
  const [wcCreds, setWcCreds] = useStore('woocommerce_creds', {storeUrl:'', consumerKey:'', consumerSecret:'', enabled:false, lastSync:null}, {secure:true});
  const [claudeCreds, setClaudeCreds] = useStore('claude_creds', {apiKey:'', enabled:false}, {secure:true});
  const [smtpCreds, setSmtpCreds] = useStore('smtp_creds', {host:'', port:587, username:'', password:'', fromEmail:'', fromName:'', security:'starttls', enabled:false}, {secure:true});
  const [mollieCreds, setMollieCreds] = useStore('mollie_creds', {apiKey:'', enabled:false, redirectUrl:''}, {secure:true});
  const [wcSyncLog, setWcSyncLog] = useStore('wc_sync_log', []);
  const [recepten, setRecepten] = useStore('recepten', []);
  const [verborgen, setVerborgen] = useStore('recepten_verborgen', []);
  const [gearchiveerdeTags, setGearchiveerdeTags] = useStore('recepten_gearchiveerde_tags', []);
  const [tagVolgorde, setTagVolgorde] = useStore('recepten_tag_volgorde', []);
  const [geslotenGroepen, setGeslotenGroepen] = useStore('recepten_gesloten_groepen', []);
  const [tanks, setTanks] = useStore('tanks', []);
  const [tankStatussen, setTankStatussen] = useStore('tank_statussen', {});
  const [tankReinigingLog, setTankReinigingLog] = useStore('tank_reinigingslog', []);
  const [tankStatusMigratie, setTankStatusMigratie] = useStore('tank_status_migratie_v1', null);
  const [artikelen, setArtikelen] = useStore('artikelen', []);
  // Merch die via de webshop verkocht wordt maar niet uit eigen voorraad
  // komt — zie utils/merch.ts.
  const [merchArtikelen, setMerchArtikelen, refreshMerchArtikelen] = useStore('merch_artikelen', []);
  const [merchVoorraadLog, setMerchVoorraadLog] = useStore('merch_voorraad_log', []);
  const [hygieneItems, setHygieneItems] = useStore('hygiene_items', DEFAULT_HYGIENE_ITEMS);
  const [hygieneGroups, setHygieneGroups] = useStore('hygiene_groups', DEFAULT_HYGIENE_GROUPS);
  const [brouwdagChecklist, setBrouwdagChecklist] = useStore('brouwdag_checklist', DEFAULT_BROUWDAG_CHECKLIST);
  const [botteldagChecklist, setBotteldagChecklist] = useStore('botteldag_checklist', DEFAULT_BOTTELDAG_CHECKLIST);
  const [batchTakenItems, setBatchTakenItems] = useStore('batch_taken_items', DEFAULT_BATCH_TAKEN_ITEMS);
  const [batchTakenGroepen, setBatchTakenGroepen] = useStore('batch_taken_groepen', DEFAULT_BATCH_TAKEN_GROEPEN);
  const [takenMigratie, setTakenMigratie] = useStore('batch_taken_migratie_v1', null);
  const [takenFaseMigratie, setTakenFaseMigratie] = useStore('batch_taken_fase_migratie_v1', null);
  const [legeFacturenMigratie, setLegeFacturenMigratie] = useStore('lege_facturen_migratie_v1', null);
  const [batchAfgevuldMigratie, setBatchAfgevuldMigratie] = useStore('batch_status_afgevuld_migratie_v1', null);
  const [verwachtGravityMigratie, setVerwachtGravityMigratie] = useStore('batch_verwacht_gravity_migratie_v1', null);
  const [lang, setLangStore] = useStore('app_lang', detectLang());
  const [inkoopFacturen, setInkoopFacturen] = useStore('inkoop_facturen', []);
  const [scanCorrecties, setScanCorrecties] = useStore('scan_correcties', []);
  // Facturen per e-mail: de server haalt PDF-bijlagen uit een IMAP-postvak en zet ze
  // als `nieuw` in `inkoop_inbox`; de app verwerkt, negeert of ruimt ze op — zie
  // utils/inkoopInbox.ts. `imap_creds` (het postvak zelf) is beheer-only.
  const [inkoopInbox, setInkoopInbox, refreshInkoopInbox] = useStore('inkoop_inbox', []);
  const [imapCreds, setImapCreds] = useStore('imap_creds', IMAP_DEFAULT, {secure:true});
  const [verkoopFacturen, setVerkoopFacturen] = useStore('verkoop_facturen', []);
  const [btwInst, setBtwInst] = useStore('btw_instellingen', {periode: 'kwartaal'});
  const [btwTarieven, setBtwTarieven] = useStore('btw_tarieven', [0, 9, 21]);
  const [ingTypes, setIngTypes] = useStore('ing_types', ["Mout","Hop","Gist","Suiker","Overig"]);
  const [ingTypeBtw, setIngTypeBtw] = useStore('ing_type_btw', {});
  const [kostenSoorten, setKostenSoorten] = useStore('kosten_soorten', ['Grondstoffen','Verpakkingsmateriaal','Energie','Huur','Transport','Onderhoud','Marketing','Administratie','Overig']);
  const [gnCodes, setGnCodes] = useStore('gn_codes', DEFAULT_GN_CODES);
  const [bestellingen, setBestellingen, refreshBestellingen] = useStore('bestellingen', []);
  // Stand van de automatische WooCommerce-import (server: nieuwe orders +
  // meldingen; tabbladen: lease en laatste import) — zie utils/wcOrderImport.ts.
  const [wcImportStatus, setWcImportStatus, refreshWcImportStatus] = useStore('wc_import_status', {});
  const [bestellingPicks, setBestellingPicks, refreshBestellingPicks] = useStore('bestelling_picks', []);
  const [afboekingen, setAfboekingen, refreshAfboekingen] = useStore('afboekingen', []);
  const [breweryDetails, setBreweryDetails] = useStore('brewery_details', {naam:'',straat:'',huisnummer:'',postcode:'',stad:'',btw_nummer:'',kvk_nummer:'',iban:'',betalingstermijn:14});
  const [mailTemplates, setMailTemplates] = useStore('mail_templates', {pakbon:{subject:'',body:''},factuur:{subject:'',body:''},bestelling:{subject:'',body:''}});
  const [gebruikersRollen, setGebruikersRollen] = useStore('gebruikers_rollen', {});
  const [loginInst, setLoginInst] = useStore('login_instellingen', {});
  const [logoIcoon, setLogoIcoon] = useStore('app_logo_icoon', {});
  const [factuurCounter, setFactuurCounter] = useStore('factuur_counter', {jaar:0,nr:0});
  const [gistMetingen, setGistMetingen, refreshGistMetingen] = useStore('gist_metingen', []);
  // Temperatuurstoringen op de gisttanks; geschreven door de server-tick
  // (_tank_bewaking_tick) en hier alleen gelezen en bevestigd.
  const [tankAlarmen, setTankAlarmen, refreshTankAlarmen] = useStore('tank_alarmen', []);
  // Werkelijk setpoint per tank, uitgelezen van de gekoppelde climate-entity
  // door diezelfde tick. Alleen lezen — de app schrijft hier nooit in.
  const [tankSetpoints, , refreshTankSetpoints] = useStore('tank_setpoints', []);
  const [carbSessies, setCarbSessies, refreshCarbSessies] = useStore('carbonatie_sessies', []);
  const [verliesRegistraties, setVerliesRegistraties] = useStore('verlies_registraties', []);
  const [brouwdagStappen, setBrouwdagStappen] = useStore('brouwdag_stappen', []);
  const [waterAddities, setWaterAddities] = useStore('water_addities', []);
  const [waterProfielen, setWaterProfielen] = useStore('water_profielen', []);
  const [waterDoelprofielen, setWaterDoelprofielen] = useStore('water_doelprofielen', []);
  const [hopAddities, setHopAddities] = useStore('hop_addities', []);
  const [dryHops, setDryHops] = useStore('dry_hops', []);
  const [koelLogs, setKoelLogs] = useStore('koel_logs', []);
  const [batchNotities, setBatchNotities] = useStore('batch_notities', []);
  const [haInst, setHaInst] = useStore('ha_instellingen', {enabled: false, sensors: []});
  const [notificatieInst, setNotificatieInst] = useStore('notificatie_instellingen', {enabled: false, notify_service: '', on_screen: true});
  const [coldcrashInst, setColdcrashInst] = useStore('coldcrash_instellingen', {enabled: false, target_temp: 2, ramp_per_uur: 1});
  const [planningInst, setPlanningInst] = useStore('planning_instellingen', {conditioneren_dagen: 14});
  // Website-telemetrie (plugin Craftery Brouwerij): standaard helemaal uit.
  const [websiteTelemetrie, setWebsiteTelemetrie] = useStore('website_telemetrie', WEBSITE_TELEMETRIE_DEFAULT);
  // Brouwlog (plugin Craftery Brouwerij 1.2.0+): aan/uit; het vinkje per batch staat op de batch.
  const [websiteBrouwlog, setWebsiteBrouwlog] = useStore('website_brouwlog', BROUWLOG_DEFAULT);
  // Na-aankoopmails aan webshopklanten (utils/naAankoopMail.ts): standaard uit.
  // De afmeldlijst mag elke schrijvende rol bijwerken (géén beheer-key).
  const [naAankoopMails, setNaAankoopMails] = useStore('na_aankoop_mails', NA_AANKOOP_STANDAARD);
  const [mailAfmeldingen, setMailAfmeldingen] = useStore('mail_afmeldingen', []);
  const [brouwprocesInst, setBrouwprocesInst] = useStore('brouwproces_instellingen', {hop_storage: 'vacuum_koel'});
  const [klanten, setKlanten] = useStore('klanten', []);
  const [bankKoppelingen, setBankKoppelingen, refreshBankKoppelingen] = useStore('bank_koppelingen', {});
  const [kapitaalBoekingen, setKapitaalBoekingen] = useStore('kapitaal_boekingen', []);
  // Besteld en onderweg (utils/inkoopBestelling.ts): één record per besteld artikel.
  const [inkoopBestellingen, setInkoopBestellingen] = useStore('inkoop_bestellingen', []);
  // De kas (utils/kas.ts): beginstand, tellingen, afstortingen, opnames en uitgaven.
  const [kasBoekingen, setKasBoekingen] = useStore('kas_boekingen', []);
  const [altRekeningen, setAltRekeningen] = useStore('alt_rekeningen', []);
  const [inventarisaties, setInventarisaties] = useStore('inventarisaties', []);
  const [auditLog, setAuditLog] = useStore('audit_log', []);
  const [accijnsAangiftes, setAccijnsAangiftes] = useStore('accijns_aangiftes', []);
  const [btwAangiftes, setBtwAangiftes] = useStore('btw_aangiftes', []);
  // Onveranderlijk journaal (ERP-plan 2.1): append-only, server-side afgedwongen.
  const [journaal, setJournaal] = useStore('journaal', []);
  const [journaalMigratie, setJournaalMigratie] = useStore('journaal_migratie_v1', null);
  // Balans compleet (ERP-plan 2.3): banksaldi per IBAN + jaarafsluitingen.
  const [bankSaldi, setBankSaldi, refreshBankSaldi] = useStore('bank_saldi', {});
  // Bewaarde bankafschriften: de ingelezen MT940-regels en de bestanden zelf.
  // Wat er gekoppeld is blijft in bank_koppelingen (utils/bank.ts).
  // `refresh…`: de Bank-pagina haalt vóór een import of het verwijderen van
  // een afschrift eerst de serverstand op (een ander tabblad of apparaat kan
  // intussen hebben ingelezen) — anders ontdubbelt hij tegen een oude lijst.
  const [bankTransacties, setBankTransacties, refreshBankTransacties] = useStore('bank_transacties', []);
  const [bankAfschriften, setBankAfschriften, refreshBankAfschriften] = useStore('bank_afschriften', []);
  const [jaarafsluitingen, setJaarafsluitingen] = useStore('jaarafsluitingen', []);
  const [locaties, setLocaties] = useStore('locaties', [{id:1, naam:'AGP', is_agp:true}]);
  const [verplaatsingen, setVerplaatsingen, refreshVerplaatsingen] = useStore('verplaatsingen', []);
  const [producten, setProducten] = useStore('producten', []);
  const [productArtikelen, setProductArtikelen, refreshProductArtikelen] = useStore('product_artikelen', []);
  const [haccpSchoonmaakTaken, setHaccpSchoonmaakTaken] = useStore('haccp_schoonmaak_taken', []);
  const [haccpSchoonmaakLog, setHaccpSchoonmaakLog] = useStore('haccp_schoonmaak_log', []);
  const [haccpCcpDefinities, setHaccpCcpDefinities] = useStore('haccp_ccp_definities', DEFAULT_CCP_DEFINITIES);
  const [haccpCcpMetingen, setHaccpCcpMetingen] = useStore('haccp_ccp_metingen', []);
  const [haccpCapa, setHaccpCapa] = useStore('haccp_capa', []);
  const [haccpWaterkwaliteit, setHaccpWaterkwaliteit] = useStore('haccp_waterkwaliteit', []);
  const [haccpOngedierte, setHaccpOngedierte] = useStore('haccp_ongedierte', []);
  const [haccpOpleidingen, setHaccpOpleidingen] = useStore('haccp_opleidingen', []);
  // Kritische beheerspunten (CCP 1/2/3) en de afvulsessies waar CCP 2 en 3 aan
  // hangen. De drie registratie-keys zijn server-side append-only.
  const [haccpVrijgaven, setHaccpVrijgaven] = useStore('haccp_vrijgaven', []);
  const [afvulSessies, setAfvulSessies, refreshAfvulSessies] = useStore('afvul_sessies', []);
  const [haccpSluitcontroles, setHaccpSluitcontroles] = useStore('haccp_sluitcontroles', []);
  const [haccpEtiketcontroles, setHaccpEtiketcontroles] = useStore('haccp_etiketcontroles', []);
  // Houdtest en vrijgave voor verkoop (utils/houdtest.ts) — append-only.
  const [verkoopVrijgaven, setVerkoopVrijgaven] = useStore('haccp_verkoopvrijgaven', []);
  // "Er is iets mis": klachten en incidenten per batch (utils/incident.ts).
  const [haccpIncidenten, setHaccpIncidenten] = useStore('haccp_incidenten', []);
  // Reinigings- en desinfectiemiddelen met hun Ctgb-toelating (utils/reinigingsmiddelen.ts).
  const [reinigingsmiddelen, setReinigingsmiddelen] = useStore('reinigingsmiddelen', []);
  // Kalibratieregister: de meetmiddelen met hun controles (utils/kalibratie.ts).
  const [haccpMeetmiddelen, setHaccpMeetmiddelen] = useStore('haccp_meetmiddelen', []);
  const [haccpAfwijkingen, setHaccpAfwijkingen] = useStore('haccp_afwijkingen', []);
  // Traceeroefeningen (handboek hoofdstuk 11) — ook append-only: het bewijs
  // dát er periodiek geoefend is, en met welke uitkomst.
  const [haccpTraceOefeningen, setHaccpTraceOefeningen] = useStore('haccp_trace_oefeningen', []);
  const [haccpInst, setHaccpInst] = useStore('haccp_instellingen', DEFAULT_HACCP_INST);

  // Sync lang to i18n module on each render (equivalent to _lang = lang in source)
  i18nSetLang(lang);

  const setLang = (l: string) => {
    setLangStore(l);
    i18nSetLang(l);
  };

  // Door de server bevestigde gebruiker en rol. Dit is de bron voor de paraaf
  // op HACCP-registraties: die mag nooit uit een handmatig veld komen — en
  // net zo min voor de naam in het auditlogboek. `whoamiKlaar` = het antwoord
  // is binnen (ook als het mislukte: dan blijft `whoami` null en geldt het
  // oude gedrag, zie rolMagKey). Automatische schrijfacties bij het openen
  // wachten hierop, zodat ze de rol kennen.
  const [whoami, setWhoami] = useState<{gebruiker: string, rol: string} | null>(null);
  const [whoamiKlaar, setWhoamiKlaar] = useState(false);
  React.useEffect(() => {
    let actief = true;
    getWhoami().then(w => {
      if (!actief) return;
      if (w) {
        setWhoami({gebruiker: w.gebruiker, rol: w.rol});
        setAuditUser(auditGebruiker(w));
      }
      setWhoamiKlaar(true);
    });
    return () => { actief = false; };
  }, []);
  const loginLoggedRef = React.useRef(false);

  // Eén 'ingelogd'-regel per sessie, op naam van de ingelogde HA-gebruiker
  // (ingress-header of sessie op de directe poort). Buiten HA is er geen
  // naam, en dan geen regel: een handeling hoort nooit op naam van een
  // ingevuld instellingsveld te staan. Wacht op de serverstand van het
  // logboek, anders ziet de dedup alleen de lokale cache.
  React.useEffect(() => {
    if (loginLoggedRef.current || !whoamiKlaar || !_fetchedKeys.has('audit_log')) return;
    loginLoggedRef.current = true;
    const userName = auditGebruiker(whoami);
    if (!userName || !rolMagKey(whoami?.rol, 'audit_log')) return;

    // Dedup: log niet opnieuw als dezelfde gebruiker binnen 5 min al ingelogd was
    const recentLogin = (auditLog || [])
      .filter((e: any) => e.actie === 'ingelogd' && e.gebruiker === userName)
      .sort((a: any, b: any) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      [0];
    const DEDUP_MS = 5 * 60 * 1000;
    if (recentLogin?.timestamp) {
      const elapsed = Date.now() - new Date(recentLogin.timestamp).getTime();
      if (elapsed < DEDUP_MS) return;
    }

    logAudit(auditLog, setAuditLog, {
      entiteit: 'Sessie', entiteit_id: 0, actie: 'ingelogd',
      omschrijving: t('audit_app_geopend'), gebruiker: userName,
    });
  }, [auditLog, whoami, whoamiKlaar]);

  // ── Navigatie en hash-routing ───────────────────────────────────────────
  // Eén bron: de route (werkruimte, pagina en het geopende record) — zie
  // utils/route.ts. Startpunt: de URL-hash (`#/verkoop/bestellingen/12`) wint
  // van de per-apparaat onthouden werkruimte, zodat een gedeelde link of een
  // herlaad precies landt waar je was. Een oude link (`#/productie/batchflow/3`,
  // `#/productie/planning`) wordt bij het lezen omgezet.
  const [startRoute] = useState<Route | null>(() => (typeof window !== 'undefined' ? parseRoute(window.location.hash) : null));
  const [route, setRoute] = useState<Route>(() => startRoute ?? { werkruimte: leesWerkruimte(), pagina: 'dashboard' });
  const werkruimte = route.werkruimte;
  const page = route.pagina;
  // De geopende batch (`#/productie/batches/<id>`) en het geopende recept,
  // product of de geopende bestelling (`#/verkoop/producten/<id>`).
  const navBatchId: number | null = page === 'batches' ? (route.batchId ?? null) : null;
  const recordId: string | null = route.recordId ?? null;
  // De actuele route voor handlers die in een useMemo zijn vastgelegd (de
  // "Nu actief"-chips) — die zouden anders een verouderde stand zien.
  const routeRef = useRef(route);
  routeRef.current = route;
  // De werkruimte blijft per apparaat onthouden (localStorage, geen server):
  // de telefoon in de brouwerij blijft op Productie, de laptop op kantoor op
  // Administratie.
  React.useEffect(() => {
    try { localStorage.setItem(WERKRUIMTE_KEY, werkruimte); } catch (_) { /* localStorage niet beschikbaar */ }
  }, [werkruimte]);
  // Nogmaals op de tab van de pagina waar je al bent = terug naar het
  // overzicht: een opgehoogde nonce in de key van <main> remount de pagina,
  // zodat ook filters en uitklapstanden opnieuw beginnen.
  const [navNonce, setNavNonce] = useState(0);
  // De hash die de huidige history-entry moet vervangen in plaats van er één
  // toe te voegen (zie het effect hieronder). Gekoppeld aan díe hash, niet
  // een losse vlag: een pagina kan in haar mount-effect al een vervangende
  // sprong vragen (Producten kiest op het bureau het eerste product) in
  // dezelfde commit waarin het effect hieronder de vorige routewissel nog
  // afhandelt — een losse vlag werd daar opgebruikt, en de sprong kwam er als
  // extra entry bij.
  const vervangHashRef = useRef<string | null>(null);
  const navigeer = (r: Route, opties?: GaNaarOpties) => {
    const doel = doelNaarRoute({
      pagina: r.pagina,
      id: canoniekePagina(r.pagina) === 'batches' ? r.batchId : r.recordId,
      stand: r.stand ?? undefined,
      werkruimte: r.werkruimte,
    }, r.werkruimte);
    const h = bouwHash(doel);
    // Alleen als de route ook echt verandert; anders bleef de vraag hangen.
    if (opties?.vervang && h !== bouwHash(routeRef.current)) vervangHashRef.current = h;
    setRoute(doel);
  };
  // Naar een pagina (tabs, chips, de oude setPage-aanroepen van de pagina's).
  // Elke pagina wisselt zelf de werkruimte mee; een oude naam (batchflow,
  // planning) landt op Batches, een oude administratiepagina (boekhouding,
  // agp, inventarisatie, voorraadverloop) op de plek waar het onderdeel nu
  // staat, met het segment erbij.
  const setPage = (id: string) => {
    gaNaar({ pagina: id });
  };
  // Welke werkruimte-badge zijn uitklap ("wat vraagt om aandacht?") toont.
  const [openAttentie, setOpenAttentie] = useState<WerkruimteId|null>(null);
  // Teller voor de Meten-knop in de onderbalk: het Productie-dashboard opent
  // bij elke ophoging zijn meting-modal.
  const [metingSignaal, setMetingSignaal] = useState(0);

  // State → URL: elke routewissel wordt een history-entry, met in
  // `history.state` een markering hoe diep je in de app zit. Daardoor werkt
  // de terugknop van het toestel (op Android sluit die anders de
  // geïnstalleerde app) en weet de terugknop op een detailscherm of de vorige
  // entry van de app zelf is. URL → state: de terugknop (popstate) en een
  // met de hand gewijzigde hash (hashchange) zetten de route terug; de
  // vergelijking via routeGelijk voorkomt de lus.
  const routeHash = bouwHash(route);
  const eersteHashRef = useRef(true);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    // Een vervang-vraag geldt alleen voor de hash waar hij bij hoort.
    const vervang = vervangHashRef.current === routeHash;
    if (vervang) vervangHashRef.current = null;
    // De eerste normalisatie (lege, oude of onbekende hash) maakt geen extra
    // history-entry: anders sluit "terug" niets (utils/route.ts historieStap).
    const stap = historieStap({
      eerste: eersteHashRef.current, vervang,
      urlHash: window.location.hash, routeHash,
      diepte: historieDiepte(window.history.state),
    });
    eersteHashRef.current = false;
    if (!stap) return;
    try {
      if (stap.soort === 'push') window.history.pushState(historieMarkering(stap.diepte), '', routeHash);
      else window.history.replaceState(historieMarkering(stap.diepte), '', routeHash);
    } catch (_) { window.location.hash = routeHash; }
  }, [routeHash]);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const bijUrl = () => {
      // Een entry zonder markering binnen dit document is een met de hand
      // gewijzigde hash of een gewone #-link (elke entry van de app zelf heeft
      // er een): de vorige entry is van de app, dus markeren — dan brengt de
      // terugknop op een detailscherm je daar weer heen. Al bij popstate (dat
      // komt vóór hashchange), anders zette de normalisatie van een oude naam
      // hieronder er eerst diepte 0 op.
      if (historieDiepte(window.history.state) == null) {
        try { window.history.replaceState(historieMarkering(1), '', window.location.href); } catch (_) { /* geen history-API */ }
      }
      const r = parseRoute(window.location.hash);
      if (!r) return;
      const h = bouwHash(r);
      // Een oud segment (`#/administratie/agp` → Voorraad, AGP-stand) gaat
      // als navigatiedoel naar de pagina.
      if (r.tab) setNavDoel({ pagina: r.pagina, tab: r.tab });
      if (routeGelijk(r, routeRef.current)) {
        // Zelfde scherm: een oude naam in de nette vorm, in dezelfde entry
        // (het effect hierboven komt niet langs, de route blijft gelijk); met
        // een segment begint de pagina opnieuw, met dat segment open.
        if (h !== window.location.hash) {
          try { window.history.replaceState(window.history.state, '', h); } catch (_) { /* geen history-API */ }
        }
        if (r.tab) setNavNonce(n => n + 1);
        return;
      }
      // Een met de hand getypte oude naam (`#/productie/planning`) heeft al
      // een eigen entry: die vervangen door de nette vorm, niet nog één erbij.
      if (h !== window.location.hash) vervangHashRef.current = h;
      setRoute(r);
    };
    window.addEventListener('popstate', bijUrl);
    window.addEventListener('hashchange', bijUrl);
    return () => { window.removeEventListener('popstate', bijUrl); window.removeEventListener('hashchange', bijUrl); };
  }, []);

  // Toetsenbord open → onderbalk weg (zie components/ui/toetsenbord.ts).
  useToetsenbordInset();
  // Hetzelfde omslagpunt als de CSS (768 px): bepaalt of de attentie-lijst
  // als onderpaneel (telefoon) of als uitklap bij de rail (bureau) opent.
  const [isMobielScherm, setIsMobielScherm] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const bij = () => setIsMobielScherm(mq.matches);
    mq.addEventListener('change', bij);
    return () => mq.removeEventListener('change', bij);
  }, []);
  // Eén terugweg voor de hele app: pagina's plannen via useUndo().
  const undo = useUitgesteldeActie(5000);
  // Het blad "Wat brouw je?" (components/batch/NieuweBatchBlad.tsx): één blad
  // voor een nieuwe batch, met vijf ingangen. Pagina's openen het via de prop
  // `onNieuweBatch`, componenten via `useNieuweBatch()`. Elke keer openen is
  // een vers blad (de teller is de key).
  const [nieuweBatch, setNieuweBatch] = useState<NieuweBatchVerzoek | null>(null);
  const [nieuweBatchNr, setNieuweBatchNr] = useState(0);
  const openNieuweBatch = React.useCallback((verzoek: NieuweBatchVerzoek = {}) => {
    setNieuweBatch({ ...verzoek });
    setNieuweBatchNr(n => n + 1);
  }, []);
  const nieuweBatchDienst = React.useMemo((): NieuweBatchDienst => ({ open: openNieuweBatch }), [openNieuweBatch]);
  // Deep-link vanuit de attentie-uitklap in de header (en de THT-regels op het
  // productie-dashboard): welk tabblad/filter/record de doelpagina bij het
  // openen moet tonen, zodat een klik op "Lots over de THT-datum" precies op
  // het THT-overzicht landt en niet op een lijst waarin je zelf moet zoeken.
  // Eenmalig signaal: de pagina leest het in zijn useState-initializer en
  // wist het daarna via onNavDoelConsumed. Ook de pagina's van Administratie
  // (Facturen, Bank, Aangiftes, Voorraad, Rapporten) en Klanten lezen hun
  // segment, filter, record (`id`) en handeling (`actie`) hieruit. Een oude
  // link (`#/administratie/agp`) start met het segment dat erbij hoort.
  const [navDoel, setNavDoel] = useState<AttentieDoel|null>(() => startRoute?.tab ? { pagina: startRoute.pagina, tab: startRoute.tab } : null);
  // Eén navigatiefunctie voor de hele app (attentieposten, ketenlinks, een
  // tankkaart, de "Nu actief"-strook, de rijen van het Administratie-
  // dashboard): `gaNaar({pagina, id?, tab?, filter?, lotId?, stand?, actie?})`.
  // Een oud doel (pagina 'boekhouding' met een tabblad, 'agp', …) landt eerst
  // op de plek waar het onderdeel nu staat (utils/route.ts → resolveerDoel).
  // Het record van een batch, recept, product of bestelling gaat in de route,
  // dus de terugknop, een herlaad en een gedeelde link werken; tab, filter,
  // lot, handeling en het record van een pagina zonder eigen route (een
  // factuur, een klant) zijn een eenmalig signaal voor de doelpagina. Een
  // sprong naar een andere werkruimte laat rail en onderbalk meewisselen.
  // Pagina's krijgen hem als prop (`gaNaar`, bij de oudere pagina's onder de
  // naam `gaNaarDoel`).
  const gaNaar: GaNaar = (doelIn, opties) => {
    const huidig = routeRef.current;
    const doel = resolveerDoel(doelIn);
    const r = doelNaarRoute(doel, huidig.werkruimte);
    const recordInRoute = r.batchId != null || (r.recordId != null && r.recordId !== '');
    const signaal: AttentieDoel = {
      pagina: r.pagina,
      ...(doel.tab ? { tab: doel.tab } : {}),
      ...(doel.filter ? { filter: doel.filter } : {}),
      ...(doel.lotId != null ? { lotId: doel.lotId } : {}),
      ...(doel.id != null && doel.id !== '' && !recordInRoute ? { id: doel.id } : {}),
      ...(doel.actie ? { actie: doel.actie } : {}),
    };
    setNavDoel(Object.keys(signaal).length > 1 ? signaal : null);
    // Zelfde pagina zonder record in de route: opnieuw mounten, zodat de
    // pagina het nieuwe signaal leest — net als nogmaals op de tab tikken. Een
    // record op dezelfde pagina wisselt zonder remount (de pagina volgt de route).
    if (r.pagina === huidig.pagina && !recordInRoute) setNavNonce(n => n + 1);
    navigeer(r, opties);
  };
  const doelVoor = (pagina: string): AttentieDoel | null => navDoel?.pagina === pagina ? navDoel : null;
  const wisNavDoel = () => setNavDoel(null);
  // Een batch openen (tankkaart, "Nu actief"-strook, tankalarm): altijd de
  // batch als eigen pagina, `#/productie/batches/<id>`.
  const openBatch = (id: number) => gaNaar({ pagina: 'batches', id });
  // Een record op zijn eigen pagina openen of sluiten (recept, product,
  // bestelling, batch): de selectie staat in de route. Sluiten (`null`) =
  // terug naar de lijst van die pagina. Bewust zonder remount (anders dan
  // gaNaar zonder id): zoekterm en uitklapstand van de lijst blijven staan.
  const openRecord = (pagina: string) => (id: string | number | null, opties?: GaNaarOpties) =>
    navigeer(doelNaarRoute({ pagina, id }, routeRef.current.werkruimte), opties);
  // De stand van Batches (Lopend, Gesloten, Agenda) staat in de route, zodat
  // terug en herladen hem houden. Een andere stand kiezen vervangt de entry:
  // segmenten zijn geen stappen om terug doorheen te lopen.
  const batchesStand: BatchesStand = route.stand ?? 'lopend';
  const kiesBatchesStand = (stand: BatchesStand) =>
    navigeer({ werkruimte: 'productie', pagina: 'batches', stand: stand === 'lopend' ? null : stand }, { vervang: true });
  // Terug op een detailscherm: `history.back()` als de vorige entry van de app
  // zelf is (markering in history.state), anders — binnengekomen via een
  // gedeelde link of een bladwijzer — naar de lijst, zonder de app te verlaten.
  const terugVanDetail = () => {
    if (typeof window !== 'undefined' && vorigeIsEigen(window.history.state)) { window.history.back(); return; }
    navigeer(lijstRoute(routeRef.current), { vervang: true });
  };
  const importRef = useRef<any>(null);

  // Eénmalige sanitizer: corrigeer vergistings-/maischprofiel-stappen waar
  // tijd per ongeluk een unix-ms-timestamp bevat i.p.v. dagen. Wacht expliciet
  // tot de server-fetch voor `batches` is voltooid (`_fetchedKeys`). Anders
  // draait deze migratie op de localStorage-cache; een eventuele setBat()
  // markeert dan `modified.current = true` in useStore en de daadwerkelijke
  // server-data wordt verworpen → batches die op een ander apparaat zijn
  // gemaakt of bewerkt gaan verloren.
  const sanitizedRef = React.useRef(false);
  React.useEffect(() => {
    if (sanitizedRef.current) return;
    if (!_fetchedKeys.has('batches')) return;
    if (!Array.isArray(bat)) return;
    sanitizedRef.current = true;
    const fix = (steps: any[]) => {
      let changed = false;
      for (const s of steps) {
        if (s.tijd != null && Number(s.tijd) > 365) { s.tijd = ''; changed = true; }
      }
      return changed;
    };
    let dirty = false;
    const patched = bat.map((b: any) => {
      let bDirty = false;
      const vp = b.vergistingsprofiel ? b.vergistingsprofiel.map((s: any) => ({...s})) : undefined;
      const mp = b.maischprofiel ? b.maischprofiel.map((s: any) => ({...s})) : undefined;
      if (vp && fix(vp)) { bDirty = true; }
      if (mp && fix(mp)) { bDirty = true; }
      if (bDirty) { dirty = true; return {...b, vergistingsprofiel: vp, maischprofiel: mp}; }
      return b;
    });
    if (dirty) setBat(patched);
  }, [bat]);

  // Eénmalige backfill: bestaande batches die via een lokaal recept zijn
  // aangemaakt misten kleur/vergistingsprofiel/maischprofiel/kooktijd/
  // kook_volume (zie v1.9.80). Vul deze velden alsnog vanuit het gekoppelde
  // recept als ze op de batch ontbreken. Niet-destructief: bestaande waarden
  // worden nooit overschreven, ook een door de gebruiker bewust geleegde
  // array (length 0) wordt met rust gelaten — alleen `undefined` wordt
  // aangevuld.
  //
  // Wacht expliciet tot zowel `batches` als `recepten` server-side geladen
  // zijn (`_fetchedKeys`). Anders draait deze backfill op de localStorage-
  // cache en zou setBat() de useStore-flag `modified.current` op true zetten,
  // waarmee de daadwerkelijke server-data verworpen wordt — zie sanitizer
  // hierboven voor toelichting van het data-loss risico.
  const receptBackfillRef = React.useRef(false);
  React.useEffect(() => {
    if (receptBackfillRef.current) return;
    if (!_fetchedKeys.has('batches') || !_fetchedKeys.has('recepten')) return;
    if (!Array.isArray(bat) || !Array.isArray(recepten)) return;
    receptBackfillRef.current = true;
    const isLeegScalar = (v: any) => v == null || v === '';
    let dirty = false;
    const patched = bat.map((b: any) => {
      if (!b?.recept_id) return b;
      const r = recepten.find((x: any) => x.id === b.recept_id && x.is_huidige !== false);
      if (!r) return b;
      const patch: any = {};
      if (isLeegScalar(b.kleur)       && !isLeegScalar(r.kleur))       patch.kleur       = r.kleur;
      if (isLeegScalar(b.kooktijd)    && !isLeegScalar(r.kooktijd))    patch.kooktijd    = r.kooktijd;
      if (isLeegScalar(b.kook_volume) && !isLeegScalar(r.kook_volume)) patch.kook_volume = r.kook_volume;
      if (b.vergistingsprofiel === undefined && Array.isArray(r.vergistingsprofiel) && r.vergistingsprofiel.length > 0) {
        patch.vergistingsprofiel = r.vergistingsprofiel;
      }
      if (b.maischprofiel === undefined && Array.isArray(r.maischprofiel) && r.maischprofiel.length > 0) {
        patch.maischprofiel = r.maischprofiel;
      }
      if (Object.keys(patch).length === 0) return b;
      dirty = true;
      return {...b, ...patch};
    });
    if (dirty) setBat(patched);
  }, [bat, recepten]);

  // Auto-koppel bestellingen aan klantkaarten. Bestellingen zonder `klant_id`
  // die op e-mail (of uniek op naam) bij een bestaande klant horen, krijgen
  // die koppeling hier automatisch — waar de order ook vandaan komt (oude
  // WC-imports, handmatige invoer, backup-import) en op welke pagina de
  // gebruiker ook kijkt. Voorheen gebeurde dit alleen bij het opslaan van
  // een klantkaart of via de koppel-knop op de klantdetailpagina, waardoor
  // orders van al bestaande klanten ongekoppeld bleven liggen.
  //
  // Alleen `klant_id` wordt gezet; de klant-snapshot op de order blijft
  // ongemoeid (zelfde gedrag als de koppel-knop in KlantenPage). Het effect
  // convergeert: gekoppelde orders worden overgeslagen, dus na één schrijf-
  // ronde valt er niets meer te doen tot er nieuwe orders of klanten komen.
  // Wacht op de server-fetch van beide stores (`_fetchedKeys`) — anders zou
  // een write op basis van de localStorage-cache de echte server-data
  // verwerpen (zie recept-backfill hierboven voor het data-loss risico).
  //
  // Alleen voor een rol die de key mag schrijven (whoami): anders weigert de
  // server (403), zet herstelVanServer de ongekoppelde stand terug, draait dit
  // effect opnieuw — en zo verder, met elke ronde een melding en een valse
  // auditregel. `koppelPogingRef` is het tweede vangnet: per sessie hooguit
  // één poging per record, ook als een schrijfactie om een andere reden faalt.
  const koppelPogingRef = React.useRef({bestellingen: new Set<any>(), facturen: new Set<any>()});
  React.useEffect(() => {
    if (!whoamiKlaar || !rolMagKey(whoami?.rol, 'bestellingen')) return;
    if (!_fetchedKeys.has('bestellingen') || !_fetchedKeys.has('klanten')) return;
    if (!Array.isArray(bestellingen) || !Array.isArray(klanten) || klanten.length === 0) return;
    const geprobeerd = koppelPogingRef.current.bestellingen;
    let gekoppeld = 0;
    const patched = bestellingen.map((b: any) => {
      if (!b || b.klant_id != null || geprobeerd.has(b.id)) return b;
      const k = findKlantVoorOrder(b, klanten);
      if (!k) return b;
      geprobeerd.add(b.id);
      gekoppeld++;
      return {...b, klant_id: k.id};
    });
    if (gekoppeld > 0) {
      setBestellingen(patched);
      if (rolMagKey(whoami?.rol, 'audit_log')) logAudit(auditLog, setAuditLog, {entiteit:'Bestelling', entiteit_id:0, actie:'gewijzigd',
        omschrijving:`${gekoppeld} bestelling(en) automatisch aan klantkaart gekoppeld`});
    }
  }, [bestellingen, klanten, whoami, whoamiKlaar]);

  // Zelfde auto-koppeling voor verkoopfacturen. Facturen erven bij aanmaak de
  // `klant_id` van hun bestelling, maar facturen van vóór de order-koppeling
  // staan nog op null — en dan missen kassa en klantenpagina die aankopen in
  // de klantstatistieken (aantal aankopen, laatste aankoop, openstaand).
  // Koppeling: eerst via de eigen bestelling (`bestelling_id`, betrouwbaarste
  // bron — de order is hierboven al gekoppeld), anders op e-mail/unieke naam
  // van de factuur-snapshot zelf.
  // Zelfde rolcheck en vangnet als hierboven: `verkoop_facturen` is financieel,
  // dus productie en alleen_lezen koppelen hier niets.
  React.useEffect(() => {
    if (!whoamiKlaar || !rolMagKey(whoami?.rol, 'verkoop_facturen')) return;
    if (!_fetchedKeys.has('verkoop_facturen') || !_fetchedKeys.has('bestellingen') || !_fetchedKeys.has('klanten')) return;
    if (!Array.isArray(verkoopFacturen) || !Array.isArray(klanten) || klanten.length === 0) return;
    const geprobeerd = koppelPogingRef.current.facturen;
    let gekoppeld = 0;
    const patched = verkoopFacturen.map((f: any) => {
      if (!f || f.klant_id != null || geprobeerd.has(f.id)) return f;
      const best = f.bestelling_id != null
        ? (bestellingen || []).find((b: any) => b.id === f.bestelling_id) : null;
      const klantId = best?.klant_id ?? findKlantVoorOrder(f, klanten)?.id ?? null;
      if (klantId == null) return f;
      geprobeerd.add(f.id);
      gekoppeld++;
      return {...f, klant_id: klantId};
    });
    if (gekoppeld > 0) {
      setVerkoopFacturen(patched);
      if (rolMagKey(whoami?.rol, 'audit_log')) logAudit(auditLog, setAuditLog, {entiteit:'Verkoopfactuur', entiteit_id:0, actie:'gewijzigd',
        omschrijving:`${gekoppeld} verkoopfactu(u)r(en) automatisch aan klantkaart gekoppeld`});
    }
  }, [verkoopFacturen, bestellingen, klanten, whoami, whoamiKlaar]);

  // Eénmalige migratie: oude hygiëne/brouwdag/botteldag-checklists en CCP-
  // definities samenvoegen tot het unified `batch_taken_items` + `batch_taken_groepen`
  // systeem. Loopt pas zodra alle relevante server-stores geladen zijn, zodat
  // de migratie de echte gebruikersaanpassingen meeneemt en niet de defaults.
  const takenMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (takenMigratieRef.current) return;
    if (takenMigratie === 'done' || takenMigratie === 'v1') { takenMigratieRef.current = true; return; }
    const needed = ['hygiene_items','hygiene_groups','brouwdag_checklist','botteldag_checklist','haccp_ccp_definities','haccp_ccp_metingen','batches','batch_taken_items','batch_taken_groepen','batch_taken_migratie_v1'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (takenMigratieRef.current) return;
      takenMigratieRef.current = true;

      // 1. Build groepen: alle bestaande hygiëne-groepen + vaste groepen voor brouwdag/botteldag/CCP
      const oldGroepen = Array.isArray(hygieneGroups) ? hygieneGroups : [];
      const maxGroupId = oldGroepen.reduce((m: number, g: any) => Math.max(m, g.id || 0), 0);
      const brouwdagGroepId = maxGroupId + 1;
      const botteldagGroepId = maxGroupId + 2;
      const ccpGroepId = maxGroupId + 3;
      const nieuweGroepen = [
        ...oldGroepen.map((g: any) => ({id:g.id, naam:g.naam, volgorde:g.volgorde ?? 0})),
        {id: brouwdagGroepId, naam: t('batch_taken_groep_brouwdag') || 'Brouwdag', volgorde: (oldGroepen.length || 0) + 0},
        {id: botteldagGroepId, naam: t('batch_taken_groep_botteldag') || 'Botteldag', volgorde: (oldGroepen.length || 0) + 1},
        {id: ccpGroepId, naam: t('batch_taken_groep_ccp') || 'Kritische controlepunten (HACCP)', volgorde: (oldGroepen.length || 0) + 2},
      ];

      // 2. Build items en ID-remapping. Nieuwe IDs zijn uniek per run.
      const hygMap: Record<number, number> = {};
      const brwMap: Record<number, number> = {};
      const botMap: Record<number, number> = {};
      const ccpMap: Record<number, number> = {};
      let nextId = 1;
      const nieuweItems: any[] = [];

      for (const h of (Array.isArray(hygieneItems) ? hygieneItems : [])) {
        const id = nextId++;
        hygMap[h.id] = id;
        nieuweItems.push({id, type:'check', label:h.label, group_id:h.group_id ?? null, volgorde:h.volgorde ?? 0, actief:true});
      }
      for (const b of (Array.isArray(brouwdagChecklist) ? brouwdagChecklist : [])) {
        const id = nextId++;
        brwMap[b.id] = id;
        nieuweItems.push({id, type:'check', ...(b.labelKey?{labelKey:b.labelKey}:{label:b.label||''}), group_id: brouwdagGroepId, volgorde:b.volgorde ?? 0, actief:true});
      }
      for (const b of (Array.isArray(botteldagChecklist) ? botteldagChecklist : [])) {
        const id = nextId++;
        botMap[b.id] = id;
        nieuweItems.push({id, type:'check', ...(b.labelKey?{labelKey:b.labelKey}:{label:b.label||''}), group_id: botteldagGroepId, volgorde:b.volgorde ?? 0, actief:true});
      }
      for (const c of (Array.isArray(haccpCcpDefinities) ? haccpCcpDefinities : [])) {
        const id = nextId++;
        ccpMap[c.id] = id;
        nieuweItems.push({
          id, type:'meting', label:c.naam, group_id: ccpGroepId, volgorde:nieuweItems.length, actief: c.actief !== false,
          categorie: c.categorie, kritische_grens: c.kritische_grens,
          grens_min: c.grens_min, grens_max: c.grens_max, eenheid: c.eenheid,
          monitoring_methode: c.monitoring_methode, corrigerende_actie: c.corrigerende_actie,
        });
      }

      // 3. Per-batch: combineer hygiene_checks + brouwdag_checks + botteldag_checks
      const remap = (src: Record<number, boolean>|undefined, map: Record<number, number>) => {
        if (!src) return {};
        const out: Record<number, boolean> = {};
        for (const [oldId, val] of Object.entries(src)) {
          const newIdVal = map[Number(oldId)];
          if (newIdVal != null) out[newIdVal] = !!val;
        }
        return out;
      };
      // Functionele vorm, en dat is hier essentieel (1.12.66). De deps van dit
      // effect zijn alleen de migratievlag, dus `bat` in deze closure komt uit
      // de render waarin het effect werd aangemaakt — bij een run via de
      // poller is dat vrijwel altijd de lege beginstand, ook al is de
      // serverdata intussen binnen (`_fetchedKeys` zegt alleen dat het
      // ántwoord er is, niet dat React de state al bijgewerkt heeft).
      // `setBat(gemigreerdeBat)` schreef die lege lijst dan over de batches
      // heen, mét een geldige versie, dus zonder conflict. In een rooktest
      // verdwenen zo alle tien de batches.
      setBat((prev: any[]) => (Array.isArray(prev) ? prev : []).map((b: any) => ({
        ...b,
        taken_checks: {
          ...(b.taken_checks || {}),
          ...remap(b.hygiene_checks, hygMap),
          ...remap(b.brouwdag_checks, brwMap),
          ...remap(b.botteldag_checks, botMap),
        }
      })));

      // 4. CCP-metingen: voeg taak_id toe zodat het unified systeem ze kan vinden
      if (Array.isArray(haccpCcpMetingen) && haccpCcpMetingen.length > 0) {
        const gemigreerd = haccpCcpMetingen.map((m: any) => ({...m, taak_id: ccpMap[m.ccp_id] ?? m.taak_id}));
        setHaccpCcpMetingen(gemigreerd);
      }

      // 5. Overschrijf batch_taken_items en groepen met gemigreerde versie
      if (nieuweItems.length > 0) setBatchTakenItems(nieuweItems);
      if (nieuweGroepen.length > 0) setBatchTakenGroepen(nieuweGroepen);

      setTakenMigratie('v1');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [takenMigratie]);

  // Eénmalige migratie: sinds de batch-taken per flow-stap werken (groepen met
  // een `fase`-veld) horen ook Conditioneren en Gereed een eigen takengroep te
  // hebben. Bestaande installaties hebben hun groepen al opgeslagen, dus de
  // nieuwe defaults uit constants komen daar nooit vanzelf bij — hier voegen we
  // ze eenmalig toe (met uniek ID, zodat eigen groepen nooit botsen). Wacht op
  // de v1-migratie hierboven, anders zou die onze toevoeging overschrijven.
  const takenFaseMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (takenFaseMigratieRef.current) return;
    if (takenFaseMigratie === 'v1') { takenFaseMigratieRef.current = true; return; }
    if (takenMigratie !== 'v1' && takenMigratie !== 'done') return;
    const needed = ['batch_taken_groepen', 'batch_taken_fase_migratie_v1'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (takenFaseMigratieRef.current) return;
      takenFaseMigratieRef.current = true;
      const groepen = Array.isArray(batchTakenGroepen) && batchTakenGroepen.length
        ? batchTakenGroepen : DEFAULT_BATCH_TAKEN_GROEPEN;
      const heeftFase = (fase: string) => groepen.some((g: any) => groepFase(g) === fase);
      let maxId = groepen.reduce((m: number, g: any) => Math.max(m, g.id || 0), 0);
      const nieuw: any[] = [];
      if (!heeftFase('Conditioneren')) nieuw.push({id: ++maxId, naam: t('batch_taken_groep_conditioneren') || 'Conditioneren', volgorde: groepen.length + nieuw.length, fase: 'Conditioneren'});
      if (!heeftFase('Gesloten')) nieuw.push({id: ++maxId, naam: t('batch_taken_groep_gereed') || 'Gereed', volgorde: groepen.length + nieuw.length, fase: 'Gesloten'});
      if (nieuw.length > 0) setBatchTakenGroepen([...groepen, ...nieuw]);
      setTakenFaseMigratie('v1');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [takenFaseMigratie, takenMigratie, batchTakenGroepen]);

  // Eenmalige opschoning (v3, vervangt de v2-fase-backfill): de v1-migratie
  // gaf Brouwdag/Botteldag/CCP-groepen een verschoven ID (hoogste
  // hygiëne-groep-ID + 1/2/3), terwijl de legacy-ID-koppeling van de
  // default-posities uitgaat. Bij ≠3 hygiëne-groepen kwamen botteldag-taken
  // zo bijvoorbeeld bij Brouwen terecht — en omdat de legacy-koppeling wél
  // een (foute) fase teruggaf, sloeg de v2-backfill die groepen over. De
  // inhoud (labelKeys) wint nu van de ID-koppeling. Tegelijk worden dubbele
  // checks uitgezet: acht brouwdag-checks die als stap/invulveld in de
  // chronologische stappenlijst zitten, plus de twee hygiëne-defaults die
  // dubbelen met de brouwdag-checks "fermentor" en "waterslot". Pure logica
  // + tests in src/utils/taken.ts.
  const [takenOpschoningV3, setTakenOpschoningV3] = useStore('batch_taken_opschoning_v3', null);
  const takenOpschoningV3Ref = React.useRef(false);
  React.useEffect(() => {
    if (takenOpschoningV3Ref.current) return;
    if (takenOpschoningV3 === 'v3') { takenOpschoningV3Ref.current = true; return; }
    if (takenMigratie !== 'v1' && takenMigratie !== 'done') return;
    const needed = ['batch_taken_groepen', 'batch_taken_items', 'batch_taken_opschoning_v3'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (takenOpschoningV3Ref.current) return;
      takenOpschoningV3Ref.current = true;
      const res = schoonTakenOp(
        Array.isArray(batchTakenGroepen) ? batchTakenGroepen : [],
        Array.isArray(batchTakenItems) ? batchTakenItems : [],
      );
      if (res.groepenGewijzigd) setBatchTakenGroepen(res.groepen);
      if (res.itemsGewijzigd) setBatchTakenItems(res.items);
      setTakenOpschoningV3('v3');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [takenOpschoningV3, takenMigratie, batchTakenGroepen, batchTakenItems]);

  // Opschoning v4: de vier generieke CCP-definities uit de eerste HACCP-opzet
  // (kooktemperatuur, koelsnelheid, vergistingstemperatuur, pH wort) gaan uit.
  // De kritische beheerspunten van het handboek zijn CCP 1/2/3 (vrijgave,
  // sluitcontrole, etiketcontrole) en die vier waarden staan al in de
  // brouwdagstappen en de gistmetingen. Uitzetten, niet verwijderen: de
  // historie in haccp_ccp_metingen blijft en ze zijn in Instellingen →
  // Batchtaken weer aan te zetten. Pure logica + tests in src/utils/taken.ts.
  const [takenOpschoningV4, setTakenOpschoningV4] = useStore('batch_taken_opschoning_v4', null);
  const takenOpschoningV4Ref = React.useRef(false);
  React.useEffect(() => {
    if (takenOpschoningV4Ref.current) return;
    if (takenOpschoningV4 === 'v4') { takenOpschoningV4Ref.current = true; return; }
    if (takenMigratie !== 'v1' && takenMigratie !== 'done') return;
    const needed = ['batch_taken_items', 'batch_taken_opschoning_v4'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (takenOpschoningV4Ref.current) return;
      takenOpschoningV4Ref.current = true;
      const res = deactiveerStandaardMetingen(Array.isArray(batchTakenItems) ? batchTakenItems : []);
      if (res.gewijzigd) setBatchTakenItems(res.items);
      setTakenOpschoningV4('v4');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [takenOpschoningV4, takenMigratie, batchTakenItems]);

  // Opschoning v5 (1.13.58): de vinkjes op de afvuldag die de app zelf
  // vastlegt (ABV vastzetten, CCP 3, de THT van de sessie, de afvulling met
  // locatie) gaan uit. Uitzetten, niet verwijderen; alleen standaardregels
  // zonder eigen tekst. Pure logica + tests in src/utils/taken.ts.
  const [takenOpschoningV5, setTakenOpschoningV5] = useStore('batch_taken_opschoning_v5', null);
  const takenOpschoningV5Ref = React.useRef(false);
  React.useEffect(() => {
    if (takenOpschoningV5Ref.current) return;
    if (takenOpschoningV5 === 'v5') { takenOpschoningV5Ref.current = true; return; }
    if (takenMigratie !== 'v1' && takenMigratie !== 'done') return;
    const needed = ['batch_taken_items', 'batch_taken_opschoning_v5'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (takenOpschoningV5Ref.current) return;
      takenOpschoningV5Ref.current = true;
      const res = deactiveerZelfVastgelegd(Array.isArray(batchTakenItems) ? batchTakenItems : []);
      if (res.gewijzigd) setBatchTakenItems(res.items);
      setTakenOpschoningV5('v5');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [takenOpschoningV5, takenMigratie, batchTakenItems]);

  // Eenmalige migratie (v1.12.11): de webshop-themavelden die kort als losse
  // `_cf_`-meta bij het product en het artikel stonden, zijn nu gewone
  // bierinformatie (utils/bierinfo.ts). Zet ze één keer over.
  const bierInfoMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (bierInfoMigratieRef.current) return;
    const teMigreren = (producten||[]).some((p: any) => p?.wc_thema)
      || (productArtikelen||[]).some((a: any) => a?.wc?.meta);
    if (!teMigreren) return;
    bierInfoMigratieRef.current = true;

    setProducten((prev: any[]) => prev.map((p: any) => {
      if (!p?.wc_thema) return p;
      const {product: velden} = crafteryLees(p.wc_thema);
      const {wc_thema, ...rest} = p;
      // Wat al bij het bier staat blijft staan; de oude opslag vult aan.
      const aanvulling = Object.fromEntries(Object.entries(velden)
        .filter(([veld]) => rest[veld] === undefined || rest[veld] === null || String(rest[veld]).trim() === ''));
      return {...rest, ...aanvulling};
    }));

    setProductArtikelen((prev: any[]) => prev.map((a: any) => {
      if (!a?.wc?.meta) return a;
      const {artikel: velden} = crafteryLees(a.wc.meta);
      const {meta, ...wcRest} = a.wc;
      const aanvulling = Object.fromEntries(Object.entries(velden)
        .filter(([veld]) => a[veld] === undefined || a[veld] === null || String(a[veld]).trim() === ''));
      return {...a, ...aanvulling, wc: wcRest};
    }));
  }, [producten, productArtikelen]);

  // Eenmalige migratie: bestaande batches met status 'Verpakt' worden hernoemd
  // naar 'Afgevuld' (canonieke status sinds v1.9.75). 'Verpakt' blijft in de
  // codebase als backwards-compat alias zodat oude data nooit "breekt", maar
  // we lopen één keer door alle batches om de waarde gelijk te trekken.
  const batchAfgevuldMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (batchAfgevuldMigratieRef.current) return;
    if (batchAfgevuldMigratie === 'v1' || batchAfgevuldMigratie === 'done') { batchAfgevuldMigratieRef.current = true; return; }
    const ready = () => _fetchedKeys.has('batches') && _fetchedKeys.has('batch_status_afgevuld_migratie_v1');
    const run = () => {
      if (batchAfgevuldMigratieRef.current) return;
      batchAfgevuldMigratieRef.current = true;
      const heeftOud = (bat || []).some((b: any) => b?.status === 'Verpakt');
      if (heeftOud) {
        setBat((prev: any[]) => (prev || []).map((b: any) => b?.status === 'Verpakt' ? {...b, status: 'Afgevuld'} : b));
      }
      setBatchAfgevuldMigratie('v1');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [batchAfgevuldMigratie]);

  // Eenmalige migratie: gemeten OG/FG/ABV die in werkelijkheid recept-/Brewfather-
  // schattingen waren, worden verplaatst naar de `verwacht_*`-velden. Voorheen
  // kopieerden we het recept-doel in de gemeten velden, waardoor een batch die
  // nog gist al een "definitieve" FG toonde. Domeinregel:
  //   • FG (Final Gravity) is pas bekend ná de vergisting → een FG op een batch
  //     die nog op Gepland/Brouwen/Vergisten staat is per definitie een schatting.
  //   • OG wordt op de brouwdag gemeten → een OG vóór/tijdens Brouwen is nog een
  //     schatting; vanaf Vergisten laten we hem staan (dan is hij gemeten).
  //   • ABV volgt uit OG/FG → idem als FG, tenzij door de gebruiker bevestigd.
  // De verplaatste waarde blijft als `verwacht_*` bewaard (voor de placeholder).
  const verwachtGravityMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (verwachtGravityMigratieRef.current) return;
    if (verwachtGravityMigratie === 'v1') { verwachtGravityMigratieRef.current = true; return; }
    const ready = () => _fetchedKeys.has('batches') && _fetchedKeys.has('batch_verwacht_gravity_migratie_v1');
    const run = () => {
      if (verwachtGravityMigratieRef.current) return;
      verwachtGravityMigratieRef.current = true;
      const heeft = (v: any) => v !== '' && v != null && !isNaN(Number(v)) && Number(v) > 0;
      let changed = false;
      // `batRef.current` in plaats van `bat`: zelfde reden als bij de
      // takenmigratie hierboven — de closure van dit effect is bij een run via
      // de poller verouderd. Zo blijft ook de regel "alleen schrijven als er
      // werkelijk iets verschuift" overeind.
      const next = (batRef.current || []).map((b: any) => {
        if (!b) return b;
        const status = b.status === 'Verpakt' ? 'Afgevuld' : b.status;
        const patch: any = {};
        // FG verplaatsen zolang de batch nog niet uitvergist is.
        if (['Gepland', 'Brouwen', 'Vergisten'].includes(status) && heeft(b.FG)) {
          if (!heeft(b.verwacht_fg)) patch.verwacht_fg = b.FG;
          patch.FG = '';
        }
        // OG verplaatsen zolang de brouwdag nog niet geweest is.
        if (['Gepland', 'Brouwen'].includes(status) && heeft(b.OG)) {
          if (!heeft(b.verwacht_og)) patch.verwacht_og = b.OG;
          patch.OG = '';
          patch.platogehalte = '';
        }
        // ABV verplaatsen tenzij door de gebruiker als definitief bevestigd.
        if (['Gepland', 'Brouwen', 'Vergisten'].includes(status) && heeft(b.ABV) && !b.abv_definitief) {
          if (!heeft(b.verwacht_abv)) patch.verwacht_abv = b.ABV;
          patch.ABV = '';
        }
        if (Object.keys(patch).length) { changed = true; return { ...b, ...patch }; }
        return b;
      });
      if (changed) setBat(next);
      setVerwachtGravityMigratie('v1');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [verwachtGravityMigratie]);

  // Eenmalige migratie: bestaande tanks krijgen default status `Ontsmet` zodat
  // huidige workflows niet breken (alle bestaande tanks zijn impliciet klaar).
  const tankStatusMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (tankStatusMigratieRef.current) return;
    if (tankStatusMigratie === 'v1') { tankStatusMigratieRef.current = true; return; }
    const needed = ['tanks', 'tank_statussen', 'tank_status_migratie_v1'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (tankStatusMigratieRef.current) return;
      tankStatusMigratieRef.current = true;
      const huidige = (tankStatussen && typeof tankStatussen === 'object') ? tankStatussen : {};
      const updated: any = { ...huidige };
      const vandaag = tod();
      let changed = false;
      for (const tk of (Array.isArray(tanks) ? tanks : [])) {
        if (!tk?.id) continue;
        if (!updated[tk.id]) {
          updated[tk.id] = { status: 'Ontsmet', sinds: vandaag };
          changed = true;
        }
      }
      if (changed) setTankStatussen(updated);
      setTankStatusMigratie('v1');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [tankStatusMigratie]);

  // Eenmalige opruiming: inkoopfacturen die zijn aangemaakt vóór 1.9.17 zonder
  // leverancier én zonder factuurnummer zijn bedoeld als voorraadcorrectie en
  // horen niet in de boekhouding. Vraag de gebruiker eenmalig of die opgeruimd
  // mogen worden. De bijbehorende lots en voorraad_log-entries blijven staan.
  const legeFacturenMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (legeFacturenMigratieRef.current) return;
    if (legeFacturenMigratie === 'done') { legeFacturenMigratieRef.current = true; return; }
    const needed = ['inkoop_facturen', 'bank_koppelingen', 'lege_facturen_migratie_v1'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    const run = () => {
      if (legeFacturenMigratieRef.current) return;
      legeFacturenMigratieRef.current = true;
      const facturen = Array.isArray(inkoopFacturen) ? inkoopFacturen : [];
      const lege = facturen.filter((f: any) =>
        !(f?.leverancier || '').trim() && !(f?.factuurnummer || '').trim()
      );
      if (lege.length === 0) { setLegeFacturenMigratie('done'); return; }
      // Vragen in een venster van de app (geen confirm()); opruimen pas na
      // "Opruimen" (ruimLegeFacturenOp hieronder). Eenmalig, zoals voorheen.
      setLegeFacturenVraag(lege.map((f: any) => f.id));
      setLegeFacturenMigratie('done');
    };
    if (ready()) { run(); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); run(); } }, 500);
    return () => clearInterval(int);
  }, [legeFacturenMigratie]);

  // De vraag van de migratie hierboven: welke lege facturen opgeruimd mogen
  // worden. Pas na "Opruimen" verdwijnen ze (met hun inkoopkoppelingen).
  const [legeFacturenVraag, setLegeFacturenVraag] = React.useState<any[] | null>(null);
  const ruimLegeFacturenOp = (ids: any[]) => {
    const legeIds = new Set(ids);
    setInkoopFacturen((prev: any[]) => (prev || []).filter((f: any) => !legeIds.has(f.id)));
    setBankKoppelingen((prev: any) => {
      const out: any = {};
      for (const [k, v] of Object.entries(prev || {})) {
        const koppeling: any = v;
        if (koppeling?.soort === 'inkoop' && legeIds.has(koppeling.factuurId)) continue;
        out[k] = v;
      }
      return out;
    });
    logAudit(auditLog, setAuditLog, {
      entiteit: 'Inkoopfactuur',
      entiteit_id: 0,
      actie: 'verwijderd',
      omschrijving: t('audit_lege_facturen_opgeruimd').replace('{n}', String(ids.length)),
    });
    setLegeFacturenVraag(null);
  };

  // Eenmalige journaal-opbouw (ERP-plan 2.1): een bestaande administratie
  // krijgt journaalregels voor alle al aanwezige verkoop-/inkoopfacturen en
  // ingediende accijns-/BTW-aangiftes, zodat de rapporten vanaf dag één uit
  // het journaal kunnen lezen. Twee stappen: een poller wacht tot alle
  // betrokken stores server-side geladen zijn (`_fetchedKeys`) en zet dan een
  // vlag — 404-fetches (verse keys) veranderen namelijk geen state, dus een
  // gewoon dep-effect zou dat moment kunnen missen. Het boek-effect draait
  // daarna met verse state. Alleen wanneer het journaal leeg is; de regels
  // krijgen `migratie: true`.
  const [journaalStoresGeladen, setJournaalStoresGeladen] = useState(false);
  React.useEffect(() => {
    const needed = ['journaal', 'verkoop_facturen', 'inkoop_facturen',
      'accijns_aangiftes', 'btw_aangiftes', 'btw_instellingen', 'journaal_migratie_v1'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    if (ready()) { setJournaalStoresGeladen(true); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); setJournaalStoresGeladen(true); } }, 500);
    return () => clearInterval(int);
  }, []);
  const journaalMigratieRef = React.useRef(false);
  React.useEffect(() => {
    if (journaalMigratieRef.current || !journaalStoresGeladen) return;
    if (journaalMigratie === 'done') { journaalMigratieRef.current = true; return; }
    journaalMigratieRef.current = true;
    if ((journaal || []).length) { setJournaalMigratie('done'); return; }
    const periodeType = (btwInst?.periode === 'maand' ? 'maand' : 'kwartaal') as 'maand' | 'kwartaal';
    const regels: any[] = [];
    (verkoopFacturen || []).forEach((f: any) => regels.push(...verkoopFactuurBoeking(f)));
    (inkoopFacturen || []).forEach((f: any) => regels.push(...inkoopFactuurBoeking(f, periodeType)));
    (accijnsAangiftes || []).forEach((a: any) => {
      if ((a?.status === 'ingediend' || a?.status === 'betaald') && a?.maand)
        regels.push(...accijnsAangifteBoeking(a.maand, Number(a.bedrag) || 0, `${t('lbl_accijns_aangifte')} ${a.maand}`));
    });
    (btwAangiftes || []).forEach((a: any) => {
      if (a?.periodeKey)
        regels.push(...btwAangifteBoeking(a.periodeKey, Number(a.bedrag) || 0, `${t('lbl_btw_aangifte')} ${periodeKeyLabel(a.periodeKey)}`));
    });
    if (regels.length) setJournaal((prev: any[]) =>
      (prev || []).length ? prev : voegBoekingToe(prev || [], regels, { migratie: true }));
    setJournaalMigratie('done');
  }, [journaalStoresGeladen, journaalMigratie, journaal, verkoopFacturen, inkoopFacturen, accijnsAangiftes, btwAangiftes, btwInst]);

  // Brewfather, per onderdeel uit / lezen / schrijven (utils/bfRichting.ts,
  // Instellingen → Koppelingen; de server houdt zich er ook aan). Status en
  // meetwaarden van gekoppelde batches: op *lezen* haalt de sync ze bij het
  // openen uit Brewfather, op *schrijven* gaan ze vanzelf naar Brewfather.
  // Recepten en ingrediënten haal je op hun eigen pagina op (Sync).
  const bfAan = bfKoppelingAan(bfCreds);
  const bfRicht = React.useMemo(() => bfRichtingen(bfCreds), [bfCreds?.richting]);
  const bfRichtingStatus = bfRicht.batch_status;
  const bfRichtingMetingen = bfRicht.batch_metingen;
  // Koppelen (de batchpagina, "Nieuw in Brewfather") zodra status of
  // meetwaarden niet uit staan.
  const bfKoppelbaar = bfAan && bfBatchesKoppelbaar(bfRicht);
  // De Brewfather-batches om aan te koppelen (niet bewaard): de batchpagina
  // kiest hieruit bij "Koppel aan Brewfather", Batches › Lopend toont de nog
  // niet gekoppelde als "Nieuw in Brewfather". `null` = nog niet opgehaald.
  const [bfBatchLijst, setBfBatchLijst] = useState<any[] | null>(null);
  const vernieuwBfBatches = React.useCallback(async (): Promise<{ok: boolean, fout?: string}> => {
    try {
      const { batches, volledig, fout } = await bfGetBatches();
      if (batches.length || volledig) setBfBatchLijst(batches);
      return {ok: volledig, fout};
    } catch (e: any) { return {ok: false, fout: e?.message || String(e)}; }
  }, []);

  // ── Lezen: de sync bij het openen (en na een nieuwe koppeling) ──
  // Pas als de rol bekend is en de stores waarmee de statusovername rekent
  // (tanks, vrijgaven, afvullingen, log) van de server zijn — een poller, want
  // een 404-fetch verandert geen state. Een rol die geen batches mag schrijven
  // slaat de sync over. `lastSync` staat in de beheer-only credentials-key:
  // alleen beheer werkt hem bij.
  const tankStatussenRef = React.useRef<any>(tankStatussen);
  tankStatussenRef.current = tankStatussen;
  const tankLogRef = React.useRef<any[]>(tankReinigingLog);
  tankLogRef.current = tankReinigingLog;
  const vrijgavenRef = React.useRef<any[]>(haccpVrijgaven);
  vrijgavenRef.current = haccpVrijgaven;
  const avRef = React.useRef<any[]>(av);
  avRef.current = av;
  const [bfSyncStoresGeladen, setBfSyncStoresGeladen] = useState(false);
  React.useEffect(() => {
    const needed = ['batches', 'tank_statussen', 'tank_reinigingslog', 'haccp_vrijgaven', 'afvullingen', 'voorraad_log', 'audit_log'];
    const ready = () => needed.every(k => _fetchedKeys.has(k));
    if (ready()) { setBfSyncStoresGeladen(true); return; }
    const int = setInterval(() => { if (ready()) { clearInterval(int); setBfSyncStoresGeladen(true); } }, 500);
    return () => clearInterval(int);
  }, []);
  const bfLezen = bfAan && bfBatchesLezen(bfRicht);
  // Welke batches gekoppeld zijn: een nieuwe koppeling haalt meteen op
  // (ontkoppelen haalt niets op).
  const bfGekoppeld = React.useMemo(() => (bat || [])
    .filter((b: any) => b?.brewfather_id).map((b: any) => `${b.id}:${b.brewfather_id}`).sort().join(','), [bat]);
  const bfGelezen = React.useRef<{gekoppeld: string, richting: string} | null>(null);
  const bfLeesBezig = React.useRef(false);
  React.useEffect(() => {
    if (!bfLezen || !whoamiKlaar || !bfSyncStoresGeladen || bfLeesBezig.current) return;
    const rol = whoami?.rol;
    if (!rolMagKey(rol, 'batches')) return;
    const richting = `${bfRichtingStatus}/${bfRichtingMetingen}`;
    const vorige = bfGelezen.current;
    if (vorige && vorige.richting === richting) {
      const was = new Set(vorige.gekoppeld.split(','));
      const nieuw = bfGekoppeld.split(',').some(x => x && !was.has(x));
      bfGelezen.current = {gekoppeld: bfGekoppeld, richting};
      if (!nieuw) return;
    }
    bfGelezen.current = {gekoppeld: bfGekoppeld, richting};
    const statusLezen = bfRichtingStatus === 'lezen';
    const metingenLezen = bfRichtingMetingen === 'lezen';
    const eersteKeer = !vorige;
    bfLeesBezig.current = true;
    (async () => {
      try {
        const { batches: bfBatches, volledig } = await bfGetBatches({waarden: true});
        setBfBatchLijst(bfBatches);
        const updBatches: any[] = [];
        // Statusovername langs de regels van de batch-flow (utils/bfStatus.ts),
        // batch na batch op de al bijgewerkte stand: twee batches mogen niet
        // allebei dezelfde tank claimen.
        let werkBatches: any[] = [...(batRef.current || [])];
        let tankSt = tankStatussenRef.current;
        let tankLg = tankLogRef.current;
        let tankGewijzigd = false;
        const statusWissels: Array<{id: number, oud: string, nieuw: string}> = [];
        const overnames: Array<{id: number, velden: Record<string, {oud: any, nieuw: any}>}> = [];
        for (const bfB of bfBatches) {
          // Alleen op brewfather_id: een toevallige gelijkenis tussen
          // batchnummers koppelt nooit twee verschillende batches.
          const existing = werkBatches.find((b: any) => b.brewfather_id === bfB._id);
          if (!existing) continue;
          let ch: Record<string, unknown> = {};
          let overgenomen: BfOvername[] = [];
          if (metingenLezen) {
            // Nooit stil overschrijven wat hier is aangepast (utils/bfBatchSync.ts);
            // een verschil komt als melding op de batch.
            const u = bfBatchWijzigingen(existing, bfB, bfProfielen(bfB));
            ch = u.ch; overgenomen = u.overgenomen;
          } else {
            if (bfB.batchNo != null && !existing.brewfather_batch_nummer) ch.brewfather_batch_nummer = String(bfB.batchNo);
            if (existing.bf_verweesd) ch.bf_verweesd = undefined;
          }
          const appStatus = statusLezen ? BF_NAAR_APP_STATUS[bfB.status] : undefined;
          if (appStatus) {
            // Alleen vooruit, en niet als de batch-flow hier zou blokkeren of
            // een bevestiging zou vragen (tank bezet/niet ontsmet, geen CCP 1-
            // vrijgave): dan zet de brouwer hem zelf door.
            const overgang = bfStatusOvergang(existing, appStatus, {
              batches: werkBatches, tankStatussen: tankSt, tankLog: tankLg,
              vrijgaven: vrijgavenRef.current || [], afvullingen: avRef.current || [], datum: tod(),
            });
            if (overgang.status) {
              ch.status = overgang.status;
              statusWissels.push({id: existing.id, oud: existing.status, nieuw: overgang.status});
              werkBatches = werkBatches.map((b: any) => b.id === existing.id ? {...b, status: overgang.status} : b);
              if (overgang.tankGewijzigd) { tankSt = overgang.tankStatussen; tankLg = overgang.tankLog; tankGewijzigd = true; }
            }
          }
          if (overgenomen.length) {
            const velden: Record<string, {oud: any, nieuw: any}> = {};
            for (const o of overgenomen) velden[o.veld] = {oud: o.oud, nieuw: o.nieuw};
            overnames.push({id: existing.id, velden});
          }
          if (Object.keys(ch).length) updBatches.push({id: existing.id, ch});
        }
        // Een gekoppelde batch die niet meer in Brewfather staat (alleen als
        // de hele lijst goed binnenkwam) krijgt een melding op de batchpagina.
        const bfIds = new Set<string>(bfBatches.map((b: any) => String(b._id)));
        for (const id of bfVerweesdeBatches(werkBatches, bfIds, volledig)) {
          updBatches.push({id, ch: {bf_verweesd: tod()}});
        }
        if (updBatches.length) setBat((prev: any) => (prev || []).map((b: any) => {
          const u = updBatches.find((x: any) => x.id === b.id); return u ? {...b, ...u.ch} : b;
        }));
        // Zelfde neveneffecten als gaNaarFase: tank op Vuil bij vertrek, een
        // statusregel (de tijdlijn van het batchdossier leest 'Oud → Nieuw')
        // en een auditregel.
        if (tankGewijzigd) { setTankStatussen(tankSt); setTankReinigingLog(tankLg); }
        if (statusWissels.length) {
          const datum = tod();
          setLog((prev: any[]) => {
            const lijst = [...(prev || [])];
            for (const w of statusWissels) lijst.push({id: newId(lijst), datum, type: 'status', batch_id: w.id, referentie: `${w.oud} → ${w.nieuw}`});
            return lijst;
          });
          for (const w of statusWissels) logAudit(auditLog, setAuditLog, {
            entiteit: 'Batch', entiteit_id: w.id, actie: 'gewijzigd', velden: {status: {oud: w.oud, nieuw: w.nieuw}},
            omschrijving: t('audit_status_brewfather').replace('{oud}', w.oud).replace('{nieuw}', w.nieuw),
          });
        }
        // Elke overname van een gemeten waarde: één auditregel per batch.
        for (const o of overnames) logAudit(auditLog, setAuditLog, {
          entiteit: 'Batch', entiteit_id: o.id, actie: 'gewijzigd', velden: o.velden,
          omschrijving: t('audit_brewfather_overgenomen').replace('{velden}',
            Object.keys(o.velden).map(v => t(BF_VELD_LABEL[v as BfVeld] || v)).join(', ')),
        });
        if (eersteKeer && rolMagKey(rol, 'brewfather_creds')) setBfCreds((prev: any) => ({...prev, lastSync: tod()}));
      } catch (e) { console.debug('[bf] batchsync mislukt', e) }
      finally { bfLeesBezig.current = false; }
    })();
  }, [bfLezen, whoamiKlaar, bfSyncStoresGeladen, bfGekoppeld, bfRichtingStatus, bfRichtingMetingen]);

  // ── Schrijven: een paar seconden na een wijziging ──
  // Een reeks metingen = één bericht; alleen de batches waarvan het bericht
  // anders is dan het vorige, één voor één, met alleen de delen die op
  // schrijven staan (utils/bfTerugschrijven.ts). Een mislukte poging wacht een
  // kwartier (geen lus); een 404 maakt de batch verweesd (melding op de batch).
  const bfPogingen = React.useRef(new Map<number, {sleutel: string, op: number}>());
  const bfBezig = React.useRef(false);
  const bfDelen = React.useMemo(() => ({
    status: bfRichtingStatus === 'schrijven', metingen: bfRichtingMetingen === 'schrijven',
  }), [bfRichtingStatus, bfRichtingMetingen]);
  const bfMagSchrijven = bfAan && bfBatchesSchrijven(bfRicht) && whoamiKlaar && rolMagKey(whoami?.rol, 'batches') && _fetchedKeys.has('batches');
  // Een mislukte poging komt na een kwartier opnieuw aan de beurt, ook als er
  // intussen niets verandert.
  const [bfTik, setBfTik] = useState(0);
  React.useEffect(() => {
    if (!bfMagSchrijven) return;
    const int = setInterval(() => setBfTik(n => n + 1), 15 * 60_000);
    return () => clearInterval(int);
  }, [bfMagSchrijven]);
  React.useEffect(() => {
    if (!bfMagSchrijven) return;
    const teSchrijven = (lijst: any[]) => bfTeSchrijven(lijst, {
      afgevuldLiter: id => afgevuldeLiters(id, avRef.current || []), pogingen: bfPogingen.current, delen: bfDelen,
    });
    if (!teSchrijven(bat || []).length) return;
    const timer = setTimeout(async () => {
      if (bfBezig.current) return;
      bfBezig.current = true;
      try {
        // Opnieuw op de verse stand: tijdens het wachten kan er meer veranderd zijn.
        for (const item of teSchrijven(batRef.current || [])) {
          const r = await bfPatchBatch(item.bfId, item.bericht);
          if (!r.ok) bfPogingen.current.set(item.id, {sleutel: item.sleutel, op: Date.now()});
          else bfPogingen.current.delete(item.id);
          const ch = bfNaPush(r, item, tod(), new Date().toISOString());
          setBat((prev: any[]) => (prev || []).map((b: any) => b?.id === item.id ? {...b, ...ch} : b));
          // Te veel aanroepen: de rest later (de wachttijd van Brewfather gaat voor).
          if (r.status === 429) break;
        }
      } finally { bfBezig.current = false; }
    }, 4000);
    return () => clearTimeout(timer);
  }, [bat, av, bfMagSchrijven, bfTik, bfDelen]);

  // Live tank temps for dashboard: refresh every 60s, all sensors regardless of batch status
  const [haTankTemps, setHaTankTemps] = React.useState<Record<string, number>>({})
  // De druk per tank (bar) uit de druksensoren (`ha_instellingen.druk_sensors`),
  // in hetzelfde ritme: bij spunden en carboneren telt hij net zo als de temperatuur.
  const [haTankDruk, setHaTankDruk] = React.useState<Record<string, number>>({})
  const haFetchTankTemps = React.useCallback(async () => {
    if (!haInst?.enabled) return
    const sensors: any[] = haInst?.sensors || []
    // Een sensor die wegvalt haalt zijn waarde weg: de laatste stand bleef anders
    // als actuele temperatuur staan en werd bij een meting voorgesteld.
    const bijgewerkt = (prev: Record<string, number>, bronnen: any[], waarden: Record<string, number>) => {
      const uit = { ...prev }
      for (const x of bronnen) if (x?.entity && x?.tank && !(x.tank in waarden)) delete uit[x.tank]
      return { ...uit, ...waarden }
    }
    const updates: Record<string, number> = {}
    for (const sensor of sensors) {
      if (!sensor?.entity || !sensor?.tank) continue
      try {
        const d = await haGetState(sensor.entity)
        const val = parseFloat(d.state)
        if (!isNaN(val)) updates[sensor.tank] = val
      } catch {}
    }
    setHaTankTemps(prev => bijgewerkt(prev, sensors, updates))
    const drukSensors: any[] = Array.isArray(haInst?.druk_sensors) ? haInst.druk_sensors : []
    const druk: Record<string, number> = {}
    for (const sensor of drukSensors) {
      if (!sensor?.entity || !sensor?.tank) continue
      try {
        const d = await haGetState(sensor.entity)
        const bar = drukNaarBar(d?.state, sensor.eenheid)
        if (bar != null) druk[sensor.tank] = bar
      } catch {}
    }
    setHaTankDruk(prev => bijgewerkt(prev, drukSensors, druk))
  }, [haInst])

  // Migratie: uitslagen → uitleveringen + accijns veldrenames (stap 1-2,
  // eenmalig per apparaat) + afboekingen(reden='intern_gebruik') →
  // uitleveringen(type='intern') + accijns (stap 3, utils/internGebruik.ts).
  // Stap 3 hangt níét aan de vlag per apparaat: hij doet alleen iets zolang er
  // zulke afboekingen bestaan, dus ook een teruggezette oude backup wordt
  // alsnog gemigreerd. Hij schrijft een accijnsrecord (financieel), dus alleen
  // voor een rol die uitleveringen, accijns én afboekingen mag schrijven.
  const uitleveringMigrated = React.useRef(false);
  React.useEffect(() => {
    if (uitleveringMigrated.current) return;
    // Wachten tot de betrokken sleutels écht van de server zijn (1.12.62).
    // De oude check `if (!uit || !acc || !afboekingen) return` deed niets: een
    // lege array is truthy, dus de migratie draaide juist tijdens het laden.
    // Dat is hier gevaarlijk, want hieronder staat `!(uit||[]).length` — las
    // die "nog niet geladen" als "leeg", dan verving de oude uitslagen-sleutel
    // de complete uitleveringenlijst, en een afboeking voor intern gebruik
    // maakte er een lijst van uitsluitend de nieuw afgeleide regels van.
    const migratieSleutels = ['uitleveringen', 'accijns', 'afboekingen', 'afvullingen', 'batches', 'accijns_aangiftes'];
    if (!migratieSleutels.every(k => _fetchedKeys.has(k)) || !whoamiKlaar) return;
    let vlagGezet = false;
    try { vlagGezet = localStorage.getItem('brewadmin_migrated_uitlevering_v1') === '1'; } catch (_) {}
    const heeftIntern = ['uitleveringen', 'accijns', 'afboekingen'].every(k => rolMagKey(whoami?.rol, k))
      && (afboekingen || []).some((a: any) => a?.reden === 'intern_gebruik');
    // Stap 1-2 schrijven uitleveringen én accijns in één handeling. Een rol die
    // accijns niet mag schrijven krijgt die hele handeling geweigerd (403,
    // utils/commit.ts) — terwijl de oude `uitslagen`-sleutel hieronder wél
    // geleegd zou worden. Dan slaan we ze over (zonder vlag: een apparaat met
    // een rol die het wel mag, doet ze alsnog).
    const stap12 = !vlagGezet && ['uitleveringen', 'accijns'].every(k => rolMagKey(whoami?.rol, k));
    uitleveringMigrated.current = true;
    if (!stap12 && !heeftIntern) return;
    (async () => {
      try {
        // 1) Oude uitslagen-sleutel ophalen en migreren naar uitleveringen
        let oudeUitslagen: any[] = [];
        if (stap12) {
          try {
            const res = await fetch(API_BASE + 'uitslagen');
            if (res.ok) oudeUitslagen = await res.json();
          } catch (_) {}
        }
        const gemigreerdeUitl = (Array.isArray(oudeUitslagen) ? oudeUitslagen : []).map((u: any) => {
          const {type_uitslag, ...rest} = u || {};
          const out: any = {...rest};
          if (type_uitslag !== undefined && out.type_uitlevering === undefined) {
            out.type_uitlevering = type_uitslag;
          }
          return out;
        });
        let nieuweUit: any[] = [...(uit||[])];
        // `uit` is hier gegarandeerd van de server (zie de guard hierboven),
        // dus leeg betekent nu echt leeg en de oude uitslagen mogen erin.
        if (gemigreerdeUitl.length && !(uit||[]).length) {
          nieuweUit = gemigreerdeUitl;
        }

        // 2) Accijns veldrenames: uitslag_id → uitlevering_id, bron 'uitslag' → 'uitlevering'
        const accHernoemd = stap12 && (acc||[]).some((a: any) => a.uitslag_id !== undefined || a.bron === 'uitslag');
        let nieuweAcc = !accHernoemd ? [...(acc||[])] : (acc||[]).map((a: any) => {
          const out: any = {...a};
          if (out.uitslag_id !== undefined && out.uitlevering_id === undefined) {
            out.uitlevering_id = out.uitslag_id;
          }
          delete out.uitslag_id;
          if (out.bron === 'uitslag') out.bron = 'uitlevering';
          return out;
        });

        // 3) Afboekingen(reden='intern_gebruik') → Uitleveringen(type='intern')
        //    + accijns — alleen de afboekingen waarvan de accijns te bepalen
        //    is; de rest blijft staan (zie utils/internGebruik.ts).
        let gemigreerdIntern = 0;
        let overigeAfb: any[] = afboekingen || [];
        if (heeftIntern) {
          const r = migreerInternGebruik({
            afboekingen: afboekingen || [], afvullingen: av || [], batches: bat || [],
            uitleveringen: nieuweUit, accijns: nieuweAcc, accijnsInst,
            accijnsAangiftes: accijnsAangiftes || [], vandaag: tod(), nieuwId: newId,
          });
          gemigreerdIntern = r.gemigreerd;
          if (gemigreerdIntern) { nieuweUit = r.uitleveringen; nieuweAcc = r.accijns; overigeAfb = r.afboekingen; }
        }

        // Persisteer migraties
        if (gemigreerdeUitl.length || gemigreerdIntern) setUit(nieuweUit);
        if (accHernoemd || gemigreerdIntern) setAcc(nieuweAcc);
        if (gemigreerdIntern) setAfboekingen(overigeAfb);

        // Leeg oude sleutel zodat hij niet nog eens gemigreerd wordt
        if (gemigreerdeUitl.length) {
          try {
            await fetch(API_BASE + 'uitslagen', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify([]),
            });
          } catch (_) {}
        }

        if (stap12) { try { localStorage.setItem('brewadmin_migrated_uitlevering_v1', '1'); } catch (_) {} }
      } catch (err) {
        console.error('Uitlevering-migratie fout:', err);
      }
    })();
  }, [uit, acc, afboekingen, av, bat, accijnsInst, accijnsAangiftes, whoami, whoamiKlaar]);

  // Eenmalige migratie: maak Product-entiteiten aan uit bestaande biernamen en
  // artikelen — alléén op een installatie die nog nooit producten heeft gehad.
  //
  // Let op (1.12.59): `producten` begint als `[]` totdat de server heeft
  // geantwoord, en de localStorage-cache kan voor de ene sleutel wél en de
  // andere níét gevuld zijn (quota vol, nieuw apparaat). Deze migratie keek
  // alleen naar `producten.length` en zag dan een lege lijst naast gecachte
  // batches: ze maakte nieuwe producten met id 1, 2, 3 … uit de batchnamen en
  // schreef die over de échte producten heen. Alle afvullingen, artikelen en
  // batches wezen daarna naar product-id's die niet meer bestonden — nul
  // voorraad en "vermiste" bieren. Daarom nu: wachten tot élke betrokken
  // sleutel écht van de server is geladen (`_fetchedKeys`), en nooit draaien
  // zolang er ook maar één afvulling of artikel naar een product verwijst.
  // Geen time-out die de migratie tóch start: liever nooit dan verkeerd.
  const productMigrated = React.useRef(false);
  React.useEffect(() => {
    if (productMigrated.current) return;
    const needed = ['producten', 'product_artikelen', 'afvullingen', 'batches', 'artikelen'];
    if (!needed.every(k => _fetchedKeys.has(k))) return;
    if ((producten||[]).length > 0) { productMigrated.current = true; return; }
    // Er bestaan al productverwijzingen → er zíjn producten geweest. Niets
    // aanmaken; de gebruiker herstelt de sleutel uit een backup.
    const verwijst = (productArtikelen||[]).some((a: any) => a?.product_id != null)
      || (av||[]).some((a: any) => a?.product_id != null)
      || (bat||[]).some((b: any) => b?.product_id != null && b?.product_id !== '');
    if (verwijst) { productMigrated.current = true; return; }
    // Verzamel unieke biernamen uit batches en artikelen
    const bierNamen = new Set<string>();
    for (const b of (bat||[])) { if (b.biernaam?.trim()) bierNamen.add(b.biernaam.trim()); else if (b.naam?.trim()) bierNamen.add(b.naam.trim()); }
    for (const a of (artikelen||[])) { if (a.biernaam?.trim()) bierNamen.add(a.biernaam.trim()); }
    if (bierNamen.size === 0) { productMigrated.current = true; return; }
    productMigrated.current = true;
    const newProducten: any[] = [];
    const newPAs: any[] = [];
    let pid = 1, paid = 1;
    for (const naam of bierNamen) {
      const firstBatch = (bat||[]).find((b: any) => (b.biernaam||b.naam) === naam);
      const prod = {id: pid++, naam, stijl: firstBatch?.stijl || '', status: 'actief' as const, created_at: tod()};
      newProducten.push(prod);
      // Converteer artikelen voor dit product
      const arts = (artikelen||[]).filter((a: any) => a.biernaam === naam);
      for (const a of arts) {
        const vp = (verpakkingen||[]).find((v: any) => v.naam === a.verpakking_naam || v.type === a.verpakking_type);
        newPAs.push({id: paid++, product_id: prod.id, verpakking_id: vp?.id, verpakking_naam: a.verpakking_naam || vp?.naam || '', verpakking_type: a.verpakking_type || vp?.type || '', inhoud_liter: vp?.inhoud_liter, artikelnummer: a.artikelnummer, ean: a.ean, verkoopprijs: a.verkoopprijs, btw_pct: a.btw_pct || a.btw, omschrijving: a.omschrijving});
      }
      // Zet product_id op batches
      const batchUpdates = (bat||[]).filter((b: any) => (b.biernaam||b.naam) === naam && !b.product_id);
      if (batchUpdates.length) {
        setBat((prev: any[]) => prev.map((b: any) => (b.biernaam||b.naam) === naam && !b.product_id ? {...b, product_id: prod.id} : b));
      }
    }
    if (newProducten.length) setProducten(newProducten);
    if (newPAs.length) setProductArtikelen(newPAs);
  }, [bat, artikelen, producten, productArtikelen, av]);

  React.useEffect(() => {
    if (!haInst?.enabled) return
    haFetchTankTemps()
    const id = setInterval(haFetchTankTemps, 60 * 1000)
    return () => clearInterval(id)
  }, [haInst?.enabled, haFetchTankTemps])

  // Automatische metingen elke 10 min draaien nu server-side (server.py _auto_metingen_loop)
  // Periodiek server-data ophalen zodat nieuwe metingen zichtbaar worden
  // Gebruikt refresh (geen POST terug) om race conditions te voorkomen
  React.useEffect(() => {
    if (!haInst?.enabled) return
    const id = setInterval(refreshGistMetingen, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [haInst?.enabled])

  // CO₂-carbonisatiebewaking draait server-side (server.py _carbonatie_co2_loop).
  // De app haalt de sessies periodiek opnieuw op zodat live verbruik en het
  // bereikte doel zichtbaar worden — alleen wanneer er werkelijk een actieve
  // bewaakte sessie is, om onnodige verversingen/re-renders te vermijden.
  const hasCarbMonitor = React.useMemo(
    () => (carbSessies || []).some((s: any) => s.status === 'actief' && s.co2_monitoring),
    [carbSessies]
  )
  React.useEffect(() => {
    if (!haInst?.co2_enabled || !hasCarbMonitor) return
    const id = setInterval(refreshCarbSessies, 60 * 1000)
    return () => clearInterval(id)
  }, [haInst?.co2_enabled, hasCarbMonitor])

  // Scherm-melding wanneer een actieve sessie z'n CO₂-doel haalt. We onthouden
  // bevestigde sessie-id's lokaal zodat de banner na sluiten niet terugkomt.
  const [carbAcked, setCarbAcked] = React.useState<number[]>([])
  const carbDoelBereikt = React.useMemo(() => {
    if (notificatieInst?.on_screen === false) return []
    return (carbSessies || []).filter((s: any) =>
      s.status === 'actief' && s.doel_bereikt_op && !carbAcked.includes(s.id))
  }, [carbSessies, carbAcked, notificatieInst?.on_screen])

  // Scherm-melding "vergistingsstap gereed": puur client-side gerekend uit de
  // batchdata in het geheugen (geen refetch → geen risico op overschrijven van
  // lopende bewerkingen). De server-tick verzorgt los daarvan de HA-push.
  // Bevestigen/doorschakelen onthouden we per stap-start zodat een nieuwe stap
  // de melding opnieuw kan tonen.
  const [stapAcked, setStapAcked] = React.useState<string[]>([])
  // Lichte klok-tick zodat de melding vanzelf verschijnt als een stap tijdens
  // het openstaan van de app zijn dagen bereikt — alleen actief als er batches
  // zijn die aan het gisten zijn (anders geen onnodige re-renders).
  const heeftGistendeBatch = React.useMemo(
    () => (bat || []).some((b: any) => b?.status === 'Vergisten' && !b?.cold_crash_datum
      && Array.isArray(b?.vergistingsprofiel) && b.vergistingsprofiel.length > 0),
    [bat]
  )
  const [stapNowTick, setStapNowTick] = React.useState(0)
  React.useEffect(() => {
    if (!heeftGistendeBatch) return
    const id = setInterval(() => setStapNowTick(n => n + 1), 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [heeftGistendeBatch])
  // De naam van een batch in de Nu-actief-strook: dezelfde titel als overal
  // (product → recept → naam, met nummer: "Kadeblond #2609"), niet de kale
  // `naam` die bij een batch uit een product vaak leeg is.
  const batchLabel = React.useCallback((b: any): string =>
    batchTitel(b, { producten, recepten }).label || b?.biernaam || t('lbl_naamloos'),
  [producten, recepten])
  const stapGereedBatches = React.useMemo(() => {
    if (notificatieInst?.on_screen === false) return []
    const nu = Date.now()
    void stapNowTick  // her-evalueer bij de klok-tick
    return (bat || [])
      .filter((b: any) => batchStapGereed(b, nu))
      .map((b: any) => {
        const start = huidigeStapStartMs(b)
        const idx = huidigeStapIdx(b)
        const stap = (b.vergistingsprofiel || [])[idx] || {}
        const dagen = dagenInStap(start, nu)
        return {
          id: b.id as number,
          ackKey: `${b.id}:${b.vergisting_stap_start || start || ''}`,
          naam: batchLabel(b),
          stap: stap.type || t('lbl_stap_n').replace('{n}', String(idx + 1)),
          dag: dagen != null ? Math.floor(dagen) + 1 : 1,
        }
      })
      .filter((x: any) => !stapAcked.includes(x.ackKey))
  }, [bat, stapAcked, notificatieInst?.on_screen, stapNowTick, batchLabel])

  // ── Temperatuurbewaking gisttanks ──────────────────────────────────────────
  // De server-tick beoordeelt elke 5 minuten de automatische metingen en opent
  // of sluit een regel in `tank_alarmen`. De app haalt die lijst periodiek op
  // zolang de bewaking aanstaat en er iets in een tank ligt — een wegloper mag
  // je niet pas zien als je toevallig de pagina ververst.
  const bewakingAan = !!(haInst?.enabled && haInst?.bewaking?.enabled)
  const heeftTankBatch = React.useMemo(
    () => (bat || []).some((b: any) => b?.tank != null && BEWAAKTE_STATUSSEN.includes(b?.status)),
    [bat]
  )
  React.useEffect(() => {
    if (!bewakingAan || !heeftTankBatch) return
    // De metingen komen mee: daarmee klopt ook het live oordeel op de
    // tankkaarten zonder dat de gebruiker de pagina hoeft te verversen.
    const haal = () => { refreshTankAlarmen(); refreshGistMetingen(); refreshTankSetpoints() }
    haal()
    const id = setInterval(haal, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [bewakingAan, heeftTankBatch])

  // ── Airco voor de tanks ────────────────────────────────────────────────────
  // Zet de server de airco bij voor een tank die zijn setpoint niet haalt, dan
  // hoort dat in de "Nu actief"-strook: anders staat de brouwer in een koude
  // (of warme) ruimte zonder te weten waarom. De status schrijft
  // alleen de server; hier een gewone GET in hetzelfde ritme als de tick.
  const ruimteklimaatAan = !!(haInst?.enabled && haInst?.ruimteklimaat?.enabled)
  const [rkStatus, setRkStatus] = React.useState<RuimteklimaatStatus>({})
  React.useEffect(() => {
    if (!ruimteklimaatAan) { setRkStatus({}); return }
    const haal = () => { ruimteklimaatStatus().then(setRkStatus) }
    haal()
    const id = setInterval(haal, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [ruimteklimaatAan])

  // ── Facturen per e-mail ────────────────────────────────────────────────────
  // De server haalt het postvak zelf op (ook als de app dicht is); de lijst
  // verversen we hier periodiek, zodat een factuur die net binnenkwam op de tab
  // Inkoop en in de attentiebadge verschijnt zonder dat de pagina herladen hoeft.
  const postvakAan = imapActief(imapCreds);
  React.useEffect(() => {
    if (!postvakAan) return
    const id = setInterval(refreshInkoopInbox, 2 * 60 * 1000)
    return () => clearInterval(id)
  }, [postvakAan])

  // ── Automatische WooCommerce-orderimport ───────────────────────────────────
  // Zolang een tabblad open staat, importeert de app elke `importInterval`
  // minuten zelf (dezelfde logica als de knop op de bestellingenpagina). De
  // server kijkt los daarvan of er nieuwe webshoporders zijn en meldt ze in
  // `wc_import_status.nieuw` (+ HA-push); staat daar iets in dat hier nog
  // ontbreekt, dan importeren we meteen. Een lease in diezelfde key houdt
  // twee tabbladen uit elkaar; de restrace (allebei lezen vóór de ander
  // schreef) vangt `verwijderDubbeleWcOrders` daarna op.
  // Nooit in `woocommerce_creds` schrijven: die key is beheer-only.
  const wcImportInterval = Math.max(0, Number(wcCreds?.importInterval ?? 15) || 0)
  // Pas als de rol bekend is (`whoamiKlaar`), net als de andere automatische
  // schrijfacties: anders kan een gemelde webshoporder de import al starten
  // vóór whoami binnen is, en krijgt alleen_lezen een 403-melding.
  const wcAutoImportAan = !!(wcCreds?.enabled && wcCreds?.storeUrl && wcImportInterval > 0
    && whoamiKlaar && whoami?.rol !== 'alleen_lezen')
  // Zelfde regel voor de productenpagina: na een voorraadpush zet die
  // `lastSync` in de credentials. Voor een rol die de key niet mag schrijven
  // krijgt hij een no-op, anders volgt na elke geslaagde push een
  // "geen rechten"-melding.
  const wcCredsSchrijfbaar = rolMagKey(whoami?.rol, 'woocommerce_creds')
  const [wcAutoMelding, setWcAutoMelding] = React.useState('')
  const wcImportBezig = React.useRef(false)
  // De stores die de import nodig heeft, altijd de laatste stand (tegen
  // verouderde closures in de interval).
  const wcImportRefs = React.useRef<any>({})
  wcImportRefs.current = {artikelen, productArtikelen, producten, bat, btwTarieven, merchArtikelen, btwInst,
    klanten, bestellingen, bestellingPicks, wcCreds, auditLog,
    mailTemplates, smtpCreds, breweryDetails, appName, logo, factuurLogo, naAankoopMails, mailAfmeldingen,
    av, uit, verplaatsingen, afboekingen, locaties, verpakkingen, rol: whoami?.rol}
  // Automatisch versturen aan (Instellingen → E-mailtemplates): de
  // bestelbevestiging voor wat deze import echt nieuw binnenhaalde
  // (`pasImportToe` slaat een bekende order over). Dezelfde mail als op de
  // bestellingenpagina (utils/orderMail.ts); alleen voor bestellingen van na
  // het aanzetten, en nooit twee keer. Een mislukte mail in het synclog.
  const bevestigNieuweWebshopOrders = (nieuw: any[], bekendeOrders: any[]) => {
    const r = wcImportRefs.current
    const bekend = new Set((bekendeOrders || []).map((b: any) => b?.wc_order_id).filter((id: any) => id != null))
    const ctx = {sjablonen: r.mailTemplates, brouwerij: r.breweryDetails?.naam || r.appName || '',
      storeUrl: r.wcCreds?.storeUrl || '', bestelUrlSjabloon: r.wcCreds?.bestelUrl}
    for (const b of nieuw.filter((n: any) => !bekend.has(n.wc_order_id))) {
      const order = resolveKlantSnapshot(b, r.klanten || []) || b
      if (autoMailReden('bestelling', order, {sjablonen: r.mailTemplates, smtpAan: !!r.smtpCreds?.enabled}) !== null) continue
      const mail = bouwOrderMail('bestelling', order, ctx)
      verzendMail(mail, {brewery: r.breweryDetails, logoDataUri: r.factuurLogo || r.logo, replyTo: r.breweryDetails?.email})
        .then(() => {
          setBestellingen((prev: any[]) => (prev || []).map((x: any) =>
            x.id === b.id ? {...x, ...naMailVerstuurd(x, 'bestelling', tod())} : x))
          logAudit(wcImportRefs.current.auditLog, setAuditLog, {entiteit: 'Bestelling', entiteit_id: b.id, actie: 'gewijzigd',
            omschrijving: mailAuditTekst('bestelling', mail.to, true)})
        })
        .catch((e: any) => {
          const fout = e?.message || ''
          logAudit(wcImportRefs.current.auditLog, setAuditLog, {entiteit: 'Bestelling', entiteit_id: b.id, actie: 'gewijzigd',
            omschrijving: `${mailAuditTekst('bestelling', mail.to, true)} mislukt: ${fout}`})
          setWcSyncLog((prev: any[]) => [{id: Date.now(), ts: new Date().toISOString(), type: 'fout',
            msg: t('mail_auto_mislukt').replace('{mail}', t('settings_mail_template_bestelling'))
              .replace('{email}', mail.to).replace('{fout}', fout), details: ''}, ...(prev || [])].slice(0, 100))
        })
    }
  }
  // ── Mail na een webshopbestelling: "Hoe smaakte het?" (utils/naAankoopMail.ts)
  // Standaard uit. Na elke geslaagde import — binnen de lease van dit tabblad,
  // dus nooit twee tabbladen tegelijk — gaan de mails die nu aan de beurt zijn
  // de deur uit. Eén voor één; de stempel (`mails_verstuurd.na_smaak`) pas na
  // een geslaagde verzending.
  // Mislukt er één, dan stopt de ronde (de SMTP-server ligt er waarschijnlijk
  // uit) en probeert de volgende import het opnieuw. Zonder open tabblad gaat
  // er niets: net als de automatische bevestiging verstuurt de app, niet de server.
  // De importlease van dit tabblad (`wc_import_status.bezig_tot`/`door`). Hij
  // blijft staan tot de mails van de ronde verstuurd én gestempeld zijn: werd
  // hij al na de import vrijgegeven, dan kon een tweede apparaat in de seconden
  // dat een mail onderweg was zelf importeren en dezelfde mail nog eens sturen.
  const wcLeaseTot = React.useRef(0)
  const houdWcLease = () => {
    if (!leaseVerlengen(wcLeaseTot.current, Date.now())) return
    wcLeaseTot.current = Date.now() + WC_IMPORT_LEASE_MS
    const tot = wcLeaseTot.current
    setWcImportStatus((prev: any) => ({...(prev || {}), bezig_tot: tot, door: TAB_ID}))
  }
  const geefWcLeaseVrij = (afronding: any = {}) => {
    wcLeaseTot.current = 0
    setWcImportStatus((prev: any) => ({...(prev || {}), bezig_tot: null, door: null, ...afronding}))
  }
  const naAankoopBezig = React.useRef(false)
  const verstuurNaAankoopMails = async (lijst: any[]) => {
    const r = wcImportRefs.current
    const inst = naAankoopInstellingen(r.naAankoopMails)
    if (inst.modus === 'uit' || !r.smtpCreds?.enabled || naAankoopBezig.current) return
    if (!rolMagKey(r.rol, 'bestellingen')) return
    naAankoopBezig.current = true
    try {
      const ctx = {
        inst,
        vandaag: tod(),
        // Naam en adres van de live klantkaart, net als de bevestiging.
        bestellingen: (lijst || []).map((b: any) => resolveKlantSnapshot(b, r.klanten || []) || b),
        afmeldingen: r.mailAfmeldingen || [],
        sjablonen: r.mailTemplates,
        refs: {producten: r.producten, productArtikelen: r.productArtikelen, artikelen: r.artikelen, merchArtikelen: r.merchArtikelen},
        afmeldAdres: r.breweryDetails?.email || r.smtpCreds?.fromEmail || '',
        storeUrl: r.wcCreds?.storeUrl || '',
        brouwerij: r.breweryDetails?.naam || r.appName || '',
      }
      for (const taak of naAankoopPlan(ctx)) {
        const order = ctx.bestellingen.find((b: any) => b.id === taak.bestellingId)
        if (!order) continue
        const mail = bouwNaAankoopMail(order, ctx)
        const proef = inst.modus === 'proef'
        houdWcLease()
        try {
          await verzendMail(mail, {brewery: r.breweryDetails, logoDataUri: r.factuurLogo || r.logo, replyTo: r.breweryDetails?.email})
          const datum = tod()
          setBestellingen((prev: any[]) => (prev || []).map((x: any) =>
            x.id === order.id ? {...x, ...naNaAankoopVerstuurd(x, taak.stempel, datum)} : x))
          logAudit(wcImportRefs.current.auditLog, setAuditLog, {entiteit: 'Bestelling', entiteit_id: order.id, actie: 'gewijzigd',
            omschrijving: naAankoopAuditTekst(mail.to, proef)})
        } catch (e: any) {
          const fout = e?.message || ''
          logAudit(wcImportRefs.current.auditLog, setAuditLog, {entiteit: 'Bestelling', entiteit_id: order.id, actie: 'gewijzigd',
            omschrijving: `${naAankoopAuditTekst(mail.to, proef)} mislukt: ${fout}`})
          setWcSyncLog((prev: any[]) => [{id: Date.now(), ts: new Date().toISOString(), type: 'fout',
            msg: t('mail_auto_mislukt').replace('{mail}', t('settings_mail_template_na_smaak'))
              .replace('{email}', mail.to).replace('{fout}', fout), details: ''}, ...(prev || [])].slice(0, 100))
          break
        }
      }
    } finally {
      naAankoopBezig.current = false
    }
  }
  // ── Afhaalherinnering (utils/orderMail.ts → afhaalHerinneringPlan): staat
  // hij op automatisch, dan krijgt een afhaalklant die nog geen moment koos de
  // herinneringen op de ingestelde dagen (tot de afhaaltermijn om is). Na de import, dus met het
  // verse afhaalmoment uit de winkel; binnen de lease, één voor één, stempel
  // pas na succes en bij een fout stopt de ronde — net als hierboven.
  const afhaalHerinneringBezig = React.useRef(false)
  const verstuurAfhaalHerinneringen = async (lijst: any[]) => {
    const r = wcImportRefs.current
    if (!r.smtpCreds?.enabled || afhaalHerinneringBezig.current) return
    if (!rolMagKey(r.rol, 'bestellingen')) return
    afhaalHerinneringBezig.current = true
    try {
      const vandaag = tod()
      const bestellingenNu = (lijst || []).map((b: any) => resolveKlantSnapshot(b, r.klanten || []) || b)
      const plan = afhaalHerinneringPlan(bestellingenNu, {sjablonen: r.mailTemplates, smtpAan: true, vandaag})
      const ctx = {sjablonen: r.mailTemplates, brouwerij: r.breweryDetails?.naam || r.appName || '',
        storeUrl: r.wcCreds?.storeUrl || '', bestelUrlSjabloon: r.wcCreds?.bestelUrl, vandaag}
      for (const order of plan) {
        const mail = bouwOrderMail('afhaal_herinnering', order, ctx)
        houdWcLease()
        try {
          await verzendMail(mail, {brewery: r.breweryDetails, logoDataUri: r.factuurLogo || r.logo, replyTo: r.breweryDetails?.email})
          setBestellingen((prev: any[]) => (prev || []).map((x: any) =>
            x.id === order.id ? {...x, ...naMailVerstuurd(x, 'afhaal_herinnering', tod())} : x))
          logAudit(wcImportRefs.current.auditLog, setAuditLog, {entiteit: 'Bestelling', entiteit_id: order.id, actie: 'gewijzigd',
            omschrijving: mailAuditTekst('afhaal_herinnering', mail.to, true)})
        } catch (e: any) {
          const fout = e?.message || ''
          logAudit(wcImportRefs.current.auditLog, setAuditLog, {entiteit: 'Bestelling', entiteit_id: order.id, actie: 'gewijzigd',
            omschrijving: `${mailAuditTekst('afhaal_herinnering', mail.to, true)} mislukt: ${fout}`})
          setWcSyncLog((prev: any[]) => [{id: Date.now(), ts: new Date().toISOString(), type: 'fout',
            msg: t('mail_auto_mislukt').replace('{mail}', t('settings_mail_template_afhaal_herinnering'))
              .replace('{email}', mail.to).replace('{fout}', fout), details: ''}, ...(prev || [])].slice(0, 100))
          break
        }
      }
    } finally {
      afhaalHerinneringBezig.current = false
    }
  }
  // De mails die na een import aan de beurt kunnen zijn, na elkaar (één
  // SMTP-verbinding tegelijk). Pas als de laatste stempel gezet is gaat de
  // lease vrij, samen met `afronding` (wanneer de import klaar was). Loopt er
  // nog een ronde van een eerdere import, dan geeft díé de lease vrij.
  const wcMailRonde = React.useRef<Promise<void> | null>(null)
  const wcAfronding = React.useRef<any>({})
  const naImportMails = (lijst: any[], afronding: any = {}): Promise<void> => {
    // De nieuwste afronding wint, ook als een eerdere ronde hem wegschrijft.
    wcAfronding.current = {...wcAfronding.current, ...afronding}
    if (wcMailRonde.current) return wcMailRonde.current
    const ronde = (async () => {
      try {
        await verstuurNaAankoopMails(lijst)
        await verstuurAfhaalHerinneringen(lijst)
      } finally {
        wcMailRonde.current = null
        const klaar = wcAfronding.current
        wcAfronding.current = {}
        geefWcLeaseVrij(klaar)
      }
    })()
    wcMailRonde.current = ronde
    return ronde
  }
  // `opMelding`: aangeroepen omdat de server een order meldt die hier nog
  // ontbreekt — dan niet op het interval wachten (utils/wcOrderImport →
  // importLeaseVrij). Timers roepen hem zonder argument aan.
  // `forceer`: de automatische voorraadpush wil eerst de nieuwste webshoporders
  // kennen — dan niet op het interval wachten (wel op de lease van een ander
  // tabblad). Geeft de bestellingen na de import terug, null als er niet
  // geïmporteerd is (lease, fout).
  const wcLaatsteMelding = React.useRef('')
  const autoImportWc = React.useCallback(async (opMelding: boolean = false, forceer: boolean = false): Promise<any[] | null> => {
    if (wcImportBezig.current) return null
    wcImportBezig.current = true
    const r0 = wcImportRefs.current
    const interval = Math.max(0, Number(r0.wcCreds?.importInterval ?? 15) || 0)
    let leaseGezet = false
    try {
      const status = (await refreshWcImportStatus()) ?? wcImportStatus
      // Heeft een ander tabblad de gemelde order intussen al binnengehaald,
      // dan is dit 0 en geldt gewoon het interval (geen dubbele import).
      const ontbrekend = opMelding
        ? telNieuweWebshopOrders(status, (await refreshBestellingen()) ?? wcImportRefs.current.bestellingen)
        : 0
      if (!importLeaseVrij(status, Date.now(), TAB_ID, forceer ? 0 : interval, ontbrekend)) return null
      wcLeaseTot.current = Date.now() + WC_IMPORT_LEASE_MS
      const leaseTot = wcLeaseTot.current
      setWcImportStatus((prev: any) => ({...(prev || {}), bezig_tot: leaseTot, door: TAB_ID}))
      leaseGezet = true
      // Verse bestellingen van de server (null = dit tabblad schreef net
      // zelf, dan is het geheugen de nieuwste stand).
      const vers = (await refreshBestellingen()) ?? wcImportRefs.current.bestellingen
      const r = wcImportRefs.current
      const refs = {artikelen: r.artikelen, productArtikelen: r.productArtikelen, producten: r.producten, bat: r.bat,
        standaardBtw: standaardBtwPct(r.btwInst, r.btwTarieven), btwTarieven: r.btwTarieven, merch: r.merchArtikelen}
      // Verse picks: een in de winkel geannuleerde order annuleert de import
      // alleen zelf als er hier nog niets voor gepickt is.
      const picks = (await refreshBestellingPicks()) ?? wcImportRefs.current.bestellingPicks
      const res = await importeerWcOrders({wcGet, refs, bestellingen: vers || [], klanten: r.klanten || [], wcCreds: r.wcCreds, t,
        mailVinkjeMeta: naAankoopInstellingen(r.naAankoopMails).vinkje_meta,
        bestellingPicks: picks || []})
      wcLaatsteMelding.current = importMelding(res, t)
      // In de winkel geannuleerd of terugbetaald: die zette zijn voorraad zelf
      // terug, dus wat wij het laatst pushten geldt daar niet meer.
      const afgebroken = new Set<string>(Object.keys(res.updates)
        .filter(id => WC_AFGEBROKEN_STATUSSEN.includes(String(res.updates[Number(id)]?.wc_status || '')))
        .flatMap(id => ((vers || []).find((b: any) => b?.id === Number(id))?.regels || []).map((x: any) => String(x?.sku || '')))
        .filter(Boolean))
      if (afgebroken.size) {
        if (rolMagKey(r.rol, 'product_artikelen')) setProductArtikelen((prev: any[]) => vergeetGepushteVoorraad(prev || [], afgebroken))
        if (rolMagKey(r.rol, 'merch_artikelen')) setMerchArtikelen((prev: any[]) => vergeetGepushteVoorraad(prev || [], afgebroken))
      }
      if (res.nieuw.length || Object.keys(res.updates).length) {
        setBestellingen((prev: any[]) => pasImportToe(prev, res))
        importAuditRegels(res).forEach(a => logAudit(r.auditLog, setAuditLog, {entiteit: 'Bestelling', ...a}))
        bevestigNieuweWebshopOrders(res.nieuw, vers || [])
        setWcSyncLog((prev: any[]) => [{id: Date.now(), ts: new Date().toISOString(), type: 'pull',
          msg: importMelding(res, t), details: ''}, ...(prev || [])].slice(0, 100))
        if (res.nieuw.length && notificatieInst?.on_screen !== false) {
          setWcAutoMelding(t('msg_wc_auto_import').replace('{n}', String(res.nieuw.length)))
          setTimeout(() => setWcAutoMelding(''), 8000)
        }
      }
      // De lease blijft van dit tabblad tot de mails hieronder klaar zijn
      // (`naImportMails` geeft hem vrij en schrijft dan ook de afronding).
      const afronding = {laatste_import: new Date().toISOString(), laatste_import_door: TAB_ID,
        laatste_import_aantal: res.nieuw.length}
      houdWcLease()
      // Vangnet: is er tóch dubbel geïmporteerd (twee tabbladen tegelijk),
      // ruim de onaangeroerde dubbel op vóór iemand hem gaat picken.
      const na = await refreshBestellingen()
      const schoon = verwijderDubbeleWcOrders(na ?? wcImportRefs.current.bestellingen, wcImportRefs.current.bestellingPicks)
      if (schoon) {
        setBestellingen(() => schoon.lijst)
        schoon.verwijderd.forEach((b: any) => logAudit(wcImportRefs.current.auditLog, setAuditLog, {
          entiteit: 'Bestelling', entiteit_id: b.id, actie: 'verwijderd',
          omschrijving: `Dubbele webshopimport opgeruimd (WC-${b.wc_order_nummer || b.wc_order_id})`}))
        leaseGezet = false
        void naImportMails(schoon.lijst, afronding)
        return schoon.lijst
      }
      const lijst = (res.nieuw.length || Object.keys(res.updates).length) ? pasImportToe(na ?? vers ?? [], res) : (na ?? vers ?? [])
      leaseGezet = false
      void naImportMails(lijst, afronding)
      return lijst
    } catch (e: any) {
      wcLaatsteMelding.current = t('msg_wc_import_failed').replace('{msg}', wcFoutMelding(e, t))
      setWcSyncLog((prev: any[]) => [{id: Date.now(), ts: new Date().toISOString(), type: 'fout',
        msg: t('msg_wc_import_failed').replace('{msg}', wcFoutMelding(e, t)), details: e?.message || ''}, ...(prev || [])].slice(0, 100))
      // Loopt er nog een mailronde van een eerdere import, dan houdt die de lease.
      if (leaseGezet && !wcMailRonde.current) geefWcLeaseVrij()
      return null
    } finally {
      wcImportBezig.current = false
    }
  }, [wcImportStatus, notificatieInst?.on_screen])
  const autoImportRef = React.useRef(autoImportWc)
  autoImportRef.current = autoImportWc
  // De knop op Bestellingen: dezelfde import, dus met de lease en de verse stand
  // (de knop had een eigen import en haalde een order soms dubbel binnen, met twee
  // bevestigingsmails). Geeft de tekst voor op het scherm.
  const importeerWcNu = async (): Promise<string> => {
    wcLaatsteMelding.current = ''
    await autoImportRef.current(false, true)
    return wcLaatsteMelding.current || t('msg_wc_import_bezig')
  }

  // ── Voorraad automatisch naar de webshop (utils/wcVoorraad.ts) ──────────
  // Na een handmatige bestelling, een kassaverkoop of een annulering: anders
  // blijft een bier dat hier uitverkocht raakt online te koop. Eerst de
  // webshoporders ophalen (een online bestelling die hier nog ontbreekt,
  // verlaagde daar de voorraad al — zonder import zou deze push hem weer
  // ophogen), dan alleen de artikelen sturen die afwijken van de vorige push.
  // Een paar seconden wachten bundelt een reeks kassaverkopen tot één push.
  const wcVoorraadTimer = React.useRef<any>(null)
  const wcVoorraadBezig = React.useRef(false)
  const wcVoorraadOpnieuw = React.useRef(false)
  const wcVoorraadMislukt = React.useRef(0)
  // De voorraad zoals hij naar de winkel hoort, op de verse serverstand: eerst de
  // webshoporders, dan alles waar de telling op rekent. Een kassaverkoop op een
  // ander apparaat staat niet in het geheugen van dit tabblad; zonder dit kwam
  // dat bier gewoon weer online te koop. `null` = er kon niet geïmporteerd
  // worden, dan gaat er niets naar de winkel.
  const verseWinkelvoorraad = async (): Promise<WcVoorraadRegel[] | null> => {
    const bestellingenNu = await autoImportRef.current(false, true)
    if (bestellingenNu === null) return null
    const [vPicks, vAv, vUit, vAfb, vVerpl, vPa, vMerch] = await Promise.all([
      refreshBestellingPicks(), refreshAv(), refreshUit(), refreshAfboekingen(), refreshVerplaatsingen(),
      refreshProductArtikelen(), refreshMerchArtikelen()])
    const r = wcImportRefs.current
    const picks = vPicks ?? r.bestellingPicks ?? []
    const productArt = vPa ?? r.productArtikelen
    const merch = vMerch ?? r.merchArtikelen ?? []
    const voorraadData = {bestellingPicks: picks, bestellingen: bestellingenNu, uit: vUit ?? r.uit ?? [], afboekingen: vAfb ?? r.afboekingen ?? [],
      locaties: r.locaties || [], verplaatsingen: vVerpl ?? r.verplaatsingen ?? []} as any
    return wcVoorraadLijst({
      productArtikelen: productArt, producten: r.producten, artikelen: r.artikelen, merchArtikelen: merch,
      merchGereserveerd: merchGereserveerd(bestellingenNu, merch),
    }, {
      afvullingen: vAv ?? r.av ?? [], batches: r.bat || [], verpakkingen: r.verpakkingen || [],
      reserveringen: openBestellingReserveringen(bestellingenNu, picks),
      beschikbaar: (a: any) => beschikbaarNaPicks(a, voorraadData),
      skuData: {producten: r.producten, productArtikelen: productArt, artikelen: r.artikelen, merchArtikelen: merch},
    })
  }
  const voerVoorraadPushUit = async (): Promise<void> => {
    if (wcVoorraadBezig.current) { wcVoorraadOpnieuw.current = true; return }
    wcVoorraadBezig.current = true
    const log = (type: string, msg: string, details = '') =>
      setWcSyncLog((prev: any[]) => [{id: Date.now() + Math.random(), ts: new Date().toISOString(), type, msg, details}, ...(prev || [])].slice(0, 100))
    try {
      const r0 = wcImportRefs.current
      if (!r0.wcCreds?.enabled || !r0.wcCreds?.storeUrl || r0.wcCreds?.voorraadAutoPush === false) return
      const lijst = await verseWinkelvoorraad()
      if (lijst === null) {
        // Geen verse webshoporders (ander tabblad importeert, winkel
        // onbereikbaar): dan niet pushen, maar straks opnieuw (utils/wcVoorraad).
        const wacht = volgendeVoorraadPoging(wcVoorraadMislukt.current)
        if (wacht !== null) {
          wcVoorraadMislukt.current += 1
          clearTimeout(wcVoorraadTimer.current)
          wcVoorraadTimer.current = setTimeout(() => { void voerVoorraadPushUit() }, wacht)
        } else {
          wcVoorraadMislukt.current = 0
          log('fout', t('msg_wc_voorraad_geen_import'))
          setWcAutoMelding(t('msg_wc_voorraad_geen_import'))
          setTimeout(() => setWcAutoMelding(''), 12000)
        }
        return
      }
      wcVoorraadMislukt.current = 0
      const r = wcImportRefs.current
      const teDoen = gewijzigdeVoorraad(lijst)
      if (!teDoen.length) return
      const uitkomst = await pushWcVoorraad(teDoen, {get: wcGet, put: wcPut})
      // Onthouden wat er verstuurd is — alleen als deze rol die lijst mag
      // schrijven; anders stuurt de volgende push hetzelfde nog eens (onschuldig).
      const nu = new Date().toISOString()
      const per = (soort: string) => new Map(uitkomst.gelukt.filter(g => g.soort === soort).map(g => [g.id, g.voorraad]))
      const pa = per('product_artikel'), art = per('artikel'), merch = per('merch')
      const bij = (lijstIn: any[], m: Map<any, number>, sleutel: (x: any) => any) =>
        (lijstIn || []).map((x: any) => m.has(sleutel(x)) ? {...x, wc: metGepushteVoorraad(x.wc, m.get(sleutel(x))!, nu)} : x)
      if (pa.size && rolMagKey(r.rol, 'product_artikelen')) setProductArtikelen((prev: any[]) => bij(prev, pa, (x: any) => x.id))
      if (art.size && rolMagKey(r.rol, 'artikelen')) setArtikelen((prev: any[]) => bij(prev, art, (x: any) => x.id ?? x.key))
      if (merch.size && rolMagKey(r.rol, 'merch_artikelen')) setMerchArtikelen((prev: any[]) => bij(prev, merch, (x: any) => x.id))
      if (uitkomst.gelukt.length) {
        log('push', t('msg_wc_voorraad_auto').replace('{lijst}',
          uitkomst.gelukt.map(g => `${g.naam}: ${g.voorraad}×`).join(', ')))
      }
      const misluktNamen = [...uitkomst.onbekend.map(o => o.naam), ...uitkomst.mislukt.map(m => m.regel.naam)]
      for (const o of uitkomst.onbekend) log('fout', t('msg_wc_sku_onbekend').replace('{sku}', o.sku).replace('{naam}', o.naam))
      for (const m of uitkomst.mislukt) log('fout', `${m.regel.naam} — ${wcFoutMelding(m.fout, t)}`, String((m.fout as any)?.message || ''))
      if (misluktNamen.length) {
        setWcAutoMelding(t('msg_wc_voorraad_auto_mislukt').replace('{namen}', misluktNamen.slice(0, 3).join(', ') + (misluktNamen.length > 3 ? '…' : '')))
        setTimeout(() => setWcAutoMelding(''), 12000)
      }
    } catch (e: any) {
      log('fout', t('msg_wc_push_failed').replace('{msg}', wcFoutMelding(e, t)), e?.message || '')
    } finally {
      wcVoorraadBezig.current = false
      if (wcVoorraadOpnieuw.current) {
        wcVoorraadOpnieuw.current = false
        voorraadNaarWebshop()
      }
    }
  }
  // Voor de pagina's: "de voorraad is net veranderd".
  const voorraadNaarWebshop = () => {
    const c = wcImportRefs.current.wcCreds
    if (!c?.enabled || !c?.storeUrl || c?.voorraadAutoPush === false) return
    clearTimeout(wcVoorraadTimer.current)
    wcVoorraadTimer.current = setTimeout(() => { void voerVoorraadPushUit() }, WC_VOORRAAD_WACHT_MS)
  }

  React.useEffect(() => {
    if (!wcAutoImportAan) return
    // Eerste ronde kort na het laden, met wat spreiding zodat twee tabbladen
    // die tegelijk openen niet op dezelfde tel beginnen.
    // Via de ref: een timer die de import van het moment van aanmaken vasthoudt
    // rekent met een oude `wc_import_status` (en dus een oude "laatste import").
    const start = setTimeout(() => { void autoImportRef.current() }, 20_000 + Math.random() * 20_000)
    const id = setInterval(() => { void autoImportRef.current() }, wcImportInterval * 60_000)
    return () => { clearTimeout(start); clearInterval(id) }
  }, [wcAutoImportAan, wcImportInterval])
  React.useEffect(() => {
    if (!wcAutoImportAan) return
    const id = setInterval(refreshWcImportStatus, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [wcAutoImportAan])
  const nieuweWebshopOrders = telNieuweWebshopOrders(wcImportStatus, bestellingen)
  React.useEffect(() => {
    if (wcAutoImportAan && nieuweWebshopOrders > 0) void autoImportRef.current(true)
  }, [wcAutoImportAan, nieuweWebshopOrders])

  // Live oordeel per tank voor het dashboard. De server-tick rekent hetzelfde
  // uit voor de push; deze memo zorgt dat de kaart ook tussen twee ticks door
  // klopt en dat de status meteen omslaat na het doorschakelen van een stap.
  const tankBewaking = React.useMemo(() => {
    const uit: Record<string, any> = {}
    if (!bewakingAan) return uit
    const sensorTanks = (haInst?.sensors || [])
      .filter((s: any) => s?.tank && s?.entity).map((s: any) => String(s.tank))
    if (!sensorTanks.length) return uit
    for (const o of beoordeelBatches(bat as any, gistMetingen as any, sensorTanks,
                                     Date.now(), haInst?.bewaking, tankSetpoints as any)) {
      if (o.tank) uit[o.tank] = o
    }
    return uit
  }, [bewakingAan, bat, gistMetingen, haInst?.sensors, haInst?.bewaking, tankSetpoints, stapNowTick])

  const openTankAlarmen = React.useMemo(() => {
    if (notificatieInst?.on_screen === false || !bewakingAan) return []
    return (tankAlarmen || [])
      .filter((a: any) => a && !a.hersteld_op && !a.bevestigd)
      .map((a: any) => {
        const b = (bat || []).find((x: any) => x.id === a.batch_id)
        const tk = (tanks || []).find((x: any) => x.id === a.tank)
        return {
          id: a.id as number,
          batchId: a.batch_id as number,
          soort: a.soort as string,
          naam: b ? batchLabel(b) : t('lbl_naamloos'),
          tank: tk?.naam || a.tank || '',
          tekst: tankAlarmTekst(a),
        }
      })
  }, [tankAlarmen, bat, tanks, notificatieInst?.on_screen, bewakingAan, batchLabel])

  // Wegklikken bewaart de bevestiging op de regel zelf: de storing blijft open
  // (en zichtbaar bij de batch), maar de banner komt niet terug — tot de server
  // hem verzwaart, want dan zet de tick `bevestigd` weer uit.
  const bevestigTankAlarm = (id: number) =>
    setTankAlarmen((p: any[]) => (p || []).map(a => a?.id === id ? {...a, bevestigd: true} : a))

  // ── Nu actief ─────────────────────────────────────────────────────────────
  // Eén regel onder de navigatie met snelkoppelingen naar wat er nú loopt.
  // Twee soorten chips: ambient (brouwdag bezig, carbonisatie loopt — dat is
  // wéten, geen melding: geen accent, niet weg te klikken, één tik naar de
  // batch) en actiegericht (gistingsstap gereed, CO₂-doel bereikt, tankalarm,
  // nieuwe webshoporders — dat is móéten doen: accent + knop, weg te klikken).
  // Vervangt de gestapelde sticky meldingsbalken die de nav afdekten.
  type NuActiefChip = {
    key: string
    soort: 'brouwen' | 'carboniseren' | 'stap' | 'carb_doel' | 'alarm' | 'waarschuwing' | 'webshop' | 'ruimteklimaat'
    tekst: string
    actie: boolean
    knop?: string
    batchId?: number
    onOpen: () => void
    onSluit?: () => void
  }
  const brouwendeBatches = React.useMemo(() => (bat || [])
    .filter((b: any) => b.status === 'Brouwen')
    .map((b: any) => ({ id: b.id as number, naam: batchLabel(b) })), [bat, batchLabel])
  const carboniserendeBatches = React.useMemo(() => {
    const seen = new Set<number>()
    const out: Array<{ id: number, naam: string }> = []
    for (const s of (carbSessies || [])) {
      if (s.status !== 'actief' || s.doel_bereikt_op) continue
      const b = (bat || []).find((x: any) => x.id === s.batch_id)
      if (!b || b.status !== 'Conditioneren' || seen.has(b.id)) continue
      seen.add(b.id)
      out.push({ id: b.id as number, naam: batchLabel(b) })
    }
    return out
  }, [bat, carbSessies, batchLabel])
  const nuActief: NuActiefChip[] = React.useMemo(() => {
    const chips: NuActiefChip[] = []
    // Een veiligheidsincident: binnen 4 uur de NVWA melden. Niet weg te
    // klikken — de chip verdwijnt pas als de melding is vastgelegd.
    for (const { inc, stand } of nvwaNogMelden(haccpIncidenten)) {
      const b = (bat || []).find((x: any) => x.id === inc.batch_id)
      const d = new Date(stand.uiterlijk)
      const tijd = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      chips.push({
        key: `incident:${inc.id}`, soort: 'alarm', actie: true, batchId: inc.batch_id,
        tekst: t(stand.stand === 'te_laat' ? 'nu_chip_incident_te_laat' : 'nu_chip_incident')
          .replace('{batch}', b ? batchLabel(b) : t('lbl_naamloos')).replace('{tijd}', tijd),
        knop: t('nu_btn_bekijken'), onOpen: () => openBatch(inc.batch_id),
      })
    }
    for (const a of openTankAlarmen) chips.push({
      key: `alarm:${a.id}`, soort: a.soort === 'alarm' ? 'alarm' : 'waarschuwing', actie: true,
      tekst: t('nu_chip_alarm').replace('{tank}', a.tank).replace('{batch}', a.naam).replace('{melding}', a.tekst),
      knop: t('nu_btn_bekijken'), batchId: a.batchId,
      onOpen: () => openBatch(a.batchId), onSluit: () => bevestigTankAlarm(a.id),
    })
    for (const x of stapGereedBatches) chips.push({
      key: `stap:${x.ackKey}`, soort: 'stap', actie: true,
      tekst: t('nu_chip_stap_gereed').replace('{batch}', x.naam).replace('{stap}', x.stap).replace('{dag}', String(x.dag)),
      knop: t('nu_btn_controleren'), batchId: x.id,
      onOpen: () => openBatch(x.id), onSluit: () => setStapAcked((p: string[]) => [...p, x.ackKey]),
    })
    for (const s of carbDoelBereikt) {
      const b = (bat || []).find((x: any) => x.id === s.batch_id)
      chips.push({
        key: `carbdoel:${s.id}`, soort: 'carb_doel', actie: true,
        tekst: t('nu_chip_carb_doel').replace('{batch}', b ? batchLabel(b) : t('lbl_naamloos')),
        knop: t('nu_btn_afronden'), batchId: s.batch_id,
        onOpen: () => openBatch(s.batch_id), onSluit: () => setCarbAcked((p: number[]) => [...p, s.id]),
      })
    }
    if (wcAutoMelding) chips.push({
      key: 'webshop', soort: 'webshop', actie: true, tekst: wcAutoMelding, knop: t('nav_bestellingen'),
      onOpen: () => { setWcAutoMelding(''); setPage('bestellingen') }, onSluit: () => setWcAutoMelding(''),
    })
    for (const x of brouwendeBatches) chips.push({
      key: `brouwen:${x.id}`, soort: 'brouwen', actie: false, batchId: x.id,
      tekst: t('nu_chip_brouwen').replace('{batch}', x.naam), onOpen: () => openBatch(x.id),
    })
    for (const x of carboniserendeBatches) chips.push({
      key: `carb:${x.id}`, soort: 'carboniseren', actie: false, batchId: x.id,
      tekst: t('nu_chip_carboniseren').replace('{batch}', x.naam), onOpen: () => openBatch(x.id),
    })
    // De airco die de app bijzette: wéten, geen melding (de push kwam al).
    const airco = ruimteklimaatAan ? aircoActief(rkStatus) : null
    if (airco) {
      const tank = airco.laatste_actie?.tank || airco.tank
      const batchId = typeof tank?.batch_id === 'number' ? tank.batch_id : undefined
      const richting = airco.richting === 'verwarmen' ? 'verwarmen' : 'koelen'
      chips.push({
        key: 'rk:airco', soort: 'ruimteklimaat', actie: false, batchId,
        tekst: (tank?.tank ? t(`nu_chip_ruimteklimaat_${richting}`).replace('{tank}', tank.tank)
                           : t(`nu_chip_ruimteklimaat_${richting}_kaal`))
          .replace('{airco}', airco.naam || airco.entity || ''),
        onOpen: () => batchId != null ? openBatch(batchId) : setPage('instellingen'),
      })
    }
    return chips
  }, [openTankAlarmen, stapGereedBatches, carbDoelBereikt, wcAutoMelding, brouwendeBatches, carboniserendeBatches, bat, ruimteklimaatAan, rkStatus, batchLabel, haccpIncidenten])

  // Op de pagina van een batch zeggen de chips over díe batch niets nieuws
  // (utils/nuActief.ts); een tankalarm blijft op elk scherm staan.
  const nuActiefTonen = React.useMemo(() => nuActiefZichtbaar(nuActief, navBatchId), [nuActief, navBatchId]);
  const doExport = () => {
    excelExport({
      ingredienten: ing, lots, batches: bat, batch_ingredienten: bi,
      afvullingen: av, uitleveringen: uit, accijns: acc,
      verpakkingen, onderdelen,
      voorraad_log: log, voorraad_archief: archief, voorraad_gesloten_bieren: geslotenBieren,
      accijns_instellingen: accijnsInst,
      recepten, recepten_verborgen: verborgen,
      recepten_gearchiveerde_tags: gearchiveerdeTags,
      recepten_tag_volgorde: tagVolgorde, recepten_gesloten_groepen: geslotenGroepen,
      tanks, tank_statussen: tankStatussen, tank_reinigingslog: tankReinigingLog,
      artikelen,
      merch_artikelen: merchArtikelen, merch_voorraad_log: merchVoorraadLog,
      hygiene_items: hygieneItems, hygiene_groups: hygieneGroups,
      brouwdag_checklist: brouwdagChecklist, botteldag_checklist: botteldagChecklist,
      batch_taken_items: batchTakenItems, batch_taken_groepen: batchTakenGroepen,
      inkoop_facturen: inkoopFacturen, verkoop_facturen: verkoopFacturen,
      scan_correcties: scanCorrecties, inkoop_inbox: inkoopInbox,
      btw_instellingen: btwInst, btw_tarieven: btwTarieven,
      ing_types: ingTypes, ing_type_btw: ingTypeBtw, kosten_soorten: kostenSoorten, gn_codes: gnCodes,
      bestellingen, bestelling_picks: bestellingPicks, afboekingen,
      klanten, gist_metingen: gistMetingen, tank_alarmen: tankAlarmen,
      carbonatie_sessies: carbSessies,
      verlies_registraties: verliesRegistraties,
      brouwdag_stappen: brouwdagStappen,
      water_addities: waterAddities,
      water_profielen: waterProfielen,
      water_doelprofielen: waterDoelprofielen,
      hop_addities: hopAddities,
      dry_hops: dryHops,
      koel_logs: koelLogs,
      batch_notities: batchNotities,
      kapitaal_boekingen: kapitaalBoekingen,
      kas_boekingen: kasBoekingen,
      inkoop_bestellingen: inkoopBestellingen,
      alt_rekeningen: altRekeningen,
      inventarisaties,
      audit_log: auditLog,
      accijns_aangiftes: accijnsAangiftes,
      btw_aangiftes: btwAangiftes,
      journaal,
      jaarafsluitingen,
      locaties, verplaatsingen,
      producten, product_artikelen: productArtikelen,
      bank_koppelingen: bankKoppelingen,
      bank_saldi: bankSaldi,
      bank_transacties: bankTransacties,
      bank_afschriften: bankAfschriften,
      haccp_schoonmaak_taken: haccpSchoonmaakTaken, haccp_schoonmaak_log: haccpSchoonmaakLog,
      haccp_ccp_definities: haccpCcpDefinities, haccp_ccp_metingen: haccpCcpMetingen,
      haccp_capa: haccpCapa, haccp_waterkwaliteit: haccpWaterkwaliteit,
      haccp_ongedierte: haccpOngedierte, haccp_opleidingen: haccpOpleidingen,
      haccp_vrijgaven: haccpVrijgaven, afvul_sessies: afvulSessies,
      haccp_sluitcontroles: haccpSluitcontroles,
      haccp_etiketcontroles: haccpEtiketcontroles,
      haccp_verkoopvrijgaven: verkoopVrijgaven,
      haccp_incidenten: haccpIncidenten,
      reinigingsmiddelen,
      haccp_meetmiddelen: haccpMeetmiddelen,
      haccp_afwijkingen: haccpAfwijkingen,
      haccp_trace_oefeningen: haccpTraceOefeningen,
      haccp_instellingen: haccpInst,
      brewery_details: breweryDetails, factuur_counter: factuurCounter,
      mail_templates: mailTemplates,
      gebruikers_rollen: gebruikersRollen,
      login_instellingen: loginInst,
      ha_instellingen: haInst,
      notificatie_instellingen: notificatieInst,
      coldcrash_instellingen: coldcrashInst,
      planning_instellingen: planningInst,
      website_telemetrie: websiteTelemetrie,
      website_brouwlog: websiteBrouwlog,
      na_aankoop_mails: naAankoopMails, mail_afmeldingen: mailAfmeldingen,
      brouwproces_instellingen: brouwprocesInst,
      app_logo: logo, factuur_logo: factuurLogo, app_name: appName, nav_theme: navTheme,
    });
  };

  // Backup terugzetten: eerst een venster met de vraag (geen confirm()), de
  // fout van een ongeldig bestand in datzelfde venster (geen alert()).
  const [importBestand, setImportBestand] = React.useState<File | null>(null);
  const [importFout, setImportFout] = React.useState('');
  const doImport = (e: any) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setImportFout('');
    setImportBestand(f);
  };
  const zetBackupTerug = (f: File) => {
    setImportFout('');
    excelImport(f, (d) => {
      setImportBestand(null);
      if (Array.isArray(d.ingredienten)) setIng(d.ingredienten);
      if (Array.isArray(d.lots)) setLots(d.lots);
      if (Array.isArray(d.batches)) setBat(d.batches);
      if (Array.isArray(d.batch_ingredienten)) setBi(d.batch_ingredienten);
      if (Array.isArray(d.afvullingen)) setAv(d.afvullingen);
      if (Array.isArray(d.uitleveringen)) setUit(d.uitleveringen);
      if (Array.isArray(d.accijns)) setAcc(d.accijns);
      if (Array.isArray(d.verpakkingen)) setVerpakkingen(d.verpakkingen);
      if (Array.isArray(d.onderdelen)) setOnderdelen(d.onderdelen);
      if (Array.isArray(d.voorraad_log)) setLog(d.voorraad_log);
      if (Array.isArray(d.voorraad_archief)) setArchief(d.voorraad_archief);
      if (Array.isArray(d.voorraad_gesloten_bieren)) setGeslotenBieren(d.voorraad_gesloten_bieren);
      if (Array.isArray(d.recepten)) setRecepten(d.recepten);
      if (Array.isArray(d.recepten_verborgen)) setVerborgen(d.recepten_verborgen);
      if (Array.isArray(d.recepten_gearchiveerde_tags)) setGearchiveerdeTags(d.recepten_gearchiveerde_tags);
      if (Array.isArray(d.recepten_tag_volgorde)) setTagVolgorde(d.recepten_tag_volgorde);
      if (Array.isArray(d.recepten_gesloten_groepen)) setGeslotenGroepen(d.recepten_gesloten_groepen);
      if (Array.isArray(d.tanks)) setTanks(d.tanks);
      if (d.tank_statussen && typeof d.tank_statussen === 'object' && !Array.isArray(d.tank_statussen)) setTankStatussen(d.tank_statussen);
      if (Array.isArray(d.tank_reinigingslog)) setTankReinigingLog(d.tank_reinigingslog);
      if (Array.isArray(d.artikelen)) setArtikelen(d.artikelen);
      if (Array.isArray(d.merch_artikelen)) setMerchArtikelen(d.merch_artikelen);
      if (Array.isArray(d.merch_voorraad_log)) setMerchVoorraadLog(d.merch_voorraad_log);
      if (Array.isArray(d.hygiene_items)) setHygieneItems(d.hygiene_items);
      if (Array.isArray(d.hygiene_groups)) setHygieneGroups(d.hygiene_groups);
      if (Array.isArray(d.brouwdag_checklist)) setBrouwdagChecklist(d.brouwdag_checklist);
      if (Array.isArray(d.botteldag_checklist)) setBotteldagChecklist(d.botteldag_checklist);
      if (Array.isArray(d.batch_taken_items)) setBatchTakenItems(d.batch_taken_items);
      if (Array.isArray(d.batch_taken_groepen)) setBatchTakenGroepen(d.batch_taken_groepen);
      if (Array.isArray(d.inkoop_facturen)) setInkoopFacturen(d.inkoop_facturen);
      if (Array.isArray(d.scan_correcties)) setScanCorrecties(d.scan_correcties);
      if (Array.isArray(d.inkoop_inbox)) setInkoopInbox(d.inkoop_inbox);
      if (Array.isArray(d.verkoop_facturen)) setVerkoopFacturen(d.verkoop_facturen);
      if (Array.isArray(d.bestellingen)) setBestellingen(d.bestellingen);
      if (Array.isArray(d.bestelling_picks)) setBestellingPicks(d.bestelling_picks);
      if (Array.isArray(d.afboekingen)) setAfboekingen(d.afboekingen);
      if (Array.isArray(d.klanten)) setKlanten(d.klanten);
      if (Array.isArray(d.gist_metingen)) setGistMetingen(d.gist_metingen);
      if (Array.isArray(d.tank_alarmen)) setTankAlarmen(d.tank_alarmen);
      if (Array.isArray(d.carbonatie_sessies)) setCarbSessies(d.carbonatie_sessies);
      if (Array.isArray(d.verlies_registraties)) setVerliesRegistraties(d.verlies_registraties);
      if (Array.isArray(d.brouwdag_stappen)) setBrouwdagStappen(d.brouwdag_stappen);
      if (Array.isArray(d.water_addities)) setWaterAddities(d.water_addities);
      if (Array.isArray(d.water_profielen)) setWaterProfielen(d.water_profielen);
      if (Array.isArray(d.water_doelprofielen)) setWaterDoelprofielen(d.water_doelprofielen);
      if (Array.isArray(d.hop_addities)) setHopAddities(d.hop_addities);
      if (Array.isArray(d.dry_hops)) setDryHops(d.dry_hops);
      if (Array.isArray(d.koel_logs)) setKoelLogs(d.koel_logs);
      if (Array.isArray(d.batch_notities)) setBatchNotities(d.batch_notities);
      if (Array.isArray(d.kapitaal_boekingen)) setKapitaalBoekingen(d.kapitaal_boekingen);
      if (Array.isArray(d.kas_boekingen)) setKasBoekingen(d.kas_boekingen);
      if (Array.isArray(d.inkoop_bestellingen)) setInkoopBestellingen(d.inkoop_bestellingen);
      if (Array.isArray(d.alt_rekeningen)) setAltRekeningen(d.alt_rekeningen);
      if (Array.isArray(d.inventarisaties)) setInventarisaties(d.inventarisaties);
      if (Array.isArray(d.audit_log)) setAuditLog(d.audit_log);
      if (Array.isArray(d.accijns_aangiftes)) setAccijnsAangiftes(d.accijns_aangiftes);
      if (Array.isArray(d.btw_aangiftes)) setBtwAangiftes(d.btw_aangiftes);
      // Het journaal is append-only (server-side afgedwongen): een import mag
      // regels toevoegen die hier nog niet bestaan, maar nooit bestaande
      // regels vervangen of verwijderen — daarom een union-merge op id
      // (`voegToeOpId`; zelfde voor de CCP-registraties hieronder).
      if (Array.isArray(d.journaal)) setJournaal((prev: any[]) => voegToeOpId(prev, d.journaal));
      if (Array.isArray(d.jaarafsluitingen)) setJaarafsluitingen(d.jaarafsluitingen);
      if (d.bank_saldi && typeof d.bank_saldi === 'object' && !Array.isArray(d.bank_saldi)) setBankSaldi(d.bank_saldi);
      if (Array.isArray(d.bank_transacties)) setBankTransacties(d.bank_transacties);
      if (Array.isArray(d.bank_afschriften)) setBankAfschriften(d.bank_afschriften);
      if (Array.isArray(d.locaties)) setLocaties(d.locaties);
      if (Array.isArray(d.verplaatsingen)) setVerplaatsingen(d.verplaatsingen);
      if (Array.isArray(d.producten)) setProducten(d.producten);
      if (Array.isArray(d.product_artikelen)) setProductArtikelen(d.product_artikelen);
      if (Array.isArray(d.haccp_schoonmaak_taken)) setHaccpSchoonmaakTaken(d.haccp_schoonmaak_taken);
      if (Array.isArray(d.haccp_schoonmaak_log)) setHaccpSchoonmaakLog(d.haccp_schoonmaak_log);
      if (Array.isArray(d.haccp_ccp_definities)) setHaccpCcpDefinities(d.haccp_ccp_definities);
      if (Array.isArray(d.haccp_ccp_metingen)) setHaccpCcpMetingen(d.haccp_ccp_metingen);
      if (Array.isArray(d.haccp_capa)) setHaccpCapa(d.haccp_capa);
      if (Array.isArray(d.haccp_waterkwaliteit)) setHaccpWaterkwaliteit(d.haccp_waterkwaliteit);
      if (Array.isArray(d.haccp_ongedierte)) setHaccpOngedierte(d.haccp_ongedierte);
      if (Array.isArray(d.haccp_opleidingen)) setHaccpOpleidingen(d.haccp_opleidingen);
      // CCP-registraties en traceeroefeningen zijn append-only (APPEND_ONLY_KEYS):
      // alleen ontbrekende regels erbij, bestaande blijven zoals ze zijn.
      if (Array.isArray(d.haccp_vrijgaven)) setHaccpVrijgaven((prev: any[]) => voegToeOpId(prev, d.haccp_vrijgaven));
      if (Array.isArray(d.afvul_sessies)) setAfvulSessies(d.afvul_sessies);
      if (Array.isArray(d.haccp_sluitcontroles)) setHaccpSluitcontroles((prev: any[]) => voegToeOpId(prev, d.haccp_sluitcontroles));
      if (Array.isArray(d.haccp_etiketcontroles)) setHaccpEtiketcontroles((prev: any[]) => voegToeOpId(prev, d.haccp_etiketcontroles));
      if (Array.isArray(d.haccp_verkoopvrijgaven)) setVerkoopVrijgaven((prev: any[]) => voegToeOpId(prev, d.haccp_verkoopvrijgaven));
      if (Array.isArray(d.haccp_incidenten)) setHaccpIncidenten(d.haccp_incidenten);
      if (Array.isArray(d.reinigingsmiddelen)) setReinigingsmiddelen(d.reinigingsmiddelen);
      if (Array.isArray(d.haccp_meetmiddelen)) setHaccpMeetmiddelen(d.haccp_meetmiddelen);
      if (Array.isArray(d.haccp_afwijkingen)) setHaccpAfwijkingen((prev: any[]) => voegToeOpId(prev, d.haccp_afwijkingen));
      if (Array.isArray(d.haccp_trace_oefeningen)) setHaccpTraceOefeningen((prev: any[]) => voegToeOpId(prev, d.haccp_trace_oefeningen));
      if (d.haccp_instellingen) setHaccpInst(d.haccp_instellingen);
      if (d.btw_instellingen) setBtwInst(d.btw_instellingen);
      if (Array.isArray(d.btw_tarieven) && d.btw_tarieven.length) setBtwTarieven(d.btw_tarieven);
      if (Array.isArray(d.ing_types) && d.ing_types.length) setIngTypes(d.ing_types);
      if (d.ing_type_btw) setIngTypeBtw(d.ing_type_btw);
      if (Array.isArray(d.kosten_soorten) && d.kosten_soorten.length) setKostenSoorten(d.kosten_soorten);
      if (Array.isArray(d.gn_codes) && d.gn_codes.length) setGnCodes(d.gn_codes);
      if (d.brewery_details) setBreweryDetails(d.brewery_details);
      if (d.factuur_counter) setFactuurCounter(d.factuur_counter);
      if (d.mail_templates && typeof d.mail_templates === 'object') setMailTemplates(d.mail_templates);
      if (d.gebruikers_rollen && typeof d.gebruikers_rollen === 'object') setGebruikersRollen(d.gebruikers_rollen);
      if (d.login_instellingen && typeof d.login_instellingen === 'object') setLoginInst(d.login_instellingen);
      if (d.ha_instellingen) setHaInst(d.ha_instellingen);
      if (d.notificatie_instellingen) setNotificatieInst(d.notificatie_instellingen);
      if (d.coldcrash_instellingen) setColdcrashInst(d.coldcrash_instellingen);
      if (d.planning_instellingen) setPlanningInst(d.planning_instellingen);
      if (d.website_telemetrie && typeof d.website_telemetrie === 'object') setWebsiteTelemetrie(d.website_telemetrie);
      if (d.website_brouwlog && typeof d.website_brouwlog === 'object') setWebsiteBrouwlog(d.website_brouwlog);
      if (d.na_aankoop_mails && typeof d.na_aankoop_mails === 'object') setNaAankoopMails(d.na_aankoop_mails);
      if (Array.isArray(d.mail_afmeldingen)) setMailAfmeldingen(d.mail_afmeldingen);
      if (d.brouwproces_instellingen) setBrouwprocesInst(d.brouwproces_instellingen);
      if (d.accijns_instellingen) setAccijnsInst(d.accijns_instellingen);
      if (d.bank_koppelingen && typeof d.bank_koppelingen === 'object') setBankKoppelingen(d.bank_koppelingen);
      if (d.app_logo !== undefined) setLogo(d.app_logo);
      if (d.factuur_logo !== undefined) setFactuurLogo(d.factuur_logo);
      if (d.app_name !== undefined) setAppName(d.app_name);
      if (d.nav_theme) setNavTheme(d.nav_theme);
      // Een backup terugzetten vervangt de hele administratie en was tot
      // 1.12.68 de enige ingrijpende handeling die géén spoor naliet. De
      // regel wordt als láátste geschreven, ná `setAuditLog(d.audit_log)`,
      // zodat hij niet door het teruggezette logboek wordt overschreven —
      // en hij hoort juist bij dat teruggezette logboek thuis.
      const teruggezet = Object.entries(d)
        .filter(([, v]) => Array.isArray(v))
        .map(([k, v]) => ({sleutel: k, n: (v as any[]).length}));
      const records = teruggezet.reduce((n, x) => n + x.n, 0);
      logAudit(auditLog, setAuditLog, {
        entiteit: 'Instelling', entiteit_id: 0, actie: 'gewijzigd',
        omschrijving: `Backup teruggezet uit "${f.name}" — ${teruggezet.length} gegevenssoorten, ${records} records`,
      });
    }, (msg?: string) => setImportFout(t('err_invalid_backup') + (msg ? ` ${msg}` : '')));
  };

  const resetApp = () => {
    setIng([]); setLots([]); setBat([]); setBi([]);
    setAv([]); setUit([]); setAcc([]);
    setVerpakkingen([]); setOnderdelen([]);
    setLog([]); setArchief([]); setGeslotenBieren([]);
    setRecepten([]); setVerborgen([]);
    setGearchiveerdeTags([]); setTagVolgorde([]); setGeslotenGroepen([]);
    setTanks([]); setArtikelen([]);
    setHygieneItems(DEFAULT_HYGIENE_ITEMS); setHygieneGroups(DEFAULT_HYGIENE_GROUPS);
    setBrouwdagChecklist(DEFAULT_BROUWDAG_CHECKLIST); setBotteldagChecklist(DEFAULT_BOTTELDAG_CHECKLIST);
    setBatchTakenItems(DEFAULT_BATCH_TAKEN_ITEMS); setBatchTakenGroepen(DEFAULT_BATCH_TAKEN_GROEPEN);
    setTakenMigratie('v1');
    setInkoopFacturen([]); setVerkoopFacturen([]); setInkoopInbox([]);
    setTankStatussen({}); setTankReinigingLog([]); setReinigingsmiddelen([]);
    setMerchArtikelen([]); setMerchVoorraadLog([]); setAltRekeningen([]); setScanCorrecties([]);
    setWaterProfielen([]); setWaterDoelprofielen([]);
    setBestellingen([]); setBestellingPicks([]); setAfboekingen([]);
    setKlanten([]); setGistMetingen([]);
    setCarbSessies([]); setVerliesRegistraties([]);
    setBrouwdagStappen([]); setWaterAddities([]); setHopAddities([]); setDryHops([]); setKoelLogs([]); setBatchNotities([]);
    setKapitaalBoekingen([]); setKasBoekingen([]); setInkoopBestellingen([]);
    setInventarisaties([]); setAccijnsAangiftes([]); setBtwAangiftes([]);
    // Het logboek gaat zelf ook leeg, dus de regel erover komt ná het wissen:
    // zo blijft in het verse logboek staan dát er gereset is, en wanneer.
    setAuditLog([]);
    logAudit([], setAuditLog, {
      entiteit: 'Instelling', entiteit_id: 0, actie: 'verwijderd',
      omschrijving: 'Alle gegevens gewist (fabrieksreset)',
    });
    setLocaties([{id:1, naam:'AGP', is_agp:true}]); setVerplaatsingen([]);
    setProducten([]); setProductArtikelen([]);
    setBtwInst({periode: 'kwartaal'}); setBtwTarieven([0, 9, 21]);
    setIngTypes(["Mout","Hop","Gist","Suiker","Overig"]); setIngTypeBtw({});
    setKostenSoorten(['Grondstoffen','Verpakkingsmateriaal','Energie','Huur','Transport','Onderhoud','Marketing','Administratie','Overig']);
    setGnCodes(DEFAULT_GN_CODES);
    setBreweryDetails({naam:'',straat:'',huisnummer:'',postcode:'',stad:'',btw_nummer:'',kvk_nummer:'',iban:'',betalingstermijn:14});
    setFactuurCounter({jaar:0,nr:0}); setHaInst({enabled: false, sensors: []});
    setColdcrashInst({enabled: false, target_temp: 2, ramp_per_uur: 1});
    setPlanningInst({conditioneren_dagen: 14});
    setAccijnsInst({tarief_per_hl_abv:7.51,tarief_per_hl:24.17});
    setBankKoppelingen({}); setBankSaldi({}); setBankTransacties([]); setBankAfschriften([]); setJaarafsluitingen([]);
    setHaccpSchoonmaakTaken([]); setHaccpSchoonmaakLog([]);
    setHaccpCcpDefinities(DEFAULT_CCP_DEFINITIES); setHaccpCcpMetingen([]);
    setHaccpCapa([]); setHaccpWaterkwaliteit([]);
    setHaccpOngedierte([]); setHaccpOpleidingen([]);
    setLogo(null); setFactuurLogo(null); setAppName(''); setNavTheme(THEMA_STANDAARD);
    setWcSyncLog([]);
    // Het journaal wordt bewust NIET gewist: het is de onveranderlijke
    // financiële vastlegging (fiscale bewaarplicht) en de server weigert
    // verwijdering sowieso (append-only, ERP-plan 2.1).
    // Om dezelfde reden blijven de CCP-registraties (haccp_vrijgaven,
    // haccp_sluitcontroles, haccp_etiketcontroles, haccp_afwijkingen), de
    // traceeroefeningen (haccp_trace_oefeningen) en de afvulsessies staan:
    // bewaartermijn THT + 1 jaar, advies 5 jaar (HACCP-handboek §11.4). De
    // server weigert verwijdering ook hier. Klachten en incidenten
    // (haccp_incidenten) horen bij datzelfde dossier, en de afmeldlijst
    // (mail_afmeldingen) blijft: wie zich afmeldde krijgt ook na een reset niets.
  };

  const openAcc = acc.filter((a: any)=>!a.betaald).reduce((s: any,a: any)=>s+Number(a.accijns??a.totaal_accijns??0),0);

  const vandaagIso = tod();

  // Eén voorraadtelling voor Verkoop (utils/verkoopOverzicht.ts): het
  // Overzicht en de attentieposten krijgen hetzelfde object, zodat de telling
  // per stand van de data één keer gebeurt (de module onthoudt per context
  // wat hij uitrekende) en badge en scherm nooit iets anders zeggen.
  const verkoopCtx = React.useMemo((): VerkoopCtx => ({
    producten, productArtikelen, artikelen, merchArtikelen, verpakkingen,
    batches: bat, afvullingen: av, uitleveringen: uit, verplaatsingen, afboekingen, locaties,
    bestellingen, bestellingPicks, verliesRegistraties,
    conditionerenDagen: planningInst?.conditioneren_dagen, vandaag: vandaagIso,
  }), [producten, productArtikelen, artikelen, merchArtikelen, verpakkingen, bat, av, uit, verplaatsingen,
    afboekingen, locaties, bestellingen, bestellingPicks, verliesRegistraties, planningInst?.conditioneren_dagen, vandaagIso]);

  // "Etiket bijwerken" (components/batch/EtiketBijwerken.tsx): één dialoog
  // voor de hele app, de énige schrijfweg voor het etiket van een product. De
  // pagina's openen hem via de context (batch, product, HACCP-matrix, CCP 3)
  // en lezen er de webshopstand voor de etiketkaart uit; de data staat hier.
  const [etiketVerzoek, setEtiketVerzoek] = useState<EtiketVerzoek | null>(null);
  // Naar een andere pagina (terugknop, link): de dialoog hoorde bij de vorige.
  React.useEffect(() => { setEtiketVerzoek(null); }, [routeHash]);
  // Het blad "Wat brouw je?" hoort ook bij de pagina waar het geopend werd.
  React.useEffect(() => { setNieuweBatch(null); }, [routeHash]);
  const etiketData = React.useMemo((): EtiketBijwerkenData => ({
    recepten, batchIngredienten: bi, ingredienten: ing, lots, afvulSessies, afvullingen: av, haccpInst,
    batches: bat, producten, productArtikelen, verpakkingen, etiketcontroles: haccpEtiketcontroles,
    uitleveringen: uit, verplaatsingen, afboekingen, locaties, brouwerij: breweryDetails,
  }), [recepten, bi, ing, lots, afvulSessies, av, haccpInst, bat, producten, productArtikelen, verpakkingen,
    haccpEtiketcontroles, uit, verplaatsingen, afboekingen, locaties, breweryDetails]);
  // De webshopstap alleen als WooCommerce aan staat én de app de themavelden beheert.
  const etiketWebshopAan = !!(wcCreds?.enabled && wcCreds?.storeUrl && wcCreds?.themaVelden !== false);
  const etiketDienst = React.useMemo(() => maakEtiketDienst(etiketData, setEtiketVerzoek, etiketWebshopAan),
    [etiketData, etiketWebshopAan]);

  // "Allergenen opzoeken" (components/AllergenenOpzoeken.tsx): één blad voor
  // de hele app — HACCP, de etiketkaart, "Wat brouw je?" en het recept openen
  // het met de ingrediënten die nog niet beoordeeld zijn. Alleen als de rol
  // de ingrediënten mag schrijven (anders geen knop).
  const [allergenenVerzoek, setAllergenenVerzoek] = useState<number[] | null>(null);
  React.useEffect(() => { setAllergenenVerzoek(null); }, [routeHash]);
  const magIngredienten = rolMagKey(whoami?.rol, 'ingredienten');
  const allergenenDienst = React.useMemo((): AllergenenOpzoekenDienst | null => (magIngredienten
    ? { open: ids => setAllergenenVerzoek(ids.length ? ids.map(Number) : null) } : null), [magIngredienten]);

  // De rijen van het Administratie-dashboard (utils/beslissingen.ts): één rij
  // per ding dat je afhandelt. Eén keer uitgerekend en twee keer gebruikt —
  // het dashboard toont ze, de attentie-badge van Administratie en de
  // menubadges tellen ze — zodat het Admin-icoon nooit een ander getal noemt
  // dan de lijst. Banktransacties en afschriften zijn de bewaarde; de
  // koppelvlaggen zet beslissingen() zelf opnieuw uit bank_koppelingen.
  const btwPeriodeType: 'maand' | 'kwartaal' = btwInst?.periode === 'maand' ? 'maand' : 'kwartaal';
  const adminRijen = React.useMemo(() => {
    const nu = new Date(); nu.setHours(0, 0, 0, 0);
    return beslissingen({
      verkoopFacturen, inkoopFacturen, klanten, breweryDetails,
      btwPeriode: btwPeriodeType, aangifteAlleen: aangifteAlleen(btwInst), btwAangiftes, bankKoppelingen,
      accijnsAangiftes, accijns: acc, inkoopInbox,
      bankTransacties, bankAfschriften,
      vandaag: nu, vandaagIso,
    });
  }, [verkoopFacturen, inkoopFacturen, klanten, breweryDetails, btwPeriodeType, btwInst, btwAangiftes, bankKoppelingen,
      accijnsAangiftes, acc, inkoopInbox, bankTransacties, bankAfschriften, vandaagIso]);

  // Attentiebadges per werkruimte: tellen wat om aandacht vraagt, ook als die
  // werkruimte niet actief is (zie WERKRUIMTE_IDS-knoppen in de header). De
  // opsplitsing per post staat in utils/attentie.ts — de badge is uitklapbaar,
  // zodat zichtbaar is wáár het getal vandaan komt en één klik naar de
  // bijbehorende pagina springt. Eén keer per stand van de data (useMemo):
  // het etiketoordeel en de voorraad per product zijn geen gratis sommetjes.
  // Administratie: de rijen hierboven, per soort.
  const attentie = React.useMemo(() => {
    const vandaag = new Date(); vandaag.setHours(0,0,0,0);
    return attentiePosten({
      batches: bat, batchTakenItems, batchTakenGroepen,
      afvulSessies, afvullingen: av, verkoopVrijgaven, incidenten: haccpIncidenten, reinigingsmiddelen, meetmiddelen: haccpMeetmiddelen, inkoopBestellingen,
      schoonmaakTaken: haccpSchoonmaakTaken, schoonmaakLog: haccpSchoonmaakLog,
      lots,
      bestellingen, bestellingPicks, wcImportStatus,
      btwPeriode: btwPeriodeType,
      btwAangiftes, bankKoppelingen,
      verkoopFacturen, inkoopFacturen, inkoopInbox,
      accijnsAangiftes, accijns: acc,
      klanten, breweryDetails,
      bankTransacties, bankAfschriften,
      beslissingen: adminRijen,
      vandaag, vandaagIso,
      afhaalSchema: afhaalSchema(mailTemplates),
      // Product en voorraad: het etiket tegen de batch, afgevuld zonder
      // artikel, bier-THT, dubbele SKU (utils/productAandacht.ts).
      producten, verkoop: verkoopCtx,
      etiket: { recepten, batchIngredienten: bi, ingredienten: ing, lots },
    });
  }, [bat, batchTakenItems, batchTakenGroepen, haccpSchoonmaakTaken, haccpSchoonmaakLog, lots, bestellingen,
    bestellingPicks, wcImportStatus, btwPeriodeType, btwAangiftes, bankKoppelingen, verkoopFacturen, inkoopFacturen,
    inkoopInbox, accijnsAangiftes, acc, klanten, breweryDetails, bankTransacties, bankAfschriften, adminRijen,
    vandaagIso, producten, verkoopCtx, recepten, bi, ing, mailTemplates, afvulSessies, av, verkoopVrijgaven, haccpIncidenten, reinigingsmiddelen, haccpMeetmiddelen, inkoopBestellingen]);
  // De badge op het tabblad Bestellingen: dezelfde posten als in de
  // Verkoop-badge (te picken + nieuwe webshoporders), geen eigen telling.
  const bestellingPosten = attentieVoorPagina(attentie.verkoop, 'bestellingen');
  const openBestellingen = attentieTotaal(bestellingPosten);
  const bestellingenTitel = bestellingPosten.map(p => `${p.aantal}× ${attentieLabel(p, t)}`).join(' · ');

  // Per-werkruimte nav-items — de actieve werkruimte (hierboven) bepaalt welke
  // lijst getoond wordt; de andere twee blijven één tik verwijderd via de
  // werkruimte-wisselaar. Productie en Verkoop beginnen met hun dashboard als
  // zichtbare eerste tab (Brouwzaal, Overzicht), in de volgorde van de keten:
  // Brouwzaal · Batches · Recepten · Ingrediënten · HACCP · Gereedschap en
  // Overzicht · Producten · Bestellingen · Kassa · Klanten · Statiegeld.
  // Planning is de stand Agenda van Batches geworden (alias in route.ts).
  const navPerWerkruimte: Record<WerkruimteId, Array<{id:string,l:string,sub?:Array<{id:string,l:string}>}>> = {
    productie: [
      {id:'dashboard',l:t('nav_brouwzaal')},
      {id:'batches',l:t('nav_batches')},
      {id:'recepten',l:t('nav_recepten')},
      {id:'ingredienten',l:t('nav_ingredienten')},
      {id:'haccp',l:t('nav_haccp')},
      {id:'gereedschap',l:t('nav_gereedschap'),sub:[
        {id:'tool_phcorrectie',l:t('nav_tool_phcorrectie')},
        {id:'tool_waterprofiel',l:t('nav_tool_waterprofiel')},
      ]},
    ],
    verkoop: [
      {id:'dashboard',l:t('nav_overzicht')},
      {id:'producten',l:t('nav_producten')},
      {id:'bestellingen',l:t('nav_bestellingen')},
      {id:'kassa',l:t('nav_kassa')},
      {id:'klanten',l:t('nav_klanten')},
      {id:'statiegeld',l:t('nav_statiegeld')},
    ],
    // Administratie: het dashboard (beslissingen) als startpunt en vijf vaste
    // plekken. Verkoop | Inkoop, BTW | Accijns en AGP-stand | Verloop |
    // Tellingen zijn segmenten binnen de pagina, geen derde menulaag.
    administratie: [
      {id:'facturen',l:t('nav_facturen')},
      {id:'bank',l:t('nav_bank')},
      {id:'aangiftes',l:t('nav_aangiftes')},
      {id:'voorraad',l:t('nav_voorraad')},
      {id:'rapporten',l:t('nav_rapporten')},
    ],
  };
  const nav = navPerWerkruimte[werkruimte];
  // Administratie: de badge op Facturen, Bank en Aangiftes telt de rijen van
  // het dashboard die daar naartoe gaan (de attentieposten per pagina) —
  // dezelfde bron als de werkruimte-badge, dus de menubadges tellen samen
  // precies het getal op het Admin-icoon.
  const adminBadge = (pagina: string): { badge?: number, badgeTitel?: string } => {
    if (werkruimte !== 'administratie') return {};
    const posten = attentieVoorPagina(attentie.administratie, pagina);
    const n = attentieTotaal(posten);
    return n > 0 ? { badge: n, badgeTitel: posten.map(p => `${p.aantal}× ${attentieLabel(p, t)}`).join(' · ') } : {};
  };
  const paginaItems: PaginaNavItem[] = nav.map(n => ({
    id: n.id, label: n.l,
    sub: n.sub?.map(s => ({ id: s.id, label: s.l })),
    badge: n.id === 'bestellingen' ? openBestellingen : undefined,
    badgeTitel: n.id === 'bestellingen' && openBestellingen > 0 ? bestellingenTitel : undefined,
    ...adminBadge(n.id),
  }));
  // De naam van een pagina zoals de tabs hem noemen (ook een sub-item van een
  // groep); het dashboard heet per werkruimte anders (Brouwzaal, Overzicht).
  const paginaNaam = (id: string): string => {
    for (const n of nav) {
      if (n.id === id) return n.l;
      const s = n.sub?.find(x => x.id === id);
      if (s) return s.l;
    }
    return t(WERKRUIMTE_LABEL_KEYS[werkruimte]);
  };
  const isDetail = isDetailRoute(route);
  // Op een detailscherm is er geen onderbalk: `--onderbalk` wordt daar de
  // safe-area (index.css, `body.schil-detail`), zodat een vaste actiebalk en
  // de UndoBar op de onderrand staan in plaats van erboven te zweven.
  React.useEffect(() => {
    document.body.classList.toggle('schil-detail', isDetail);
    return () => { document.body.classList.remove('schil-detail'); };
  }, [isDetail]);
  // Titel van de kopbalk (telefoon): de werkruimte, zoals de onderbalk; op
  // Instellingen en Meer hun eigen naam. Op een detailscherm zegt hij wélk
  // record je voor je hebt ("Kadeblond #2609", "WC-4321") — zolang dat nog
  // niet geladen is (of niet bestaat) de naam van de lijst.
  const kopTitel = (() => {
    if (page === 'instellingen') return t('nav_instellingen');
    if (page === 'meer') return t('nav_meer');
    if (isDetail) {
      return detailTitel(route, { batches: bat, recepten, producten, bestellingen }, t('lbl_naamloos')) || paginaNaam(page);
    }
    return t(WERKRUIMTE_LABEL_KEYS[werkruimte]);
  })();

  // Header-logo: zolang de data nog laadt komt het logo uit de HTTP-cache
  // via api/app_icoon (ETag); pas als dat 404't valt hij terug op het
  // ingebouwde standaardicoon.
  const [logoIcoonFout, setLogoIcoonFout] = React.useState(false);
  const nt = NAV_THEMES[navTheme] || NAV_THEMES[THEMA_STANDAARD];
  // --safe-top (zie het thema-effect hieronder): als home-screen-app op iOS
  // staat de webview sinds het schrappen van `black-translucent` (1.12.57)
  // ónder een ondoorzichtige statusbalk, dus de inset is in staand formaat
  // nul; in liggend formaat en op Android vult de padding de notch-zijde.
  // Alléén in standalone-modus: in de HA-companion-app erft het
  // ingress-iframe de inset van de webview en zou de kop onterecht hoog
  // worden.
  const kopStyle = {background:`linear-gradient(to right, ${nt.from}, ${nt.to}, ${nt.from})`, paddingTop: 'var(--safe-top, 0px)'};
  const railStyle = {background:`linear-gradient(to bottom, ${nt.from}, ${nt.to})`};
  // useLayoutEffect: vóór de eerste weergave, zodat een thema met een eigen
  // lettertype (CSS onder `html[data-thema]`) niet eerst in Inter verschijnt.
  React.useLayoutEffect(() => {
    const th = NAV_THEMES[navTheme] || NAV_THEMES[THEMA_STANDAARD];
    document.documentElement.dataset.thema = NAV_THEMES[navTheme] ? navTheme : THEMA_STANDAARD;
    const r = document.documentElement.style;
    r.setProperty('--t-btn-text', th.btnText || '#ffffff');
    r.setProperty('--t-hdr', th.hdr || th.btnA);
    r.setProperty('--t-accent', th.accent);
    r.setProperty('--t-light',  th.light);
    r.setProperty('--t-pale',   th.pale);
    r.setProperty('--t-text',   th.text);
    r.setProperty('--t-btn',    th.btn);
    r.setProperty('--t-btn-h',  th.btnH);
    r.setProperty('--t-btn-a',  th.btnA);
    r.setProperty('--t-bg',     th.bg);
    // Het accent als tekst en als rand: berekend tot het contrast op wit, de
    // pagina-achtergrond en de themakaart klopt (utils/kleurContrast.ts).
    const afg = afgeleideThemaKleuren(th.accent, ['#ffffff', th.bg, th.pale]);
    r.setProperty('--t-accent-text', afg.accentTekst);
    r.setProperty('--t-accent-edge', afg.accentRand);
    // Safe-area alleen als geïnstalleerde webapp (zie IS_STANDALONE).
    r.setProperty('--safe-top', IS_STANDALONE ? 'env(safe-area-inset-top, 0px)' : '0px');
    r.setProperty('--safe-bottom', IS_STANDALONE ? 'env(safe-area-inset-bottom, 0px)' : '0px');
    // Browser-/statusbalk (mobiel, PWA) meekleuren met de headergradient —
    // zonder deze meta blijft de bovenkant grijs terwijl de app van thema
    // wisselt.
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = th.from;
    // Achtergrond van html én body (zichtbaar in de statusbalkstrook en bij
    // overscroll/rubber-banding op iOS): ALLEEN donker in home-screen-modus —
    // daar vult hij het gebied achter de klok. iOS 26 leest de theme-color
    // niet meer maar bemonstert de achtergrond van html/body, dus beide;
    // de root-div hieronder houdt met `--t-bg` de lichte pagina-achtergrond.
    // In de browser en de HA-companion-app (ingress) hoort overscroll juist
    // licht te blijven, passend bij de app-achtergrond. De eerste weergave
    // krijgt dezelfde kleuren al van server.py (zie index.html), want iOS
    // bemonstert bij het openen en werkt deze wijziging niet altijd bij —
    // een themawissel kleurt de statusbalk dan pas bij de volgende start.
    document.documentElement.style.backgroundColor = IS_STANDALONE ? th.from : th.bg;
    document.body.style.backgroundColor = IS_STANDALONE ? th.from : '';
  }, [navTheme]);

  // Home-screen-icoon: iOS accepteert alleen een vierkant PNG-bestand als
  // apple-touch-icon (geen SVG/HEIC, transparantie wordt zwart). Genereer
  // daarom automatisch een 180×180 PNG uit het logo (app_logo_icoon), dat
  // de server via api/app_icoon serveert. Alleen de beheerder genereert —
  // andere rollen mogen deze key niet schrijven en hoeven het niet te doen.
  React.useEffect(() => {
    let actief = true;
    getWhoami().then(w => {
      if (!actief || !w || w.rol !== 'beheer') return;
      if (!logo) {
        if (logoIcoon && logoIcoon.icoon) setLogoIcoon({});
        return;
      }
      const vingerafdruk = `${String(logo).length}:${String(logo).slice(0, 40)}`;
      if (logoIcoon && logoIcoon.van === vingerafdruk && logoIcoon.icoon) return;
      maakAppIcoon(logo).then(icoon => {
        if (actief && icoon) setLogoIcoon({van: vingerafdruk, icoon});
      });
    });
    return () => { actief = false; };
  }, [logo, logoIcoon]);

  // Safari cachet home-screen-iconen per URL hardnekkig — óók mislukte
  // pogingen van vóór deze feature. Geef de apple-touch-icon-link daarom een
  // versie-pad zodra logo/icoon bekend zijn: een nieuwe URL dwingt een verse
  // ophaling af. (De server matcht het pad op prefix, dus /api/app_icoon/v…
  // komt bij hetzelfde endpoint uit.)
  React.useEffect(() => {
    const link = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
    if (!link) return;
    if (!logo) { link.href = 'api/app_icoon'; return; }
    const versie = `v${String(logo).length}${logoIcoon && logoIcoon.icoon ? 'g' : 'r'}`;
    link.href = `api/app_icoon/${versie}`;
  }, [logo, logoIcoon]);

  // Browsertab-icoon (favicon) volgt het ingestelde logo. Het
  // startscherm-icoon (apple-touch-icon) staat als statische link in
  // index.html naar api/app_icoon — iOS accepteert géén data-URL daarvoor,
  // dus die link hier nooit overschrijven.
  React.useEffect(() => {
    let link = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (!logo) { if (link) link.remove(); return; }
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = logo;
  }, [logo]);

  // De props van de batchflow (Batches: de lijst en de batch als eigen pagina).
  // Wat de batches die eraan komen aan verpakking vragen (geschat, `komtEraan`):
  // de bestellijst zet er het verpakkingsmateriaal tegenover. Alleen uitgerekend
  // waar hij getoond wordt.
  const afvulVerwachtingen = React.useMemo(() => (page === 'batches' || page === 'ingredienten')
    ? (producten || []).flatMap((p: any) => komtEraan(p.id, verkoopCtx)
      .map(k => ({batchId: k.batchId, stuksPerVerpakking: k.stuksPerVerpakking.map(s => ({verpakkingId: s.verpakkingId, stuks: s.stuks}))})))
    : [], [page, producten, verkoopCtx]);
  const batchFlowProps = {
    inkoopBestellingen,
    setInkoopBestellingen,
    afvulVerwachtingen,
    bat,
    setBat,
    bi,
    setBi,
    ing,
    setIng,
    lots,
    setLots,
    av,
    setAv,
    uit,
    // Wat er aan een afvulling hangt en haar niet laat verwijderen
    // (utils/afvullingVerwijderen.ts).
    verplaatsingen,
    afboekingen,
    bestellingPicks,
    bestellingen,
    verpakkingen,
    setVerpakkingen,
    onderdelen,
    setOnderdelen,
    producten,
    setProducten,
    productArtikelen,
    artikelen,
    // Bron van de vaste brouwkosten in Gereed (utils/brouwKosten.ts); alleen
    // tonen, nooit op de batch geschreven.
    inkoopFacturen,
    // Snel-SKU in het afvulformulier: standaard-BTW en de SKU-controle
    // (merch telt mee) zoals in het productformulier.
    merchArtikelen,
    btwInst,
    btwTarieven,
    accijnsInst,
    acc,
    recepten,
    // De receptkeuze (nieuwe batch, recept opnieuw toepassen) laat verborgen
    // recepten en recepten met alleen gearchiveerde tags weg.
    receptenVerborgen: verborgen,
    receptenGearchiveerdeTags: gearchiveerdeTags,
    gistMetingen,
    setGistMetingen,
    carbSessies,
    setCarbSessies,
    verliesRegistraties,
    setVerliesRegistraties,
    dryHops,
    setDryHops,
    brouwdagStappen,
    setBrouwdagStappen,
    waterAddities,
    setWaterAddities,
    koelLogs,
    setKoelLogs,
    batchNotities,
    setBatchNotities,
    batchTakenItems,
    batchTakenGroepen,
    brouwprocesInst,
    coldcrashInst,
    planningInst,
    haInst,
    haTankTemps,
    haTankDruk,
    tanks,
    tankStatussen,
    setTankStatussen,
    tankLog: tankReinigingLog,
    setTankLog: setTankReinigingLog,
    log,
    setLog,
    auditLog,
    setAuditLog,
    haccpVrijgaven,
    setHaccpVrijgaven,
    afvulSessies,
    setAfvulSessies,
    refreshAfvulSessies,
    haccpSluitcontroles,
    setHaccpSluitcontroles,
    haccpEtiketcontroles,
    setHaccpEtiketcontroles,
    verkoopVrijgaven,
    setVerkoopVrijgaven,
    // "Er is iets mis": incidenten per batch, met de klanten voor de afnemers.
    haccpIncidenten,
    setHaccpIncidenten,
    klanten,
    haccpAfwijkingen,
    setHaccpAfwijkingen,
    haccpInst,
    // Reinigen: de middelen en (via haInst) de retoursensor per tank.
    reinigingsmiddelen,
    // CCP 3: met een Claude-sleutel leest de AI de etiketfoto na.
    heeftClaude: !!claudeCreds?.apiKey && claudeCreds?.enabled !== false,
    schoonmaakTaken: haccpSchoonmaakTaken,
    schoonmaakLog: haccpSchoonmaakLog,
    setSchoonmaakLog: setHaccpSchoonmaakLog,
    capa: haccpCapa,
    setCapa: setHaccpCapa,
    breweryDetails,
    appName,
    factuurLogo,
    logo,
    whoami,
    setPage,
    gaNaar,
    // De route is de bron: `#/productie/batches/<id>` opent de batch; de
    // lijst (BatchesPage) en de batch openen en sluiten een batch via
    // onOpenBatch (een history-entry).
    openBatchId: navBatchId,
    onOpenBatch: openRecord('batches'),
    onNieuweBatch: openNieuweBatch,
    // Brewfather koppelen (utils/bfKoppeling.ts): alleen als de koppeling aan staat.
    bfAan: bfKoppelbaar,
    brouwlog: {
      aan: normaliseerBrouwlogInst(websiteBrouwlog).enabled,
      zichtbaar: !!(wcCreds?.enabled && String(wcCreds?.storeUrl || '').trim()),
    },
    bfRichting: bfRicht,
    bfBatchLijst,
    vernieuwBfBatches,
    setProductArtikelen,
    ccpMetingen: haccpCcpMetingen,
    setCcpMetingen: setHaccpCcpMetingen,
    navDoel: doelVoor('batches'),
    onNavDoelConsumed: wisNavDoel,
  };

  // Het logo: zolang de data nog laadt uit de HTTP-cache via api/app_icoon
  // (ETag); pas als dat 404't de ingebouwde terugval.
  const logoImg = (cls: string) => (
    <img
      src={logo || (logoIcoonFout ? "data:image/png;base64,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" : "api/app_icoon")}
      alt="logo"
      onError={()=>setLogoIcoonFout(true)}
      onClick={()=>setPage('dashboard')}
      className={`object-contain cursor-pointer flex-shrink-0 ${cls}`}
    />
  );
  // Onder een icoon van 84 px past "Administratie" niet; de korte vorm staat
  // alleen in rail en onderbalk, de bovenbalk en de kopbalk zeggen het voluit.
  const kortLabel = (w: WerkruimteId) => w === 'administratie' ? t('onderbalk_administratie') : t(WERKRUIMTE_LABEL_KEYS[w]);
  const railItems = WERKRUIMTE_IDS.map(w => ({ id: w, label: kortLabel(w), icoon: WERKRUIMTE_ICOON[w], posten: attentie[w] }));
  const onderbalkItems = WERKRUIMTE_IDS.map(w => ({ id: w, label: kortLabel(w), icoon: WERKRUIMTE_ICOON[w], aantal: attentie[w].reduce((s, p) => s + p.aantal, 0) }));
  // Op de werkruimte waar je al bent tikken = terug naar haar dashboard.
  const kiesVanuitSchil = (w: WerkruimteId) => {
    if (werkruimte === w && page !== 'instellingen' && page !== 'meer') setPage('dashboard');
    else navigeer({ werkruimte: w, pagina: 'dashboard' });
  };
  // De Meten-knop: altijd de brouwzaal, en daar de meting-modal.
  const openMeting = () => { navigeer({ werkruimte: 'productie', pagina: 'dashboard' }); setMetingSignaal(n => n + 1); };
  const schilZonderPaginas = page === 'instellingen' || page === 'meer';
  // De dialoog "Etiket bijwerken": het product (de nieuwste stand) en de batch
  // waartegen hij vergelijkt. Een product dat er niet (meer) is: geen dialoog.
  const etiketOpen = (() => {
    if (!etiketVerzoek) return null;
    const product = (producten || []).find((p: any) => Number(p.id) === Number(etiketVerzoek.productId));
    if (!product) return null;
    const batch = etiketVerzoek.batchId != null ? (bat || []).find((b: any) => b.id === etiketVerzoek.batchId) || null : null;
    return {product, batch};
  })();

  return (
    <UndoProvider value={undo}>
    <EtiketBijwerkenProvider value={etiketDienst}>
    <NieuweBatchProvider value={nieuweBatchDienst}>
    <AllergenenOpzoekenProvider value={allergenenDienst}>
    <div className="min-h-screen schil-rail schil-wortel" style={{backgroundColor:'var(--t-bg)'}}>
      {/* Bureau: de rail links is het hoofdmenu (werkruimtes, instellingen). */}
      <Rail
        items={railItems}
        actief={werkruimte}
        pagina={page}
        onKies={kiesVanuitSchil}
        onInstellingen={()=>setPage('instellingen')}
        logo={logoImg('h-9 w-auto max-w-[64px]')}
        badgeAchtergrond={nt.from}
        openAttentie={openAttentie}
        setOpenAttentie={setOpenAttentie}
        onGaNaar={p=>gaNaar(attentieDoel(p))}
        style={railStyle}
      />
      {/* Telefoon: kopbalk (waar je bent) met de pagina's als chips eronder. */}
      {/* Op een detailscherm: de naam van het record en één terugknop, geen
          chips en (hieronder) geen onderbalk. */}
      <Kopbalk
        titel={kopTitel}
        style={kopStyle}
        onTerug={isDetail ? terugVanDetail : page === 'instellingen' ? () => setPage('meer') : undefined}
        logo={logoImg('h-8 w-auto max-w-[44px]')}
      >
        {!schilZonderPaginas && !isDetail && <PaginaNav items={paginaItems} pagina={page} onKies={setPage} variant="chips" />}
      </Kopbalk>
      {/* Bureau: bovenbalk met de naam van de werkruimte en de pagina's als tabs. */}
      <header className="hidden md:block sticky top-0 z-30 bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-5 h-12">
          {/* De werkruimte als gewoon label: het dashboard is de eerste tab
              (Brouwzaal, Overzicht), geen verborgen ingang meer. */}
          <h1 className="text-base font-bold text-gray-900 whitespace-nowrap">
            {schilZonderPaginas ? kopTitel : t(WERKRUIMTE_LABEL_KEYS[werkruimte])}
          </h1>
          {!schilZonderPaginas && <PaginaNav items={paginaItems} pagina={page} onKies={setPage} variant="tabs" cls="flex-1 min-w-0 self-stretch" />}
        </div>
      </header>
      {nuActiefTonen.length > 0 && (
        <div role="status" aria-live="polite" className="bg-gray-50 border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-3 sm:px-4 min-h-[2.5rem] py-1 flex items-center gap-2 overflow-x-auto nav-scroll">
            <span className="text-xs font-semibold text-gray-500 flex-shrink-0">{t('nu_actief')}</span>
            {nuActiefTonen.map(c => {
              const open = navBatchId != null && c.batchId === navBatchId;
              return (
                <span key={c.key} className={`flex items-center flex-shrink-0 rounded-full transition-colors ${c.actie ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'bg-gray-200/70 text-gray-700 hover:bg-gray-200'} ${open ? 'ring-2 ring-[var(--t-accent-edge,var(--t-accent))]' : ''}`}>
                  <button type="button" onClick={c.onOpen} title={t('nu_chip_open_title')}
                    className={`flex items-center gap-1.5 pl-2.5 py-1 min-h-[32px] text-xs whitespace-nowrap ${c.actie ? 'font-semibold pr-1' : 'font-medium pr-2.5'}`}>
                    <span className={`inline-block w-2 h-2 rounded-full ${NU_ACTIEF_DOT[c.soort]} ${c.actie ? 'animate-pulse' : ''}`} aria-hidden="true" />
                    <span>{c.tekst}</span>
                    {c.actie && c.knop && <span className="ml-1 tbtn text-white rounded-full px-2 py-0.5 text-xs font-semibold">{c.knop} ›</span>}
                  </button>
                  {c.actie && c.onSluit && (
                    <button type="button" onClick={c.onSluit} aria-label={t('nu_chip_wegklikken')} title={t('nu_chip_wegklikken')}
                      className="w-8 h-8 mr-0.5 flex items-center justify-center rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100 text-base leading-none">×</button>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}
      {/* De foutgrens begint opnieuw bij elke routewissel, ook binnen een
          pagina: loopt één batch of bestelling vast, dan brengt de terugknop
          je weer bij een werkende lijst. */}
      <PageErrorBoundary page={routeHash}>
      <main key={`${page}-${navNonce}`} className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6 schil-inhoud">
        <LaadFout />
        {/* Dashboard-pad is werkruimte-loos qua route maar toont het dashboard
            van de actieve werkruimte — zo landt de werkruimte-wisselaar (die
            bij een echte wissel naar 'dashboard' springt) altijd op de juiste,
            kleine "dagelijkse takenlijst" voor die pet. */}
        {page==='dashboard' && werkruimte==='productie' && <ProductieDashboard bat={bat} tanks={tanks} av={av} verliesRegistraties={verliesRegistraties} haTankTemps={haTankTemps} tankBewaking={tankBewaking} tankStatussen={tankStatussen} setTankStatussen={setTankStatussen} tankLog={tankReinigingLog} setTankLog={setTankReinigingLog} batchTakenItems={batchTakenItems} batchTakenGroepen={batchTakenGroepen} brouwdagStappen={brouwdagStappen} lots={lots} ing={ing} gistMetingen={gistMetingen} setGistMetingen={setGistMetingen} auditLog={auditLog} setAuditLog={setAuditLog} setPage={setPage} onNieuweBatch={openNieuweBatch} gaNaar={gaNaar} producten={producten} recepten={recepten} carbSessies={carbSessies} metingSignaal={metingSignaal} bi={bi} dryHops={dryHops} haccpVrijgaven={haccpVrijgaven} verkoopVrijgaven={verkoopVrijgaven} afvulSessies={afvulSessies} planningInst={planningInst} log={log} attentie={attentie.productie} gebruiker={whoami?.gebruiker || ''} reinigingsmiddelen={reinigingsmiddelen} haInst={haInst} />}
        {page==='dashboard' && werkruimte==='verkoop' && <VerkoopDashboard verkoopCtx={verkoopCtx} attentie={attentie.verkoop} producten={producten} recepten={recepten} gaNaar={gaNaar} wcCreds={wcCreds} wcImportStatus={wcImportStatus} wcImportInterval={wcImportInterval} wcSyncLog={wcSyncLog} />}
        {page==='dashboard' && werkruimte==='administratie' && <AdministratieDashboard rijen={adminRijen} inkoopFacturen={inkoopFacturen} verkoopFacturen={verkoopFacturen} klanten={klanten} breweryDetails={breweryDetails} gaNaarDoel={gaNaar} />}
        {page==='ingredienten' && <IngredientenPage inkoopBestellingen={inkoopBestellingen} setInkoopBestellingen={setInkoopBestellingen} afvulVerwachtingen={afvulVerwachtingen} whoami={whoami} ing={ing} setIng={setIng} lots={lots} setLots={setLots} verpakkingen={verpakkingen} setVerpakkingen={setVerpakkingen} onderdelen={onderdelen} setOnderdelen={setOnderdelen} log={log} setLog={setLog} bi={bi} bat={bat} inkoopFacturen={inkoopFacturen} setInkoopFacturen={setInkoopFacturen} claudeCreds={claudeCreds} ingTypes={ingTypes} ingTypeBtw={ingTypeBtw} kostenSoorten={kostenSoorten} bfCreds={bfCreds} auditLog={auditLog} setAuditLog={setAuditLog} btwInst={btwInst} btwAangiftes={btwAangiftes} bankKoppelingen={bankKoppelingen} scanCorrecties={scanCorrecties} setScanCorrecties={setScanCorrecties} setJournaal={setJournaal} navDoel={doelVoor('ingredienten')} onNavDoelConsumed={wisNavDoel} />}
        {page==='recepten' && <ReceptenPage ing={ing} lots={lots} bat={bat} producten={producten} setProducten={setProducten} av={av} afvulSessies={afvulSessies} uit={uit} verplaatsingen={verplaatsingen} afboekingen={afboekingen} locaties={locaties} bestellingen={bestellingen} bestellingPicks={bestellingPicks} productArtikelen={productArtikelen} artikelen={artikelen} verliesRegistraties={verliesRegistraties} inkoopFacturen={inkoopFacturen} verpakkingen={verpakkingen} onderdelen={onderdelen} accijnsInst={accijnsInst} bfCreds={bfCreds} recepten={recepten} setRecepten={setRecepten} verborgen={verborgen} setVerborgen={setVerborgen} gearchiveerdeTags={gearchiveerdeTags} setGearchiveerdeTags={setGearchiveerdeTags} tagVolgorde={tagVolgorde} setPage={setPage} onNieuweBatch={openNieuweBatch} auditLog={auditLog} setAuditLog={setAuditLog} recordId={recordId} onOpenRecord={openRecord('recepten')} gaNaar={gaNaar} />}
        {page==='producten' && <ProductenPage verseWinkelvoorraad={verseWinkelvoorraad} producten={producten} setProducten={setProducten} ing={ing} productArtikelen={productArtikelen} setProductArtikelen={setProductArtikelen} bat={bat} setBat={setBat} recepten={recepten} verpakkingen={verpakkingen} onderdelen={onderdelen} av={av} setAv={setAv} uit={uit} bi={bi} lots={lots} acc={acc} setAcc={setAcc} accijnsAangiftes={accijnsAangiftes} bestellingen={bestellingen} verkoopFacturen={verkoopFacturen} artikelen={artikelen} accijnsInst={accijnsInst} setPage={setPage} bestellingPicks={bestellingPicks} afboekingen={afboekingen} setAfboekingen={setAfboekingen} log={log} setLog={setLog} gnCodes={gnCodes} wcCreds={wcCreds} setWcCreds={wcCredsSchrijfbaar ? setWcCreds : undefined} wcSyncLog={wcSyncLog} setWcSyncLog={setWcSyncLog} auditLog={auditLog} setAuditLog={setAuditLog} locaties={locaties} verplaatsingen={verplaatsingen} setVerplaatsingen={setVerplaatsingen} btwInst={btwInst} btwTarieven={btwTarieven} merchArtikelen={merchArtikelen} receptenVerborgen={verborgen} receptenGearchiveerdeTags={gearchiveerdeTags} recordId={recordId} onOpenRecord={openRecord('producten')} gaNaar={gaNaar} onNieuweBatch={openNieuweBatch} verkoopCtx={verkoopCtx} inkoopFacturen={inkoopFacturen} />}
        {/* Batches: de lijst (Lopend · Gesloten · Agenda), of — met een batch in
            de route — de batch als eigen pagina. */}
        {page==='batches' && (navBatchId != null
          ? <BatchFlowPage {...batchFlowProps} />
          : <BatchesPage {...batchFlowProps} stand={batchesStand} onStand={kiesBatchesStand} />)}
        {page==='tool_phcorrectie' && <GereedschapPage tool="ph" />}
        {page==='tool_waterprofiel' && <GereedschapPage tool="water" waterProfielen={waterProfielen} setWaterProfielen={setWaterProfielen} waterDoelprofielen={waterDoelprofielen} setWaterDoelprofielen={setWaterDoelprofielen} claudeCreds={claudeCreds} />}
        {page==='bestellingen' && <BestellingenPage importeerWc={importeerWcNu} bat={bat} av={av} afvulSessies={afvulSessies} uit={uit} setUit={setUit} acc={acc} setAcc={setAcc} artikelen={artikelen} verpakkingen={verpakkingen} bestellingen={bestellingen} setBestellingen={setBestellingen} bestellingPicks={bestellingPicks} setBestellingPicks={setBestellingPicks} verkoopFacturen={verkoopFacturen} setVerkoopFacturen={setVerkoopFacturen} wcCreds={wcCreds} accijnsInst={accijnsInst} breweryDetails={breweryDetails} appName={appName} logo={logo} factuurCounter={factuurCounter} setFactuurCounter={setFactuurCounter} log={log} setLog={setLog} factuurLogo={factuurLogo} recordId={recordId} onOpenRecord={openRecord('bestellingen')} gaNaar={gaNaar} verliesRegistraties={verliesRegistraties} conditionerenDagen={planningInst?.conditioneren_dagen} recepten={recepten} klanten={klanten} setKlanten={setKlanten} auditLog={auditLog} setAuditLog={setAuditLog} producten={producten} productArtikelen={productArtikelen} locaties={locaties} verplaatsingen={verplaatsingen} setVerplaatsingen={setVerplaatsingen} accijnsAangiftes={accijnsAangiftes} afboekingen={afboekingen} smtpCreds={smtpCreds} mollieCreds={mollieCreds} mailTemplates={mailTemplates} btwTarieven={btwTarieven} btwInst={btwInst} btwAangiftes={btwAangiftes} bankKoppelingen={bankKoppelingen} setJournaal={setJournaal} merchArtikelen={merchArtikelen} setMerchArtikelen={setMerchArtikelen} merchVoorraadLog={merchVoorraadLog} setMerchVoorraadLog={setMerchVoorraadLog} navDoel={doelVoor('bestellingen')} onNavDoelConsumed={wisNavDoel} verkoopCtx={verkoopCtx} onVoorraadGewijzigd={voorraadNaarWebshop} />}
        {page==='kassa' && <KassaPage bat={bat} av={av} uit={uit} setUit={setUit} acc={acc} setAcc={setAcc} artikelen={artikelen} verpakkingen={verpakkingen} producten={producten} productArtikelen={productArtikelen} bestellingen={bestellingen} setBestellingen={setBestellingen} bestellingPicks={bestellingPicks} setBestellingPicks={setBestellingPicks} verkoopFacturen={verkoopFacturen} setVerkoopFacturen={setVerkoopFacturen} accijnsInst={accijnsInst} breweryDetails={breweryDetails} appName={appName} factuurLogo={factuurLogo} factuurCounter={factuurCounter} setFactuurCounter={setFactuurCounter} log={log} setLog={setLog} klanten={klanten} setKlanten={setKlanten} locaties={locaties} verplaatsingen={verplaatsingen} setVerplaatsingen={setVerplaatsingen} afboekingen={afboekingen} accijnsAangiftes={accijnsAangiftes} auditLog={auditLog} setAuditLog={setAuditLog} setJournaal={setJournaal} btwInst={btwInst} btwTarieven={btwTarieven} merchArtikelen={merchArtikelen} setMerchArtikelen={setMerchArtikelen} merchVoorraadLog={merchVoorraadLog} setMerchVoorraadLog={setMerchVoorraadLog} gaNaar={gaNaar} onVoorraadGewijzigd={voorraadNaarWebshop} />}
        {page==='klanten' && <KlantenPage klanten={klanten} setKlanten={setKlanten} bestellingen={bestellingen} setBestellingen={setBestellingen} verkoopFacturen={verkoopFacturen} breweryDetails={breweryDetails} smtpCreds={smtpCreds} factuurLogo={factuurLogo} logo={logo} appName={appName} setPage={setPage} gaNaar={gaNaar} auditLog={auditLog} setAuditLog={setAuditLog} navDoel={doelVoor('klanten')} onNavDoelConsumed={wisNavDoel} />}
        {page==='statiegeld' && <StatiegeldPage verpakkingen={verpakkingen} setVerpakkingen={setVerpakkingen} verkoopFacturen={verkoopFacturen} setVerkoopFacturen={setVerkoopFacturen} factuurCounter={factuurCounter} setFactuurCounter={setFactuurCounter} bankKoppelingen={bankKoppelingen} bestellingen={bestellingen} auditLog={auditLog} setAuditLog={setAuditLog} setJournaal={setJournaal} />}
        {page==='voorraad' && <VoorraadPage bat={bat} av={av} uit={uit} acc={acc} setAcc={setAcc} bi={bi} lots={lots} setLots={setLots} ing={ing} log={log} setLog={setLog} producten={producten} locaties={locaties} setLocaties={setLocaties} verplaatsingen={verplaatsingen} setVerplaatsingen={setVerplaatsingen} afboekingen={afboekingen} setAfboekingen={setAfboekingen} accijnsInst={accijnsInst} accijnsAangiftes={accijnsAangiftes} verliezen={verliesRegistraties} bestellingen={bestellingen} bestellingPicks={bestellingPicks} inventarisaties={inventarisaties} setInventarisaties={setInventarisaties} auditLog={auditLog} setAuditLog={setAuditLog} navDoel={doelVoor('voorraad')} onNavDoelConsumed={wisNavDoel} />}
        {page==='haccp' && <HACCPPage ing={ing} setIng={setIng} lots={lots} bat={bat} bi={bi} av={av} uit={uit} tanks={tanks} tankStatussen={tankStatussen} tankLog={tankReinigingLog} schoonmaakTaken={haccpSchoonmaakTaken} setSchoonmaakTaken={setHaccpSchoonmaakTaken} schoonmaakLog={haccpSchoonmaakLog} setSchoonmaakLog={setHaccpSchoonmaakLog} capa={haccpCapa} setCapa={setHaccpCapa} waterkwaliteit={haccpWaterkwaliteit} setWaterkwaliteit={setHaccpWaterkwaliteit} ongedierte={haccpOngedierte} setOngedierte={setHaccpOngedierte} opleidingen={haccpOpleidingen} setOpleidingen={setHaccpOpleidingen} producten={producten} setProducten={setProducten} setBat={setBat} vrijgaven={haccpVrijgaven} sessies={afvulSessies} sluitcontroles={haccpSluitcontroles} etiketcontroles={haccpEtiketcontroles} verkoopVrijgaven={verkoopVrijgaven} incidenten={haccpIncidenten} gaNaar={gaNaar} reinigingsmiddelen={reinigingsmiddelen} meetmiddelen={haccpMeetmiddelen} setMeetmiddelen={setHaccpMeetmiddelen} setReinigingsmiddelen={rolMagKey(whoami?.rol, 'reinigingsmiddelen') ? setReinigingsmiddelen : undefined} haInst={haInst} afwijkingen={haccpAfwijkingen} traceOefeningen={haccpTraceOefeningen} setTraceOefeningen={setHaccpTraceOefeningen} whoami={whoami} afboekingen={afboekingen} klanten={klanten} bestellingen={bestellingen} bestellingPicks={bestellingPicks} haccpInst={haccpInst} breweryDetails={breweryDetails} auditLog={auditLog} setAuditLog={setAuditLog} navDoel={doelVoor('haccp')} onNavDoelConsumed={wisNavDoel} />}
        {(page==='facturen' || page==='bank' || page==='aangiftes' || page==='rapporten') && <AdministratiePage sectie={page} navDoel={doelVoor(page)} onNavDoelConsumed={wisNavDoel} gaNaarDoel={gaNaar} whoami={whoami} bankTransacties={bankTransacties} setBankTransacties={setBankTransacties} bankAfschriften={bankAfschriften} setBankAfschriften={setBankAfschriften} refreshBankTransacties={refreshBankTransacties} refreshBankAfschriften={refreshBankAfschriften} refreshBankKoppelingen={refreshBankKoppelingen} refreshBankSaldi={refreshBankSaldi} wcCreds={wcCreds} inkoopFacturen={inkoopFacturen} setInkoopFacturen={setInkoopFacturen} ing={ing} setIng={setIng} lots={lots} setLots={setLots} onderdelen={onderdelen} setOnderdelen={setOnderdelen} verpakkingen={verpakkingen} log={log} setLog={setLog} btwInst={btwInst} claudeCreds={claudeCreds} ingTypes={ingTypes} ingTypeBtw={ingTypeBtw} verkoopFacturen={verkoopFacturen} setVerkoopFacturen={setVerkoopFacturen} bestellingen={bestellingen} setBestellingen={setBestellingen} setPage={setPage} bat={bat} acc={acc} setAcc={setAcc} breweryDetails={breweryDetails} factuurLogo={factuurLogo} klanten={klanten} setKlanten={setKlanten} factuurCounter={factuurCounter} setFactuurCounter={setFactuurCounter} artikelen={artikelen} bankKoppelingen={bankKoppelingen} setBankKoppelingen={setBankKoppelingen} kapitaalBoekingen={kapitaalBoekingen} setKapitaalBoekingen={setKapitaalBoekingen} kasBoekingen={kasBoekingen} setKasBoekingen={setKasBoekingen} setInkoopBestellingen={setInkoopBestellingen} bestellingPicks={bestellingPicks} locaties={locaties} setAfboekingen={setAfboekingen} altRekeningen={altRekeningen} setAltRekeningen={setAltRekeningen} accijnsAangiftes={accijnsAangiftes} setAccijnsAangiftes={setAccijnsAangiftes} btwAangiftes={btwAangiftes} setBtwAangiftes={setBtwAangiftes} av={av} uit={uit} afboekingen={afboekingen} bi={bi} accijnsInst={accijnsInst} auditLog={auditLog} setAuditLog={setAuditLog} kostenSoorten={kostenSoorten} smtpCreds={smtpCreds} mollieCreds={mollieCreds} appName={appName} logo={logo} mailTemplates={mailTemplates} scanCorrecties={scanCorrecties} setScanCorrecties={setScanCorrecties} journaal={journaal} setJournaal={setJournaal} bankSaldi={bankSaldi} setBankSaldi={setBankSaldi} jaarafsluitingen={jaarafsluitingen} setJaarafsluitingen={setJaarafsluitingen} merchArtikelen={merchArtikelen} setMerchArtikelen={setMerchArtikelen} merchVoorraadLog={merchVoorraadLog} setMerchVoorraadLog={setMerchVoorraadLog} inkoopInbox={inkoopInbox} setInkoopInbox={setInkoopInbox} refreshInkoopInbox={refreshInkoopInbox} imapCreds={imapCreds} onNaarPostvakInstellingen={() => gaNaar({pagina: 'instellingen', tab: 'koppelingen', filter: 'postvak'})} />}
        {page==='instellingen' && <InstellingenPage setIng={setIng} haccpSchoonmaakTaken={haccpSchoonmaakTaken} accijnsInst={accijnsInst} setAccijnsInst={setAccijnsInst} log={log} setLog={setLog} doExport={doExport} doImport={doImport} importRef={importRef} logo={logo} setLogo={setLogo} appName={appName} setAppName={setAppName} bfCreds={bfCreds} setBfCreds={setBfCreds} tanks={tanks} setTanks={setTanks} batchTakenItems={batchTakenItems} setBatchTakenItems={setBatchTakenItems} batchTakenGroepen={batchTakenGroepen} setBatchTakenGroepen={setBatchTakenGroepen} wcCreds={wcCreds} setWcCreds={setWcCreds} wcSyncLog={wcSyncLog} setWcSyncLog={setWcSyncLog} wcImportStatus={wcImportStatus} lang={lang} setLang={setLang} navTheme={navTheme} setNavTheme={setNavTheme} btwInst={btwInst} setBtwInst={setBtwInst} btwTarieven={btwTarieven} setBtwTarieven={setBtwTarieven} inkoopFacturen={inkoopFacturen} verkoopFacturen={verkoopFacturen} claudeCreds={claudeCreds} setClaudeCreds={setClaudeCreds} smtpCreds={smtpCreds} setSmtpCreds={setSmtpCreds} mollieCreds={mollieCreds} setMollieCreds={setMollieCreds} ingTypes={ingTypes} setIngTypes={setIngTypes} ingTypeBtw={ingTypeBtw} setIngTypeBtw={setIngTypeBtw} ing={ing} bat={bat} acc={acc} accijnsAangiftes={accijnsAangiftes} breweryDetails={breweryDetails} setBreweryDetails={setBreweryDetails} altRekeningen={altRekeningen} setAltRekeningen={setAltRekeningen} bankKoppelingen={bankKoppelingen} factuurLogo={factuurLogo} setFactuurLogo={setFactuurLogo} haInst={haInst} setHaInst={setHaInst} notificatieInst={notificatieInst} setNotificatieInst={setNotificatieInst} coldcrashInst={coldcrashInst} setColdcrashInst={setColdcrashInst} planningInst={planningInst} setPlanningInst={setPlanningInst} websiteTelemetrie={websiteTelemetrie} setWebsiteTelemetrie={setWebsiteTelemetrie} websiteBrouwlog={websiteBrouwlog} setWebsiteBrouwlog={setWebsiteBrouwlog} brouwprocesInst={brouwprocesInst} setBrouwprocesInst={setBrouwprocesInst} haccpInst={haccpInst} setHaccpInst={setHaccpInst} auditLog={auditLog} setAuditLog={setAuditLog} kostenSoorten={kostenSoorten} setKostenSoorten={setKostenSoorten} gnCodes={gnCodes} setGnCodes={setGnCodes} mailTemplates={mailTemplates} setMailTemplates={setMailTemplates} gebruikersRollen={gebruikersRollen} setGebruikersRollen={setGebruikersRollen} loginInst={loginInst} setLoginInst={setLoginInst} resetApp={resetApp} integriteitData={{ingredienten: ing, lots, batches: bat, batch_ingredienten: bi, afvullingen: av, uitleveringen: uit, accijns: acc, bestellingen, bestelling_picks: bestellingPicks, verkoop_facturen: verkoopFacturen, afboekingen, klanten, producten, product_artikelen: productArtikelen, locaties, verplaatsingen, verpakkingen}} integriteitSetters={{lots: setLots, batches: setBat, afvullingen: setAv, product_artikelen: setProductArtikelen}} imapCreds={imapCreds} setImapCreds={setImapCreds} navDoel={doelVoor('instellingen')} onNavDoelConsumed={wisNavDoel} recepten={recepten} afvullingen={av}
          naAankoop={{inst: naAankoopMails, setInst: setNaAankoopMails, afmeldingen: mailAfmeldingen, setAfmeldingen: setMailAfmeldingen,
            bestellingen, klanten, refs: {producten, productArtikelen, artikelen, merchArtikelen}}} />}
        {page==='meer' && <MeerPage whoami={whoami} appName={appName} onInstellingen={()=>setPage('instellingen')} />}
      </main>
      </PageErrorBoundary>
      {/* Telefoon: de onderbalk is het hoofdmenu; op een detailscherm (batch
          als eigen pagina) verdwijnt hij, die heeft zijn eigen actiebalk. */}
      {!isDetail && (
        <Onderbalk
          items={onderbalkItems}
          actief={werkruimte}
          pagina={page}
          onKies={kiesVanuitSchil}
          onBadge={w => setOpenAttentie(w)}
          onActie={openMeting}
          actieLabel={t('nav_meten')}
          onMeer={()=>setPage('meer')}
        />
      )}
      {/* Telefoon: de lijst achter de badge in de onderbalk. Op het bureau
          opent dezelfde state de uitklap bij de rail (AttentieBadge). */}
      {openAttentie && isMobielScherm && (
        <AttentieSheet
          titel={t(WERKRUIMTE_LABEL_KEYS[openAttentie])}
          posten={attentie[openAttentie]}
          onSluit={() => setOpenAttentie(null)}
          onGaNaar={p => gaNaar(attentieDoel(p))}
        />
      )}
      {nieuweBatch && (
        <NieuweBatchBlad
          key={nieuweBatchNr}
          verzoek={nieuweBatch}
          verborgen={!!etiketOpen || !!allergenenVerzoek}
          bat={bat} setBat={setBat} setBi={setBi} ing={ing} lots={lots}
          recepten={recepten} receptenVerborgen={verborgen} receptenGearchiveerdeTags={gearchiveerdeTags}
          producten={producten} setProducten={setProducten} productArtikelen={productArtikelen}
          tanks={tanks} tankStatussen={tankStatussen} conditionerenDagen={planningInst?.conditioneren_dagen}
          haccpInst={haccpInst} verkoopCtx={verkoopCtx}
          setLog={setLog} auditLog={auditLog} setAuditLog={setAuditLog}
          onGepland={id => { setNieuweBatch(null); gaNaar({ pagina: 'batches', id }); }}
          onSluit={() => setNieuweBatch(null)}
          onEtiketBijwerken={productId => setEtiketVerzoek({ productId })}
        />
      )}
      {etiketOpen && (
        <EtiketBijwerken
          key={`${etiketOpen.product.id}-${etiketVerzoek?.stap || 'etiket'}`}
          product={etiketOpen.product}
          batch={etiketOpen.batch}
          stap={etiketVerzoek?.stap}
          data={etiketData}
          verborgen={!!allergenenVerzoek}
          setProducten={setProducten}
          auditLog={auditLog}
          setAuditLog={setAuditLog}
          webshop={etiketWebshopAan ? {
            setProductArtikelen,
            onLog: (soort, msg, details) => setWcSyncLog((prev: any[]) => [{
              id: Date.now(), ts: new Date().toISOString(), type: soort, msg, details: details || '',
              product_id: Number(etiketOpen.product.id),
            }, ...(prev || [])].slice(0, 100)),
          } : null}
          onSluit={() => setEtiketVerzoek(null)}
        />
      )}
      {allergenenVerzoek && (
        <AllergenenOpzoeken
          ingredientIds={allergenenVerzoek}
          ingredienten={ing}
          setIng={setIng}
          heeftSleutel={!!claudeCreds?.apiKey && claudeCreds?.enabled !== false}
          auditLog={auditLog}
          setAuditLog={setAuditLog}
          onSluit={() => setAllergenenVerzoek(null)}
        />
      )}
      {legeFacturenVraag && legeFacturenVraag.length > 0 && (
        <Modal title={t('lege_facturen_titel')} onClose={() => setLegeFacturenVraag(null)}>
          <p className="text-sm text-gray-700 mb-4">
            {t('confirm_lege_facturen_opruimen').replace('{n}', String(legeFacturenVraag.length))}
          </p>
          <div className="flex justify-end gap-2">
            <Btn v="secondary" onClick={() => setLegeFacturenVraag(null)}>{t('lege_facturen_laten')}</Btn>
            <Btn v="danger" onClick={() => ruimLegeFacturenOp(legeFacturenVraag)}>{t('lege_facturen_opruimen')}</Btn>
          </div>
        </Modal>
      )}
      {importBestand && (
        <Modal title={t('backup_terugzetten_titel')} onClose={() => { setImportBestand(null); setImportFout(''); }}>
          <p className="text-sm text-gray-700">{t('err_confirm_backup_import')}</p>
          <p className="text-sm text-gray-500 mt-1 break-words min-w-0">{importBestand.name}</p>
          {importFout && <p role="alert" className="text-sm text-red-600 mt-3">{importFout}</p>}
          <div className="flex justify-end gap-2 mt-4">
            <Btn v="secondary" onClick={() => { setImportBestand(null); setImportFout(''); }}>{t('btn_cancel')}</Btn>
            <Btn v="danger" onClick={() => zetBackupTerug(importBestand)}>{t('backup_terugzetten_knop')}</Btn>
          </div>
        </Modal>
      )}
      <AppMelding />
      <UndoBar undo={undo} />
    </div>
    </AllergenenOpzoekenProvider>
    </NieuweBatchProvider>
    </EtiketBijwerkenProvider>
    </UndoProvider>
  );
}

export default App

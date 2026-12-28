import type { WcVelden, WcMetaWaarde } from '../utils/wcProduct'
import type { BierRegel } from '../utils/bierinfo'

export type Allergeen = 'gluten' | 'gerst' | 'tarwe' | 'rogge' | 'haver' |
  'lactose' | 'soja' | 'noten' | 'sulfiet' | 'overig'

export interface Ingredient {
  id: number
  naam: string
  type: string
  fabrikant?: string
  beschikbaar?: boolean
  brewfather_id?: string
  brewfather_cat?: string
  bf_props?: Record<string, any>
  // Allergenen van dit ingrediënt. Ontbrekend = nog niet beoordeeld; een lege
  // lijst = gecontroleerd, bevat geen allergenen.
  allergenen?: Allergeen[]
  // Hoe die beoordeling tot stand kwam (utils/allergeenOpzoeken.ts): `regel` =
  // vaste brouwkennis (mout = gerst), `claude` = voorgesteld door Claude,
  // `handmatig` = in de allergenenmatrix aangevinkt. Altijd door iemand
  // overgenomen; wie en wanneer staat in het auditlogboek.
  allergenen_bron?: 'regel' | 'claude' | 'handmatig'
  // Waarom: de regel of de toelichting van Claude (in de taal van dat moment).
  allergenen_toelichting?: string
  // Het model dat het voorstel deed (alleen bij `claude`).
  allergenen_model?: string
  // HACCP: markeert dit ingrediënt als toevoeging ná de afdodingsstap. Stuurt
  // de risicoklasse van de batch (CCP 1) en de THT. Leeg = valt terug op de
  // default van het ingrediënttype uit HaccpInst.
  haccp_toevoeging?: ToevoegingSoort
}

export interface Lot {
  id: number
  ingredient_id: number
  // Het lotnummer van de leverancier — de ingang van "één stap terug"
  // (Verordening (EG) 178/2002 art. 18). Historisch bestaan beide
  // schrijfwijzen: de inkoopflow schrijft `lotnummer`, oudere/geïmporteerde
  // records `lotnr`. Lees altijd via `lotNummer()` uit `utils/trace.ts`.
  lotnummer?: string
  lotnr?: string
  hoeveelheid: number
  eenheid: string
  // Idem: de inkoopflow schrijft `aankoop_datum`, oudere records `aankoopdatum`.
  aankoop_datum?: string
  aankoopdatum?: string
  houdbaarheid?: string
  leverancier?: string
  factuur_nummer?: string
  prijs_per_eenheid?: number
  beschikbaar?: boolean
  gn_code?: string
  created_at?: string
  // Brouwkundige eigenschappen specifiek voor deze charge (alpha%, EBC, yield,
  // attenuation, …). Leeg/ontbrekend → fallback naar Ingredient.bf_props.
  bf_props?: Record<string, any>
}

export interface Batch {
  id: number
  naam: string
  biernaam?: string
  batch_nummer?: string
  stijl?: string
  status: string
  liter_vergist?: number
  OG?: number
  FG?: number
  ABV?: number
  // Verwachte (recept-/Brewfather-)waarden — placeholder totdat de echte
  // meetwaarde in OG/FG/ABV wordt ingevuld (zie batch_verwacht_gravity-migratie).
  verwacht_og?: number | string
  verwacht_fg?: number | string
  verwacht_abv?: number | string
  tank?: string
  tank_dagen?: number | string     // geplande tank-bezetting in dagen
  datum?: string
  notities?: string
  electra_kosten?: number | string
  water_kosten?: number | string
  schoonmaak_kosten?: number | string
  overige_kosten?: number | string
  brewfather_id?: string
  brewfather_batch_nummer?: string
  brouwzaal_eff?: number | string
  maisch_eff?: number | string
  maisch_ph?: number | string
  kook_ph?: number | string        // boil pH (na/tijdens koken)
  product_ph?: number | string
  kleur?: number | string
  kooktijd?: number | string
  kook_volume?: number | string
  vergistingsprofiel?: VergistingsStap[]
  maischprofiel?: MaischStap[]
  // Huidige stap in het vergistingsprofiel (0-indexed) en wanneer die stap
  // is gestart. Samen bepalen ze "dagen verstreken" en "dagen resterend" op
  // het Dashboard, en worden ze door de Volgende-stap-knop bijgehouden.
  vergisting_stap_idx?: number
  vergisting_stap_start?: string  // ISO timestamp
  // Dedup-ijkpunt voor de 'stap gereed'-melding: het `vergisting_stap_start`
  // waarvoor de server-tick al een push stuurde. Verschilt dit van de huidige
  // stap-start, dan mag opnieuw gemeld worden (nieuwe stap doorgeschakeld).
  vergisting_stap_gemeld_start?: string  // ISO timestamp
  // Cold-crash metadata: timestamp van start + gebruikte target en ramp.
  // `cold_crash_laatste_stap` wordt door de backend-loop opgehoogd elk uur
  // dat er een stap naar beneden is gezet, totdat het target is bereikt.
  cold_crash_datum?: string            // ISO timestamp — start
  cold_crash_target?: number           // °C — doeltemperatuur
  cold_crash_ramp?: number             // °C per uur
  cold_crash_laatste_stap?: string     // ISO timestamp — ijkpunt voor volgende stap
  log?: BatchLogEntry[]
  platogehalte?: number | string
  gn_code?: string
  // Primair product van de batch (biernaam/etiket). Blijft leidend voor
  // biernaam-prefill, planning-recept en voorraadnamen.
  product_id?: number
  // Extra producten waaraan deze batch óók gekoppeld is, náást product_id.
  // Eén brouwsel kan over meerdere producten verdeeld worden (bijv. wanneer een
  // deel van de afvulling naar een ander etiket wordt ge-rebrand). Voor de
  // kostprijs telt het afgevulde volume per product — deze koppeling bepaalt
  // alleen onder welke producten de batch zichtbaar/geteld wordt.
  product_ids?: number[]
  created_at?: string
  tank_historie?: TankHistorieEntry[]
  hygiene_checks?: Record<number, boolean>     // @deprecated: gemigreerd naar taken_checks
  brouwdag_checks?: Record<number, boolean>    // @deprecated: gemigreerd naar taken_checks
  botteldag_checks?: Record<number, boolean>   // @deprecated: gemigreerd naar taken_checks
  taken_checks?: Record<number, boolean>       // Unified batch-takensysteem (check-type items)
  allergeen_notities?: string
  // HACCP: handmatige correctie op de automatisch afgeleide risicoklasse.
  // Altijd met motivatie — de afleiding uit de ingrediënten is leidend. CCP 1
  // gebruikt de klasse niet meer (sinds 1.13.49 één regel voor elk bier).
  risico_override?: RisicoKlasse
  risico_override_reden?: string
  // CCP 1: eind-SG van de forceertest (het monster dat op de brouwdag warm is
  // weggezet) en wanneer die is afgelezen ('JJJJ-MM-DDTUU:MM'). Leeg = nog
  // niet gemeten. Eigen velden: Brewfather-sync en recept raken ze niet aan.
  ff_sg?: number | ''
  ff_op?: string
  // Id van het recept waarvan deze batch is aangemaakt. Wordt gezet bij het
  // klikken op "Brouwen" in de Recepten-pagina en blijft staan zodat een
  // geplande batch later via "Sync recept" opnieuw kan worden bijgewerkt.
  recept_id?: string
  // De gekozen Brewfather-versie van dat recept (`<parent>__v<n>`), als er bij
  // het plannen een oudere versie is gekozen. `recept_id` blijft altijd het
  // hoofdrecept, zodat alle lezers van `recept_id` blijven werken.
  recept_versie_id?: string
  // ABV vastgezet voor accijns, THT-klasse en etiket ("ABV vastzetten" in
  // Conditioneren). Een vastgezette ABV overschrijft de Brewfather-sync nooit.
  abv_definitief?: boolean
  // Waar `ABV` vandaan komt (zie `utils/etiket.ts`): berekend uit OG/FG,
  // ingevoerd (labwaarde), Brewfather of het recept (verwacht).
  abv_bron?: 'berekend' | 'lab' | 'brewfather' | 'recept' | 'handmatig'
  // ── Brouwdag-velden (uitgebreide log-registratie) ───────────────────────────
  brouwdag_voltooid?: boolean
  pre_boil_sg?: number | string
  pre_boil_volume_l?: number | string
  kook_volume_start_l?: number | string
  kook_volume_eind_l?: number | string
  gist_volume_l?: number | string                       // wort dat richting gisttank ging
  mash_efficiency_pct?: number | string                 // berekend uit pre-boil SG + volume
  brouwzaal_efficiency_pct?: number | string            // berekend uit OG + gist-volume
  kook_verdamping_pct?: number | string                 // (pre−post)/pre / uur
  ibu_berekend?: number | string                        // uit hop-addities (Tinseth)
  gist_attenuation_pct?: number | string                // gemiddelde uit gistprofiel of recept
  // Hoe de batch bij het plannen naar zijn tank is omgerekend (utils/receptSchalen.ts)
  brouwplan?: BrouwPlan
}

// ── Brouwdag-stappen ─────────────────────────────────────────────────────────
// Eén stap in de brouwdag-wizard. `fase` groepeert stappen logisch
// ('water'|'maisch'|'lauter'|'koken'|'whirlpool'|'koelen'|'og'); `volgorde`
// bepaalt de volgorde binnen de fase. `doel`/`gemeten` zijn vrije strings zodat
// per stap verschillende eenheden mogelijk zijn (°C, min, SG, L). `voltooid` =
// true markeert de stap als afgerond.
export type BrouwdagFase = 'water' | 'maisch' | 'lauter' | 'koken' | 'whirlpool' | 'koelen' | 'og'

export interface BrouwdagStap {
  id: number
  batch_id: number
  fase: BrouwdagFase
  volgorde: number
  label: string                      // vrije omschrijving van de stap
  // Optionele koppeling aan een batch_ingredient (hop-additie). Wanneer
  // gezet wordt het label tijdens render dynamisch opgebouwd uit
  // batch_ingredienten zodat tijdstip/naam-wijzigingen meteen doorwerken.
  batch_ingredient_id?: number
  doel?: string                      // verwachte waarde (uit recept)
  doel_eenheid?: string              // °C, min, SG, L
  gemeten?: string                   // werkelijke waarde
  gemeten_eenheid?: string
  voltooid?: boolean
  voltooid_op?: string               // ISO timestamp
  opmerking?: string
  created_at?: string
}

// ── Water-additie / mineralen ────────────────────────────────────────────────
// Hoeveelheid + samenstelling van het brouwwater per fase. `mineralen` is een
// vrij object {CaCl2: 5, gips: 3, ...} in gram per liter of totaal — UI legt
// het uit. pH/EC zijn optioneel.
export interface WaterAdditie {
  id: number
  batch_id: number
  fase: 'maisch' | 'spoel' | 'overig'
  volume_l?: number | string
  ph?: number | string
  ec?: number | string               // mS/cm
  mineralen?: Record<string, number | string>
  opmerking?: string
  created_at?: string
}

// ── Hop-additie (tijdens koken) ──────────────────────────────────────────────
// Hopgift gekoppeld aan een batch_ingredient (zelfde hop kan meerdere keren
// toegevoegd worden). `tijdstip_min` = minuten vóór einde koken (60 = bij
// start koken, 0 = flame-out). `alpha_pct` overruled de ingredient-default.
export interface HopAdditie {
  id: number
  batch_id: number
  batch_ingredient_id?: number       // optionele koppeling
  ingredient_naam: string
  tijdstip_min: number | string      // min vóór einde koken
  gram: number | string
  alpha_pct?: number | string
  opmerking?: string
  created_at?: string
}

// ── Dry-hop / fermentatie-additie ────────────────────────────────────────────
// Gift tijdens vergisting/conditioneren. `contact_dagen` is gepland aantal
// dagen; `verwijder_datum` wordt automatisch gevuld bij toevoegen of handmatig
// aangepast wanneer de gebruiker de hop daadwerkelijk verwijdert.
export interface DryHop {
  id: number
  batch_id: number
  ingredient_naam: string
  ingredient_id?: number
  datum: string                      // YYYY-MM-DD
  gram: number | string
  contact_dagen?: number | string
  verwijder_datum?: string
  verwijderd?: boolean
  opmerking?: string
  created_at?: string
}

// ── Koel-log ─────────────────────────────────────────────────────────────────
// Registratie van wort-koeling na koken. `methode` is platenwisselaar /
// dompelkoeler / counterflow / overige. Geeft inzicht in koel-snelheid.
export interface KoelLog {
  id: number
  batch_id: number
  datum: string                      // YYYY-MM-DD
  start_temp?: number | string       // °C
  eind_temp?: number | string        // °C
  duur_min?: number | string         // minuten
  methode?: 'plate' | 'dompel' | 'counterflow' | 'overig'
  opmerking?: string
  created_at?: string
}

// Vrije, handmatige notitie bij een batch. Eenvoudig logje dat los staat van
// de automatische batch-log (voorraad_log) en op elk batch-tabblad zichtbaar is.
export interface BatchNotitie {
  id: number
  batch_id: number
  ts: string        // ISO-timestamp van aanmaak
  tekst: string
}

export interface TankHistorieEntry {
  tank: string
  from: string     // ISO-datum waarop het bier in deze tank kwam
  to?: string      // ISO-datum waarop het bier uit deze tank ging (undefined = huidige tank)
  status?: string  // Batch-status bij het begin van deze periode
}

export interface BatchLogEntry {
  datum: string
  type: string
  omschrijving: string
  hoeveelheid?: number | string
}

export interface BatchIngredient {
  id: number
  batch_id: number
  ingredient_naam: string
  ingredient_type: string
  hoeveelheid: number | string
  eenheid: string
  ingredient_id?: number | null
  lot_id?: string | number
  kosten?: number | string
  afboeken?: boolean
  // Deze regel is van het lot afgeboekt (voorraad verlaagd). Na afboeken staat
  // de regel vast: hij verandert niet meer mee met het recept.
  afgeboekt?: boolean
  // Brouwkundige eigenschappen voor calculaties (uit Brewfather of handmatig):
  // mout: extract_pct (yield in %, default 80); hop: alpha_pct + tijdstip_min
  // (minuten vóór einde koken voor boil, dagen voor dry-hop) + gebruik
  // ('boil'|'whirlpool'|'dry hop'|'mash'). Voor whirlpool: optionele
  // temperatuur (°C) — typisch 75–90°C.
  extract_pct?: number | string
  alpha_pct?: number | string
  tijdstip_min?: number | string
  gebruik?: string
  temp_c?: number | string
}

export interface Verpakking {
  id: number
  naam: string
  inhoud_liter: number
  type: string
  voorraad?: number
  kosten_per_stuk?: number
  onderdelen?: VerpakkingOnderdeel[]
  // Statiegeld per stuk dat samen met deze verpakking gefactureerd wordt
  statiegeld_bedrag?: number
  // 'snd' = Statiegeld Nederland (afdracht aan derden)
  // 'fust' = eigen statiegeld op fusten (saldo per klant)
  statiegeld_soort?: 'snd' | 'fust' | null
}

export interface VerpakkingOnderdeel {
  onderdeel_id: number
  aantal_per_stuk: number
}

export interface Afvulling {
  id: number
  batch_id: number
  product_id?: number
  artikel_sku?: string | null
  verpakking_id?: number
  verpakking_naam?: string
  verpakking_type?: string
  inhoud_liter?: number
  inhoud_per_eenheid?: number
  hoeveelheid?: number
  aantal: number
  datum?: string
  tht?: string
  gn_code?: string
  // Voorcalculatie accijns (Douane v2.4): bevroren op afvullingsmoment.
  // Eenheid = € per verpakte eenheid (fles/blik/fust); _totaal = €/eenheid × hoeveelheid.
  voorcalc_accijns_per_eenheid?: number
  voorcalc_accijns_totaal?: number
  voorcalc_tarief_snapshot?: { r1?: number; r2?: number; r3?: number; abv?: number; plato?: number }
  // Rebrand: (deel van) een afvulling is naar een ander product verplaatst.
  // De batch en de bevroren accijnsgegevens blijven ongewijzigd; alleen het
  // product (en daarmee de SKU) verandert. Bij een deelrebrand wordt de
  // afvulling gesplitst en verwijst de nieuwe rij naar haar oorsprong.
  rebrand_van_afvulling_id?: number
  rebrand_van_product_id?: number
  rebrand_datum?: string
  rebrand_opmerking?: string
  // HACCP: koppeling aan de afvulsessie en haar lotcode. Ontbreekt op
  // afvullingen van vóór de invoering van de sessies — die blijven geldig en
  // worden nooit geblokkeerd (overgangsregeling).
  sessie_id?: number
  lotcode?: string
  // Tijdstip van registreren (HH:MM). Nodig om bij een afgekeurde
  // sluitcontrole te bepalen welke verpakkingen sinds de laatste goedkeuring
  // gemaakt zijn; `datum` alleen is daarvoor te grof.
  tijd?: string
  // Geblokkeerd door een afgekeurde sluitcontrole: niet verkoopbaar, maar wél
  // fysiek aanwezig — blijft dus meetellen in de accijnsvoorraad.
  geblokkeerd?: boolean
  geblokkeerd_reden?: string
  geblokkeerd_controle_id?: number
  /** Geblokkeerd door een incident ("Er is iets mis", 1.13.55). */
  geblokkeerd_incident_id?: number
  deblokkeerd_op?: string
  /** De afwijking waaronder een CCP 2-blokkade is opgeheven (utils/ccp2Blokkade.ts). */
  deblokkeerd_afwijking_id?: number
  // Quarantaine tot de vrijgave voor verkoop (houdtest) en een etiket dat er
  // na die vrijgave nog op moet: allebei niet verkoopbaar, wel fysiek aanwezig
  // (utils/houdtest.ts zet en wist ze).
  in_quarantaine?: boolean
  etiket_volgt?: boolean
}

export interface VoorraadLog {
  id?: number
  datum: string
  type: string
  ingredient_naam?: string
  hoeveelheid?: number | string
  eenheid?: string
  batch_naam?: string
  omschrijving?: string
}

// Eén regel van het webshoplog (`wc_sync_log`, nieuwste eerst, hooguit 100):
// een push of pull naar WooCommerce, een fout, of per artikel de voorraad die
// meeging (`debug`). `product_id` staat op een regel die over één artikel van
// een bier gaat, zodat het logboek op de productpagina alleen de regels van dát
// bier toont; een samenvatting van een hele push of pull (en een regel van vóór
// dit veld) heeft hem niet — die staan in het synchronisatielog bij de koppeling.
export interface WcSyncLogRegel {
  id: number
  ts: string
  type: 'push' | 'pull' | 'fout' | 'debug'
  msg: string
  details?: string
  product_id?: number
}

export interface Onderdeel {
  id: number
  naam: string
  type: string
  voorraad?: number
  kosten_per_stuk?: number
}

export interface Artikel {
  id: number
  naam?: string
  verpakking_naam?: string
  artikelnummer?: string
  ean?: string
  verkoopprijs?: number | string
  btw_pct?: number | string
  omschrijving?: string
}

export interface Product {
  id: number
  naam: string
  stijl?: string
  omschrijving?: string
  afbeeldingen?: string[]
  recept_ids?: string[]
  categorie?: string
  status?: 'actief' | 'gearchiveerd'
  notities?: string
  abv?: number | string
  ebc?: number | string
  ibu?: number | string
  created_at?: string
  // HACCP CCP 3: de allergenen zoals ze op het etiket van dit product vermeld
  // staan. Ontbrekend (undefined) betekent "nog niet vastgelegd" en is iets
  // anders dan een lege lijst ("etiket vermeldt geen allergenen") — de
  // etiketcontrole moet die twee onderscheiden.
  allergenen?: Allergeen[]
  etiket_artikel?: string
  // Legacy: de etiketversie bestaat sinds 1.13.53 niet meer (CCP 3 toetst de
  // inhoud van het etiket). Oude waarden blijven staan, niets leest ze nog.
  etiket_versie?: string
  // Wanneer het etiket voor het laatst is vastgelegd (`legEtiketVast`).
  etiket_bijgewerkt?: string
  // ── Bierinformatie ────────────────────────────────────────────────────
  // Gewone eigenschappen van het bier (zie `utils/bierinfo.ts`), naast de
  // abv/ebc/ibu/stijl hierboven. Bruikbaar op een etiket, in een
  // verkoopgesprek en in de webshop — daar worden ze naartoe vertaald door
  // `utils/craftery.ts`.
  /** Voedingswaarde per 100 ml. */
  kcal?: string
  /** Energie per 100 ml in kJ — alleen vastgelegd als hij op het etiket staat. */
  kj?: string
  /**
   * Staat de energie op het gedrukte etiket? `vermeld` = kcal/kJ hierboven
   * zijn de etiketwaarden; anders (leeg/`niet_vermeld`) volgt de website de
   * afleiding uit OG/FG (`utils/etiket.ts`).
   */
  energie_op_etiket?: 'vermeld' | 'niet_vermeld'
  /**
   * Vastgezet huidig recept van dit product. Leeg = afgeleid: het recept van
   * de nieuwste batch, anders het enige gekoppelde recept
   * (`huidigReceptVoorProduct` in `utils/productKeten.ts`).
   */
  recept_huidig_id?: string
  /** Ingrediëntenlijst; leeg = afgeleid uit het gekoppelde recept. */
  ingredienten?: string
  smaakprofiel?: string
  serveertip?: string
  /** Smaakassen 0–100; leeg = niet vastgelegd (en dus nergens getoond). */
  smaak_fruit?: string | number
  smaak_body?: string | number
  smaak_bitter?: string | number
  smaak_zoet?: string | number
  smaak_droog?: string | number
  untappd_score?: string
  untappd_aantal?: string | number
  untappd_url?: string
  /** Dit bier wordt niet meer gebrouwen. */
  uit_roulatie?: boolean
  /** Het bier dat dit opvolgt. */
  opvolger?: string
  /** Vrije extra eigenschappen (gistsoort, vatrijping …). */
  extra_specs?: BierRegel[]
  /** Vrije extra tekstblokken. */
  extra_blokken?: BierRegel[]
  // Legacy (v1.12.8–1.12.10): losse webshopvelden per meta-sleutel. Wordt bij
  // het starten eenmalig gemigreerd naar de velden hierboven.
  wc_thema?: Record<string, WcMetaWaarde>
}

export interface ProductArtikel {
  id: number
  product_id: number
  verpakking_id?: number
  verpakking_naam?: string
  verpakking_type?: string
  inhoud_liter?: number
  artikelnummer?: string
  ean?: string
  verkoopprijs?: number | string
  btw_pct?: number | string
  omschrijving?: string
  gn_code?: string
  b2b_prijs?: number | string
  // Of dit artikel wordt meegenomen in de WooCommerce-voorraadpush.
  // Ontbrekend/undefined geldt als `true` zodat bestaande artikelen
  // hun huidige gedrag behouden.
  wc_push?: boolean
  // ── Informatie over deze verpakking ───────────────────────────────────
  /** Korte aanduiding: een maat bij merch, het aantal bij een pakket. */
  tag?: string
  /** Wat er in dit pakket zit, één item per regel. */
  pakket_inhoud?: string
  /** Opvallend label bij dit artikel ("Bestseller"). */
  badge?: string
  /** Hoe dit artikel geleverd wordt: verzenden, afhalen of allebei. */
  levering?: 'beide' | 'verzenden' | 'afhalen' | ''
  // Volledige WooCommerce-productkaart voor dit artikel (naam, teksten,
  // prijzen, categorieën, afbeeldingen …). Ontbrekend = nog nooit gekoppeld;
  // dan pusht de app alleen de voorraad, precies zoals voorheen.
  wc?: WcVelden
}

export interface InkoopFactuur {
  id: number
  leverancier?: string
  factuurnummer?: string
  datum?: string
  bijlage?: Bijlage | null
  regels?: FactuurRegel[]
  totaal_netto?: number
  totaal_btw?: number
  totaal_bruto?: number
  // Canonieke totalen in hele centen (ERP-plan 2.2). Gezet bij aanmaak sinds
  // v1.10.95; de euro-velden hierboven zijn daarvan afgeleid en blijven
  // bestaan voor weergave en oudere facturen.
  totaal_netto_cent?: number
  totaal_btw_cent?: number
  totaal_bruto_cent?: number
  status?: 'open' | 'betaald'
  betaald_datum?: string
  // PeriodeKey waarin de BTW van deze factuur wordt geclaimd ('YYYY-Qn' of
  // 'YYYY-Mnn'). Wordt alleen gezet wanneer de factuurdatum in een al
  // ingediende of betaalde BTW-periode valt; dan rolt de BTW door naar de
  // huidige openstaande aangifte (suppletie-stijl correctie).
  btw_periode?: string
  // Wanneer de factuur niet vanaf de eigen bankrekening maar vanaf een
  // alternatieve rekening (bijv. privérekening eigenaar) is betaald, staat
  // hier het id uit `alt_rekeningen`. De factuur telt dan als schuld aan
  // die rekening tot een aflossing wordt gekoppeld.
  betaald_via_alt_id?: number
  // De factuur van een PSP (Mollie e.d.) staat op betaald doordat de
  // uitbetalingen hem helemaal dekken (`kostenVerrekend` in bank_koppelingen,
  // utils/pspUitbetaling.ts). Alleen dan zet ontkoppelen hem weer op open.
  betaald_door_verrekening?: boolean
  // De stand van vóór een afrekening via een alt-rekening, zodat ongedaan
  // maken een al betaalde factuur betaald laat (utils/factuurTijdlijn.ts).
  vorige_stand?: VorigeFactuurStand
}

/** Stand van een factuur vóór een verrekening of betaling via een alt-rekening. */
export interface VorigeFactuurStand {
  status: string
  betaald_datum?: string
}

// Alternatieve betaalrekening — een rekening waarvan soms uitgaven worden
// gedaan namens de brouwerij (bijv. een privérekening). Het saldo van
// (inkoopfacturen betaald via deze rekening) minus (aflossingen vanaf de
// eigen bankrekening) is de openstaande schuld.
export interface AltRekening {
  id: number
  naam: string
  iban?: string
  eigenaar?: string
  notitie?: string
  archief?: boolean
}

export interface FactuurRegel {
  type: 'ingredient' | 'verpakking' | 'overig'
  naam: string
  hoeveelheid?: number
  eenheid?: string
  aantal?: number
  prijs_per_eenheid?: number
  prijs_per_stuk?: number
  netto?: number
  btw_tarief?: number
  btw_bedrag?: number
  // BTW-soort voor intracommunautaire/import-compliance:
  // - undefined of 'binnenlands' = leverancier rekent BTW (binnenlandse inkoop)
  // - 'intracom_eu'              = intra-EU verwerving (verlegd → rubriek 4b/5b)
  // - 'import_niet_eu'           = invoer van buiten de EU (verlegd → rubriek 4a/5b)
  btw_soort?: 'binnenlands' | 'intracom_eu' | 'import_niet_eu'
  kostensoort?: string
  /** Vrije regel die merch-voorraad aanvult: welk artikel en hoeveel stuks. */
  merch_id?: number | null
  /** Correctieregel: het verschil tussen de handmatig overgenomen
   *  factuurtotalen en de som van de regels (zie `inkoopRegelsMetCorrectie`
   *  in utils/centen.ts). Het btw_bedrag is hier leidend, niet netto × tarief. */
  correctie?: boolean
}

export interface Bijlage {
  naam: string
  bestand: string
}

export interface Recept {
  id: string
  naam: string
  auteur?: string
  type?: string
  stijl?: string
  equipment?: string
  batch_size?: number | string
  OG?: number | string
  FG?: number | string
  ABV?: number | string
  IBU?: number | string
  notities?: string
  tags?: string[]
  mout?: ReceptIngredient[]
  hop?: ReceptIngredient[]
  gist?: ReceptIngredient[]
  overig?: ReceptIngredient[]
  kleur?: number | string
  kooktijd?: number | string
  kook_volume?: number | string
  vergistingsprofiel?: VergistingsStap[]
  maischprofiel?: MaischStap[]
  versie?: string
  versie_id?: string
  parent_id?: string
  is_huidige?: boolean
  versie_datum?: string
  // ── Voorcalculatie kostprijs (utils/receptKostprijs.ts) ────────────────────
  // Eigen velden van de app: vaste kosten per brouw (energie, water,
  // schoonmaak) en een handmatig verliespercentage dat de meting uit de
  // brouwhistorie overstemt. Blijven bij een Brewfather-sync behouden.
  kostprijs_overig?: number | string
  kostprijs_verlies_pct?: number | string
  // Eigen velden van de app (sync-bestendig, zie `RECEPT_EIGEN_VELDEN`):
  // vastgepind = altijd "in gebruik" (`utils/receptGebruik.ts`);
  // niet_in_brewfather = het recept verdween uit Brewfather maar wordt nog
  // ergens naar verwezen, dus de app bewaart het.
  vastgepind?: boolean
  niet_in_brewfather?: boolean
  /** Het installatieprofiel waarmee het recept in Brewfather is ontworpen (kopie van `equipment`). */
  installatie?: InstallatieProfiel | null
}

export interface ReceptIngredient {
  naam: string
  hoeveelheid: number
  eenheid: string
  gebruik?: string                  // boil / whirlpool / dry-hop / mash
  tijd?: number | string            // minuten (kook) of dagen (dry-hop)
  tijdEenheid?: string              // 'min' | 'days'
  ingredient_id?: number | null
  // Werkelijk ingredienttype van de regel. Brewfather zet mout, suiker en
  // honing samen in de fermentables-lijst; een suikerregel in de moutsectie
  // houdt hier zijn eigen type ('Suiker') zodat hij aan het juiste ingredient
  // gekoppeld wordt. Leeg = het type van de sectie.
  ingredient_type?: string
  // Brouwkundige eigenschappen voor calculaties (overgenomen uit Brewfather
  // of handmatig ingevuld). Worden bij batch-creatie doorgezet naar
  // batch_ingredienten zodat IBU/efficiency direct werken.
  alpha_pct?: number | string       // α-zuur% voor hop
  extract_pct?: number | string     // yield% voor mout/suiker
  temp_c?: number | string          // whirlpool-temperatuur (°C)
}

export interface VergistingsStap {
  type?: string
  temp: number | string
  tijd?: number | string   // dagen
  ramp?: number | string   // uren
}

export interface MaischStap {
  naam?: string
  type?: string
  temp: number | string    // °C
  tijd: number | string    // minuten
  rampTijd?: number | string
}

export interface Tank {
  id: string
  naam?: string
  volume?: number
  soort?: 'fermentatie' | 'bright' | 'barrel'
  /** Wat er hooguit in mag (de gisttank met ruimte voor de kraag), in liters. */
  werkvolume_max_l?: number | ''
  /** Wat er minstens in moet (koeling, sensor onder het bier), in liters. */
  werkvolume_min_l?: number | ''
  /** De brouwinstallatie die in deze tank uitkomt (`utils/installatie.ts`). */
  installatie?: InstallatieProfiel
}

/**
 * Een installatieprofiel: ketel en gisttank samen, zoals een installatieprofiel
 * in Brewfather — volumes, verliezen en rendement. Hoort bij een tank
 * (`Tank.installatie`) of komt als kopie mee met een Brewfather-recept
 * (`Recept.installatie`). Leeg (`''`) = niet ingevuld. Rekenen gaat altijd via
 * `utils/installatie.ts`.
 */
export interface InstallatieProfiel {
  /** Liters in de gisttank (het batchvolume van Brewfather). */
  batch_l?: number | ''
  kooktijd_min?: number | ''
  kookverlies_l_per_uur?: number | ''
  trub_koeler_verlies_l?: number | ''
  /** Wat er bij het afvullen in de tank achterblijft (gist, trub, hop). */
  verlies_vergistingsvat_l?: number | ''
  maischketel_deadspace_l?: number | ''
  maischrendement_pct?: number | ''
  graanabsorptie_l_per_kg?: number | ''
  water_graan_l_per_kg?: number | ''
  /** Krimp bij koelen / uitzetten bij koken; leeg = 4 %. */
  krimp_pct?: number | ''
  spoelwater_temp_c?: number | ''
  heetwatertank_max_l?: number | ''
  /** Waar de waarden vandaan komen: overgenomen uit een Brewfather-recept of zelf ingevuld. */
  bron?: 'brewfather' | 'handmatig'
  /** De naam van het profiel in Brewfather. */
  bf_naam?: string
  /** Het recept waaruit het is overgenomen (naam, ter herkenning). */
  bf_recept?: string
  /** Laatst opgeslagen (JJJJ-MM-DD). */
  bijgewerkt?: string
}

/**
 * Hoe een batch bij het plannen is omgerekend naar zijn tank (blad *Wat brouw
 * je?*, `utils/receptSchalen.ts`). Alleen ter documentatie en als doel op de
 * brouwdag; de hoeveelheden zelf staan op de batchregels.
 */
export interface BrouwPlan {
  /** De ingrediënten zijn mee geschaald (anders alleen andere liters). */
  geschaald: boolean
  /** Liters in de gisttank volgens het recept. */
  recept_batch_l: number | null
  /** Liters in de gisttank volgens het plan. */
  batch_l: number
  /** De tank waarvoor gepland is. */
  tank?: string
  factor_mout?: number
  factor_hop?: number
  factor_gist?: number
  rendement_recept?: number | null
  rendement_installatie?: number | null
}

// ── Tank-reinigingsstatus (HACCP) ────────────────────────────────────────────
export type TankReinigingStatus = 'Vuil' | 'Schoon' | 'Ontsmet'

export interface TankStatusEntry {
  status: TankReinigingStatus
  sinds: string
  laatste_log_id?: number
}

export interface TankStatusMap {
  [tankId: string]: TankStatusEntry
}

// Eén middel in een reiniging (1.13.56, utils/reinigingsmiddelen.ts): wat
// er gebruikt is en hoe het uitviel, bevroren op het moment van vastleggen
// (een middel dat later wijzigt of uit de lijst gaat verandert de registratie
// niet).
export interface ReinigingStap {
  middel_id?: number
  middel: string
  soort: ReinigingsMiddel['soort']
  ctgb_nummer?: string
  concentratie_pct?: number
  concentratie_oordeel?: 'binnen' | 'te_laag' | 'te_hoog' | 'onbekend'
  ph_naspoel?: number
  ph_leiding?: number
  naspoel_oordeel?: 'ok' | 'te_hoog' | 'te_laag' | 'onbekend'
  /** Thermisch: hoe lang het retourwater op temperatuur was. */
  retour?: {
    bron: 'sensor' | 'handmatig'
    entity?: string
    drempel: number
    minuten: number
    minuten_boven: number
    max?: number | null
    van?: string | null
    tot?: string | null
    gehaald: boolean
  }
}

export interface TankReinigingLog {
  id: number
  tank_id: string
  datum: string
  uitgevoerd_door: string
  nieuwe_status: TankReinigingStatus
  /** De gebruikte middelen als tekst (ook bij `stappen`: de namen achter elkaar). */
  middel?: string
  /** De middelen met concentratie, pH van het naspoelwater en retourtemperatuur (1.13.56). */
  stappen?: ReinigingStap[]
  opmerking?: string
  cip?: boolean
  // 'batch_checklist' = automatisch vastgelegd door een vinkje op de batch
  // (bijv. "fermentor gesteriliseerd") — zie utils/ontsmetting.ts
  oorzaak?: 'handmatig' | 'automatisch_leeg' | 'batch_checklist'
  // Herkomst bij oorzaak 'batch_checklist': welke batch en welk checklist-item.
  batch_id?: number
  taak_id?: number | string
}

export interface HygieneItem {
  id: number
  label: string
  group_id?: number | null
  volgorde?: number
}

export interface HygieneGroup {
  id: number
  naam: string
  volgorde?: number
}

// ── Unified batch-takensysteem ────────────────────────────────────────────────
// Vervangt de voorheen gescheiden hygiëne-checklist, brouwdag-checklist,
// botteldag-checklist en HACCP CCP-definities. Eén taak is ofwel een simpel
// aanvink-item (`check`) of een numerieke meting met limieten (`meting`).
export type BatchTaakType = 'check' | 'meting'

export interface BatchTaakGroep {
  id: number
  naam: string
  volgorde?: number
  // Batch-flow-stap (waarde uit STATUSSEN) waar deze groep bij hoort.
  // '' = bewust geen fase; undefined = legacy (koppeling via BATCH_TAKEN_LEGACY_FASE).
  fase?: string
}

export interface BatchTaakItem {
  id: number
  type: BatchTaakType
  label?: string              // vrije tekst
  labelKey?: string           // i18n-sleutel (gemigreerde items uit brouwdag/botteldag/CCP)
  group_id?: number | null
  volgorde?: number
  actief?: boolean
  // Alleen voor type='meting':
  categorie?: CCPCategorie
  kritische_grens?: string
  grens_min?: number
  grens_max?: number
  eenheid?: string
  monitoring_methode?: string
  corrigerende_actie?: string
}

export interface WcOrder {
  id: number
  date_created?: string
  status?: string
  total?: string
  billing?: { first_name?: string; last_name?: string; email?: string }
  line_items?: WcOrderItem[]
}

export interface WcOrderItem {
  id: number
  name?: string
  quantity?: number
  subtotal?: string
  total?: string
}

export interface WcCreds {
  storeUrl?: string
  consumerKey?: string
  consumerSecret?: string
  enabled?: boolean
  lastSync?: string | null
  importStatussen?: string[]
  importVanaf?: string
  prijzenInclBtw?: boolean
  themaVelden?: boolean
  // Orderstatus terugschrijven naar de winkel (utils/wcTerugschrijven.ts).
  terugschrijven?: boolean
  // Automatische orderimport in minuten; 0 = uit (utils/wcOrderImport.ts).
  importInterval?: number
  // Eigen sjabloon voor de bestelpagina van de klant ({winkel}, {id},
  // {sleutel}); leeg = de link die de import per order bepaalt
  // (utils/levering → bestelPaginaLink).
  bestelUrl?: string
}

export interface ClaudeCreds {
  apiKey?: string
  enabled?: boolean
}

export interface BfCreds {
  userId?: string
  apiKey?: string
  enabled?: boolean
  lastSync?: string | null
}

export interface AccijnsInst {
  tarief_per_hl_abv?: number
  tarief_per_hl?: number
  tarief_per_hl_plato?: number
  customFormulaEnabled?: boolean
  customFormula?: string
  // Tarieven per jaar, op de datum van de uitslag. Een regel vanaf 2027 loopt
  // door tot het volgende jaar in de lijst; een oudere regel geldt alleen voor
  // dat jaar. Daarbuiten geldt het root-level `tarief_per_hl_abv`/
  // `tarief_per_hl` (`tariefVoorDatum` in utils/calculations.ts).
  tarieven_historie?: AccijnsTariefJaar[]
}

export interface AccijnsTariefJaar {
  jaar: number
  tarief_per_hl_abv: number
  tarief_per_hl: number
  tarief_per_hl_plato?: number
  // Optioneel: expliciete ingangsdatum binnen het jaar (YYYY-MM-DD). Ontbreekt
  // dit veld, dan geldt 1-januari van `jaar`. Wordt voorlopig niet gebruikt
  // door de lookup (die filtert puur op jaar), maar bewaard voor latere
  // precisie bij wijzigingen mid-jaar.
  ingangsdatum?: string
  notitie?: string
}

export interface BtwInst {
  periode?: 'kwartaal' | 'maand'
}

export interface MutatieLog {
  datum: string
  type: string
  omschrijving: string
  hoeveelheid?: number | string
  eenheid?: string
}

export interface Periode {
  van: string
  tot: string
  jaar?: number
  kwartaal?: number
  maand?: number
}

// Type van uitlevering (AGP-exit richting extern/klant of intern gebruik).
// 'intern' = bier verlaat AGP voor eigen consumptie binnen de brouwerij.
export type TypeUitlevering = 'binnenland' | 'export' | 'intern'

export interface Uitlevering {
  id: number
  batch_id: number
  afvulling_id?: number
  batch_naam?: string
  verpakking_naam?: string
  /** Inhoud van één verpakking in liters. Dit is de betrouwbare bron. */
  inhoud_per_eenheid?: number
  /**
   * LET OP — op een uitlevering is dit het **regeltotaal** (aantal × inhoud),
   * niet de inhoud per stuk: zo schrijven de bestellingen- en kassaflow hem
   * weg. Op een *afvulling* betekent hetzelfde veld wél de inhoud per stuk.
   * Vermenigvuldig dit dus nooit met `aantal` — gebruik `inhoud_per_eenheid`,
   * of val terug op de gekoppelde afvulling.
   */
  inhoud_liter?: number
  aantal: number
  verkocht_stuks?: number
  datum?: string
  tht?: string
  accijns_betaald?: boolean
  type_uitlevering?: TypeUitlevering
  bestemming_naam?: string
  bestemming_adres?: string
  bestemming_land?: string
  vervoerder?: string
  created_at?: string
  // Vanaf welke locatie de uitlevering is geleverd. Default = AGP-locatie voor
  // back-compat; bepaalt of er nog accijns wordt geboekt.
  bron_locatie_id?: number
}

export interface AccijnsRecord {
  id: number
  batch_id?: number
  batch_naam?: string
  batch_nummer?: string
  verpakking_naam?: string
  // Runtime-velden die Aangiftes › Accijns leest (historisch naast *_naam ontstaan)
  verpakking_type?: string
  aantal?: number
  liter?: number
  totaal_liter?: number
  abv?: number
  /** Het percentage waarmee gerekend is (naar beneden op één decimaal, zoals
   * de Douane) en de accijns per hL daarbij. Ontbreken op boekingen van vóór
   * 1.13.77 en bij een eigen formule: die zijn niet afgerond. */
  abv_accijns?: number
  accijns_per_hl?: number
  accijns?: number
  totaal_accijns?: number
  datum?: string
  betaald?: boolean
  betaal_datum?: string
  uitlevering_id?: number
  // Bron van de boeking: 'uitlevering' (bier verlaat AGP richting klant of
  // voor intern gebruik), 'verplaatsing' (bier verlaat AGP naar een andere
  // voorraadlocatie) of 'afboeking' (vermissing = onttrekking aan de
  // schorsingsregeling). Default 'uitlevering' voor oude records.
  bron?: 'uitlevering' | 'verplaatsing' | 'afboeking'
  verplaatsing_id?: number
  afboeking_id?: number
}

// ── Locaties & AGP-voorraad ──────────────────────────────────────────────────

export interface Locatie {
  id: number
  naam: string
  // Exact één locatie heeft is_agp = true; dit is de accijnsgoederenplaats.
  is_agp?: boolean
  adres?: string
  opmerking?: string
}

export interface Verplaatsing {
  id: number
  afvulling_id: number
  batch_id: number
  datum: string
  aantal: number
  van_locatie_id: number
  naar_locatie_id: number
  // Alleen gevuld wanneer van_locatie = AGP en naar_locatie ≠ AGP
  accijns?: number
  accijns_record_id?: number
  opmerking?: string
  created_at?: string
}

/** BTW-categoriecode voor e-facturatie (UNCL5305): `S` standaardtarief,
 * `Z` nultarief, `E` vrijgesteld, `AE` verlegd, `K` intracommunautair,
 * `G` export buiten de EU, `O` buiten het BTW-toepassingsgebied.
 * Helpers en afleiding: `src/utils/btwCategorie.ts`. */
export type BtwCategorie = 'S' | 'Z' | 'E' | 'AE' | 'K' | 'G' | 'O'

export interface VerkoopFactuurRegel {
  omschrijving: string
  hoeveelheid: number
  prijs_per_stuk: number
  btw_pct: number
  netto: number
  btw_bedrag: number
  bruto: number
  // Statiegeld-discriminator: aanwezig op auto-gegenereerde statiegeldregels
  statiegeld_soort?: 'snd' | 'fust'
  // Verwijzing naar de Verpakking die de statiegeldregel oplevert
  verpakking_id?: number
  // BTW-categoriecode voor de e-factuur (UBL/PEPPOL). Leeg = afgeleid uit
  // tarief + land van de afnemer, zie utils/btwCategorie.ts.
  btw_categorie?: BtwCategorie
}

export interface BtwOvzRegel {
  tarief: number
  netto: number
  btw: number
}

// Onderscheid privé vs. zakelijk. Privéklanten mogen alleen uit voorraad
// buiten AGP geleverd worden (accijns moet al afgedragen zijn). Zakelijke
// klanten mogen ook uit AGP geleverd worden — de accijnsboeking volgt dan
// automatisch via de bestaande uitlevering-flow.
export type KlantType = 'prive' | 'zakelijk'

export interface Klant {
  id: number
  klantnummer?: string
  naam: string
  straat?: string
  postcode?: string
  stad?: string
  btw_nummer?: string
  // Landcode (ISO 3166-1 alpha-2, bv. NL/BE/DE). Leeg = binnenland; bepaalt
  // op de e-factuur of een 0%-regel intracommunautair of export is.
  land?: string
  email?: string
  telefoon?: string
  betalingstermijn?: number
  klant_type?: KlantType
  // Vast kortingspercentage; wordt bij handmatige orders automatisch als
  // kortingsregel toegepast over de productregels (niet op verzendkosten).
  korting_pct?: number
}

export interface BankTransactie {
  datum: string
  valutaDatum?: string
  type: 'C' | 'D'
  bedrag: number
  omschrijving: string
  referentie?: string
  gekoppeldFactuurId?: number | null
}

export interface BankAfschrift {
  iban?: string
  referentie?: string
  afschriftNr?: string
  beginsaldo?: number
  eindsaldo?: number
  transacties: BankTransactie[]
}

// Laatst bekende banksaldo per rekening, vastgelegd bij elke MT940-import
// (ERP-plan 2.3). Sleutel in de `bank_saldi`-store is de IBAN (of 'onbekend').
// De balans leest hieruit de post "liquide middelen".
export interface BankSaldo {
  iban: string
  eindsaldo: number
  beginsaldo?: number
  datum: string            // datum van de laatste transactie in het afschrift
  afschrift_nr?: string
  geimporteerd_op: string  // ISO-timestamp van de import
}

// Bewaarde banktransactie (`bank_transacties`): een regel uit parseMT940
// (utils/bank.ts) met een eigen id, het afschrift waarmee hij binnenkwam en
// de rekening. Wát er gekoppeld is staat in `bank_koppelingen` (sleutel =
// txKey); de gekoppeld*-velden hier zijn daar een afgeleide van en worden bij
// het lezen opnieuw gezet (herstelKoppelingVlaggen).
export interface BewaardeBankTransactie {
  id: number
  afschrift_id: number
  iban: string
  datum: string
  type: 'C' | 'D'
  bedrag: number
  referentie?: string
  tegenpartij?: string
  omschrijving?: string
  storno?: boolean
  /** De n-de (n ≥ 2) gelijke boeking in één bestand: maakt de txKey uniek (utils/bank.ts). */
  volgnr?: number
  gekoppeldFactuurId?: number | null
  gekoppeldInkoopId?: number | null
  gekoppeldKapitaalId?: number | null
  /** De afstorting of opname in `kas_boekingen` (utils/kas.ts). */
  gekoppeldKasId?: number | null
  gekoppeldBtwPeriode?: string
  gekoppeldSndPeriode?: string
  gekoppeldAccijnsMaand?: string
  gekoppeldAflossingAltId?: number
  gekoppeldPspFactuurIds?: number[]
  autoGematcht?: boolean
  herinneringsGematcht?: boolean
  retroGematcht?: boolean
  matchAmbigu?: boolean
  pspHerkend?: boolean
  pspVoorstelIds?: number[]
  /**
   * Het uitbetalingsverslag van de PSP bij deze uitbetaling (PDF in de
   * bijlagenmap, `_bijlage_in_gebruik` houdt hem vast) en wat de app eruit
   * las: kenmerk, totalen, kosten per factuur van de PSP — geen klantnamen
   * (utils/pspUitbetaling.ts). Blijft staan als de koppeling verdwijnt. Las
   * Claude het (een scan, foto's of een onbekende opmaak), dan `bron:
   * 'claude'`, het model en de regels zelf, zonder consument.
   */
  verslag?: {
    naam: string
    bestand: string
    referentie?: string
    som_cent?: number
    totaal_cent?: number | null
    aantal?: number
    kosten?: { nummer: string, cent: number }[]
    ingelezen_op?: string
    bron?: 'claude'
    model?: string
    regels?: { datum: string, methode: string, bedrag_cent: number, uitbetaald_cent: number, omschrijving: string }[]
  }
}

// Bewaard bankafschrift (`bank_afschriften`): één ingelezen MT940-bestand.
// `transactie_ids` = alle transacties die in dít bestand stonden, ook die er
// al waren (een overlappend afschrift); daarop rekent de saldocontrole per
// afschrift, en verwijderen haalt alleen weg wat in geen ander afschrift staat.
export interface BewaardBankAfschrift {
  id: number
  iban: string
  referentie: string
  afschriftNr: string
  beginsaldo: number
  eindsaldo: number
  van: string              // eerste transactiedatum (anders de saldodatum)
  tot: string              // laatste transactiedatum (anders de saldodatum)
  geimporteerd_op: string  // ISO-timestamp van de import
  aantal: number           // transacties in het bestand
  nieuw: number            // daarvan nieuw toegevoegd
  overgeslagen: number     // onleesbare transactieregels
  transactie_ids: number[]
  // Laatst bekende eindsaldo (bank_saldi) bij de import, alleen als er voor
  // deze rekening nog geen afschrift bewaard was — de aansluiting op wat er
  // vóór het bewaren werd ingelezen.
  vorig_eindsaldo?: number | null
}

// Jaarafsluiting (ERP-plan 2.3): snapshot van de balansposten bij het
// afsluiten van een boekjaar. Het eigen vermogen hieruit is de beginbalans
// van het volgende boekjaar; de balans toont daarmee een EV-verloop
// (begin + resultaat = eind) naast het EV als sluitpost.
export interface Jaarafsluiting {
  id: number
  jaar: number             // het afgesloten boekjaar
  afgesloten_op: string    // ISO-timestamp
  eigen_vermogen: number
  balans: {
    debiteuren: number
    voorraad: number
    liquide: number
    crediteuren: number
    accijns_schuld: number
    // Nog af te dragen BTW (negatief = te vorderen), zie utils/balans.ts.
    // Ontbreekt op afsluitingen van vóór deze post.
    btw_schuld?: number
    schuld_alt_rekeningen: number
    gestort_kapitaal: number
  }
}

export interface KapitaalBoeking {
  id: number
  datum: string
  omschrijving: string
  bedrag: number                        // altijd positief
  type: 'storting' | 'onttrekking'
  eigenaar?: string
}

export interface VerkoopFactuur {
  id: number
  datum?: string
  leverancier?: string
  factuurnummer?: string
  netto?: number
  btw?: number
  bruto?: number
  // Canonieke totalen in hele centen (ERP-plan 2.2). Gezet bij aanmaak sinds
  // v1.10.95; de euro-velden hierboven zijn daarvan afgeleid en blijven
  // bestaan voor weergave en oudere facturen.
  netto_cent?: number
  btw_cent?: number
  bruto_cent?: number
  // Nieuwe velden voor order-gebaseerde facturen
  bestelling_id?: number | null
  klant_id?: number | null
  klant_naam?: string
  klant_adres?: string
  klant_straat?: string
  klant_postcode?: string
  klant_stad?: string
  klant_btw_nummer?: string
  klant_land?: string
  regels?: VerkoopFactuurRegel[]
  btw_overzicht?: BtwOvzRegel[]
  status?: 'open' | 'betaald' | 'herinnering' | 'tweede_herinnering' | 'aanmaning' | 'credit'
  // Uitgereikte facturen zijn onveranderlijk (ERP-plan 0.3): definitief=true
  // wordt gezet bij het aanmaken via kassa/order/creditnota/losse factuur.
  // Inhoudelijke correctie daarna alleen via een creditnota; statuswijzigingen
  // (betaald, herinnering) blijven wél toegestaan.
  definitief?: boolean
  // Herinneringsdata (datum waarop herinnering/aanmaning is verzonden)
  herinnering_datum?: string
  tweede_herinnering_datum?: string
  aanmaning_datum?: string
  // Voor creditnota's: verwijzing naar de oorspronkelijke factuur (optioneel)
  credit_van_factuur_id?: number | null
  // Verrekend met de schuld aan een alternatieve betaalrekening (aflossing in
  // natura, bijv. bier geleverd aan de eigenaar i.p.v. een bankbetaling).
  // Het brutobedrag telt als aflossing van die schuld. Kan ook nadat de
  // factuur met de hand op betaald is gezet; `vorige_stand` onthoudt die.
  verrekend_alt_id?: number | null
  vorige_stand?: VorigeFactuurStand
  betaald_datum?: string
  // Zelfde rollover als bij inkoop (InkoopFactuur.btw_periode): alleen gezet
  // wanneer de factuurdatum in een al ingediende of betaalde BTW-periode valt.
  // De omzet-BTW telt dan mee in de lopende aangifte, niet in de ingediende.
  // Tweede gebruik (1.13.64): de factuur van een webshoporder die al in een
  // ingediende aangifte zat (betaald in het vorige kwartaal, later afgerond)
  // draagt die ingediende periode — hij telt daar en niet nog eens op zijn
  // eigen datum (`btwPeriodeVoorOrderFactuur` in utils/btw.ts).
  btw_periode?: string
  // "Telt in deze periode": de gebruiker heeft bij een indiening van vóór
  // 1.13.64 aangegeven dat de webshoporder toen niet is aangegeven
  // (`mogelijkDubbelAangegeven`); de vraag komt dan niet terug.
  btw_periode_beoordeeld?: boolean
  // Overgenomen van de WooCommerce-order: wanneer en waarmee de klant betaald
  // heeft. Stuurt de betaalde-factuurmail en het "voldaan"-blok op de PDF.
  wc_betaald_datum?: string
  wc_betaal_methode?: string
  // De Mollie-betaallink die met deze factuur is meegestuurd. Zo'n link
  // verloopt niet; een herinnering hergebruikt hem, zodat er per factuur
  // niet meerdere betaalbare links rondgaan (utils/mollieLink.ts).
  mollie_link?: MollieBetaallink
}

/** Een aangemaakte Mollie-betaallink (Payment Links API). */
export interface MollieBetaallink {
  id: string
  url: string
  amount_cent: number
  aangemaakt: string
}

export interface BreweryDetails {
  naam: string
  straat: string
  huisnummer: string
  postcode: string
  stad: string
  btw_nummer: string
  kvk_nummer: string
  iban: string
  betalingstermijn: number
  verzendkosten_naam?: string
  verzendkosten_btw?: number
  email?: string
  telefoon?: string
  agp_nummer?: string
  accijns_verantwoordelijke?: string
  douane_nummer?: string
}

export interface BestellingRegel {
  id: number
  artikel_id?: number | null
  artikel_key?: string | null
  sku?: string | null
  bier_naam: string
  verpakking_type: string
  aantal: number
  prijs_per_stuk: number
  btw_pct: number
  omschrijving?: string
  // Ontbrekend type = 'bier' (oude orders): moet uit de biervoorraad gepickt
  // worden. 'vrij' staat alleen op de factuur — merch of een dienst.
  type?: 'bier' | 'vrij' | 'verzending' | 'korting'
  /** WooCommerce-regel die niet aan een eigen artikel te koppelen was. */
  wc_onbekend?: boolean
  /** Bekend merch-artikel: nooit picken, alleen factureren. */
  merch?: boolean
  wc_netto?: number
  wc_btw?: number
}

/** Zie `src/utils/merch.ts` — daar staan ook de voorraadvelden en -logica. */
export interface MerchArtikel {
  id: number
  sku?: string | null
  naam?: string | null
  toegevoegd?: string
  voorraad_volgen?: boolean
  voorraad?: number
  inkoopprijs?: number
  verkoopprijs?: number
  btw_pct?: number
  wc_push?: boolean
  // Zie ProductArtikel.wc — merch met eigen voorraad is in de webshop
  // gewoon een product en wordt op dezelfde manier beheerd.
  wc?: WcVelden
}

export interface BestellingPick {
  id: number
  bestelling_id: number
  regel_id: number
  afvulling_id: number
  batch_id: number
  aantal: number
  // Bron-locatie van deze pick. Indien niet gezet, valt rondeAf terug op de
  // automatische allocatie (niet-AGP eerst, dan AGP).
  bron_locatie_id?: number
  uitlevering_id?: number | null
  accijns_id?: number | null
  // Wanneer een pick gesplitst is over meerdere locaties (bv. deels uit AGP
  // en deels uit een andere voorraad), bewaren we alle gegenereerde ids.
  uitlevering_ids?: number[]
  accijns_ids?: number[]
}

export type BestellingStatus = 'nieuw' | 'bevestigd' | 'gepickt' | 'verzonden' | 'afgerond' | 'geannuleerd'

export interface Bestelling {
  id: number
  status: BestellingStatus
  datum: string
  klant_id?: number | null
  klant_naam: string
  klant_email?: string
  klant_straat?: string
  klant_huisnummer?: string
  klant_postcode?: string
  klant_stad?: string
  klant_bedrijf?: string
  /** Bezorgadres uit de webshop als het afwijkt van het factuuradres (utils/adres.ts). */
  verzend_adres?: { naam?: string; bedrijf?: string; straat: string; huisnummer?: string; postcode?: string; stad?: string } | null
  // Privé- vs. zakelijke order. Privéklanten mogen niet uit AGP geleverd
  // worden. Bij oude orders zonder dit veld geldt de afleiding:
  // klant_bedrijf gevuld → zakelijk, anders → privé (alleen bij niet-verzonden orders).
  klant_type?: KlantType
  regels: BestellingRegel[]
  // Bij een webshoporder staat hier de notitie die de klant bij het afrekenen
  // schreef (WooCommerce `customer_note`); `wc_notitie` is wat er de vorige
  // keer uit de winkel kwam, zodat een gewijzigde notitie meekomt
  // (utils/wcOrderImport → notitieUpdate).
  opmerkingen?: string
  wc_notitie?: string
  wc_order_id?: number | null
  wc_order_nummer?: string | null
  // Betaalstatus zoals WooCommerce hem kent (zie utils/wcImport → wcBetaalStatus).
  // Wordt bij elke import ververst: een order die als `pending` binnenkwam kan
  // later alsnog betaald zijn. De factuur bij het afronden erft dit.
  wc_betaald?: boolean
  wc_betaald_datum?: string
  wc_betaal_methode?: string
  wc_transactie_id?: string
  // Afhalen of verzenden, zoals de klant het in de webshop koos (zie
  // utils/levering → wcLeveringVelden). Bij een afhaalorder ook de locatie en
  // het afhaalmoment dat de klant via het Craftery-thema kiest; `wc_order_key`
  // is nodig voor de link naar zijn afhaalpagina. Bij elke import ververst.
  wc_levering?: 'afhalen' | 'verzenden'
  wc_verzendmethode?: string
  wc_order_key?: string
  wc_afhaal_locatie?: string
  wc_afhaal_adres?: string
  wc_afhaalmoment?: string
  // WooCommerce payment_url van de order (terugval voor wc_bestel_url).
  wc_betaal_url?: string
  // Link naar de bestelling in de webshop, bij de import bepaald: "Mijn
  // account → bestelling" voor een klant met account, anders de bedankpagina
  // met ordersleutel (utils/levering → bestelPaginaLink). Knop "Bekijk je
  // bestelling" in de bestelbevestiging.
  wc_bestel_url?: string
  factuur_id?: number | null
  factuur_nummer?: string | null
  pakbon_nummer?: string | null
  verzend_datum?: string | null
  // Track & trace-link of -code, ingevuld bij "Markeer verzonden"; gaat mee in
  // de verzendbevestiging.
  verzend_tracking?: string | null
  // Datum waarop de verzendbevestiging naar de klant is gemaild.
  verzendbevestiging_datum?: string | null
  // Datum waarop de afspraak-gemist-mail is gestuurd (afhaalklant niet
  // gekomen; de mail bevat de link om een nieuw afhaalmoment te kiezen).
  afhaal_gemist_datum?: string | null
  // Wat er naar WooCommerce is teruggeschreven (utils/wcTerugschrijven.ts):
  // de status (`completed`/`cancelled`, of null als er alleen een notitie
  // is geplaatst), wanneer, en de fout als het mislukte. `onbetaald`: wíj
  // zetten `completed` op een order die toen nog niet betaald was — de import
  // leest dat niet terug als betaling (utils/wcImport → betaalVeldenNaEigenSync).
  wc_sync?: {status: 'completed' | 'cancelled' | null, datum: string, fout?: string | null, note?: boolean, onbetaald?: boolean}
  // De WooCommerce-status, alleen bewaard zodra de order in de winkel
  // geannuleerd, mislukt of terugbetaald is (en daarna bij elke import
  // ververst). Zo'n order die hier nog openstaat vraagt om aandacht; zonder
  // picks annuleert de import hem zelf (utils/wcOrderImport → wcOrderUpdate).
  wc_status?: string
  // Het vinkje "mail na je bestelling" uit de checkout (order-meta, sleutel in
  // `na_aankoop_mails.vinkje_meta`): bezwaar bij soft opt-in, toestemming bij
  // "alleen met toestemming". `wc_mail_vinkje_op` = de dag waarop het op een
  // bekende bestelling veranderde (afmelden op de site). utils/naAankoopMail.ts
  wc_mail_vinkje?: boolean
  wc_mail_vinkje_op?: string
}

export interface GistMeting {
  id: number
  batch_id: number
  datum: string
  tijd?: string
  sg?: number
  ph?: number
  temp?: number
  opmerking?: string
  auto?: boolean
  // Absoluut tijdstip (ISO met offset) van een automatische meting; gaat in
  // de bewaking vóór datum/tijd (lokale kloktijd, dubbelzinnig bij de
  // wintertijdwissel) — zie metingTs in utils/tankbewaking.ts.
  ts?: string
  // 'fg' = afgeleid van het FG-veld in de vergistingsfase (zie
  // utils/metingen.ts → metingenMetFg); blijft synchroon met dat veld.
  bron?: 'fg'
}

// Carbonisatie-sessie per batch. Meerdere sessies per batch mogelijk (bv.
// eerste poging niet op doel → tweede ronde). Per batch mag er slechts één
// sessie met status 'actief' bestaan.
export interface CarbonatieSessie {
  id: number
  batch_id: number
  methode: 'stone' | 'kopdruk'        // carb stone of alleen kopdruk
  start_datum: string                  // ISO datum (YYYY-MM-DD)
  start_tijd?: string                  // HH:MM
  eind_datum?: string
  eind_tijd?: string
  doel_co2_vol: number                 // target volumes CO2 (bv 2.5)
  tank_temp_c: number                  // tanktemperatuur in °C
  batch_liter: number                  // snapshot van liter_vergist bij start
  verlies_factor: number               // fractie verlies, bv 0.25 (= 25%)
  doel_druk_bar: number                // afgeleid, opgeslagen voor audit
  doel_co2_gram_opgelost: number       // vols × 1.9632 × L
  doel_co2_gram_verbruik: number       // opgelost × (1 + verlies)
  werkelijke_druk_bar?: number         // daadwerkelijk ingestelde kopdruk
  verbruikt_co2_gram?: number          // fles-gewicht voor − na
  gemeten_co2_vol?: number             // gemeten via Zahm-Nagel (optioneel)
  status: 'actief' | 'voltooid' | 'afgebroken'
  opmerking?: string
  created_at?: string
  // ── CO₂-cilinder bewaking via HA-sensor ──────────────────────────────────
  // Wanneer een CO₂-weegsensor is gekoppeld (ha_instellingen.co2_*) en de
  // bewaking bij start is ingeschakeld, houdt de server (en de app) het
  // flesgewicht bij en vergelijkt het verbruik met `doel_co2_gram_verbruik`.
  co2_monitoring?: boolean             // sensor-bewaking actief voor deze sessie
  start_cilinder_gram?: number         // flesgewicht (gram) bij start
  huidig_cilinder_gram?: number        // laatst gemeten flesgewicht (gram)
  verbruikt_co2_gram_live?: number     // start − huidig (gram), ≥ 0
  laatste_meting_op?: string           // ISO-timestamp laatste sensoruitlezing
  doel_bereikt_op?: string             // ISO-timestamp moment doel bereikt
  genotificeerd?: boolean              // melding verstuurd (dedupe)
}

// Bron van een bierverliespost. Identifier wordt opgeslagen; UI vertaalt via i18n.
export type VerliesBron =
  | 'tankrest'
  | 'leiding'
  | 'schuim'
  | 'monster'
  | 'gist_dump'
  | 'afgekeurd'
  | 'overig'

// Registratie van bierverlies per batch. Meerdere posten per batch toegestaan;
// elke post beschrijft één bron/hoeveelheid. Afgeleid verlies (tankrest minus
// afgevuld) blijft los berekend — deze log is puur voor inzicht/uitsplitsing.
export interface VerliesRegistratie {
  id: number
  batch_id: number
  datum: string          // YYYY-MM-DD
  bron: VerliesBron
  liter: number
  notitie?: string
  created_at?: string
  // ── Vernietigingsflow (Douane §7.2.3) ──────────────────────────────────────
  // Alleen relevant bij bron 'afgekeurd': vernietiging van bier onder de
  // schorsingsregeling (AGP). Zelfde 3-staps-flow als bij afgevuld bier
  // (zie Afboeking): Aangevraagd → Toegestaan → Uitgevoerd.
  vernietiging_status?: VernietigingStatus
  verklaring_ingediend_op?: string   // datum indiening verklaring vernietiging
  toestemming_ontvangen_op?: string  // datum schriftelijke toestemming Douane
  kenmerk_douane?: string            // referentienummer/kenmerk Douane
  uitgevoerd_op?: string             // datum waarop vernietiging is uitgevoerd
  bijlagen?: AfboekingBijlage[]      // verklaring-PDF + bewijs (foto/video)
}

export interface HaSensor {
  id: number
  tank: string
  entity: string
}

export interface HaRetourSensor {
  id: number
  /** Tank-id; leeg = geldt voor elke tank zonder eigen retoursensor. */
  tank: string
  entity: string
}

export interface HaDrukSensor {
  id: number
  tank: string
  entity: string
  eenheid?: 'bar' | 'psi' | 'kpa'   // leeg = bar
}

// Klimaatapparaat (thermostaat, koelcel, HVAC). Kan optioneel aan een tank
// gekoppeld worden zodat we het setpoint automatisch op het vergistings­profiel
// kunnen afstemmen. Laatst bekende waarden worden gecached voor dashboard.
export interface HaClimate {
  id: number
  label: string           // vrije naam: "Koelcel", "Gistkamer", "Tank 3 jacket"
  entity: string          // entity_id (climate.*)
  tank?: string           // optionele koppeling aan tank-id
  auto_setpoint?: boolean // setpoint automatisch volgen uit vergistingsprofiel
}

// Dimbaar licht (HA domein light). `min_pct`/`max_pct` begrenzen de slider in
// de UI zodat bv. een waterbad-lamp niet boven 60% kan.
export interface HaLight {
  id: number
  label: string
  entity: string
  min_pct?: number
  max_pct?: number
}

// Switch-entity (stopcontact, smart plug, relay). Gebruikt voor hardware als
// koelmotoren, verwarming, pompen, ventilatoren, waterkokers.
export interface HaSwitch {
  id: number
  label: string
  entity: string
}

export interface HaInst {
  enabled: boolean              // hoofdschakelaar sensoren (bestaand gedrag)
  sensors: HaSensor[]
  climates_enabled?: boolean
  climates?: HaClimate[]
  lights_enabled?: boolean
  lights?: HaLight[]
  switches_enabled?: boolean
  switches?: HaSwitch[]
  // ── CO₂-cilinder weegsensor ──────────────────────────────────────────────
  // Eén sensor die het gewicht van de CO₂-fles meet. Gebruikt bij carbonisatie
  // om het verbruik live te volgen. `co2_unit` bepaalt hoe de sensorwaarde
  // geïnterpreteerd wordt (kg of gram); intern rekent de app altijd in gram.
  co2_enabled?: boolean
  co2_entity?: string           // entity_id (sensor.*) van de weegschaal
  co2_unit?: 'kg' | 'g'         // eenheid die de sensor rapporteert
  // ── Druk per tank ─────────────────────────────────────────────────────────
  // Overdruk in de tank, voor het koolzuur bij het afvullen (CCP 1). Een eigen
  // lijst, los van `sensors` (temperatuur): wat de server als temperatuur
  // leest, blijft temperatuur.
  druk_sensors?: HaDrukSensor[]
  // Retoursensoren voor heet water bij reinigen (1.13.56): `tank` leeg = alle
  // tanks (één sensor in de retour naar de heetwatertank).
  retour_sensors?: HaRetourSensor[]
  // ── Temperatuurbewaking ──────────────────────────────────────────────────
  // Drempelwaarden voor het beoordelen van de automatische metingen; de
  // rekenregels staan in src/utils/tankbewaking.ts (server.py spiegelt ze).
  bewaking?: TankBewakingInst
  // ── Airco voor de tanks ──────────────────────────────────────────────────
  // De airco van de ruimte bijzetten (koelen of verwarmen) als een tank zijn
  // setpoint niet haalt met zijn eigen koeling of verwarming. De server regelt
  // het (`_ruimteklimaat_tick`); opslagvorm en defaults in src/utils/ruimteklimaat.ts.
  ruimteklimaat?: RuimteklimaatInst
}

export type KlimaatRichting = 'koelen' | 'verwarmen' | 'beide'

export interface RuimteklimaatInst {
  enabled?: boolean
  entity?: string             // climate.* — de airco in de ruimte van de tanks
  richting?: KlimaatRichting  // wat hij mag doen (standaard koelen)
  koelen_tot?: number         // °C waarop hij koelt (standaard 18; nooit kouder dan de warmste tank)
  verwarmen_tot?: number      // °C waarop hij verwarmt (standaard 20; nooit warmer dan de tank die warmte vraagt)
  tanks?: string[]            // tanks in de ruimte van de airco; leeg = alle tanks met een sensor
  start_marge?: number        // °C naast het doel
  start_min?: number          // minuten dat het zo blijft
  herstel?: number            // °C/uur — nadert hij sneller, dan haalt de tank het zelf
  stop_marge?: number         // °C van het doel waarbinnen hij weer uit mag
  stop_min?: number           // minuten dat het zo moet blijven
}

// Zie `BewakingInst` in src/utils/tankbewaking.ts — daar staat ook wat elke
// drempel betekent en welke default geldt. Hier alleen als opslagvorm.
export interface TankBewakingInst {
  enabled?: boolean
  tolerantie?: number
  duur_min?: number
  alarm_marge?: number
  instel_uren?: number
  trend_c_per_uur?: number
  trend_uren?: number
  wegloop_min?: number
  sensor_stil_min?: number
}

// Een geconstateerde temperatuurstoring op een tank. De server-tick opent er
// één zodra de bewaking iets meldenswaardigs ziet en sluit hem weer zodra de
// tank terug in de band is; de app toont de open regels als banner en de
// gesloten regels als geschiedenis bij de batch.
export interface TankAlarm {
  id: number
  batch_id: number
  tank: string
  soort: 'waarschuwing' | 'alarm' | 'sensor_stil'
  reden: 'band' | 'wegloop' | 'sensor' | 'nooit_bereikt' | null
  gestart_op: string            // ISO-timestamp van het openen
  doel: number | null           // doeltemperatuur op dat moment
  temp: number | null           // gemeten temperatuur bij het openen
  afwijking: number | null      // temp − doel
  trend_per_uur?: number | null // gemeten beweging (°C/uur) bij het openen
  // Bijgewerkt zolang het alarm openstaat: de zwaarste waarneming tot nu toe.
  piek_afwijking?: number | null
  laatste_op?: string           // ISO-timestamp van de laatste waarneming
  hersteld_op?: string | null   // ISO-timestamp van het herstel (null = open)
  hersteld_temp?: number | null
  genotificeerd?: boolean       // push verstuurd voor `soort`
  bevestigd?: boolean           // handmatig weggeklikt in de app
}

// Meldingsinstellingen. Eén centrale plek voor notificaties die de app via
// Home Assistant naar een gebruiker stuurt. Nu gebruikt voor de carbonisatie-
// melding (CO₂-doel bereikt); later herbruikbaar voor andere meldingen.
// `notify_service` is het deel ná `notify.` (bv. `mobile_app_iphone`).
export interface NotificatieInst {
  enabled: boolean              // HA-push-melding aan/uit
  notify_service: string        // notify-service naam (zonder `notify.`-prefix)
  on_screen?: boolean           // scherm-melding in de app tonen (default aan)
}

// Cold-crash preset dat via het Dashboard per tank getriggerd kan worden.
// De knop zet de climate-entity op `target_temp`, zet de batch-status op
// 'Conditioneren' en noteert de metadata op de batch. `ramp_per_uur` is
// een referentiewaarde die op de card getoond wordt; een eigenlijke actieve
// ramp-controller is er (nog) niet.
export interface ColdcrashInst {
  enabled: boolean
  target_temp: number     // °C doeltemperatuur (typisch 1–4)
  ramp_per_uur: number    // °C per uur daling (typisch 0.5–2)
}

// Globale planning-defaults. `conditioneren_dagen` wordt opgeteld bij de som
// van de vergistingsstappen wanneer de gebruiker in Planning/BatchInfo op
// "Bereken" klikt om tanktijd te vullen.
export interface PlanningInst {
  conditioneren_dagen: number
}

// 'intern_gebruik' is verhuisd naar Uitlevering (type_uitlevering = 'intern'),
// omdat het daadwerkelijk een AGP-exit is waarvoor accijns verschuldigd is.
export type AfboekingReden = 'vermis' | 'vernietiging' | 'overig'

// Bijlage-referentie (opgeslagen bestand op server via /api/upload)
export interface AfboekingBijlage {
  naam: string        // originele bestandsnaam (zoals door gebruiker geüpload)
  bestand: string     // unieke bestandsnaam op server (onder /data/inkoop_facturen/)
  type?: string       // mime (v2.4)
  rol?: 'douane_verklaring' | 'bewijs'  // v2.4: rol binnen vernietigingsflow
  geupload_op?: string                   // v2.4
}

export type VernietigingStatus = 'aangevraagd' | 'toegestaan' | 'uitgevoerd'

export interface Afboeking {
  id: number
  afvulling_id: number
  batch_id: number
  datum: string
  aantal: number
  reden: AfboekingReden
  opmerking: string
  /**
   * Waar het bier lag toen het brak, vermist raakte of vernietigd werd.
   * Bepaalt twee dingen: van wélke locatie de voorraad afgaat, en of er
   * accijns verschuldigd wordt — dat laatste alleen vanuit de AGP, want
   * daarbuiten is de heffing bij de uitslag al gedaan.
   *
   * Ontbreekt op records van vóór v1.12.52; die gelden als AGP, zoals de app
   * ze toen ook behandelde.
   */
  bron_locatie_id?: number
  created_at?: string
  // ── Bijzondere mutaties (vernietiging) ─────────────────────────────────────
  // Legacy (M-1, pre-v2.4) — backward compat met oude afboekingen:
  toestemming_douane?: boolean    // vinkje: Douane-toestemming aanwezig
  toestemming_datum?: string      // datum waarop toestemming is verleend (YYYY-MM-DD)
  kenmerk_douane?: string         // referentienummer/kenmerk van Douane
  // v2.4: voorcalculatie accijns op moment van afboeking
  voorcalc_accijns_per_eenheid?: number
  voorcalc_accijns_totaal?: number
  // Bij reden 'vermis' wordt de accijns niet alleen voorgecalculeerd maar ook
  // echt geboekt: id van het bijbehorende AccijnsRecord (zie utils/afboeking.ts)
  accijns_record_id?: number
  // v2.4: gedetailleerde vernietigingsflow vanuit schorsingsregeling
  vernietiging_status?: VernietigingStatus
  verklaring_ingediend_op?: string
  toestemming_ontvangen_op?: string
  uitgevoerd_op?: string
  bijlagen?: AfboekingBijlage[]   // foto's/PDF's (legacy + v2.4)
}

// ── AGP Compliance Types ─────────────────────────────────────────────────────

export interface Inventarisatie {
  id: number
  datum: string
  type: 'ingredienten' | 'bier' | 'volledig'
  status: 'open' | 'afgerond'
  tellingen: InventarisatieTelling[]
  opmerkingen?: string
}

export interface InventarisatieTelling {
  id: number
  ref_type: 'lot' | 'afvulling'
  ref_id: number
  naam?: string
  administratief: number
  geteld: number
  verschil: number
  verklaring?: string
  eenheid?: string
  // Voorcalculatie accijns van het verschil (Douane v2.4 §7.3): negatief = tekort/vermis.
  voorcalc_accijns_per_eenheid?: number
  accijns_impact?: number
}

export interface AuditEntry {
  id: number
  timestamp: string
  entiteit: string
  entiteit_id: number
  actie: 'aangemaakt' | 'gewijzigd' | 'verwijderd' | 'ingelogd'
  velden?: Record<string, {oud?: any, nieuw?: any}>
  omschrijving?: string
  gebruiker?: string
}

export interface HAUser {
  id: string
  name: string
  is_admin: boolean
  is_owner: boolean
}

export type AccijnsAangifteStatus = 'open' | 'berekend' | 'ingediend' | 'betaald'

export type ControleStatus = 'open' | 'akkoord' | 'opmerkingen'

export interface AangifteControle {
  // Vastlegging tweede-paar-ogen-controle (Douane v2.4 §12.2/§12.4).
  // Wie wat deed is de ingelogde gebruiker (whoami) op dat moment; de
  // controleur kies je uit het rollenbeheer (of typ je bij geen gebruikers).
  reviewer?: string                 // naam van de controleur (geen standaardnaam)
  controle_datum?: string           // ISO timestamp van akkoord/opmerkingen
  controle_status?: ControleStatus  // open / akkoord / opmerkingen
  bevindingen?: string              // vrij tekstveld met opmerkingen of 'geen bijzonderheden'
  berekend_door?: string            // wie de controle aanvroeg ("Vraag controle aan")
  controle_door?: string            // wie het akkoord/de opmerkingen vastlegde
  ingediend_door?: string           // wie de aangifte als ingediend markeerde
  // Controleur = berekenaar/indiener (eenmanszaak): akkoord met "toch akkoord"
  // en verplichte bevindingen (utils/aangifteStappen.ts, controleBlokkade).
  zelfde_persoon_akkoord?: boolean
}

export interface AccijnsAangifte extends AangifteControle {
  maand: string
  status: AccijnsAangifteStatus
  berekend_datum?: string
  ingediend_datum?: string
  betaald_datum?: string
  bedrag?: number                   // maandtotaal in euro's, vastgelegd bij indienen
}

// ── NVWA/HACCP Compliance Types ─────────────────────────────────────────────

export type SchoonmaakFrequentie = 'dagelijks' | 'wekelijks' | 'maandelijks' | 'per_batch' | 'anders'

export interface SchoonmaakTaak {
  id: number
  naam: string
  omschrijving?: string
  frequentie: SchoonmaakFrequentie
  locatie?: string
  tank_id?: string
  verantwoordelijke?: string
  actief?: boolean
}

export interface SchoonmaakLog {
  id: number
  taak_id: number
  datum: string
  uitgevoerd_door: string
  opmerking?: string
  middel?: string
  cip?: boolean
  /** De middelen met concentratie, pH van het naspoelwater en retourtemperatuur (1.13.56). */
  stappen?: ReinigingStap[]
}

export type CCPCategorie = 'koken' | 'koelen' | 'vergisting' | 'verpakken' | 'opslag' | 'overig'

export interface CCPDefinitie {
  id: number
  naam: string
  categorie: CCPCategorie
  kritische_grens: string
  grens_min?: number
  grens_max?: number
  eenheid?: string
  monitoring_methode?: string
  corrigerende_actie?: string
  actief?: boolean
}

export interface CCPMeting {
  id: number
  ccp_id: number
  batch_id: number
  datum: string
  waarde: number
  eenheid?: string
  binnen_limiet: boolean
  uitgevoerd_door?: string
  opmerking?: string
  corrigerende_actie?: string
}

export type CAPAStatus = 'open' | 'in_behandeling' | 'afgerond'

export interface CorrigierendeActie {
  id: number
  datum: string
  omschrijving: string
  oorzaak?: string
  actie: string
  verantwoordelijke?: string
  status: CAPAStatus
  afgerond_datum?: string
  batch_id?: number
  ccp_meting_id?: number
  // Herkomst, zodat de rapportage onderscheid kan maken tussen een gewone
  // CCP-meting en de drie kritische beheerspunten.
  bron?: 'meting' | 'ccp1' | 'ccp2' | 'ccp3' | 'afwijking' | 'trace'
  afwijking_id?: number
  sessie_id?: number
  vrijgave_id?: number
  sluitcontrole_id?: number
  etiketcontrole_id?: number
  trace_oefening_id?: number
}

export interface WaterkwaliteitTest {
  id: number
  datum: string
  bron?: string
  ph?: number
  hardheid?: number
  chlor?: number
  resultaat: 'goed' | 'afwijkend'
  opmerking?: string
  uitgevoerd_door?: string
}

export interface OngedierteLog {
  id: number
  datum: string
  type: 'controle' | 'waarneming'
  locatie?: string
  bevinding?: string
  actie?: string
  uitgevoerd_door?: string
}

export interface Opleiding {
  id: number
  medewerker: string
  onderwerp: string
  datum: string
  geldig_tot?: string
  certificaat?: string
  opmerking?: string
}

// ── HACCP kritische beheerspunten (handboek hoofdstuk 9 + bijlage A) ────────
// De drie CCP's uit het voedselveiligheidsplan, verweven in de batch-workflow:
//   CCP 1 = vrijgave voor afvullen (nagisting/overdruk in de verpakking)
//   CCP 2 = sluiten van de verpakking (lekdichtheid)
//   CCP 3 = etiketcontrole (allergenendeclaratie)
// Alle drie zijn server-side append-only: een opgeslagen registratie is bewijs
// en wordt nooit overschreven. Een correctie is een nieuwe registratie die via
// `vervangt_id` naar de oude verwijst.

// Automatisch vastgelegde ondertekening. Nooit handmatig invulbaar — een
// registratie met een door de gebruiker gekozen tijdstip is waardeloos als
// bewijs (bijlage A.1).
export interface Paraaf {
  gebruiker: string
  rol?: string
  // ISO-timestamp, gezet op het moment van vastleggen.
  tijdstip: string
  // Herkomst van de gebruikersnaam: 'whoami' = server bevestigde de
  // ingress-/sessiegebruiker, 'onbekend' = buiten HA zonder gebruiker.
  bron: 'whoami' | 'onbekend'
}

// Foto of document bij een CCP-registratie (via POST /api/upload). Een foto van
// een afwijkende sluiting of een verkeerd etiket is achteraf het beste bewijs.
export interface HaccpBijlage {
  naam: string
  bestand: string
  type?: string
  rol?: 'sluiting' | 'etiket' | 'afwijking' | 'overig'
  geupload_op?: string
}

export type RisicoKlasse = 'standaard' | 'verhoogd'

// Markering per ingrediënt (of als default per ingrediënttype):
//   'ongekookt'       vers fruit, hout, ongekookte adjunct — komt ná de
//                     afdodingsstap in het bier en brengt eigen microflora mee.
//                     → verhoogd risico (7 dagen stabiel) én THT 3 maanden.
//   'gepasteuriseerd' purée in aseptische verpakking — beheerste
//                     microbiologische status. → standaard risico, THT 6 maanden.
//   undefined         geen bijzondere toevoeging. Dry-hop met gedroogde hop
//                     valt hier bewust onder: hop is antimicrobieel en anders
//                     zou vrijwel elke gehopte batch in het zware regime vallen.
export type ToevoegingSoort = 'ongekookt' | 'gepasteuriseerd'

export type VrijgaveOordeel = 'vrijgegeven' | 'niet_vrijgegeven'

// CCP 1 — vrijgave voor afvullen. Het belangrijkste formulier van het systeem:
// zodra het bier in een gesloten verpakking zit is er geen stap meer die
// nagisting kan tegenhouden.
export interface HaccpVrijgave {
  id: number
  batch_id: number
  datum: string
  // Hoe beoordeeld. 'ff_paar' (vanaf 1.13.49, `beoordeelCcp1`): forceertest +
  // twee tankmetingen met minstens `stabiel_min_uur` ertussen. Leeg = de oude
  // regel met risicoklasse, dagen stabiel, drukproef en smaakoordeel; die
  // records blijven geldig en leesbaar.
  methode?: 'ff_paar'
  // Oude regel (snapshot): risicoklasse en dagen stabiel.
  risico_klasse?: RisicoKlasse
  risico_redenen?: string[]
  vereiste_dagen_stabiel?: number
  dagen_stabiel?: number
  stabiel_ok: boolean
  // De twee tankmetingen waarop de stabiliteit beoordeeld is, bevroren
  // ('JJJJ-MM-DDTUU:MM', lokale tijd zoals in de metingenlijst).
  tank_sg_1?: number
  tank_sg_1_op?: string
  tank_sg_2?: number
  tank_sg_2_op?: string
  stabiel_uren?: number
  stabiel_verschil?: number
  stabiel_min_uur?: number
  stabiel_tolerantie?: number
  // Forceertest (forced fermentation): hoe ver het bier kán uitgisten.
  // `ff_dichtheid_tank` = de laatste tankmeting, `ff_verschil` = tank − test
  // (oude records: het absolute verschil).
  ff_uitgevoerd: boolean
  ff_dichtheid_tank?: number
  ff_dichtheid_ff?: number
  ff_verschil?: number
  ff_marge?: number
  ff_ok?: boolean
  // Oude regel: 30 °C-monster op drukopbouw (alleen bij verhoogd risico).
  druk30_uitgevoerd?: boolean
  druk30_waarneming?: string
  druk30_ok?: boolean
  // Oude regel: smaakoordeel bij de vrijgave (nu bij de warm-houdtest).
  sensorisch?: string
  sensorisch_ok?: boolean
  oordeel: VrijgaveOordeel
  // Wat het systeem voorstelde op grond van de criteria. Wijkt `oordeel`
  // hiervan af, dan hoort er een afwijkingsregistratie bij.
  oordeel_voorgesteld: VrijgaveOordeel
  afwijking_id?: number
  herbeoordeling_datum?: string
  vervangt_id?: number
  opmerking?: string
  bijlagen?: HaccpBijlage[]
  paraaf: Paraaf
}

export type AfvulSessieStatus = 'open' | 'afgesloten' | 'afgebroken'

// THT-klasse volgens hoofdstuk 3.3 van het handboek.
export type ThtKlasse = 'geen' | 'm3' | 'm6' | 'm9'

// Eén afvulmoment binnen een batch, met eigen lotcode. Eén tank wordt vaak in
// meerdere sessies afgevuld; zonder sessie-aanduiding moet bij een
// sluitprobleem de hele batch terug in plaats van alleen de betrokken sessie.
export interface AfvulSessie {
  id: number
  batch_id: number
  sessie_nr: number
  // L<batchnummer>-B<n>, bijvoorbeeld L2431-B1.
  lotcode: string
  // Verplichte koppeling: geen sessie zonder vrijgegeven CCP 1.
  vrijgave_id: number
  verpakking_id?: number
  verpakking_naam?: string
  verpakking_type?: string
  start: string
  eind?: string
  status: AfvulSessieStatus
  // Verplicht bevestigd voordat de sessie kan starten.
  reiniging_bevestigd: boolean
  // Automatisch berekend en bevroren; null = geen THT (≥ 10 % vol).
  tht?: string | null
  tht_maanden?: number | null
  tht_klasse?: ThtKlasse
  tht_handmatig?: boolean
  // Verplicht wanneer de berekende THT handmatig is overschreven.
  tht_reden?: string
  start_paraaf: Paraaf
  afgesloten_paraaf?: Paraaf
  // In één keer achteraf vastgelegd in plaats van live meegelopen: start, eind
  // en de controlemomenten zijn dan opgegeven tijden, geen kloktijden.
  achteraf?: boolean
  opmerking?: string
  // Welke CCP 2 bij deze sessie hoort, bevroren bij het aanmaken
  // (`ccp2Voor` in utils/haccp.ts). Leeg = van vóór 1.13.51: sluitcontrole.
  ccp2?: Ccp2Soort
  // CCP 1, grens (c): het koolzuur bij het afvullen (flessen). Uit de druk
  // van de tank (overdruk, bar) en de temperatuur, bevroren bij het aanmaken.
  co2_druk_bar?: number
  co2_temp_c?: number
  co2_volumes?: number
  co2_max?: number
  co2_bron?: 'sensor' | 'handmatig'
  // Boven de grens toch afgevuld: alleen met een afwijking.
  co2_afwijking_id?: number
  // SG bij het afvullen — de warm-houdtest vergelijkt daarmee.
  sg_afvullen?: number
  // Lot van de flessen en de kroonkurken (traceerbaarheid; de volgende sessie
  // van dezelfde verpakking stelt ze voor).
  flessenlot?: string
  kroonkurkenlot?: string
  // Klapflessen tijdens het vullen of afdoppen (vaste procedure, geen CCP).
  klapflessen?: {aantal: number; vernietigd: number; gereinigd: boolean}
  // Quarantaine (1.13.52), bevroren bij het aanmaken: zoveel dagen na het
  // afvullen beoordeel je de warm bewaarde flessen (houdtest); tot de vrijgave
  // voor verkoop is het bier niet te koop. 0 of leeg = geen quarantaine.
  houdtest_dagen?: number
  // Houdtestflessen apart gezet bij deze sessie: twee warm voor de test, twee
  // koel voor klachten (bij alleen fusten vier flessen uit dezelfde tank). Eén
  // sessie per batch is genoeg.
  houdtest_flessen?: boolean
  // Wanneer het etiket erop gaat, bevroren bij het aanmaken: bij het afvullen
  // (CCP 3 in de sessie) of na de vrijgave voor verkoop. Leeg = bij het afvullen.
  etiketteren?: Etiketteren
}

// Wanneer het etiket op de fles of het fust gaat (`haccp_instellingen.etiketteren`).
export type Etiketteren = 'afvullen' | 'na_vrijgave'

// Een reinigings- of desinfectiemiddel van de brouwerij (1.13.56,
// utils/reinigingsmiddelen.ts). Een desinfectiemiddel heeft een
// Ctgb-toelating (productsoort 4) met een einddatum; heet water is
// `thermisch` en heeft er geen nodig.
export interface ReinigingsMiddel {
  id: number
  naam: string
  soort: 'alkalisch' | 'zuur' | 'desinfectie' | 'thermisch' | 'overig'
  /** Waarvoor (vrije tekst uit het plan: "tanks, vuller, onderdelen"). */
  waarvoor?: string
  ctgb_nummer?: string
  /** JJJJ-MM-DD. */
  ctgb_geldig_tot?: string
  onverdund?: boolean
  dosering_min_pct?: number
  dosering_max_pct?: number
  temp_min_c?: number
  temp_max_c?: number
  contacttijd_min?: number
  /** Moet er na dit middel nagespoeld worden (tot pH = leidingwater)? */
  naspoelen: boolean
  gearchiveerd?: boolean
}

// "Er is iets mis" (1.13.55, utils/incident.ts): een klacht of incident bij
// een batch. Kwaliteit (smaak, schuim, helderheid) = vastleggen en afhandelen;
// veiligheid (druk, glas, allergeen, chemisch …) = blokkeren, afnemers zoeken,
// binnen 4 uur de NVWA melden, afnemers waarschuwen, vernietigen, oorzaak.
// Bewust niet append-only: een incident loopt door tot het is afgesloten (de
// serveraudit legt elke wijziging vast).
export type IncidentSoort = 'kwaliteit' | 'veiligheid'
export type IncidentGevaar = 'druk' | 'glas' | 'allergeen' | 'chemisch' | 'microbiologisch' | 'anders'
export type IncidentBron = 'klant' | 'eigen' | 'leverancier' | 'anders'
export interface HaccpIncident {
  id: number
  batch_id: number
  /** De afvulsessies (lotcodes) die het raakt; leeg = de hele batch. */
  sessie_ids: number[]
  /** Bevroren bij het vastleggen: de lotcodes zoals ze toen heetten. */
  lotcodes: string[]
  soort: IncidentSoort
  gevaar?: IncidentGevaar
  bron: IncidentBron
  /** Wie het meldde (klant, collega, leverancier). */
  melder?: string
  klant_id?: number
  omschrijving: string
  /** Wanneer de brouwerij het wist (ISO) — hier begint de 4-uursklok. */
  ontdekt_op: string
  /** Wat de bewaarfles liet zien. */
  bewaarfles?: string
  /** Veiligheid: de voorraad van deze lotcodes is geblokkeerd (ISO). */
  geblokkeerd_op?: string
  /** Veiligheid: wanneer de NVWA gemeld is (ISO) en met welk kenmerk. */
  nvwa_gemeld_op?: string
  nvwa_kenmerk?: string
  /** Veiligheid: wanneer de afnemers gewaarschuwd zijn (ISO). */
  afnemers_gewaarschuwd_op?: string
  /** Kwaliteit: hoe de klant gecompenseerd is. */
  afhandeling?: string
  oorzaak?: string
  maatregel?: string
  status: 'open' | 'afgesloten'
  afgesloten_op?: string
  /** Het vermoeden bleek onterecht: de blokkade is opgeheven. */
  onterecht?: boolean
  paraaf: Paraaf
  afgesloten_paraaf?: Paraaf
}

// De vrijgave voor verkoop na de houdtest (1.13.52), één record per
// beoordeling van een batch. Append-only, net als de andere CCP-registraties:
// een correctie is een nieuw record.
export interface VerkoopVrijgave {
  id: number
  batch_id: number
  // Dag van de beoordeling (YYYY-MM-DD).
  datum: string
  // De eerste afvuldag van de batch en de houdtest van dat moment.
  afgevuld_op: string
  houdtest_dagen: number
  // SG bij het afvullen en van een warm bewaarde fles: zakt hij meer dan de
  // marge, dan gist het bier na in de fles.
  sg_afvullen?: number
  sg_warm?: number
  sg_verschil?: number
  sg_marge: number
  // Bij het openen geen overdruk of gushing; geur en smaak in orde.
  druk_ok: boolean
  smaak_ok: boolean
  oordeel: 'vrijgegeven' | 'afgekeurd'
  // Wat de regels zeiden: 'groen' = alles in orde, 'rood' = nagisting of te
  // vroeg (vrijgeven alleen met een afwijking), 'onvolledig' = niet alles
  // beoordeeld (alleen bij afkeuren).
  oordeel_voorgesteld: 'groen' | 'rood' | 'onvolledig'
  afwijking_id?: number
  opmerking?: string
  paraaf: Paraaf
}

// CCP 2 per verpakking: lege flessen inspecteren (fles), de sluiting
// controleren (blik, of fles als de brouwerij dat zo kiest), of geen CCP 2 (fust).
export type Ccp2Soort = 'lege_flessen' | 'sluitcontrole' | 'geen'

export type SluitAanleiding = 'start' | 'halfuur' | 'na_verstelling' | 'einde'
export type ControleResultaat = 'goedgekeurd' | 'afgekeurd'

// Voorbereid voor de felsnaadmicrometer (handboek actiepunt 3, nog niet
// aangeschaft). Bewust een open lijst met vrije `key`, zodat naadhoogte,
// naaddikte, body hook, cover hook en overlap later toegevoegd kunnen worden
// zonder migratie of nieuwe velden op SluitControle.
export interface SluitMeting {
  key: string
  waarde: number
  eenheid?: string
  grens_min?: number
  grens_max?: number
  binnen_limiet?: boolean
}

// CCP 2 — sluitcontrole. Na het sluiten wordt niet meer gecontroleerd of de
// verpakking dicht is; dit is het laatste moment.
export interface SluitControle {
  id: number
  sessie_id: number
  batch_id: number
  // 'lege_flessen' = CCP 2 als inspectie van de lege flessen (één per
  // sessie): elke fles tegen het licht, `afgekeurd_aantal` eruit. Leeg = een
  // sluitcontrole zoals hieronder.
  methode?: 'lege_flessen'
  afgekeurd_aantal?: number
  aanleiding: SluitAanleiding
  visueel_ok: boolean
  // Verplicht bij blik; null/undefined bij fles en fust.
  omkeerproef_ok?: boolean | null
  // Kroonkurk (fles). De flesmond wordt vóór het kurken beoordeeld: een
  // schilfer of haarscheurtje maakt een gasdichte sluiting onmogelijk én
  // levert glas in het product op. De draaitest toetst of het schort ver
  // genoeg onder de kraag is getrokken.
  flesmond_ok?: boolean | null
  draaitest_ok?: boolean | null
  // Verplicht vast te leggen bij aanleiding 'na_verstelling'.
  rolinstelling?: string
  // Wanneer de controle is uitgevoerd. Leeg = op het moment van vastleggen.
  // Wie en wanneer er is vastgelegd staat in `paraaf` en blijft automatisch:
  // achteraf invoeren mag, de paraaf vervalsen niet.
  uitgevoerd_op?: string
  resultaat: ControleResultaat
  metingen?: SluitMeting[]
  // Afvullingen die door deze afkeuring geblokkeerd zijn.
  geblokkeerde_afvulling_ids?: number[]
  capa_id?: number
  opmerking?: string
  bijlagen?: HaccpBijlage[]
  paraaf: Paraaf
}

export type EtiketAanleiding = 'start' | 'rolwissel'

// CCP 3 — etiketcontrole. Het etiket is het laatste en enige moment waarop een
// consument met een allergie gewaarschuwd wordt.
// AI-controle van de etiketfoto bij CCP 3 (1.13.54, utils/etiketCheck.ts):
// wat Claude op de foto las en hoe dat tegen de sessie, de batch en de
// receptuur uitviel. De vinkjes blijven handwerk.
export type EtiketAiOordeel = 'klopt' | 'wijkt_af' | 'niet_gezien' | 'onbekend'
export interface EtiketAiCheck {
  /** Wanneer de foto gelezen is (ISO). */
  op: string
  model?: string
  lezing?: {
    leesbaar: boolean
    benaming: string
    inhoud: string
    lotcode: string
    tht: string
    tht_tekst: string
    alleen_maand: boolean
    alcohol: number | null
    allergenen_zichtbaar: boolean
    allergenen: Allergeen[]
    allergenen_tekst: string
    opmerking: string
  }
  oordeel?: Record<'lotcode' | 'tht' | 'alcohol' | 'allergenen', EtiketAiOordeel>
  /** Vastgelegd terwijl de AI een verschil zag. */
  toch_vastgelegd?: boolean
  /** De foto kon niet gelezen worden (i18n-sleutel van de fout). */
  fout?: string
}

export interface EtiketControle {
  id: number
  sessie_id: number
  batch_id: number
  product_id: number
  etiket_artikel?: string
  // Legacy (vóór 1.13.53): de etiketversie van het product.
  etiket_versie?: string
  aanleiding: EtiketAanleiding
  // Wanneer de controle is uitgevoerd; leeg = op het moment van vastleggen.
  uitgevoerd_op?: string
  // Snapshots op moment van controle — de vergelijking moet achteraf
  // reproduceerbaar zijn, ook als recept of etiket later wijzigt.
  allergenen_recept: Allergeen[]
  allergenen_etiket: Allergeen[]
  allergenen_gelijk: boolean
  lotcode_ok: boolean
  tht_ok: boolean
  alcohol_ok: boolean
  // Snapshots bij de controle (vanaf v1.12.90; oudere records hebben ze niet).
  // Legacy (v1.12.90–1.13.52): de versie op de rol en de verwachte versie.
  etiket_versie_gelezen?: string
  etiket_versie_verwacht?: string
  abv_batch?: number
  abv_etiket_verwacht?: number
  abv_marge?: number
  resultaat: ControleResultaat
  afwijking_id?: number
  capa_id?: number
  opmerking?: string
  bijlagen?: HaccpBijlage[]
  /** De AI-controle van de etiketfoto (vanaf 1.13.54). */
  ai_check?: EtiketAiCheck
  paraaf: Paraaf
}

// Waar in de workflow een blokkade is omzeild.
export type AfwijkingBron =
  | 'ccp1_vrijgave' | 'ccp2_sluitcontrole' | 'ccp3_etiket'
  | 'sessie_start' | 'sessie_afsluiten' | 'fase_afvullen' | 'houdtest'

// Expliciete afwijkingsregistratie: de enige manier om langs een harde
// blokkade te komen. Het moet mogelijk zijn — er kan een goede reden zijn —
// maar het mag nooit onzichtbaar gebeuren (handboek A.6).
export interface HaccpAfwijking {
  id: number
  datum: string
  bron: AfwijkingBron
  // Machineleesbare codes uit de blokkadecontrole, plus de gerenderde tekst
  // zoals die op dat moment aan de gebruiker getoond is.
  blokkade_codes: string[]
  blokkade_omschrijving: string
  batch_id?: number
  sessie_id?: number
  onderbouwing: string
  bijlagen?: HaccpBijlage[]
  capa_id?: number
  paraaf: Paraaf
}

// ── Traceerbaarheid en recall (handboek hoofdstuk 11) ───────────────────────
// Traceerbaarheid is geen zoekfunctie maar een aantoonbaar beheerste
// procedure: het handboek vraagt om een periodieke traceeroefening waarvan
// vastligt wanneer hij is gedaan, door wie, welke partij is gevolgd, hoeveel
// van die partij verantwoord kon worden en wat de conclusie was.

export type TraceRichting = 'vooruit' | 'terug'

// Vastgelegde traceeroefening (mock recall). Append-only: het is bewijs
// richting de NVWA. Een correctie is een nieuwe registratie met `vervangt_id`.
export interface TraceOefening {
  id: number
  datum: string
  richting: TraceRichting
  // Waarop is gezocht: leverancierslotnummer (vooruit) of batch/lotcode (terug).
  zoekterm: string
  // Snapshot van de omvang op het moment van de oefening. Bevroren, zodat een
  // latere uitlevering de historische registratie niet verandert.
  aantal_batches: number
  aantal_lots: number
  aantal_lotcodes: number
  aantal_afnemers: number
  lotcodes?: string[]
  // Massabalans: verantwoorde eenheden ten opzichte van het afgevulde aantal.
  geproduceerd: number
  verantwoord: number
  verantwoord_pct: number
  // Traceergaten die bij deze oefening zichtbaar waren (i18n-sleutels +
  // aantallen), zodat achteraf blijkt dat ze bekend waren.
  gaten?: {code: string; aantal: number}[]
  // Doorlooptijd van de oefening in minuten — het handboek stelt een
  // maximum aan hoe lang traceren mag duren.
  duur_minuten?: number
  conclusie: string
  // Openstaande maatregel wanneer de oefening niet volledig was.
  capa_id?: number
  vervangt_id?: number
  paraaf: Paraaf
}

// Marges en beleid achter de CCP-beoordelingen. Beheer-only: dit zijn de
// kritische grenzen uit het handboek, geen dagelijkse werkinstellingen.
export interface HaccpInst {
  // CCP 1: twee tankmetingen met minstens zoveel uur ertussen…
  stabiel_min_uur: number
  // …mogen hooguit zoveel verschillen (SG).
  stabiel_tolerantie_sg: number
  // Hoeveel de tank hooguit boven de forceertest mag staan (SG).
  ff_marge_sg: number
  // CCP 1, grens (c): hooguit zoveel volumes CO2 bij het afvullen in flessen
  // (wat de fles aankan). 0 = niet toetsen.
  co2_max_volumes: number
  // CCP 2 bij flessen: de lege flessen inspecteren (standaard) of de sluiting
  // elk halfuur controleren. Blik houdt altijd de sluitcontrole, fust heeft
  // geen CCP 2.
  ccp2_fles: 'lege_flessen' | 'sluitcontrole'
  // Quarantaine: na zoveel dagen de houdtest en de vrijgave voor verkoop.
  // 0 = geen quarantaine.
  houdtest_dagen: number
  // Hoeveel de SG van een warme fles hooguit onder die bij het afvullen mag
  // liggen.
  houdtest_sg_marge: number
  // Wanneer het etiket erop gaat.
  etiketteren: Etiketteren
  tht_maanden_standaard: number
  tht_maanden_gepasteuriseerd: number
  tht_maanden_ongekookt: number
  // Vanaf dit alcoholpercentage vervalt de THT-plicht (bijlage X van
  // Verordening (EU) 1169/2011).
  tht_abv_grens_geen: number
  sluitcontrole_interval_min: number
  // Traceerbaarheid (hoofdstuk 11): hoe vaak de traceeroefening minimaal
  // herhaald moet worden, en binnen hoeveel tijd een partij terug te vinden
  // moet zijn.
  trace_oefening_maanden: number
  trace_max_duur_minuten: number
  // Ondergrens voor de massabalans: hieronder geldt de oefening als niet
  // geslaagd en hoort er een maatregel bij.
  trace_min_verantwoord_pct: number
  // Default-markering per ingrediënttype; per ingrediënt overschreven door
  // Ingredient.haccp_toevoeging.
  toevoeging_per_ing_type?: Record<string, ToevoegingSoort>
  // Verpakkingstypen waarbij de omkeerproef verplicht is (standaard blik).
  omkeerproef_verplicht_types?: string[]
  // Verpakkingstypen met een kroonkurksluiting (standaard fles): daar gelden
  // de flesmond- en draaitestcontrole van CCP 2.
  kroonkurk_verplicht_types?: string[]
}

export type BtwAangifteStatus = 'open' | 'berekend' | 'ingediend' | 'betaald'

export interface BtwAangifte extends AangifteControle {
  // Het controlerecord van een periode. Sleutel = de periodesleutel
  // ('2026-Q3', '2026-M09'); oude records van een maandaangifte heetten
  // '<jaar>-<maandnaam in de schermtaal>' en worden bij de volgende
  // schrijfactie omgezet (utils/aangifteStappen.ts, metBtwControle).
  periode: string
  status: BtwAangifteStatus
  berekend_datum?: string
  ingediend_datum?: string
  betaald_datum?: string
}

// De indiening van een BTW-periode (in dezelfde key `btw_aangiftes`): een
// record mét `periodeKey` betekent "ingediend" (geslotenPeriodeSets in
// utils/btw.ts). Los van het controlerecord hierboven, dat nooit een
// `periodeKey` krijgt.
export interface BtwIngediend {
  id: number
  periodeKey: string
  ingediend_datum: string
  bedrag: number                    // ingediend bedrag in hele euro's; negatief = teruggave
  ingediend_door?: string
}

// Waterprofiel van het bronwater (gereedschap: Waterprofiel). Ionen in mg/L,
// hardheid in °D. Waarden komen uit een gescand waterkwaliteitsrapport of
// handmatige invoer en zijn achteraf bewerkbaar.
export interface WaterProfiel {
  id: number
  naam: string
  bron?: string | null        // waterbedrijf/pompstation uit het rapport
  periode?: string | null     // rapportageperiode, bijv. "Januari - Maart 2026"
  datum: string               // aanmaakdatum YYYY-MM-DD
  ca: number | null
  mg: number | null
  na: number | null
  cl: number | null
  so4: number | null
  hco3: number | null
  ph?: number | null
  hardheid_dh?: number | null
}

// Eigen (gebruikersgedefinieerd) doelprofiel voor brouwwater, naast de
// ingebouwde stijlprofielen in WATER_DOELPROFIELEN. Ionen in mg/L.
export interface WaterDoelprofielEigen {
  id: number
  naam: string
  ca: number | null
  mg: number | null
  na: number | null
  cl: number | null
  so4: number | null
  hco3: number | null
}

// ── Journaal (ERP-plan 2.1) ─────────────────────────────────────────────────
// Onveranderlijke journaalregels, weggeschreven op het moment dat een
// financieel feit definitief wordt: verkoopfactuur uitgereikt, inkoopfactuur
// geboekt, accijns-/BTW-aangifte ingediend. De server dwingt append-only af
// (bestaande regels mogen nooit wijzigen of verdwijnen); correcties gaan
// altijd via een tegenboeking (storno). Rapporten lezen uit het journaal
// i.p.v. live uit de muteerbare factuurlijsten.

export type JournaalDagboek = 'verkoop' | 'inkoop' | 'accijns' | 'btw' | 'memoriaal'

export type JournaalBron =
  | 'verkoop_factuur'
  | 'inkoop_factuur'
  | 'accijns_aangifte'
  | 'btw_aangifte'
  | 'kas'

export interface JournaalRegel {
  id: number
  // Alle regels van één boeking (één brondocument, één moment) delen een
  // boekstuknummer; een storno krijgt een eigen boekstuk.
  boekstuk: number
  geboekt_op: string        // ISO-timestamp van vastlegging (nooit wijzigen)
  datum: string             // documentdatum YYYY-MM-DD (rapportagedatum)
  dagboek: JournaalDagboek
  bron: JournaalBron
  bron_id: number | string  // factuur-id, accijnsmaand ('YYYY-MM') of BTW-periodeKey
  nummer?: string           // factuurnummer van het brondocument
  relatie?: string          // klantnaam / leverancier
  omschrijving: string
  // Uitsplitsing: één regel per BTW-tarief (verkoop) of per
  // kostensoort+tarief+btw_soort (inkoop). Aangifteboekingen hebben één regel.
  btw_tarief?: number
  btw_soort?: 'binnenlands' | 'intracom_eu' | 'import_niet_eu'
  kostensoort?: string
  /** Vrije regel die merch-voorraad aanvult: welk artikel en hoeveel stuks. */
  merch_id?: number | null
  btw_periode?: string      // effectieve BTW-periodeKey (incl. rollover)
  // Bedragen in hele centen (integers) — bewust vooruitlopend op ERP-plan 2.2
  // zodat het journaal nooit een float-migratie nodig heeft. Verkoop positief =
  // omzet, inkoop positief = kosten; creditnota's en storno's zijn negatief.
  netto_cent: number
  btw_cent: number
  bruto_cent: number
  // Boekstuknummer van de boeking die deze regels tegenboekt (alleen op de
  // storno-regels zelf gezet).
  storno_van?: number
  // True op regels die door de eenmalige journaal-opbouw uit bestaande
  // historische data zijn aangemaakt (i.p.v. op het definitief-moment zelf).
  migratie?: boolean
}

// Gebruikers & rollen (ERP-plan 4.2). De server dwingt de rollen af op basis
// van de HA-ingress-gebruiker; zonder configuratie geldt voor iedereen
// `beheer`. Ongeldige rolwaarden worden door de server geweigerd (422).
export type Rol = 'beheer' | 'boekhouding' | 'productie' | 'alleen_lezen'

export interface GebruikersRollen {
  // HA-gebruikersnaam → rol
  gebruikers?: Record<string, Rol>
  // Rol voor gebruikers die niet in `gebruikers` staan (default: beheer)
  standaard_rol?: Rol
}

// Styling van de loginpagina op de directe-toegangspoort. De server rendert
// de pagina hiermee en valideert strikt (escaping, kleur-/afbeeldingspatronen).
export interface LoginInstellingen {
  titel?: string                       // default: app_name of 'BrewAdmin'
  ondertitel?: string
  knop_tekst?: string
  accent?: string                      // hex-kleur, bv. '#b45309'
  achtergrond?: string                 // hex-kleur
  achtergrond_afbeelding?: string | null // data-url (max ~1 MB)
  logo_tonen?: boolean                 // default true (gebruikt app_logo)
}

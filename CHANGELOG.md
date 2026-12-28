# Changelog

All notable changes to this project are documented here.

---

## [1.13.77] — 2026-12-28

### Accijnstarief 2027

- **Minimum per hL:** de standaard is nu € 26,13 in plaats van € 24,17. Volgens de
  tarievenlijst van de Belastingdienst geldt dat minimum sinds 2024 ook voor het
  verlaagde tarief. Staat er nog € 24,17, dan meldt Instellingen → Financieel dat,
  met een knop om het goed te zetten. Het scheelt alleen bij bier tot en met 3,4%.
- **Afronden zoals de Douane:** het alcoholpercentage gaat naar beneden op één
  decimaal (6,27% telt als 6,2%). De maandaangifte telt per alcoholpercentage alles
  bij elkaar op en rondt dat af op hele liters; het verschil staat als aparte regel
  bij de maand. Geldt voor nieuwe boekingen, wat al geboekt is blijft gelijk. Een
  eigen formule rekent zonder afronding.
- **Tarief per jaar loopt door:** een regel vanaf 2027 geldt tot het volgende jaar in
  de lijst. Een regel van vóór 2027 geldt alleen voor dat jaar, zoals altijd.
- Instellingen toont welk tarief er nu geldt en waar het vandaan komt.
- De accijns bij een recept gebruikt het tarief van het lopende jaar.

---

## [1.13.76] — 2026-12-23

### PDF-lezer bijgewerkt

- `pdfjs-dist` van 3.11 naar 5.4: het bekende lek waarmee een kwaadaardige PDF
  code kon uitvoeren is dicht (het riskante deel stond al uit). In de onderdelen
  die de app gebruikt zijn geen bekende lekken meer.
- Facturen, uitbetalingsverslagen en scans zien er hetzelfde uit en leveren
  dezelfde tekst; ook scans in JPEG 2000, JBIG2 en faxformaat.
- De app is ruim 1 MB kleiner.

### Samengevoegd met 1.13.63 t/m 1.13.73

Twee controles van de hele app liepen naast elkaar. Waar ze hetzelfde oplosten
geldt de strengste regel:

- Een doorverwijzing van een winkel of dienst wordt alleen nog gevolgd binnen
  dezelfde host en poort, en nooit van https naar http. Naar een ander adres gaat
  geen verzoek meer (1.13.63 stuurde het zonder sleutel door).
- Houdt een ander veiligheidsincident hetzelfde bier tegen, dan blijft het dicht,
  ook als dat incident al is afgesloten met het gevaar bevestigd.
- Een contant betaalde bon, een factuur die door een creditnota is voldaan en een
  inkoop uit de kas worden nooit aan een banktransactie gekoppeld.
- Een bijlage wordt pas verwijderd nadat de wijziging is opgeslagen, en alleen met
  een geldige bestandsnaam.
- Opslaan bij het sluiten van de app vergelijkt id's op dezelfde manier als de rest
  (`1` en `1.0` zijn hetzelfde record).

---

## [1.13.75] — 2026-12-23

### Bier vrijgeven na een afgekeurde sluitcontrole

- Bier dat door een afgekeurde sluitcontrole (CCP 2) geblokkeerd is, staat
  bovenaan de batch, per lotcode met het aantal dat er nog is. *Vrijgeven* vraagt
  een onderbouwing en legt die met je paraaf vast als afwijking. Dat kon eerder
  nergens, terwijl de app het wel beloofde.
- Rust er ook een veiligheidsincident op het bier, is de houdtest afgekeurd of
  loopt de quarantaine nog, dan blijft het daarvoor dicht.
- Uitslaan van bier dat nog niet vrij is: de melding noemt niet meer altijd de
  sluitcontrole, maar ook quarantaine en het etiket.

---

## [1.13.74] — 2026-12-22

### Hele app nagelopen: fouten, veiligheid en leesbaarheid

**Gegevens gaan niet meer verloren**

- Is de server bij het openen even weg (herstart, 502), dan zegt de app dat en
  laadt vanzelf opnieuw. Eerder telde een mislukte lading soms als "leeg".
- De app sluiten binnen de vijf seconden van "Ongedaan maken": de handeling
  wordt nu ook echt opgeslagen. Staat er nog iets onverzonden, dan vraagt de
  browser het eerst.
- Een tekst met een halve emoji hield het opslaan van die hele lijst tegen.
- Excel-backup: tekens als `&amp;` en `_x000D_` komen ongewijzigd terug, ook
  uit oudere backups.
- Serverbackup: een bijlage die niet veranderde staat nog maar één keer op
  schijf. In `/backup/brewadmin` staan de bijlagen in de map `bijlagen`, naast
  de ZIP's. Bij een volle schijf wordt er toch opgeruimd.
- "Alle data wissen" vergat onder meer tankstatussen, reinigingen en merch.

**Verkoop en webshop**

- De voorraad gaat alleen naar de winkel na een verse import én met de laatste
  stand van andere tabbladen; ook bij "Push alles".
- Een afwijkend verzendadres staat op de bestelling en op de pakbon.
- Een gast met dezelfde naam als een andere klant (ander e-mailadres) komt niet
  meer op diens kaart; de order houdt zijn eigen adres en e-mail.
- Meer picken dan besteld kan niet meer. Een leeg telveld bij merch wordt geen 0.
- Statiegeld retour: niet meer dan er uitstaat, en dubbelklikken maakt geen
  tweede creditnota.
- Een creditnota krijgt zijn eigen mailtekst in plaats van de factuurtekst.

**Boekhouding**

- Een MT940-bestand met meer rekeningen wordt per rekening ingelezen.
- Bij een factuur waar al een bijschrijving aan hangt, biedt de app geen
  herinnering meer aan.
- Een bijlage wordt pas verwijderd als niets er meer naar verwijst.
- Een ingrediënttype hernoemen neemt de ingrediënten, de standaard-BTW en de
  standaardtoevoeging mee. De ingebouwde typen staan vast.

**Productie en HACCP**

- Bij een open veiligheidsincident is ook bier geblokkeerd dat daarna nog wordt
  afgevuld, en een houdtest of een ander incident heft die blokkade niet op.
- Bij CCP 2-afkeur telt ook mee wat in dezelfde minuut is gevuld.
- Data (brouwdag, afvuldag) volgen de dag van hier, niet die van UTC.
- Een tank verwijderen heeft vijf seconden terugweg.

**Veiligheid**

- Alleen het eigen script van de app mag draaien: een script dat via een
  productomschrijving of layout binnenkomt, start niet.
- De doorgang naar WooCommerce, Brewfather en Home Assistant laat alleen de
  aanroepen door die de app gebruikt. Sleutels gaan niet mee bij een
  doorverwijzing naar een andere server.
- Een stilgevallen verbinding houdt de server niet meer bezet; een onverwachte
  fout geeft een nette melding.
- Wie in Home Assistant is verwijderd of uitgezet, verliest zijn sessie op de
  directe poort.
- `dompurify`, `semver` en `brace-expansion` bijgewerkt.

**Schermen**

- Lichtgrijze en oranje tekst is overal minstens 4,5:1.
- HACCP, Ingrediënten en Statiegeld hebben dezelfde tabbladen, op een telefoon
  op één regel en groot genoeg om te tikken.
- Statiegeld en Instellingen passen op een telefoon.
- Vergistingsgrafiek: letters 11 px, datum als dag-maand, geen lege drukas en de
  zoomhint alleen met een muis.
- Ruim 160 invoervelden hebben een naam voor een schermlezer; koppen staan in
  volgorde.
- Loopt de app zelf vast, dan staat er een melding met *Herladen* in plaats van
  een wit scherm.

## [1.13.73] — 2026-12-02

### Retour en deelcreditnota

- Facturen › Verkoop › een factuur › *Retour of creditnota…*. Een creditnota
  kon alleen ontstaan door een hele bestelling te annuleren; kwam er één krat
  terug of waren er twee flessen gebroken, dan viel er niets te boeken.
- Je kiest per regel hoeveel je crediteert. De bedragen gaan naar rato en op de
  cent: crediteer je een regel in stukjes, dan tellen de creditnota's samen
  precies op tot die regel, en verder dan gefactureerd kan niet.
- Een **betaalde** factuur krijgt een creditnota voor precies die regels; het
  geld betaal je terug. Bij een contante kassabon gaat het vanzelf van de kas
  af.
- Een factuur die nog **open** staat wordt helemaal gecrediteerd en de klant
  krijgt een nieuwe factuur voor wat overblijft. Zo klopt het bedrag dat nog
  betaald moet worden overal: in de herinnering, bij het koppelen van de
  betaling en bij de debiteuren op de balans. De bestelling wijst daarna naar
  de nieuwe factuur.
- *Wat gaat terug in de voorraad?* Per lot dat op de bestelling is geleverd
  vul je in hoeveel je weer kunt verkopen; dat komt terug op de vrije locatie
  waar het vandaan kwam (niet in de AGP: de accijns is al betaald). Wat
  gebroken of weg is laat je op nul.
- Een deelcreditnota laat de factuur bestaan: de bestelling blijft
  gefactureerd, en annuleren maakt daarna nog een creditnota voor de rest. Pas
  als de creditnota's samen het hele bedrag dekken geldt de factuur als
  gecrediteerd.

---

## [1.13.72] — 2026-12-02

### Besteld en onderweg

- De bestellijst (Batches › Agenda) had een vinkje "besteld" dat verdween
  zodra je het venster sloot: een week later stond dezelfde mout weer als
  tekort in beeld, besteld of niet. *Besteld…* legt nu vast hoeveel, bij wie
  (de leverancier van de vorige keer staat er al) en wanneer het komt.
- Wat besteld is telt mee: de regel zegt hoeveel er onderweg is, wanneer het
  verwacht wordt en hoeveel er daarna nog te bestellen valt. Is het hele
  tekort besteld, dan staat er *Besteld*.
- Boek je de inkoopfactuur of de ontvangst, dan sluit de bestelling vanzelf.
  Komt er minder binnen dan besteld, dan blijft de rest open staan ("10 kg al
  binnen"); een levering van dezelfde leverancier gaat voor de oudste
  bestelling.
- **Verpakkingsmateriaal** staat op dezelfde lijst: wat de batches die nog
  afgevuld worden aan flessen, kroonkurken, etiketten en dozen vragen (geschat
  uit de liters en de verpakkingen van dat bier), tegen wat er ligt.
- *Besteld en onderweg* staat ook bovenaan Ingrediënten. Per regel: een andere
  datum, afsluiten als binnen, of de bestelling laten vervallen.
- Een levering die over zijn datum is, staat bij *Vraagt om aandacht* in
  Productie.
- In de Excel-backup: blad `InkoopBestellingen`.

---

## [1.13.71] — 2026-12-02

### De kas: contant geld op de balans

- Administratie › Bank heeft een segment **Kas**. Een contante verkoop in de
  kassa werd een betaalde factuur, en daarna wist de administratie niet meer
  waar het geld was: het lag in de la maar stond op geen enkele balanspost, en
  het eigen vermogen viel precies zoveel te laag uit.
- *Kas in gebruik nemen*: tel één keer wat er in de la ligt. Vanaf dat moment
  telt elke contante kassabon mee (een creditnota van zo'n bon gaat er weer af)
  en zie je wat er in de la hoort te liggen. Wie geen kas bijhoudt merkt niets.
- *Kas tellen* aan het eind van de dag: je vult in wat je telde, de app zegt
  wat hij verwachtte en hoeveel het scheelt. Het verschil wordt geboekt als
  kasverschil en staat in de W&V onder de overige kosten; wat er geteld is, is
  daarna de stand.
- *Afstorten*, *Wisselgeld opnemen* en *Uit de kas betaald* (met de
  inkoopfactuur van de bon erbij: die staat daarna op betaald). Meer afstorten
  dan er in de kas zit kan niet.
- Bank: een bijschrijving van hetzelfde bedrag als een afstorting krijgt het
  voorstel *Afstorting uit de kas* en is met één klik gekoppeld; een factuur
  die past gaat altijd voor. Stond de storting nog niet in de kas, dan kies je
  *Boeken als… › Afstorting uit de kas* en ontstaat hij op de dag van de
  transactie. Was de kas daarna al geteld, dan verandert de stand niet en wordt
  het kasverschil van toen met dat bedrag gecorrigeerd: een vergeten afstorting
  blijft zo geen kostenpost.
- De balans heeft een regel *Kas (contant)*, ook op een peildatum in het
  verleden, en de jaarafsluiting legt hem vast.
- Het kasboek toont elke boeking en de contante verkopen per dag, met de stand
  na elke regel. Een telling legt vast wat ervoor lag; alleen een boeking van
  daarna die niet aan de bank hangt kan nog weg.
- In de Excel-backup: blad `KasBoekingen`.

---

## [1.13.70] — 2026-12-02

### Rest van de veiligheidsronde: proxies, uploads en automatische mails

- De doorgang naar WooCommerce en Brewfather nam een pad met `..` aan (ook als
  `%2e%2e`). Daarmee kon een verzoek de route verlaten: `orders/../../../wp/v2/…`
  kwam uit bij een andere REST-route van de winkel, met de sleutel van de
  koppeling — lezen voor elke rol, schrijven voor elke schrijvende rol. De
  server weigert zo'n pad nu zelf (de app deed dat sinds 1.13.63 al).
- Verwees een winkel of dienst door naar een ander adres, dan stuurde de
  server de inloggegevens van de koppeling mee naar dat adres. Bij een
  doorverwijzing naar een andere host gaan ze er nu af.
- Twee uploads met dezelfde naam op hetzelfde moment konden elkaar
  overschrijven, terwijl een bijlage nooit overschreven mag worden. Aanmaken
  en controleren is nu één stap; een half geschreven bestand (schijf vol)
  blijft niet staan.
- Een oude bijlage met de extensie .heic, .heif, .tiff of .bmp was sinds
  1.13.63 niet meer te openen of te verwijderen: de app kende die extensies
  niet, de server wel. De lijsten zijn weer gelijk en een test bewaakt dat.
- Automatische mails (*Hoe smaakte het?*, de afhaalherinnering) gingen de deur
  uit nadat het slot van de webshopimport al was vrijgegeven. Importeerde een
  tweede apparaat in die seconden — bijvoorbeeld na een kassaverkoop — dan kon
  dezelfde klant dezelfde mail twee keer krijgen. Het slot blijft nu staan tot
  de laatste mail verstuurd en genoteerd is.
- De timers van de automatische import rekenden met de stand van het moment
  waarop ze waren gezet; ze gebruiken nu altijd de laatste.
- Nagekeken zonder bevinding: de versleuteling van de backup, het inloggen en
  de sessies op de directe poort, de doorgang naar Home Assistant, en de
  afhankelijkheden (de PDF-lezer draait zonder `eval`; de overige meldingen van
  `npm audit` zitten alleen in het bouwgereedschap).

---

## [1.13.69] — 2026-12-02

### Kalibratieregister voor meetmiddelen

- HACCP › Registers › *Meetmiddelen*: per thermometer, pH-meter, hydrometer,
  refractometer, drukmeter of weegschaal hoe vaak hij gecontroleerd moet
  worden, wanneer dat is gedaan en wat eruit kwam. De grenzen van het handboek
  (SG voor de vrijgave, pH van het naspoelwater, retourtemperatuur, druk op de
  afvuldag) zijn zo goed als het instrument waarmee je ze meet.
- *Controle vastleggen*: de referentie (ijswater 0 °C, buffer pH 7,00, water
  SG 1,000) en wat het instrument aanwees. De app toont de afwijking, zegt of
  die binnen de toegestane afwijking valt en stelt het oordeel voor: goed,
  bijgesteld of afgekeurd. Een bijstelling of afkeuring vraagt een toelichting.
  Wie en wanneer worden vastgelegd; afwijking en tolerantie bevriezen bij het
  vastleggen.
- Een meetmiddel dat is afgekeurd, over de datum is, nog nooit is gecontroleerd
  of binnen twee weken aan de beurt is, staat bij *Vraagt om aandacht* in
  Productie en opent met één tik het register.
- De lijst is van de brouwerij zelf (geen merken of typen in de app) en gaat
  mee in de Excel-backup (`HACCPMeetmiddelen`).

---

## [1.13.68] — 2026-12-02

### Inkoop incl. BTW op de cent, e-factuur door de controle

- Inkoop boeken, bedrag incl. BTW: wat je intypt is nu leidend. € 10,00 incl.
  21% werd € 8,26 + € 1,73 = € 9,99 geboekt (en tijdens het typen sprong het
  veld al naar "9.99"). De BTW is nu het verschil met het netto, zodat netto
  en BTW samen precies het ingetypte bedrag zijn — ook na opslaan, weer openen
  en bewerken. Bij ongeveer één op de zes bedragen scheelde het een cent.
- E-factuur (UBL/PEPPOL): de stuksprijs werd op twee decimalen geschreven. Bij
  een prijs die uit een bedrag incl. BTW is teruggerekend (€ 1,6529) gaf
  24 × € 1,65 = € 39,60 tegenover een regel van € 39,67: afgekeurd door de
  PEPPOL-validatie. De prijs komt nu met genoeg decimalen in de XML dat aantal
  × prijs het regelbedrag geeft; een gewone prijs blijft op twee decimalen.

---

## [1.13.67] — 2026-12-02

### Rustiger schermen

- Brouwzaal op de telefoon: de lijst *Vraagt om aandacht* toont drie punten
  met "Nog n aandachtspunten" eronder, zodat de tanks weer boven de vouw
  staan. Een rood punt (een allergeen dat op het etiket ontbreekt, een
  incident) wordt nooit ingeklapt.
- Administratie-overzicht: alleen de bovenste, dringendste rij heeft nog een
  gevulde knop; de rest is rustig. Zeven dezelfde gevulde knoppen onder elkaar
  wezen niets aan.
- Eén bedragnotatie in de hele app: "€ 1.234,56", met een spatie. Het overzicht
  schreef "€337,59" terwijl de factuurlijst ernaast "€ 337,59" schreef.
- De strook *Nu actief* laat op de pagina van een batch de chips over die
  batch weg (de pagina toont hetzelfde); een tankalarm blijft staan.
- Aangiftes: in het detail van een periode liepen de namen van de stappen in
  elkaar ("BerekendGecontroleerdIngediend"). Alleen de naam van de huidige
  stap staat er nu bij.

---

## [1.13.66] — 2026-12-02

### Aangiftes voor wie alleen werkt

- Nieuw vinkje in Instellingen, bij de BTW-periode: *Ik doe de aangiftes
  alleen*. De stap Controleren vervalt dan voor BTW en accijns: na Berekend is
  de volgende handeling Indienen. Het indienen legt vast dat je de aangifte
  zelf hebt nagekeken ("Eigen controle, geen tweede persoon"), zodat het
  bewijs eerlijk zegt dat er geen tweede paar ogen was.
- Het Administratie-overzicht noemt zo'n periode niet meer "Wacht op een
  tweede paar ogen" maar "Nakijken en indienen", met de knop Indienen. Het
  aantal rijen en de badge blijven gelijk: de aangifte moet nog steeds de
  deur uit.
- Staat het vinkje uit, dan verandert er niets.

---

## [1.13.65] — 2026-12-02

### Webshopvoorraad klopt bij een afwijkende of gewijzigde SKU

- De webshop schrijft een SKU soms anders dan de app ("kb33" voor "KB33", of
  met een spatie erachter). De bestelling werd wel als bier herkend, maar
  telde niet als reservering: er ging te veel voorraad naar de winkel. SKU's
  worden nu overal op dezelfde manier vergeleken (hoofdletters en spaties
  tellen niet): reserveren, webshopvoorraad, picken en de kassa.
- Kreeg een artikel een ander artikelnummer, dan droeg de voorraad die er al
  lag nog het oude. De winkel kreeg 0 terwijl de pickmodal het bier gewoon
  vond. Voorraad met een SKU die bij geen enkel artikel meer hoort telt nu via
  product en verpakking — alleen als precies één artikel daarbij past. Een
  openstaande bestelling van vóór de wijziging blijft ook reserveren.

---

## [1.13.64] — 2026-12-02

### BTW van een webshoporder niet meer dubbel

- Een webshoporder telt op zijn betaaldatum mee zolang hij geen factuur heeft.
  Diende je het kwartaal in en rondde je de order daarna pas af (de klant
  haalde zijn bier later op), dan kreeg de factuur de datum van afronden: de
  BTW zat in het ingediende kwartaal én telde in het volgende nog een keer.
- De indiening legt nu vast welke webshoporders in het bedrag zaten. Krijgt
  zo'n order later zijn factuur (afronden, *Factuur maken*, of vanuit een
  uitbetaling in Bank), dan telt die factuur in de periode waarin hij is
  aangegeven en niet nog eens. Zat de order niet in een indiening — de
  webshopverkopen waren toen niet opgehaald — dan telt de factuur gewoon op
  zijn eigen datum.
- Aangiftes › BTW, bij een ingediende periode: wijkt de herberekening meer dan
  een euro af van wat er is ingediend (een order van toen is geannuleerd, of er
  is een factuur aan die periode toegewezen), dan staat dat erbij met het
  verschil, zodat je een suppletie kunt indienen.
- Indieningen van vóór deze versie weten niet welke orders erin zaten. Staat er
  in de lopende periode een factuur van een webshoporder die in zo'n periode
  betaald is, dan vraagt het detail per factuur: *Al aangegeven in …* (de BTW
  verhuist naar die periode) of *Telt in deze periode*.

---

## [1.13.63] — 2026-12-01

### Veiligheidsronde: lekken dicht, geblokkeerd bier blijft binnen

**Beveiliging**

- Een rol die mag schrijven kon beheerder worden. Twee wegen, allebei dicht:
  - *Via het sessiebestand.* De naam `brewadmin_sessies` was als data-key te
    schrijven; bij de eerstvolgende herstart maakte de server er echte
    sessies van voor de directe poort (met een zelfgekozen token, voor elke
    gebruiker). De naam is nu op geen enkele weg een geldige key, en wat er
    onder die naam in de database staat wordt bij het opstarten verwijderd en
    nooit meer als sessie hersteld.
  - *Via een bijlagenaam.* Een bestandsnaam of id uit de opslag stond kaal in
    een API-adres. Een inkoopfactuur met de bijlage
    `../data/gebruikers_rollen` maakte van "bijlage verwijderen" een POST
    naar de rollentabel, uitgevoerd door de beheerder die op Verwijderen
    klikte — daarna was iedereen beheer. Hetzelfde kon met een WooCommerce-id
    op een artikel. Alle adressen lopen nu langs één toets
    (`utils/apiPad.ts`: `bijlageUrl`, `verwijderBijlage`, `veiligProxyPad`),
    en de schrijfroutes van de server nemen alleen nog een echt JSON-verzoek
    aan (415 voor al het andere).
- Append-only (journaal, CCP-registraties): een record met id `1.0` of `1e0`
  kwam als "nieuw" naast het bestaande record met id 1. De app zag daarna
  twee keer dezelfde id en de key zat op slot. De id wordt nu overal gelezen
  zoals de browser hem leest.
- Eén verzoek kon de hele server minutenlang tot uren vastzetten: de
  adrestoets liep op een lang, vreemd e-mailadres kwadratisch terug. Dat kon
  via *mail versturen*, en zonder account via de afzender van een mail aan
  het factuurpostvak. Er staat nu een lengtegrens voor.
- Een verbinding die niets stuurt hield voor altijd een thread vast (op de
  directe poort zonder login); een paar honderd legden ook de ingress plat.
  Na twee minuten stilte sluit de server hem.
- Een SVG-logo met script draaide dat script als iemand het adres van het
  app-icoon rechtstreeks opende. Het icoon komt nu met `sandbox` mee.

**HACCP en traceerbaarheid**

- Geblokkeerd bier kon de deur nog uit via een oude reservering: de picklijst
  reserveert bij het afdrukken, en een incident, afgekeurde controle of
  quarantaine daarna hield het picken en afronden niet tegen. Nu wel — bij
  reserveren, picken, afronden en in de kassa, met een eigen melding.
- Twee incidenten op hetzelfde lot: sloot je het eerste als onterecht, dan
  kwam het bier vrij terwijl het tweede nog openstond. De blokkade gaat nu
  over op het open incident.
- Terugroepactie: een afnemer kreeg geen e-mailadres mee zodra zijn naam al
  op de uitlevering stond — dat is bij elke bestelling van de laatste tijd.
  Webshopklanten zonder klantkaart vielen zo buiten de waarschuwingsmail. Het
  adres komt nu altijd van de bestelling.

**Bank**

- Bij het inlezen kon een betaling aan de verkeerde factuur hangen: een open
  factuur met toevallig hetzelfde bedrag won van de (al op betaald gezette)
  factuur waarvan het nummer en de naam in de omschrijving stonden. De
  genoemde factuur gaat nu voor.
- Een valutadatum in het volgende jaar (afschrift van 31 december, ingelezen
  vóór de jaarwissel) werd 1927 in plaats van 2027.

---

## [1.13.62] — 2026-11-25

### Nalopen: leesbaar, aanklikbaar, één stijl

- Kleine grijze tekst die op wit niet te lezen was (2,5:1) is een tint
  donkerder (minstens 4,5:1): de detailwaarde rechts in elke stap van de
  batchpagina en de afvulchecklist, de hints bij carbonatie en cold crash, de
  uitleg bij koolzuur en houdtest in de instellingen, en de PSI naast de druk.
- HACCP-overzicht: de tegels zijn echte knoppen (ook met het toetsenbord te
  openen), met een stip voor de urgentie in plaats van een gekleurde zijrand.
  Is er nog nooit getest of gecontroleerd, dan staat er "Geen tests" in plaats
  van een streepje.
- HACCP-lijsten (vrijgaven, houdtesten, afvulsessies, afwijkingen,
  incidenten, CAPA): geen gekleurde zijrand meer naast de pil die de stand al
  noemt. De subtabbladen zijn op de telefoon groot genoeg om te tikken en het
  statusfilter bij CAPA heeft een label voor een schermlezer.
- Kerncijfers: geen "sensor" meer naast temperatuur en druk, zodat
  "Temperatuur" op een telefoon niet meer wordt afgekapt.
- Het kruisje om een tussentijdse sluitcontrole weg te halen is op de telefoon
  groot genoeg en heeft een naam voor een schermlezer.

Gecontroleerd met axe (WCAG 2 A/AA) op de Brouwzaal, drie batchpagina's en
alle HACCP-tabbladen, op 375, 768, 1024 en 1440 px breed: geen bevindingen en
nergens zijwaarts scrollen.

---

## [1.13.61] — 2026-11-25

### Kerncijfers en grafiek in één

- De kerncijfers bovenaan Vergisten en Conditioneren zijn nu ook de knoppen van
  de grafiek: één tegel per grootheid — SG, temperatuur, druk en pH — met de
  meting groot en het doel eronder. Tik op een tegel en zijn lijn gaat aan of
  uit, met het doel erbij (SG met OG en FG, temperatuur met het setpoint, druk
  met de doeldruk). Een uitgezette tegel is grijs met een gestippelde rand; wat
  je uitzet onthoudt de browser. De losse knoppen boven de grafiek zijn weg.
- pH heeft een eigen tegel en lijn. SG, temperatuur en pH staan er altijd (zonder
  meting: "nog niet gemeten"); druk alleen met een druksensor of drukmeting.
- Bij de SG staan ook hoeveel er vergist is en het alcoholpercentage tot nu;
  bij de druk de doeldruk van een lopende carbonatiesessie.
- In de grafiek is doorgetrokken altijd gemeten en gestippeld altijd het doel;
  de pH-lijn is daarom niet meer gestippeld.

---

## [1.13.60] — 2026-11-25

### De grafiek: kies wat je ziet

- Boven de vergistingsgrafiek staat per lijn een knop: SG, OG en FG,
  temperatuur, setpoint van de temperatuur, druk, setpoint van de druk (en
  pH als die gemeten is). Alleen een lijn met gegevens krijgt een knop; wat
  je uitzet onthoudt de browser. De legenda in de grafiek is weg: de knoppen
  zijn de legenda.
- OG en FG staan als vaste lijnen op de SG-as; is de FG nog niet gemeten, dan
  heet hij "FG verwacht".
- Het setpoint van de temperatuur is wat de koeling werkelijk had: de server
  legt het voortaan bij elke automatische meting vast. Zonder koppeling met de
  koeling staat het doel van nu (schema of cold crash) vanaf het moment dat het
  geldt; over het verleden wordt niets gegokt.
- De druk in de tank legt de server voortaan ook bij elke automatische meting
  vast, met een eigen as rechts (bar). Het setpoint van de druk is de doeldruk
  van een carbonatiesessie, zolang die liep.
- De temperatuur in de kerncijfers zegt nu ook het doel als de koeling het
  setpoint gaf; de druk valt zonder live sensor terug op de laatste meting.
- Op een telefoon staan de knoppen in één rij die zijwaarts schuift, en de
  grafiek tekent op de breedte van het scherm, zodat de letters leesbaar
  blijven.

---

## [1.13.59] — 2026-11-25

### Druk in de tank op de batchpagina

- Met een druksensor bij de tank (Instellingen → Home Assistant →
  druksensoren) staat de druk in de tank bij de kerncijfers van Vergisten en
  Conditioneren, naast de temperatuur: wat je bij spunden en carboneren in de
  gaten houdt. Een sensor in psi of kPa wordt omgerekend naar bar. Zonder
  druksensor staat er niets.
- De app leest de druksensoren elke minuut, samen met de temperatuursensoren
  (tot nu toe alleen op de afvuldag).

---

## [1.13.58] — 2026-11-25

### Batchpagina: eerst het werk

- Vergisten en Conditioneren beginnen met één kaart met de cijfers die tellen:
  de laatste SG, hoe ver de vergisting is, de temperatuur van de tank tegen het
  doel en het alcoholpercentage tot nu, met de grafiek ernaast. Wat niet
  gemeten is, staat er niet. In Conditioneren geen tweede alcoholgetal naast
  de regel *Alcohol voor accijns en THT*.
- De stappen van een fase staan in één lijst, in de volgorde waarin je ze
  doet, in plaats van in twee kolommen. De zin onder de fasenaam die de kop
  herhaalde is weg; de kop zegt "2 van 4 gedaan".
- Zelden nodig, dus niet meer altijd in beeld: *Verlies registreren*, *Tank
  verplaatsen* en *Afgekeurd bier vernietigen* staan onder ⋯ in de kop van de
  batch. Is er al iets geregistreerd, dan staan ze er gewoon.
- De etiketkaart op de batch is één regel met de stand en de knop; de tabel
  zie je na openklappen. Geen gekleurde zijrand meer.
- De afvulchecklist vraagt niet meer om wat de app zelf vastlegt: FG + ABV
  (de ABV zet je vast vóór het afvullen), etiketten (CCP 3), THT (de sessie)
  en de opslag (de afvulling met locatie). Die vier regels gaan uit, niet weg:
  in Instellingen → Batchtaken zijn ze weer aan te zetten. Een regel met een
  eigen tekst blijft staan. De sluiting blijft: met de inspectie van de lege
  flessen als CCP 2 legt niets anders die vast.
- Het label "Vergisten" in de grafiek staat niet meer over de legenda.

---

## [1.13.57] — 2026-11-24

### Opruimen: wat de app er gegenereerd liet uitzien

- HACCP heeft een gewone paginatitel zoals Brouwzaal en Producten, in plaats
  van een gekleurde balk "NVWA/HACCP Compliance"; het eerste tabblad heet
  *Overzicht* (zoals bij Verkoop en Administratie).
- De tegel *Geblokkeerde verpakkingen* zegt "niet te verkopen" in plaats van
  "Sluitcontrole (CCP 2)": een blokkade kan ook van de houdtest of een
  incident komen.
- De tankkaarten op de Brouwzaal tonen geen lege °C- en pH-vakjes met een
  streepje meer; wat niet gemeten is, staat er niet.
- Vrijgave (CCP 1) en de houdtest: geen gekleurde zijrand meer naast de
  gekleurde pil die hetzelfde zegt.
- Instellingen: geen zin meer onder *Logo* die de titel herhaalt (en niet
  klopte: het logo staat niet in de browser maar in de app); Nederlandse
  titels in plaats van "Cold-crash preset", "Planning-defaults" en
  "Hop-opslag defaults"; "Dashboard" heet overal Brouwzaal.
- Twee teksten die nog "u" zeiden, zeggen "je"; ✗ is overal ✕.
- Zes teksten die nergens meer gebruikt werden zijn weg.

---

## [1.13.56] — 2026-11-24

### Reinigen: middelen met Ctgb-toelating, dosering, pH en de retoursensor

- **Middelenlijst** (HACCP → Reiniging → *Middelen*): per middel de soort,
  waarvoor, de dosering (van–tot %, temperatuur, contacttijd, of onverdund),
  of er nagespoeld moet worden, en voor een desinfectiemiddel het
  Ctgb-toelatingsnummer met de einddatum, met een link naar de Ctgb-databank.
  Een toelating die binnen 90 dagen afloopt is oranje; een desinfectiemiddel
  zonder nummer of met een verlopen toelating is rood, staat als aandachtspunt
  op Productie en is bij een reiniging niet te kiezen. De lijst vul je zelf.
- **Bij een reiniging kies je het middel en de dosering staat er al**: bij
  de gisttank, een lege tank op de brouwzaal en in het schoonmaaklogboek. De
  middelen van de vorige keer voor dezelfde tank of taak staan alvast klaar.
  Per middel: de concentratie (binnen het voorschrift?), de pH van het
  naspoelwater tegen die van het leidingwater (± 0,5; de pH van het
  leidingwater onthoudt de app), en bij heet water hoe lang het retourwater
  op temperatuur was.
- **Retoursensor in Home Assistant** (Instellingen → Home Assistant →
  *Retoursensoren*, per tank of één voor alle tanks): de app leest de
  geschiedenis van de sensor en rekent uit hoe lang het retourwater
  aaneengesloten op 82 °C of warmer was — het bewijs van temperatuur en tijd.
  Zonder sensor vul je de hoogste temperatuur en de minuten zelf in.
- Wijkt iets af (concentratie, naspoelwater, retour te kort), of zet je een
  tank op *Ontsmet* zonder desinfectiemiddel of heet water, dan vraagt de knop
  eerst om bevestiging. Alles gaat bevroren mee op de registratie.
- Zonder middelenlijst werkt het vrije veld *Middel* zoals voorheen.

---

## [1.13.55] — 2026-11-24

### "Er is iets mis": klachten en incidenten, met de 4-uursklok voor de NVWA

- **Eén knop op de batch** (⋯ → *Er is iets mis*): wat er aan de hand is,
  welke lotcode, wie het meldde en wanneer je het wist. Dan de keuze
  **kwaliteit** (smaak, schuim, helderheid: bewaarfles, hoe je het met de
  klant oploste, oorzaak — meteen afgehandeld) of **veiligheid** (druk, glas,
  allergeen, chemisch, besmetting). Bij twijfel veiligheid: een sterk
  vermoeden is genoeg.
- **Veiligheid in één handeling:** de voorraad van die lotcodes is meteen
  geblokkeerd (niet te verkopen, te picken of uit te slaan; op de
  productpagina "geblokkeerd (incident)") en de klok start: binnen 4 uur de
  NVWA melden. De klok staat bovenaan de batch, als chip in *Nu actief* op
  elk scherm en rood in de aandachtspunten van Productie.
- **De stappen uit het plan op één kaart:** afnemers per lotcode met telefoon
  en e-mail (plus wat zonder naam verkocht is), het meldformulier en het
  nummer van de NVWA met een kenmerkveld, een conceptmail aan de afnemers
  (in je eigen mailprogramma, iedereen in Bcc — de app verstuurt niets
  vanzelf), vernietigen via Afboeken bij het product, en oorzaak en maatregel.
  Afsluiten kan pas met een oorzaak en de NVWA-melding. Bleek het vermoeden
  onterecht, dan heft *Vermoeden onterecht* alleen de blokkade van dit
  incident op.
- **Register:** HACCP → Kritische punten → *Incidenten* (open eerst, met de
  NVWA-tijd en of die op tijd was), een tegel op het HACCP-dashboard en de
  afgehandelde klachten onder de batch. Nieuwe key `haccp_incidenten`, in de
  backup.
- De productpagina noemt nu waarom een lot geblokkeerd is: CCP 2, de
  houdtest of een incident.

---

## [1.13.54] — 2026-11-24

### De AI kijkt mee bij het etiket (CCP 3)

- **Foto van het etiket → de AI leest mee.** Met een Claude-sleutel maak je bij
  CCP 3 eerst een foto van het gedrukte etiket. De AI leest lotcode, THT,
  alcohol en allergenen, en naast elk vinkje staat wat hij las: groen als het
  klopt met de afvulsessie, de batch en de receptuur, rood als het afwijkt,
  grijs als het niet op de foto staat. De vinkjes zet je nog steeds zelf.
- **Een verschil vraagt om bevestiging.** Ziet de AI iets anders (de rol van
  de vorige batch, een allergeen dat ontbreekt, alcohol buiten de marge), dan
  vraagt de knop *Etiketcontrole vastleggen* eerst "Toch vastleggen?". Zonder
  foto blijft de knop uit zolang er een sleutel is.
- **Bewaard als bewijs.** Wat de AI las, met welk model en hoe het uitviel, gaat
  mee op de etiketcontrole en staat in het batchdossier ("AI: klopt", "AI:
  wijkt af (lotcode), toch vastgelegd").
- De AI krijgt niet te horen wat er op het etiket zou moeten staan: hij leest,
  de app vergelijkt. Ook achteraf registreren leest een etiketfoto na.

---

## [1.13.53] — 2026-11-24

### Geen etiketversie meer

- **De etiketversie is weg.** Het etiket wordt per batch opnieuw gedrukt; of
  het klopt, toetst CCP 3 aan wat erop staat (allergenen, alcohol, lotcode,
  THT). Bij CCP 3 vul je geen "versie op de rol" meer in en blokkeert een
  andere versie niets meer.
- **Etiket bijwerken** zonder versieblok en zonder het vinkje "Ik heb het
  gedrukte etiket voor me": je legt de allergenen en getallen vast en de app
  onthoudt de datum. Een andere ABV of andere allergenen kunnen meteen.
- Overal waar "Etiket v3" stond, staat nu "Etiket" of de datum waarop het
  etiket is vastgelegd: etiketkaart, productkop, recept, *Wat brouw je?*,
  HACCP-allergenenmatrix (kolom *Etiket vastgelegd*) en het batchdossier
  (zonder kolom *Versie op de rol*).
- Oude etiketversies blijven in de data staan, maar de app leest ze niet meer.

---

## [1.13.52] — 2026-11-24

### Quarantaine, houdtest en etiketteren na de vrijgave

- **Quarantaine na het afvullen.** Een nieuwe afvulsessie onthoudt de
  houdtest (Instellingen → Brouwerij → Kritische grenzen, *Houdtest na*,
  standaard 14 dagen, 0 = geen quarantaine). Tot de vrijgave voor verkoop is
  het bier niet te koop, niet te picken en niet uit te slaan; de voorraad
  toont "in quarantaine". Fles en fust samen hebben genoeg aan de twee warme
  flessen; alleen fust = vier flessen uit dezelfde tank (vinkje bij het
  afvullen, één sessie per batch).
- **Houdtest en vrijgave voor verkoop** als regel in de fase Afvullen: op de
  dag zelf de SG van een warme fles (hooguit 0,002 gezakt t.o.v. de SG bij
  afvullen, instelbaar), geen overdruk of gushing, geur en smaak. Vrijgeven,
  afkeuren (het bier blijft geblokkeerd tot het vernietigd is), of bij
  nagisting alleen met een afwijking. Nieuwe key `haccp_verkoopvrijgaven`
  (append-only, in de backup), in het batchdossier en het HACCP-overzicht.
- **Etiketteren na de vrijgave** (instelling *Etiketteren*): de sessie sluit
  zonder CCP 3, en na de houdtest staat *Etiketteren (CCP 3)* per lotcode
  klaar. Pas met het etiket erop is het bier te koop ("wacht op etiket").
  Bij een afgekeurde houdtest gooi je geen etiketten weg.
- **Kratkaart**: vier kaarten op een A4 met lotcode, bier, verpakking,
  afvuldag, THT en zolang het zo is "Quarantaine — niet verkopen vóór …" en
  "Etiket volgt".
- De volgende stap zegt *Houdtest 8-12* (urgent op de dag zelf) en daarna
  *Etiketteren L2611*; Productie meldt een houdtest die aan de beurt is.
  Naar Gereed kan pas als de houdtest beoordeeld en alles geëtiketteerd is.

## [1.13.51] — 2026-11-24

### De afvuldag als één checklist

- **CCP 2 per verpakking.** Bij flessen bekijk je de lege flessen één keer
  per afvulsessie tegen het licht en noteer je hoeveel er zijn afgekeurd;
  de sluitcontrole met omkeerproef elk half uur vervalt voor flessen (in te
  stellen: Instellingen → Brouwerij → Kritische grenzen, *CCP 2 bij
  flessen*). Blik houdt de sluitcontrole, een fust heeft geen CCP 2. Oude
  sessies blijven sluitcontrolesessies; de halfuurmelding van de server
  zwijgt bij de nieuwe soorten.
- **Koolzuur bij het afvullen** (alleen flessen): druk in de tank en de
  temperatuur van het bier geven de volumes CO₂, getoetst aan de grens
  (standaard 2,7, 0 = niet toetsen). Een druksensor in Home Assistant per
  tank (Instellingen → Home Assistant → *Druksensoren*, bar/psi/kPa) en de
  tanktemperatuur vullen het vanzelf in. Boven de grens niet afvullen, of
  met een afwijking.
- **SG bij afvullen** uit de laatste tankmeting, **flessen- en
  kroonkurkenlot** voorgesteld uit de vorige sessie met dezelfde fles.
- **Klapfles:** "+ Klapfles" op een lopende sessie (flessen eromheen
  vernietigd, glas opgeruimd); in het achteraf-formulier als aantal.
- **Foto van het etiket** bij CCP 3, als bewijs bij de controle (de foto
  blijft vast zolang de controle ernaar wijst).
- Het batchdossier en het HACCP-overzicht tonen per sessie de soort CCP 2,
  het koolzuur, de SG, de lots en de klapflessen.

## [1.13.50] — 2026-11-24

### CCP 1 vóór het koelen

- CCP 1 heet nu *Vrijgave vóór koelen* en staat aan het eind van Vergisten,
  direct na de FG-meting: eerst vrijgeven, dan pas koelen, gist dumpen en
  carboneren. Na het koelen valt er niets meer bij te sturen. De oude regel
  "SG stabiel (3 metingen / 48 uur)" in Vergisten is weg; CCP 1 beoordeelt het.
- De volgende stap (tankkaart, Batches, ActieBalk): in Vergisten eerst
  *Vrijgave CCP 1*, dan *Naar conditioneren*. Staat een batch al in
  Conditioneren zonder vrijgave, dan staat de kaart daar bovenaan en komt hij
  vóór het vastzetten van de ABV.
- De Cold-crash-knop zegt erbij als CCP 1 nog openstaat (geen blokkade).
- Is het paar niet stabiel, dan zegt de kaart vanaf wanneer je opnieuw kunt
  meten.
- Afvullen blijft geblokkeerd zonder vrijgave, zoals altijd.

## [1.13.49] — 2026-11-24

### CCP 1 in één regel, en de lotcode zonder -B1

Het werk wordt lichter: de vrijgave voor afvullen vraagt minder en vult zich
zelf in.

- **Eén regel voor elk bier** (Hygiënecode, EBC): de tank staat hooguit 0,002
  boven de forceertest, en twee tankmetingen met minstens 48 uur ertussen
  verschillen hooguit 0,001. Geen risicoklassen (3 of 7 dagen stabiel), geen
  drukproef op 30 °C en geen smaakoordeel meer bij deze stap — dat laatste
  hoort bij de warm-houdtest na het afvullen. De drie grenzen staan in
  Instellingen › App › HACCP.
- **De kaart vult zich zelf:** de tankmetingen komen uit de metingen van de
  batch (alleen handmatige: een drijvende sensor is rond de einddichtheid te
  onnauwkeurig). Je legt de forceertest één keer vast op de kaart, een nieuwe
  tankmeting kan er ook direct. Ontbreekt de tweede meting, dan zegt de kaart
  vanaf wanneer hij kan. Klopt alles, dan is het één knop: *Vrijgeven voor
  afvullen*. Klopt iets niet, dan alleen met een afwijking (onderbouwing en
  maatregel), zoals altijd.
- **Toevoeging na de kook** (fruit, puree, hout): de kaart herinnert eraan na de
  toevoeging een nieuwe forceertest weg te zetten.
- **Lotcode:** `L` + batchnummer (`L2431`). Pas als dezelfde batch op een
  tweede moment wordt afgevuld komt er `-B2` achter. Bestaande codes
  (`L2431-B1`) staan op de verpakking en blijven zoals ze zijn.
- Oude vrijgaven blijven geldig en leesbaar in het batchdossier en het
  HACCP-overzicht; een batch met een oude afkeuring krijgt meteen de nieuwe
  kaart.

## [1.13.48] — 2026-11-11

### Installatieprofiel per tank, recepten schalen en het water op de brouwdag

Recepten ontwerp je in Brewfather; de rest van het brouwproces nu in BrewAdmin.

- **Installatieprofiel per tank** (Instellingen › Tanks › Installatie): ketel
  en gisttank samen, zoals een installatieprofiel in Brewfather — batchvolume,
  kooktijd, kookverlies, verliezen, maischrendement, water/graan, spoelwater,
  heetwatertank — plus het werkvolume van de tank. Over te nemen uit de
  profielen die met de Brewfather-recepten meekomen (de receptsync bewaart nu
  een kopie van `equipment`). Hetzelfde rekenmodel als Brewfather: dezelfde
  volumes voor hetzelfde profiel.
- **Schalen bij het plannen:** kies in *Wat brouw je?* een tank met een
  profiel, dan staan zijn liters er al en wordt het recept omgerekend: mout op
  de OG (met het maischrendement van de installatie), hop in de ketel op de
  IBU, dry hop en gist op de liters in de gisttank. OG en IBU blijven die van
  het recept; uitvinken kan. Een waarschuwing als de liters niet in het
  werkvolume van de tank passen. *Recept opnieuw toepassen* schaalt opnieuw.
- **Water op de brouwdag:** het blad en de brouwdagwizard tonen maischwater,
  spoelwater (met temperatuur), totaal en kookvolume, met een waarschuwing als
  de heetwatertank te klein is. De doelvolumes voor en na het koken komen uit
  het profiel.
- **Profielcheck:** het profielblad toont wat de brouwdagen in die tank lieten
  zien — kookverlies, verlies trub/koeler, verlies in de gisttank en
  maischrendement, de mediaan van de laatste vijf — met de gemeten waarde als
  voorstel.

---

## [1.13.47] — 2026-11-04

### Afdrukken in Safari, en een factuur weer op ware grootte

- **Safari:** een pakbon met de voet onderaan het vel kwam in Safari op de Mac
  nog steeds op twee bladen. Safari pagineert op het afdrukbare gebied van de
  printer, een paar mm kleiner dan een heel A4, terwijl de app met het hele vel
  rekende. De app houdt nu boven en onder altijd minstens 6 mm vrij, ook als de
  layout een marge van 0 vraagt.
- **Factuur op ware grootte:** een eigen layout die op het scherm een vol vel
  hoog is maar bij het afdrukken niet (zoals een factuur met de voet in de
  paginamarge), werd sinds 1.13.46 onnodig kleiner afgedrukt. De app meet nu
  met de afdrukopmaak van de layout (`@media print`), niet met die van het
  scherm.

---

## [1.13.46] — 2026-11-04

### Geen tweede blad meer met alleen de voet

Een pakbon, factuur of herinnering die nét niet op één A4 paste, kwam op twee
bladen: het tweede met alleen de voet (handtekening, datum ontvangst) of zelfs
alleen de witruimte onderaan het blad. Dat gebeurde bij een lange pakbon in de
standaardlayout en bij een eigen layout met de voet onderaan het blad.

- **Iets kleiner in plaats van een extra blad.** Is een blad tot een kwart te
  hoog, dan drukt de app het iets kleiner af (tot 80%), zodat het op één blad
  past. Een document dat echt langer is, blijft op ware grootte over meer
  bladen lopen.
- **Overal:** het printvenster (pakbon, factuur, herinnering, picklijst — daar
  elke pakbon op zijn eigen blad — en het batchdossier) en de PDF-bijlage bij
  een mail. Een laatste blad met alleen witruimte komt niet meer in de PDF.
- **Ook voor een eigen layout:** de app leest de papiermaat en de marges uit
  `@page` in de opmaak en past het blad daarop.

---

## [1.13.45] — 2026-11-03

### Webshopbestellingen: huisnummer en notitie van de klant

- **De notitie van de klant komt mee.** Wat de klant bij het afrekenen
  schreef ("Graag bij de buren afgeven", WooCommerce `customer_note`) werd
  niet geïmporteerd. Het staat nu in de opmerkingen van de bestelling: in het
  orderdetail, op de pakbon en op de picklijst, met de regels zoals de klant
  ze typte. Bestaande webshoporders krijgen hun notitie bij de volgende import.
  Past de winkel de notitie aan, dan volgt de bestelling; eigen tekst in de
  opmerkingen blijft staan en de notitie komt erachter. De notitie gaat niet
  op de factuur.
- **Huisnummer uit meer soorten checkout.** De import las alleen
  `_billing_house_number` (PostNL, MyParcel). Nu ook:
  - de extra adresvelden van de blokcheckout van een thema of plugin
    (`_wc_billing/<naam>/huisnummer`, `…/house-number`, met toevoeging);
  - andere veldnamen in de klassieke checkout (`billing_huisnummer`,
    `billing_housenumber`, `…_toevoeging`, `…_straatnaam`);
  - het verzendadres: is het factuuradres leeg, dan telt het verzendadres
    (met postcode en plaats); heeft het factuuradres geen huisnummer en het
    verzendadres van dezelfde straat of postcode wél, dan dat nummer. Een
    ánder verzendadres vervangt het factuuradres nooit.
- **Bestaande orders zonder huisnummer** worden bij de volgende import
  aangevuld (zolang de straat nog is zoals hij uit de winkel kwam); een lege
  postcode of plaats meteen mee. Een adres dat je zelf hebt aangepast blijft
  staan.
- Een huisnummer zonder straat valt niet meer weg op factuur, pakbon en
  herinnering.

---

## [1.13.44] — 2026-11-03

### Etiket bijwerken: "Zet dit op het etiket"

"Etiket bijwerken" vroeg om aan te vinken wat er op het gedrukte etiket staat,
maar zei nergens wat er óp moet. Nu staat dat bovenaan.

- **Zet dit op het etiket**: per verplicht onderdeel van een bieretiket de tekst
  die erop hoort, met de waarden van de batch (of het recept): benaming, alcohol
  ("5,3 % vol"), allergenen ("Bevat: gerst, tarwe, melk (lactose)."), inhoud per
  verpakking, houdbaarheid, lotcode, naam en adres van de brouwerij, en het
  statiegeldlogo bij een blik of fles met statiegeld. Per regel staat of je
  huidige etiket het al goed heeft ("staat erop") of dat het anders moet
  ("aanpassen", met wat er nu op staat), en waar het getal vandaan komt.
- **Hoe het erop moet**: zonder ingrediëntenlijst de regel "Bevat: …"; met een
  lijst de allergenen daarin vet. De ingrediëntenlijst staat er (vrijwillig) bij
  met de allergenen al vet, net als de energie in kJ én kcal. "Overige
  allergenen" en "noten" zijn geen etikettekst: de app zegt dat je het allergeen
  of de noot zelf noemt, en in welk ingrediënt het zit. Sulfieten pas boven
  10 mg/l; vanaf 10 % vol geen houdbaarheidsdatum; tot 1,2 % vol is juist de
  ingrediëntenlijst verplicht.
- **Onder de vinkjes**: wat er volgens de ingrediënten nog aangevinkt moet
  worden, wat er te veel staat, of "Klopt met de ingrediënten".
- Zijn de allergenen van een ingrediënt nog niet bekend, dan staat er geen
  Bevat-regel maar **Allergenen opzoeken**; het venster komt daarna met je
  keuzes terug.
- Nog steeds een aanwijzing, geen invulhulp: er wordt niets voorgevinkt. Wat je
  vastlegt is wat er op het gedrukte etiket staat, zodat de controle bij het
  afvullen (CCP 3) echt blijft.

---

## [1.13.43] — 2026-11-03

### Pushen naar de webshop: geen concept meer, de foto blijft staan

- Een bier dat je naar de webshop pusht, ging steeds terug op concept, en de
  foto die er al stond verdween. De app bewaarde bij *Ophalen uit webshop* een
  kopie van de status en de foto's, en stuurde die oude kopie bij elke push
  terug — ook als je het product daarna in WordPress had gepubliceerd of een
  nieuwe foto had gezet.
- Status en foto's volgen nu de winkel. Ze gaan alleen mee als je ze in de
  productkaart (knop `WC`) zelf wijzigt. Na elke push, en bij het openen van de
  kaart, neemt de app de stand van de winkel over.
- Staat een bier op dit moment op concept of mist het zijn foto: zet het één
  keer goed in WordPress. Een push zet het daarna niet meer terug.

---

## [1.13.42] — 2026-11-03

### Afhaalafspraak na de afhaaltermijn

- Kiest een klant een afhaalmoment dat ná de afhaaltermijn ligt, dan blijft
  die afspraak staan: de bestelling vraagt niet om annuleren. Je ziet het wel:
  het moment staat oranje op de bestelling met de regel "Dit afhaalmoment ligt
  na de afhaaltermijn (tot en met …)", en de bestelling staat onder de nieuwe
  chip *Afspraak na de termijn*. Vind je het te laat, mail de klant dan.
- Komt de klant op dat moment niet, dan vraagt de bestelling de dag erna om
  annuleren.
- Een afhaalherinnering die je met de hand stuurt als de termijn al om is,
  noemt geen datum meer (eerder stond daar een dag in het verleden).

---

## [1.13.41] — 2026-11-03

### Afhaalherinnering: de laatste herinnering anders verwoord

De termijnregel in de laatste herinnering luidt nu: "We houden je bestelling
nog tot en met dinsdag 17 november voor je vast. Daarna zullen we je
bestelling annuleren, zodat we er iemand anders blij mee kunnen maken."

---

## [1.13.40] — 2026-11-03

### Afhaalherinnering: de termijn per herinnering

`{annuleerregel}` zegt nu per herinnering iets anders:

- **De eerste herinnering** noemt de afhaaltermijn nog niet.
- **Een volgende** houdt de bestelling vriendelijk vast: "We houden je
  bestelling graag nog 14 dagen voor je vast, tot en met dinsdag 17 november."
- **De laatste** (ook als er maar één herinnering is) zegt dat we daarna
  annuleren: "Dit is onze laatste herinnering: we houden je bestelling nog voor
  je vast tot en met dinsdag 17 november. Daarna annuleren we hem, zodat het
  bier niet te lang blijft staan."
- Nieuwe variabelen voor een eigen tekst: `{vasthoudtot}` (de laatste dag
  voluit) en `{dagen_over}` (hoeveel dagen de klant nog heeft). `{annuleerdatum}`
  blijft de dag waarop er geannuleerd wordt.

---

## [1.13.39] — 2026-11-03

### Afhaalherinnering: vaker, en een afhaaltermijn

- **Tot drie herinneringen,** bijvoorbeeld na 3, 7 en 14 dagen. Elke
  herinnering gaat één keer, op zijn dag. Ging er een met de hand later, dan
  schuift de volgende mee op: hij komt niet vlak na de vorige.
- **Afhaaltermijn** ("Annuleren na … dagen"), voor de houdbaarheid. Daarna
  gaat er geen herinnering meer, en vraagt de bestelling om annuleren: een
  melding op Verkoop, de chip *Over de afhaaltermijn* in Bestellingen en een
  rode regel met de knop *Annuleren* op de bestelling. Dat geldt ook voor een
  klant die een moment koos en niet kwam.
- **Annuleren blijft met de hand.** Een betaalde bestelling moet je in de
  webshop terugbetalen, en dat kan de app niet. Het annuleervenster zegt dat
  er nu ook bij als de bestelling betaald is maar nog geen factuur heeft.
- **In de mail:** met `{annuleerregel}` staat de datum erin ("Kies je geen
  moment, dan annuleren we je bestelling op 18-11-2026."), en de
  standaardtekst neemt die regel op. Zonder afhaaltermijn blijft hij leeg.
  Ook beschikbaar: `{annuleerdatum}`.
- Bij de bestelling staan alle verstuurde herinneringen en de afhaaltermijn.

---

## [1.13.38] — 2026-11-03

### Afhaalherinnering automatisch

De afhaalherinnering kan nu vanzelf: zet bij Instellingen → Bedrijf →
E-mailtemplates → *Afhaalherinnering* *Automatisch versturen* aan.

- **Wanneer:** bij de automatische webshopimport, als een afhaalklant na het
  ingestelde aantal dagen (standaard 3, in te stellen van 1 tot 60) nog geen
  afhaalmoment koos. Het moment uit de winkel is dan net ververst, dus wie
  intussen koos krijgt niets.
- **Eén keer per bestelling,** en alleen voor bestellingen die binnenkomen
  nadat je het aanzet: er gaat geen achterstand in één keer de deur uit.
  Oudere bestellingen vind je onder de chip *Geen afhaalmoment* en mail je met
  de hand. Een herinnering die meer dan twee weken te laat zou komen, gaat niet
  meer vanzelf.
- **Zoals de andere automatische mails:** één voor één, het stempel pas na
  verzenden, bij een fout stopt de ronde en staat de melding in het
  synclog; zonder open tabblad gaat er niets.
- Het aantal dagen geldt ook voor de melding op Verkoop.

---

## [1.13.37] — 2026-11-03

### Afhaalherinnering: kies je afhaalmoment

Een nieuwe mail voor een afhaalklant die nog geen moment koos waarop hij
langskomt.

- **Op de bestelling:** zolang een afhaalbestelling openstaat zonder
  afhaalmoment (en niet "in overleg") staat er *Mail afhaalherinnering*. De
  mail heeft onderaan dezelfde knop *Kies je afhaalmoment* als de
  bestelbevestiging; het gekozen moment komt bij de volgende import vanzelf
  mee. Bij de bestelling staat daarna "Afhaalherinnering gemaild op …".
- **Terugvinden:** in Bestellingen de chip *Geen afhaalmoment* (alleen als er
  zulke bestellingen zijn). Op Verkoop vraagt een afhaalbestelling die al
  drie dagen zonder moment wacht en nog geen herinnering kreeg om aandacht —
  één keer.
- **Eigen tekst:** Instellingen → Bedrijf → E-mailtemplates →
  *Afhaalherinnering*, met de variabelen {naam}, {nr}, {regels},
  {afhaalregel}, {afhaallink}, {afhaallocatie}, {dagen}, {besteldatum} en
  {brouwerij}. Zonder eigen tekst geldt een neutrale standaardtekst in vijf
  talen.
- Alleen met de hand: deze mail gaat nooit vanzelf (sinds 1.13.38 kan dat wel).

---

## [1.13.36] — 2026-11-03

### Eigen pakbonlayout

De pakbon kan nu een eigen layout krijgen, net als de factuur: Instellingen →
Bedrijf → **Pakbonlayout** (HTML en CSS, met *Standaard als startpunt laden*,
*Voorbeeld bekijken* en *Terug naar standaard* met terugweg).

- Zonder eigen layout is de pakbon precies zoals hij was.
- De eigen layout geldt ook voor de pakbonnen die met de picklijst worden
  afgedrukt. Houd de CSS daarom onder een eigen klasse, anders verandert de
  picklijst mee.
- Velden: dezelfde brouwerij- en klantgegevens als op de factuur (ook in
  delen en als voet), pakbonnummer, datum (ook voluit), ordernummer, per regel
  bier, verpakking, inhoud, lot, THT en batch, concept of voor in de doos, het
  totaal aantal stuks (en hoeveel er al in de doos zit) en de opmerking.
- Een fout in de eigen layout: de app valt terug op de standaard, zodat een
  pakbon altijd te printen is.
- Noemt de opmaak een lettertype van de app, dan gaat het mee naar het
  printvenster en de PDF-bijlage.

---

## [1.13.35] — 2026-11-03

### Meer mogelijkheden voor een eigen factuurlayout

Een eigen layout (Instellingen → Bedrijf → Factuurlayout) kan nu meer:

- **De stand van de factuur:** `status_klasse` (`open`, `vervallen`, `betaald`,
  `credit`), de vlaggen `is_open`, `is_vervallen` en `is_credit`, en een label
  (`status_label`: "te betalen", "vervallen" …). Vervallen = nog open en voorbij
  de vervaldatum (dezelfde dagrekening als de te-laat-badge), of al in
  herinnering of aanmaning.
- **Datums voluit:** `vervaldatum_lang` en `betaald_op_lang` ("17 november
  2026"), in de taal van de app; `heeft_betaald_op`, en `credit_van` (het
  gecrediteerde factuurnummer, als dat bekend is).
- **Gegevens in delen:** het adres van de afnemer apart van e-mail en
  BTW-nummer (`klant_adres`, `klant_extra`), en van de brouwerij het adres,
  contact en registratie (`brouwerij_adres`, `brouwerij_contact`,
  `brouwerij_registratie`) en drie voetregels (`voet_regels`). Ze volgen de
  schakelaars van de factuurvelden.
- **Betaallink:** `betaallink` en `betaallink_tekst` naast de QR — alleen een
  https-link, en nooit op een creditnota.
- **Paginavoet op elke pagina:** `voet_css` en `factuurnummer_css` zijn veilig
  binnen een `@page`-regel in de layout (`content: "{{{voet_css}}}"`).
- **Lettertypes:** noemt de opmaak een lettertype dat de app zelf heeft (Space
  Grotesk, Jost, IBM Plex Mono), dan gaat dat mee naar het printvenster en de
  PDF-bijlage. Daardoor tonen ook de standaardfactuur bij het thema Craftery en
  een eigen layout met die lettertypes nu echt die letters.

De naam Craftery, het logo en de huisstijl van Craftery Brewing vallen niet
onder de AGPL; dat staat nu in `TRADEMARKS.md` (aanvullende bepaling, artikel
7(e)) en in de README.

---

## [1.13.34] — 2026-11-03

### Brouwlog: per batch het product in de webshop kiezen

De koppeling tussen een batch en het bier in de webshop loopt niet meer via de
naam, maar via het product zelf. Een batch heet in de brouwlog zoals het
product waaraan hij gekoppeld is.

- **Op de batchpagina**, in het blok "Brouwlog op de website", staat de keuze
  **Product in de webshop**:
  - **Automatisch** (standaard, vooringevuld met de beste gok): het product
    waaronder je de batch hebt afgevuld (na een rebrand het nieuwe), in de
    verpakking waarin het meeste ging; vóór het afvullen het product van de
    batch.
  - **Een product kiezen** uit de artikelen die in de webshop staan. De batch
    heet dan ook zo.
  - **Geen link naar de webshop**, bijvoorbeeld bij een eigen etiket.
- **Een batch zonder product**, of met een product dat niet in de webshop staat
  (een eigen etiket), houdt zijn eigen naam en krijgt **geen link**. De site
  gaat dan niet meer zelf op naam zoeken.
- BrewAdmin stuurt per batch het WooCommerce-product en de SKU van het
  gekoppelde artikel mee, of "geen link". De SKU en "geen link" werken met de
  plugin **Craftery Brouwerij 1.2.1** en het **Craftery-thema 6.9.6** (eerst de
  plugin uploaden, dan het thema). Wijst BrewAdmin een product aan dat niet
  zichtbaar in de winkel staat, dan komt er geen link in plaats van een gok. Met
  plugin 1.2.0 gebruikt de site alleen het product-ID en zoekt hij anders nog
  op naam, maar dan op de productnaam.

---

## [1.13.31] — 2026-11-03

### Brouwlog: gerebrande batches heten zoals ze verkocht worden

Een gerebrande batch stond in de brouwlog onder de naam waaronder hij gebrouwen
was, en vond daardoor zijn bier in de winkel niet. Batch #124 stond er
bijvoorbeeld als "Rollbok" zonder link, terwijl hij als **Bokchain** verkocht
wordt.

- De brouwlog neemt nu de naam en de webshoplink van het product waaronder de
  batch is **afgevuld**. Na een rebrand is dat het nieuwe product; vóór het
  afvullen blijft het de naam van de batch zelf.
- Deels gerebrand (een deel onder een ander etiket): het product met de meeste
  liters telt.
- Op de batchpagina staat bij een gerebrande batch onder "Dit komt er publiek"
  een regel als: *gebrouwen als Rollbok, verkocht als Bokchain*. Die regel is
  alleen voor jou; op de site staat alleen de verkoopnaam.
- Geen wijziging nodig op de webshop: dezelfde plugin Craftery Brouwerij 1.2.0
  en hetzelfde thema.

---

## [1.13.30] — 2026-11-03

### WhatsApp-logo in de mail: geen vraagteken meer

Had de brouwerij een logo én stond er een WhatsApp-link in de uitnodiging, dan
toonde onder meer Apple Mail een vraagteken in plaats van het WhatsApp-logo.
De server hing elke ingesloten afbeelding opnieuw aan het HTML-deel; bij de
tweede kwam die daardoor in een extra laag terecht (een `multipart/related` ín
een `multipart/related`), en daar zoekt een mailprogramma niet. Nu staan het
logo en het WhatsApp-logo samen naast de HTML in één laag, zoals het hoort.
Mails met maar één afbeelding waren al goed en blijven gelijk.

## [1.13.29] — 2026-11-03

### Brouwlog: per batch een release note op je webshop

BrewAdmin kan nu per batch een korte release note naar je webshop sturen, voor
de pagina **/brouwlog/**. Het is optioneel en staat standaard **uit**; er komt
niets op de site zonder dat je het per batch aanvinkt.

- **Aanzetten:** Instellingen → Koppelingen → WooCommerce koppeling, blok
  **Brouwlog**: aan/uit, *Voorbeeld* (het exacte bericht met het aantal batches
  en de grootte), *Test verbinding* (plugin-versie, laatst ontvangen, aantal
  batches op de site en de link naar de pagina), *Nu versturen*, en de laatste
  stand met wat de site eventueel oversloeg en waarom.
- **Per batch:** op de batchpagina het blok **Brouwlog op de website** met het
  vinkje *Op de brouwlog*, een eigen publieke notitie (max. 600 tekens, los van
  de interne notities) en een regel met wat er publiek komt, bijvoorbeeld
  "#126 · Tripel A · vergisten · gebrouwen 24-10-2026 · 120 L · OG 1.072 · FV2".
  Gaat een batch niet mee (geen batchnummer, nog Gepland), dan staat er waarom.
- **Wat er publiek komt:** batchnummer, bier, status, brouw- en afvuldatum,
  liters, flessen, gemeten ABV/OG/FG, tank, je notitie en een link naar het
  bier in de winkel. Alleen gemeten of vastgezette waarden, nooit verwachte.
  **Nooit** fusten, de taplijst, klanten, bestellingen, prijzen, recepten of
  interne notities.
- **Versturen doet de server**, ook als de app dicht is: elke 15 minuten de
  hele lijst als er iets veranderd is, en voor de zekerheid eens per dag. Een
  uitgevinkte batch verdwijnt bij het volgende bericht van de site; de brouwlog
  uitzetten haalt alles meteen weg.
- **Nodig op de webshop:** de WordPress-plugin **Craftery Brouwerij 1.2.0** of
  nieuwer (dezelfde API-sleutel als de WooCommerce-koppeling, met
  schrijfrechten, van een beheerder of winkelmanager) en voor de pagina zelf het
  **Craftery-thema 6.8.0** of nieuwer.

---

## [1.13.28] — 2026-11-03

### Mails in de stijl van de webshop (Craftery, thema v6)

De Craftery-mailstijl is gelijkgetrokken met het ontwerp van de webshop:

- **Kaart:** inktrand, ronde hoeken (24 px) en een harde amber schaduw.
- **Knoppen:** amber pil met inkt-tekst (Space Grotesk 600, 17 px) en een
  commandoregel in mono eronder. De pil is een tabelcel, dus ook Outlook toont
  een amber vlak (zonder ronde hoeken).
- **"Hoe smaakte het?":**
  - bovenaan `$ cat hoe-smaakte-het.md` met het onderwerp als kop in Jost;
  - de bieren als donkere terminaltabel, met per bier de Untappd-link in amber,
    gestippelde regels en een groene `→ exit 0`;
  - de reviewknop met `$ git commit -m "review"` eronder.
  - De platte tekst, de afmeldlink en List-Unsubscribe zijn ongewijzigd.
- **Alle mails** zijn licht, ook in donkere modus (`color-scheme`), en krijgen
  op een telefoon kleinere marges en een knop over de hele breedte.

Nieuw onder Instellingen → Bedrijf → **Opmaak van de mails**:
- **Stijl:** *Volgt het thema* (standaard, zoals tot nu toe), *Standaard* of
  *Craftery*. Craftery is dus nooit vanzelf de stijl voor iedereen.
- **Map met lettertypes:** een https-map met de woff2-bestanden van Jost, Space
  Grotesk en IBM Plex Mono. Apple Mail en iOS laden die als de server
  `Access-Control-Allow-Origin` meestuurt; Gmail en Outlook vallen terug op
  Futura/Helvetica/Menlo. Leeg = alleen die terugval.

---

## [1.13.27] — 2026-11-03

### Alleen nog de mail "Hoe smaakte het?"

De serveertipsmail en de taplijstmail na een webshopbestelling zijn helemaal
weggehaald: code, instellingen, standaardteksten (vijf talen), droge run en
tests. Ook de variabele `{serveertips}` in de bestelbevestiging is weg; die
bestond alleen voor de serveertipsmail. Wie hem toch in een eigen sjabloon had
staan, ziet hem nu letterlijk staan: haal hem daar weg.

De mail "Hoe smaakte het?" werkt zoals hij werkte: per bier de Untappd-link,
na afhalen een reviewlink, alleen met toestemming of bij soft opt-in,
afmelden met één klik, de afmeldzin per grondslag, proefstand en droge run.

- **Instellingen blijven bewaard.** De wachttijd staat nu bovenaan
  (`dagen`, `vanaf`); een wachttijd die nog onder het oude `stappen.smaak`
  staat, wordt gelezen. Het sjabloon (`mail_templates.na_smaak`), de
  verzendstempels (`na_smaak`) en de afmeldlijst blijven gelijk.
- **Geen aparte schakelaar meer.** Met één mail is de stand (Uit, Proef, Aan)
  de schakelaar; "Deze mail versturen" is weg.
- Oude sjablonen en stempels van de serveertips- en taplijstmail blijven in de
  opslag staan, maar worden nergens meer gebruikt.

---

## [1.13.26] — 2026-11-03

### Na-aankoopmails: afmeldzin past bij "alleen met toestemming"

De zin boven de afmeldlink volgt nu de grondslag. Bij *Alleen met toestemming*:
"Je krijgt deze mail omdat je bij je bestelling hebt aangegeven dat je hem wilt
ontvangen." Bij *Bestaande klanten (soft opt-in)* blijft het "Je krijgt deze
mail omdat je bij {brouwerij} hebt besteld." In vijf talen.

---

## [1.13.25] — 2026-11-03

### Na-aankoopmails: "alleen met toestemming" per bestelling

- **Toestemming per bestelling.** Bij *Alleen met toestemming* krijgt een
  bestelling alleen mail als de klant bij déze bestelling het vinkje aanzette,
  voor alle drie de mails (ook de serveertips). Voorheen telde een vinkje bij
  een eerdere bestelling ook voor latere bestellingen zonder vinkje.
- **Intrekken stopt alles tot die dag.** Zet de afmeldpagina van de webshop
  het vinkje op een bekende bestelling van ja naar nee, dan onthoudt de import
  die dag (`wc_mail_vinkje_op`). Alle bestellingen van dat adres tot en met die
  dag krijgen dan niets meer (reden *toestemming ingetrokken*). Hetzelfde geldt
  voor een adres op de afmeldlijst. Een nieuwe bestelling waarbij de klant
  opnieuw het vinkje aanzet, telt weer.
- Bij *Bestaande klanten (soft opt-in)* verandert niets: afgemeld of bezwaar
  geldt voor altijd.

---

## [1.13.24] — 2026-11-03

### Na-aankoopmails: afmelden met één klik

Staat er een eigen https-afmeldpagina bij de na-aankoopmails, dan gaat ook de
kop `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) mee. Gmail
en Apple Mail tonen dan een afmeldknop die meteen afmeldt: de mailclient POST
`List-Unsubscribe=One-Click` naar die pagina, die de afmelding zonder knop
moet verwerken. Bij de standaard (een mail met "Afmelden") gaat die kop niet
mee. De server weigert de kop zonder https-afmeldlink.

---

## [1.13.23] — 2026-11-03

### Mails na een webshopbestelling (standaard uit)

Nieuw onder Instellingen → E-mailtemplates: drie mails die een webshopklant
vanzelf krijgt, elk apart aan of uit, met een eigen wachttijd en een eigen
tekst (leeg = de standaardtekst, in vijf talen).

| Mail | Wanneer (standaard) | Inhoud |
|---|---|---|
| Serveertips | direct na de betaalde bestelling | de serveertip van elk bier in de bestelling |
| Hoe smaakte het? | 10 dagen na afhalen of verzenden | per bier de Untappd-link; na afhalen een reviewlink |
| Nu op de taplijst | 30 dagen na de laatste bestelling | de actieve bieren met verkoopbare voorraad + knop naar de webshop |

- **Drie standen.** *Uit* (standaard) verstuurt niets. *Proef* stuurt elke
  mail naar je eigen proefadres, met [Proef] in het onderwerp en bovenaan
  naar wie hij anders zou gaan. *Aan* stuurt naar de klant. Alleen
  bestellingen van ná het aanzetten tellen mee: aanzetten stuurt nooit een
  achterstand de deur uit, ook niet bij de wissel van proef naar aan.
- **Wie krijgt ze?** *Bestaande klanten (soft opt-in)*: elke webshopklant,
  behalve wie zich afmeldde of in de checkout bezwaar maakte. *Alleen met
  toestemming*: alleen wie in de checkout een vinkje zette. Het vinkje leest
  de import als order-meta (sleutel instelbaar, standaard niet gelezen) en
  staat als `wc_mail_vinkje` op de bestelling.
- **Afmelden in elke mail.** Onderaan een afmeldregel (in de HTML klein in de
  voet, in de platte tekst als laatste regel) en als `List-Unsubscribe`-kop,
  zodat het mailprogramma een afmeldknop toont. Standaard opent die een mail
  met "Afmelden" naar het adres van de brouwerij; een eigen afmeldpagina met
  `{winkel}`, `{id}` en `{sleutel}` kan ook. Zonder afmeldlink gaat er niets.
  Afgemelde adressen staan in een eigen lijst (`mail_afmeldingen`), die elke
  schrijvende rol mag bijwerken.
- **Nooit te veel.** Elke mail één keer per bestelling (`mails_verstuurd`),
  één mail per adres per ronde, twee dagen rust tussen twee mails aan
  hetzelfde adres, hooguit tien per ronde, de taplijst niet als de klant
  intussen opnieuw bestelde, en een mail die meer dan twee weken te laat zou
  komen vervalt.
- **Droge run.** Het blok laat per recente webshopbestelling zien wat elke
  mail doet (verstuurd, aan de beurt, gepland op, of waarom niet) — in de
  stand Uit alsof de mails de afgelopen 60 dagen aan stonden. Per mail een
  voorbeeld, dat je naar je proefadres kunt sturen; de klant krijgt hem niet.
- **Serveertips in de bestelbevestiging.** De bestelbevestiging kent nu ook
  `{serveertips}`. Zet je die in je eigen sjabloon, dan gaat de losse
  serveertipsmail niet (anders kreeg de klant de tips twee keer).
- **Hoe het verstuurt.** Net als de automatische bevestiging verstuurt de app
  de mails zelf, na de automatische webshopimport, zolang BrewAdmin ergens
  open staat; binnen de importlease, dus nooit twee tabbladen tegelijk.

---

## [1.13.22] — 2026-11-01

### Brewfather: per onderdeel uit, lezen of schrijven

Onder Instellingen → Koppelingen → Brewfather kies je nu per onderdeel wat de
app met Brewfather doet. Zo kan de een in Brewfather plannen en meten (lezen)
en de ander in BrewAdmin brouwen en Brewfather alleen bijwerken (schrijven).

| Onderdeel | Te kiezen | Standaard |
|---|---|---|
| Recepten (Recepten → Sync) | uit · lezen | lezen |
| Ingrediënten (Ingrediënten → Sync) | uit · lezen | lezen |
| Voorraad (knop bij een ingrediënt) | uit · schrijven | schrijven |
| Status van batches | uit · lezen · schrijven | lezen |
| Meetwaarden van batches | uit · lezen · schrijven | lezen |

- **Zonder keuze blijft alles zoals vóór 1.13.20**: status en meetwaarden komen
  uit Brewfather. Brouw je in BrewAdmin, zet die twee dan op *schrijven*.
- **Lezen** werkt zoals in 1.13.19: een lege waarde wordt gevuld, een waarde
  die hier is aangepast wordt nooit stil overschreven (een melding op de batch
  vraagt wat er moet gebeuren), de status gaat alleen vooruit en langs de
  tank- en CCP-controles, en elke overname komt in het auditlogboek. Na een
  nieuwe koppeling haalt de app de batch meteen op.
- **Schrijven** werkt zoals in 1.13.20, maar stuurt alleen de delen die op
  schrijven staan. Status en meetwaarden kunnen elk een eigen richting hebben.
- **De server houdt zich eraan.** Wat uit staat of niet op schrijven staat,
  gaat ook langs een omweg niet naar of van Brewfather (403, met een regel in
  het serverauditlog). Knoppen voor iets wat uit staat verdwijnen.
- **Welke rechten de API-sleutel nodig heeft** staat er nu bij en volgt je
  keuze; de statusvertaling toont de richting die je gekozen hebt.

## [1.13.21] — 2026-11-01

### Alles uit de Craftery-kopie in de gewone BrewAdmin

De verbeteringen die in een aparte kopie voor Craftery zijn gebouwd (1.13.7 t/m
1.13.20 hieronder) zitten nu in de gewone app. Je werkt je bestaande add-on bij
en houdt je database; er is geen tweede add-on meer nodig. Wat voor iedereen
anders is dan in die kopie:

- **Craftery is een thema, niet de standaard.** De standaard blijft amber; kies
  Craftery onder Instellingen → App → Navigatiekleur.
- **Mails, facturen, pakbonnen en het batchdossier** krijgen de Craftery-opmaak
  alleen als dat thema gekozen is. Anders blijft de vertrouwde opmaak, nu met
  dezelfde opbouw: de "Wist je dat?"-uitnodiging staat rechts in de voet naast
  je bedrijfsgegevens. Een eigen factuurlayout gaat altijd voor.
- **Geen ingebouwd Craftery-logo:** zonder eigen logo toont de app het oude
  standaardlogo. Upload je eigen logo onder Instellingen → App.
- **Loginpagina (directe poort):** weer de neutrale standaardkleuren; de tekst
  op de knop wordt nu wel vanzelf donker op een licht accent.
- **Brewfather:** per onderdeel instelbaar, zie 1.13.22.

## [1.13.20] — 2026-11-01

### Brewfather: batches gaan alleen nog naar Brewfather

Er wordt in BrewAdmin gebrouwen, dus BrewAdmin is leidend voor batches.

- **Terugschrijven.** Een gekoppelde batch gaat vanzelf naar Brewfather: de
  status (Gepland → Planning … Afgevuld → Completed) en de meetwaarden die hier
  ingevuld zijn (OG, FG, pre-boil-SG, kookvolume begin en eind, liters vergist,
  afgevulde liters, maisch-pH, pH bier). Een paar seconden na een wijziging, en
  alleen als er iets veranderde. Een leeg veld wist in Brewfather niets. Een
  gesloten batch gaat niet meer (anders zou een gearchiveerde batch in
  Brewfather terug op Completed springen). `utils/bfTerugschrijven.ts`
- **Niets meer ophalen.** Bij het openen van de app wordt geen batch, status of
  meting meer uit Brewfather gehaald. Daarmee verdwijnen ook de melding
  "Brewfather zegt iets anders" en de statusovername uit 1.13.19. Recepten en
  ingrediënten komen wel uit Brewfather, zoals altijd.
- **Koppelen blijft nodig:** Brewfathers API kan geen batch aanmaken. Maak de
  batch één keer in Brewfather aan vanuit het recept en koppel hem hier (⋯ op de
  batch, of *Nieuw in Brewfather* op Batches › Lopend, dat de bijpassende batch
  voorstelt). Meteen daarna gaat de batch naar Brewfather.
- **Problemen zichtbaar:** lukte het niet, dan zegt de batch wat Brewfather
  antwoordde; de app probeert het na een kwartier opnieuw. Kent Brewfather de
  batch niet meer, dan staat er een melding met *Koppel aan Brewfather* en
  *Koppeling verbreken*.
- **Server:** de Brewfather-doorgang laat nu ook de status en deze meetwaarden
  van één batch door, en verder niets (geen `null`, geen andere velden).
- **De sleutel heeft nu ook "batches schrijven" nodig** (Brewfather → Instellingen
  → API). De instellingen zeggen welke rechten.
- Weg: `utils/bfStatus.ts`, `utils/bfBatchSync.ts`, `bfMapBatch`, `bfMapBis` en
  `BF_TO_APP` (de oude ophaalrichting).

## [1.13.19] — 2026-11-01

### Brewfather: weer koppelen, niet meer stil overschrijven

Uit het onderzoek naar Brewfather (de vier punten die eerst moesten).

- **Batches weer koppelen.** Sinds het oude importscherm in 1.12.42 verdween,
  kreeg geen nieuwe batch meer een Brewfather-koppeling, en dus nooit OG, FG of
  status uit Brewfather. Nu op de batch: ⋯ → *Koppel aan Brewfather*, met een
  voorstel op recept en brouwdag. Op Batches › Lopend staat *Nieuw in
  Brewfather*: lopende Brewfather-batches zonder batch hier. Hoort er een bij
  een batch die al bestaat, dan biedt de rij koppelen aan; anders opent
  *Plannen* "Wat brouw je?" met recept en brouwdag ingevuld, en de nieuwe batch
  krijgt de koppeling (`utils/bfKoppeling.ts`).
- **Niet meer stil overschrijven.** De sync bij het openen zette OG, FG, liters,
  rendementen en pH elke keer terug op de Brewfather-waarde, ook als je ze hier
  had verbeterd. Nu: een leeg veld wordt gevuld, een veld dat sinds de vorige
  sync niet is aangepast volgt Brewfather, een hier aangepast veld blijft staan.
  Zeggen beide kanten iets nieuws, dan toont de batch "Brewfather zegt iets
  anders" met per veld *Neem Brewfather over* of *Houd deze*. Na het afvullen
  vult de sync alleen nog lege velden; een vastgezette ABV blijft altijd staan.
  Elke overname is een auditregel (`utils/bfBatchSync.ts`).
- **Verwijderd in Brewfather.** Een gekoppelde batch die niet meer in
  Brewfather staat (alleen als de hele lijst goed binnenkwam, nu ook
  gearchiveerde batches) krijgt een melding met *Koppeling met Brewfather
  verbreken*.
- **Kleur in EBC.** Brewfather geeft kleur in SRM; de app nam dat getal over als
  EBC, dus bier uit Brewfather stond ongeveer half zo donker. Nu omgerekend
  (EBC = SRM × 1,97). Recepten die al binnen zijn worden goed bij de volgende
  receptsync (Recepten → Sync). Een EBC die al op een product of etiket is
  vastgelegd verandert niet vanzelf.
- **Brewfather-doorgang dichter.** Schrijven naar Brewfather kan alleen nog voor
  de voorraad van één ingrediënt (`_bf_patch_toegestaan`); al het andere krijgt
  403 en een auditregel. Een fout van Brewfather komt met Brewfathers eigen
  melding en de wachttijd (`Retry-After`) bij de app aan in plaats van een lege
  `{}`; een mislukte voorraadpagina breekt de ingrediëntensync af in plaats van
  half te importeren. De instellingen noemen welke rechten de sleutel nodig
  heeft.
- Tests: `bfBatchSync.test.ts`, `bfKoppeling.test.ts`, `bfFout.test.ts`, de
  kleur in `bierKleur.test.ts`/`api-bfRecepten.test.ts`, en `TestBrewfatherDoorgang`
  in pytest (met een nep-Brewfather).

## [1.13.18] — 2026-10-31

### Administratie-overzicht en kassa (UI-plan fase 5.2 en 5.3)

- **Administratie-overzicht:** onder de omzet en de inkoop van deze maand staat
  nu het bedrag van vorige maand ter vergelijking (dezelfde filters als
  Facturen, ook over de jaargrens; getest). De drie handelingen (inkoopfactuur,
  bankafschrift, BTW-aangifte) staan als gewone knoppen rechts boven in plaats
  van drie brede knoppen onderaan.
- **Kassa:** op een tablet en een bureau zijn de tikvlakken van de tegels groter
  en de prijs groter (in mono). De bon blijft rechts staan en scrolt zelf als
  hij lang wordt.
- **Tabs:** het telbolletje (zoals bij Bestellingen) staat in de Craftery-tabs
  naast de tekst in plaats van eroverheen.
- `docs/UI-PLAN.md` bijgewerkt: alle vijf fases gebouwd, met wat er anders liep.

## [1.13.17] — 2026-10-31

### De huisstijl doorgetrokken (UI-plan fase 4 en 5.1)

- **Tabs zoals op de site:** de paginatabs op het bureau zijn één blok met een
  inktrand, in mono, met de actieve tab inktzwart. Op de telefoon is de
  actieve chip ook inktzwart.
- **Balk:** de actieve werkruimte heeft een amber streep aan de rand.
- **Kaarten:** in kaartkleur in plaats van koud wit. Alleen een tank die nu
  aandacht vraagt (afvullen over tijd, een temperatuurmelding) krijgt de
  inktrand met harde schaduw van de site, zodat je hem tussen de andere ziet.
- **Tankkaart zonder meting:** één regel "nog geen meting" met de knop *Meten*
  (opent het meetvenster voor die batch) in plaats van drie lege kolommen met
  streepjes.
- **Factuur, pakbon, picklijst en herinnering:** inkt in plaats van grijs, een
  inktlijn onder de kop, papieren tabelkoppen, bedragen in mono en het
  betaalblok als kaart met inktrand. Een eigen factuurlayout gaat voor.
- **Loginpagina van de directe poort:** standaard amber op inkt, en de knoptekst
  is donker op een licht accent (wit op amber was 2:1).

## [1.13.16] — 2026-10-31

### Cijfers, uitgeschakelde knoppen en focus (UI-plan fase 2.2, 2.3, 3.3, 3.4)

- **Kerncijfers in mono:** bedragen en metingen die je in één oogopslag leest
  (de tegels van het Administratie-overzicht, prijzen op de kassategels, de
  bon, de meetstrip op de tankkaart, het totaal onder Facturen) krijgen de
  klasse `cijfer`: cijfers even breed, en bij Craftery IBM Plex Mono, zoals op
  de site.
- **Uitgeschakelde knop:** grijs in plaats van een bleke themakleur (een bleke
  amber knop leek "bijna aan"). `Btn` kan de reden eronder tonen (`reden`);
  "Meting toevoegen" zegt nu "Vul eerst de SG in".
- **Focus:** de focusring in de themakleur gebruikt overal de 3:1-tint; bij
  Craftery-amber was hij 2:1 en dus nauwelijks te zien. Knoppen en links zonder
  eigen ring krijgen een omlijning in die kleur, en een invoerveld een rand.
- **Typeschaal** vastgelegd in CLAUDE.md: paginatitel, sectiekop, tekst, meta.
- Beweging (3.2) bleek al geregeld: `index.css` zet bij "minder beweging" alle
  knipperende en draaiende animaties uit.

## [1.13.15] — 2026-10-31

### Geen browser-pop-ups meer (UI-plan fase 3.1)

Alle 61 `alert()`-, `confirm()`- en `prompt()`-vensters zijn vervangen door de
eigen patronen van de app. Een browser-pop-up blokkeert op een telefoon het
hele scherm en past niet bij de app.

- **Meldingen** staan nu in de pagina of in het open venster, bij de knop die
  ze veroorzaakte (een rode regel of `PaginaMelding`): het bestelformulier,
  Statiegeld, Ingrediënten (correctie, ontvangst, onderdelen, verpakkingen) en
  alle kaarten in Instellingen.
- **Verwijderen** (ingrediënt, verpakking, onderdeel, waterprofiel,
  schoonmaaktaak, accijnstarief, alternatieve rekening, logo, eigen
  factuurlayout, ingrediënttype, kostensoort, GN-code, takengroep, mutatielog)
  gebeurt na vijf seconden met *Ongedaan maken*. Wat je weghaalt verdwijnt
  meteen uit beeld. De auditregel wordt pas geschreven als het echt gebeurt.
- **Onomkeerbaar vraagt toestemming in een venster:** een backup terugzetten
  (een kapot bestand meldt zijn fout in hetzelfde venster), de eenmalige
  opruiming van lege inkoopfacturen bij het opstarten, en *Alle data wissen*:
  daar typ je RESET in een veld naast de knop in plaats van in een
  browser-pop-up.
- **Printvenster geblokkeerd** zonder eigen plek op de pagina (batchdossier,
  herinnering): een melding bovenin de app (`toonMelding`).
- 21 nieuwe teksten in de vijf talen; de uitleg bij *Log wissen* noemt nu de
  vijf seconden om het ongedaan te maken.

## [1.13.14] — 2026-10-31

### Het Craftery-thema overal leesbaar (UI-plan fase 1)

- **Warme grijzen:** in het Craftery-thema hebben alle grijzen een bruine
  ondertoon, zoals op de site, en lichte grijze tekst (`text-gray-400`, 422
  plekken) haalt nu 4,5:1 op papier (was 2,2:1). Technisch: Tailwind-grijs loopt
  via CSS-variabelen; de andere thema's houden exact het oude grijs.
- **Waarschuwing ≠ merkkleur:** oranje ("let op", "verpakken te laat",
  "etiket nog niet vastgelegd") is in het Craftery-thema roest, zodat het niet
  meer op de amber knoppen lijkt. Ook via variabelen; de andere thema's houden
  hun oranje.
- **Eén statuspil:** `StatusPil` met één kleurentabel (`PIL_KLEUR`) vervangt de
  losse tabellen op Te picken, Voorraad en komt eraan, de productlijst en de
  productkop.
- **Batchnaam in Nu actief:** "Werfhop IPA #2610" in plaats van "Naamloos"
  (`batchTitel`, zoals overal).
- **Tank zonder bierkleur:** strokleurig in plaats van blauw (Vergisten) of
  amber (Conditioneren).
- **Getest:** contrast van de warme grijzen en het roest, tintverschil met amber,
  en dat de andere thema's het grijs en oranje van Tailwind houden.

## [1.13.13] — 2026-10-31

### Leesbaarheid: de accentkleur als tekst en geen tekst onder 12 px

Fase 1.1 en 2.1 van `docs/UI-PLAN.md`.

- **Accent als tekst:** op 28 plekken stond de accentkleur rechtstreeks als
  tekstkleur (de streeftemperatuur en "100% vergist" op de batchpagina, bedragen
  op Statiegeld, links). Bij een licht accent zoals Craftery-amber was dat 2:1.
  Ze gebruiken nu `--t-accent-text`: dezelfde tint, donkerder gemaakt tot 4,5:1.
  Een icoon in de accentkleur bij hover (`.t-icon-hover`) gebruikt de 3:1-tint.
- **Kleine tekst:** 9 en 10 px zijn weg. Gewone tekst is minstens 12 px
  (147 plekken), een badge met eigen achtergrond minstens 11 px.

## [1.13.12] — 2026-10-31

### "Wist je dat?" in de voet van je mails, met het WhatsApp-logo

De uitnodiging onder je mails is een klein blokje geworden, rechts in de voet
naast je bedrijfsgegevens (op een telefoon eronder), in de vorm van een
"Wist je dat?".

- **Kop:** "// Wist je dat?" in de koppenletter, met de `//` van de site.
  Instelbaar onder Instellingen → Bedrijf → *Uitnodiging onder je mails* (nieuw
  veld *Kop*); leeg = "Wist je dat?".
- **WhatsApp:** wijst de link naar WhatsApp (`chat.whatsapp.com`, `wa.me`, een
  kanaal), dan staat het WhatsApp-logo naast de kop en is de knop
  WhatsApp-groen met donkere tekst. Het logo gaat als plaatje in de mail mee
  (zoals je eigen logo) en alleen bij een WhatsApp-link. Een andere link houdt
  een zwarte knop zonder logo.
- **Kortere standaardteksten:** "Nieuwe bieren verschijnen altijd eerst in onze
  WhatsApp-groep." met de knop "Doe mee op WhatsApp" (bij een andere link de
  algemene variant). Heb je zelf een tekst ingevuld, dan blijft die staan; maak
  het veld leeg voor de nieuwe.
- **Platte tekst:** de kop, de zin en de kale link, zoals voorheen onderaan.
- **Outlook:** de twee kolommen staan daar in een tabel, zodat ze ook daar
  naast elkaar komen.

## [1.13.11] — 2026-10-31

### Plan: de UI verder verbeteren

`docs/UI-PLAN.md`: een plan in vijf fases om de UI te verbeteren in de
huisstijl van Craftery (opgesteld met de skill *ui-ux-pro-max*), met per punt
wat er gemeten is — amber als tekst, te lichte grijze tekst, merkkleur en
waarschuwing door elkaar, te kleine tekst, de oude pop-ups — en hoe groot het
is. Aan de app zelf verandert niets.

## [1.13.10] — 2026-10-31

### De huisstijl van Craftery: app en mails

De app en de mails kunnen het nieuwe ontwerp van de Craftery-webshop volgen
(thema 6.x): papier, inkt en amber. (Ontwikkeld in een aparte kopie en in
1.13.21 overgenomen; zie daar wat er voor de publieke versie anders is.)

- **Thema "Craftery"** (Instellingen → App → Navigatiekleur): een inktzwarte balk, een papieren
  achtergrond, amber knoppen als pil met inkt erop (wit is op amber
  onleesbaar), amber selectie en accenten.
- **Lettertypes van de site:** Space Grotesk voor alle tekst, Jost voor de grote
  koppen en IBM Plex Mono voor codes en nummers. Dezelfde bestanden als de
  webshop, ingebouwd in de app (ongeveer 70 kB): er gaat geen verbinding naar
  Google of naar de site. Alleen bij het Craftery-thema.
- **Mails (bij het thema Craftery):** elke mail aan een klant (bestelbevestiging, verzending, factuur,
  pakbon, herinnering …) heeft een inktzwarte band met het webadres, een
  kaart met een inktrand op papier, amber knoppen als pil, de uitnodiging met
  een inktzwarte knop en de ondertekening in mono. Een mailprogramma kent de
  lettertypes van de site niet: daar wordt het Helvetica/Arial, met Futura voor
  de naam op een Apple-toestel.
- **Getest:** de standaard is in app en server dezelfde, elke tekstkleur in de
  mail haalt 4,5:1 op zijn vlak.

## [1.13.9] — 2026-10-31

### Thema's: eigen tekstkleur op de knop

Een kleurenthema kan nu zeggen welke tekstkleur er óp de knop hoort
(`btnText` in `NAV_THEMES`, CSS `--t-btn-text`) en welke kleur de effen
sectiekop heeft (`hdr`, `--t-hdr`). Nodig voor een thema met een licht accent
zoals amber: wit is daarop onleesbaar. Zonder die velden blijft alles zoals het
was (wit op de knop, de kop in `btnA`).

- **Ook buiten de knop:** het telbolletje op een kassategel, de actieve pil bij
  de afvulsessies, de huidige stap in de batch-flow, de badge in de
  bierinformatie en het schema van de AGP-stroom gebruiken nu dezelfde kleur
  (`.t-btn-text`) in plaats van vast wit.
- **Eigen CSS per thema:** App.tsx zet `data-thema` op `<html>`, zodat een thema
  een eigen lettertype of vorm kan meebrengen onder `html[data-thema="…"]`. Het
  thema wordt nu vóór de eerste weergave gezet (`useLayoutEffect`).
- **Getest:** de tekst op de knop haalt in elk thema 4,5:1 op de knop, de
  hover- en de actieve stand en het accent; wit op de effen kop ook.

## [1.13.7] — 2026-10-31

### Uitnodiging onder je mails

Onder elke mail aan een klant kan nu een korte uitnodiging met een knop staan,
bijvoorbeeld "Wil je als eerste weten wanneer er nieuwe bieren zijn? Word lid van
onze updategroep." met een knop naar je WhatsApp-groep of nieuwsbrief.
Instellen onder Instellingen → Bedrijf → *Uitnodiging onder je mails*: de link,
de tekst en de tekst op de knop. Zonder link gaat er niets mee.

- **Waar:** bestelbevestiging, verzending, afspraak gemist, annulering, pakbon,
  factuur en een losse mail aan een klant, met de hand én automatisch
  verstuurd. In de HTML een licht blok met een omlijnde knop onder de tekst (en
  onder de betaalknop), in de platte tekst de zin met de kale link.
- **Niet bij een betalingsherinnering of aanmaning:** om geld vragen en
  uitnodigen voor de bierengroep gaan niet samen. In het mailvenster staat een
  vinkje *Uitnodiging onder de mail*; daar kun je hem per mail weglaten of bij
  een herinnering toch meesturen. De preview laat zien wat de klant krijgt.
- **De link staat alleen in je eigen administratie**
  (`brewery_details.mail_uitnodiging`), niet in de code. Alleen een http(s)-link
  telt; zonder https:// komt dat er vanzelf voor.

## [1.13.6] — 2026-10-28

### Airco voor de tanks

Haalt een gisttank zijn setpoint niet met zijn eigen koeling of verwarming, dan
kan de app nu de airco van de ruimte bijzetten: koelen als de tanks te warm
blijven, verwarmen als ze te koud blijven. Instellen onder Instellingen → Home
Assistant → *Airco voor de tanks* (standaard uit). Je kiest de airco (een
`climate`-entity in Home Assistant), wat hij mag (koelen, verwarmen of beide) en
welke tanks in zijn ruimte staan.

- **Wanneer aan:** een tank zit al een uur minstens 1 °C naast zijn setpoint en
  komt niet sneller dan 0,2 °C per uur dichterbij. Een tank die na een
  stapwissel of tijdens een cold crash netjes naar zijn doel beweegt, krijgt dus
  geen hulp; vlak na een setpointwissel telt de tank pas mee na dat uur. Alle
  drempels zijn instelbaar.
- **Wanneer uit:** zodra alle tanks een half uur binnen 0,3 °C van hun setpoint
  zitten (na minstens een uur draaien), als er geen bier meer in de tanks ligt,
  als er geen verse metingen meer binnenkomen, of als je de functie uitzet.
- **Andere tanks beschermd:** de airco koelt nooit verder dan het warmste
  tank-setpoint (een tank met alleen koeling kan zichzelf niet opwarmen) en
  verwarmt nooit verder dan het setpoint van de tank die warmte nodig heeft.
  Gaat een tank de verkeerde kant op, dan gaat de airco meteen uit. Wil de ene
  tank koeling en de andere warmte, dan doet de app niets.
- **Jouw airco blijft van jou:** de app neemt de airco nooit over als hij al aan
  staat. Zet je hem zelf uit of anders, dan blijft de app er zes uur vanaf.
- **Zichtbaar:** de kaart toont wat de airco doet en waarom; zolang de app hem
  aan heeft, staat hij in de strook *Nu actief*. Aan- en uitzetten gaat als
  melding via Meldingen en in het serverauditlog.

De server regelt het (in dezelfde ronde als de tankbewaking, elke vijf
minuten), dus het werkt ook als de app dicht is. Nieuwe key
`ruimteklimaat_status` (alleen de server schrijft hem).

---

## [1.13.3] — 2026-10-12

### Voorraad vanzelf naar de webshop na een verkoop

Verkocht je hier iets (een handmatige bestelling of aan de kassa) en raakte
een bier daardoor uitverkocht, dan stond het online nog te koop tot iemand op
"↑ Push voorraad" drukte. Nu gaat de nieuwe voorraad vanzelf naar de webshop:

- **Wanneer:** na het opslaan van een handmatige bestelling, na een
  kassaverkoop en na het annuleren van een bestelling (dan komt de voorraad
  weer vrij). Een paar seconden na de laatste verkoop, zodat een reeks
  kassaverkopen één push wordt.
- **Eerst de webshoporders ophalen.** Een online bestelling die hier nog niet
  binnen is, heeft de webshopvoorraad al verlaagd; een push zonder die
  bestelling zou de voorraad weer ophogen. Daarom importeert de app eerst
  (zonder op het importinterval te wachten) en rekent dan pas. Lukt dat niet,
  omdat een ander tabblad net importeert of de webshop niet bereikbaar is, dan
  gaat er niets naar de winkel: de app probeert het een paar keer opnieuw en
  meldt het daarna.
- **Alleen wat veranderd is.** Alleen de voorraad (`stock_quantity`) van de
  artikelen die afwijken van de vorige push; de productkaart in de webshop
  blijft onaangeroerd. Het artikel onthoudt wat er verstuurd is
  (`wc.voorraad_gepusht`). Merch met eigen voorraad gaat mee.
- **Dezelfde telling als de knop.** "↑ Push voorraad" op Producten en de
  automatische push rekenen nu met één functie (`utils/wcVoorraad.ts`):
  beschikbaar na picks, uitleveringen en afboekingen, min wat open bestellingen
  reserveren; een geblokkeerde afvulling staat nooit te koop.
- **Instelling:** Instellingen → Koppelingen → WooCommerce → *Voorraad automatisch
  bijwerken* (standaard aan). Een mislukte push staat in het
  WooCommerce-logboek en als melding in beeld.

Een afboeking of een nieuwe afvulling pusht nog niet vanzelf; daarvoor blijft
de knop op Producten.

## [1.13.2] — 2026-10-10

### Annuleringsmail, en elke mail bij een bestelling kan automatisch

- **Annuleringsmail.** Nieuw sjabloon in Instellingen → E-mailtemplates, met
  `{creditregel}`: was de bestelling al gefactureerd, dan noemt de mail de
  factuur en de creditnota. In het annuleervenster staat een vinkje
  "Annuleringsmail sturen naar …"; achteraf kan het ook via ⋯ → Mail annulering.
- **Automatisch versturen, per mail.** Bij elk sjabloon staat een schakelaar met
  de handeling erbij. Staat hij aan, dan gaat de mail bij die handeling meteen
  de deur uit, zonder voorbeeldvenster, naar het e-mailadres van de bestelling:
  - bestelbevestiging: bij een nieuwe bestelling (webshopimport, ook de
    periodieke, of handmatig aangemaakt); alleen voor bestellingen die
    binnenkomen nadat je hem aanzet, en de bestelling gaat daarna op Bevestigd;
  - verzendbevestiging: bij Markeer verzonden;
  - factuur: zodra de factuur gemaakt wordt (afronden of Factuur maken), met de
    factuur als bijlage en zo nodig de Mollie-betaallink; een al betaalde
    factuur krijgt de tekst "al betaald";
  - pakbon: bij afronden, met de pakbon (definitief nummer) als bijlage;
  - annuleringsmail: bij annuleren.

  De afspraak-gemist-mail blijft met de hand: daar is geen handeling.
- **Nooit twee keer.** De bestelling onthoudt welke mails de klant al kreeg
  (`mails_verstuurd`), met de hand of automatisch; een mail gaat nooit twee
  keer automatisch. In het logboek van de bestelling staat "(automatisch)".
  Mislukt een automatische mail, of is er geen mailserver, dan zegt de pagina
  dat; bij de periodieke import komt het in het synclog.
- De vensters van verzonden, annuleren, afronden en Factuur maken zeggen vooraf
  welke mail er automatisch meegaat.
- Eén opbouw voor alle bestelmails (`utils/orderMail.ts`) en één verzendkern
  (`utils/mailVerzenden.ts`, ook voor het mailvenster): een automatische mail is
  precies de mail die je met de hand zou sturen.

---

## [1.13.1] — 2026-10-10

### Picklijst afdrukken reserveert de voorraad: lot, THT en batch staan op de pakbon

De pakbonnen die met de picklijst meekomen hadden bij wat nog niet gepickt was
een invulvak voor lot, THT en batch — veel handwerk. Nu legt het afdrukken de
voorraad meteen vast.

- **Reservering bij het afdrukken.** Per bestelling (oudste eerst) kiest de app
  de afvulling met de kortste THT uit de vrije voorraad buiten de AGP en legt
  die vast als pick zonder uitlevering. Lot, THT en batch staan dan op de
  pakbon in de doos, en de picklijst noemt dezelfde lots.
- **Bevestigen is één klik.** Het pickvenster van de bestelling staat daarna al
  ingevuld met de gereserveerde lots; *Picks bevestigen* maakt de uitlevering,
  zoals altijd. Een ander lot kiezen kan daar nog.
- **Opnieuw afdrukken** (papierstoring) reserveert niets dubbel: dezelfde lots,
  dezelfde pakbonnen. Lukt het printvenster niet (pop-ups geblokkeerd), dan
  wordt er ook niets vastgelegd.
- **Tekort.** Wat niet vrij op voorraad ligt (nog in de AGP: eerst uitslaan)
  blijft open: rood op de picklijst, op de pakbon een regel zonder lot.
- De reservering staat in het logboek van de bestelling.

---

## [1.13.0] — 2026-10-10

### Picklijst afdrukken: de pakbonnen voor in de doos komen mee

Wie de picklijst afdrukt, krijgt daarachter nu meteen de pakbon van elke
bestelling die erop staat, elk op een eigen blad en in dezelfde volgorde als
"Per bestelling". Zo leg je bij het inpakken de pakbon direct in de doos.

- **Geen concept.** Deze pakbonnen dragen geen markering "Concept — nog niet
  volledig gepickt": de bestelde regels staan er gewoon op, met het aantal dat
  in de doos gaat. De losse pakbon vóór het picken (⋯ › Pakbon afdrukken) blijft
  wél een concept.
- **Lot, THT en batch** zijn pas na het picken bekend. Bij wat nog niet gepickt
  is staat een invulvak, zodat je de lotcode van de krat erop kunt schrijven;
  wat al wel gepickt is, staat er met lotcode, THT en batch op.
- Datum = de pickdatum, en zolang er nog niets gepickt is vandaag. De
  klantgegevens komen van de klantkaart, net als bij de losse pakbon.
- Geldt voor de picklijst van alle bestellingen én voor de picklijst van één
  bestelling (⋯ in de bestelling).

---

## [1.12.99] — 2026-10-08

### Allergenen opzoeken: de app zoekt de allergenen van ingrediënten op

Een ingrediënt zonder beoordeelde allergenen hield het etiketoordeel van elk bier
waarin het zat op "onvolledig", en elk ingrediënt moest met de hand in de
allergenenmatrix worden aangevinkt. Nu zoekt de app ze op.

- **Allergenen opzoeken** staat overal waar de app meldt dat een ingrediënt nog
  niet beoordeeld is: op de etiketkaart (batch en product), in "Wat brouw je?",
  bij het recept en in HACCP › Allergenen ("n ingrediënten wachten op een
  allergenenbeoordeling").
- **Eerst vaste brouwkennis**, zonder Claude: hop en gist hebben geen
  allergenen, mout zonder andere graansoort is gerstemout, en de namen van de
  allergenen in vijf talen en in samenstellingen (tarwemout, Weizenmalz, lactose,
  hazelnoot, kaliummetabisulfiet …) — met de uitzonderingen die vaak misgaan:
  melkzuur is geen melk, nootmuskaat en kokos zijn geen noten, boekweit
  (Buchweizen) is geen tarwe, chocolademout is gewoon mout.
- **Dan Claude** voor wat de regels niet zeker weten (chocolade, een
  smaakstof, een klaringsmiddel, een merknaam): per ingrediënt de allergenen
  volgens bijlage II van de EU-verordening, een zekerheid en één zin uitleg.
  Alleen naam, type, fabrikant en de eigenschappen uit Brewfather gaan mee.
  Zonder Claude-sleutel werken de vaste regels gewoon; de rest kies je zelf.
- **Jij beslist.** Elk voorstel staat met zijn bron in een lijst; zeker en
  "hoog/middel" staan aangevinkt, "laag" niet (eerst de specificatie nakijken).
  Met **Aanpassen** zet je het zelf goed. Pas bij **Overnemen** wordt het de
  beoordeling van het ingrediënt — en neemt elk bier waarin het zit de
  allergenen vanzelf mee. Een eerdere beoordeling wordt nooit stil
  overschreven.
- "Gluten" volgt hoe je het al vastlegt (gerst + gluten, of alleen gerst), want
  CCP 3 vergelijkt streng.
- Het etiket zelf blijft een aparte stap: de kaart zegt daarna dat het etiket
  bijgewerkt moet worden, en dat doe je met Etiket bijwerken (nieuwe versie).
  Zo blijft CCP 3 een onafhankelijke controle.
- Op het ingrediënt staat waar de beoordeling vandaan komt (regel, Claude met
  model en uitleg, of met de hand); de matrix toont het onder de naam. Elke
  overname staat in het auditlogboek.
- Het HACCP-dashboard telt nu de ingrediënten die op een beoordeling wachten
  (behalve hop en gist) in plaats van "ingevuld".

---

## [1.12.98] — 2026-10-08

### Kostensoort wijzigen, ook als de BTW-aangifte al gedaan is

In de winst-en-verliesrekening stond bij "Overige kosten" van alles wat eigenlijk
een eigen kostensoort heeft (een koelinstallatie, transport). Bij facturen in een
periode waarvan de BTW-aangifte al was ingediend of betaald kon je dat niet meer
aanpassen: de hele factuur zat op slot, terwijl de kostensoort geen bedrag en
geen BTW verandert.

- **Kostensoort wijzigen** in het detail van een inkoopfactuur (Administratie ›
  Facturen › Inkoop; ook via W&V › Overige kosten › het journaal › de factuur).
  Per regel kies je de kostensoort; bedragen, BTW-tarief, datum en BTW-periode
  blijven precies gelijk. Bij een factuur in een afgesloten periode staat de knop
  op de plek van Bewerken (dat blijft op slot); bij een open periode staat hij
  onder Meer.
- **De aangifte verandert niet.** Het journaal krijgt een storno en een
  herboeking op dezelfde datum en in dezelfde BTW-periode als de oorspronkelijke
  boeking, ook als je periodetype sindsdien anders is of de factuur was
  doorgerold. De app controleert vooraf dat de BTW per periode, tarief en soort
  exact gelijk blijft; klopt het journaal niet met de regels, dan wijzigt er niets
  en zegt het venster waarom.
- Ingrediënt- en verpakkingsregels (voorraad) blijven Grondstoffen en
  Verpakkingsmateriaal. Een factuur zonder regels met een bedrag (oude
  bankboekingen) wordt als geheel ingedeeld.
- Het inkoopdetail toont per regel de kostensoort, en het scangeheugen leert de
  nieuwe indeling: de volgende factuur van die leverancier met dezelfde
  omschrijving krijgt meteen de juiste kostensoort.
- Elke herindeling staat in het auditlogboek.

---

## [1.12.97] — 2026-10-08

Productie en Verkoop zijn opnieuw ingericht volgens het opzet
(`docs/OPZET-PRODUCTIE-VERKOOP.md`), in zeven delen; tegelijk kreeg
Administratie een nieuwe indeling (1.12.89–1.12.94). Deze versie brengt die
twee samen.

### Samengevoegd met de nieuwe Administratie

- **Eén navigatie.** `gaNaar` (utils/route.ts: `resolveerDoel`, dan
  `doelNaarRoute`) is de enige sprongfunctie. De rijen van het
  Administratie-dashboard, de oude tabbladen van Boekhouding en `agp`,
  `inventarisatie` en `voorraadverloop` landen op Facturen, Bank, Aangiftes,
  Voorraad of Rapporten met het juiste segment, ook als oude link of
  bladwijzer. Een batch, recept, product of bestelling staat in de route; een
  factuur of klant gaat als eenmalig navigatiedoel naar de pagina.
- **Een bestelling openen vanuit een factuur of een klant** gaat via de route
  (`#/verkoop/bestellingen/<id>`), zoals overal; de terugknop brengt je terug.
- **Factuur maken vóór het ophalen, in de nieuwe bestelling.** Bij een betaalde
  bestelling die nog niet is opgehaald of verzonden staat "Factuur maken" in
  het ⋯-menu ("Nu al; de bestelling blijft open"). De kaart in de lijst en de
  kop van de bestelling tonen dan "Gefactureerd", en de volgende stap heet
  "Afronden" in plaats van "Factuur maken". Een gefactureerde bestelling krijgt
  geen regels meer bij of af (de BTW via "BTW corrigeren"); annuleren maakt de
  creditnota. Lukt het factuur- of creditnotanummer niet, dan staat dat in het
  venster zelf, niet in een browsermelding.
- **Klanten:** de bestellingen en facturen van een klant (op de telefoon als
  kaarten) tonen hetzelfde bestelnummer als de bestelling zelf (`M-0015`).
- **Het ⋯-menu** schuift bij scrollen met zijn knop mee en klapt omhoog als het
  eronder niet past; één regel daarvoor, niet twee.

### Productie & Verkoop, deel 7: brouwzaal en batch op de telefoon — het opzet is gebouwd

**Brouwzaal**
- **Tankkaart** met mini-tank in de bierkleur, tank + product, fase met dagteller,
  recept, SG (drie decimalen), °C en pH met meetmoment, vergistingsvoortgang en
  de verwachte afvuldatum ("over tijd" als die voorbij is). De etiketchip staat
  er alleen als het etiket niet klopt. **Eén knop: de volgende stap** — met ›
  opent hij de batch op de juiste plek, zonder › voert hij uit (*Meting* opent
  het meetblad). Op de telefoon één kaart met rijen per tank.
- **Andere batches**: gepland, brouwend en afgevuld, plus Vergisten/
  Conditioneren zonder (bestaande) tank, met dezelfde ene knop; *+ Batch* opent
  het blad *Wat brouw je?*; "Gesloten batches (n) ›".
- **Vraagt om aandacht** (met de etiketpost naast de afvuldag) en **Komende 14
  dagen** (brouwdagen, dry hop, verwacht afvullen met etiketchip) in een
  rechterkolom; tussen 768 en 1279 px eronder, op de telefoon "Vraagt om
  aandacht" bovenaan. De knoppenrij die de tabs herhaalde is weg.

**Batchpagina**
- **FaseKop** in plaats van de stappenbalk die op de telefoon zijwaarts scrolde:
  op het bureau een compacte balk, op de telefoon "Fase 4 van 6 ·
  Conditioneren" met een lijst van de fases.
- Kop volgens het opzet: *Batchdossier* (vanaf Brouwen, als tussenrapport) en
  ⋯ (Printen, Gegevens bewerken; bij Gepland ook Recept opnieuw toepassen en
  Verwijderen met vijf seconden terugweg — verwijderen kan alleen bij Gepland).
- Op de telefoon draagt een **vaste actiebalk** onderin de stap van de fase
  (bijv. "ABV vastzetten · 7,5 % vol"); nooit twee primaire knoppen onderin.
- Geen browservragen meer op de batchpagina en de brouwzaal (tank verplaatsen,
  carbonatie, cold crash, ingrediënten, afvulling of batch verwijderen): de
  bevestiging staat in de knop, een fout als melding op de pagina. Wat er
  geboekt wordt is ongewijzigd (vergeleken met de vorige versie).

**Documentatie**
- CLAUDE.md beschrijft de nieuwe schil (tabs, routes, `gaNaar`, detailschermen),
  de regels voor *Etiket & website* (één bron, één schrijfweg, CCP 3
  onafhankelijk, ABV vastzetten, energie kcal/kJ, webshop), recepten "in
  gebruik", de nieuwe utils en componenten, en `producten`/`product_artikelen`
  in de key-tabel.

**Bewust niet gebouwd of nog open**
- **Gluten** wordt niet genormaliseerd (zoals CCP 3 altijd deed): een etiket met
  alleen "gerst" terwijl de ingrediënten "gluten" dragen is rood. Beslissing aan
  de brouwerij, na toetsing aan het HACCP-handboek.
- De ABV-poort en de CCP 1-vrijgave worden alleen in de app afgedwongen, niet
  door de server.
- Een tankchip in de batchkop blijft staan als die tank niet meer bestaat; een
  lange biernaam maakt een tankrij op de telefoon hoger.
- *Picken ›* in het Overzicht opent de bestelling, niet meteen de pickmodal.
- In het formulier *Nieuwe bestelling* staan nog browsermeldingen.
- Energie op het gedrukte etiket staat standaard op "niet vermeld"; de website
  toont de berekende waarde.

### Productie & Verkoop, deel 6: "Wat brouw je?" en de productpagina als knooppunt

**Nieuwe batch: het blad "Wat brouw je?"**
- Eén blad (venster op het bureau, paneel van onderen op de telefoon) met vijf
  ingangen: Brouwzaal, Batches, een vrije tank (tank ingevuld), *Brouwen* op
  een recept, en *Nieuwe batch* op een product (product en huidig recept
  ingevuld). Het oude planformulier is weg.
- **Stap 1** begint bij *Jouw producten*: per product het huidige recept, hoe
  vaak gebrouwen, de laatste brouwdatum of "gepland", en "ingrediënten klaar"
  of "tekort n". Daarna *Seizoen / uit roulatie*, *Andere recepten in gebruik*,
  en het hele Brewfather-archief via zoeken. Een oudere versie kies je onder
  het recept, nooit als losse regel.
- **Stap 2:** brouwdatum, de tank met zijn status óp die datum (vrij, schoon,
  vuil; gereserveerd waarschuwt; bezet tot ± datum en een lagertank zijn niet
  te kiezen), liters en het product (één kandidaat vanzelf, meer kiezen, geen:
  *Nieuw product* of *Later*).
- **Vooruitblik op het etiket** vóór de brouwdag: de verwachte alcohol tegen
  het etiket (met de marge) en de allergenen uit het recept tegen het etiket,
  met *Etiket bijwerken ›*.
- *Inplannen* opent de nieuwe batch. Het levert dezelfde batch en batchregels
  op als het oude formulier (nagelopen). *Recept opnieuw toepassen* gebruikt
  dezelfde receptkiezer.

**De productpagina als knooppunt**
- Een **ketenstrook** *Recept › Brouwsels › Etiket › Voorraad › Verkoop*; elk
  vak springt naar zijn blok. Op het bureau *Maken* en *Verkopen* naast elkaar,
  op de telefoon een vaste segmentstrook (Voorraad · Etiket · Brouwsels ·
  Artikelen) met per segment de eigen actie onderin.
- **Recept:** het huidige recept (vastzetten kan), eerdere recepten, recept
  koppelen. **Brouwsels:** elke batch klikbaar, ook de lotcodes, met
  gemiddelden en *Nieuwe batch*. **Etiket:** de etiketkaart, vergeleken met de
  nieuwste batch. **Voorraad:** per verpakking vrij · AGP · besteld, lotregels
  met THT, *Uitslaan* per lot en "komt eraan". **Verkoop:** artikelen met marge
  en *Open bestellingen met dit bier*.
- **Eén kostprijs per liter** met bron ("uit 2 brouwsels · 553 L afgevuld");
  de marge per artikel rekent met de echte verpakkingsprijs.
- De productlijst toont per product de voorraad uit dezelfde telling als
  Overzicht, kassa en bestellingen, en de etiketstatus.
- Een tekort toont wat er na uitslaan écht ontbreekt ("tekort 98 · 630 eerst
  uitslaan") in plaats van het hele bestelde aantal.
- Uitslaan, rebranden en afboeken boeken hetzelfde als voorheen (nagelopen);
  W&V en COGS zijn ongewijzigd.

### Productie & Verkoop, deel 5: Etiket bijwerken en de tab Batches

**Etiket bijwerken — één plek, ook voor de webshop**
- Nieuwe dialoog **Etiket bijwerken** (venster op het bureau, paneel van onderen
  op de telefoon), te openen vanaf de etiketkaart van de batch, het ⋯-menu van
  het product, de HACCP-matrix en CCP 3:
  - *Allergenen op het gedrukte etiket* beginnen bij het huidige etiket, nooit
    bij de batch — CCP 3 blijft een onafhankelijke controle.
  - *Getallen*: oud → nieuw uit de referentiebatch, met het oordeel ("binnen
    ±1,0 % vol: mag blijven staan"); energie *Niet vermeld | Vermeld* (kcal én
    kJ).
  - *Etiketversie*: voorstel v3 → v4 met datum; wijzigen allergenen of ABV, dan
    is een nieuwe versie verplicht ("Ik heb het gedrukte etiket v4 voor me").
  - Opslaan met auditregel en vijf seconden terugweg.
- Dit is nu de **enige schrijfweg** voor de allergenen en de versie van het
  etiket: de HACCP-allergenenmatrix is alleen-lezen met een knop *Etiket
  bijwerken*, en CCP 3 opent dezelfde dialoog.
- **Webshop:** staat WooCommerce aan, dan volgt *Ook naar de webshop?* met per
  artikel het verschil; alleen bierinformatie gaat mee, nooit prijs of
  voorraad, en nooit automatisch. De app onthoudt bij elke push en pull wat er
  in de winkel staat, zodat de etiketkaart ziet of de website achterloopt.
  Allergenen gaan als "Bevat: gerst, tarwe." achter de ingrediëntentekst (en
  komen er bij ophalen weer af); de Bevat-regel dekt alle etiketversies die nog
  op voorraad liggen.

**De tab Batches: Lopend · Gesloten · Agenda**
- **Lopend:** elke batch die niet gesloten is (ook zonder tank), gegroepeerd per
  fase, met één knop: de volgende stap (*ABV ›*, *Afronden ›*, *Meting*). Een
  geplande batch waarvan de brouwdag voorbij is, staat als "over tijd".
- **Gesloten:** het archief per jaar, met zoeken (ook op lotcode) en filters op
  product en recept.
- **Agenda:** de brouwagenda (een balk opent de batch) met *Behoefte vs
  voorraad* via vinkjes; op de telefoon een lijst per tank in plaats van een
  Gantt.
- *+ Nieuwe batch* opent het planformulier als venster (het stond onder de
  agenda). Verwijderen kan alleen bij Gepland, via ⋯, met terugweg.
- De attentiepost "batches met open taken" opent Batches › Lopend.

### Productie & Verkoop, deel 4: etiket & website, verkoopoverzicht, bestellingen op de telefoon

**Etiket & website in de batch**
- Nieuwe kaart **Etiket & website** op de batch (Conditioneren zodra de FG
  gemeten is, Afvullen, en alleen-lezen in Gereed en het batchdossier). Per
  waarde wat deze batch heeft, met bron, naast wat er nu op het etiket staat en
  een oordeel:
  - *Verplicht op het etiket:* alcohol ("7,0 % vol", met de wettelijke marge
    ±0,5/±1,0 % vol), allergenen met de Bevat-regel ("Moet worden: Bevat:
    gerst, tarwe"), lotcode en THT per verpakking.
  - *Voor de website:* bitterheid (berekend, Tinseth), kleur (recept, niet
    gemeten), energie per 100 ml in kcal én kJ (berekend uit OG/FG),
    ingrediënten.
  - Eén statuschip: "Etiket klopt", "Etiket: tarwe ontbreekt", "Etiket nog
    niet vastgelegd". *Kopieer etiketgegevens* zet alles voor de drukker op het
    klembord. Op de telefoon een blok van vier tegels; een tik toont de bron.
- **ABV vastzetten** in Conditioneren: de berekende ABV (Balling, uit OG/FG)
  of een labwaarde. Verplicht vóór de eerste afvulsessie, net als de CCP 1-
  vrijgave, omdat accijns en THT-klasse erop rekenen. Batches die al afgevuld
  of al in een sessie zijn, worden niet geblokkeerd.
- **CCP 3:** het veld etiketversie begint leeg met "verwacht: v3" ernaast
  (de versie op de rol in je hand); naast het alcoholvinkje staan de getallen.
  Nieuwe controles leggen die getallen vast. Allergenen via het lot tellen nu
  ook in CCP 3, de vrijgave en de HACCP-pagina.
- Het **batchdossier** toont IBU, EBC en energie met bron, de etiketregels en
  de getallen bij CCP 3. Gereed toont de vaste brouwkosten met hun bron (alleen
  tonen, niets wegschrijven).
- Geen browservragen meer bij de afvulcontrole en de fase-overgangen.

**Verkoop › Overzicht**
- **Vraagt om aandacht** met nieuwe posten: etiket klopt niet, afgevuld zonder
  artikel, bier-THT binnen 60 dagen, dubbele SKU. Batchtaken tellen per batch.
- **Te picken:** wat er besteld is, het bedrag en of het geleverd kan worden
  ("kan geleverd", "eerst uitslaan", "tekort 12 · komt ± 8-10").
- **Voorraad en komt eraan:** per product en verpakking (nooit opgeteld), met
  wat er in de tanks ligt en wanneer het afgevuld wordt. Eén telling, dezelfde
  als in de kassa. De vaste drempel van 12 is weg.

**Bestellingen op de telefoon**
- Zoeken en statuschips met tellers; bestellingen als kaarten.
- Een bestelling heeft één volgende stap onderin (*Picken*, *Markeer
  verzonden*, *Factuur maken*); de rest in ⋯.
- Per orderregel "46 vrij · tekort 2" en "Komt eraan: #2609 … ›"; nooit meer
  "Markeer als merch" voor eigen bier dat in de tank ligt.
- De **lotcode** staat op de pickregel, de pakbon (Lot · THT · Batch) en de
  picklijst; er is ook een picklijst per bestelling.
- Wat er geboekt wordt is ongewijzigd (vergeleken met de vorige versie: geen
  verschil). Het totaal in lijst en detail is nu gelijk aan de factuur
  (inclusief statiegeld bij een handmatige order).

### Productie & Verkoop, deel 3: de keten, recepten in gebruik, kassa op de telefoon

**De keten in de batch**
- **Een nieuwe batch krijgt zijn product.** Hangt het recept aan precies één
  product (uit roulatie telt mee, gearchiveerd niet), dan koppelt de app het
  meteen, met "Gekoppeld aan … · Ongedaan maken". Bij meer producten kies je;
  zonder product kies je *Nieuw product* of *Later*. Ook bij *Recept opnieuw
  toepassen*.
- **De batchkop toont de keten**: *Recept · … ›*, *Product · … ›* (één chip per
  product) en *Tank*, met "gebrouwen … · dag n in …" — in elke fase, klikbaar
  naar het recept en het product. Zonder product: *Product kiezen*.
- CCP 3, het afvulformulier en Batchgegevens zetten de producten van het recept
  bovenaan. Een product dat bij het afvullen ontstaat erft naam, stijl en
  recept, maar geen ABV en geen allergenen (die zijn etiketgegevens).
- Overal dezelfde batchtitel.

**Recepten in gebruik**
- De receptenpagina opent op **In gebruik**, gegroepeerd per product (huidig
  recept bovenaan, eerdere ingeklapt), met *Zonder product* onderaan. Daarnaast
  **Archief** (platte lijst, Brewfather-tags als filter, ook "zonder tag") en
  **Verborgen** ("nog in gebruik bij …"). Zoeken werkt over alles.
- Per recept via ⋯: *Brouwen*, *Vastpinnen*, *Koppel aan product*, *Verbergen*
  (met terugweg) — ook met een tik op de telefoon.
- Het receptdetail toont het product, elke batch die ervan gebrouwen is
  (klikbaar), het verwachte etiket en de versies. Op de telefoon een eigen
  scherm met *Brouwen* onderin.
- *Recept koppelen* op de productpagina gebruikt dezelfde kiezer.

**Kassa op de telefoon**
- Een vaste **bonbalk** onderin ("6 artikelen · € 48,10", *Bon ›*,
  *Afrekenen*); de bon opent als paneel van onderen. Op het bureau blijft de
  indeling zoals hij was.
- **Eén tegel per product** met de verpakkingen als knoppen en de vrije
  voorraad per verpakking (nooit flessen en fusten opgeteld). Prijzen incl. BTW
  voor een particulier, excl. voor een zakelijke klant (alleen weergave).
- Voorraad in de AGP staat als link "630 in AGP · uitslaan ›"; de kassa
  verkoopt alleen vrije voorraad. Wat er geboekt wordt is ongewijzigd
  (vergeleken met de vorige versie: geen verschil).

### Productie & Verkoop, deel 2: snelle winst

**Productie**
- **Recepten:** de groep "Zonder tag" toont echt de recepten zonder tag; een
  recept met meer tags staat één keer (met "ook ipa"); zoeken klapt de groepen
  met treffers open en zegt het als er niets is. Verbergen en tagbeheer zitten
  in een ⋯-menu en werken ook met een tik op de telefoon. Typen in een hoptijd
  houdt de focus vast. Op de telefoon staan de ingrediënten van een recept als
  regels in plaats van een tabel die zijwaarts scrolde, en *Brouwen* past in de
  kaart.
- **SG, OG en FG overal met drie decimalen** (Gereed-tegels, brouwzaal,
  brouwdag, batchdossier).
- **Brouwzaal "Buiten de tanks"** toont ook een batch in Vergisten of
  Conditioneren zonder (bestaande) tank, met de reden erbij.
- **Receptkeuze** bij een nieuwe batch en bij *Recept opnieuw toepassen* laat
  verborgen recepten, recepten met alleen gearchiveerde tags en versies weg.
  Geen browservensters meer: de reden staat in het formulier en toepassen
  bevestig je in de knop.
- **CCP 3 en het afvulformulier** beginnen op het product van de batch;
  gearchiveerde producten staan niet meer in de keuze.
- Batchgegevens kopiëren geen GN-code meer van een product; de kop van de
  receptkostprijs is weer leesbaar.

**Verkoop**
- **Productpagina:** kop met *Bewerken* en ⋯ (archiveren, verwijderen); de naam
  is op de telefoon volledig leesbaar. Product en artikel verwijderen met vijf
  seconden terugweg in plaats van een browservraag. *Uitslaan (n× in AGP)* is
  weer een zichtbare knop. Het logboek toont alleen dit product.
- **Pickmodal:** onder "Lot" de lotcode, het batchnummer apart; meldingen in de
  modal zelf.
- **Klanten:** bestellingen met hun echte ordernummer (M-0014).
- De voorbeeldwaarden in het productformulier (o.a. "67" kcal) zijn weg.

### Productie & Verkoop, deel 1: routes, schil en het rekenfundament

Eerste bouwstap van `docs/OPZET-PRODUCTIE-VERKOOP.md`.

**Zichtbaar in de app**
- **Brouwzaal en Overzicht zijn echte tabs.** Productie: Brouwzaal · Batches ·
  Recepten · Ingrediënten · HACCP · Gereedschap. Verkoop: Overzicht · Producten ·
  Bestellingen · Kassa · Klanten · Statiegeld. De werkruimtetitel is een gewoon
  label.
- **Een batch is altijd zijn eigen pagina** (`#/productie/batches/<id>`), ook
  vanaf een tankkaart; het batchpaneel onder de tanks is weg. Op de telefoon
  heet de kopbalk naar de batch ("Kadeblond #2609") met één terugknop, en een
  koud geopende link toont de actuele fase.
- **Recept, product en bestelling staan in de route**
  (`#/productie/recepten/<id>`, `#/verkoop/producten/<id>`,
  `#/verkoop/bestellingen/<id>`): de terugknop van het toestel werkt, herladen
  blijft op het record en een link is te delen. Oude links (`batchflow`,
  `planning`, `dashboard/<n>`) landen op de nieuwe plek.
- **Brewfather-receptsync:** een recept dat uit Brewfather verdwijnt maar nog
  aan een batch of product hangt (of vastgepind is) blijft bewaard, met de
  markering "niet meer in Brewfather". Een mislukte Brewfather-pagina breekt de
  sync af in plaats van recepten als verdwenen te behandelen.
- Vensters van een vorige bestelling of product sluiten bij het wisselen van
  record; half ingevulde formulieren gaan niet mee naar de volgende batch.

**Fundament (pure logica met tests, gebruikt door de volgende stappen)**
- `utils/etiket.ts` — etiket- en websitewaarden met bron: ABV via Balling (ook
  met suiker na de kook), energie in kcal én kJ (bijlage XIV), de wettelijke
  ABV-marge, allergenen via het lot, oordeel en statuschip, Bevat-regel,
  etiketversie, `legEtiketVast` als enige schrijfweg, webshopstand.
- `utils/productKeten.ts` — de keten recept › batch › product (huidig recept,
  productvoorstel bij plannen, nieuw product uit een batch, tankstatus op een
  brouwdatum, batchtitel), met één afleiding van het hoofdrecept van een
  Brewfather-versie.
- `utils/receptNaarBatch.ts` — één vertaling recept → batch (nieuwe batch en
  "Recept opnieuw toepassen" gebruiken hem al, gedrag ongewijzigd).
- `utils/receptGebruik.ts` — recepten "in gebruik" (vastgepind, lopend, huidig,
  gekoppeld, recent 18 maanden; verborgen wint).
- `utils/verkoopOverzicht.ts` — één voorraadtelling per product en verpakking,
  "komt eraan" en dekking; `utils/volgendeStap.ts` — één volgende stap per
  batch.
- Nieuwe velden op bestaande records (geen nieuwe data-keys): o.a.
  `batch.abv_bron`/`recept_versie_id`, `product.recept_huidig_id`/`kj`/
  `energie_op_etiket`, `recept.vastgepind`/`niet_in_brewfather`, snapshots op
  nieuwe CCP 3-controles, `wc.meta_stand` op een artikel.

### Opzet: Productie en Verkoop overzichtelijker

Alleen documentatie, geen wijziging in de app. Nieuw: `docs/OPZET-PRODUCTIE-VERKOOP.md`,
een kritische doorlichting van de werkruimtes Productie en Verkoop met een opzet
voor bureau en telefoon (de mockups staan op een apart ontwerpcanvas):

- **De keten recept › batch › product** zichtbaar en klikbaar, en door de app
  zelf gelegd: een nieuwe batch krijgt het product van zijn recept, CCP 3 en het
  afvullen beginnen bij dat product.
- **Etiket & website aan het einde van de batch**: alcohol met de wettelijke
  marge, allergenen met de Bevat-regel, lotcode en THT, IBU, EBC, energie in kcal
  én kJ, elk met bron. Etiket bijwerken blijft een bewuste handeling, zodat CCP 3
  een onafhankelijke controle blijft.
- **Recepten "in gebruik"**: afgeleid uit batches en producten, met een kiezer
  "Wat brouw je?" die bij je producten begint.
- Fasering in losse stappen, te beginnen met de snelle winst (o.a. de groep
  "Zonder tag" die altijd leeg is).

---

## [1.12.94] — 2026-10-07

### Factuur al maken als een betaalde bestelling nog niet is opgehaald

- **Factuur maken vóór het ophalen.** Een webshopbestelling die betaald is
  kreeg zijn factuur pas bij het afronden. Haalt een afhaalklant zijn bier niet
  op, dan bleef de order open zonder factuur — terwijl de betaling al in een
  uitbetaling van Mollie zat, die daardoor niet uit te splitsen was. Een
  betaalde bestelling heeft nu de knop "Factuur maken": de factuur krijgt een
  nummer en staat op betaald (met de betaaldatum uit de webshop), de bestelling
  blijft open. Dat kan ook vóór het picken. Afronden maakt daarna geen tweede
  factuur. In de lijst en op de bestelling staat "Gefactureerd".
- **Rechtstreeks vanuit de Mollie-uitbetaling.** Zit er in een uitbetaling een
  betaalde bestelling zonder factuur, dan zegt het venster op Bank dat bij die
  regel ("nog geen factuur") en maakt "Factuur maken" hem meteen; hij wordt
  aangevinkt en de uitbetaling telt op.
- **Regels liggen vast, annuleren crediteert.** Een gefactureerde bestelling
  krijgt geen regels meer bij of af; de BTW corrigeren kan via "BTW
  corrigeren", net als na afronden (de factuur gaat mee). Wordt zo'n bestelling
  toch geannuleerd, dan maakt de app een creditnota voor het hele bedrag. Het
  terugbetalen zelf gebeurt in de webshop; die terugboeking koppelt later aan
  de creditnota.

## [1.12.93] — 2026-10-07

### Uitbetalingsverslag: Claude leest wat de app zelf niet kan lezen

- **Scan, foto of andere opmaak.** De app leest het uitbetalingsverslag eerst
  zelf uit de tekst van de PDF. Lukt dat niet — een gescande PDF zonder tekst,
  een foto van een afgedrukt verslag, een andere betaaldienst of een nieuwe
  opmaak van Mollie — dan leest Claude AI het, als er een API-sleutel is
  (Instellingen → Claude AI). Foto's (de pagina's van één verslag) worden samen
  één PDF bij de transactie. Claude schrijft alleen de tabel over: welke
  bestelling of factuur bij een regel hoort, wat kosten zijn en of alles
  optelt tot de uitbetaling bepaalt de app zelf, net als bij een gewone PDF.
  Het venster zegt dat Claude het verslag las; kijk de regels na voordat je
  koppelt. Er wordt niets vanzelf gekoppeld.
- **Eén keer lezen.** Wat Claude las wordt bij de transactie bewaard (zonder
  namen van klanten), zodat het venster het verslag bij de volgende keer
  openen niet opnieuw laat lezen.
- **Zonder sleutel** zegt de melding nu dat een scan of foto met een
  Claude-sleutel wel leesbaar is.

## [1.12.92] — 2026-10-07

### Mollie-uitbetalingen: verslag, facturen en de factuur van Mollie

- **Uitbetalingsverslag koppelen.** Open een uitbetaling van Mollie (of een
  andere PSP) op Bank en koppel het uitbetalingsverslag (de PDF). De app leest
  het verslag in de browser en vinkt zelf de facturen aan: een webshopbetaling
  via het bestelnummer ("Bestelling 3289"), een betaallink via het
  factuurnummer ("Factuur F2026-0044"). Een bestelling die in hetzelfde verslag
  betaald én teruggestort is telt niet mee; een gedeeltelijke terugstorting
  gaat via de creditnota. Per regel staat erbij wat er gevonden is (of dat er
  geen factuur is, of dat hij al aan een andere transactie hangt), en of het
  verslag optelt tot het uitbetaalde bedrag. De PDF blijft bij de transactie,
  ook na ontkoppelen.
- **De kosten verrekenen met de factuur van Mollie.** Mollie houdt zijn kosten
  in op elke uitbetaling en stuurt er per maand één factuur voor; die wordt
  verrekend, niet per bank betaald. Bij het uitsplitsen kies je de factuur van
  Mollie waar de ingehouden kosten bij horen (het verslag noemt het nummer) —
  of "factuur volgt" als hij nog niet geboekt is. De oude automatische
  kostenpost per uitbetaling kan nog steeds. Is de factuur later geboekt, dan
  verrekent de knop "Kosten verrekenen" op de uitbetaling hem in één klik, of
  vanaf de factuur zelf: "Verrekenen met uitbetalingen" vinkt de uitbetalingen
  aan die het verslag aan die factuur toeschrijft (een oude kostenpost vervalt
  dan, met tegenboeking). Dekken de uitbetalingen de factuur helemaal, dan
  staat hij op betaald ("Verrekend") met de datum van de laatste uitbetaling;
  ontkoppelen zet hem weer open.
- **Verrekenen kan ook na "Betaald".** Een factuur die met de hand op betaald
  is gezet hangt nergens aan; "Verrekenen" (verkoop, met een alt-rekening),
  "Via alt. rekening" (inkoop) en "Verrekenen met uitbetalingen" blijven dan
  beschikbaar. Ongedaan maken zet de factuur terug in de stand van daarvoor —
  een betaalde factuur blijft betaald.

## [1.12.91] — 2026-10-07

### Administratie: afronding na de controle

Een brede controle op geld, opslag, bediening en de rest van de app vond nog
een reeks fouten; die zijn hersteld.

- **Automatisch koppelen bij het inlezen keek alleen naar het bedrag**, dus een
  betaling kon stil aan een factuur van maanden later blijven hangen. De import
  gebruikt nu dezelfde regels als het voorstel: een factuur hooguit zeven dagen
  na de betaling, en een aangifte alleen als het bedrag past en de periode nog
  geen betaling heeft (bankkosten gaan niet meer naar een nihil-periode).
- **Twee tabbladen tegelijk:** inlezen of een afschrift verwijderen in een
  tabblad dat al een tijd openstond, maakte dubbele transacties of wiste een
  transactie die ook in een ander afschrift stond. Beide halen nu eerst de
  verse stand op.
- **Een afschrift verwijderen** haalt ook de koppelingen van zijn transacties
  weg (facturen, BTW, accijns) — de terugweg zegt hoeveel. Opnieuw inlezen
  koppelt ze weer.
- **Twee gelijke boekingen op één dag zonder kenmerk** (bijvoorbeeld twee keer
  dezelfde pinbetaling) deelden één koppeling; elke boeking heeft nu zijn eigen.
- **Een bestand dat geen MT940 is** gaf "ingelezen" in het groen en bewaarde een
  leeg afschrift; nu een rode melding en er wordt niets bewaard.
- **Balans:** een nieuwer banksaldo gaat vóór een ouder bewaard afschrift.
- **Accijns per maand** gebruikt overal de maand van de boeking zelf; in een
  tijdzone ten westen van UTC kon een boeking van de eerste van de maand in de
  vorige maand vallen.
- **Telefoon:** de terugknop van het toestel sluit het detailscherm in plaats
  van de pagina te verlaten (de filters blijven staan); het ⋯-menu klapt omhoog
  als er onder geen ruimte is en blijft in beeld; de kop van een uitklapsectie,
  de sluitknop van een venster en de links in het factuurdetail zijn 44 px; de
  gekozen statuschip schuift in beeld.
- **Tablet (768–1100 px):** Bank en Facturen met een open detail schuiven niet
  meer zijwaarts en houden bedrag en knop in beeld; de stappen in het
  aangiftedetail overlappen niet meer.
- **Bureau:** na het sluiten van het detail staat de focus weer op de regel;
  Escape op "Verwijderen?" sluit alleen de vraag; het rapportmenu blijft onder
  de bovenbalk.
- **Overzicht:** een BTW-periode zegt *Controleren* zolang de controle nog niet
  akkoord is, net als Aangiftes. De totaalregel van Facturen noemt hetzelfde
  aantal te late facturen als de chip.
- **Fabrieksreset** wist ook de bewaarde bankafschriften.
- Een oude link (`#/administratie/boekhouding`) maakt geen extra stap in de
  geschiedenis meer, en de meldingen bij Kassa en Bestellingen verwijzen naar
  *Voorraad › AGP-stand* in plaats van het verdwenen menu-item AGP.
- 194 vertaalsleutels die nergens meer gebruikt werden zijn uit alle vijf de
  talen verwijderd.

## [1.12.90] — 2026-10-07

### Administratie opnieuw ingedeeld (deel 2: de schermen)

Na het fundament van 1.12.89 zijn de vijf plekken zelf opnieuw gebouwd. Alle
lijsten werken nu op dezelfde manier: één filterbalk met zoeken, status en een
periode die in de hele werkruimte blijft staan, een lijst die op de telefoon
kaarten wordt, en een detail naast de lijst — op de telefoon een eigen scherm
met de knoppen onder de duim. Wat aandacht vraagt (Open, Te laat, Te
verwerken, Te koppelen) verdwijnt nooit meer achter een periode.

#### Facturen

- **Verkoop | Inkoop** met het aantal open aan elke kant. Het postvak hangt aan
  Inkoop als "n te verwerken" en is een status in de lijst.
- **Filterbalk:** zoeken op nummer, klant of leverancier, omschrijving en
  bedrag ("496,10" vindt € 496,10; op het bureau zet `/` de cursor in het
  zoekveld), de chips Open, Te laat, Betaald, Creditnota en Alles (bij Inkoop
  ook Te verwerken), een keuze voor klant of leverancier en de gedeelde
  periode. Standaard staat Alles aan.
- **De totaalregel rekent met wat je ziet:** "n facturen · samen € x", met
  het aantal te late facturen als knop naar Te laat (hetzelfde getal als de
  chip). Op de telefoon ook netto en BTW.
  De vaste van/tot-kaart, de rode balk met vervallen facturen en de drie
  inkoopkaarten zijn weg.
- **Eén knop per regel**, die bij de stand past (herinnering, Markeer betaald).
  PDF, e-factuur, mailen, verrekenen en de herinneringen staan in het detail.
- **Het detail** staat naast de lijst: bedragen, factuur- en vervaldatum, klant
  en bestelling als link, gekoppelde creditnota's, de betaallink en *Gebeurd* —
  gemaakt, gemaild, vervallen, herinnerd, verrekend en betaald, met de
  bijschrijving erbij als die aan de factuur gekoppeld is (ook binnen een
  Mollie-uitbetaling). Bij een inkoopfactuur de regels, BTW-periode en
  verlegging, de bijlage (openen of uploaden), betaald via een alternatieve
  rekening, bewerken en verwijderen (met de bevestiging in de knop).
- **Sorteren op datum** kan weer (de kolomkop, op de telefoon *Volgorde*). De
  CSV bevat precies de gefilterde lijst, ook facturen zonder regels.
- **Een storing van het postvak** staat als rode regel op Inkoop, niet meer
  verstopt achter de chip.
- Geen `alert()` of `confirm()` meer: een melding bovenin, de bevestiging in de
  knop, en voor een e-factuur met ontbrekende gegevens een venster met *Toch
  downloaden*.

#### Bank

- **Een werkwachtrij:** Te koppelen | Gekoppeld | Alles, met zoeken op
  tegenpartij, omschrijving en bedrag. De lijst begint op Te koppelen zolang
  daar iets staat; die chip negeert de periode.
- **Per transactie hooguit één voorstel**, met de reden ("bedrag en
  factuurnummer kloppen", "6 webshopfacturen, verschil als transactiekosten",
  "BTW Q2 2026, bedrag klopt"), en één knop: *Koppel*, *Uitsplitsen*, *Markeer
  betaald* of *Boeken als…*. Twijfel — meer kandidaten, een terugboeking, twee
  transacties op dezelfde factuur — geeft geen voorstel maar wel de reden. De
  rest staat onder ⋯ en in het venster dat een tik op de regel opent.
- **Kiezers met zoeken** in plaats van lange keuzelijsten. Een open factuur die
  al aan een andere transactie hangt staat onderaan, zodat een betaling in twee
  delen kan.
- **De kop:** rekeningkeuze, het saldo van het laatste afschrift met zijn
  datum, *Afschrift importeren*, *Afschriften* (periode, aantal transacties,
  saldocontrole, tonen en verwijderen met vijf seconden terugweg) en *Kapitaal
  boeken*, ook zonder transactie.
- **De vier saldocontroles zijn één regel.** Klopt er iets niet, dan wordt hij
  oranje en klappen de controles vanzelf open.
- Ontkoppelen heeft vijf seconden terugweg, een afschrijving kan als
  kapitaalonttrekking geboekt worden, en de schuld aan alternatieve rekeningen
  staat nu op Rapporten › Balans.

#### Aangiftes

- **BTW | Accijns** als segment, elk met het aantal perioden dat iets van je
  vraagt (hetzelfde getal als de badge), een jaarkeuze en in de kop het
  jaartotaal ("Kwartaalaangifte · 2026 tot nu: € 11,72 te betalen", of terug
  te ontvangen). Vraagt een periode in een ander jaar iets, dan staat er een
  link naartoe.
- **Eén lijst met per periode vijf stappen** — Lopend, Berekend, Gecontroleerd,
  Ingediend, Betaald — en één volgende stap. Wat iets van je vraagt staat
  bovenaan, op volgorde van de uiterste datum; op de telefoon een kaart per
  periode. Het scherm was op de telefoon zes schermlengtes lang.
- **Het detail van een periode:** de rubrieken met een bedrag (1a, 1b, 5b en
  bij verlegde inkoop 4a/4b; *Alle rubrieken* toont de rest met uitleg), de
  voorbelasting per tarief om open te klappen, de waarschuwingen bij 0%
  verlegd, de SNd-regel, de controle door een tweede persoon, indienen (met
  *Terugzetten*) en de betaling. Bij accijns de boekingen per batch of per
  uitslag.
- **Koppel betaling** stelt de transactie voor uit de bewaarde afschriften
  (binnen € 1, nooit een transactie die al ergens aan hangt); is er precies
  één, dan koppelt de knop meteen.
- Indienen en accijns op betaald zetten gaan met vijf seconden terugweg. Met
  de hand op betaald vraagt om de datum (standaard vandaag); een bankkoppeling
  neemt de datum van de transactie.
- **Nulaangifte accijns:** de vorige maand staat er ook zonder boekingen, en
  een maand die met € 0 is ingediend is afgerond als *Nihil*.

#### Rapporten

- **Eén periodebalk** voor alle rapporten, met dezelfde keuzes als de
  filterbalk; een periode loopt tot vandaag. *Vergelijk met vorig jaar* bij
  Winst & verlies en Omzet, CSV van het open rapport en *Alles exporteren
  (ZIP)* over de gekozen periode.
- **Zes rapporten in drie groepen:** Resultaat (Winst & verlies, Marge op
  kostprijs), Positie (Balans, Openstaande posten) en Analyse (Omzet per
  artikel, Journaal). Op een breed scherm een menu links, smaller een
  keuzelijst.
- **Winst & verlies telt van boven naar beneden op:** Omzet − Grondstoffen −
  Verpakkingsmateriaal = Brutomarge − Overige kosten (per kostensoort uit te
  klappen) − Accijns = Nettoresultaat. Een klik op een regel opent het journaal
  met de boekingen erachter.
- **Marge op kostprijs** (de kostprijs van wat werkelijk verkocht is) is een
  eigen rapport.
- **Balans en Openstaande posten op een peildatum** — het einde van de
  periode, nooit later dan vandaag — in plaats van stilletjes "vandaag":
  debiteuren, crediteuren, accijnsschuld, kapitaal, BTW en banksaldo zoals ze
  die dag stonden. Voorraad en de schuld aan alternatieve rekeningen kent de
  app alleen van nu; ligt de peildatum eerder, dan staat er "huidige stand"
  bij.
- **Openstaande posten:** per relatie uit te klappen tot de facturen, en een
  factuur opent het factuurdetail.
- **Omzet per artikel** (was: per categorie) groepeert op de factuurregel;
  statiegeld en facturen zonder regels staan apart, creditnota's tellen
  negatief, en het totaal is de omzet.
- **Journaal** met dagboekchips (Alle, Verkoop, Inkoop, Accijns, BTW,
  Memoriaal, Kapitaal) en zoeken; kapitaalboekingen staan er als losse regels
  bij. Een factuurregel opent de factuur, een aangifteregel de periode. Het
  Transactieoverzicht is in het journaal opgegaan.

#### Voorraad

- **AGP-stand:** twee tegels in plaats van vijf — de liters in de AGP (tanks en
  verpakt) en de accijnswaarde, met de gemiddelden van vorige maand en dit jaar
  en waar de waarde op rust. De lijsten In tanks, Verpakt in AGP (*Verplaatsen*
  per regel), Uitgeslagen voorraad en Verplaatsingen; op de telefoon kaarten.
- **Verplaatsingen** met de gedeelde periode en zoeken, twintig tegelijk
  (*Toon meer*), verwijderen onder ⋯ met terugweg. *Locaties beheren* is een
  gewone knop: *Bewerken* per locatie, verwijderen met de vraag in de regel.
- **Eén accijnswaardering** in AGP-stand, Verloop en Tellingen: de bevroren
  voorcalculatie van de afvulling, anders het tarief van vandaag met "geschat"
  erbij. De potentiële accijnsschuld in Verloop is daardoor gelijk aan de
  AGP-tegel.
- **Verloop** begint op de gedeelde periode als die een maand, kwartaal of
  jaar is; beide exports staan in één werkbalk, en gereed product is op de
  telefoon een kaart per bier.
- **Tellingen:** statuschips, typefilter en zoeken in de lijst; in een telling
  *Alleen verschillen* en zoeken. Een verschil zonder verklaring blokkeert het
  afronden in de regel zelf (rood omrand) in plaats van met een melding, en de
  bevestiging telt ingrediënt- én bierregels en noemt de accijns van een tekort.

#### Overzicht en Klanten

- **Eén getal:** de badge op het Admin-icoon is precies het aantal regels op
  het overzicht, en de badges op Facturen, Bank en Aangiftes tellen daar samen
  op. Elke open BTW-periode en elke accijnsmaand is een eigen regel, en één die
  voorbij de uiterste datum is staat op *te laat*. Het postvak en de te
  koppelen banktransacties zijn elk één regel.
- **Elke regel opent het ding zelf:** de factuur in het detail (ook als hij
  buiten de gekozen periode valt), de BTW-periode, de accijnsmaand. *Omzet* en
  *Inkoop deze maand* openen Facturen op deze maand, de openstaande debiteuren
  en crediteuren op Open — met dezelfde bedragen als de totaalregel daar.
- **Nieuwe regels:** banktransacties die op koppeling wachten, en het
  aansluitverschil (een ontbrekend afschrift) krijgt eindelijk een waarde.
- **Klanten (Verkoop):** de oranje stip alleen bij een écht vervallen factuur;
  *Facturen van deze klant* opent Facturen met die klant als filter, en een
  factuur op de klantkaart opent het factuurdetail. De bevestigingen staan in
  de knop, en op de telefoon scrolt niets meer zijwaarts.

#### Opgeloste problemen

- **Vervallen facturen vielen uit de lijst.** "Toon alleen vervallen" filterde
  binnen de periode, dus een vervallen factuur van vorig jaar was in januari
  nergens te vinden. *Te laat* en *Open* negeren nu de periode, en de
  periodekiezer zegt dat erbij.
- **Winst & verlies telde niet op.** De brutowinst trok alleen grondstoffen en
  verpakking af; de overige kosten kwamen zonder eigen regel pas in de
  nettowinst terug. Nu volgt elke regel uit de regels erboven, en een test
  bewaakt dat.
- **Accijns:** "Markeer als berekend" stond twee keer per maand (één keer in een
  vaste blauwe kleur) en het maandtotaal stond wit op wit. Nu één knop per
  maand, een leesbaar totaal en geen `alert()`: waarom indienen nog niet kan
  staat bij de knop.
- **"Accijns betaald"** stond bij uitgeslagen voorraad altijd, ook als de
  accijns nog openstond. De badge komt nu uit de accijnsrecords: betaald, open
  met het bedrag, of een streepje.
- **Debiteuren werden op drie manieren geteld.** Balans en Openstaande posten
  tellen "open" nu zoals het overzicht en Facturen: een creditnota is geen
  openstaande vordering.
- **De vier-ogencontrole had een vaste naam.** De controleur stond in de code.
  Nu kies je een gebruiker uit het rollenbeheer (zijn er geen, dan typ je een
  naam), en wie berekende, controleerde en indiende is de ingelogde gebruiker.
  Is controleur en berekenaar dezelfde persoon, dan vraagt akkoord om *toch
  akkoord* en bevindingen.
- **De BTW-controle bij maandaangifte** werd bewaard onder de maandnaam in de
  schermtaal, zodat een andere taal hem niet meer vond. Nu onder de
  periodesleutel (`2026-M09`); een oud record wordt bij de volgende wijziging
  omgezet.
- **"Te betalen € 270,05 · terug"** en tweemaal "Te betalen" in het jaartotaal:
  een teruggave heet nu *Terug te ontvangen*, en eenmaal binnen
  *Terugontvangen*.
- **Badge en overzicht spraken elkaar tegen** (13 op het icoon, "Beslissingen
  10" op het overzicht): zie *Overzicht en Klanten*.
- **Telefoon:** in Administratie scrolt geen tabel meer zijwaarts — kaarten, een
  filterpaneel van onderen en een detailscherm met een vaste actiebalk, met
  tapdoelen van 44 px.

#### Let op — gedragswijzigingen

- **Een klik op een factuur opent het detail**, niet meer de bestelling; die is
  een link in het detail. Bij een creditnota staan *Markeer betaald* en
  *Verrekenen* niet meer.
- **Exportbestanden:** in de ZIP heet `transactieoverzicht.csv` nu
  `journaal.csv` (met de kapitaalregels; de regels per batch met betaalde
  accijns zijn weg) en `omzet_categorie.csv` nu `omzet_artikel.csv`;
  `winst_verlies.csv` volgt de nieuwe volgorde. De ZIP zelf heet
  `boekhouding_<van>_<tot>.zip`. De CSV van Openstaande posten heeft één regel
  per factuur.
- **De jaarafsluiting** legt, net als voorheen, de balans van vandaag vast — de
  liquide middelen op 31 december zijn niet bekend zolang afschriften pas sinds
  kort bewaard worden. Sluit een boekjaar dus direct na afloop af. De
  bevestiging staat in de knop.
- **Verloop waardeert oude afvullingen anders.** Een afvulling zonder bevroren
  voorcalculatie (van vóór v2.4) werd geschat tegen het tarief van de
  afvuldatum; nu tegen het tarief aan het einde van de periode (of vandaag), net
  als de AGP-tegel. Een nieuwe telling legt voor zo'n regel de schatting van
  vandaag vast.
- **Accijns:** er is geen aparte stap "Markeer als berekend" meer; *Vraag
  controle aan* zet de maand op berekend. BTW indienen zonder controle kan nog
  (met de bevestiging in de knop), accijns indienen pas na akkoord. De uiterste
  datum van een accijnsaangifte is, net als bij BTW, de laatste dag van de
  maand erna.
- **De gedeelde periode** geldt in Facturen, Bank, Rapporten en Voorraad
  tegelijk en blijft de sessie lang staan; een nieuw tabblad begint op dit
  jaar. Een factuur openen die buiten de filter valt, of *Facturen van deze
  klant*, zet hem op Alles. Rapporten onthoudt ook het gekozen rapport, de
  vergelijking en het journaalfilter.
- **Openstaande posten** laat creditnota's weg (zie hierboven).
- **De facturen van een klant** worden gevonden zoals de klantfilter: ook via
  het e-mailadres als de factuur geen klant-id heeft. De omzet op een
  klantkaart kan daardoor hoger uitvallen.

---

## [1.12.89] — 2026-10-07

### Administratie opnieuw ingedeeld (deel 1: fundament)

De werkruimte Administratie had vier menu-items, een pagina zonder menuplek,
zeven tabbladen in Boekhouding en daaronder nog zes. Dit is de eerste stap naar
vijf vaste plekken.

- **Nieuw menu:** Facturen (Verkoop | Inkoop), Bank, Aangiftes (BTW | Accijns),
  Voorraad (AGP-stand | Verloop | Tellingen) en Rapporten. Boekhouding en de
  wegwijzer Rapporten zijn weg; oude links (`#/administratie/boekhouding`,
  `agp`, `inventarisatie`, `voorraadverloop`) openen de nieuwe plek.
- **Klanten alleen nog in Verkoop:** het dubbele tabblad Klanten in Boekhouding
  is verwijderd.
- **Bankafschriften worden bewaard** (`bank_transacties`, `bank_afschriften`,
  in de backup). Een afschrift twee keer inlezen voegt niets dubbel toe; een
  afschrift verwijderen kan met vijf seconden terugweg.
- **Gedeelde onderdelen** voor de volgende stap: filterbalk, periodekiezer,
  statuschips, lijst die op de telefoon kaarten wordt en een detailpaneel;
  `utils/periode.ts` en `utils/factuurFilter.ts` (open en te laat negeren de
  periode).

## [1.12.88] — 2026-10-07

### Inkoop boeken: liggend fotograferen werkt

Een foto die je liggend maakte, kwam niet aan: geen foto, geen melding. Staand
ging het goed.

- **Oorzaak.** Een iPhone dwars is 844 px of breder. Draaide je de telefoon
  terwijl de camera open stond, dan wisselde het inkoopscherm van de telefoon-
  naar de bureau-indeling en bouwde zich opnieuw op. De invoer waarmee de camera
  was geopend verdween daarbij uit de pagina: de foto kwam nog wel binnen, maar
  er luisterde niemand meer.
- **Een telefoon dwars houdt de telefoonindeling** (`useTelefoonIndeling`: smal,
  of een aanraakscherm waarvan de korte kant onder 500 px blijft — het toestel,
  niet het venster, zodat een toetsenbord een tablet niet laat wisselen). De
  bureau-indeling paste op 390 px hoogte ook niet.
- **Alle bestandsinvoer op een vaste plek.** Factuur, camera en de etiketfoto's
  per regel gaan via invoer die bij een indelingswissel blijft bestaan; een iPad
  mini wisselt bij het draaien nog wel van indeling, en ook daar komt de foto nu
  aan.

---

## [1.12.87] — 2026-10-07

### Inkoop boeken: niet meer zijwaarts scrollen op de telefoon

- **Datumvelden op een iPhone.** iOS tekent een datumveld als keuzelijst en
  geeft het als minimumbreedte de breedste datum in de taal van de telefoon;
  `width: 100%` telt dan niet en het veld steekt buiten zijn kolom (de THT per
  lot, de factuurdatum in een smalle kolom). Op iOS/iPadOS heeft een datumveld
  dat zijn kolom volgt (`w-full`, `flex-1`, `min-w-0`) nu geen eigen weergave
  meer, zodat breedte en padding gelden zoals geschreven; de datumkiezer opent
  gewoon. Geldt in de hele app.
- **Geen inzoomen meer bij het aantikken van een veld.** De 16px-regel tegen de
  iOS-autozoom (sinds 1.12.44) verloor van `text-sm`/`text-xs` op de velden zelf,
  dus vrijwel elk veld bleef 14px: iOS zoomde in en liet het scherm ingezoomd en
  zijwaarts verschuifbaar achter. De regel wint nu: in de telefoonlayout op elk
  toestel, en op iOS/iPadOS op elke breedte (een iPhone dwars, een iPad zoomt
  ook in). Geldt in de hele app.
- **Werkblad zelf.** Een lange keuze breekt af op een spatie in plaats van de
  groep breder te maken dan het scherm ("EU (Reverse Charge)", Frans en Duits
  op een klein scherm); een bestandsnaam zonder spaties breekt af onder *Bij
  opslaan*; etiketfoto's lopen door op een volgende rij in plaats van een strook
  die zijwaarts schuift; bij meer lots staan THT en hoeveelheid over de volle
  breedte (het ✕ staat naast het lotnummer); met *Opslaan en volgende* erbij
  krijgen de twee knoppen een eigen rij. Het boekingsdeel en het paneel van
  onderen scrollen alleen nog verticaal.
- **iPad staand.** Smaller dan 1024 px staat de factuur bóven de boeking in
  plaats van ernaast: ernaast bleef er te weinig breedte over voor de
  regeltabel.

---

## [1.12.86] — 2026-10-07

### Inkoop boeken: nieuw scherm, betere scan en etiketfoto's

Het inkoopformulier stond op een telefoon met de PDF en het formulier naast
elkaar geperst, met tabbladen per soort regel en velden die van het scherm
vielen. Het is opnieuw opgebouwd, op het bureau en op de telefoon.

- **Eén werkblad.** Op het bureau staat de factuur links en de boeking rechts;
  op de telefoon wissel je tussen *Factuur* en *Boeking*. De factuur wordt zelf
  getekend (ook meer pagina's, zoomen, op de telefoon knijpen) en de regel die
  je bewerkt is in de factuur gemarkeerd.
- **Alle regels in één lijst**, in de volgorde van de factuur: ingrediënten,
  verpakkingsmateriaal en overige kosten door elkaar. De soort is een keuze op
  de regel, geen tabblad. Een regel klapt open op zijn plek; op de telefoon
  opent hij in een paneel van onderen met *Annuleren* en *Klaar*. Bij elk veld
  staat of het uit de scan of van het etiket komt.
- **Meer lots per regel.** Twee zakken van dezelfde mout met een eigen
  lotnummer staan op de factuur als één regel, maar worden nu twee lots in de
  voorraad, elk met eigen hoeveelheid en THT. *Verdeel gelijk* zet de
  hoeveelheid in één tik goed; het formulier bewaakt dat de lots samen de regel
  zijn.
- **Foto's van het etiket.** Bij een ingrediënt maak je een foto van de zak of
  het zakje; BrewAdmin leest lotnummer, THT (alleen een maand = einde van die
  maand) en de waarden die op het etiket staan (kleur, extract, vocht, alfazuur,
  vergistingsgraad …). Meer foto's mag: een close-up als de tekst klein is, of
  een foto per zak. Staan er verschillende lotnummers op, dan wordt de regel
  vanzelf verdeeld. Twijfelt de scan over een teken (0 of O), dan zegt hij welk.
  Hoort het etiket bij een ander product, dan vult hij niets in tot je dat
  bevestigt. De foto's worden bewaard bij het lot, als bewijs bij een controle
  of terugroepactie. Ook bij een lot dat al in de voorraad staat
  (Ingrediënten → lot openen).
- **Geen factuur bij de levering?** Een foto van het etiket maakt er een regel
  van, met product, merk, hoeveelheid, lot en THT.
- **Foto's van een factuur.** Een papieren factuur fotografeer je pagina voor
  pagina; de foto's worden samen één PDF als bijlage.
- **De scan zelf.** De factuur gaat als document naar de scan (tekst én
  opmaak) in plaats van alleen de tekst. De scan vroeg om een instelling die het
  model weigert en viel daardoor stil terug op het kleinste model; hij gebruikt
  nu het sterkste model dat je API-sleutel mag gebruiken. Het antwoord heeft een
  vast formaat met aantal × inhoud (2 zakken van 25 kg = 50 kg), artikelnummer,
  lotnummer en THT per regel en de totalen van de factuur.
- **De scan onthoudt per leverancier** hoe je elke regel boekte (soort,
  ingrediënt of materiaal, kostensoort, eenheid), op artikelnummer of
  omschrijving. De volgende factuur van die leverancier komt meteen goed binnen.
- **Klopt het totaal?** De som van de regels wordt vergeleken met het totaal op
  de factuur (of met de afschrijving bij een boeking vanuit de bank). Een paar
  cent verschil is meestal afronding van de BTW per regel: *Neem over* maakt er
  een correctieregel van.
- **Al geboekt?** Staat hetzelfde factuurnummer van dezelfde leverancier er al,
  dan zegt het formulier dat en vraagt het om bevestiging.
- **Bij opslaan** staat onderaan wat er gebeurt: de factuur en in welke
  BTW-aangifte, hoeveel lots, nieuw verpakkingsmateriaal, een nieuwe
  leverancier, de bijlage. Een regel verwijderen heeft vijf seconden terugweg.
  Een mislukte upload van de bijlage of een etiketfoto meldt zich in plaats van
  stil te verdwijnen. Uit het postvak: *Opslaan en volgende*.
- **Onderdeel heet nu Verpakkingsmateriaal.** "Verpakking" blijft wat het was
  (een fles van 33 cl, een fust); de flessen, kroonkurken en etiketten waar die
  uit bestaat heten nu overal verpakkingsmateriaal.
- **Het waterrapport** (Gereedschap → Waterprofiel) gebruikt dezelfde, betere
  scan.

---

## [1.12.85] — 2026-09-30

### Facturen per e-mail: doorsturen en later verwerken

Een inkoopfactuur die per mail binnenkomt, moest je zelf downloaden en in het
inkoopformulier uploaden. Nu stuur je die mail door naar een eigen postvak;
BrewAdmin haalt de PDF er zelf uit en zet hem klaar op de tab Inkoop, om later
te scannen en te boeken.

- **Postvak koppelen.** Instellingen → Koppelingen → *Facturen per e-mail*:
  IMAP-server, poort, beveiliging, gebruikersnaam, wachtwoord en map (standaard
  INBOX). Optioneel een afzenderfilter en het interval (standaard 15 minuten).
  *Test verbinding* probeert de inlog en de map zonder iets op te slaan.
  Werkt met Gmail (app-wachtwoord) en postvakken bij je eigen domein of
  hosting; postvakken die alleen met OAuth werken (Microsoft 365, Outlook.com)
  kunnen niet.
- **Alleen lezen.** De server opent het postvak alleen om te lezen: berichten
  worden niet als gelezen gemarkeerd, verplaatst of verwijderd. Wat al bekeken is
  onthoudt hij per map, en een PDF die er al eens in kwam komt er nooit nog eens
  bij. De eerste keer kijkt hij naar de nieuwste 50 berichten in de map.
- **De wachtrij op de tab Inkoop.** Onder *Ontvangen per e-mail* staan de PDF's
  met afzender, onderwerp en datum. *Verwerk* opent het gewone inkoopformulier
  met de PDF ernaast, meteen gescand; bij opslaan hangt de factuur aan hetzelfde
  bestand (niets wordt opnieuw geüpload). *Negeer* heeft vijf seconden terugweg;
  genegeerde items kun je terugzetten of definitief verwijderen. Verwijder je
  later de inkoopfactuur, dan staat de PDF weer in het postvak.
- **Er wordt niets automatisch geboekt.** Ook een goede scan wacht op jouw
  controle en jouw opslaan.
- **Zichtbaar.** Badge op het tabblad Inkoop en op Admin, een rij onder
  Beslissingen op het Administratie-dashboard en één Home Assistant-melding per
  ophaalronde. *Nu ophalen* haalt meteen op; een fout (inloggen, poort, map,
  certificaat) staat op de kaart met een link naar de instellingen.
- **Waarom een mail niet verschijnt is altijd te zien.** Overgeslagen berichten
  (geen PDF-bijlage, afzender niet toegestaan, al eerder ontvangen, te groot)
  staan met hun reden onder *Overgeslagen berichten*. Een factuur die alleen in
  de mailtekst staat of als link komt, kan niet worden opgehaald. Een mail die
  je als bijlage doorstuurt wordt wel doorzocht.
- **Opnieuw doorlopen.** Achter de onthouden plek komt een bericht nooit terug,
  ook niet nadat je het afzenderfilter hebt verruimd of een backup hebt
  teruggezet. *Opnieuw doorlopen* (Instellingen, naast *Nu ophalen*) bekijkt de
  nieuwste 50 berichten weer; wat al in de lijst staat komt er niet dubbel bij.
  Een lijst die uit een serverbackup wordt teruggezet laat die plek zelf los.
  Mapnamen met haken of accenten (`[Gmail]/Alle berichten`) en gebruikersnamen
  als `DOMEIN\jan` werken.
- **Veilig.** Alles uit het postvak is onbetrouwbare invoer: alleen bijlagen die
  echt een PDF zijn, begrensd in grootte en aantal, de bestandsnaam uit de mail
  bepaalt nooit een pad, en er komen hooguit 200 onverwerkte facturen in de
  wachtrij (de rest blijft in het postvak wachten). Het wachtwoord staat
  afgeschermd, gaat niet mee naar een gewijzigd adres en zit alleen versleuteld
  in de serverbackup. De instellingen zijn alleen voor beheer.

---

## [1.12.84] — 2026-09-26

### Data-gezondheid: kapotte verwijzingen zelf herstellen

De controle onder Instellingen → App → Data-gezondheid meldde verwijzingen die
nergens meer naartoe wijzen (bijvoorbeeld een lot waarvan het ingrediënt weg is,
of een batch die aan een verwijderd product hangt), maar je kon er niets mee.

- **Herstel per regel.** Bij een lot, batch, afvulling of artikel kies je nu
  het juiste ingrediënt, product of de juiste verpakking en klik je *Koppel*.
  De app stelt er zelf een voor op grond van de naam op het record of in het
  ontvangstlog. Een batch of afvulling kun je ook *Ontkoppelen*: die valt dan
  terug op zijn naam of batch. Elke correctie komt in het auditlog.
- **Herkenbaar.** Elke regel toont naast het nummer ook het lotnummer, de
  hoeveelheid en de leverancier, of de batchnaam, het batchnummer en de
  brouwdatum.
- **Boekingen blijven staan.** Verwijzingen in accijns, uitleveringen, picks en
  facturen herstelt het paneel bewust niet: dat zou de administratie
  herschrijven.
- **Voorkomen.** Een ingrediënt verwijderen liet een lot achter als het
  ingredient-id op dat lot als tekst was opgeslagen; de vergelijking kijkt nu
  naar het getal. Een ingrediënt waarvan een lot in een batch is gebruikt, kun
  je niet meer verwijderen: dat lot is de herkomst van die batch.

---

## [1.12.83] — 2026-09-26

### Wachtwoorden en API-sleutels versleuteld in de serverbackup

De dagelijkse serverbackup (in de addon én de kopie in de Home Assistant-
backupmap) bevatte je wachtwoorden en API-sleutels leesbaar: Brewfather,
WooCommerce, Claude, SMTP en Mollie. Die map is ook voor andere addons
bereikbaar, bijvoorbeeld via Samba. Dat is nu dicht.

- **Versleuteld in elke backup.** De credentials staan in de backup alleen nog
  versleuteld: in de losse bestanden, in de databasekopie (die daarna volledig
  wordt herschreven, zodat er ook geen oude leesbare resten in achterblijven)
  en dus ook in de ZIP in de backupmap. De rest van de administratie is
  ongewijzigd en gewoon leesbaar en herstelbaar.
- **Oude backups worden omgezet.** Bestaande backups met leesbare
  credentials worden bij de eerstvolgende backupronde eenmalig versleuteld.
- **Standaard: sleutel in de installatie.** Zonder verdere instelling
  gebruikt de addon een sleutel die alleen in deze installatie staat (en zelf
  nooit in een backup komt). Gaat de addon-data verloren, dan zet je de
  administratie gewoon terug en vul je de credentials opnieuw in.
- **Optioneel: backup-wachtwoord.** Stel bij de addon-opties een
  *Backup-wachtwoord* in als je de credentials ook na verlies van de
  addon-data uit de backup wilt kunnen terughalen. Bewaar het goed: zonder dat
  wachtwoord zijn ze uit de backup niet te openen.
- **Terugzetten.** Zet je een databasekopie uit een backup terug, dan
  ontsleutelt de addon de credentials bij het opstarten. Lukt dat niet (ander
  wachtwoord, sleutel kwijt), dan zie je lege velden en vul je ze opnieuw in.
- Instellingen → App → Back-ups zegt hoe je credentials versleuteld zijn. De
  addon-opties hebben nu een uitleg in vijf talen.

---

## [1.12.82] — 2026-09-26

### Controle, tweede ronde: wat de eerste ronde zelf veroorzaakte

Een review van de herstelronde van 1.12.81 vond een paar fouten die ontstonden
waar twee herstellingen elkaar raakten. Die zijn hier opgelost; alle pagina's
zijn daarna in de browser nagelopen (bureau en telefoon) zonder fouten.

- **Oudere iPhones en iPads** (iOS/Safari vóór 16.4) konden de app niet meer
  laden door één zoekpatroon in de etiketingrediënten. Dat patroon is
  vervangen; een test weert zulke patronen voortaan. "Buchweizen" telt nu als
  boekweit in plaats van tarwemout.
- **SNd-afdracht** telde de SND-blikken en -flessen uit de webshop niet meer
  mee, omdat een webshopfactuur geen statiegeldregel krijgt. De afdracht
  haalt de stuks nu uit de orderregels van de webshopbestelling; een volledige
  creditnota draait ze terug.
- **Inkoopfactuur bewerken** verloor een eerdere correctie op het factuurtotaal
  (bijv. korting) wanneer je maar één totaalveld aanpaste.
- **Webshopimport** annuleert een order niet meer als die tijdens het ophalen
  al gepickt of gefactureerd is.
- **Na "Picks terugdraaien"** blijft de order in *om te picken* staan tot hij
  opnieuw is bevestigd.
- **Batch verwijderen** vlak na het verwijderen van een afvulling boekt de
  verpakkingsvoorraad niet meer twee keer terug.
- **Synchronisatie:** na een netwerkfout gaat een handeling bij de herkansing
  weer als één geheel naar de server (nooit key voor key), en een netwerkfout
  tijdens het samenvoegen van een conflict wist niet meer stil wat een ander
  apparaat net had toegevoegd.
- De automatische WooCommerce-import wacht op de rol (geen valse *geen
  rechten*-melding bij het openen); de oude uitslagen-migratie leegt niets
  meer voor een rol die de accijnsregels niet mag schrijven; BTW-tab zonder
  dubbel euroteken.

---

## [1.12.81] — 2026-09-26

### Controle van de hele app: fouten, dubbele dingen, veiligheid en logica

Een volledige doorlichting van de app leverde 127 bevestigde bevindingen op.
Die zijn in deze versie hersteld; wat een eigen keuze vraagt staat onderaan
onder *Let op*. Er zijn ruim 540 nieuwe tests bij gekomen.

#### Beveiliging

- **Rollen op de directe poort.** Inloggen met een andere schrijfwijze van je
  HA-naam ("Jan" i.p.v. "jan") gaf de standaardrol, meestal *beheer*. Rollen
  worden nu hoofdletterongevoelig opgezocht, net als in Home Assistant.
- **Directe poort robuuster.** Een negatieve `Content-Length` wordt meteen
  geweigerd, een TLS-verbinding die de handshake nooit afmaakt legt de poort
  niet meer stil, en gelijktijdige inlogpogingen tellen direct mee voor de
  limiet van 5 per 5 minuten.
- **Geheimen gaan niet naar een ander adres.** Wijzig je alleen de winkel-URL of
  de SMTP-server, dan stuurt de app het opgeslagen wachtwoord niet meer mee naar
  het nieuwe adres; je vult het geheim dan opnieuw in.
- **Backup-download zonder geheimen.** De ZIP uit de browser bevat de
  credentials nu gemaskeerd en geen databasekopie meer. De backup op de server
  blijft volledig (en is alleen nog leesbaar voor de addon).
- **Terugzetten veilig.** Een rollentabel terugzetten gaat door dezelfde
  controle als opslaan (je kunt jezelf niet buitensluiten); door de server
  beheerde gegevens zoals de factuurnummerreeks kunnen niet meer worden
  teruggezet.
- **Append-only blijft append-only**, ook bij twee records met dezelfde id.
- **Printdocumenten en CSV.** Een ongeldige datum met HTML erin kon in pakbon,
  picklijst of batchdossier script uitvoeren; alle datums worden nu ge-escaped
  en er is één gedeelde escaper. Klantnamen uit de webshop kunnen in de
  CSV-exports geen Excel-formule meer worden.
- **Rol productie** kan nu wel de verklaring bij een vernietiging of afboeking
  uploaden en een bestelnummer ophalen; factuurbijlagen en factuurnummers
  blijven bij boekhouding. Een mislukte upload geeft een duidelijke melding.

#### Gegevens en synchronisatie

- **Backup terugzetten en fabrieksreset werken weer.** Ze liepen vast op de
  grens van 50 gegevenssoorten per opslag; de app splitst zo'n bulk nu op.
- **Excel-backup** mislukt niet meer als één instelling langer is dan 32.767
  tekens, en lijsten van losse waarden (bijv. tags) komen na terugzetten
  ongeschonden terug.
- **Geen verloren invoer bij verversen.** Een periodieke verversing kon een
  eigen wijziging die de server nog niet had overschrijven; een toetsaanslag
  tijdens het samenvoegen van een conflict verdween.
- **Eén handeling = één geheel.** Weigert de server één onderdeel van een
  handeling (rol of inhoud), dan wordt de hele handeling teruggedraaid in plaats
  van half opgeslagen (bijv. een uitslag zonder accijnsrecord).
- **Geen 'geen rechten'-meldingen bij het opstarten** voor medewerkers zonder
  beheerrol; de automatische klantkoppeling en de Brewfather-sync schrijven
  alleen nog waar de rol dat mag.
- **Auditlogboek** zet een handeling op naam van de ingelogde gebruiker, niet
  meer van de accijnsverantwoordelijke.
- **Automatische gistmetingen** groeiden onbegrensd tot opslaan na ongeveer een
  jaar werd geweigerd. Ouder dan 48 uur blijft er één punt per uur over.
- Een sensor die `nan` meldt kan de gegevens niet meer onleesbaar maken; de
  wintertijdwissel geeft geen vals *sensor stil*-alarm meer; de melding
  *gistingsstap gereed* komt niet meer uren te vroeg.

#### Boekhouding en BTW

- **Webshoporders telden twee keer in de BTW-aangifte** (als WooCommerce-order
  én als verkoopfactuur). Dat is hersteld.
- **Balans** heeft nu een post *Af te dragen BTW*; het eigen vermogen klopt en
  het aansluitverschil verdwijnt.
- **Voorbelasting** bij handmatig overgenomen factuurtotalen is nu overal
  hetzelfde bedrag (periodekaart, journaal, rubriek 5b).
- **Bijschrijving boeken** ('+ Nieuwe boeking') maakt een verkoop in plaats van
  een inkoop; een factuur in een al ingediende BTW-periode schuift door naar de
  eerstvolgende open periode.
- **Losse verkoopfactuur** krijgt zijn nummer uit de doorlopende serverreeks —
  nooit meer leeg of dubbel.
- **Bank.** Automatisch koppelen hangt geen tweede betaling meer aan een al
  gekoppelde factuur; 'Betaald' laat de bankkoppeling staan; de MT940-import
  leest terugboekingen (RC/RD) en bedragen als `100,`; een boeking vanuit een
  banktransactie verwerkt ook ingrediënt- en onderdeelregels.
- **SNd-afdracht** is te koppelen aan een afschrijving en kan nu op
  *afgedragen* komen.
- **Vervaldatum** volgt overal dezelfde regel (termijn klant → brouwerij → 14
  dagen), ook bij printen/mailen vanuit Bestellingen en de kassa. De
  betalingsherinnering toont weer bedrijfsnaam en huisnummer.
- **Mollie:** elke herinnering maakte een nieuwe betaallink; de eerste link
  wordt nu hergebruikt zolang de factuur openstaat.
- 'Alles exporteren' vult in `inkoopfacturen.csv` de kolommen Omschrijving,
  BTW% en Bruto weer; de UBL-creditnota voor statiegeldretour voldoet aan
  PEPPOL; een klantkaart opslaan overschrijft geen afgeronde bestellingen meer.

#### Voorraad, uitslag en accijns

- **Periode-lock op de uitslagdatum.** Een uitslag kon in een accijnsmaand
  belanden waarvan de aangifte al was ingediend. De controle staat nu op één
  plek en toetst de gekozen datum.
- **Geen spookvoorraad.** Een uitslag in de toekomst of vóór de afvuldatum
  wordt geweigerd; een uitslag verwijderen terwijl het bier al verkocht is kan
  niet meer.
- **Deelrebrand** zet al veraccijnsd bier niet meer terug in de AGP.
- **Inventarisatie:** een geteld overschot komt nu op de voorraad, en
  verkopen tijdens een open telling worden bij afronden niet meer als
  vermissing (met accijns) geboekt.
- **Voorraadverloop:** intra-EU staat bij *Export / intra-EU* en is niet
  belastbaar; een afboeking telt alleen voor de AGP als het bier daar lag.
- De historische AGP-gemiddelden rekenen met dezelfde regels als de tegel, en
  verplaatsen houdt rekening met bier dat al voor een exportorder is gepickt.

#### Kassa en bestellingen

- **Dubbelklik boekt niet meer dubbel** — niet in de kassa, niet bij Afronden
  en niet bij het opslaan van een handmatige order.
- **Door CCP 2 geblokkeerde verpakkingen** worden niet meer verkocht of als
  eerste uitgeslagen.
- **Eén beschikbaarheidstelling** voor kassa, pickscherm en productpagina,
  inclusief afboekingen en open picks.
- **Kassabedrag** is nu cent-exact gelijk aan factuur en journaal.
- **Opnieuw picken** leverde dubbel uit; er is nu *Picks terugdraaien*.
  **Annuleren** na het picken zet de voorraad terug.
- Webshopfacturen krijgen geen statiegeld meer bovenop het betaalde bedrag;
  'SKU toevoegen' gebruikt het standaard BTW-tarief en weigert een dubbele SKU;
  de tijdelijke diagnoseweergave in de pickmodal is weg; de badge op het
  tabblad Bestellingen telt hetzelfde als de Verkoop-badge.

#### WooCommerce

- **Geannuleerde of terugbetaalde webshoporders** worden bijgewerkt: een nog
  niet gepickte order wordt geannuleerd, anders volgt een rode badge en een
  attentiepunt. Terugbetaald telt niet meer als betaald.
- **'Markeer verzonden' ≠ betaald.** De eigen status *completed* op een
  onbetaalde order werd bij de volgende import als betaling gelezen.
- Webshopregels zonder BTW (EU-vrijstelling, coupons) worden gefactureerd zoals
  de klant betaalde; ophalen en pushen verschuift de winkelprijs geen cent meer;
  de merch-voorraadpush trekt open orders af; een melding van nieuwe orders
  start de import meteen; een tijdelijke fout herschrijft de bestellink niet
  meer; productfoto's in de WC-productkaart openen als link.

#### Productie en HACCP

- **CCP 3 per product.** Afvullen kan alleen voor een product met een
  goedgekeurde etiketcontrole in de sessie, en een sessie sluit pas als elk
  afgevuld product gedekt is. Ingrediënten die alleen op naam gekoppeld zijn
  tellen nu mee voor allergenen (CCP 3) en risicoklasse (CCP 1).
- **Lotcodes zijn uniek**, ook met twee apparaten tegelijk (de server
  controleert het).
- **Afvulling verwijderen** kan niet meer als er al van is uitgeslagen,
  afgeboekt of gepickt; anders met vijf seconden terugweg, en de
  verpakkingsvoorraad komt terug.
- **Achteraf vastleggen** schrijft sessie, CCP-registraties en afvulling in één
  keer, en pas als alle controles slagen.
- Recept opnieuw toepassen gooit geen al afgeboekte ingrediënten meer weg; een
  tank zonder status geldt niet meer als ontsmet; een handmatige THT zonder
  datum kan niet meer onder 10% vol.; traceren op lotcode `L2431-B1` neemt
  `B10`–`B19` niet meer mee; de volgende traceeroefening krijgt de juiste datum.
- **Brewfather-sync** zet een batchstatus alleen nog vooruit via dezelfde regels
  als de batch-flow (tankclaim, CCP 1, tank vuil, logboek).
- De Priming sugar-calculator verschijnt weer als hij aan staat; vier
  ongebruikte batchcomponenten zijn verwijderd. Picklijst en batchdossier
  gebruiken de lokale datum.

#### Kostprijs en ingrediënten

- **Ingrediëntkosten ×1000.** Een lotprijs per kg werd met grammen
  vermenigvuldigd. Batchkostprijs, marges, COGS en dossier rekenen de eenheid
  nu om, net als de receptvoorcalculatie.
- **Accijns in de kostprijs** zakt niet meer weg na een gedeeltelijke uitslag;
  de COGS rekent verpakking per geleverde eenheid; batchpagina en dossier
  gebruiken dezelfde berekening als productmarges en COGS (bedragen kunnen
  daardoor verschuiven).
- **Eenheden in de voorraad:** de ingrediëntenlijst, de voorraadcheck bij een
  recept en de push naar Brewfather rekenen lots in verschillende eenheden om
  (1 kg + 500 g = 1,5 kg).
- Ontvangst via Ingrediënten boekt regelbedrag en kostensoort zoals de
  boekhoudpagina; geplande batches tellen niet meer mee in de afgeleide
  brouwkosten; de afgeleide ingrediëntenlijst herkent suiker, honing en
  lactose; een lokaal aangepast hopschema blijft bij een Brewfather-sync staan
  (klik op *lokaal* om Brewfather weer leidend te maken); het waterprofiel
  stelt weer keukenzout voor.

#### Vertalingen

- Ontbrekende vertalingen aangevuld (onderdeeltypen, vernietigingsreview,
  ingrediëntenmodals, WooCommerce-/Brewfather-/Claude-meldingen, pakbontitel en
  losse labels op meerdere pagina's); in het Frans en Spaans ontbrak het aantal
  facturen per periode. Emoji-tekens zijn vervangen door lijn-iconen. Nieuwe
  tests bewaken plaatshouders en emoji in de taalbestanden.

#### Let op — gedragswijzigingen

- De rol **productie** kan niet uitslaan of accijnsplichtig afboeken: de server
  staat die rol niet toe accijnsrecords te schrijven, en zo'n handeling wordt
  nu in zijn geheel geweigerd in plaats van half opgeslagen.
- Webshoporders krijgen bij afronden **geen automatisch statiegeld** meer.
- Een afboeking op de productpagina kan niet meer negatief zijn; bijboeken
  gaat via de inventarisatie.
- De backup-ZIP uit de browser bevat geen databasekopie en geen leesbare
  geheimen meer; volledig terugzetten gaat via de serverbackup.
- Automatische gistmetingen ouder dan 48 uur worden uitgedund tot één per uur.

---

## [1.12.80] — 2026-09-23

### Uitslaan en verkopen: twee aparte stappen

Uitslaan uit de AGP en verkopen waren tot nu toe bij een zakelijke klant één
stap: kwam er vrije voorraad tekort, dan leverde de app de rest stil uit de AGP
en boekte daar accijns bij. Dat is nu gescheiden, voor élke klant.

- **Eerst uitslaan, dan verkopen.** Bij het uitslaan verlaat het bier de AGP en
  wordt de accijns geboekt; het gaat naar vrije voorraad. De verkoop — kassa,
  bestelling of webshop, privé én zakelijk — gaat daarna altijd uit die vrije
  voorraad en boekt zelf geen accijns meer. Het logboek toont ze apart:
  *Uitgeslagen* en *Verkocht*.
- **Uitslaan waar je verkoopt.** De kassa bood het al voor privéklanten, nu
  voor iedereen. Nieuw: in het pickscherm (bij te weinig vrije voorraad) en bij
  het aanmaken van een bestelling (per regel zie je hoeveel er vrij is en
  hoeveel nog in de AGP) staat de knop *Uitslaan voor verkoop*. Na het
  uitslaan kom je terug in het scherm waar je was, met je invoer.
- **Export en intra-EU** gaan onder schorsing rechtstreeks uit de AGP, zonder
  Nederlandse accijns. De soort levering staat daarom nu bovenaan het
  pickscherm; *Intra-EU* is ook bij het afronden te kiezen.
- **Instellingen → Goederenstroom AGP** laat de stappen nu zo zien: opslag
  gereed product (AGP) → uitslaan (accijns) → vrije voorraad → verkoop, met
  export/intra-EU als aparte tak.
- De verzamelpicklijst rekent met vrije voorraad; wat nog in de AGP ligt
  verschijnt als tekort.

### Kassa: klantkorting per bon aanpassen

Heeft een klant een standaard kortingspercentage, dan kun je dat bij de kassa
nu voor één bon aanpassen (ook naar 0%): klik op het groene kortingslabel bij
de klant. De klantkaart blijft ongewijzigd; bij een nieuwe klant of een lege
bon geldt weer de standaard.

---

## [1.12.79] — 2026-09-23

### Huisnummer bij webshopbestellingen

Bij het importeren van een WooCommerce-order kwam de hele adresregel in het
straatveld terecht en bleef het huisnummer leeg. Gebruikt de webshop een
checkout met een los huisnummerveld (PostNL, MyParcel e.d.), dan viel het
nummer zo helemaal weg — op de bestelling, de pakbon en de factuur.

- **Straat en huisnummer apart.** De losse huisnummervelden van een
  checkoutplugin (`_billing_house_number` + toevoeging) gaan voor; anders wordt
  de adresregel gesplitst ("Dorpsstraat 12A", "12-3", "7 bus 3", "12 Rue de
  Rivoli").
- **Tweede adresregel gaat niet meer verloren.** Een toevoeging in
  `address_2` ("A", "2 hoog") komt achter het huisnummer.
- **Bestaande orders worden hersteld** bij de volgende import, zolang het adres
  op de bestelling nog niet met de hand is aangepast.
- Een klantkaart met het nummer nog in de straat ("Dorp 1", geen huisnummer)
  geeft op pakbon en factuur geen dubbel nummer meer.

---

## [1.12.78] — 2026-09-22

### Website-telemetrie: echte brouwerijcijfers op je webshop

BrewAdmin kan nu op een vast interval (standaard elk uur) een klein bericht met
brouwerijcijfers naar je WooCommerce-webshop sturen. De webshop toont die in
de telemetriestrip onder de menubalk en in `{brouwerij:…}`-plaatshouders in
Elementor, in plaats van verzonnen getallen.

- **Staat standaard uit.** Aanzetten gaat bij Instellingen → Koppelingen →
  *Website-telemetrie*. Werkt alleen met een webshop waarop de
  WordPress-plugin **Craftery Brouwerij 1.1.0 of nieuwer** staat; er is geen
  nieuw geheim nodig, de WooCommerce-sleutel wordt gebruikt.
- **Jij kiest wat er mee gaat**, per onderdeel (alles standaard uit): gisting
  en temperatuur per tank, sensorstatus, hop- en moutvoorraad in kilo's,
  liters bier in de tanks, liters verpakt bier op voorraad en het aantal
  gebrouwen batches. Klanten, bestellingen, prijzen, recepten en financiële
  gegevens gaan nooit mee.
- **De server verstuurt zelf**, ook als de app dicht is. Interval 15–240
  minuten. Zet je de functie uit, dan gaat er één leeg bericht heen, zodat de
  cijfers meteen van de site verdwijnen.
- **Alleen echte getallen.** De temperatuur komt live van de HA-sensor van de
  tank; is die onbereikbaar, dan de laatste meting als die hooguit twee uur oud
  is — anders geen temperatuur. Voorraad en liters worden berekend zoals de app
  dat elders doet. Koel- en verwarmingspercentages gaan niet mee: die weet de
  app niet.
- Op het instelscherm: een voorbeeld van het exacte bericht, *Test verbinding*
  (pluginversie en of er een vers bericht staat), *Nu versturen*, de laatste
  poging met de reden als het misging, en wat er nu op de site staat.
  Alleen de rol beheer kan dit instellen en versturen.

---

## [1.12.77] — 2026-09-22

### Batchdossier: regels liepen tegen de scheidingslijn aan

In de PDF van het batchdossier raakte de onderkant van de letters de
scheidingslijn van de rij eronder — het leek alsof de regels elkaar
overlapten. De HTML zelf was in orde; html2canvas, dat het document in beeld
omzet, zet tekst een paar pixels lager dan de browser, en de rijen van de
pakbon-/factuurstijl staan daar te krap voor.

Het dossier heeft nu zijn eigen, ruimere rijen (`th`/`td` met meer
regelhoogte en padding) in plaats van die van de pakbon. Die vangen het
verschil op, en een archiefstuk van meerdere pagina's leest er toch prettiger
door. Pakbon en factuur blijven ongemoeid.

Meteen de afbrekingen meegenomen die dit zichtbaar maakten:

- Lotcodes, datums en houdbaarheidsdatums breken niet meer af (`L2614-\nB1`
  werd `L2614-B1`).
- Een afvulsessie die op één dag begint en eindigt noemt die dag nog één keer:
  "20-06-2026 09:00 – 16:00" in plaats van de volledige datum aan beide kanten.
- De kolomkop "pH" staat niet langer in klein-kapitaal — "PH" betekent iets
  anders.

---

## [1.12.76] — 2026-09-22

### Batchdossier: een afgeronde batch als PDF

Alles wat over een brouwsel bekend is stond verspreid over de batchpagina, de
HACCP-pagina en de boekhouding. Handig zolang je zelf achter het scherm zit —
onbruikbaar zodra iemand anders ernaar vraagt. En dat gebeurt: de NVWA vraagt
naar de traceerbaarheid en de CCP-registraties, de Douane naar wat er is
afgevuld, de boekhouder naar de kostprijs, en jijzelf naar wat er de vorige
keer ook alweer gebeurde.

Een batch die afgerond is (Afgevuld of Gesloten) heeft daarom een knop
**Batchdossier ↓ PDF** in de kop van de batchpagina. Die zet het hele verhaal
op papier: kerncijfers, de tijdlijn van brouwdag tot verpakdag, de
ingrediënten mét leverancierslot en houdbaarheid (één stap terug), de
gistingsmetingen, de vrijgave voor afvullen (CCP 1), de afvulsessies met hun
lotcodes en de tellingen van CCP 2 en CCP 3, de afvullingen, de verliesposten,
de afwijkingen, het financiële resultaat en de notities. De printerknop
ernaast opent hetzelfde document in het printvenster — daar levert "Opslaan
als PDF" scherpere, doorzoekbare tekst op.

Twee dingen die het dossier bewust *niet* doet:

- **Niets bijrekenen.** Elk cijfer komt uit dezelfde afleiding als het scherm
  dat het al toont: de tijdlijn uit `vergisting.ts`, de verpakkingskosten uit
  `verpakkingKosten.ts`, de lotcode via `trace.ts`. Een dossier dat andere
  getallen noemt dan het scherm is erger dan geen dossier.
- **Niets verzwijgen.** Een ingrediënt zonder leverancierslotnummer blijft in
  de tabel staan met een leeg veld, en de afwijkingen — elke keer dat er langs
  een harde CCP-blokkade is gewerkt — staan er met onderbouwing en paraaf in.

Een hoofdstuk zonder inhoud komt er niet in, dus een batch met weinig
registratie levert gewoon een korter dossier op in plaats van pagina's "geen
gegevens".

Verder:

- Nieuwe `utils/batchRapport.ts` verzamelt het dossier (i18n-sleutels, geen
  tekst, net als `haccp.ts` en `trace.ts`); `components/BatchRapportExport.tsx`
  maakt er het document van. Beide met tests.
- De PDF-generator knipt niet langer blind per paginahoogte. Nieuwe
  `utils/pdfPaginering.ts` bepaalt waar geknipt mag worden, zodat een
  tabelregel niet half op twee pagina's staat en een kopje niet als weesregel
  onderaan een pagina achterblijft. Pakbon, factuur en herinnering gebruiken de
  optie niet en zijn dus ongewijzigd.
- `PakbonExport.tsx` deelt zijn documentopmaak (`DOC_CSS`, `esc`,
  `breweryBlock`, `openPrint`) nu met het dossier, zodat pakbon, factuur en
  dossier uit dezelfde brouwerij er ook als één brouwerij uitzien.

---

## [1.12.75] — 2026-09-19

### Uitslaan uit de AGP kan nu vanaf de kassa

De vergunning staat geen directe verkoop aan particulieren vanuit de AGP toe:
het bier moet eerst de schorsingsregeling verlaten. Tot nu toe betekende dat
midden in een balieverkoop: kassa verlaten, op de AGP- of productpagina
verplaatsen, terugkomen en opnieuw beginnen. De foutmelding zei het ook
letterlijk ("Verplaats eerst voorraad uit AGP of zet de order op zakelijk").

Een artikel waarvan alleen nog voorraad in de AGP ligt staat nu niet meer dood
op de kaart. Het krijgt de regel *uitslaan uit AGP*, en een tik opent dezelfde
uitslagmodal als de productpagina: de app kiest zelf de afvullingen (oudste THT
eerst), toont per batch hoeveel er meegaat en wat de accijns wordt, en pas na
bevestigen wordt er geboekt. Daarna is het bier gewoon verkoopbaar en staat de
rest nog als "+n in AGP" op de kaart. Hetzelfde geldt wanneer je tijdens het
aanslaan de voorraad buiten de AGP opmaakt: de volgende tik biedt het uitslaan
aan in plaats van niets te doen.

De boeking is exact die van de AGP-pagina — `bouwVerplaatsing` uit
`utils/agp.ts` — dus er komt geen tweede boekingspad bij: verplaatsing,
accijnsrecord tegen het tarief van de uitslagdatum, regel in het
voorraadverloop en een auditregel.

Verder:

- Bier dat al voor een open bestelling gepickt is, kan niet mee-uitgeslagen
  worden. Nieuwe `agpGereserveerdPerAfvulling` in `utils/kassa.ts` telt die
  reserveringen per afvulling, met tests.
- De kassa kent nu de periode-lock: een uitslag in een accijnsmaand waarvan de
  aangifte al is ingediend of betaald wordt geweigerd, zoals op de
  productpagina.
- Zonder voorraadlocatie buiten de AGP is er niets om naar uit te slaan; de
  kassa zegt dat in plaats van een locatie te verzinnen.
- Voor een zakelijke klant verandert er niets: die verkoop liep al rechtstreeks
  uit de AGP, inclusief accijnsboeking.

---

## [1.12.74] — 2026-09-19

### Losse bestanden uit `.claude/` gehaald

In de werkmap van Claude Code stonden drie dingen die niet in een publieke
repository horen: een meegestuurde PDF van 1,2 MB (een naslaggids over
biertypen — andermans werk, dus niets om te herpubliceren) en drie
`__pycache__`-bestanden die ooit langs de `.gitignore` zijn geglipt. Alle vier
staan ze nu niet meer in de repository; op je eigen schijf blijven ze gewoon
staan. `.claude/upload_*` staat voortaan in `.gitignore`, zodat een volgende
upload er niet opnieuw in belandt.

---

## [1.12.73] — 2026-09-19

### Mobiele schermafbeeldingen in de README

Drie telefoonschermen naast elkaar (brouwzaal, bestellingen, het
attentiepaneel) plus de productpagina, en een alinea over waaróm het op een
telefoon moet werken: een meting invoeren naast de tank, een order picken in
de koeling, een brouwdagstap afvinken met natte handen.

Ook deze komen uit de draaiende app met de verzonnen brouwerij.

---

## [1.12.72] — 2026-09-19

### README opnieuw geschreven, met schermafbeeldingen

De oude README beschreef nog de Batches-pagina, de hygiënechecklist en de
JSON-backup — alle drie al een tijd vervangen — en miste alles wat er sinds
die tekst bij is gekomen: HACCP met de drie kritische beheerspunten,
traceerbaarheid, de kassa, statiegeld, de planning, de e-factuur, Mollie,
de rollen en de directe toegangspoort.

De nieuwe tekst volgt de drie werkruimtes van de app, met per werkruimte een
schermafbeelding en een korte lijst. De knop om de repository aan Home
Assistant toe te voegen staat nu boven de vouw, met de handmatige weg
eronder. Verder een kloppende optietabel, een stuk over waar je gegevens
staan en hoe de backups werken, en een ontwikkelaarsblok.

De schermafbeeldingen in `docs/screenshots/` komen uit de draaiende app met
een verzonnen brouwerij: geen enkele naam of cijfer komt uit een echte
administratie.

Verder `.pytest_cache/` aan `.gitignore` toegevoegd.

---

## [1.12.71] — 2026-09-19

### De badge in de onderbalk is te tikken

Op de telefoon was het cijfer op Productie, Verkoop en Admin alleen een
getal; op het bureau opent dezelfde badge de lijst "Vraagt om aandacht".
Nu ook op de telefoon: een tik opent een onderpaneel (`AttentieSheet`) met
per regel het aantal en de sprong naar de plek waar je het afhandelt. De
badge is een eigen knop naast het vakje, met een tapdoel van 36 px rond het
kleine cijfer; Escape en de achtergrond sluiten het paneel.

---

## [1.12.70] — 2026-09-19

### Neutrale testgegevens

De tests en een voorbeeld in de changelog gebruikten namen en
recordnummers die uit de echte administratie kwamen. De repository is
openbaar, dus dat hoort er niet in. Vervangen door duidelijk verzonnen
namen; de tests dekken exact hetzelfde af.

---

## [1.12.69] — 2026-09-19

### De brouwdag en de recepten staan nu ook in het logboek

De brouwdagwizard legde niets vast: metingen, OG, het volume naar het
gistvat, de koellogs en het afronden van de brouwdag gebeurden allemaal
ongemerkt. Hetzelfde gold voor recepten en voor de dryhops.

Die velden slaan bij élke toetsaanslag op, dus een regel per wijziging zou
het logboek onleesbaar maken. `logAuditVeld` voegt daarom een reeks samen:
de oudste waarde van de reeks blijft het ijkpunt, de laatste wint, en pas als
er anderhalve seconde niets meer verandert gaat er één regel in. Wordt een
waarde binnen die tijd teruggedraaid, dan komt er helemaal geen regel.

Nieuw vastgelegd:

- **Brouwdag:** elke meting, de OG, het volume naar het gistvat, een koellog
  toevoegen of verwijderen, en het afronden van de brouwdag.
- **Batchpagina:** de velden die je rechtstreeks bewerkt (tank, brouwdatum,
  biernaam, batchnummer, GN-code). Puur bijhoudwerk dat de app zelf zet
  (stapindex, afvinklijsten) blijft erbuiten.
- **Recepten:** wijzigingen aan het recept en aan een losse ingrediëntregel,
  met de naam van het ingrediënt erbij. Het recept is de basis voor de
  allergenenvergelijking bij de etiketcontrole.
- **Dryhop:** toevoegen, uit de tank halen en verwijderen.

Geverifieerd in de draaiende app: twee toetsaanslagen in een receptveld
leveren precies één regel op ("Testblond — hop/Saaz/tijd: — → 37"), en een
nieuwe locatie levert er ook één op.

---

## [1.12.68] — 2026-09-19

### Backup terugzetten, resetten, locaties en planning laten nu een spoor na

Het auditlogboek wordt met de hand per scherm geschreven, en juist de twee
ingrijpendste handelingen ontbraken.

- **Een backup terugzetten** vervangt de hele administratie en schreef niets.
  Er komt nu een regel bij met de bestandsnaam, het aantal teruggezette
  gegevenssoorten en het aantal records. Die regel wordt als laatste
  geschreven, ná het teruggezette logboek, zodat hij niet meteen weer
  verdwijnt.
- **De fabrieksreset** wist ook het logboek zelf. De regel erover komt nu ná
  het wissen, als eerste regel van het verse logboek, zodat zichtbaar blijft
  dát er gereset is en wanneer.
- **Locaties** aanmaken, hernoemen en verwijderen ging ongemerkt, terwijl
  `bron_locatie_id` zowel de voorraad per locatie als de accijnsplicht bij een
  afboeking stuurt.
- **Een batch verslepen in de planning** (andere brouwdag of andere tank)
  wordt vastgelegd met de oude en de nieuwe waarde.

De inventarisatie bleef zoals hij was: het starten van een telling en de
afboekingen die eruit volgen stonden al in het logboek, en elke getypte
telregel erbij zou het logboek vollopen zonder iets toe te voegen.

---

## [1.12.67] — 2026-09-19

### Dezelfde soort stond onder twee namen in het auditlogboek

Vijf soorten werden door verschillende schermen anders gespeld:
"Ingrediënt" naast "Ingredient", "Verkoopfactuur" naast "VerkoopFactuur",
"Gistmeting" naast "Meting", "Accijnsaangifte" naast "AccijnsAangifte" en
"BTW-aangifte" naast "BtwAangifte". Wie in het logboek op soort filtert mist
dan een deel zonder dat hij het merkt.

De canonieke namen staan nu op één plek (`AUDIT_SOORTEN` in `utils/audit.ts`)
en de afwijkende schrijfwijzen zijn gelijkgetrokken. Een test leest de
broncode en faalt zodra er een naam wordt gebruikt die niet in die lijst
staat, zodat er geen nieuwe variant meer bij kan komen. Bestaande regels in
het logboek houden hun oude spelling; die zijn historie.

---

## [1.12.66] — 2026-09-19

### De batchlijst kon bij het opstarten leeggeschreven worden

Gevonden met een draaitest op de echte gegevens: tien batches gingen bij het
openen van de app verloren, en de server accepteerde dat zonder conflict.
Twee dingen kwamen samen.

- **De migraties lazen een verouderde momentopname.** De eenmalige
  batchtaken-migratie en de verwacht-gravity-migratie draaien via een poller
  die wacht tot de sleutels van de server zijn (`_fetchedKeys`). Hun
  afhankelijkheden zijn alleen de migratievlag, dus de batchlijst in hun
  closure komt uit de render waarin het effect werd aangemaakt — bij een
  poller-run vrijwel altijd de lege beginstand. Dat het ántwoord binnen is
  betekent immers niet dat React de state al heeft bijgewerkt. De
  takenmigratie schreef die lege lijst vervolgens over de batches heen. Beide
  rekenen nu met de verse stand.
- **De versie werd overgenomen zonder de inhoud.** Was er intussen lokaal
  geschreven, dan gooide de app het serverantwoord weg maar nam wél de
  versie eruit over. De app zei daarmee "ik ben bij" bij een stand die ze
  nooit gezien heeft, en de volgende schrijfactie ging met een geldige versie
  de deur uit — dus zonder 409 en zonder samenvoeging. Versie en inhoud gaan
  nu samen: allebei, of geen van beide.

Na de fix overleeft dezelfde draaitest alle sleutels: batches, afvullingen,
producten, uitleveringen, klanten, accijns en bestellingen staan er
onveranderd.

---

## [1.12.65] — 2026-09-19

### Dubbel regelnummer in een handmatige bestelling

Een regel kreeg het aantal regels als nummer. Verwijder je regel twee van
drie en voeg je er een toe, dan bestaat nummer drie twee keer. De picking
koppelt een pick via het regelnummer aan een regel, dus de gepickte aantallen
belandden bij de verkeerde regel. Het nummer telt nu door vanaf het hoogste
dat al is uitgedeeld.

### Brewfather-sync wiste een ingevuld vergistings- of maischprofiel

De automatische sync nam beide profielen onvoorwaardelijk over. Had het
recept in Brewfather er geen, dan werd het profiel dat hier was ingevuld
leeggemaakt — en die sync draait vanzelf bij het openen van de app. Een leeg
profiel uit Brewfather laat de eigen invulling nu staan.

---

## [1.12.64] — 2026-09-19

### Drie vangnetten aan de serverkant

- **De backupopruiming had geen ondergrens.** Het hele retentiebeleid hangt
  aan de datum van vandaag. Springt de klok van de host vooruit — geen RTC,
  een verkeerde tijdzone na een restore, een NTP-glitch — dan valt élke
  backup ineens buiten de termijn en wist één ronde de lokale mappen, de
  kopie op het andere volume én het auditspoor. Juist het vangnet dat dan
  overeind moet blijven. De nieuwste zeven backups en de nieuwste drie
  auditmaanden blijven nu altijd staan, wat de datumregel ook zegt. Een klok
  die achterloopt was en blijft ongevaarlijk.
- **De delta-synchronisatie liet dubbele records toe.** Twee records met
  hetzelfde nummer in één verzoek leverden twee rijen op, want de primaire
  sleutel is (sleutel, volgnummer) en niet het recordnummer. De lijst stond
  daarna met een dubbel in de opslag, verloor permanent de snelle
  synchronisatie, en bij het journaal of een HACCP-registratie was die dubbel
  niet meer te verwijderen omdat daar alleen aangevuld mag worden. Een
  dubbele id, of een id die zowel in `upsert` als in `delete` staat, wordt nu
  geweigerd.
- **Bijlagen van geboekte facturen waren niet beschermd.** Een upload met een
  bestaande bestandsnaam verving stilzwijgend het bewijsstuk van een andere
  factuur; de server wijkt nu uit naar een vrije naam en geeft die terug, en
  de factuur bewaart díé naam. Verwijderen is geweigerd zolang een
  inkoopfactuur, afboeking of verliesregistratie er nog naar verwijst.

---

## [1.12.63] — 2026-09-19

### De gezondheidscontrole kende de producten niet

De referentiële-integriteitscheck onder Instellingen → App controleerde
ingrediënten, lots, batches, afvullingen, uitleveringen, accijns, picks,
facturen en klanten — maar niet de productlaag. Juist daar zat de schade van
1.12.58: elf van de zeventien afvullingen en acht van de vijftien artikelen
wezen naar een product dat niet meer bestond, en de app zweeg erover. Je zag
alleen overal nul voorraad.

De controle kijkt nu ook naar de productverwijzingen (afvulling, artikel,
batch, en de `product_ids`-lijst), naar de verpakking en naar de locaties —
`bron_locatie_id` stuurt zowel de voorraad per locatie als de accijns bij een
afboeking, dus een verwijzing die nergens naartoe wijst laat de voorraad niet
meer optellen. Op de backup van 19 september meldt hij negentien
productwezen, plus één lot dat al langer naar een verdwenen ingrediënt wees.

### Een product verwijderen liet de afvullingen wees achter

Bij het verwijderen werden de artikelen en de batchkoppelingen opgeruimd,
maar de afvullingen niet: hun `product_id` bleef naar het verdwenen product
wijzen. De productlijsten matchen op "eigen product_id óf (geen product_id
én de batch hoort erbij)", dus zo'n afvulling viel daarna buiten élk product.
Het bier stond er nog en was nergens meer te zien — met één klik hetzelfde
beeld als de migratiefout veroorzaakte.

De koppeling wordt nu losgemaakt in plaats van te blijven hangen, zodat de
afvulling terugvalt op zijn batch. Staat er nog voorraad op het bier, dan
zegt de bevestiging dat erbij, met het aantal.

---

## [1.12.62] — 2026-09-19

### Drie plekken die schreven voordat hun gegevens binnen waren

1.12.60 zorgt dat zo'n schrijfactie niets meer kan vernietigen. Deze drie
plekken zouden er echter helemaal niet moeten zijn, want ze leveren een
conflict op dat de gebruiker niets zegt.

- **Klantnummers aanvullen.** De klantenpagina vult ontbrekende klantnummers
  automatisch aan en schrijft daar een regel over in het auditlogboek. De
  enige controle was of de klantenlijst niet leeg was, en dat bewijst niets:
  die lijst kan uit de browsercache komen. Het logboek is bovendien een
  ándere sleutel, die prima nog leeg kan zijn — dan ging er een logboek van
  één regel naar de server, over de hele historie heen. Nu wacht de aanvulling
  op beide sleutels.
- **De brouwdagwizard** legde berekende waarden (rendement, IBU, verdamping)
  uit zichzelf vast zodra ze afweken, zonder gebruikersactie en zonder te
  wachten op de lots en de ingrediënten waaruit ze volgen. De eenmalige
  hop-alfa-reparatie zette bovendien zijn "gedaan"-vlag vóórdat er iets
  berekend was: draaide hij één keer op lege lijsten, dan liep de reparatie
  nooit meer.
- **De uitleveringsmigratie** had een controle die niets deed: `if (!uit)`
  is nooit waar voor een lege lijst, dus de migratie draaide juist tijdens
  het laden. Verderop staat `!(uit||[]).length`, en las die "nog niet geladen"
  als "leeg", dan verving de oude uitslagen-sleutel de complete
  uitleveringenlijst. Alle betrokken sleutels worden nu afgewacht.

---

## [1.12.61] — 2026-09-19

### Een ontbrekend tabblad in een backup wiste de hele lijst

De Excel-import las een tabblad dat niet in het werkboek zat als een lege
lijst en schreef die weg. Het terugzetten van een oudere backup — gemaakt
vóórdat een functie bestond — wiste daardoor stilzwijgend alle producten,
verplaatsingen, locaties of merch. Juist wie aan het herstellen is loopt dat
risico.

Een ontbrekend tabblad geeft nu `undefined`, en `doImport` slaat dat over:
die lijst blijft staan zoals hij is. Een tabblad dat er wél is maar leeg,
betekent nog steeds "deze lijst is leeg" en maakt hem dus wel leeg — dat
onderscheid was precies wat ontbrak. Hetzelfde geldt voor de
tankreinigingsstatus en voor de uitleveringen (waar een oude backup het
tabblad `Uitslagen` gebruikte).

De logo's deden dit al goed; de rest van de sleutels volgt nu diezelfde lijn.

---

## [1.12.60] — 2026-09-19

### Schrijven vóór het laden viel buiten het versieslot

De structurele oorzaak achter de verdwenen producten van 1.12.58. Een
schrijfactie stuurde alleen een `X-Data-Version` mee wanneer de app er al
een kende. Vertrok een save vóórdat die sleutel ooit van de server was
gelezen, dan ging hij dus zónder slot de deur uit en nam de server de stand
van de client zonder tegenspraak over — ook als dat een lege lijst was of een
verouderde browsercache.

Dat venster is geen theorie: de cache van deze installatie is 4,1 MB op een
browserlimiet van ongeveer 5 MB (de gistmetingen alleen al 3,0 MB), en
`lsSet` slaat een sleutel die niet meer past stil over. Je houdt dan een
cache waarin de ene lijst wél en de andere niet staat — precies de situatie
waarin "nog niet geladen" eruitziet als "leeg".

- **Er gaat nu altijd een versie mee.** Kent de app er geen, dan stuurt hij
  `0` — exact wat de server teruggeeft voor een sleutel die nog niet bestaat.
  Klopt dat, dan slaagt de eerste schrijfactie gewoon. Bestaat de sleutel wél,
  dan volgt een 409 in plaats van een blinde overschrijving. De server hoefde
  hier niet voor te veranderen.
- **De 409 gooit niets weg.** `save` legt de stand van vlak vóór de wijziging
  vast als ijkpunt (`_basisVoorOngeladenKey`), zodat de bestaande
  conflict-samenvoeging de eigen wijziging per record over de verse
  serverstand heen legt.
- **Het seeden van een nieuwe sleutel wijkt terug** wanneer de server hem
  tóch al blijkt te kennen: dan wordt de serverstand opgehaald in plaats van
  overschreven.

Nagespeeld in de browser, met een half gevulde cache en een trage verbinding:
de klantnummer-aanvulling van de klantenpagina bracht een auditlogboek van
drie serverregels terug tot één. Met deze wijziging staan er vier: de drie
bestaande plus de nieuwe regel.

---

## [1.12.59] — 2026-09-19

### Productenlijst overschreven door een oude migratie: nul voorraad, bieren weg

**Wat er misging.** De eenmalige migratie in `App.tsx` die ooit producten uit
batchnamen maakte, keek alleen of `producten` leeg was. Maar `producten` is
óók leeg zolang de server nog niet heeft geantwoord, en de localStorage-cache
kan voor de ene sleutel wél gevuld zijn (batches) en voor de andere níét
(producten — bijvoorbeeld een volle cache of een nieuw apparaat). De migratie
zag dan gecachte batches naast een lege productenlijst, maakte nieuwe
producten met id 1, 2, 3 … uit de batchnamen en schreef die over de echte
producten heen. Alle afvullingen, artikelen en batches wezen daarna naar
product-id's die niet meer bestonden: elke productkaart toonde nul voorraad
en de bieren waarvan het product tijdens de migratie was omgedoopt
waren nergens meer te vinden. De voorraadberekening zelf
(`voorraadPerLocatie`, 1.12.50–1.12.52) rekent goed — de backup van 19
september laat 53 flesjes over vier afvullingen zien, precies afgevuld min
uitgeleverd min afgeboekt.

**Fix.** De migratie wacht tot `producten`, `product_artikelen`,
`afvullingen`, `batches` en `artikelen` écht van de server zijn geladen
(`_fetchedKeys`, zoals de andere migraties) en draait nooit zolang er ook maar
één afvulling, artikel of batch naar een product verwijst. Geen time-out die
haar toch start: liever nooit dan verkeerd.

**Herstel.** De originele producten staan nog in de dagelijkse serverbackup.
Instellingen → App → Automatische back-ups heeft daarom nu *Eén gegevenssoort
terugzetten*: kies de backup van vóór 18 september en de sleutel `producten`.
Alleen die sleutel wordt vervangen; bestellingen, facturen en metingen van
daarna blijven staan. Nieuw endpoint `POST /api/backups/restore` (beheer-only,
geweigerd voor append-only registraties en credentials, met audit-regel
`backup_restore`), met pytest-dekking.

---

## [1.12.58] — 2026-09-18

### De titel bovenin is de weg terug naar het dashboard

- **Bureau:** de naam van de werkruimte links van de tabs is op een pagina
  een knop naar het dashboard van die werkruimte; op het dashboard zelf
  gewone tekst. **Telefoon:** hetzelfde voor de titel in de kopbalk.
- De badge op een tab (open bestellingen) stond tegen de bovenrand van de
  balk; hij staat nu binnen de tab.

---

## [1.12.57] — 2026-09-18

### Statusbalk van de home-screen-app: geen lichte band meer boven het menu

De strook achter de klok bleef licht, welk thema er ook stond, ook na de
fix van 1.12.54. De oorzaak zit in iOS 26: bij
`apple-mobile-web-app-status-bar-style=black-translucent` (webview onder de
statusbalk door) legt het systeem sinds die versie een "Liquid Glass"-waas
óver die strook, bóven de webview. Wat de app daar ook tekent, het blijft een
lichte band; `env(safe-area-inset-top)` zegt er niets over en er is geen
CSS-schakelaar voor.

- **De stijl is geschrapt** (`index.html` en de loginpagina in `server.py`).
  Met de standaardstijl staat de webview ónder een ondoorzichtige statusbalk,
  die de kleur van de `theme-color` en van de kop overneemt: de themakleur
  van het menu. `viewport-fit=cover` blijft, voor de inset onderin.
- **Opnieuw toevoegen aan het beginscherm.** iOS leest deze meta bij het
  toevoegen; een al geïnstalleerde app houdt de oude stijl tot je hem
  verwijdert en opnieuw toevoegt.

---

## [1.12.56] — 2026-09-18

### Nieuwe schil: rail op het bureau, onderbalk op de telefoon

De drie gestapelde, horizontaal scrollende balken zijn vervangen door één
schil met één omslagpunt (768 px). Het hoofdmenu zijn de werkruimtes, het
tweede menu de pagina's van de gekozen werkruimte.

- **Bureau:** een rail van 84 px links (Productie · Verkoop · Admin, onderaan
  Instellingen en de verbindingsstip) en de pagina's als tabs in een witte
  bovenbalk. Groepen (Gereedschap) blijven een uitklapmenu.
- **Telefoon:** een onderbalk met vijf vaste vakjes — Productie · Verkoop ·
  **Meten** (verhoogde knop, opent de meting op de brouwzaal) · Admin · Meer —
  en de pagina's als chips onder de kopbalk. De kopbalk zegt waar je bent;
  op een subscherm (Instellingen, batch als eigen pagina) een terugknop. De
  attentie-badge staat als stip op het vakje.
- **Meer** (`src/pages/MeerPage.tsx`): wie je bent en je rol, de verbinding,
  Instellingen en op de directe poort Uitloggen.
- **Hash-routing** (`src/utils/route.ts`): werkruimte, pagina en geopende
  batch staan in de URL (`#/productie/batchflow/12`). De terugknop van het
  toestel sluit het scherm in plaats van de app, een herlaad landt waar je
  was, een tank of batch is als link te delen.
- **Safe-area en toetsenbord:** `--kopbalk`/`--onderbalk` (incl. de insets
  van een home-screen-app) en `--kb-inset`; bij een open toetsenbord
  verdwijnt de onderbalk (`components/ui/toetsenbord.ts`). Een pagina die
  horizontaal overloopt kan de vaste balken niet meer uit beeld duwen.
- **Themacontrast** (`src/utils/kleurContrast.ts`): `--t-accent-text` en
  `--t-accent-edge` worden berekend tot het accent als tekst 4,5:1 en als
  rand 3:1 haalt op wit, de pagina-achtergrond en de themakaart. Een thema
  dat het al haalt verandert niet.
- **Primitieven voor de volgende ronde:** `UndoBar` + `useUndo()` (een
  terugweg van vijf seconden in plaats van `confirm()`, planner in
  `src/utils/undo.ts`), `BevestigKnop` (bevestiging ín de knop), `LegeStaat`,
  `FoutKaart` + `LaadFout` ("Kon niet laden, opnieuw proberen" als de eerste
  lading mislukt). Tapdoelen: `min-h-tap` (44 px) op knoppen, inputs en
  zoekvelden onder 640 px; het ⋯-menu van rijen 40 px.
- Tests: `route`, `kleurContrast` (alle zeven thema's), `undo`.

---

## [1.12.55] — 2026-09-18

### Emoji's vervangen door lijn-iconen

Alle pictogram-emoji's in de app (📦 📎 📋 🖨 🚚 🏠 …, zo'n 250 plekken plus
65 vertaalstrings per taal) zijn weg. Emoji's tekenen op elke telefoon anders,
kleuren niet mee met het thema en zijn het duidelijkste "gegenereerd"-signaal
in een scherm.

- **`<Icon n="…">`** (`src/components/ui/Icon.tsx`): één set monochrome
  lijn-iconen op 1em in de tekstkleur, voor knoppen, logboektypen, de tabbladen
  van Instellingen, bijlagen en de lege staten. Nieuw icoon = één pad-string.
- **Vertaalstrings zonder emoji.** Koppen en knopteksten zijn nu gewoon tekst
  (*Hygiëne*, *Archiveren*, *Bekijken*); het icoon staat, waar dat iets
  toevoegt, in de component ervoor. Zuiver typografische tekens (✓ ✕ ✎ ✉ ⚠)
  blijven; de emoji-varianten ⚠️ ✏️ ℹ️ zijn naar hun tekstvorm gezet.
- **Taalkeuze** toont NL / EN / DE / FR / ES als kort label in plaats van
  vlaggen; wachtstanden tonen de tekst *Bezig…* zonder zandloper.

---

## [1.12.54] — 2026-09-18

### Statusbalk van de iPhone-home-screen-app kleurt weer mee

Als opgeslagen app op het beginscherm bleef de strook achter de klok crème,
welk thema er ook actief was. Sinds iOS 26 leest Safari voor die strook niet
meer de `theme-color`-meta, maar bemonstert hij de html-/body-achtergrond van
de **eerste weergave** — en die stond statisch op de amber-standaard, omdat de
app het thema pas na het laden via JS zet. Wat iOS daarna nog wijzigt, neemt
het niet meer over.

- **De server zet het opgeslagen thema al in de HTML.** `index.html` heeft een
  lege `<style id="thema-init">`; server.py vult die bij het serveren met de
  `--t-*`-kleuren en de html-/body-achtergrond van het actieve `nav_theme`
  (in home-screen-modus donker, zoals de headerbalk) en werkt de
  `theme-color`-meta mee bij. Per thema één gecachte variant met eigen ETag,
  dus een themawissel wordt niet door een oude cache-hit weggedrukt.
- App.tsx zet in home-screen-modus nu ook de body-achtergrond donker (iOS
  bemonstert html óf body); de root-div houdt de lichte pagina-achtergrond.
- Een pytest bewaakt dat de thematabel in server.py gelijk blijft aan
  `NAV_THEMES` in constants.ts.

Een themawissel kleurt de statusbalk pas bij de eerstvolgende start van de
home-screen-app; dat is een beperking van iOS.

### Nieuw kleurenthema: Zand

Een zevende, zacht thema naast de zes verzadigde: donker taupe in de balk,
een gedempt leerbruin als accent (contrast 5,5:1 op wit) en een linnenachtige
achtergrond. Bewust laag verzadigd en zonder steile gradient. De staaltjes in
de instellingen komen voortaan rechtstreeks uit `NAV_THEMES`, zodat een thema
maar op één plek in de app gedefinieerd staat.

---

## [1.12.53] — 2026-09-18

### Twee bieren met dezelfde SKU telden elkaars bestellingen

Wheatstone liet *In bestellingen: 2×* zien voor bier dat nog niet te koop was.
De oorzaak zat niet in de voorraad maar in het artikelnummer: zowel Witspace
als Wheatstone had `WSFL033` gekregen (allebei "WS"), en de open bestelling van
2× Witspace matchte daardoor op beide producten.

De SKU is de enige harde verwijzing van een orderregel — en van de webshop —
naar wát er verkocht is: de afvulling bevriest hem, de picking zoekt erop, de
voorraadpush stuurt hem mee. Twee artikelen met dezelfde SKU maken die
verwijzing dubbelzinnig. Daarom nu:

- **Het artikelformulier weigert een SKU die al bezet is.** Het veld kleurt
  rood, noemt bij welk bier (of welk merch-artikel) de SKU al hoort en biedt
  met één klik een vrije variant aan (`WSFL033-1`). Opslaan kan pas als hij
  vrij is.
- **Bestaande dubbelen worden zichtbaar** met een rode badge *dubbel* achter
  het artikelnummer in de artikelenlijst, met in de tooltip het andere bier.
- **Zolang een dubbele SKU er tóch is, beslist de biernaam van de orderregel**
  bij welk bier de reservering telt (`utils/sku.ts`). Dezelfde
  ambiguïteitsregel geldt nu ook voor de picking (`orderProductId`), de
  voorraadpush naar WooCommerce en de kassavoorraad — die kozen eerder simpelweg
  het eerste artikel met die SKU.

Nieuwe pure module `src/utils/sku.ts` met testdekking; `gereserveerdVoorArtikel`
kreeg een optioneel referentie-argument (zonder dat argument is het gedrag
ongewijzigd).

---

## [1.12.52] — 2026-09-18

### Een afboeking legt nu vast wáár het bier lag

De structurele oplossing voor de negatieve AGP-standen. `Afboeking` heeft een
nieuw veld `bron_locatie_id`, en de afboekmodal vraagt er expliciet naar:
*Waar lag het bier?*, met per locatie de beschikbare voorraad erbij. Standaard
staat hij op de AGP zolang daar voorraad ligt, anders op de locatie met de
meeste — in het normale geval hoef je dus niets te kiezen.

Dat veld stuurt twee dingen die bij elkaar horen:

- **Voorraad.** Het aantal gaat af van díe locatie. Tot nu toe ging elke
  afboeking van de AGP af, die daardoor door nul zakte terwijl een andere
  locatie bier bleef tonen dat allang weg was.
- **Accijns.** De heffing ontstaat zodra het bier de schorsingsregeling
  verlaat. Uit de AGP is een vermissing dus accijnsplichtig; lag het al
  daarbuiten, dan is de accijns bij de uitslag al geboekt en wordt hij hier
  **niet** nog eens berekend. Dat voorkomt dat dezelfde flesjes twee keer
  belast worden. De modal zegt bij een vermissing welke van de twee geldt.

De periode-lock op een gesloten accijnsmaand geldt voortaan alleen wanneer er
werkelijk een boeking ontstaat — een afboeking buiten de AGP raakt de aangifte
niet en wordt dus niet meer geblokkeerd. De hoeveelheid wordt getoetst op de
gekozen locatie in plaats van op het totaal.

**Bestaande gegevens veranderen niet.** Een afboeking zonder locatie geldt als
AGP, precies zoals de app hem tot nu toe behandelde: dezelfde accijns, dezelfde
voorraadaftrek. Alleen voor zulke oude records blijft de doorschuif uit
v1.12.51 als vangnet bestaan. De inventarisatie telt bewust locatieloos — een
geteld tekort is daar een AGP-discrepantie — en blijft dus accijnsplichtig.

Meegenomen: twee hardcoded Nederlandse foutmeldingen in de vernietigingsflow
gaan nu via de al bestaande `verlies_vern_err_*`-sleutels.

---

## [1.12.51] — 2026-09-18

### Opgelost: afgeboekt bier bleef op een andere locatie staan

Een afboeking legt niet vast wáár het bier stond toen het brak of vermist
raakte — `Afboeking` heeft geen locatieveld — en ging daarom altijd van de
AGP af. Stond dat bier op een andere locatie, dan zakte de AGP door nul
terwijl die andere locatie flesjes bleef tonen die er allang niet meer waren.
De app telde in totaal dan méér dan er ooit is afgevuld.

Uit een echte voorraadverloop-export over Q3 2026:

| Bier | AGP-begin | Uitgeslagen | Afgeboekt | AGP-eind |
|---|---|---|---|---|
| Sterrenbier Berken Blond | 45 | 44 | 4 | **−3** |
| Tripel A | 84 | 84 | 1 | **−1** |

Bij Sterrenbier waren precies die 3 vermiste flesjes naar de bijkeuken
verplaatst. De afboeking ging van de (lege) AGP af, dus bleef de bijkeuken 3
tonen en klopte de optelling niet meer met de boeken.

Een afboeking die niet op de AGP past schuift nu door naar de locaties waar de
voorraad wél staat. De AGP-stand zelf verandert daar niet door — alleen de
andere locaties — dus de accijnsberekening en de uitslagcontrole in
`utils/agp.ts` rekenen ongewijzigd. De optelling over alle locaties sluit weer
aan op afgevuld − uitgeleverd − afgeboekt.

`voorraadPerLocatieRaw` schuift bewust niet door: die blijft de ongefilterde
standen tonen voor de negatieve-voorraadsignalering.

---

## [1.12.50] — 2026-09-18

### Opgelost: fysieke voorraad kon te hoog uitvallen

`voorraadPerLocatie` verwerkte de bewegingen van een afvulling **per soort**:
eerst álle verplaatsingen, dan de uitleveringen, dan de afboekingen — en pas
binnen de verplaatsingen op datum. Daardoor kon een verplaatsing van ná een
uitlevering putten uit voorraad die toen allang weg was. De verplaatsing lukte
dan volledig, de uitlevering liep tegen de cap aan, en het verschil bleef als
voorraad op de bestemming staan die daar nooit heeft gelegen — precies de
phantom voorraad die die cap moet voorkomen.

Voorbeeld: 10 afgevuld, op 5 januari gaan er 8 de deur uit, op 10 januari
worden er 5 verplaatst. Er liggen er dan nog 2, dus er kunnen er 2 mee. De app
rekende 5 op de opslag en dus 5 in voorraad in plaats van 2.

Alle drie de soorten bewegingen gaan nu door één chronologische stroom
(`bouwVoorraadBewegingen`). Bij een gelijke datum blijft de oude volgorde
gelden (verplaatsing → uitlevering → afboeking), dus bestaande gegevens
schuiven niet zomaar op. `voorraadPerLocatieRaw` gebruikt dezelfde bouwsteen;
die kapt niet, dus daar verandert de uitkomst niet — de twee lezen hun invoer
nu wel gegarandeerd hetzelfde.

---

## [1.12.49] — 2026-09-18

### Teruggedraaid: de gekleurde strook achter de statusbalk

De strook die in 1.12.47 achter de statusbalk werd getekend is weer weg. Hij
deed twee dingen verkeerd:

- **In Home Assistant maakte hij de header stuk.** Het ingress-iframe erft de
  safe-area-inset van de webview, maar staat zelf al ónder de statusbalk. Het
  laagje tekende daardoor een losse gekleurde band bóven de navigatiebalk in
  plaats van erachter.
- **In Safari haalde hij niets uit.** De statusbalk en de adresbalk horen bij
  het omsluitende document — dat van Home Assistant — en niet bij dit iframe.
  Alleen de `theme-color` van het bovenste document telt daar, en die is van HA.

Als geïnstalleerde webapp op de directe-toegangspoort werkt het al: daar is
`IS_STANDALONE` waar en vult de `<html>`-achtergrond die strook met de
themakleur. Via HA is dit een HA-instelling, niet iets wat de addon kan zetten.

---

## [1.12.48] — 2026-09-18

### Opgelost: de artikelmarge liet een fust meebetalen aan de flesjes

De kostprijs per stuk op de productenpagina werd berekend als *kostprijs per
liter × inhoud van de verpakking*. In die prijs per liter zit de verpakking van
**alle** verpakkingstypen van de batch, uitgesmeerd over het volume — en juist
verpakking is de enige kostenpost die niet met het volume meeschaalt.

Een brouwsel van 47 flesjes van 0,3 L plus één fust van 20 L belastte dat fust
daardoor met een deel van het glas, de kroonkurken en de etiketten van die
flesjes, terwijl de flesjes zelf te goedkoop uitkwamen. Bij €0,30 verpakking per
flesje en €3 per fust scheelt dat aan beide kanten zo'n 11 tot 13 procent — en
omdat de fout de ene kant op werkt voor grote verpakkingen en de andere kant op
voor kleine, waren artikelmarges onderling niet te vergelijken.

De kostprijs van een verpakte eenheid is nu wat hij hoort te zijn: bier,
utilities en accijns per liter over de inhoud, plus de échte prijs van díe
verpakking. Dat is dezelfde opbouw die `receptKostprijs.ts` al gebruikte.
`berekenBatchKostprijs` en `berekenProductKostprijs` geven daarvoor twee nieuwe
velden terug (`verpakking_kosten` en `kostprijs_per_liter_excl_verpakking`);
`kostprijs_per_liter` zelf is ongewijzigd, dus de W&V, de COGS en de
batchkostprijs rekenen precies als voorheen. Zijn de verpakkingskosten
onbekend, dan valt de berekening terug op het oude gedrag.

De live marge-inschatting in het artikelformulier en de marge bij een opgeslagen
artikel delen nu één helper, zodat ze niet meer uit elkaar kunnen lopen.

---

## [1.12.47] — 2026-09-18

### Opgelost: COGS telde elke uitlevering een factor `aantal` te hoog

De kaart *Marge op werkelijke kostprijs* liet absurde uitkomsten zien
(−975% bij een van de brouwerijen). De oorzaak zat in `berekenCogs`:

`Uitlevering.inhoud_liter` is bij de bestellingen- en kassaflow het
**regeltotaal** (`aantal × inhoud`), maar de COGS-berekening las dat veld als
de inhoud per stuk en vermenigvuldigde het nóg een keer met `aantal`. Een
regel van 24 flesjes van 33 cl telde daardoor als 24 × 7,92 = 190 L in plaats
van 7,92 L. De fout schaalt met de regelgrootte, dus hoe groter de order, hoe
verder de kostprijs ernaast zat.

De volgorde is nu: `inhoud_per_eenheid` (dat veld is altijd per stuk en wordt
door beide flows meegeschreven) → de gekoppelde afvulling → en pas als die
beide ontbreken het oude `inhoud_liter`. Oudere records blijven zo precies
hetzelfde gewaardeerd.

De bestaande test ving dit niet: zijn fixtures gebruikten `inhoud_liter` als
inhoud per stuk — een conventie die de app zelf nergens wegschrijft. Er is een
regressietest bij gekomen die een uitlevering opvoert zoals de app hem
werkelijk opslaat (mét beide velden), en het veld is in `types/index.ts`
gedocumenteerd zodat de dubbele betekenis niemand meer verrast.

### Statusbalk kleurt mee op de telefoon

Boven het menu stond een lichte rand achter de klok en de batterij-indicator.
De `<html>`-achtergrond kleurde alleen mee in home-screen-modus; in de
HA-companion-app is `IS_STANDALONE` onwaar en bleef die strook dus de
app-achtergrond houden, onder een donkere menubalk.

Er ligt nu een laagje over `env(safe-area-inset-top)` met exact dezelfde
gradient als de navigatiebalk. Zonder inset (desktop, browser met adresbalk)
is het nul pixels hoog en verandert er niets; het staat buiten de layout en
vangt geen aanraking.

---

## [1.12.46] — 2026-09-18

### Verrekening is een status geworden, geen bijschrift

Een verkoopfactuur die tegen een alternatieve rekening was weggestreept, kreeg
in de lijst de badge *Betaald* plus de losse regel "↔ Verrekend met &lt;naam&gt; ×".
Die zin herhaalde op elke regel dezelfde rekeningnaam en won op een telefoon
breedte van de klantnaam, die daardoor werd afgekapt.

De statusbadge zegt nu zelf **Verrekend** (paars, de kleur die dit bestand al
voor het kapitaaldagboek gebruikt) met de naam van de rekening in de tooltip.
Dat is preciezer dan *Betaald*: er kwam niets binnen op de bank, de schuld aan
die rekening werd kleiner — precies het onderscheid dat je bij het aflezen van
de lijst wilt zien. Het terugdraaien zat als kruisje op elke regel en staat nu
in het ⋯-menu, waar het thuishoort: het zet de factuur terug op *open*.

De rekeningnaam zelf blijft vindbaar waar hij ertoe doet: het verrekende bedrag
telt mee in het saldo van de alternatieve rekening (Instellingen) en de
audittrail legt per factuur vast tegen welke rekening is weggestreept.

---

## [1.12.45] — 2026-09-17

### UI-opschoning: rustiger, moderner, minder "gegenereerd"

Een beoordeling van de draaiende app (drie werkruimtes, twee thema's, desktop
en mobiel) wees drie patronen aan die het geheel er machinaal uit lieten zien.
Die zijn nu bij de bron aangepakt, in de gedeelde componenten, zodat elk scherm
meeprofiteert.

**Sectiekoppen zijn standaard rustig.** `SectionHeader` gebruikte op élke sectie
dezelfde verzadigde themabalk; de productpagina telde er vijf onder elkaar,
waarvan drie boven een lege sectie. De geverfde balk (`solid`) is nu de
uitzondering voor het onderwerp van de pagina zelf. De gradient-variant
(`.t-hdr`) is vervallen. Het `▶`-tekstpijltje is een echte chevron geworden.

**Rij-acties zitten achter een `⋯`-menu.** Nieuw: `components/ui/RowActions.tsx`.
Elke factuurregel in de boekhouding had zes knoppen (PDF, XML, Mail,
herinnering, herinnering-mailen, Betaald); met de vervallen-lijst erbij stonden
er ruim 35 tegelijk in beeld en waren de bedragen niet meer te lezen. Nu is één
actie zichtbaar en zit de rest in het menu.

**Geen uppercase micro-labels meer.** 268 labels stonden in `uppercase
tracking-wide`. Dat is nu zinsvorm; klein-kapitaal blijft voorbehouden aan
badges. `StatCard`, `Inp` en `Sel` kregen een leesbaarder labelschaal.

### Verder opgeruimd

- **Dubbele weergave weg in de boekhouding.** De vervallen facturen stonden als
  volledige lijst mét acties bóven dezelfde tabel; nu is het één signaalbalk met
  een filterknop. De drie totaalkaarten boven de tabel herhaalden letterlijk de
  tabelvoet en zijn vervallen.
- **Kleur betekent weer iets.** 107 hardcoded `amber`-klassen weg: een
  waarschuwingspaneel werd `orange` (semantiek), themakleur werd `t-accent-text`
  / `t-border` (nieuwe klassen in `index.css`), en een rij-in-bewerking of een
  sleepdoel werd `t-panel` — dat is een selectie, geen waarschuwing. BTW-bedragen
  in de tabellen zijn niet langer blauw. De BTW-periodes *Openstaand* en
  *Ingediend* hadden bijna dezelfde tint en zijn weer te onderscheiden
  (oranje = actie nodig, blauw = wacht op betaling).
- **Lege staten met een knop in plaats van uitleg.** "Klik op Bewerken om ze bij
  de productgegevens toe te voegen" is een lege staat met de knop er direct in
  geworden. Een productstatrij van vijf nullen en een lege receptensectie worden
  niet meer getoond.
- **Ingrediënten opent het eerste ingrediënt** op een breed scherm, net als de
  productenpagina — de rechterhelft stond leeg.
- **Rapporten-hub compacter:** de kaart is zelf de knop (de losse
  "Bekijken"-knop verdween), de intro-alinea is weg en de tab in Boekhouding
  heet nu *Financieel*, zodat hij niet meer dezelfde naam draagt als het
  navigatie-item één niveau hoger.
- **Mobiele navigatie past.** De werkruimtekiezer scrollde half uit beeld;
  rij 1 scrollt niet meer, knoppen en logo zijn op smal scherm compacter.

### Opgelost

- `t()` gaf bij een missende sleutel de sleutelnaam terug — truthy, dus
  `t(\`orders_status_${s}\`) || s` viel nooit terug en zette een rauwe
  `orders_status_…` in beeld. `t()` heeft nu een tweede argument
  (`t(key, fallback)`); de tien dode fallbacks zijn omgezet.
- `document.documentElement.lang` bleef altijd `nl`, ook in de vier andere
  talen. `setLang` werkt hem nu bij.
- ~28 hardcoded Nederlandse teksten gingen niet door `t()` en bleven dus
  Nederlands in EN/DE/FR/ES — onder meer de afrondbevestiging van een
  bestelling, de accijnsimpact bij inventarisatie en de hele
  vernietigingsprocedure (die de bestaande `verlies_vern_*`-sleutels naast zich
  neer legde). 24 nieuwe sleutels, in alle vijf de talen.
- Een verdwaalde NUL-byte in `ReceptKostprijs.tsx` stond in de stringvergelijking
  van het recept-id (`|| '\0'` in plaats van `|| ''`) en maakte het bestand
  onleesbaar voor ripgrep.

---

## [1.12.44] — 2026-09-17

### Brouwzaal, bierkleur en beslissingen — het ontwerpvoorstel doorgevoerd

De Impeccable-audit (Nielsen 25/40, audit 10/20, 1 P0 en 11 P1) en de drie
goedgekeurde ontwerprichtingen zijn in de code gezet.

**Brouwzaal: de tankkaart is de app**

- Het Productie-dashboard heet nu de brouwzaal. Elke tankkaart draagt de drie
  meetwaarden die op de vloer tellen (SG, temperatuur, pH) in 24 px, de
  gistingsvoortgang, de bierkleur en de acties van die fase: *Meting*,
  *Taken (n)* en *Volgende fase*.
- De batchpagina opent als paneel ónder de kaarten (BatchFlowPage in
  `embedded`-modus, "Sluiten" i.p.v. "← Alle batches"). Als eigen pagina keert
  hij terug naar de brouwzaal.
- Nieuw blok *Buiten de tanks*: geplande batches (*Brouwdag starten*),
  lopende brouwdagen en afgevulde batches (*Afronden*) — met kleurstip, taken
  en één knop per rij. Gesloten batches zijn een archieflink.
- Lege tanks hebben naast *Reiniging vastleggen* nu *Batch inplannen*.
- Het nav-item *Batches* heet *Planning*: nieuwe batch, open batchtaken, de
  tijdlijn (standaard open) en het archief. De uitlegbanner en de dubbele
  kaartenwand zijn weg.

**Nu actief in plaats van meldingsbalken**

- De vijf gestapelde sticky balken (die de navigatie afdekten, z-50 boven
  z-40) zijn vervangen door één regel *Nu actief* onder de nav: een chip per
  lopende batch. Ambient (brouwdag bezig, carbonisatie loopt) is neutraal en
  niet weg te klikken — één tik naar de batch. Actiegericht (gistingsstap
  gereed, CO₂-doel bereikt, tankalarm, nieuwe webshoporders) krijgt accent,
  een knop en een ×. De nav is weer het enige sticky element.

**Het bier kleurt zichzelf**

- `utils/bierKleur.ts`: één EBC→kleur-tabel (uit de tank-SVG getrokken) met
  `productEbc`/`batchEbc` (eigen veld → product → recept) en `tekstKleurOp`.
- `<BierKleur>`-stip in de productlijst en -kop, op de kassategels, in de
  orderregels en pickkaarten, op de tankkaarten en in *Buiten de tanks*.
  Statuschips blijven semantisch; het thema kleurt alleen de chrome.
- Kassa: uitverkochte tegels staan standaard achter *Toon uitverkocht (n)*.

**Administratie: beslissen en rapporteren zijn twee ingangen**

- `utils/beslissingen.ts` (+ test): één beslissing per rij met urgentie
  (*te laat*, *klopt niet*, *wacht op jou*, *deadline*), bedrag, context en de
  actie ernaast — uit dezelfde selecties als de attentie-badge, geen eigen
  sommetjes. Het dashboard toont die lijst, "verder vraagt niets om een
  besluit", de maandcijfers en de acties; de vier dubbele kaarten en de
  serverstatus (staat onder Instellingen › App) zijn weg.
- Nieuwe pagina *Rapporten* (nav Administratie): W&V, Balans, Journaal,
  Ouderdom, Omzet per categorie, Transacties, BTW-invulhulp, AGP,
  Voorraadverloop, Inventarisatie en de HACCP-inspectie-export, elk met één
  zin en *Bekijken*. Deep-link naar een rapport-subtab via `initialRapportTab`.
  Voorraadverloop staat daaronder i.p.v. in de nav.

**Toegankelijkheid en contrast (audit P0/P1)**

- `SectionHeader` en `StatCard` zijn echte knoppen (`aria-expanded`),
  `Inp`/`Sel` koppelen label en veld (`useId`), `SearchInput` heeft een
  `aria-label`, `Modal` is een dialoog (`role="dialog"`, Escape, focus-trap,
  focus terug, benoemde ×), `Btn` heeft een zichtbare focusring en grotere
  tap-doelen op mobiel, `SyncDot` een leesbare status.
- Contrast op tokenniveau: amber `#b45309` en groen `#15803d` voor knop en
  accent (5,0:1); `AttentieBadge` en tellers orange-700; placeholders
  gray-500; hardcoded amber-plekken naar het thema.
- Mobiel: `maximum-scale` weg (pinch-zoom op Android), 16 px invoervelden
  tegen de iOS-autozoom, `prefers-reduced-motion`, en de horizontale overflow
  op Ingrediënten, Productdetail, Bestellingen, Kassa en de vervallen-
  facturenkaart is verholpen.

**Kopij en kleine fixes**

- Rauwe vertaalsleutel bij de waterbron (HACCP › Registers), "Nog geen
  producten" naast vijf producten → "Kies een product" (+ eerste product
  automatisch open op desktop), meervouden (1 batch/1 regel/1 aankoop),
  *Markeer als ingediend*, BTW-hint naar *Financieel*, trace-labels in het
  Nederlands, dubbel loep-icoon uit de zoekvelden, *Uitgevoerd*-knop per
  schoonmaaktaak, Instellingen opent op *Brouwerij*.

**Server**

- `index.html` krijgt een sterke ETag (304 bij `If-None-Match`), wordt gzip
  geserveerd bij `Accept-Encoding: gzip` (6,6 MB → 1,75 MB) en per mtime
  gecachet; stdlib-only, met pytest.

## [1.12.43] — 2026-09-17

### Batch verwijderen met bier in de tank zet de tank op Vuil

Werd een batch verwijderd terwijl hij nog aan het vergisten of conditioneren
was, dan bleef zijn tank stilzwijgend op *Ontsmet* en "vrij" staan — terwijl
er net bier uit kwam. Een volgende batch kon er zo zonder reiniging in
(HACCP-fout). Bij de overgang naar Afgevuld/Gesloten en bij een
tankverplaatsing ging de tank wél automatisch op Vuil; verwijderen was het
gat.

- **Verwijderen = vertrek uit de tank.** Het verwijderen van een batch in
  Vergisten/Conditioneren zet de tank op *Vuil*, met dezelfde automatische
  regel in het reinigingslog (`automatisch_leeg`) als bij afvullen of
  verplaatsen.
- **Alleen als er bier in zat.** Een batch in Gepland of Brouwen heeft zijn
  tank alleen gereserveerd (nog leeg, zie 1.12.41) — die verwijderen laat de
  tank met rust. Afgevuld/Gesloten heeft de tank al verlaten en die is toen al
  op Vuil gezet.
- Nieuwe pure helper `markTankVuilBijVerwijderen` in `utils/calculations.ts`
  (bouwt op `isTankBezetStatus` en `markTankVuilBijVertrek`), met tests — ook
  voor `markTankVuilBijVertrek` zelf, dat nog geen test had.

---

## [1.12.42] — 2026-09-17

### Oude Batches-pagina verwijderd, BÈTA-label van de batch-flow af

- De **oude Batches-pagina** is uit de productie-navigatie én uit de code
  gehaald (`src/pages/BatchesPage.tsx`, ruim 4.000 regels). De batch-flow is
  al maanden de enige werkwijze; de oude pagina had een vrije statusdropdown
  zonder validatie en een afvulregistratie die de CCP-blokkades omzeilde
  (verbeterplan 2, bevinding W1). De knop *Open op oude batches-pagina* in de
  batch-flow is mee verdwenen.
- De batch-flow heet niet langer bèta: het **BÈTA-label** op het overzicht en
  op de batchkop is weg.
- Legacy CCP-metingen (`haccp_ccp_metingen`, van vóór opschoning v4) waren
  alleen nog op de oude pagina te zien; de data blijft in de database en de
  Excel-backup, maar is nergens meer zichtbaar.

---

## [1.12.41] — 2026-09-17

### Tank pas bezet als het wort erin gaat — reinigen kan tijdens het brouwen

Zodra een batch op Brouwen stond, gold zijn tank als bezet: hij verdween van
de vrije tanks op het Productie-dashboard en daarmee ook de knop om een
reiniging vast te leggen. Terwijl je juist tíjdens het brouwen de gisttank
reinigt en ontsmet — het wort gaat er pas na het koelen in.

- **Gereserveerd versus bezet.** Bij Gepland en Brouwen is de toegewezen tank
  alleen gereserveerd: hij staat bij de vrije tanks, met de batch en de
  brouwdag erbij, en de reiniging is gewoon vast te leggen. Bezet is hij pas
  bij Vergisten en Conditioneren.
- **De claim valt bij de stap naar Vergisten.** Zit er al een andere batch in
  de tank, dan blokkeert de app (ook op de Batches-pagina, waar dit nog niet
  gecontroleerd werd); is de tank niet aantoonbaar ontsmet, dan vraagt hij om
  bevestiging — ook als er nog nooit een status voor de tank is vastgelegd.
- **Brouwdagfase: stap "Gisttank gereed".** Bovenaan de brouwdag staat de
  gekozen tank met zijn reinigingsstatus, de laatste reiniging en de knop
  *Reiniging vastleggen*; het vinkje staat pas op groen als de tank ontsmet
  is. De tankkeuzes (planning, brouwdag, koelstap, verplaatsen) laten zien
  welke tank bezet is (niet kiesbaar) of door wie hij gereserveerd is.
- Een gereserveerde tank die je vóór de brouwdag omwisselt (batchformulier)
  wordt niet meer ten onrechte op Vuil gezet — daar heeft nooit bier in
  gezeten.
- De planning-tijdlijn toont een batch in Brouwen weer op zijn tankrij; die
  viel weg zodra de brouwdag begon.

---

## [1.12.40] — 2026-09-15

### Batch-flow: een foute meting kun je weer verwijderen

Bij Vergisten en Conditioneren stond het metingenlog onder de grafiek
standaard dichtgeklapt, en de verwijderknop erin was een lichtgrijs kruisje
dat pas bij hoveren rood werd — op een telefoon dus onvindbaar. Een verkeerd
ingevoerde SG-, pH- of temperatuurmeting leek daardoor niet meer weg te
kunnen.

- Het metingenlog staat in de batch-flow nu standaard open en klapt na het
  toevoegen van een meting altijd open, zodat je de nieuwe regel meteen ziet.
- Elke handmatige meting heeft een duidelijke rode verwijderknop (dezelfde
  als bij het koellog en de wateradditie), ook op de Batches-pagina.
- De FG-regel blijft zoals hij was: die volgt het FG-veld en verwijder je
  daar.

---

## [1.12.39] — 2026-09-14

### Administratie: badge telt alles wat achterstallig is, dashboard toont het

Het getal op de werkruimte-knop Administratie telde alleen openstaande
BTW-periodes. Het telt nu ook:

- **Vervallen verkoopfacturen** — open én voorbij de betalingstermijn van de
  klantkaart (anders die van de brouwerij, anders 14 dagen). Klik → Boekhouding
  → Verkoop, de rode lijst bovenaan.
- **Openstaande accijnsaangiftes** — elke afgelopen maand met uitslagen waarvan
  de aangifte nog niet is ingediend of betaald, niet meer alleen de vorige
  kalendermaand (zelfde venster als de BTW: huidig + vorig jaar). Klik →
  Boekhouding → Accijns.
- **Achterstallige inkoopfacturen** — onbetaald en ouder dan 30 dagen (vaste
  vuistregel; inkoopfacturen kennen in de app geen betalingstermijn). Klik →
  Boekhouding → Inkoop.

Het Administratie-dashboard opent nu met dezelfde lijst als de badge
("Vraagt om aandacht", of "Niets vraagt om aandacht"), met daaronder per punt
een kaart: de vervallen verkoopfacturen met dagen te laat en bedrag, de
BTW-periode, de accijnsmaand (met het aantal open maanden) en de openstaande
inkoopfacturen met per factuur het aantal dagen open (rood bij achterstallig).
Badge, dashboard en de rode "Vervallen facturen"-lijst op Boekhouding rekenen
allemaal met dezelfde functies in `utils/facturen.ts`, dus ze kunnen niet meer
uiteenlopen.

---

## [1.12.38] — 2026-09-12

### ERP-review ronde 2 vastgelegd (alleen documentatie)

Een nieuwe review van de hele app op logica, veiligheid en werkflow, als vervolg
op het afgeronde ERP-verbeterplan (fasen 0–4). Bevindingen en een gefaseerd
plan (fasen 5–8) staan in `docs/ERP-VERBETERPLAN-2.md`; de afvinklijst met
werkwijze voor volgende sessies in `docs/ERP-STATUS-2.md`. De zwaarste punten:

- Twee test-endpoints (`/api/mail/test`, `/api/woocommerce/test`) vullen de
  `__SECRET__`-sentinel terug en verbinden met een host uit de request — het
  SMTP-wachtwoord en WC-secret zijn zo te exfiltreren.
- De client breekt een atomaire commit bij 409/422/403 op in losse POSTs, wat
  halve transacties oplevert (uitslag zonder accijns, order zonder factuur).
- "Oude batches" omzeilt CCP 1/2/3: vrije statuswissel en afvullen zonder
  afvulsessie, waarna de batch permanent `legacy` is.
- De accijns neemt het maximum van drie grondslagen; sinds 2024 geldt alleen
  hl × %vol, en bier ≤ 0,5 %vol is vrijgesteld.
- De jaarafsluiting bevriest de balans van vandaag onder vorig boekjaar; het
  eigen vermogen is een sluitpost en gereed product staat niet op de balans.
- Geen enkele GET heeft een rolcheck; herpicken dupliceert uitslag en accijns;
  annuleren na picken draait niets terug.

Er is in deze versie geen code gewijzigd. Wel is de CLAUDE.md-claim dat de
Brewfather-sync elke 10 minuten draait gecorrigeerd: hij draait één keer per
mount.

---

## [1.12.37] — 2026-09-12

### Accijns voorberekend bij het recept

De voorcalculatie telde ingrediënten, vaste kosten en verpakking — maar niet de
accijns, terwijl die er voor een tripel van 8,1% ruim 40% bovenop doet. Zonder
dat getal bepaal je je verkoopprijs op een halve kostprijs.

```
PER FLES 33CL
€0,509
bier €0,189 + verpakking €0,32
€0,71 incl. accijns

ACCIJNS  €215,09   €0,608 per liter · €0,201 per Fles 33cL
8,1% vol × €7,51 per hl per volumeprocent. Alleen verschuldigd bij uitslag: over
export en wat onder schorsing blijft betaal je geen accijns.
```

- `receptAccijns` leidt het bedrag af uit het doel-ABV van het recept en het
  Plato-gehalte (uit het begin-SG), tegen het tarief van je eigen
  accijnsinstellingen — inclusief tariefhistorie per jaar, de Plato-grondslag en
  een eigen formule. De app kiest, net als de wet, de hoogste grondslag en zegt
  erbij welke dat is.
- **Accijns zit bewust niet in `totaal`**: het is geen productiekostenpost maar
  een belasting die pas bij uitslag ontstaat — op export en onder schorsing
  betaal je hem niet. De tabel toont daarom eerst de kostprijs, dan de accijns,
  dan het totaal inclusief.
- Gerekend over de liters ná verlies: wat in de tank achterblijft slaat je niet
  uit, dus daar betaal je ook geen accijns over.
- Zonder ABV én zonder Plato blijft de post weg: dan zou alleen het
  minimumtarief overblijven, en dat is een ondergrens, geen voorspelling.

Hiermee is de voorcalculatie eindelijk vergelijkbaar met de batchkostprijs, die
accijns al meetelde.

### Bij het product: kostprijs en accijns uit elkaar, en het gat gedicht

De kostprijs/liter bij een product telde accijns al mee, maar zei dat nergens —
en het recept houdt hem juist apart. Naast elkaar leggen ging dus mis. Twee
ingrepen:

- **De strip zegt nu wat je ziet**: `KOSTPRIJS/L · incl. accijns`. En de
  batchtabel heeft een eigen kolom **Accijns/L**, met de opbouw
  ("Productie €1,37 + accijns €0,61 per liter") in de tooltip van de
  kostprijscel.
- **Afvullingen van vóór v2.4 telden hun accijns als nul.** Die hebben geen
  uitslag én geen bevroren voorcalculatie, waardoor hun kostprijs stil te laag
  uitkwam — en de trendlijn een sprong maakte tussen oude en nieuwe batches.
  `berekenBatchKostprijs` schat die nu alsnog uit ABV/Plato en het tarief van de
  brouwdatum. In de tabel staat zo'n bedrag cursief met een `~` ervoor, en
  onder de tabel waarom.

`berekenBatchKostprijs` geeft daarvoor `accijns`, `totaal_kosten_excl_accijns`,
`kostprijs_per_liter_excl_accijns` en `accijns_bron` terug (`geboekt` →
`voorcalc` → `geschat` → `geen`; bij meerdere verpakkingstypen wint de zwakste).
De schatting is **opt-in via een nieuw, optioneel `accijnsInst`-argument**:
alleen de productpagina geeft dat mee. De W&V en de COGS draaien onveranderd op
werkelijke cijfers — die mogen nooit op een schatting steunen.

---

## [1.12.36] — 2026-09-12

### Eén picklijst voor alle open bestellingen

Nieuwe knop **Picklijst afdrukken** bovenaan de bestellingenlijst (zichtbaar
zodra er iets te picken is, met het aantal orders erbij). De lijst telt de nog
niet gepickte bierregels van alle bestellingen "om te picken" op per bier en
verpakking, zodat je één rondje door de koeling maakt:

- **Pak uit:** batchsuggestie op kortste THT eerst (dezelfde matcher als de
  pickmodal, geblokkeerde afvullingen overgeslagen, een afvulling nooit twee
  keer uitgedeeld) — met een rode melding als de voorraad tekortschiet.
- **Voor bestelling:** de verdeling per order, met markering *privé — niet uit
  AGP* waar dat geldt.
- **Per bestelling:** ordernummer, klant, afhalen (met afhaalmoment) of
  verzenden, aantal regels/stuks en de opmerking van de klant — voor de
  inpaktafel. Afvinkhokjes bij elke regel.

Het registreren van de picks blijft per bestelling via de pickmodal; de lijst
is het papier dat je meeneemt (`verzamelPicklijst` in `utils/picking.ts`, met
tests).

---

## [1.12.35] — 2026-09-12

### Pakbon printen vóór het picken

De knop **Pakbon afdrukken** staat nu ook bij een nieuwe, bevestigde of
half gepickte bestelling. Wat nog niet gepickt is, staat op de bestelde
regel zelf (bier, verpakking, aantal) zonder batch en THT, cursief en met de
aanduiding *nog te picken*; de kop draagt dan de markering **Concept — nog
niet volledig gepickt**. Zo dient de pakbon ook als picklijst in de koeling.
Na het picken print dezelfde knop de definitieve pakbon, zoals voorheen
(`onGepickteRegels` in `utils/picking.ts`, met test).

---

## [1.12.34] — 2026-09-12

### Knop "Bekijk je bestelling": via Mijn account, zonder te gokken naar de slug

De link naar de bestelling wordt nu bij de import per order bepaald. De app
leest daarvoor de pagina-ID's van "Mijn account" en "Afrekenen" en de
endpoint-slugs uit de winkelinstellingen (`settings/advanced`) en bouwt een
link op pagina-ID (`?page_id=8&view-order=3235`): WordPress stuurt die zelf
door naar de mooie URL, welke slug de pagina ook heeft.

- Klant met account: de bestelling in **Mijn account** (na inloggen).
- Gast: de WooCommerce-bedankpagina met de ordersleutel (uit de `payment_url`
  van de order, anders via de afreken-pagina-ID).
- Lukt het lezen van de instellingen niet (API-sleutel zonder beheerrechten),
  dan gaat de import gewoon door en blijft de bedankpagina-route over.
- Bestaande orders krijgen de link bij de eerstvolgende import. Het eigen
  sjabloon in de instellingen blijft voorgaan.

---

## [1.12.33] — 2026-09-12

### Afhaalmoment kiezen of verzetten: een knop in plaats van een kale link

In de bestelbevestiging van een afhaalorder staat de link naar de afhaalpagina
niet meer als kaal adres in de tekst, maar als knop onder de mail: **Kies je
afhaalmoment** zolang de klant nog niets koos, **Verzet je afhaalmoment** als
er al een moment staat. De afspraak-gemist-mail krijgt op dezelfde plek de
knop **Kies een nieuw afhaalmoment**. Bij "in overleg", een bezorgorder of
zonder winkel-URL is er geen knop. In de platte tekstversie staat de link
onder een eigen regel. De knop "Bekijk je bestelling" staat eronder.

---

## [1.12.32] — 2026-09-12

### Knop "Bekijk je bestelling": geen gok meer naar de afrekenpagina

De knop wees standaard naar `/checkout/order-received/…`, maar de afreken-
slug verschilt per winkel (`/afrekenen/` …) en dat gaf een 404. De app leidt
de bedankpagina nu af uit de `payment_url` die WooCommerce bij elke order
meegeeft (zelfde afrekenpagina, endpoint `order-received` in plaats van
`order-pay`), ook bij platte permalinks. Bestaande orders krijgen dat veld
bij de volgende import. Is er geen betaallink en geen eigen sjabloon, dan
komt er géén knop in de mail: liever geen knop dan een 404.

---

## [1.12.31] — 2026-09-12

### Knop "Bekijk je bestelling" in de bestelbevestiging

De bestelbevestiging van een webshoporder krijgt onderaan een knop naar de
bestelpagina van de klant in de webshop; in de platte tekst staat dezelfde
link onder de regel "Bekijk je bestelling online:". Standaard is dat de
WooCommerce-bedankpagina, die de klant zonder inloggen opent met de
ordersleutel. Handmatige orders hebben geen pagina en dus geen knop.

- Nieuwe instelling **Bestelpagina van de klant** bij WooCommerce → Orders
  importeren: leeg = standaard, anders een eigen adres met `{winkel}`, `{id}`
  en `{sleutel}` (voor een winkel met een andere afreken-slug of endpoint).
- De HTML-mailbouwer kent nu naast de Mollie-betaalknop een algemene knop;
  beide gebruiken dezelfde stijl.

---

## [1.12.30] — 2026-09-11

### Afhaalklant niet komen opdagen? Mail hem een nieuwe afspraak

Op een afhaalbestelling waarvan het gekozen afhaalmoment voorbij is terwijl
de order nog openstaat, verschijnt de knop **Mail afspraak gemist**. De mail
noemt het gemiste moment, zegt dat de bestelling gereserveerd blijft en geeft
dezelfde privélink van de afhaalpagina waarmee de klant zelf een nieuw moment
kiest (zonder winkel-URL vraagt de tekst om even contact op te nemen). Het
nieuwe moment komt bij de volgende WooCommerce-import vanzelf op de bestelling.

- Nieuwe mailtemplate **Afspraak-gemist-mail (afhalen)** bij Instellingen →
  E-mailtemplates, met `{afhaalmoment}`, `{afhaalregel}`, `{afhaallink}`,
  `{afhaallocatie}`, `{naam}`, `{nr}`, `{regels}` en `{brouwerij}`.
- In de bestellijst kleurt de afhaalbadge rood zodra het moment verstreken is;
  het orderdetail toont "(verstreken)" en, na verzenden, wanneer de
  afspraak-gemist-mail is gemaild.
- Een onleesbaar afhaalmoment (bijv. maand 13) wordt niet meer stilletjes
  naar een geldige datum doorgerold maar ruw getoond.

---

## [1.12.29] — 2026-09-10

### Bestellingen komen vanzelf binnen — en je hoort het als de app dicht is

Nieuwe instelling bij WooCommerce → Orders importeren: **Automatisch ophalen
(minuten)**, standaard 15, 0 = uit.

- **In de app.** Zolang BrewAdmin open staat, importeert hij elke zoveel
  minuten zelf (dezelfde import als de knop, ook de verversing van betaling en
  afhaalmoment van bekende orders). Een blauwe balk meldt "N nieuwe
  webshopbestelling(en) geïmporteerd", het synchronisatielog krijgt een regel.
  Twee open tabbladen spreken via een lease af wie importeert; komt er toch
  een dubbel binnen, dan wordt die opgeruimd zolang hij nog nieuw is en er
  niets mee gedaan is — nooit een order met picks of factuur. Alleen-lezen
  gebruikers importeren niet.
- **Op de server.** Een achtergrondcontrole kijkt in hetzelfde ritme of er
  webshoporders zijn die hier nog niet staan en stuurt daar één keer een
  HA-melding over (Instellingen → Meldingen: "#3235 Ans Bakker — 12,50 EUR ·
  afhalen"), ook als de app dicht is. De Verkoop-header telt ze als *Nieuwe
  webshopbestellingen*, en zodra je de app opent worden ze meteen
  geïmporteerd. De instellingen tonen de laatste automatische import en de
  laatste servercontrole (met de fout, als die er was).

Voorraad: doordat een webshoporder nu binnen minuten als reservering
meetelt, klopt de voorraadpush naar de winkel beter — zonder import kon een
push de verlaging die WooCommerce zelf al deed weer ongedaan maken.

## [1.12.28] — 2026-09-10

### De webshop weet nu wat je hier met een order doet

Nieuwe instelling bij WooCommerce: **Orderstatus terugschrijven naar
WooCommerce** (standaard uit). Staat hij aan, dan:

- gaat de WooCommerce-order op **Afgerond** zodra je hem hier als verzonden
  markeert (met datum en track & trace als interne ordernotitie) of afrondt —
  een afhaalorder wordt nooit "verzonden" en gaat bij het afronden op Afgerond;
- gaat hij op **Geannuleerd** als je hier annuleert — maar alleen zolang er nog
  geen bier is uitgeslagen. WooCommerce boekt bij een annulering de voorraad
  terug, en dat klopt precies zolang BrewAdmin de order nog als reservering
  telde. Is het bier al uit de voorraad (gepickt met uitlevering, verzonden),
  dan blijft de status in de winkel staan en komt er alleen een interne
  notitie: zo'n order is een terugbetaling, geen annulering, en er mag geen
  bier te koop komen dat er niet meer is.

Op de order zie je een badge *Webshop: Afgerond* (groen) of *Webshop niet
bijgewerkt* (rood, met de fout) en een knop *Opnieuw naar de webshop*. De
order in BrewAdmin wacht nooit op de winkel: de status hier verandert meteen,
het terugschrijven loopt erachteraan.

Let op: WooCommerce mailt de klant zelf een "Voltooide bestelling" zodra een
order op Afgerond gaat. De verzendbevestiging uit BrewAdmin is leidend — zet
die WooCommerce-mail uit (de instellingen herinneren je eraan).

## [1.12.27] — 2026-09-10

### Onder de motorkap: de WooCommerce-orderimport als losse logica

Voorbereiding op het automatisch ophalen van bestellingen. De import die tot
nu toe in de knop op de bestellingenpagina zat, staat nu in
`src/utils/wcOrderImport.ts` (met tests): pagina's ophalen, een order omzetten
naar een bestelling, betaal-/leveringsvelden van bekende orders verversen, het
resultaat in de lijst verwerken (een order die intussen door een ander tabblad
is toegevoegd komt niet dubbel binnen), logboekregels en de melding. De pagina
roept die logica alleen nog aan; gedrag ongewijzigd.

`useStore`'s `refresh()` geeft nu de verse serverstand terug als promise, zodat
een aanroeper er op kan wachten. Bestaande aanroepers merken er niets van.

## [1.12.26] — 2026-09-10

### Afhalen of bezorgen: de bestelbevestiging zegt wat de klant nog moet doen

Een webshopklant kiest in de checkout tussen **afhalen** en **bezorgen**, en
het Craftery-thema laat een afhaalklant daarna zelf een afhaalmoment kiezen op
een privépagina (`?afhaalmoment=<order>&sleutel=<order_key>`). BrewAdmin wist
daar niets van: de bestelbevestiging uit de app zei tegen iedereen "zodra de
bestelling is verzonden, ontvang je de pakbon en factuur".

- **De import leest de levering mee** (`src/utils/levering.ts`, met tests):
  afhalen of verzenden (verzendmethode `local_pickup`/`pickup_location` =
  afhalen), de afhaallocatie, het gekozen afhaalmoment
  (`_craftery_afhaalmoment`, ook "in overleg") en de `order_key`. Net als de
  betaalstatus wordt dit bij elke import ververst — een klant kiest of verzet
  zijn moment meestal pas ná het bestellen.
- **Bestelbevestiging** — nieuwe variabele `{levering}` in de mailtekst (de
  standaardtekst gebruikt hem al):
  - afhalen zonder moment → *kies hier wanneer je langskomt* + de link naar
    de afhaalpagina van de klant;
  - afhalen met moment → het moment ("zaterdag 29 augustus om 13:00", bij
    welke locatie) + de link om te verzetten;
  - "in overleg" → we nemen contact op;
  - bezorgen → *zodra het pakket de deur uit is, krijg je een
    verzendbevestiging*;
  - handmatige order → de oude neutrale regel.
  Losse variabelen `{afhaallink}`, `{afhaalmoment}`, `{afhaallocatie}` en
  `{verzendmethode}` voor wie een eigen tekst schrijft. Kale links in een
  mailtekst zijn nu in elke mailclient klikbaar.
- **Verzendbevestiging zo snel mogelijk.** *Markeer verzonden* opent eerst een
  klein venster: track & trace-link (optioneel) en het vinkje
  *Verzendbevestiging meteen mailen naar …* — standaard aan bij een
  bezorgorder met e-mailadres, uit bij een afhaalorder. Bevestigen zet de
  status op Verzonden en opent direct de mail, met de nieuwe template
  **Verzendbevestiging-mail** (`{verzenddatum}`, `{trackregel}`, `{track}`).
  Later opnieuw mailen kan met de knop *Mail verzendbevestiging*; de order
  toont wanneer de bevestiging is gemaild en de track & trace-link.
- **Zichtbaar op de order**: badge *Afhalen* / *Verzenden* in de lijst en op
  het detail (oranje zolang een afhaalklant zijn moment nog niet koos),
  locatie, afhaalmoment en een link naar de afhaalpagina van de klant.

## [1.12.25] — 2026-09-08

### De meldingen in de header brengen je nu precies waar het over gaat

De ballonnetjes op **Productie / Verkoop / Administratie** lieten bij het
uitklappen wel zien wát er om aandacht vroeg, maar een klik op zo'n regel
sprong alleen naar een pagina. "Lots over de THT-datum" bracht je naar de
ingrediëntenlijst, waar je vervolgens ingrediënt voor ingrediënt moest
openklikken om te vinden wélk lot het was.

Elke melding draagt nu zijn eigen doel (`src/utils/attentie.ts`, met tests) —
pagina én tabblad/filter — en de pagina opent daar meteen op:

- **Lots over de THT-datum / die binnenkort verlopen** → Ingrediënten met een
  nieuw **THT-overzicht** bovenaan: álle verlopen en bijna-verlopen lots in
  één lijst (ingrediënt, lotnummer, hoeveelheid, THT, dagen), met de filters
  *Alle / Verlopen / Binnenkort* al op de aangeklikte melding gezet. Klik op
  een regel opent direct dat lot. Het overzicht staat er altijd zodra er
  THT-waarschuwingen zijn (inklapbaar; de stand wordt onthouden), en de
  THT-regels op het productie-dashboard springen nu naar het lot zelf.
- **Openstaande batchtaken** → Batchflow met het paneel *Openstaande
  batchtaken* open: per batch de nog niet afgevinkte taken, klik = de batch
  op zijn actieve fase.
- **Achterstallige schoonmaaktaken** → HACCP, tabblad *Reiniging*.
- **Bestellingen om te picken** → Bestellingen met het nieuwe filter
  **Te picken** (nieuw/bevestigd én nog niet volledig gepickt — dezelfde
  selectie als de telling).
- **Openstaande BTW-periodes** → Boekhouding, tabblad *BTW-aangifte*.

---

## [1.12.24] — 2026-09-07

### De factuurmail vanaf een webshoporder zegt nu ook dat er al betaald is

Een WooCommerce-order die in de webshop al is afgerekend, leverde bij het
afronden al een factuur met status *betaald*. Maar de knop **Mail factuur** op
de bestellingenpagina stuurde nog altijd de gewone factuurtekst mee: "wij
verzoeken je het bedrag vóór … over te maken". Op de boekhoudpagina ging dat
al goed; de bestellingenpagina had een eigen mailflow die de betaalstatus
negeerde.

Beide pagina's gebruiken nu dezelfde keuze (`src/utils/factuurMail.ts`, met
tests): is de factuur betaald, dan gaat de mail **Factuur-mail (al betaald)**
uit Instellingen → E-mailtemplates, met de betaaldatum en -methode uit
WooCommerce ("Deze factuur is al voldaan op 03-09-2026 via iDEAL; je hoeft
niets meer te doen."). Een openstaande factuur krijgt de gewone tekst met
vervaldatum en IBAN, zoals voorheen.

---

## [1.12.23] — 2026-09-01

### De melding "tegelijk gewijzigd" verschijnt alleen nog als het écht botst

Het versieslot dat verloren werk moet voorkomen, zat op een hele datasleutel.
Wijzigde er iets anders in `batches` — een servertick die het cold-crash-
setpoint verzet, een gistmeting, een tweede tab, je telefoon — dan botste
daarna élke opslag op die sleutel, ook als die een compleet ander record
raakte. Je kreeg een schrikmelding én je invoer was weg.

De app lost zo'n botsing nu eerst zelf op. Bij een conflict haalt hij de verse
serverstand op en legt jouw wijziging daar per record overheen:

- Andere records aan beide kanten? Beide wijzigingen blijven staan, zonder
  melding — er is niets verloren gegaan.
- Hetzelfde record aan beide kanten anders? Daar wint de serverversie, en de
  melding noemt hoeveel regels dat betrof. Je overige wijzigingen blijven wél
  bewaard.
- Eén enkele waarde (thema, appnaam, een ingeklapte sectie)? Die wordt stil
  opnieuw weggeschreven: bij één waarde is de laatste wijziging de bedoelde.

Twee bronnen van valse conflicten zijn ook weg:

- Een pagina die je pas later opent (Batches, Ingrediënten) las zijn gegevens
  nog uit de momentopname van het opstarten. Die toonde verouderde data én
  zette een verouderd versienummer, waardoor de eerstvolgende klik gegarandeerd
  op een conflict liep. Na 15 seconden haalt zo'n sleutel zijn eigen verse
  stand op.
- Een ophaalactie die onderweg was terwijl er geschreven werd, kon achteraf een
  verouderd versienummer terugzetten. Elke sleutel heeft nu een generatie-
  stempel; een verlaat antwoord wordt genegeerd.

Nieuw: `src/utils/merge.ts` (pure logica, met tests) en het 409-pad van
`api.ts`.

---

## [1.12.22] — 2026-09-01

### Kandijsuiker in het recept herkent nu het suiker-ingredient

Brewfather zet mout, suiker en honing in één lijst (`fermentables`). De app nam
die lijst integraal over als type **Mout**, terwijl dezelfde kandijsuiker uit de
Brewfather-voorraad als **Suiker** binnenkwam — receptregel en voorraad-
ingredient vonden elkaar dus niet, en de koppel-dropdown liet het suiker-
ingredient niet eens zien.

- Bij de import houdt een fermentable zijn werkelijke type: `Sugar`/`Honey` →
  Suiker, `Adjunct`/`Juice`/`Other` → Overig, de rest Mout. Dat geldt voor het
  recept én voor de batchregels (`bfMapRecipe`, `bfMapBis`), en de nieuwe
  `bfFermType` is de enige plek waar die vertaling staat.
- Nieuw: `src/utils/ingTypes.ts` met verwante typegroepen. Bij het koppelen zijn
  Mout ↔ Suiker en Overig ↔ Suiker uitwisselbaar, dus ook een recept dat nog
  niet opnieuw gesynct is (suikerregel met type Mout) is aan het juiste
  ingredient te koppelen. Hop en gist blijven strikt gescheiden.
- De koppel-dropdowns op de receptpagina, de batchflow en de batchpagina lopen
  alle drie via dezelfde `ingredientenVoorType` — eigen type eerst, daarna de
  verwante typen.
- In de moutlijst van een recept staat voortaan het type erbij als het afwijkt
  van de sectie, zodat een suikerregel niet als mout leest.
- De bestellijst telt een suikerregel uit de moutlijst in dezelfde categorie,
  ongeacht of de behoefte uit het recept of uit de batchregels komt.

---

## [1.12.21] — 2026-08-24

### De voorcalculatie rekent op de fles van 33 cl

Rekenen met je hele afvulmix (89% fles, 11% fust) is nauwkeurig, maar geen
maatstaf: twee recepten worden er onvergelijkbaar van, en een fles waarvan de
prijs deels uit fustliters bestaat is lastig te lezen. Bij het recept rekent de
app daarom met één verpakking — de fles van 33 cl, de gangbare maat.

- `referentieVerpakking` zoekt in je eigen verpakkingen die van 33 cl (marge
  van 5 mL, dus 0,330 telt ook). Staan er meer, dan wint degene waarin je dit
  bier het meest afvult; heeft die geen prijs, dan de volgende.
- Geen 33 cl-verpakking in de lijst? Dan valt de berekening terug op de
  afvulmix en zegt het paneel dat erbij, met de tip er een aan te maken.
- Het paneel toont wat je écht doet als extra regel ("Je vult dit bier af als:
  Fles 33cL 89% · Fust 20L 11%") — informatief, maar de voorcalculatie blijft
  op de referentieverpakking.
- Nieuw op de verpakkingsregel: hoeveel eenheden een brouw oplevert
  (≈ 1.071 flessen).

`kostprijsPerEenheid` neemt nu een lijst verpakkingen in plaats van de mix, zodat
dezelfde functie zowel één referentieverpakking als een hele afvulmix aankan.

---

## [1.12.20] — 2026-08-24

### Kostprijs per fles, niet per liter

Een prijs per liter zegt weinig als je in flessen verkoopt. Het paneel toont nu
de kostprijs van één verpakte eenheid als hoofdgetal:

```
PER FLES 33CL                 PER VERKOOPBARE LITER
€0,509                        €1,448
bier €0,189 + verpakking €0,32   na 11,6% verlies · Per liter uit de gistkuip: €1,28

Per Fust 20L: €13,98 · 11%
```

Bewust géén literprijs × 0,33: de verpakking verschilt per eenheid. Een fles
kost €0,32 aan glas, kroonkurk en etiket; een liter uit een fust maar €0,125.
Dus rekent `kostprijsPerEenheid` het bier per liter (ingrediënten + vaste
kosten over de verkoopbare liters) en telt daar de échte verpakkingsprijs van
díe eenheid bij op.

Welke eenheid? Die met het grootste aandeel in je eigen afvullingen — dezelfde
mix die de verpakkingskosten al voedt. De andere verpakkingen staan eronder, zo
zie je meteen wat een fust per stuk kost. Nog geen afvulhistorie? Dan één
standaardeenheid van 33 cl met alleen het bier, want de verpakking is dan
onbekend.

---

## [1.12.19] — 2026-08-24

### Vier scheefheden in de voorcalculatie rechtgezet

Narekenen van de kostprijsberekening leverde vier gevallen op waarin het cijfer
niet klopte. De bedragen zelf waren goed; deze randgevallen niet.

- **Verliesuitsplitsing rekende over de verkeerde liters.** Een verliespost van
  een batch die nog gist werd gedeeld door de liters van de batches die wél
  meetelden — een tankrest van 40 L uit een gistende brouw verscheen als 10%
  verlies op een andere brouw. Teller en noemer gaan nu altijd over dezelfde
  batches.
- **Kleine verliesposten verdwenen in de afronding.** Vijf monsters van 0,15 L
  werden per stuk afgerond en kwamen samen op 0,0% uit in plaats van 0,2%. Er
  wordt nu in liters opgeteld en pas aan het eind afgerond.
- **Een geplande brouw telde mee als brouwsel.** €90 energie over twee echte
  brouwsels plus één geplande werd €30 per brouw in plaats van €45. Een batch
  telt nu pas als brouwsel bij vergiste liters of genoteerde kosten.
- **Eén brouwsel gaf een venster van één dag.** De boekhoudingsbron zocht
  facturen tussen je eerste en laatste brouwsel; met één brouw was dat één dag
  en vond de app nooit een energierekening. Het venster loopt nu minstens een
  jaar terug tot je laatste brouwsel (en de brouwsels in datzelfde venster
  vormen de deler). Zonder datums wordt er niets toegerekend.

Verder: afvullingen die alleen het oudere `aantal`/`inhoud_liter` hebben tellen
weer mee (in zowel het verlies als de verpakkingsmix), en de verpakkingsprijs
per liter rondt pas aan het eind af.

---

## [1.12.18] — 2026-08-24

### Verpakking telt mee in de voorcalculatie

Een fles met kroonkurk en etiket kost al gauw €0,32 — op 33 cl is dat bijna een
euro per liter, meer dan het bier zelf. Dat hoort in de kostprijs bij het
recept, en nu staat het er.

- **Welke verpakking?** Dat zegt het recept niet, maar je eigen afvullingen wel.
  Nieuw: `src/utils/verpakkingKosten.ts` leidt de verpakkingsmix af uit de
  afvullingen van dít bier (bijv. 89% fles, 11% fust), gewogen op liters, en
  valt terug op het gemiddelde van de hele brouwerij. Staan de prijzen nog niet
  ingevuld, dan noemt de app dat "onbekend" in plaats van nul euro, met de tip
  waar je ze invult.
- **Over de juiste liters**: verpakking wordt gerekend over wat je ná verlies
  overhoudt — wat in de tank achterblijft verpak je niet.
- De kostentabel telt nu opbouwend af: ingrediënten → vaste kosten → verpakking
  → totaal, zodat het totaal navolgbaar is.

**Opgeruimd:** de som "wat kost één verpakte eenheid" (verpakking met
onderdelen, anders de losse velden) stond op vier plekken in de code —
`calculations.ts`, `BatchesPage`, `BatchFlowPage` en `IngredientenPage`. Die
delen nu één `verpakkingKostenPerStuk` uit de nieuwe util.

---

## [1.12.17] — 2026-08-24

### Energie, water en schoonmaak rekent de app zelf uit

De vaste kosten per brouw waren nog een invulveld. Dat hoort niet: die cijfers
staan al in de administratie. Nieuw: `src/utils/brouwKosten.ts`, met een vaste
bronvolgorde per post (elektra, water, schoonmaak, overig):

1. **Gemeten** — het gemiddelde van wat je op je eigen recente brouwsels hebt
   genoteerd (`electra_kosten` en verwanten op de batch).
2. **Boekhouding** — de inkoopregels met de bijbehorende kostensoort (Energie,
   Water, Schoonmaak) over dezelfde periode, gedeeld door het aantal brouwsels
   in die periode. Je energierekening ís je energiekosten. De kostensoort
   `Overig` telt bewust níét mee: daar zit van alles in wat niets met brouwen te
   maken heeft.
3. **Handmatig** — alleen nog als overschrijving, niet als enige weg.
4. **Niets bekend** — dan blijft het nul en zégt het paneel dat, met de tip hoe
   je het wél laat rekenen.

Het paneel bij het recept toont het bedrag, waar het vandaan komt en de
uitsplitsing per post. Kosten met een cijfer per liter schalen mee met de
batchgrootte — een brouw van 200 L kost minder stroom dan een van 400 L.

**Afspraak voor de toekomst** (vastgelegd in CLAUDE.md, sectie *Afgeleide
kosten*): elke nieuwe bron voor deze kosten — een HA-energiemeter per brouwdag,
een watermeter, schoonmaakmiddel via de lots, urenregistratie — komt in
`brouwKosten.ts` en werkt dan overal automatisch door.

---

## [1.12.16] — 2026-08-24

### Kostprijs per liter bij het recept — vóórdat je brouwt

De batchpagina rekent achteraf: wat heeft déze brouw gekost. Bij het recept wil
je het andersom weten. Nieuw paneel **Kostprijs per liter** op de receptpagina,
met de kostprijs meteen zichtbaar in de balk.

- **Twee getallen naast elkaar**: per liter uit de gistkuip (wat je brouwt) en
  per verkoopbare liter (wat je factureert). Het verschil is je verlies.
- **Verlies uit je eigen historie**: het percentage komt uit de brouwsels van
  dít recept — vergiste liters versus wat er daadwerkelijk is afgevuld, gewogen
  op liters. Nog geen historie van dit recept? Dan het gemiddelde van de
  brouwerij, dan de genoteerde verliesposten, en pas als laatste een aanname
  van 8%. Het paneel zegt altijd waar het cijfer vandaan komt, splitst het uit
  per verliesbron (tankrest, leiding …) en je kunt het handmatig overschrijven.
- **Prijzen van nu**: elke receptregel wordt gerekend met het gewogen gemiddelde
  van de lots die je nog in huis hebt; is er niets meer, dan met de prijs van de
  laatste inkoop (die regel wordt als zodanig gemarkeerd). Eenheden worden
  omgerekend, dus 600 g hop uit een lot van €30 per kilo klopt gewoon.
- **Regels zonder bekende prijs tellen niet stiekem als nul** — het paneel meldt
  hoeveel er nog ontbreken.
- **Vaste kosten per brouw** (energie, water, schoonmaak) vul je per recept in;
  ze blijven bij een Brewfather-sync behouden.
- Verdeling over mout, hop, gist en overig als balk en als tabel, met het
  aandeel per regel.

Nieuw: `src/utils/receptKostprijs.ts` + testsuite, `components/ReceptKostprijs.tsx`.

---

## [1.12.15] — 2026-08-24

### Kostprijs en trend per brouw, bij het bier

De batchsamenvatting liet zien wát je brouwt; nu ook wat het kost en welke
kant het op gaat.

- **Kostprijs per liter** staat in de meetstrip en als kolom in de batchtabel:
  ingrediënten, utility, verpakking en accijns gedeeld door de afgevulde liters
  — dezelfde berekening als het kostprijsoverzicht op de batchpagina. Een batch
  die nog niet is afgevuld heeft geen kostprijs en telt niet mee.
- **Elke meetwaarde heeft nu een trend**: een pijl met het verschil ten
  opzichte van de vorige brouw (`€0,38 ▲11%`) plus een klein lijntje van alle
  brouwsels. Rood wanneer het de verkeerde kant op gaat — duurder bij de
  kostprijs, lager bij het rendement — en groen bij de goede kant.
- De onderliggende reeks (`reeks`) en de vorige meting zitten in
  `batchSamenvatting`, dus elke grootheid krijgt dit vanzelf.

---

## [1.12.14] — 2026-08-24

### Wat je batches zeggen, zie je nu bij het bier

De metingen van je brouwsels stonden alleen op de batchpagina. Bij het product
zag je van een batch niet meer dan de naam, het ABV en de status — terwijl juist
dáár de vraag speelt: klopt het ABV op mijn etiket nog met wat er uit de tank
komt?

- De sectie **Batches** op de productpagina opent nu met een samenvatting:
  hoeveel batches, hoeveel liter gebrouwen, wanneer voor het laatst en hoeveel
  er in welke status staan.
- Daaronder de gemeten waarden over álle batches van dit bier — ABV, OG, FG,
  EBC en brouwzaalrendement — als gemiddelde met de spreiding erachter
  (`7.4% · ABV · 7.3–7.5`). Zo zie je in één blik hoe consistent je brouwt.
- Per batch staan de metingen nu in een tabel: datum, liters, OG, FG, ABV, EBC
  en status, in plaats van alleen naam en ABV.
- **Wijkt je bierinformatie af van wat je brouwt**, dan zegt de app dat: "Bij
  het bier staat ABV 6,9, terwijl je batches gemiddeld 7,4 halen" — met een
  knop *Overnemen* die het gelijktrekt. Een klein verschil is normaal en blijft
  stil (marge 0,2 %vol en 2 EBC); een leeg veld bij het bier wordt wel gemeld.
- Nieuwe pure logica in `src/utils/batchStats.ts` met een eigen testsuite.

---

## [1.12.13] — 2026-08-24

### Het bier staat op de productpagina, zoals in de winkel

De bierinformatie zat achter een ingeklapte sectie: om te zien wat je over een
bier had vastgelegd moest je klikken, en voor het smaakprofiel zelfs Bewerken
openen.

- De productpagina **toont het bier nu meteen**, in dezelfde opbouw als de
  webshop: de cijferstrip (ABV, IBU, EBC, kcal en de Untappd-waardering), het
  smaakprofiel als balken — accentkleur voor de assen die het bier voller
  maken, groen voor bitter en droog — de spectabel met stijl, inhoud en je
  eigen regels, en de tekstblokken met ingrediënten, smaakprofiel, serveertip
  en eigen blokken. Niets meer inklappen, niets meer openen.
- De losse sectie *Bierinformatie* is daarmee verdwenen, en met haar de tweede
  Bewerken-knop: **er is nog één plek om het bier te bewerken**, de knop
  rechtsboven bij het product.
- De oude ABV/EBC/IBU-badges zijn opgegaan in de cijferstrip.
- Waar de velden in de weergave terechtkomen staat bij de velddefinitie
  (`weergave` in `utils/bierinfo.ts`), dus een nieuw veld verschijnt vanzelf op
  de juiste plek. De WooCommerce-productkaart gebruikt dezelfde weergave voor
  "gaat mee naar de webshop".

---

## [1.12.12] — 2026-08-24

### Eén formulier voor het bier

De bierinformatie stond in een eigen sectie met eigen invulvelden, terwijl je
de naam, stijl, ABV, EBC, IBU en omschrijving bovenaan bewerkte met de knop
**Bewerken**. Twee formulieren voor hetzelfde bier.

- **Alles zit nu in dat ene formulier**: onder de foto's en de gekoppelde
  recepten volgen kcal, ingrediënten, smaakprofiel, serveertip, de vijf
  smaakassen, Untappd, uit roulatie en je eigen extra regels. Eén keer
  Bewerken, één keer Opslaan.
- De sectie **Bierinformatie** op de productpagina is nu een leesweergave met
  een Bewerken-knop die datzelfde formulier opent — geen tweede invulplek meer.
- Ook binnen die twee schermen niets meer dubbel: het formulier herhaalt de
  afgeleide waarden niet (ABV, IBU, EBC en stijl staan er als veld boven), en
  de leesweergave herhaalt de chips uit de productkop niet.

---

## [1.12.11] — 2026-08-24

### Bierinformatie is gewoon bierinformatie

Smaakprofiel, serveertip, ingrediënten, Untappd, kcal: dat waren "velden voor
de webshop", opgeslagen in een apart blok met sleutels van het WordPress-thema.
Maar het is gewoon informatie over je bier — je gebruikt het op een etiket, in
een verkoopgesprek en (onder meer) in de webshop.

- Die gegevens staan nu als **gewone velden op het product en het artikel**,
  net als de naam, de stijl en het ABV. Nieuw bestand `utils/bierinfo.ts` met
  één definitie van alle velden; de sectie op de productpagina heet
  **Bierinformatie** en is er ook zonder WooCommerce-koppeling.
- De verpakkingsvelden (maat/aantal, pakketinhoud, badge, levering) staan waar
  je de verpakking bewerkt: in het artikelformulier bij de SKU en de prijs.
  Levering ("alleen afhalen") is meteen bruikbaar buiten de webshop om.
- **WooCommerce is nog puur een uitvoerkanaal.** `utils/craftery.ts` is
  teruggebracht tot een vertaaltabel: bierinformatie → de `_cf_`-velden van het
  thema, en terug bij het ophalen. Er wordt daar niets meer bewaard.
- Wat al in de webshop staat kun je in één keer overnemen: "Ophalen uit
  webshop" zet de teksten in de bierinformatie, en vult alleen wat hier nog
  leeg is.
- Wie de vorige versie gebruikte: de losse webshopvelden worden bij het starten
  eenmalig omgezet naar de nieuwe velden.

---

## [1.12.10] — 2026-08-24

### ABV, IBU, EBC, stijl en inhoud vul je nog maar op één plek in

De themasectie vroeg opnieuw om het ABV, de IBU, de EBC en de stijl — terwijl
die bovenaan bij het product al staan (en de inhoud bij de verpakking). Dat
waren dus twee plekken voor dezelfde waarde, met kans op verschil.

- Die vijf velden zijn nu **afgeleid**: geen invulveld meer, maar een regel
  *Uit de administratie* boven het formulier met de waarden die meegaan. Wijzig
  je het ABV bij het product, dan gaat het bij de eerstvolgende push mee.
- **De ingrediënten** zijn een invulveld met de uit het recept afgeleide lijst
  als grijze voorbeeldtekst: laat je het leeg, dan pusht de app die lijst; typ
  je iets, dan wint jouw tekst.
- Wat overblijft om in te vullen is precies wat de app níét weet: kcal,
  smaakprofiel (tekst + de vijf assen), serveertip, Untappd, uit roulatie en je
  eigen spec-/infokaartregels.
- De knop *Overnemen uit de app* is daarmee overbodig en verdwenen — het gaat
  vanzelf.
- Een ABV die een oudere versie als themaveld had opgeslagen wordt genegeerd:
  de productgegevens winnen altijd. Ophalen uit de webshop slaat deze velden
  ook niet meer op; een afwijking in de winkel blijft zichtbaar in de
  verschillenlijst en wordt bij de volgende push rechtgezet.

---

## [1.12.9] — 2026-08-24

### Biereigenschappen horen bij het bier, niet bij de fles

De themavelden uit 1.12.8 stonden per SKU: bij een bier in drie verpakkingen
typte je het ABV, de IBU en de stijl drie keer over. Dat is nergens voor nodig —
het gaat om het bier zelf.

- **Bij het product** staat nu de sectie *Biereigenschappen voor de webshop*,
  boven de artikelen. Daar vul je één keer ABV, IBU, EBC, kcal, stijl,
  ingrediënten, smaakprofiel (tekst én de vijf assen), serveertip, Untappd,
  "uit roulatie" en je eigen spec-/infokaartregels in. Elke verpakking van dat
  bier stuurt ze mee naar de webshop.
- **Bij het artikel** blijft alleen wat écht per verpakking verschilt: inhoud,
  tag/aantal, pakketinhoud, badge en levering. De productkaart van een SKU laat
  bovenaan zien wat er van het bier meekomt, zodat je ziet wat er gepusht wordt.
- **Ingrediënten vult de app zelf voor** vanuit het gekoppelde recept:
  "water, gerstemout, tarwemout, hop, gist" — graansoorten worden herkend
  (tarwe, rogge, haver, spelt), merknamen als "Cara 50" horen niet op een
  etiket. Samen met ABV/IBU/EBC/stijl/inhoud zit dat achter één knop:
  *Overnemen uit de app*.
- Een lege smaak-as is nu zichtbaar leeg (gedimde schuif met "—" en een
  kruisje om hem te wissen) in plaats van een balk op nul: het thema tekent
  een lege as niet, en dat verschil zag je eerst niet.
- Ophalen uit de webshop zet de biereigenschappen automatisch bij het product
  en de verpakkingsvelden bij het artikel.

---

## [1.12.8] — 2026-08-24

### WooCommerce-producten volledig vanuit de app beheren

De koppeling met de webshop kon één ding: de voorraad pushen. Al het andere —
teksten, prijzen, categorieën, afbeeldingen, zichtbaarheid — deed je twee keer:
één keer hier en één keer in WordPress.

Elk artikel heeft nu een **WooCommerce-productkaart** (knop `WC` bij het
artikel op de productenpagina, en bij een merch-artikel op de bestellingen-
pagina) met alles wat de webshop van een product weet:

- naam, URL-slug, status, zichtbaarheid, uitgelicht, sorteervolgorde en
  "max. 1 per bestelling";
- korte omschrijving en volledige omschrijving (HTML);
- normale prijs (uit de verkoopprijs van het artikel), actieprijs met periode,
  BTW-status en BTW-klasse;
- voorraad, nabestellingen en de drempel voor lage voorraad;
- gewicht, afmetingen en verzendklasse;
- categorieën (met een nieuwe categorie aanmaken vanuit de app) en tags;
- afbeeldingen: volgorde, alt-teksten en een nieuwe erbij via een publieke URL.

Daarbij drie manieren om te synchroniseren:

- **↓ Ophalen uit webshop** — per artikel of in één keer voor alle artikelen;
  handig om over te stappen: wat er nu in de winkel staat wordt de startwaarde.
- **↑ Push voorraad** — ongewijzigd het dagelijkse werk.
- **↑ Push alles** — de complete productkaart plus de voorraad, voor alle
  artikelen tegelijk of per artikel vanuit de kaart.
- Staat een SKU nog niet in de webshop, dan maakt **+ Aanmaken in WooCommerce**
  het product daar aan.

En de eigen velden van het **Craftery-thema** staan er als apart tabblad bij:
ABV, IBU, EBC, kcal, inhoud, stijl, ingrediënten, smaakprofiel (tekst én de vijf
smaakassen), serveertip, Untappd-waardering, "uit roulatie" met opvolger, de
cadeaupakket-velden en je eigen spec- en infokaartregels. Met één knop —
*Overnemen uit de app* — vult de app de lege velden met wat ze al weet: het ABV,
de IBU, de EBC, de stijl en de inhoud van de verpakking. Meta van andere
plugins wordt niet aangeraakt, en het tabblad is uit te zetten bij de koppeling.

De kaart toont vóór het pushen precies welke velden afwijken van de winkel.

**Een push kan nooit iets wissen dat je hier nog niet hebt ingevuld**: lege
velden gaan niet mee. Prijzen worden omgerekend volgens de nieuwe instelling
*Webshopprijzen zijn inclusief BTW* (Instellingen → Koppelingen → WooCommerce),
zodat wat jij excl. BTW rekent aankomt zoals de winkel het verwacht.

- `server.py` heeft er een aanmaak-proxy bij (`POST /api/woocommerce/create/…`).
  Die wordt bewust **niet** herkanst bij een timeout — een herhaalde POST zou
  een tweede product in de winkel kunnen zetten.
- Nieuwe pure logica in `src/utils/wcProduct.ts` (payload bouwen, winkel lezen,
  verschillen bepalen, prijsomrekening) en `src/utils/craftery.ts` (de
  velddefinities van het thema + het voorstel uit de administratie), allebei met
  een eigen testsuite.

---

## [1.12.7] — 2026-08-23

### Temperatuurbewaking toetst aan het werkelijke setpoint

De bewaking van de tanktemperatuur vergeleek de gemeten temperatuur met wat het
**vergistingsschema** op dat moment voorschreef. Dat is de bedoeling, niet de
werkelijkheid: zet je de koeling handmatig op 16 °C terwijl het schema 18 °C
zegt, dan sloeg de app alarm over een tank die precies doet wat je hebt
gevraagd — en andersom bleef het stil als de koeling op een heel ander setpoint
bleef hangen dan het schema.

- De server leest nu elke ronde het werkelijke setpoint (`temperature`) van de
  climate-entity die aan de tank hangt, en dát is het doel waaraan getoetst
  wordt. Het vergistingsschema (en een lopende cold crash) blijft de terugval
  voor tanks zonder gekoppelde koeling.
- Een setpoint-wissel start het instelvenster opnieuw: dat het bier ná een
  wissel uren onderweg is naar de nieuwe waarde is geen storing. Loopt de
  temperatuur intussen de verkeerde kant op, dan meldt dat nog steeds meteen.
- Is de climate-entity even niet te lezen, dan blijft de laatst bekende waarde
  twee uur geldig; daarna valt de bewaking terug op het schema.
- Het setpoint per tank staat in de nieuwe sleutel `tank_setpoints`, geschreven
  door de server-tick. De tankkaart op het dashboard laat in de tooltip zien
  wanneer het oordeel op het setpoint van de koeling steunt.

---

## [1.12.6] — 2026-08-23

### Accijns-impact van een tariefwijziging klopt weer

Het wat-als-overzicht bij het wijzigen van een jaartarief (Instellingen →
Financieel) ging nog uit van de brouwdatum: het rekende de batches door die in
dat jaar gebrouwen waren. Nu de accijns bij uitslag verschuldigd wordt, hoort
het te gaan over de **uitslagen** met een datum in dat jaar.

- Het overzicht toont nu de geboekte uitslagen van dat jaar — uitlevering,
  verplaatsing en vermissing — met soort, batch, verpakking en liters.
- "Oud" is het bedrag zoals het geboekt is (en dus in je aangifte terecht is
  gekomen), niet een herberekening. "Nieuw" is dezelfde hoeveelheid op het
  voorgestelde tarief.
- Uitslagen in een maand waarvan de aangifte al is ingediend of betaald krijgen
  een merkje, en het verschil wordt gesplitst: wat een correctie bij de Douane
  vraagt versus wat nog in een open maand valt.
- Voorraad die nog in de AGP ligt telt bewust niet mee — daarover ontstaat de
  accijns pas bij uitslag. Dat staat er nu ook bij.
- De Impact-knop is actief zodra er uitslagen in dat jaar zijn (was: batches).

Ook opgelost in ditzelfde scherm: alle bedragen stonden met een dubbel
euroteken (€€48,75).

---

## [1.12.5] — 2026-08-23

### Accijnstarief volgt de uitslagdatum

De accijns wordt verschuldigd op het moment dat het bier de AGP verlaat, dus
geldt het tarief van dát moment. De app rekende overal met het tarief van de
**brouwdatum**. Bier dat je in december brouwt en in februari uitslaat viel
daardoor onder het oude tarief.

Aangepast op alle plekken waar een belastbaar feit wordt geboekt — het tarief
komt nu van de datum van het feit zelf:

- uitslag bij het picken van een bestelling en bij een kassaverkoop
- verplaatsing uit de AGP (AGP-pagina én "uitslaan voor verkoop" op het product)
- vermissing: het tarief van de afboekdatum
- intern gebruik: het tarief van de verbruiksdatum

Ook de waarderingen kloppen nu: de accijnstegels op de AGP-pagina rekenen met
het tarief van vandaag (wat je zou betalen als je alles nu uitsloeg), en de
historische gemiddelden met het tarief dat op die peildatum gold. De
voorcalculatie die bij het afvullen wordt bevroren, staat op het tarief van de
afvuldatum.

Dit raakt alleen nieuwe boekingen; bestaande accijnsrecords houden hun
opgeslagen bedrag. Merkbaar is het uitsluitend wanneer je tarieven per jaar in
de tariefhistorie hebt staan én voorraad over de jaargrens heen ligt.

Nog niet aangepast: het "wat-als"-overzicht bij het wijzigen van een jaartarief
in de instellingen groepeert nog op brouwjaar.

---

## [1.12.4] — 2026-08-23

### Uitslaan vanaf de productpagina

Bier dat je particulier verkoopt moet eerst de AGP uit. Dat kon alleen op de
AGP-pagina, per afvulling, in een andere werkruimte — terwijl je op de
productpagina al ziet hoeveel er nog onder schorsing ligt. Die stap zit nu bij
de voorraad zelf.

- **"Uitslaan voor verkoop" op het product.** Je kiest een verpakking, een
  aantal en de bestemming; de app kiest zelf de afvullingen — oudste THT eerst.
  Vóór het opslaan zie je de verdeling per afvulling én het accijnsbedrag dat
  geboekt wordt.
- **Locatiebadges zijn knoppen.** De paarse (AGP) en blauwe (vrije voorraad)
  badges bij een afvulling openen direct de verplaats-/uitslagmodal met die
  afvulling en locatie al ingevuld.
- **In AGP / vrij per verpakking.** De voorraadregel toont nu apart hoeveel er
  nog onder schorsing ligt en hoeveel er al uitgeslagen is.
- De boeking is exact dezelfde als op de AGP-pagina: één verplaatsing, één
  accijnsrecord en een regel in het voorraadverloop. Beide pagina's gebruiken
  daarvoor nu dezelfde logica (`src/utils/agp.ts`, met tests).

### Navigatie — menuknop keert terug naar het overzicht

Op de menuknop drukken van de pagina waar je al was deed niets: de geopende
batch, bestelling of product bleef staan. Nu keert die knop terug naar het
overzicht van dat onderdeel. Hetzelfde geldt voor de werkruimteknop
(Productie/Verkoop/Administratie): daarop tikken brengt je terug naar het
dashboard van die werkruimte.

---

## [1.12.3] — 2026-08-23

### Nieuw — bewaking van de tanktemperatuur

Als een koelpomp uitvalt loopt de temperatuur weg, en dat merk je pas als je
toevallig kijkt. De app kijkt nu zelf mee met de automatische metingen van de
tanksensoren en meldt het wanneer een tank z'n ingestelde temperatuur
kwijtraakt — zonder vals alarm bij de afwijkingen die er nu eenmaal bij horen.

- **Een marge rond het doel.** Een koeling die het setpoint net niet haalt, of
  eromheen pendelt, is gezond gedrag. Standaard geldt ±1,5 °C als normaal, en
  een afwijking moet een uur aanhouden voordat er iets gemeld wordt. Een
  uitschieter van twintig minuten — een monster trekken, het luik open — waait
  vanzelf over.
- **Ruimte na een stapwissel.** Schakel je door naar de diacetylrust, dan staat
  het bier per definitie uren van het nieuwe doel af. Daar krijgt de tank
  standaard 12 uur voor (plus de ramp-tijd van de stap zelf), en die ruimte
  vervalt zodra de tank z'n doel één keer haalt. Een lopende cold crash telt
  op dezelfde manier: de geplande daaltijd is de instelruimte.
- **Een wegloper meldt wél meteen.** Niet "hoe ver zit het ernaast" maar
  "beweegt het weg van het doel" is het storingssignaal. Loopt de temperatuur
  gestaag verder van het doel af (standaard vanaf 0,4 °C/uur) én beweegt hij
  nu nog steeds, dan is dat een alarm — ook tijdens het instellen, want juist
  dan wijst het op een defecte pomp of koeling.
- **Een stille sensor is ook een storing.** Komt er 45 minuten geen meting
  binnen, dan meldt de app dat.
- **Waar je het ziet:** een balk boven in de app (rood bij alarm, oranje bij
  een waarschuwing) met wat er aan de hand is, en een statuspill op de
  tankkaart van het productiedashboard. De melding gaat ook als push naar Home
  Assistant, via de notify-service die al voor de andere meldingen is
  ingesteld — de server rekent zelf door, dus ook met de browser dicht. Zodra
  de tank terug op temperatuur is volgt een herstelmelding.
- **Instellen** bij Instellingen → Home Assistant → Temperatuurbewaking. Alle
  drempels zijn aan te passen; leeglaten zet ze terug op de standaardwaarde.
- Elke storing wordt vastgelegd in de nieuwe gegevenssleutel `tank_alarmen`
  (met piekafwijking en hersteltijdstip), zodat je achteraf kunt zien wat er
  gebeurd is.

---

## [1.12.2] — 2026-08-21

### Nieuw — betaalstatus uit WooCommerce, en een factuurmail die dat weet

Een webshoporder is meestal al afgerekend voordat je hem hier afrondt. De app
wist dat niet: elke orderfactuur kwam als openstaand binnen en de factuurmail
vroeg de klant netjes om het bedrag "vóór {vervaldatum}" over te maken — geld
dat al binnen was.

- **De import leest nu of een order betaald is**, met wanneer en waarmee
  (`date_paid`, of de status `processing`/`completed` die WooCommerce zelf als
  betaald ziet; geannuleerd/mislukt/terugbetaald telt nooit mee). De
  bestelling toont een groene **Betaald**-markering met datum en betaalmethode.
- **Bij elke import wordt de betaalstatus van bestaande orders ververst.** Een
  order die als `pending` binnenkwam en een uur later is betaald, bleef anders
  voor altijd op "nog niet betaald" staan.
- **Een betaalde order levert een verkoopfactuur met status Betaald**, met de
  WooCommerce-betaaldatum. Hij staat dus niet meer bij de openstaande posten en
  vraagt niet om een herinnering. De PSP-uitbetaling koppelt gewoon zoals
  voorheen aan zo'n factuur.
- **De factuurmail heeft een eigen tekst voor een betaalde factuur:** "Deze
  factuur is al voldaan op {datum} via {methode}; je hoeft niets meer te doen."
  Aan te passen bij Instellingen → Bedrijf → E-mailtemplates ("Factuur-mail (al
  betaald)"), met de variabelen `{betaalregel}`, `{betaaldatum}` en
  `{betaalwijze}`.
- **De factuur-PDF vraagt niet meer om een overboeking als hij voldaan is:**
  in plaats van het betaalblok met IBAN en vervaldatum staat er een groen
  "Reeds voldaan"-blok, en in de kop staat de betaaldatum in plaats van de
  vervaldatum. Geldt ook voor kassaverkopen en handmatig op betaald gezette
  facturen.

---

## [1.12.1] — 2026-08-21

### Opgelost — etiketallergenen vastleggen waar de etiketcontrole erom vraagt

De etiketcontrole (CCP 3) blokkeerde met *"Voor dit product zijn nog geen
etiketallergenen vastgelegd"* en verwees naar "Producten" — een pagina waar de
allergenen helemaal niet in te vullen zijn. Wie midden in een afvulsessie stond
kon alleen nog de blokkade omzeilen met een afwijking.

- **De allergenen van het etiket zijn nu direct in de etiketcontrole aan te
  vinken**, zowel bij het live meelopen als bij het achteraf vastleggen. Ze
  worden op het product opgeslagen (met audit-regel), waarna de vergelijking
  met de receptuur meteen groen of rood kleurt. Opslaan zonder vinkjes legt
  vast dat het etiket geen allergenen vermeldt — iets anders dan "nog niet
  gecontroleerd".
- **Bewust geen "overnemen uit het recept"-knop**: dan zou de vergelijking
  zichzelf gelijk maken en meet CCP 3 niets meer. Wat je aanvinkt is wat er op
  het etiket staat.
- **Een al vastgelegde lijst is bij te werken** via "Etiketallergenen
  bijwerken", bijvoorbeeld als het etiket is herzien.
- **Bij het achteraf vastleggen** stond in de blokkademelding letterlijk
  `{allergenen}` in plaats van de ontbrekende allergenen; die worden nu
  ingevuld. De melding "nog niet vastgelegd" stond bovendien twee keer onder
  elkaar.

---

## [1.12.0] — 2026-08-19

### Nieuw — BTW-betalingen koppelen vanuit het bankoverzicht

Een afschrijving van de Belastingdienst was alleen te koppelen vanaf het
tabblad **BTW-aangifte**, en dan nog pas nadat je daar op "aangifte ingediend"
had gedrukt. Wie eerst het bankafschrift importeerde, zag een transactie zonder
enige knop om er iets mee te doen.

- **In de bankregel staat nu een keuzelijst "→ BTW-aangifte…"** met de
  ingediende aangiftes die nog niet betaald zijn, dichtstbijzijnde bedrag
  eerst. Eén klik koppelt de transactie en zet de periode op afgesloten. Werkt
  beide kanten op: een teruggave komt als bijschrijving binnen en krijgt de
  aangiftes met een negatief bedrag aangeboden.
- **Transacties van de Belastingdienst worden herkend** (op naam, omschrijving
  of de vaste ontvangstrekening) en krijgen een ⚡-markering, zodat je ze tussen
  de andere afschrijvingen terugvindt.
- **Staat er nog geen aangifte klaar**, dan wijst zo'n herkende transactie de
  weg met een knop naar het tabblad BTW-aangifte, in plaats van er stilzwijgend
  bij te blijven staan.

Het bestaande koppelen vanaf de aangiftekant blijft gewoon werken; dit is een
tweede ingang naar dezelfde koppeling.

---

## [1.11.99] — 2026-08-19

### Verbeterd — de PSP-lijst toont alleen wat er écht in kan zitten

Aanscherping op 1.11.98, naar aanleiding van de praktijk:

- **Facturen die al aan een andere banktransactie hangen staan er niet meer
  tussen** — ook niet met het vinkje aan. Ze konden toch niet in deze bundel
  zitten; ze aanbieden nodigt alleen maar uit tot dubbel koppelen.
- **Contant of per pin afgerekende kassabonnen vallen weg.** Dat geld is nooit
  langs de PSP gegaan. Een kassabon *op rekening* blijft wél staan: die kan de
  klant alsnog via de betaallink op de factuur voldoen.
- **Er wordt op de betaaldatum gezocht, niet op de factuurdatum.** De import
  haalt nu `date_paid` uit WooCommerce mee, en bij het afronden onthoudt de
  factuur de besteldatum. Dat is de dag die de PSP uitbetaalt — de factuurdatum
  is de dag dat jíj de order afrondde, soms dagen later. In de lijst staat
  daarom de betaaldatum, met de factuurdatum als tooltip.
- Het vinkje heet nu "toon ook facturen buiten dit tijdvak" en doet alleen dat.

---

## [1.11.98] — 2026-08-19

### Opgelost — PSP-uitbetalingen koppelden niet aan orders die al betaald stonden

Een Mollie-uitbetaling bundelt alle betalingen van een periode. De app zocht
daarbij alleen in **openstaande** verkoopfacturen. Stond er één factuur uit die
bundel al op betaald — een kassaverkoop, een handmatig gezet vinkje, of een
eerder gekoppelde losse betaling — dan haalde de som van de rest het
uitbetaalde bedrag nooit. Resultaat: géén voorstel, ook niet voor de facturen
die wél openstonden.

- **Al betaalde facturen tellen nu mee** in het voorstel én staan meteen in de
  lijst (met hun "Betaald"-label). Alleen facturen die al aan een ándere
  banktransactie hangen blijven buiten de bundel — die zijn daar al
  verantwoord; ze zijn met het vinkje "toon alle facturen" alsnog op te halen,
  met een oranje waarschuwing erbij.
- **Facturen van ná de uitbetaling doen mee.** Een PSP betaalt vaak al uit
  voordat je de order afrondt, en de factuurdatum is de datum van afronden. Het
  zoekvenster loopt daarom 30 dagen vooruit en 120 dagen terug.
- **Geen limiet van 24 facturen meer.** De zoektocht keek naar hooguit 24
  facturen — de grootste — en gaf het na 20.000 pogingen op. Een webshopdag met
  veel kleine orders viel daar buiten: juist die kleine facturen zaten in de
  bundel. De combinatie wordt nu exact op centen berekend (deelsom via
  dynamisch programmeren), zonder die grens.
- **Bij gelijke kosten wint de grootste bundel** — een PSP betaalt alles van een
  periode in één keer uit, dus een combinatie die méér facturen dekt is
  aannemelijker dan een kleine die toevallig past.
- Vindt de app niets, dan zegt het venster nu wát je kunt doen in plaats van
  een lege lijst te tonen.

Technisch: `zoekPspCombinatie` in `src/utils/bank.ts` herschreven (cent-exacte
DP) en de nieuwe `pspKandidaten` bepaalt welke facturen mee mogen; allebei met
tests.

---

## [1.11.97] — 2026-08-19

### Nieuw — merch die je zélf op voorraad hebt

Merch was tot nu toe alleen "niet uit eigen voorraad" (de leverancier
verstuurt het). Heb je shirts en glazen wél zelf liggen, dan houdt de app het
aantal nu bij — bewust kaal: een teller met een mutatielog, géén lots, THT,
accijns of AGP. Dat blijft strikt bier.

- **Zet "Eigen voorraad" aan** bij een merch-artikel (lijst boven de
  bestellingen). Je vult er een in- en verkoopprijs, BTW-tarief en het aantal
  bij. De sectiekop toont de totale voorraadwaarde.
- **Voorraad bijwerken** met een reden: inkoop, verkoop, retour, correctie of
  telling. Een telling zet de stand absoluut, de rest telt op of af. Elke
  mutatie komt in het logje per artikel, met de stand erachter.
- **Een order afronden boekt de merch af**, met het factuurnummer als
  referentie. Is er te weinig, dan volgt een waarschuwing — geen blokkade: de
  klant heeft het al meegekregen. De voorraad wordt dan negatief en valt rood
  op tot je een inkoop of telling boekt.
- **De kassa verkoopt merch mee.** Artikelen met eigen voorraad en een
  verkoopprijs verschijnen als tegel; de stand staat erbij (oranje bij nul of
  minder) en gaat er bij het afrekenen af. Bier blijft wél hard blokkeren op
  nul — dat raakt de accijnsadministratie.
- **Inkoopfacturen vullen de voorraad aan.** Bij een vrije regel kies je een
  merch-artikel en het aantal stuks; het factuurbedrag wordt de nieuwe
  inkoopprijs per stuk. Werkt ook bij het boeken vanaf een banktransactie.
- **De WooCommerce-voorraadpush neemt merch mee** (vinkje per artikel, net als
  bij bier). Een negatieve stand wordt als 0 gepusht.

Technisch: nieuwe data-key `merch_voorraad_log` en voorraadvelden op
`merch_artikelen`; alle rekenlogica puur in `src/utils/merch.ts`
(`boekMerchMutaties`, `merchTekorten`, `merchAfboekingenVoorRegels`,
`merchVoorraadWaarde`) mét tests. Bierregels boeken nooit merch af, ook niet
bij een gelijke naam. Bewerken van een bestaande inkoopfactuur raakt de
voorraad niet — net als bij lots en onderdelen boekt alleen het aanmaken bij.

---

## [1.11.96] — 2026-08-19

### Gewijzigd — het heet nu gewoon "merch"

De functie uit 1.11.95 heette overal "dropshipping". Dat is vakjargon; in de
app staat er nu **merch**: het label op de orderregel, de knop *Markeer als
merch* en de lijst **Merch-artikelen**. Alleen de naam verandert — het gedrag
is hetzelfde.

Technisch: `utils/dropship.ts` → `utils/merch.ts`, data-key
`dropship_artikelen` → `merch_artikelen`, regelveld `dropship` → `merch`,
i18n-sleutels `*_dropship_*` → `*_merch_*` (alle vijf talen). Wie 1.11.95 al
draaide: de lijst met gemarkeerde artikelen begint één keer opnieuw en op al
gemarkeerde orderregels verdwijnt het paarse label. Die regels blijven wél
vrije regels (`type: 'vrij'`), dus die orders zijn gewoon af te ronden.

---

## [1.11.95] — 2026-08-19

### Opgelost — merch-orders uit de webshop bleven eeuwig openstaan

Verkoop je via WooCommerce ook merch die je niet zelf op voorraad hebt (een
leverancier verstuurt het rechtstreeks — dropshipping), dan kwam die regel als
een gewone bierregel binnen. Picken kon dus nooit lukken ("geen beschikbare
voorraad") en afronden vroeg om precies die picks: de order bleef op
**Nieuw** hangen, zonder factuur.

- **De order wijst nu zelf de uitweg.** Staat er een regel waarvoor geen
  énkele voorraad in aanmerking komt, dan verschijnt onder de orderregels een
  uitleg met de knop **Markeer als dropshipping**. Eén klik: de regel gaat van
  de picking af, blijft gewoon op de factuur staan en de order is af te ronden.
  Dezelfde knop staat in het pickscherm, precies bij de melding dat er niets
  te picken valt.
- **De app onthoudt het artikel.** Gemarkeerde artikelen komen in de nieuwe
  lijst **Dropship-artikelen** (uitklapper boven de bestellijst, ook met de
  hand te vullen op SKU of productnaam). Elke volgende WooCommerce-import zet
  dat artikel meteen als vrije regel neer — mét een paars `Dropshipping`-label
  en zónder de oranje "niet herkend"-waarschuwing, want het is een bewuste
  keuze en geen gok.
- **Oude orders liepen écht vast.** Regels van vóór de merch-splitsing hebben
  helemaal geen regelsoort. Die telden wél mee voor "er moet gepickt worden",
  maar niet voor "alles is gepickt" — en het knopje om de regelsoort te
  wisselen werd er niet eens voor getoond. Zo'n regel geldt nu overal als
  bierregel en is dus ook om te zetten.

Technisch: nieuwe pure logica in `src/utils/dropship.ts` (mét test), herkenning
in `utils/wcImport.ts` via `refs.dropship`, nieuwe data-key
`dropship_artikelen` (in `_KEY_TYPES` en in de Excel-backup). De kleine
⇄-knop blijft een eenmalige correctie op één order; alleen de expliciete
dropshipping-knop legt het artikel structureel vast.

---

## [1.11.94] — 2026-08-13

### Verbeterd — het getal in de cirkel boven in het menu legt zichzelf uit

De oranje cirkel met een getal op de werkruimte-knoppen (Productie / Verkoop /
Administratie) toonde alleen een optelsom. Waar dat getal vandaan kwam was
nergens te zien: je moest zelf alle pagina's van die werkruimte langslopen om
te raden welke taak, welk lot of welke periode erachter zat.

- **De badge is nu een knop.** Muis erop → een tooltip met de volledige
  opsomming (`1× Achterstallige schoonmaaktaken · 2× Lots over de THT-datum`).
- **Klikken opent een uitklap** met per regel het label, het aantal en een pijl;
  een klik op een regel springt meteen naar de pagina waar je het afhandelt
  (batchtaken → Batches, schoonmaak → HACCP, THT → Ingrediënten, picken →
  Bestellingen, BTW → Boekhouding).
- De badge op **Bestellingen** in de tweede menubalk heeft nu ook een tooltip.

Technisch: de opsplitsing zit als pure logica in `src/utils/attentie.ts`
(`attentiePosten`, mét test), de header gebruikt de nieuwe
`components/ui/AttentieBadge`. De tellingen zelf zijn ongewijzigd — ze blijven
in `taken.ts`, `calculations.ts`, `picking.ts` en `btw.ts` staan.

---

## [1.11.92] — 2026-08-13

### Opgelost — 'onthoud mij' hield het niet vol: uitgelogd bij elke herstart

Wie via de directe-toegangspoort inlogde met **'onthoud mij (30 dagen)'** moest
in de praktijk veel vaker opnieuw inloggen. Twee oorzaken, allebei verholpen.

- **Elke herstart wiste de sessies.** De JSON→SQLite-migratie scant bij het
  opstarten `/data/*.json` en nam ook `brewadmin_sessies.json` mee: dat bestand
  werd als data-key ingelezen en naar `json_voor_sqlite/` verplaatst. Omdat het
  bij élke login opnieuw wordt geschreven, was die "eenmalige" migratie voor de
  sessies dus een terugkerend ritueel — na iedere addon-update of HA-herstart
  was iedereen uitgelogd. Het sessiebestand wordt nu overgeslagen, net als
  `options.json` van de Supervisor.
- **Reparatie bij het opstarten.** Zijn de sessies al in de database beland,
  dan worden ze bij de eerste start na deze update teruggezet en verdwijnen de
  sessietokens weer uit de database (daar hoorden ze niet: de data-API serveert
  keys uit) en uit de migratiekopieën.
- **De cookie volgt nu de sessie.** De sessie schoof server-side glijdend mee,
  maar de browsercookie verliep op het tijdstip van inloggen + duur. Bij gebruik
  krijgt de cookie nu hoogstens eens per dag een verse vervaldatum, zodat je bij
  dagelijks gebruik niet alsnog na 24 uur (of 30 dagen) op de loginpagina staat.

---

## [1.11.91] — 2026-08-11

### Toegevoegd — factuurlayout aanpasbaar zonder release

De layout van de factuur-PDF stond hardgecodeerd in de app: elke wens ("logo
groter", "die kolom eruit", "eigen voettekst") vroeg een nieuwe versie. De
layout is nu een template die je zelf kunt aanpassen.

- **Instellingen → Factuur → Factuurlayout**: de HTML en CSS van de factuur in
  twee tekstvakken, met live controle op fouten, een knop om de standaard als
  startpunt te laden en een knop om terug te vallen op de standaard. De
  bestaande voorbeeldknop toont direct het resultaat.
- **Standaardlayout ongewijzigd.** De ingebouwde template levert exact hetzelfde
  document als voorheen; dat is per geval nagerekend tegen de oude
  implementatie (volledige factuur, betaalde factuur, creditnota, factuur zonder
  regels, uitgezette factuurvelden, Mollie-QR). Enige zichtbare wijziging: de
  dubbele nadruk op de bedrijfsnaam in het adresblok is weg — die regel was al
  vetgedrukt.
- **Kapotte eigen template blokkeert niets.** Bij een fout valt de app stil terug
  op de standaardlayout; een factuur is dus altijd te printen en te mailen. De
  foutmelding staat wel in de editor.
- Opgeslagen in `brewery_details.factuur_template` (`{html, css}`), dus de
  layout gaat automatisch mee in de Excel-backup.

### Verbeterd — factuur en pakbon volledig via i18n

Bij het omzetten bleek een reeks labels op de factuur, pakbon en herinnering
hardgecodeerd in het Nederlands ("Omschrijving", "Aantal", "Prijs", "BTW%",
"Geen regels", "Opmerking", "o.v.v. factuurnummer", "Datum ontvangst" …). Die
lopen nu allemaal via `t()`, in alle vijf de talen — ook in een zelfgemaakte
layout, omdat labels als `{{lbl_…}}` uit de context komen en niet als letterlijke
tekst in de template staan.

### Intern

- Nieuwe `utils/template.ts`: kleine Mustache-subset (`{{waarde}}`,
  `{{{ruw}}}`, `{{#sectie}}`, `{{^omgekeerd}}`, commentaar, puntpaden) zonder
  externe dependency, met 26 tests.
- Nieuwe `utils/factuurTemplate.ts` met de standaardlayout en de contextbouwer,
  met 25 tests.
- Documentopmaak (`fmtEuroDoc`, `fmtDatumDoc`) staat nu in `utils/format.ts`,
  zodat factuur, pakbon, herinnering en template dezelfde bedragen en datums
  produceren.

---

## [1.11.90] — 2026-08-11

### Toegevoegd — e-factuur (UBL 2.1 / PEPPOL) naast de PDF

Een afnemer die de factuur machineleesbaar wil ontvangen — een gemeente via
PEPPOL, een Belgische of Duitse afnemer die onder een e-factureringsplicht
valt — kon tot nu toe alleen een PDF krijgen. Verkoopfacturen zijn nu ook als
gestructureerde XML te downloaden.

- **Nieuwe knop `XML`** naast `PDF` bij elke verkoopfactuur (op de
  facturenlijst, het factuuroverzicht en de klantkaart). Levert UBL 2.1 volgens
  PEPPOL BIS Billing 3.0.
- **Cent-exact.** De totalen worden uit de regels afgeleid met `utils/centen.ts`,
  zodat de XML intern consistent is (PEPPOL BR-CO-10 t/m BR-CO-15) en exact
  overeenkomt met de PDF.
- **Meerdere BTW-tarieven** in één factuur: één `TaxSubtotal` per combinatie van
  categorie en tarief, dus een factuur met 21% bier, 9% eten en 0% statiegeld
  klopt.
- **Kortingsregels worden documentkortingen** (`AllowanceCharge`) in plaats van
  regels met een negatieve prijs, die PEPPOL verbiedt (BR-27).
- **Creditnota's** komen als `CreditNote`-document met typecode 381 en een
  verwijzing naar de gecrediteerde factuur; negatief opgeslagen bedragen worden
  omgeklapt naar positief zoals PEPPOL vereist.
- **Controle vóór de download**: ontbreken er verplichte gegevens (BTW-nummer,
  land, plaats, PEPPOL-ID), dan meldt de app precies wat er mist. Doorgaan mag —
  de gebruiker weet zelf of de ontvanger streng valideert.

### Toegevoegd — BTW-categoriecodes en landcode

Een tarief van 0% zegt niets over de reden: binnenlands nultarief,
intracommunautaire levering, export buiten de EU of verlegde heffing zijn vier
verschillende dingen, en een e-factuur moet dat onderscheid maken.

- **Landcode op de klantkaart** (keuzelijst met de landnaam in de taal van de
  gebruiker, leeg = binnenland), ook in het snelle klantformulier op de
  boekhoudpagina.
- **Automatische categorie-afleiding**: tarief > 0 → `S`; 0% binnenland → `Z`;
  0% naar een EU-afnemer mét BTW-nummer → `K` met VATEX-EU-IC; 0% buiten de EU →
  `G`. Een expliciete categorie op de factuurregel gaat altijd vóór.
- **Land en PEPPOL-ID van de brouwerij** onder Instellingen → Brouwerij; het
  PEPPOL-schema wordt uit de vorm van het ID afgeleid (0106 bij KvK, 9944 bij
  een Nederlands BTW-nummer).
- Nieuwe pure logica in `utils/btwCategorie.ts` en `utils/ubl.ts`, met 55 tests.

---

## [1.11.89] — 2026-08-10

### Verbeterd — handmatige metingen zichtbaar in de batch-flow, SG leesbaar in de grafiek

De batch-flow toonde bij Vergisten en Conditioneren wel de invoervelden en de
fermentatiegrafiek, maar niet de metingen zelf: je kon niet terugzien wát je
had ingevoerd, laat staan een verkeerde meting weghalen. Dat kon alleen nog op
de oude Batches-pagina.

- **Metingenlogje onder de grafiek** in beide fasen, hetzelfde overzicht als op
  de oude pagina: datum/tijd, SG, pH, °C en opmerking, nieuwste bovenaan, met
  een kruisje om een meting te verwijderen. De automatische sensormetingen
  (elke 10 minuten) staan standaard verborgen achter de schakelaar
  "Automatisch tonen", zodat je eigen metingen niet ondersneeuwen. Bij duizenden
  auto-metingen worden de nieuwste 250 rijen getoond.
- **Eén component voor beide pagina's.** De oude Batches-pagina gebruikt
  hetzelfde logje (`components/batch/MetingLog.tsx`), dus de twee overzichten
  kunnen niet meer uit elkaar lopen.
- **Tellingen gaan over handmatige metingen.** De stap "Metingen" telde alle
  metingen mee en zette daardoor een betekenisloos getal van honderden neer.

### Opgelost — SG bleef onzichtbaar bij hoveren over de fermentatiegrafiek

De grafiek koos onder de cursor simpelweg de dichtstbijzijnde meting. Met een
automatische temperatuurmeting per 10 minuten tegenover een handmatige
SG-meting per dag landde je daardoor vrijwel altijd op een temperatuurpunt: de
tooltip toonde alleen `°C` en het SG was in de praktijk niet af te lezen.

- **SG-metingen trekken de cursor aan.** Ligt er een SG-meting dicht in de
  buurt, dan wint die van een auto-punt dat toevallig dichterbij staat — je
  hoeft niet exact op de stip te mikken.
- **Anders komt het SG als context mee.** Hover je op een temperatuurmeting,
  dan zet de tooltip de dichtstbijzijnde SG-meting eronder, mét het tijdstip
  waar hij vandaan komt, en krijgt dat punt een gestippeld ringetje.
- **Ringetjes op het gehoverde punt** in elke lijn (SG/°C/pH) en een tooltip
  die meegroeit met de langste regel.
- De keuzelogica zit als pure functie (`kiesHoverMeting` in
  `utils/metingen.ts`) onder de Vitest-suite.

---

## [1.11.88] — 2026-08-08

### Opgelost — "Push mislukt: WC 502" vertelt nu wat er misging

De WooCommerce-voorraadpush eindigde bij elke storing in dezelfde kale melding:
`⚠ Push mislukt: WC 502`. Die 502 kwam niet van de webshop maar van onze eigen
proxy, die élke netwerkfout — time-out, onbekende hostnaam, stuk certificaat,
geweigerde verbinding — tot dezelfde status platsloeg. De client las bovendien
`message` uit het antwoord terwijl de proxy `error` stuurt, waardoor zelfs de
generieke tekst verdween. Er was dus niet te zien of de winkel traag was, de
URL fout stond of de API-sleutels niet meer werkten.

- **Oorzaak in de melding.** De proxy classificeert de netwerkfout
  (`timeout`, `dns`, `tls`, `certificaat`, `verbinding`) en de app vertaalt die
  naar een melding met een handelingsperspectief — bijvoorbeeld "Webshop-adres
  niet gevonden — controleer de URL bij Instellingen". Een fouttekst van
  WooCommerce zelf komt er achter te staan. Een time-out geeft nu 504 in plaats
  van 502.
- **Ruimere time-out + herkansing.** Een product-PUT kreeg 8 seconden; op
  gedeelde hosting haalt WooCommerce dat regelmatig niet. Dat is nu 20 seconden
  en een tijdelijke storing (time-out, verbroken verbinding) wordt één keer
  opnieuw geprobeerd. Beide calls zijn idempotent, dus dat is veilig; een echt
  antwoord van de winkel (401, 404, 500) gaat ongewijzigd door zonder
  herkansing.
- **Eén kapotte SKU stopt de push niet meer.** De push liep artikel voor
  artikel en brak bij de eerste fout af — alle artikelen daarna kregen hun
  voorraad niet, zonder dat de melding verklapte wélk artikel faalde. Fouten
  worden nu per artikel opgevangen en gelogd; de melding sluit af met
  "3 bijgewerkt, 2 mislukt: …" en blijft rood zolang er iets misging.
- Ook de bestellingenimport en het ophalen van jaaromzet voor de BTW-aangifte
  tonen de nieuwe melding; drie hardgecodeerde Nederlandse teksten in de
  pushmelding zijn naar i18n verhuisd (alle 5 talen).

### Technisch

- Nieuw: `src/utils/wcFout.ts` (pure vertaling status + body → melding) met
  `src/utils/__tests__/wcFout.test.ts`
- `server.py`: `_wc_oorzaak()` + herkansingslus in `_wc_request()`,
  constanten `WC_TIMEOUT`/`WC_POGINGEN`/`WC_RETRY_PAUZE`
- pytest: `TestWooCommerceProxy` (classificatie, herkansing, doorgeven van
  HTTP-antwoorden)

---

## [1.11.87] — 2026-08-04

### Toegevoegd — Reinigingsvinkje op de batch legt de ontsmetting overal vast

"Fermentor voorbereid, gesteriliseerd en gelabeld" aanvinken was tot nu toe
alleen een vinkje op de batch: de tank bleef in HACCP → Reiniging op zijn oude
status staan, er kwam geen regel in het tankreinigingslogboek en het
schoonmaakschema zag de uitvoering niet. Bij een controle is een vinkje op een
batch geen bewijs van reiniging — de logboeken zijn dat wel.

Zo'n vinkje registreert nu in één keer op alle plekken waar de ontsmetting
vastgelegd kan worden:

- **Reinigingsstatus van de tank** (`tank_statussen`) — de tank van de batch
  gaat op Ontsmet, zodat de "tank is niet ontsmet"-blokkade vanzelf opgelost is.
- **Tankreinigingslogboek** (`tank_reinigingslog`) — regel met datum, uitvoerder,
  nieuwe status, batch en taak; oorzaak `batch_checklist` (zichtbaar in
  HACCP → Reiniging → Tankreiniging).
- **HACCP-schoonmaakschema** (`haccp_schoonmaak_log`) — een uitvoering op elke
  actieve schoonmaaktaak die aan die tank hangt, plus op een taak die expliciet
  aan de batchtaak is gekoppeld (bijv. de afvullijn bij een botteldag-vinkje).
- Daarnaast, zoals voorheen, het batchlogboek en de audittrail.

Details:

- **Instelbaar per batchtaak** (Instellingen → Batch-taken): per check-item kies
  je of het vinkje *Schoon* of *Ontsmet* vastlegt (of niets) en aan welke
  HACCP-schoonmaaktaak het gekoppeld is. Het fermentor-item staat standaard op
  Ontsmet — ook bestaande installaties, via een legacy-koppeling op de labelKey.
- In de checklist staat een groen label achter zulke taken, en na het aanvinken
  een melding met precies wat er is vastgelegd.
- **Geen dubbele registraties:** opnieuw aanvinken van dezelfde taak schrijft
  niets bij. Uitvinken haalt niets weg — een registratie in een logboek is
  bewijs en wordt niet stil verwijderd.
- **Geen registratie zonder uitvoerder:** is er geen gebruiker bekend (HA-ingress
  of directe login), dan wordt er niets geschreven en volgt een melding. Een
  logboekregel zonder naam is bij een controle niets waard.
- Nieuwe pure logica in `src/utils/ontsmetting.ts` met een eigen testsuite.

---

## [1.11.86] — 2026-08-03

### Toegevoegd — Ingrediënten afboeken uit meerdere lots in de nieuwe batchflow

De afboek-lijst in de nieuwe batchflow kon per regel wel een lot kiezen, maar
alles wat het werken met meerdere lots prettig maakte zat nog alleen op de oude
Batches-pagina. Dat is nu overgezet en op punten verbeterd.

- **Lot-keuze op FEFO** — de lots staan gesorteerd op houdbaarheidsdatum
  (first-expired-first-out), met de THT en de beschikbare hoeveelheid
  **omgerekend naar de eenheid van de regel** in de optie. Een lot dat de hele
  hoeveelheid niet dekt krijgt een `⚠`.
- **Deelafboeking** — dekt het gekozen lot maar een deel, dan meldt de regel
  "⚠ slechts {n} beschikbaar" en heet de knop `📦 Boek {n} {eenheid}`. Afboeken
  boekt dat lot leeg en laat automatisch een restregel achter voor een volgend
  lot. De restregel neemt de brouwkundige velden (α, tijdstip, temperatuur,
  extract) mee, zodat het hop-/moutschema blijft kloppen.
- **Groepering per ingrediënt** — regels die over meerdere lots verdeeld zijn
  staan samen onder één kop met de totale hoeveelheid, "✓ {n} afgeboekt",
  "nog {n} te gaan" of "volledig afgeboekt" en de totale kosten.
- **Recept-afwijking** — wijkt het totaal van een ingrediënt af van het recept,
  dan staat er subtiel `≠ recept: {n} {eenheid}` bij.
- **α uit het lot** — bij een hop-regel neemt de lot-keuze het alfazuur van het
  gekozen lot (of van het ingrediënt) over, zoals op de Batches-pagina.
- **Regel verwijderen met terugboeking** — een al afgeboekte regel verwijderen
  boekt de hoeveelheid terug op het lot en legt dat vast in het voorraadlog
  (na bevestiging, met lotnummer in de vraag).
- **Ingrediënt direct aanmaken** — een receptregel zonder catalogus-match kan
  naast koppelen nu ook met één klik als ingrediënt worden aangemaakt, zodat er
  lots aan gehangen kunnen worden.
- De voorraadcheck volgt nu ook de naam-match (niet alleen een expliciete
  koppeling), zodat de chip niet onnodig "niet aan voorraad gekoppeld" meldt.

---

## [1.11.85] — 2026-08-03

### Opgelost — WooCommerce-import: verzendkosten, afgeronde orders en merch

Drie gaten in de orderimport die samen zorgden dat webshoporders niet klopten.

**1. Verzendkosten en toeslagen ontbraken.** WooCommerce zet die niet in
`line_items` maar in `shipping_lines` en `fee_lines`; de import keek alleen
naar `line_items`. Elke geïmporteerde order was dus structureel goedkoper dan
de order in de winkel en de factuur klopte niet met wat de klant betaalde.
Verzendkosten komen nu binnen als 🚚-regel en toeslagen als vrije regel, met de
bedragen die WooCommerce zelf berekende (cent-exact, geen kasverschil).

**2. Afgeronde orders kwamen nooit binnen.** De import vroeg alleen
`processing` en `pending` op. Merch (en alles wat de webshop direct afrondt)
staat meteen op `completed` en werd daardoor overgeslagen. Standaard worden nu
alle vier de statussen opgehaald — instelbaar bij Instellingen → Integraties →
WooCommerce, met een optionele *"alleen orders vanaf"*-datum om oude historie
buiten de import te houden. De import pagineert nu ook (100 orders per pagina).

**3. Merch blokkeerde de order.** Elke regel werd als bierregel geïmporteerd en
moest dus uit de biervoorraad gepickt worden — voor een T-shirt kan dat nooit,
waardoor zo'n order nooit afgerond kon worden. Regels die niet aan een eigen
artikel, product of batch te koppelen zijn komen nu binnen als vrije regel
(wél op de factuur, geen picking) en worden na de import gemeld. Een order
zonder te picken regels is direct af te ronden. Met de nieuwe ⇄-knop op een
orderregel wissel je zelf tussen bierregel en vrije regel.

Bijvangst: de artikelherkenning kijkt nu eerst in de productartikelen van de
productpagina (waar de SKU's tegenwoordig staan) in plaats van alleen in de
oude artikelenlijst, waardoor verpakking, prijs en BTW-tarief vaker
automatisch goed staan.

---

## [1.11.84] — 2026-08-03

### Verbeterd — Artikelen op mobiel bewerkbaar + instelbaar standaard BTW-tarief

**Artikelen/SKU's op een telefoon.** De artikelentabel op de productpagina was
negen kolommen breed; op mobiel liep die buiten de kaart waardoor de bewerk- en
verwijderknoppen letterlijk onbereikbaar waren. Onder `sm` staat er nu een
kaartweergave per artikel met dezelfde gegevens en volwaardige *Bewerken*- en
*Verwijderen*-knoppen. Het artikelformulier staat op mobiel in één kolom met
ruimere invoervelden, en het BTW-veld is een keuzelijst met de actieve tarieven
geworden in plaats van een vrij getalveld.

### Toegevoegd — Standaard BTW-percentage in de instellingen

Instellingen → Financieel → BTW-tarieven heeft een keuze **standaard
BTW-percentage** gekregen (standaard **21%**). Dat tarief wordt voorgesteld bij
een nieuw artikel, een nieuwe kassabon-/orderregel en bij WooCommerce-orders
zonder eigen tarief. Een uitgeschakeld tarief wordt nooit voorgesteld.

---

## [1.11.83] — 2026-08-02

### Opgelost — Nieuwe maand kwam niet op de accijnspagina, afboekingen kwamen er nooit

Twee gaten die samen zorgden dat een afboeking nergens in de aangifte terugkwam.

**1. De lopende maand verscheen pas bij de eerste boeking.** De maandkaarten op
de accijnspagina werden volledig afgeleid uit bestaande accijnsrecords: geen
record in augustus = geen kaart augustus. In de eerste dagen van een nieuwe
maand leek de reeks dus stil te staan. De lopende maand staat er nu altijd bij,
ook zonder boekingen, met de melding *"Nog geen accijnsboekingen in deze maand"*
— zo kan er ook een nulaangifte doorlopen worden.

**2. Een afboeking met reden 'vermis' boekte geen accijns.** De afboekflow
berekende de accijns wel, maar bevroor die alleen als voorcalculatie op het
afboekingsrecord (voor de kostprijs). Er ontstond nooit een accijnsboeking,
terwijl een vermissing fiscaal een onttrekking aan de schorsingsregeling is.
Vanaf nu levert `vermis` een echte accijnsboeking op — zowel bij het handmatig
afboeken op de productpagina als bij een geteld tekort in de inventarisatie.
`vernietiging` (eigen douaneflow, met toestemming vervalt de schuld) en
`overig` (o.a. het inventarisatie-overschot) blijven ongemoeid.

- Accijnsregels tonen hun herkomst: een badge **Vermissing** of **Verplaatsing**
  naast de biernaam; een gewone uitlevering blijft ongelabeld.
- Periode-lock: een vermissing kan niet meer geboekt worden in een maand
  waarvan de aangifte al is ingediend of betaald — dat zou de aangiftecijfers
  stil veranderen.
- Nieuwe pure logica in `src/utils/afboeking.ts` met tests: welke afboekreden
  accijnsplichtig is, het bouwen van het accijnsrecord (tarief op de brouwdatum,
  net als bij een AGP-verplaatsing) en de maandindeling van de accijnspagina.
- De maandsleutel wordt nu uit de datumstring gesneden in plaats van via
  `new Date()`, gelijk aan de periode-lock — voorkomt dat weergave en lock in
  een westelijke tijdzone een maand uit elkaar lopen.

---

## [1.11.82] — 2026-07-31

### Toegevoegd — Tankreiniging vastleggen (dat kon nergens)

De reinigingsstatus van een tank ging automatisch naar **Vuil** zodra een batch
hem verliet, maar geen enkel scherm zette hem ooit terug op Schoon of Ontsmet.
Een tank die één keer leeg was gekomen bleef dus voor altijd vuil, terwijl de
batchflow bij het starten van de vergisting wél waarschuwt dat de tank niet
ontsmet is. Hoofdstuk 6 van het handboek vraagt om aantoonbare reiniging —
zonder registratiescherm is daar niets van aan te tonen.

- De vrije-tankkaart op het productiedashboard heeft **+ Reiniging vastleggen**:
  status (ontsmet / schoon / vuil), datum, uitvoerder, middel, CIP-vinkje en een
  opmerking. Zonder uitvoerder kan er niet opgeslagen worden — een regel zonder
  naam is bij een controle niets waard.
- De registratie schrijft naast de status ook de **log-entry** die in
  HACCP → Reiniging → Tankreiniging het bewijs vormt, met oorzaak *handmatig*
  naast de bestaande automatische *batch verliet tank*-regels.

### Gewijzigd — Volledige tankkaart voor vrije tanks

- Vrije tanks stonden als smalle pil onder de actieve tanks; ze hebben nu
  dezelfde kaart als een tank met bier erin: tankvisual, naam, status, soort,
  inhoud en sinds wanneer de status geldt.
- Onder de status staat de laatste reiniging (datum, wie, welk middel), zodat je
  aan de kaart ziet of "ontsmet" van gisteren of van maart is.
- Het tankreinigingslogboek had "Alle statussen" als kolomkop staan; dat is nu
  gewoon *Status*.

## [1.11.81] — 2026-07-31

### Gewijzigd — HACCP-pagina afgeslankt van elf naar zes tabbladen

De pagina is een register: registreren gebeurt daar waar de handeling
plaatsvindt (vrijgave, sluit- en etiketcontrole in de batchflow, tankreiniging
bij de tank). De indeling volgde nog de datasleutels in plaats van de vraag die
je stelt.

- **Tab "CCP Monitoring" is weg.** De vier generieke CCP-definities
  (kooktemperatuur, koelsnelheid, vergistingstemperatuur, pH wort na koelen)
  waren van vóór het handboek: dat kent CCP 1 (vrijgave), CCP 2 (sluitcontrole)
  en CCP 3 (etiketcontrole), en die vier waarden staan al in de brouwdagstappen
  en de gistmetingen. Twee tabbladen die allebei "CCP" heetten met een
  verschillende betekenis is er nu één: **Kritische punten**.
- De definities worden bij het opstarten éénmalig **uitgezet, niet verwijderd**
  (opschoning v4): bestaande metingen blijven in de data en wie ze toch wil
  gebruiken zet ze in Instellingen → Batchtaken weer aan. Daarmee vervalt ook de
  tweede definitie-editor, die bij elke opslag de hele batch-takenlijst
  herschikte en de vertaalsleutel van standaardtaken wiste.
- **Schoonmaak + Tankreiniging → Reiniging** (schoonmaaktaken / logboek /
  tankreiniging) en **Waterkwaliteit + Ongedierte + Opleidingen → Registers**.
  CAPA is een sublijst onder Kritische punten geworden, want elke afgekeurde
  controle en elke afwijking komt daar terecht. Er verdwijnt geen registratie —
  alleen de tabbalk die op mobiel over twee regels brak.
- **Dashboard toont wat aandacht vraagt.** In plaats van twaalf kaarten waarvan
  er meestal elf groen zijn: kaarten voor de punten die openstaan, de rest als
  één rij "in orde"-chips. Staat alles goed, dan zegt het scherm dat in één
  regel.
- Het verwijderen van een schoonmaaktaak vroeg om bevestiging met een
  hardgecodeerde Nederlandse tekst; die loopt nu via i18n.

### Toegevoegd — Lege tanks blijven op het productiedashboard staan

- Een tank verdween van het dashboard zodra hij leeg was — precies het moment
  waarop de vraag "is hij al schoon?" gaat spelen. Onder **Actieve tanks** staat
  nu **Vrije tanks**, met per tank de reinigingsstatus (vuil / schoon / ontsmet)
  en sinds wanneer die geldt. Een tank die nooit geregistreerd is toont
  *status onbekend* — niet aantoonbaar schoon is geen schoon.
- Vuile tanks staan vooraan, daarna onbekend, dan schoon en ontsmet.

## [1.11.80] — 2026-07-31

### Gewijzigd — Geen kroondiameter-meting in de sluitcontrole

- De meting van de kroondiameter na aankrullen (mm, met een kritische grens uit
  de leverancierspecificatie) is er weer uit, inclusief het instellingenveld
  ervoor. Hij vroeg om een schuifmaat en een opgevraagde specificatie voordat je
  een sluitcontrole kon vastleggen.
- De sluitcontrole bij fles houdt de twee controles die niets kosten:
  **flesmond gaaf** en de **draaitest**. Beide keuren de controle af als ze niet
  in orde zijn, met dezelfde blokkade van alles sinds de laatste goedkeuring.

## [1.11.79] — 2026-07-31

### Opgelost — CCP 2 was op blik gemodelleerd, terwijl er op fles wordt afgevuld

Het HACCP-handboek (§9.2 en bijlage A.8) beperkt de reikwijdte tot glazen fles
en fust; blik valt er expliciet buiten. De sluitcontrole vroeg tot nu toe alleen
een visuele beoordeling plus een omkeerproef — een blikcontrole. Daarmee waren
juist de twee fouten onbeheerst die bij kroonkurk níét vanzelf opvallen.

- De sluitcontrole vraagt bij fles nu ook: **flesmond gaaf** (een schilfer maakt
  een gasdichte sluiting onmogelijk én levert glas in het product op),
  **draaitest** (kurk draait met de hand niet mee) en de **kroondiameter na
  aankrullen** in mm.
- De kroondiameter wordt getoetst aan een **kritische grens** die je in
  Instellingen → HACCP invult, uit de specificatie van je kroonkurkleverancier.
  Buiten de grens = afgekeurd, met dezelfde blokkade van alle verpakkingen sinds
  de laatste goedkeuring. Zolang de grens niet is ingevuld meldt het formulier
  dat, en blijft de meting optioneel — een getal zonder specificatie geeft
  schijnzekerheid.
- De meting wordt vastgelegd mét de grens waaraan getoetst is, zodat een latere
  kroonkurkpartij met andere maten het oordeel van toen niet verandert.
- Welke verpakkingstypen als kroonkurk gelden staat in de instellingen
  (standaard alles met "fles"), net als bij de omkeerproef.

### Toegevoegd — Tussencontroles bij het achteraf vastleggen

- Het achteraf-formulier schreef alleen een start- en een eindcontrole weg,
  terwijl het handboek elk halfuur een sluitcontrole vraagt. Je kunt nu per
  tussencontrole een tijdstip toevoegen; die worden als losse registraties
  vastgelegd, elk met hun eigen moment.
- Komt het aantal niet uit op het halfuurritme van de sessie, dan meldt het
  formulier hoeveel controles er bij die sessieduur horen. Het vult ze
  **niet** zelf aan: controles verzinnen die niemand gedaan heeft is het
  tegenovergestelde van bewijs.
- Een afgekeurde controle kan niet achteraf worden vastgelegd — daar horen een
  corrigerende maatregel en een blokkade bij, en die lopen via de gewone
  sluitcontrole. Het formulier zegt dat nu ook.

## [1.11.78] — 2026-07-30

### Toegevoegd — Een afvulsessie achteraf vastleggen

- Tijdens het afvullen heb je je handen vol: er wordt niets live ingetikt. Het
  scherm ging er tot nu toe wél van uit dat je meetypte — sessie starten,
  startcontrole, elk halfuur een controle, per afvulling registreren.
- **Nu** staat bovenaan het sessieblok de keuze **Achteraf vastleggen** (de
  standaard) of **Live meelopen**. Achteraf is één formulier: product,
  verpakking, aantal, datum, begin- en eindtijd, en de vinkjes van de controles
  die je hebt gedaan. Eén knop schrijft in één keer weg:
  - de afvulsessie (meteen afgesloten, met lotcode en berekende THT),
  - de sluitcontrole bij start én eind (CCP 2),
  - de etiketcontrole met allergenenvergelijking (CCP 3),
  - de afvulling zelf, inclusief verpakkingsvoorraad, accijns-voorcalculatie en
    logregels.
- Controles krijgen een veld **uitgevoerd op**: het moment waarop de controle
  is gedáán. De blokkadevensters en de halfuurherinnering rekenen daarmee, niet
  met het invoermoment. De paraaf (wie, wanneer vastgelegd) blijft automatisch
  — achteraf invoeren mag, de paraaf vervalsen niet.
- Wat blijft blokkeren: geen vrijgave (CCP 1), geen bevestigde reiniging, en
  allergenen op het etiket die niet met het recept overeenkomen. Een afgekeurde
  sluitcontrole vastleggen kan alleen via de live-route, want daar hoort een
  CAPA en een blokkade van de betrokken verpakkingen bij.

## [1.11.77] — 2026-07-30

### Gewijzigd — De afvulfase is één checklist geworden

- De fase **Afvullen** bestond uit drie stapkaarten met daarin nog eens losse
  panelen: hygiënelijst, sessieblok met sessiekop, afvulformulier, CCP 2, CCP 3,
  afvullijst en verliesregistratie — allemaal tegelijk in beeld voor een
  handeling die neerkomt op "zoveel stuks van dit bier".
- **Nu:** één checklist met zes gelijkwaardige regels, waarvan er één tegelijk
  openstaat:

  ```
  ○ Hygiëne                    0/9
  ○ Afvulsessie met lotcode    L2431-B1, L2431-B2
  ✓ Sluitcontrole (CCP 2)      21:17 · volgende over 30 min
  ○ Etiketcontrole (CCP 3)
  ✓ Afvullingen geregistreerd  4 — 299,6 L
  ✓ Tank leeg                  0,0 L
  ```

- De CCP's zijn dus gewoon regels in dezelfde lijst in plaats van aparte
  panelen; ze verschijnen zodra er een sessie loopt en tonen in hun regel wat
  er te melden valt (laatste controle, herinnering, aantal).
- Zonder eigen keuze staat de regel open die aan de beurt is: draait er een
  sessie met controles op orde, dan is dat het afvullen zelf — de handeling die
  je herhaalt. Anders de eerste regel die nog niet af is.
- De afvulfase staat nu over de volle breedte in plaats van in een kolom van de
  halve breedte.
- Niets verandert aan wat er wordt vastgelegd: dezelfde registraties, dezelfde
  append-only opslag, dezelfde blokkades.

## [1.11.76] — 2026-07-30

### Toegevoegd — Vinkje "gecontroleerd" bij de etiketallergenen per product

- HACCP → Allergenen → *Allergenen op het etiket* heeft er een kolom
  **Gecontroleerd** bij. Vermeldt een etiket geen allergenen, dan leg je dat nu
  met één vinkje vast; voorheen moest je een willekeurig allergeen aan- en weer
  uitzetten om de lijst als "gecontroleerd, leeg" op te slaan.
- Het vinkje weer uitzetten maakt het product opnieuw onbekend (inclusief de
  aangevinkte allergenen) — dan blokkeert de etiketcontrole weer met "etiket
  onbekend" in plaats van met een valse allergeenfout.

## [1.11.75] — 2026-07-30

### Opgelost — Twee verpakkingstypen tegelijk afvullen op de batchpagina

- Een afvulsessie draagt één verpakkingstype (de sluitcontrole hoort bij dat
  type), maar er kon per batch slechts **één** sessie tegelijk openstaan. Wie
  dezelfde tank in fust én blik afvulde moest de eerste sessie eerst helemaal
  afsluiten — inclusief eindcontrole en etiketcontrole — voordat het tweede
  formaat aan de beurt was. In de praktijk staat de canner naast de fustvuller
  en loopt dat door elkaar; het tweede verpakkingstype kon dus feitelijk niet
  geregistreerd worden.
- **Nu:** per verpakkingstype loopt een eigen sessie, en die sessies staan
  naast elkaar open. Boven het afvulblok staat een rij met de lopende sessies
  (lotcode + verpakking + aantal registraties); de gekozen sessie bepaalt het
  afvulformulier, de lotcode, de THT en de CCP 2-/CCP 3-panelen. Met
  **Andere verpakking afvullen** start je er eentje bij.
- Geblokkeerd blijft alleen wat niet herleidbaar is: een **tweede open sessie
  op hetzelfde verpakkingstype**. Elk verpakkingstype houdt zo zijn eigen
  lotcode en zijn eigen sluitcontroles.
- Bij het wisselen van sessie beginnen de controleformulieren weer bij de
  **startcontrole**, zodat de nieuwe sessie niet per ongeluk als halfuur-
  controle wordt vastgelegd (en het afvullen daar geblokkeerd blijft).
- De stap **Afvullen** is pas afgerond als álle sessies van de batch afgesloten
  zijn; de checklist toont de lotcodes van alle lopende sessies.

## [1.11.74] — 2026-07-30

### Opgelost — Traceerbaarheid vond de afnemer van webshop- en handmatige orders niet

- Een uitlevering kreeg zijn afnemer uit het veld **Bestemming** in het
  pick-/afrondscherm. Dat veld werd alleen getoond bij **export** — bij een
  binnenlandse levering was het niet eens zichtbaar, dus bleef het leeg. Elke
  geleverde webshop- of handmatige order kwam daardoor in de traceerbaarheid
  terecht als "geleverd zonder afnemer": niet in de afnemerslijst, en als gat
  in de massabalans. Alleen kassaverkopen kwamen er wél in, omdat de kassa de
  klantnaam zelf meegaf.
- **Bij de bron:** blijft het bestemmingsveld leeg, dan wordt nu de klant van
  de order vastgelegd (bedrijfsnaam, anders de naam) plus het adres uit de
  live klantkaart. Bij export wint een ingevulde afwijkende geadresseerde,
  zoals voorheen. Bij een binnenlandse levering toont het scherm welke afnemer
  wordt vastgelegd.
- **Bij het lezen:** de traceerfunctie leidt de afnemer nu ook af via de
  pickregel → bestelling wanneer hij niet op de uitlevering staat. Zo komen
  ook de al geboekte leveringen van vóór deze versie gewoon terug bij een
  terugroepactie — met contactgegevens uit de klantkaart. Een uitlevering die
  aan geen enkele order hangt (toonbank, proeverij) blijft terecht als gat
  gemeld.
- Het bestemmingsformulier wordt voortaan leeggemaakt bij het wisselen van
  order; een geadresseerde van een vorige exportorder kon anders blijven
  hangen en de volgende uitlevering op de verkeerde afnemer boeken.
- 8 nieuwe tests.

---

## [1.11.73] — 2026-07-30

### Opgelost — Traceerbaarheid vooruit vond nooit iets

- De traceerfunctie zocht op een veld (`lotnr`) dat de app helemaal niet
  vult: lots die via een inkoopfactuur binnenkomen krijgen `lotnummer`.
  Zoeken op het lotnummer van je leverancier gaf daardoor **altijd** "geen
  resultaten", en in de lijst en het recallrapport bleef de lotkolom leeg.
  Beide schrijfwijzen worden nu gelezen; staat er helemaal geen
  leverancierslotnummer, dan valt de aanduiding terug op het interne nummer.

### Toegevoegd — Traceerbaarheid & recall volgens hoofdstuk 11

Traceerbaarheid is geen zoekfunctie maar een aantoonbaar beheerste procedure.
De tab deed tot nu toe alleen het zoeken; de verantwoording eromheen ontbrak.

- **Lotcodes in beide richtingen.** Zoeken op een ingrediëntlot liep vooruit
  niet verder dan de batch. Bij een terugroepactie heb je dan niets om aan je
  afnemers door te geven — de code staat immers op de verpakking. Beide
  richtingen komen nu uit bij dezelfde lotcodes (`L2431-B1`), afnemers en
  massabalans; dat is precies wat artikel 18 van Verordening (EG) 178/2002
  met "één stap terug en één stap vooruit" bedoelt.
- **Massabalans.** Per gevonden partij: afgevuld, geleverd aan bekende
  afnemers, geleverd zonder afnemer (toonbank), eigen gebruik, afgeboekt,
  nog op voorraad, geblokkeerd — en het percentage dat daarmee verantwoord
  is. Wat niet verantwoord is, ligt bij een onbekende afnemer in de handel.
- **Traceergaten worden gemeld.** Ingrediëntregels zonder lotkoppeling, lots
  zonder leverancierslotnummer, afvullingen zonder lotcode en uitleveringen
  zonder afnemer komen als expliciete regel terug. Een rapport dat zijn eigen
  gaten verzwijgt is gevaarlijker dan geen rapport.
- **Afnemers met contactgegevens.** De afnemerslijst bevat nu e-mailadres,
  telefoonnummer en adres uit de klantkaart, samengevoegd per afnemer, met de
  lotcodes die hij in huis heeft. Eigen gebruik telt niet als afnemer.
- **Traceeroefening vastleggen.** Een mock recall was tot nu toe alleen een
  afdruk; er bleef niets van staan. De oefening wordt nu vastgelegd met de
  bevroren omvang, de massabalans, de gaten, de doorlooptijd, de conclusie en
  een automatische paraaf. Slaagt hij niet — minder dan 100 % verantwoord,
  een traceergat of langer dan vier uur — dan komt er een openstaande
  maatregel bij. De registraties zijn server-side append-only.
- **Herinnering op het dashboard.** Een kaart toont de laatste oefening en de
  uiterste datum voor de volgende (standaard jaarlijks); is die verstreken,
  dan kleurt hij oranje. De inspectie-export heeft er een vierde sectie bij.
- **Kritische grenzen instelbaar** (beheer-only): interval van de oefening,
  maximale traceerduur en het minimaal te verantwoorden percentage.
- Het recallrapport begint nu met de terug te roepen lotcodes en bevat de
  massabalans, de traceergaten en de contactgegevens van de afnemers.
- 39 nieuwe tests; 55 vertaalsleutels in alle vijf talen.

---

## [1.11.72] — 2026-07-30

### Gewijzigd — Afvulsessie en afvulregistratie zijn één stap

- In de fase **Afvullen** stonden de **Afvulsessie** (lotcode, CCP 2, CCP 3) en de
  **Afvulregistratie** als twee losse stappen naast elkaar, terwijl het aan de
  afvuller één handeling is. Ze zitten nu in één stap **Afvullen**: het
  registratieformulier staat binnen de lopende sessie, direct onder de lotcode.
- De **verpakking** komt voortaan uit de sessie in plaats van dat je hem per
  afvulling opnieuw kiest — één sessie vult één verpakkingstype, want de
  sluitcontrole (omkeerproef, rolinstelling) hoort bij dát type. Net als de THT
  wordt hij alleen nog getoond. Zonder sessie (legacy-batch) blijft de keuze
  gewoon beschikbaar.
- **CCP 2** en **CCP 3** klappen vanzelf dicht zodra hun startcontrole er staat,
  zodat het registreren van afvullingen niet elke keer langs twee volle
  formulieren scrolt. De halfuur-herinnering blijft in de ingeklapte kop staan.
- De knop **Registreren** is nu zichtbaar geblokkeerd (met de reden erbij) zolang
  er geen sessie loopt of de startcontrole ontbreekt, in plaats van pas bij het
  klikken een melding te geven.
- De lijst met geregistreerde afvullingen blijft ook zonder lopende sessie
  zichtbaar.
- Opgelost: het label boven de verpakkingskeuze bij het starten van een sessie
  toonde de onvertaalde sleutel `FLOW_AFVULLEN_VERPAKKING`.

---

## [1.11.71] — 2026-07-29

### Gewijzigd — kassa houdt voorraad vrij voor open bestellingen en toont AGP-voorraad

- De kassa rekende voorraad die al voor open (nog niet gepickte) bestellingen
  gereserveerd is nog gewoon mee als verkoopbaar. Daardoor kon je aan de kassa
  bier aanslaan dat eigenlijk al beloofd was aan een openstaande bestelling. De
  kassa trekt die zachte reservering nu af — dezelfde regel als de
  Producten-pagina hanteert (bestellingen met status *nieuw*/*bevestigd*, het
  nog niet gepickte deel).
- Daarnaast toont elke productkaart bij een privé-/balieverkoop nu hoeveel er
  nog in de AGP (accijnsgoederenplaats) staat, als losse inforegel
  ("+N in AGP"). Die voorraad is niet verkoopbaar aan een privéklant — puur ter
  info. Bij een zakelijke klant telt de AGP-voorraad gewoon mee in het
  verkoopbare aantal, dus dan verdwijnt de aparte inforegel.

---

## [1.11.70] — 2026-07-29

### Opgelost — kassa toonde dubbele voorraad bij hernoemde/omgehangen bieren

- Als je (een deel van) de voorraad van een afvulling naar een ander product
  omhing (rebrand), bleef diezelfde voorraad in de kassa óók onder de oude
  biernaam staan. Het leek daardoor alsof je dubbele voorraad had. De kassa
  koppelde de afvulling namelijk nog steeds aan het oude product via de
  batchnaam en het oorspronkelijke product van de batch.
- De kassa volgt nu dezelfde regel als de Producten-pagina: een afvulling met
  een expliciet product hoort bij precies dát product. Voorraad die is omgehangen
  verschijnt alleen nog onder het nieuwe bier — geen dubbeltelling meer. Voorraad
  zónder gekoppeld product blijft (net als voorheen) op batchnaam matchen.

---

## [1.11.69] — 2026-07-27

### Opgelost — FG invullen telde niet mee als meting

- De FG die je in de vergistingsfase invulde bleef buiten de metingenreeks: de
  grafiek liet hem weg en de stabiliteitstoets (3 metingen binnen 0.001 over
  minimaal 48 uur) keek er niet naar. Je moest hetzelfde getal dus nóg een keer
  onder **Metingen** invoeren voordat de fase compleet werd. De FG wordt nu
  automatisch als SG-meting vastgelegd (`bron: 'fg'`): wijzigen werkt die
  meting bij, leegmaken haalt hem weg, en stond dezelfde meting vandaag al
  handmatig in de lijst dan komt er geen dubbel punt bij.
- De stap **FG-meting** vinkt nu af zodra de FG is ingevuld. De
  stabiliteitstoets was een verborgen tweede eis op diezelfde stap en is nu een
  zichtbaar eigen punt: de stapregel toont "SG stabiel" of "nog niet stabiel"
  en de stap blijft openstaan zolang de vergisting niet stabiel is.
- De hint onder het FG-veld noemde een niet-bestaande regel ("2 gelijke
  metingen") en beschrijft nu de echte drempel, plus dat je de FG niet apart
  hoeft in te voeren.
- Nieuwe pure helper `metingenMetFg` in `src/utils/metingen.ts` met testdekking.

---

## [1.11.68] — 2026-07-27

### Gewijzigd — Metingen in de batchflow netter uitgelijnd op mobiel

- Het invulblok voor een meting (SG, temperatuur, pH) stond op een smal scherm
  rommelig door elkaar: het tempveld zakte weg onder de andere velden en de
  knop **Meting toevoegen** kwam naast het pH-veld te staan. De drie velden
  staan nu in drie gelijke kolommen met de labels op één lijn, de HA-sensorknop
  hangt netjes onder het tempveld en de knop staat op volle breedte eronder.
  Vanaf tabletbreedte blijft de bestaande flexrij met vaste veldbreedtes.
- De sectie heet in beide fases voortaan gewoon **Metingen** — bij vergisten
  heette hij nog "SG-metingen" en bij conditioneren "Snelle meting".

---

## [1.11.67] — 2026-07-27

### Opgelost — Lege meetwaarde belandde als 0 in de fermentatiegrafiek

- Een meting in de batchflow waarbij je pH (of temperatuur) leeg liet werd als
  lege waarde opgeslagen en door de grafiek als **0** getekend: de pH-lijn dook
  naar de bodem en trok de as-schaal mee. Niet-ingevulde velden worden nu
  weggelaten en de grafiek toont er een gat in de lijn.
- De grafiek negeert ook bestaande metingen met zo'n lege waarde, dus reeds
  opgeslagen metingen worden meteen goed getekend — de tooltip laat die velden
  weg in plaats van `0` te tonen.
- Nieuwe pure helper `src/utils/metingen.ts` (`metingWaarde`, `heeftWaarde`,
  `metingWaarden`) met eigen testdekking als enige waarheidsbron voor
  "is dit meetveld ingevuld?".

---

## [1.11.66] — 2026-07-25

### Gewijzigd — Batchflow wordt de hoofd-'Batches'-pagina

- Het menu-item **Batchflow** heet nu **Batches** en staat vooraan; de oude,
  uitgebreide batches-pagina is hernoemd naar **Oude batches pagina** en blijft
  als vangnet bereikbaar in het Productie-menu.
- Alle knoppen/links die voorheen naar de (oude) batches-pagina of een batch
  navigeerden gaan nu naar de nieuwe Batches-flow (carbonatie-melding, de
  tankkaarten en 'Taken vandaag' op het dashboard, de product-batchlijst).
- **Nieuwe batch** (dashboard) en **Brouwen** (recept) openen nu het voorgevulde
  nieuwe-batch-scherm ín de flow.

### Toegevoegd — Tanktemperatuur van de sensor overnemen bij een meting

- Bij een SG-meting kun je in de **Batchflow** én op het **dashboard** de
  actuele **tanktemperatuur uit de Home Assistant-sensor** met één tik
  overnemen (🌡-knop).

### Toegevoegd — Ontbrekende Batches-functies overgenomen in de Batchflow

- **Batchgegevens bewerken**, **overhead-kosten invoeren**, **batch verwijderen**
  (met fiscale guard + cascade), **GN-code + SKU bij afvullen**, **recept opnieuw
  toepassen**, **logboek** en **tanktijd automatisch berekenen**.
- **Afgekeurd bier — Douane-vernietigingsflow** als gedeeld component
  (`VernietigingSection`) in de flow.
- CCP-metingen lopen via het aparte HACCP-systeem (bewust niet in de flow-taken).

---

## [1.11.65] — 2026-07-25

### Toegevoegd — Traceerbaarheid op lotcode

- Bij een terugroepactie heb je een verpakking in handen met een lotcode erop.
  De traceerbaarheidszoekfunctie accepteert die lotcode nu als ingang, naast de
  batchnaam en het batchnummer. Zoek je op één lotcode, dan blijft de omvang
  beperkt tot die ene afvulsessie in plaats van de hele batch — precies het
  verschil waarvoor de sessie-aanduiding is ingevoerd.
- Het recall-rapport vermeldt de betrokken afvulsessies met hun lotcode en
  houdbaarheidsdatum.

## [1.11.64] — 2026-07-25

### Toegevoegd — Halfuur-melding op de telefoon en instelbare kritische grenzen

- **Pushmelding sluitcontrole.** Tijdens een open afvulsessie stuurt de server
  een melding via Home Assistant zodra er langer dan het ingestelde interval
  geen sluitcontrole is geweest. Tijdens het afvullen sta je zelden bij het
  scherm; de teller in de app blijft daarnaast gewoon meelopen. Er volgt één
  melding per gemist moment, geen herhaling tot er een nieuwe controle is.
- **Kritische grenzen instelbaar.** Onder Instellingen → Brouwproces staan nu de
  waarden uit het voedselveiligheidsplan: stabiliteitsdagen per risicoklasse,
  de meetnauwkeurigheid en de forced-fermentation-marge, de houdbaarheids-
  termijnen, de alcoholgrens waarboven geen THT nodig is, en het interval van de
  sluitcontrole. Ook de standaardmarkering per ingrediënttype staat hier.
  Beheer-only — de server weigert een wijziging door een andere rol.

## [1.11.63] — 2026-07-25

### Toegevoegd — HACCP-dashboard, registers en inspectie-export

- **Dashboard.** Vier kaarten erbij: batches die op vrijgave wachten, open
  afvulsessies, geblokkeerde verpakkingen en afwijkingen deze maand. Elke kaart
  brengt je naar het bijbehorende register.
- **Register "Kritische punten".** Alle vrijgaven, afvulsessies (met hun
  sluit- en etiketcontroles) en afwijkingen, te filteren op periode. Alleen
  lezen — registreren gebeurt in de batchflow, op het moment zelf.
- **Inspectie-export.** Eén afdruk met alle registraties van de gekozen periode,
  in de drie secties die het handboek noemt. Bij een controle is de vraag niet
  of de brouwer weet hoe het moet, maar of aantoonbaar is dat het ook zo gedaan
  is.
- **Allergenenbeheer uitgebreid.** Per ingrediënt is nu vast te leggen of het een
  ongekookte of gepasteuriseerde toevoeging is; dat stuurt de risicoklasse en de
  houdbaarheid. Daarnaast een tabel met de allergenen zoals ze op het etiket van
  elk product staan — de bron waartegen de etiketcontrole vergelijkt. Producten
  waarvoor dat nog niet is vastgelegd zijn oranje gemarkeerd.

### Opgelost

- De notitieregel bij batch-allergenen was alleen-lezen en sloeg niets op.

## [1.11.62] — 2026-07-25

### Toegevoegd — Afvulsessie met lotcode, CCP 2 en CCP 3

- **Afvulsessie.** Afvullen gebeurt voortaan binnen een sessie met een eigen
  lotcode (`L2431-B1`). Starten kan alleen met een vrijgegeven batch en een
  bevestigde reiniging van de afvuller. De houdbaarheidsdatum wordt berekend
  uit producttype en alcoholgehalte en is overschrijfbaar met een verplichte
  reden; het THT-veld in het afvulformulier volgt de sessie.
- **CCP 2 — sluitcontrole.** Visuele beoordeling en omkeerproef (verplicht bij
  blik), met de aanleiding erbij. Na een verstelling van de canner moet de
  rolinstelling vastgelegd worden. Een teller vraagt elk halfuur om een
  controle.
- **Blokkade bij afkeur.** Wordt een controle afgekeurd, dan worden alle
  verpakkingen sinds de laatste goedkeuring geblokkeerd en komt er een
  openstaande maatregel bij. Geblokkeerd bier verdwijnt uit de webshopvoorraad
  en uit de orderpicking, maar blijft staan in de accijnsvoorraad — het is niet
  verkoopbaar, maar wel fysiek aanwezig.
- **CCP 3 — etiketcontrole.** Vergelijkt de allergenen uit de receptuur met die
  op het etiket van het gekozen product. Elk verschil blokkeert het vastleggen;
  doorgaan kan alleen via een afwijking met onderbouwing. Een product waarvan
  de allergenen nog niet zijn vastgelegd geeft een eigen melding in plaats van
  een valse allergeenfout.
- **Sessie afsluiten** kan pas met een sluitcontrole bij start én einde, geen
  openstaande afkeuring en minstens één etiketcontrole.

## [1.11.61] — 2026-07-25

### Toegevoegd — CCP 1: vrijgave voor afvullen, met harde blokkade

De eerste van de drie kritische beheerspunten is nu zichtbaar in de batchflow,
als sluitstuk van de conditioneerfase.

- **Automatisch bepaald, niet te vergeten.** Het vrijgaveblok toont zelf of de
  batch standaard of verhoogd risico is en waarom ("verhoogd risico door: verse
  aardbei"), hoeveel dagen de dichtheid stabiel is en hoeveel er vereist zijn.
  Bij verhoogd risico verschijnt de drukcontrole op het 30 °C-monster erbij.
- **Voorgesteld oordeel.** Het systeem stelt vrijgave voor of niet, met de
  redenen erbij. Je kunt het oordeel omzetten, maar naar "vrijgegeven" alleen
  via een afwijkingsregistratie met onderbouwing van minimaal 20 tekens. Die
  levert automatisch een openstaande maatregel op.
- **Harde blokkade.** Zonder vrijgegeven registratie kan de batch niet naar de
  fase Afvullen en kan er niet afgevuld worden — op de Batchflow-pagina én op
  de Batches-pagina. Anders dan de bestaande waarschuwingen is dit geen
  bevestiging die je kunt wegklikken.
- **Zichtbaar blijven.** Een vrijgave die onder afwijking is doorgedrukt toont
  dat ook wanneer de stap dichtklapt, zodat hij niet als een gewone vrijgave
  wegvalt.
- **Paraaf.** Wie en wanneer worden automatisch vastgelegd uit de door de
  server bevestigde gebruiker; die velden zijn niet handmatig invulbaar.
- Batches die al afgevuld waren vóór deze versie worden nooit geblokkeerd.
- 159 vertaalsleutels toegevoegd in alle vijf talen.

## [1.11.60] — 2026-07-25

### Toegevoegd — HACCP: de beslislogica achter de drie beheerspunten

Pure, geteste logica in `src/utils/haccp.ts` en `src/utils/afvulsessie.ts`.
Nog niet zichtbaar in de app; de schermen volgen hierna.

- **Risicoklasse per batch.** Vers fruit, hout en ongekookte adjuncten zetten
  een batch op verhoogd risico (7 dagen stabiel in plaats van 3). Dry-hop met
  gedroogde hop telt bewust niet mee — anders viel vrijwel elke gehopte batch
  in het zware regime.
- **Stabiliteit.** Telt hoeveel dagen de dichtheid onveranderd is; een daling
  buiten de meetnauwkeurigheid zet de teller terug op nul.
- **Vrijgave-oordeel (CCP 1).** Toetst stabiliteit, forced fermentation en —
  bij verhoogd risico — de drukcontrole op het 30 °C-monster, en stelt op grond
  daarvan vrijgave voor of niet.
- **Sluitcontrole (CCP 2).** Visuele beoordeling en omkeerproef; de omkeerproef
  is verplicht bij blik. Bij afkeur wordt bepaald welke verpakkingen sinds de
  laatste goedkeuring gemaakt zijn — bij twijfel ruimer dan krapper.
- **Etiketcontrole (CCP 3).** Vergelijkt de allergenen uit de receptuur met die
  op het etiket. Elk verschil blokkeert. Een product waarvan de allergenen nog
  niet zijn vastgelegd geeft een aparte melding, geen valse allergeenfout.
- **Lotcode en houdbaarheid.** `L2431-B1` per afvulsessie, en de THT volgens
  hoofdstuk 3.3: 9 maanden standaard, 6 met gepasteuriseerde purée, 3 met vers
  fruit of hout, geen THT vanaf 10 % vol. Maandeinden worden geklemd, zodat
  30 november plus 3 maanden eind februari wordt.
- **Afwijkingsregistratie.** De enige weg langs een blokkade: een onderbouwing
  van minimaal 20 tekens, met automatisch een openstaande maatregel erbij.

86 nieuwe tests.

## [1.11.59] — 2026-07-25

### Toegevoegd — HACCP kritische beheerspunten: datamodel en opslag

Eerste stap in het verweven van de drie kritische beheerspunten uit het
HACCP-handboek (Verordening (EG) 852/2004) in de operationele workflow:
CCP 1 vrijgave voor afvullen, CCP 2 sluitcontrole en CCP 3 etiketcontrole,
plus de afvulsessie met lotcode `L2431-B1`.

- Nieuwe datatypen: `HaccpVrijgave`, `AfvulSessie`, `SluitControle`,
  `EtiketControle`, `HaccpAfwijking`, `Paraaf`, `HaccpBijlage` en `HaccpInst`.
- Nieuwe datasleutels `haccp_vrijgaven`, `afvul_sessies`,
  `haccp_sluitcontroles`, `haccp_etiketcontroles`, `haccp_afwijkingen` en
  `haccp_instellingen`, inclusief plek in de Excel-back-up.
- De vier registratiesleutels zijn **server-side append-only**: een opgeslagen
  CCP-registratie is bewijs richting de NVWA en kan niet meer gewijzigd of
  verwijderd worden. Een correctie is een nieuwe registratie die naar de oude
  verwijst. `afvul_sessies` blijft muteerbaar, want een sessie wordt afgesloten.
- De kritische grenzen (`haccp_instellingen`) zijn beheer-only: de brouwer vult
  de registraties in, maar verschuift de grenzen niet.
- Ingrediënten kunnen gemarkeerd worden als toevoeging ná de kook
  (`ongekookt` of `gepasteuriseerd`); dat stuurt straks de risicoklasse van de
  batch en de houdbaarheidsdatum. Dry-hop met gedroogde hop telt bewust niet mee.
- Producten krijgen een eigen allergenenlijst en etiketversie als bron voor de
  etiketcontrole.
- Afvullingen krijgen een koppeling aan sessie en lotcode en kunnen geblokkeerd
  worden na een afgekeurde sluitcontrole. Geblokkeerd bier blijft meetellen in
  de accijnsvoorraad — het is niet verkoopbaar, maar wel fysiek aanwezig.

Nog geen zichtbare wijziging in de app; de schermen volgen in de volgende stappen.

## [1.11.58] — 2026-07-23

### Toegevoegd — Betalingsherinnering per e-mail versturen (met betaallink)

- Bij een openstaande factuur die de betaaltermijn is gepasseerd kun je de
  **herinnering/aanmaning nu ook per e-mail versturen** (nieuwe ✉-knop naast
  de bestaande PDF-knop). De herinnering-PDF gaat als bijlage mee.
- Net als bij de factuur kun je in het verzendvenster de **Mollie-betaallink**
  aanvinken: die komt als knop in de mail én als **QR-code op de
  herinnering-PDF**. Zo kan de klant direct online betalen.
- Bij verzenden wordt de factuurstatus automatisch bijgewerkt
  (herinnering → 2e herinnering → aanmaning), net als bij de PDF-knop.
- De herinnering-regeltabel en de PDF-opbouw zijn naar gedeelde helpers
  verplaatst (`buildHerinneringHTML`), zodat print en mail identiek zijn.

---

## [1.11.57] — 2026-07-23

### Opgelost — Logboek toonde het opgeslagen adres i.p.v. het gemailde adres

- Paste je in het verzendvenster een **ander e-mailadres** dan het adres uit
  de klantkaart, dan noteerde het logboek toch nog het oude, opgeslagen adres
  ("Factuur gemaild naar …"). De mail ging wél naar het aangepaste adres.
- De mailmodal geeft nu het **werkelijk gebruikte adres** terug, zodat het
  logboek van de bestelling en de klant het juiste adres vastlegt.

---

## [1.11.56] — 2026-07-23

### Gewijzigd — Factuurregels ook op de betalingsherinnering

- De **betalingsherinnering/aanmaning** toont nu dezelfde **factuurregels**
  (met BTW-overzicht en totalen) als de originele factuur, zodat de klant
  direct ziet waarvoor het openstaande bedrag is.
- De regeltabel is naar een gedeelde helper (`factuurRegelsHtml`) verplaatst
  die zowel de factuur als de herinnering gebruikt — één bron, altijd gelijk.

---

## [1.11.55] — 2026-07-23

### Gewijzigd — Compacte lay-out ook op pakbon en betalingsherinnering

- Dezelfde compacte kop als op de factuur is nu ook toegepast op de **pakbon**
  en de **betalingsherinnering/aanmaning**: het ontvangeradres (bezorg- resp.
  factuuradres) staat rechtsboven onder het documentnummer, op dezelfde grootte
  als de brouwerijgegevens — in plaats van in een groot grijs vak.
- Het ongebruikte `.kb`-vak (oude adres-box) is uit de gedeelde print-CSS
  verwijderd.
- De HACCP-recall en de batch-brief houden hun eigen indeling; dat zijn
  rapporten zonder brouwerij-/ontvangerkop, waar deze look niet op van
  toepassing is.

---

## [1.11.54] — 2026-07-23

### Gewijzigd — Compactere factuurlay-out (meer ruimte)

- De **klantgegevens** staan nu rechtsboven op de factuur, direct onder het
  factuurnummer en op dezelfde grootte als de brouwerijgegevens — in plaats van
  in een groot grijs vak halverwege de pagina. Dat scheelt flink verticale
  ruimte, zodat de factuur beter op één pagina past.
- De **regelafstand naar het ordernummer** in het gegevensblok is kleiner
  (kleinere `row-gap`), zodat het niet meer los onderaan lijkt te zweven.
- De **fonts in het betaalinformatie-blok** zijn iets kleiner en compacter; die
  oogden onnodig groot.
- Alleen de verkoopfactuur is aangepast; de pakbon en betalingsherinnering
  houden hun eigen indeling (de herinnering profiteert wel mee van het
  compactere betaalblok).

---

## [1.11.53] — 2026-07-23

### Opgelost — Mollie betaallink verliep en leidde naar de homepagina

- De betaallink op een verkoopfactuur werd aangemaakt via Mollie's **Payments
  API**. Zo'n checkout-link is *kortlevend*: zodra de betaling verliep, stuurde
  Mollie iedereen die de link opende door naar de `redirectUrl` — de
  brouwerij-website. Klanten kwamen dan op de **homepagina** in plaats van op
  een betaalscherm.
- De link loopt nu via Mollie's **Payment Links API** (`/v2/payment-links`),
  die hier precies voor bedoeld is ("attach to an unpaid invoice"). Een
  betaallink **verloopt standaard niet** en blijft geldig tot de klant betaalt.
- Geen wijziging aan de UI of de flow: de checkbox **"Mollie betaallink
  toevoegen"**, de knop in de mail, de QR op de PDF en de
  PSP-bankreconciliatie werken onveranderd. Bestaande, al verstuurde links uit
  de oude Payments-API blijven verlopen — nieuw verstuurde facturen krijgen de
  duurzame link.

---

## [1.11.52] — 2026-07-22

### Toegevoegd — Betaallink met QR-code op de factuur-PDF

- Mail je een factuur met de **Mollie betaallink** aangevinkt, dan staat die
  link nu ook **op de factuur-PDF zelf**, met een **QR-code** die de klant kan
  scannen om direct online te betalen (iDEAL, creditcard, Bancontact e.a.).
- De PDF met QR wordt op het moment van verzenden gebouwd (dan is de betaallink
  bekend); lukt dat onverhoopt niet, dan wordt de factuur gewoon zónder QR
  verstuurd. Werkt op beide mailplekken (boekhoudings- én bestellingen-pagina).

### Gewijzigd — Duidelijkere kolomnamen op de factuur

- De kolommen **"Netto"** en **"Bruto"** heten nu **"Excl. BTW"** en
  **"Incl. BTW"** (in de regeltabel én het BTW-overzicht), zodat de betekenis
  meteen duidelijk is. De bedragen en berekening blijven ongewijzigd.

### Technisch

- Nieuwe util `src/utils/qr.ts` (QR als PNG-data-URL via `qrcode`);
  `buildFactuurHTML`/`buildFactuurBody` krijgen een optionele `payInfo` die als
  betaalblok (QR + tekst) op de factuur wordt gerenderd.
- `MailModal` krijgt een `regenerateAttachments`-callback die bij een betaallink
  de factuur-PDF opnieuw bouwt; beide mailflows leveren die callback.
- Nieuwe dependency `qrcode` (browser-build met canvas), `@types/qrcode` als
  dev-dependency. i18n-sleutels `lbl_kol_excl_btw`, `lbl_kol_incl_btw`,
  `lbl_online_betalen`, `lbl_scan_qr` in nl/en/de/fr/es.

## [1.11.51] — 2026-07-22

### Gewijzigd — Mollie-betaallink ook vanaf de bestellingen-pagina + dubbel €-teken opgelost

- De checkbox **"Mollie betaallink toevoegen"** verschijnt nu óók bij het
  mailen van een factuur **vanaf de bestellingen-pagina** (knop *Factuur mailen*
  op een order). Voorheen zat de betaallink alleen in de mailflow op de
  boekhoudingspagina.
- **Opgelost:** in de factuurmail stond het bedrag met een **dubbel €-teken**
  ("€ €12,34"). De helper `fmt()` bevat zelf al een €, dus de extra `'€ '`-prefix
  is verwijderd — zowel op de boekhoudings- als de bestellingen-pagina.

## [1.11.50] — 2026-07-22

### Toegevoegd — Mollie-betaallink op verkoopfacturen

- Bij het **mailen van een verkoopfactuur** kan nu een **online betaallink**
  (iDEAL, creditcard, Bancontact e.a.) worden toegevoegd. In het mailvenster
  verschijnt een checkbox **"Mollie betaallink toevoegen"**; die bepaal je
  **per factuur, vlak vóór het versturen**. Staat de checkbox aan, dan wordt
  een Mollie-betaling voor het openstaande bedrag aangemaakt en als nette
  **"Betaal online"-knop** in de mail gezet (plus een kale link in de
  platte-tekstversie).
- De betaallink wordt alleen aangeboden voor **openstaande** facturen
  (niet voor betaalde of creditnota's) met een positief bedrag, en alleen als
  Mollie is ingeschakeld. Standaard staat de checkbox aan zodra Mollie werkt;
  je kunt hem per mail uitzetten.
- **Instellingen → Koppelingen → Mollie**: nieuwe sectie om je **Mollie
  API-key** in te voeren (test- of live-key), te testen en in/uit te schakelen,
  met een **redirect-URL** (waar de klant na betaling naartoe gaat; valt terug
  op de brouwerij-website).
- De betaling komt daarna gewoon op je bankafschrift; de bestaande
  **PSP-bankreconciliatie** koppelt een Mollie-uitbetaling automatisch aan de
  bijbehorende factuur/facturen.

### Technisch

- Nieuwe secure key `mollie_creds` (`{apiKey, enabled, redirectUrl}`) —
  gemaskeerd via `_SECURE_FIELDS`, beheer-only, nooit in de backup.
- Server-proxy `POST /api/mollie/test` (key-validatie, beheer) en
  `POST /api/mollie/payment` (betaling aanmaken → checkout-URL, boekhouding);
  de API-key blijft server-side. Pure helper `_mollie_amount` (centen →
  Mollie-bedrag) met pytest-dekking; extra tests voor de creds-/rol-gates.
- Frontend: `mollieTestApi`/`mollieCreatePayment` (`api.ts`), betaalknop-optie
  in `buildMailHtml`, checkbox + betaal-flow in `MailModal`, en de
  Mollie-context in `mailVerkoopFactuur` (BoekhoudingPage).
- i18n-sleutels `settings_mollie_*` en `mollie_*` in nl/en/de/fr/es.

## [1.11.49] — 2026-07-22

### Toegevoegd — Batch-flow: levensloop-tijdlijn bij een gerede batch

- Onder het **financieel resultaat** van een **gerede (Gesloten) batch** staat nu
  een **tijdlijn** die de levensloop toont: **brouwdag → vergisten →
  conditioneren → verpakt**.
- Bij **vergisten** worden de **temperatuurstappen** uit het gevolgde profiel
  uitgesplitst (temperatuur · staptype · dagen); de fase-totalen (aantal dagen
  vergisten en conditioneren) tonen de **werkelijk verstreken** dagen tussen de
  fasedatums.
- Fasedatums komen zoveel mogelijk uit wat werkelijk is uitgevoerd: de
  gedateerde statusovergangen, anders de tank-historie, `cold_crash_datum` of de
  batchdatum; de verpakdag komt uit de vroegste afvulling.

### Technisch

- Nieuwe pure helper `bouwBatchTijdlijn` in `src/utils/vergisting.ts` met
  Vitest-dekking (statusovergangen, fallbacks, ontbrekende data).
- i18n-sleutels `flow_tijdlijn_*` in nl/en/de/fr/es.

## [1.11.48] — 2026-07-22

### Toegevoegd — Batch aan meerdere producten koppelen (kostprijs naar afgevuld volume)

- Een **batch kan nu aan meerdere producten** gekoppeld worden (naast het
  primaire product), zodat één brouwsel dat over verschillende etiketten wordt
  verdeeld onder elk product zichtbaar is en correct wordt doorgerekend.
- **Rebrand koppelt de batch automatisch aan het doelproduct.** Wanneer (een
  deel van) een afvulling naar een ander product wordt ge-rebrand, wordt de
  batch aan dat product gekoppeld — voor het productoverzicht én de
  prijsberekening.
- **Kostprijs per product wordt nu naar afgevuld volume verdeeld.** Elke
  afgevulde liter telt tegen de kostprijs/liter van zijn batch; een batch die
  over meerdere producten is verdeeld belast elk product alleen met zíjn eigen
  liters (geen dubbeltelling meer op het primaire product).
- Op het **productdetail** kun je batches handmatig **koppelen en ontkoppelen**;
  de batchlijst toont ook batches die via een afvulling aan het product hangen.

### Technisch

- Nieuw veld `product_ids` op de batch (naast `product_id`); Excel-backup blijft
  automatisch round-trippen (geneste array).
- `berekenProductKostprijs` herschreven naar volume-per-product; nieuwe helpers
  `productIdsVoorBatch`/`batchHoortBijProduct` met Vitest-dekking.

## [1.11.47] — 2026-07-22

### Toegevoegd — Batch-flow: snelkoppeling-banners, duidelijker tegels en zoeken

- **Snelkoppeling-banners** bovenaan de app voor een batch die aandacht vraagt,
  met een knop om direct naar die batch te gaan:
  - **blauw** wanneer een batch aan het **brouwen** is (brouwdag bezig);
  - **paars** wanneer een batch tijdens het **conditioneren wordt
    gecarboniseerd** (actieve sessie die z'n doel nog niet bereikt heeft — de
    bestaande groene "doel bereikt"-banner blijft het voltooien dekken).
  - Beide zijn te sluiten en volgen dezelfde meldingsinstelling (`on_screen`)
    als de bestaande banners.
- **Batchtegels** tonen nu als titel de **productnaam** (met het **recept** klein
  eronder) als die er is, anders de **receptnaam**; het **batchnummer** staat
  prominenter in beeld (vet, in de themakleur).
- **Zoekbalk** bij de **gesloten batches** op de batch-flow-pagina (zoekt op
  naam, product, recept, batchnummer en stijl), met een lege-resultaat-melding.

## [1.11.46] — 2026-07-22

### Gewijzigd — Brouwplanning samengevoegd met de batch-flow + tijdpad naar verpakken

- **Wens**: de losse Brouwplanning- en Batchflow-landingspagina's combineren,
  en een duidelijker tijdpad zodat je aan de hand van het vergistingsschema
  plus de conditioneringstijd ziet wanneer het bier verwacht gereed is voor
  verpakking.
- **Wijziging**:
  - De **planning-tijdlijn zit nu als inklapbaar blok** bovenaan de
    batch-flow-pagina; de losse **"Planning"-navigatie is vervallen**
    (`PlanningPage` wordt ingebed via een `embedded`-modus zonder eigen kop).
  - Nieuwe pure functie **`verpakProjectie`** (`utils/vergisting.ts`, met
    Vitest): giststart + som van het vergistingsschema + conditioneringstijd
    → **verwachte verpakdatum**. Consistent met `berekenTanktijd`; een
    handmatige `tank_dagen` blijft leidend.
  - De **verwachte verpakdatum** staat nu op elke **batchkaart** en in de
    **flow-detail** (met de uitsplitsing "X d gisten + Y d conditioneren").
  - De **planning-gantt** gebruikt dit tijdpad voor de barlengte (i.p.v. een
    platte 14-dagen-schatting), toont de verwachte verpakdatum in de tooltip
    en een subtiele scheiding tussen de gist- en conditioneerfase. De
    conditioneringstijd (`conditioneren_dagen`) wordt nu daadwerkelijk gebruikt.

## [1.11.45] — 2026-07-22

### Toegevoegd — Batchflow: 'gistingsstap gereed'-melding + duidelijke verwachting

- **Wens**: in het vergistingsschema op de batch-flow-pagina was niet
  duidelijk hoe lang elke fermentatiestap duurt en wat de verwachting is.
  Er kwam ook geen seintje wanneer een stap klaar is om door te schakelen.
- **Wijziging**:
  - Het vergistingsschema toont nu per stap de **verwachte einddatum**
    (cascadeberekening vanaf de start van de huidige stap) en onderaan de
    totale **"Verwacht klaar op {datum}"**.
  - Zodra de geplande duur van de huidige stap is bereikt verschijnt een
    duidelijke **"stap gereed"-oproep** met de knop *Ga door naar volgende
    stap*; bij de laatste stap een afrondingshint i.p.v. de knop.
  - Een **scherm-banner** bovenaan de app meldt elke gistende batch waarvan
    de stap gereed is (client-side gerekend, geen refetch) met *Open batch*.
  - Een **server-tick** stuurt daarnaast eenmalig een **HA-push** zodra een
    stap zijn dagen bereikt — werkt ook als de app dicht is. Dedup via
    `vergisting_stap_gemeld_start`; doorschakelen her-armt de melding.
    Gebruikt de bestaande meldingsinstellingen (`notificatie_instellingen`).
  - Pure rekenkern in `src/utils/vergisting.ts` (strict + Vitest), server-tick
    gedekt in `tests/test_server.py`.

### Toegevoegd — Losse webapp: 'onthoud mij' en sessies die een herstart overleven

- **Wens**: de login op de directe-toegangspoort onthield niets — na elke
  addon-herstart/update en na 24 uur moest je opnieuw inloggen.
- **Wijziging**:
  - **'Onthoud mij'**-optie op de loginpagina: sessie én cookie gaan dan
    30 dagen mee i.p.v. 24 uur (glijdend verlengd bij gebruik).
  - Sessies worden nu **0600 op schijf bewaard** (`brewadmin_sessies.json`)
    en bij het opstarten hersteld, zodat een addon-update je niet uitlogt.
    Verlopen sessies vallen bij het laden meteen af; wandkloktijd zodat het
    verlopen ook over een herstart heen klopt.
  - De gebruikersnaam/wachtwoord zelf worden nog steeds nooit door de app
    opgeslagen (dat blijft de browser-wachtwoordmanager via `autocomplete`).
  - Gedekt in `tests/test_server.py` (cookie-duur, persistentie, verlopen).

## [1.11.44] — 2026-07-20

### Toegevoegd — Batchflow: volledige carbonisatie bij conditioneren

- **Wens**: in de batchflow toonde de carbonisatiestap bij het
  conditioneren maar een uitgeklede versie van wat op de klassieke
  Batches-pagina beschikbaar is. De uitgebreide gegevens en opties
  ontbraken.
- **Wijziging**: de carbonisatiestap in de conditioneerfase van
  `BatchFlowPage` biedt nu dezelfde gegevens en opties als
  `BatchesPage`:
  - **Stijl-richtlijn**: het gangbare CO₂-bereik (BKG) voor de bierstijl
    wordt getoond met een waarschuwing (⚠) als het doel buiten bereik
    valt; batches zonder (matchende) stijl krijgen een stijlkiezer
    (per BKG-klasse gegroepeerd) om alsnog een richtlijn te zien.
  - **CO₂-massa**: naast de berekende kopdruk (bar/PSI) toont de
    voorbeeldweergave nu ook de op te lossen CO₂ (g) en het totale
    flesverbruik (g); bij een actieve sessie staan deze in het
    sessie-overzicht.
  - **HA-tanktemperatuur**: één klik neemt de gemeten tanktemperatuur
    uit de Home Assistant-sensor over.
  - **Live CO₂-cilinderbewaking**: opt-in-vinkje bij de start, plus
    start-/huidig cilindergewicht en laatste-metingtijd tijdens de
    sessie.
  - **Afronden**: bij het voltooien kunnen nu ook het verbruikte CO₂
    (met afwijkingsindicator) en een opmerking worden vastgelegd.
  - **Sessiehistorie**: een inklapbare tabel toont alle eerdere
    (voltooide/afgebroken) carbonisatiesessies met verwijderknop.
- Er zijn geen nieuwe i18n-sleutels nodig; alle `carb_*`-teksten bestonden
  al en worden nu ook in de batchflow gebruikt.

---

## [1.11.43] — 2026-07-20

### Opgelost — Administratie: BTW-openstaand-telling negeerde bedrijfsleeftijd

- **Probleem**: de nieuwe "openstaande BTW-periodes"-badge en -widget
  telden élk kalenderkwartaal van het huidige + vorige jaar zonder
  aangifte/betaling als "openstaand" — ook kwartalen van vóór de
  oprichting van de onderneming, waarvoor logischerwijs nooit een
  aangifte is ingediend.
- **Fix**: `telOpenstaandeBtwPerioden`/`laatsteOpenstaandeBtwPeriode`
  (`src/utils/btw.ts`) tellen een periode alleen nog mee als er ook
  daadwerkelijk een verkoop- of inkoopfactuur in die periode valt —
  zelfde principe als de bestaande `laatsteOpenAccijnsMaand`-check.

## [1.11.42] — 2026-07-20

### Opgelost — Productie-dashboard: visuele tankkaarten terug

- **Probleem**: bij het opsplitsen van het dashboard (fase 2) was de
  "Actieve tanks"-widget vervangen door een platte lijst — de visuele
  tankweergave (SVG met vulniveau, bierkleur op basis van EBC,
  gistingsbubbels) was verdwenen.
- **Fix**: `TankVisual`/`BrightTankVisual`/`BarrelVisual` (nieuw
  `src/components/batch/TankVisual.tsx`, losgetrokken uit de vroegere
  gedeelde dashboardpagina) zijn terug op de tankkaarten, samen met de
  gistingsvoortgangsbalk (OG/FG/%), de laatste meting, de live
  tanktemperatuur en het inline "+ meting toevoegen"-formulier per tank.
  Climate-control en cold-crash-bediening blijven bewust op
  Batches/Batchflow — dat is tankbediening, geen glanceable kaart.

## [1.11.41] — 2026-07-20

### Nieuw — startscherm per werkruimte: Productie/Verkoop/Administratie-dashboards

`DashboardPage` is opgesplitst in drie werkruimte-dashboards (het dashboard-
pad toont voortaan het dashboard van de actieve werkruimte), elk een lean
dagelijkse-takenlijst die doorlinkt naar de detailpagina's — géén rijke
tankbediening (climate/cold-crash) meer op het dashboard zelf, die
interactie blijft op Batches/Batchflow.

- **Productie** (mobile-first, tap-targets ≥44px): actieve tanks + fase,
  taken vandaag (eerstvolgende brouwdag-stap voor brouwende batches, aantal
  openstaande batchtaken voor andere fases), snelknop "Meting invoeren"
  (modal), THT-waarschuwingen. Primaire acties: meting invoeren, nieuwe
  batch, naar Batchflow.
- **Verkoop**: te picken bestellingen, voorraad per product met
  laag-voorraad-alerts (vaste drempel — er bestaat geen configureerbare
  drempel per product), WooCommerce-syncstatus. Primaire acties: kassa,
  bestellingen, producten.
- **Administratie**: openstaande BTW-periodes, accijns-deadline,
  openstaande inkoopfacturen, serverstatus. Primaire acties: nieuwe
  inkoopfactuur, BTW-aangifte, bankafschrift importeren — deze linken nu
  via een nieuwe, optionele `initialTab`-prop op `BoekhoudingPage` direct
  naar de juiste tab i.p.v. altijd de standaardtab.
  - "Ongekoppelde banktransacties" ontbreekt bewust: bankafschriften worden
    nooit opgeslagen (alleen zichtbaar binnen de sessie na een MT940-import)
    en dat alsnog tonen zou een nieuwe opslaglaag vergen die `server.py`
    raakt — buiten scope voor deze navigatie-herstructurering.
  - "Concept-inkoopfacturen" bestaat niet als apart statusveld (alleen
    open/betaald) — open/onbetaalde facturen zijn hier de dichtstbijzijnde
    eerlijke proxy.

## [1.11.40] — 2026-07-20

### Nieuw — pure helpers voor de werkruimte-dashboards (fase 2, voorbereiding)

Bouwstenen voor de drie werkruimte-dashboards die hierna volgen, elk met
Vitest-tests, naar het voorbeeld van de bestaande utils:

- `volgendeBrouwdagStap` (nieuw `src/utils/brouwdag.ts`): eerstvolgende
  niet-voltooide brouwdag-stap van een batch, chronologisch.
- `bestellingenOmTePicken` (picking.ts): lijst-variant van de bestaande
  `telOpenstaandeBestellingen` — die is er nu bovenop gebouwd i.p.v. een
  tweede implementatie te zijn.
- `laatsteOpenAccijnsMaand` (calculations.ts): laatste afgelopen
  accijnsmaand zonder ingediende aangifte, hergebruikt `accijnsMaandGesloten`.
- `laatsteOpenstaandeBtwPeriode` (btw.ts): meest recente BTW-periode met
  status Openstaand, naast de bestaande `telOpenstaandeBtwPerioden`-telling.

## [1.11.39] — 2026-07-20

### Nieuw — navigatie: attentiebadges op de werkruimte-knoppen

- **Wat**: de werkruimte-wisselaar (Productie/Verkoop/Administratie) toont nu
  een badge met een aantal zodra een werkruimte om aandacht vraagt, ook als
  die niet actief is:
  - **Verkoop**: bestellingen die nog niet volledig gepickt zijn.
  - **Administratie**: BTW-periodes met status Openstaand (huidig + vorig
    jaar). "Ongekoppelde banktransacties" zit hier bewust nog niet bij —
    bankafschriften worden nooit opgeslagen (alleen zichtbaar binnen de
    sessie na een MT940-import) en dat alsnog tellen zonder `server.py` aan
    te raken zou een nieuwe opslaglaag vergen, wat voor deze
    navigatie-herstructurering uitdrukkelijk buiten scope is.
  - **Productie**: openstaande taken uit het unified batch-takensysteem voor
    de huidige flow-fase van elke batch, achterstallige HACCP-
    schoonmaaktaken, en THT-waarschuwingen (verlopen + binnen 30 dagen).
- **Nieuwe pure functies met Vitest-tests** (`src/utils/`): 
  `telOpenstaandeBestellingen` (picking.ts), `telOpenstaandeBatchTaken` en
  `telAchterstalligeSchoonmaakTaken` (taken.ts), `telOpenstaandeBtwPerioden`
  (btw.ts), `telThtAlerts` (calculations.ts) — de laatste vervangt de
  eerdere inline THT-filtering in App.tsx.

## [1.11.38] — 2026-07-20

### Nieuw — navigatie: werkruimtes Productie/Verkoop/Administratie

- **Wat**: de platte hoofdnavigatie is opgesplitst in drie werkruimtes
  ("petten") — **Productie**, **Verkoop** en **Administratie** — met een
  permanente wisselaar in de header. De actieve werkruimte bepaalt welke
  paginaknoppen de nav toont; de andere twee blijven één tik verwijderd.
  Instellingen blijft via het bestaande pad altijd bereikbaar.
- **Geen toegangsbeheer**: dit zijn context-filters voor een eenmanszaak om
  sneller tussen petten te schakelen — geen enkele pagina is verborgen of
  afgeschermd, en het rollensysteem (server-side) is ongewijzigd.
- **Kassa** heeft nu ook een echte menuplek in Verkoop (voorheen alleen
  bereikbaar via de dashboardknop, die blijft ook bestaan).
- **Per apparaat onthouden**: de laatst gekozen werkruimte staat in
  localStorage (niet gesynchroniseerd) — de telefoon in de brouwerij kan zo
  op Productie blijven staan terwijl de kantoorlaptop op Administratie blijft.
- **Deep-links wisselen mee**: navigeren naar een pagina buiten de actieve
  werkruimte (bv. vanuit een batch naar boekhouding) schakelt de werkruimte
  automatisch mee, zodat dat nooit stukloopt.

## [1.11.37] — 2026-07-20

### Opgelost — dashboard: gist dump verlaagt nu het tankvolume

- **Probleem**: na een **gist dump** (of andere verliespost) in de batch-flow
  bleef het tankvolume op het **dashboard** ongewijzigd. De tank-visual en het
  label "X L / Y L" trokken alleen de afgevulde liters van `liter_vergist` af,
  niet de geregistreerde verliezen (`verlies_registraties`). Daardoor toonde het
  dashboard meer bier in de tank dan er werkelijk zat.
- **Fix**: het dashboard gebruikt nu dezelfde geteste berekening als de
  batch-flow (`tankRestVolume`), die náást de afvullingen ook alle
  verliesposten — gist dump, tankrest, monster, enz. — van het tankvolume
  aftrekt. De vulgraad en het liter-label kloppen zo weer met de werkelijkheid.

---

## [1.11.36] — 2026-07-20

### Verbeterd — batch-flow: overzichtelijke indeling bij Vergisten & Conditioneren

- **Probleem**: bij de fases **Vergisten** en **Conditioneren** liepen de
  SG-metingen en de snelle metingen (met grafiek) dwars door de rest van de
  stappen heen. De grafiek-kaart forceerde een `column-span:all` midden in de
  masonry-kolommen, waardoor de indeling in tweeën werd geknipt en rommelig oogde.
- **Fix**: beide fases hebben nu — net als Brouwen — een vaste tweekoloms-indeling.
  De metingen + grafiek staan als aparte volle-breedte band (Vergisten bovenaan
  onder de progressie-kop, Conditioneren onderaan), de operationele stappen
  eronder in twee nette kolommen: bij Vergisten links vergisting/dry-hop en rechts
  verlies + taken, bij Conditioneren links de processtappen (temp/cold-crash,
  carbonatie, ABV) en rechts de logistiek (verlies, tankverplaatsing, taken).
  De grafiek snijdt zo niet meer dwars door de indeling.

---

## [1.11.35] — 2026-07-19

### Opgelost — bier verschijnt niet bij het picken (lege order-verpakking)

- **Probleem**: voorraad van een gerebrand bier verscheen niet in het
  pick-scherm ("geen voorraad beschikbaar"), terwijl de voorraad elders wél
  zichtbaar was. Oorzaak (via de diagnose achterhaald): de orderregel had géén
  verpakking (`verpakking=""`, komt van een WooCommerce-artikel zonder
  `verpakking_type`). De afvulling hoorde via `product_id` bij het juiste
  product, maar tier 3 (product-fallback) én de naam-fallback vielen af op de
  verpakking-vergelijking, omdat een lege doel-verpakking nergens mee matcht.
- **Fix**: `verpakkingMatcht` in `utils/picking.ts` behandelt een lege
  order-verpakking niet langer als filter — product-id en/of naam identificeren
  het bier dan al. Andere producten (eigen SKU, andere verpakking) blijven
  geweerd. Getest in `utils/__tests__/picking.test.ts`.
- **Tip**: vul het `verpakking_type` op het artikel (bijv. `TAFL033-1`) in, dan
  tonen nieuwe orders de verpakking ook weer in de UI.

## [1.11.34] — 2026-07-19

### Diagnose — bier verschijnt niet bij het picken (tijdelijk)

- **Doel**: achterhalen waarom voorraad van een bepaald (gerebrand) bier niet
  in het pick-scherm verschijnt terwijl de voorraad elders wél zichtbaar is.
- **Toegevoegd**: pure diagnose-functie `diagnosePickMatch` in
  `utils/picking.ts` die per voorraad-afvulling laat zien welke match-tier
  (exacte SKU / geen-SKU / product-fallback / naam) faalt, plus een tijdelijk
  uitklapbaar diagnose-blok onder de rode "geen voorraad"-melding in het
  pick-scherm. Wordt weer verwijderd zodra de oorzaak vaststaat.

## [1.11.33] — 2026-07-19

### Opgelost — picken vindt voorraad terug na een SKU-wijziging

- **Probleem**: bij het picken van een order werd al-uitgeslagen voorraad
  (buiten AGP) niet gevonden ("Geen beschikbare voorraad gevonden … · SKU:
  …") wanneer de SKU van het product in het verleden is gewijzigd. De
  afvulling droeg nog de óude `artikel_sku`, terwijl de order de nieuwe SKU
  had; de matching keek alleen naar exacte SKU (of afvullingen zónder SKU) en
  had geen terugval.
- **Oplossing**: een derde matching-tier die op het **product** (`product_id`
  van de afvulling of anders de batch) + verpakking matcht wanneer de
  SKU-tiers niets vinden. Het product_id blijft stabiel bij een SKU-wijziging,
  dus de voorraad wordt weer gevonden. De matching-logica is verplaatst naar de
  pure module `src/utils/picking.ts` met Vitest-dekking (incl. het
  SKU-wijziging-scenario); Tier 1/2 en het naam-fallbackgedrag blijven
  ongewijzigd.

---

## [1.11.32] — 2026-07-19

### Verbeterd — AGP toont productnaam (etiket) i.p.v. receptnaam

- De **Bier**-kolom op de AGP-pagina toont nu de **productnaam** in plaats van
  de recept-/batchnaam. Eén batch kan bij het afvullen over meerdere producten
  worden verdeeld (verschillende etiketten = verschillende producten); die
  afvullingen kregen voorheen allemaal dezelfde receptnaam en waren zo niet uit
  elkaar te houden. Voorrang: product van de afvulling → product van de batch →
  batchnaam als er (nog) geen product gekoppeld is. Toegepast op alle
  AGP-secties (tanks, verpakt in AGP, uitgeslagen voorraad, mutaties) en de
  mutatie-zoekfilter. Nieuwe pure helper `src/utils/product.ts` met Vitest.

---

## [1.11.31] — 2026-07-19

### Opgelost — handmatige bestellingen krijgen weer een kort, oplopend nummer

- **Probleem**: handmatige orders toonden als nummer het interne record-id
  (`M-<id>`). Sinds dat id tijdgebaseerd en botsingsvrij werd gegenereerd
  (ERP 1.2), verscheen daar een lang, niet-oplopend nummer als
  `M-1784297699102588` in plaats van `M-14`, `M-15`, …
- **Oplossing**: handmatige bestellingen krijgen nu een eigen kort,
  oplopend bestelnummer (`bestel_nummer`, bijv. `M-0015`), server-side
  atomair uitgegeven via een nieuwe doorlopende `bestelling`-reeks in
  `POST /api/nextnr` (net als facturen, maar zónder jaarreset). Het interne
  id blijft ongewijzigd voor de opslag. WooCommerce-orders tonen onveranderd
  hun WC-nummer; oudere handmatige orders zonder `bestel_nummer` vallen terug
  op `M-<id>`.

---

## [1.11.30] — 2026-07-19

### Opgelost — WooCommerce-import cent-kasverschil (€4,01 i.p.v. €4,00)

- **Kernprobleem**: WooCommerce verkoopt op ronde incl-BTW-prijzen (bijv. een
  bier van €2,00). Bij 2 stuks betaalt de klant €4,00, maar de app toonde
  €4,01. Oorzaak: de app modelleert `prijs_per_stuk` ex-BTW en reconstrueerde
  het bruto als netto × (1 + btw%) met tussentijdse afronding
  (2× 1,655 → netto 3,31 → btw round(0,6951)=0,70 → bruto 4,01), terwijl
  WooCommerce zelf netto 3,31 + btw 0,69 = 4,00 rapporteerde. Dat gaf
  kasverschil.
- **Oplossing**: bij WooCommerce-import bewaart de app nu de autoritatieve
  regelbedragen die WooCommerce zelf berekent (`wc_netto` = line-total ex-BTW,
  `wc_btw` = line-tax) wanneer er écht BTW is berekend. Die bedragen zijn
  leidend in het ordertotaal en op de verkoopfactuur, zodat het bruto exact
  gelijk is aan wat de klant betaalde. Regels zonder die bedragen (handmatige
  orders, statiegeld, of na een expliciete BTW-tariefwijziging) vallen terug op
  de klassieke berekening. Nieuwe pure logica in `src/utils/orderRegel.ts` met
  eigen Vitest-dekking.

---

## [1.11.29] — 2026-07-18

### Verbeterd — Brouwen tweekoloms + grafiek over volle breedte

- **Brouwen-layout**: de brouwdag staat weer in twee kolommen — **links de
  ingrediënten** (afwegen/afboeken + hop-schema), **rechts de doorlopende
  stappenlijst** (mash → koken → whirlpool → koelen → OG). De BrouwdagWizard
  verzorgt die indeling nu zelf (`items-start`, zodat de kortere
  ingrediëntenkolom niet meerekt met de stappenkolom).
- **Witruimte in de tweekoloms-masonry weg**: de grafiek-kaart met metingen
  (Vergisten & Conditioneren) maakte de masonry-kolommen ongelijk en liet een
  grote lege kolom achter. Die kaart pakt nu de volle breedte
  (`[column-span:all]`) — de korte kaarten tegelen er netjes twee-koloms
  boven- en onderaan omheen en de grafiek krijgt meteen meer breedte.

---

## [1.11.28] — 2026-07-17

### Verbeterd — Brouwdag over de volle breedte

- **Brouwen-layout**: de brouwdag-wizard is één lange, doorlopende
  stappenlijst en werd door de tweekoloms-masonry in de linkerkolom gepropt,
  met een halflege rechterkolom ernaast. De Brouwen-fase gebruikt nu de
  volle breedte: de stappen staan bovenaan over de hele breedte en de
  takenlijst eronder — geen lege rechterkolom/witruimte meer. De overige
  fasen houden de tweekoloms-weergave.

---

## [1.11.27] — 2026-07-17

### Verbeterd — Brouwdag- en vergistingsflow

- **Brouwen is één doorlopende flow**: het afweeg/afboek-blok en de
  koel-log zitten nu verweven in de brouwdag-stappenlijst i.p.v. als losse
  kaarten eromheen. De aparte 'Water-additie & mineralen'-sectie en het
  lege 'Brouwdag-log'-kopje zijn vervallen.
- **Ingrediënten toevoegen + hoeveelheid aanpassen**: in het afboek-blok
  kun je nu handmatig een ingredient toevoegen (uit de catalogus of vrij)
  en de hoeveelheid per regel aanpassen vóór het afboeken — net als op de
  Batches-pagina.
- **Koel-log verweven in de koelstap**: start/eind-temperatuur, duur en
  methode leg je nu vast bij de 'Koelen'-stap (blijft de bron voor de
  HACCP-koelsnelheid).
- **Geen dubbel volumeveld meer**: op de brouwdag vul je alleen nog
  'Volume naar gistvat' in; 'Liters vergist' (bron voor accijns/rendement)
  wordt daaruit overgenomen.
- **Vergisten — progressie bovenin**: een balk over de volle breedte toont
  de OG→FG-voortgang met de huidige SG én de huidige (gemeten) temperatuur
  in één oogopslag.
- **Dry hop alleen indien van toepassing**: het dry-hop-blok verschijnt
  alleen nog als het recept dry-hop-additions heeft of er al dry-hops zijn
  geregistreerd.
- **FG als sluitstuk**: de FG-meting is nu de laatste stap van Vergisten —
  in te vullen zodra de vergisting stabiel is, vlak voor Conditioneren.

---

## [1.11.26] — 2026-07-17

### Opgelost — Botteldag-taken bij de verkeerde fase + dubbele checks

- **Botteldag stond bij Brouwen**: de v1-taken-migratie gaf de groepen
  Brouwdag/Botteldag/HACCP een verschoven groep-ID (hoogste
  hygiëne-groep-ID + 1/2/3), terwijl de legacy-ID-koppeling van de
  default-posities uitgaat. Bij een ander aantal hygiëne-groepen kwamen de
  botteldag-taken zo bij Brouwen (en de brouwdag-taken bij Vergisten)
  terecht. Een eenmalige opschoning (v3) laat nu de **inhoud** van de groep
  winnen: botteldag-taken → Afvullen, brouwdag-taken → Brouwen,
  HACCP-metingen → expliciet géén fase. De fase wordt expliciet vastgelegd
  zodat ID-verschuivingen nooit meer kunnen bijten; handmatig gekozen fases
  blijven onaangeroerd.
- **Dubbele checks uitgezet**: acht brouwdag-checks bestonden dubbel — ze
  zitten sinds 1.11.24 als stap of invulveld in de chronologische
  stappenlijst (water, maischen, spoelen, kook-start, hop-addities, koelen,
  OG- en pH-meting). Ook de hygiëne-defaults "Waterslot gevuld" en
  "Fermentatie-emmer gesteriliseerd" dubbelden met de brouwdag-checks
  fermentor/waterslot. Deze staan nu op inactief (terug aan te zetten via
  Instellingen → Batchtaken; afvinkhistorie blijft bewaard) en zitten niet
  meer in de defaults voor nieuwe installaties. Overblijvend in de
  Brouwdag-groep: jodiumtest, gist aangezet, fermentor klaargezet,
  waterslot. Pure logica + tests in `src/utils/taken.ts`.

---

## [1.11.25] — 2026-07-17

### Opgelost — Datum-afhankelijke servertest

- **`test_health_rapporteert_laatste_backup` faalde sinds 17-07**: de test
  verwachtte hardcoded `2026-07-16` als nieuwste backupmap, maar de server
  maakt bij het starten zelf een backupmap met de datum van vandaag — die
  sorteert sindsdien hoger. De test gebruikt nu een ver-toekomstige datum
  en is daarmee datum-onafhankelijk.

---

## [1.11.24] — 2026-07-17

### Verbeterd — Batch flow chronologisch

- **Brouwdag chronologisch**: de "Kerngegevens"- en "Gegevens invullen"-
  blokken zijn samengevoegd in de brouwdag-stappenlijst. Elk meetveld staat
  nu bij de fase waarin je het meet: maisch-pH bij het maischen, pre-boil
  SG/volume bij het lauteren, kookvolumes + kook-pH bij het koken, tank +
  gistvolume bij het koelen en de OG-meting als afsluiter. De live-
  kengetallen (rendementen, verdamping, IBU) staan eronder.
- **Stappen automatisch uit het recept**: zodra een batch de fase Brouwen
  ingaat en er nog geen brouwdag-stappen zijn, worden ze automatisch
  gegenereerd — inclusief een eigen **whirlpool-fase** met de
  whirlpool-hops (met temperatuur) uit het recept. De sync-knop neemt
  whirlpool-hops nu ook mee.
- **Thermostaat bedienen bij Vergisten/Conditioneren**: het
  temperatuurblok toont de huidige stand van de gekoppelde climate-entity
  en kan hem aan/uit zetten en van hvac-modus wisselen.
- **Cold-crash-knop bij Conditioneren**: dezelfde cold-crash-preset als op
  het Dashboard is nu ook in de flow te starten en te stoppen, met
  status-badge (actief/target bereikt).
- **Compactere ingrediëntenweergave**: de ingrediëntenlijst bij Gepland
  staat in twee kolommen met twee regels per ingrediënt, en de
  afweeg/afboek-tabel bij Brouwen is vervangen door compacte twee-regel-
  rijen die ook op smalle schermen zonder scrollen passen.
- **Botteldag-taken bij Afvullen**: gemigreerde Botteldag-/Brouwdag-
  taakgroepen zonder fase-koppeling kregen hun taken nergens in de flow te
  zien; een eenmalige migratie herkent ze (taalonafhankelijk) en hangt ze
  aan de juiste fase (Afvullen resp. Brouwen).

---

## [1.11.23] — 2026-07-16

### Opgelost — Safe-area-header zat precies verkeerdom

- **Hoge header in HA ingress weg**: de statusbalk-padding
  (`env(safe-area-inset-top)`) stond onvoorwaardelijk op de header. In de
  HA-companion-app erft het ingress-iframe de safe-area-inset van de
  fullscreen webview, waardoor de header dáár onterecht hoog werd. De
  padding geldt nu alleen in standalone-modus (geïnstalleerde
  home-screen-app).
- **Hoge header in de geïnstalleerde webapp terug**: iOS legt de
  meta-tags vast op het moment van "Zet op beginscherm" — en dat gebeurt
  op de directe poort meestal vanaf de **loginpagina**, die
  `viewport-fit=cover`, `apple-mobile-web-app-capable` en
  `black-translucent` miste. De geïnstalleerde app draaide daardoor niet
  onder de statusbalk (inset 0, geen gekleurde strook achter de klok).
  De loginpagina heeft nu dezelfde home-screen-meta's als de app zelf;
  verwijder de app van het beginscherm en zet hem opnieuw neer.

---

## [1.11.22] — 2026-07-16

### Opgelost — Safari-cache blokkeerde het home-screen-icoon

- Safari cachet home-screen-iconen per URL hardnekkig, inclusief eerdere
  mislukte pogingen van vóór de icoon-feature. De app geeft de
  `apple-touch-icon`-link nu een versie-pad (`api/app_icoon/v…`) zodra
  logo en gegenereerd icoon bekend zijn — een nieuwe URL dwingt een verse
  ophaling af bij "Zet op beginscherm". De server matcht het pad op
  prefix, dus alle versie-URL's komen bij hetzelfde endpoint uit.
- pytest: versie-pad-routetest — 75 totaal.

---

## [1.11.21] — 2026-07-16

### Opgelost — Laatste iOS-icoon-randgevallen

- Grote logo-uploads (>1,5 MB, bv. een fors PNG-bestand) werden door het
  icoon-endpoint geweigerd als het gegenereerde icoon er (nog) niet was —
  de ruwe-logo-fallback accepteert nu tot 8 MB (de strakke limiet geldt
  alleen voor inline embedden op de loginpagina).
- `HEAD`-requests op `api/app_icoon` gaven een 501; sommige
  icoon-fetchers checken eerst met HEAD. Nu correct beantwoord (headers
  zonder body).
- De loginpagina stuurt nu ook de `apple-touch-icon`-link mee, zodat
  "Zet op beginscherm" vanaf de loginpagina eveneens het juiste icoon
  krijgt.
- pytest: 2 nieuwe tests (grote-logo-fallback, HEAD-gedrag) — 74 totaal.

---

## [1.11.20] — 2026-07-16

### Opgelost — iOS-icoon pakte het logo nog steeds niet

- iOS stelt harde eisen aan een home-screen-icoon: een écht, vierkant
  PNG-bestand — SVG wordt geweigerd, foto-formaten (HEIC) vallen buiten
  de validatie en transparantie wordt zwart. Het ruwe logo rechtstreeks
  serveren was daardoor niet genoeg.
- De app genereert nu **automatisch een 180×180-PNG-icoon** uit het
  ingestelde logo (canvas-rastering, gecentreerd met ademruimte op een
  witte achtergrond — werkt voor elk formaat dat de browser kan tonen).
  Opgeslagen in de nieuwe beheer-only key `app_logo_icoon` (alleen de
  beheerder genereert; afgeleide data, bewust niet in de Excel-backup);
  `GET /api/app_icoon` verkiest dit icoon boven het ruwe logo, met eigen
  ETag. `sizes="180x180"` op de apple-touch-icon-link.
- pytest: nieuwe voorrang-test (SVG-logo + gegenereerd PNG-icoon → PNG
  geserveerd) — 72 totaal; end-to-end geverifieerd met Playwright:
  SVG-logo in, echte 180×180-PNG uit (magic bytes + afmeting
  gecontroleerd). **Na de update: app opnieuw toevoegen aan het
  beginscherm** — iOS cachet het icoon op het moment van toevoegen.

---

## [1.11.19] — 2026-07-16

### Opgelost — Donkere overscroll lekte naar de HA-app

- De donkere html-achtergrond uit v1.11.18 (voor de statusbalkstrook van
  de home-screen-app) werd onvoorwaardelijk gezet en kleurde daardoor ook
  de overscroll/rubber-banding in de HA-companion-app en de browser
  donker. Nu conditioneel: alleen in standalone-modus
  (`display-mode: standalone` / `navigator.standalone`) donker; elders
  volgt de overscroll de lichte app-achtergrond van het thema.

---

## [1.11.18] — 2026-07-16

### Verbeterd — iPhone/home-screen-app: statusbalk, icoon, zoom en logo

- **Witte statusbalk weg**: als home-screen-app negeert iOS de
  `theme-color`-meta. De app draait nu met `black-translucent`-statusbalk
  en `viewport-fit=cover`; de gekleurde header loopt via
  safe-area-padding onder de klok door, en de html-achtergrond kleurt mee
  met het thema (ook zichtbaar bij overscroll).
- **Home-screen-icoon werkt nu écht**: iOS accepteert geen data-URL als
  `apple-touch-icon`. Nieuw endpoint `GET /api/app_icoon` serveert het
  ingestelde logo als echt bestand (met ETag + 304 en een uur
  HTTP-cache); pre-auth toegankelijk op de directe poort. **Let op:
  verwijder de app van je beginscherm en voeg hem opnieuw toe** — iOS
  cachet het icoon op het moment van toevoegen.
- **Geen raar inzoomen meer**: `maximum-scale=1` in de viewport voorkomt
  de iOS-autozoom bij focus op invoervelden; zelf pinch-zoomen blijft op
  iOS gewoon werken.
- **Logo direct zichtbaar**: het header-logo laadt uit de HTTP-cache via
  `api/app_icoon` zolang de data nog onderweg is (relevant voor de
  home-screen-app, die met een eigen lege opslag start), met terugval op
  het ingebouwde standaardicoon.
- pytest: 3 nieuwe tests (404 zonder logo, bytes + ETag + 304, pre-auth
  op de directe poort) — 71 totaal; runtime geverifieerd (meta's in de
  geserveerde pagina, endpoint-headers, html-achtergrond, header-logo).

---

## [1.11.17] — 2026-07-16

### Opgelost — Verbindingsresets bij gelijktijdige requests (flaky CI)

- `ThreadingHTTPServer` gebruikt standaard een accept-backlog van 5
  wachtende verbindingen (`request_queue_size`); een burst gelijktijdige
  verbindingen (20 parallelle clients in de CI-test, maar ook meerdere
  apparaten tegelijk in de praktijk) kon daardoor in de kernel overlopen
  → `ConnectionResetError` bij de client nog vóór er een handler draaide.
  Nieuwe `BrouwerijServer`-klasse met backlog 64, gebruikt door beide
  poorten én de testsuite. De parallelle-nummeruitgifte-test is 30× na
  elkaar groen gedraaid ter bevestiging.

---

## [1.11.16] — 2026-07-16

### Verbeterd — Snellere synchronisatie, meekleurende browserbalk, logo als app-icoon

- **App-start ~30× minder requests**: nieuw endpoint `GET /api/bulk`
  levert alle data-keys + versies in één antwoord; `useStore` laadt daar
  nu uit (met stille terugval op losse GETs voor oudere servers).
  Gemeten: van ~100 requests per app-start naar 3. Dit scheelt vooral
  via HA-ingress (elke request loopt door de core→supervisor→addon-keten)
  en met meerdere apparaten.
- Rate-limit verruimd van 120 naar 600 requests/minuut: via ingress delen
  álle apparaten hetzelfde gateway-IP, waardoor de oude limiet bij
  meerdere gebruikers/reloads 429's en trage sync veroorzaakte. De
  strenge login-limiet op de directe poort blijft ongewijzigd.
- De browser-/statusbalk (mobiel, tablet, PWA) kleurt nu mee met het
  gekozen thema (`theme-color`-meta, dynamisch bijgewerkt bij
  themawissel; ook op de loginpagina op basis van de achtergrondkleur).
- Het **app-icoon volgt nu het ingestelde logo**: browsertab (favicon) en
  startscherm (apple-touch-icon), ook op de loginpagina van de directe
  poort. Zonder logo blijft het standaardicoon.
- pytest: 2 nieuwe tests (bulk = data + versies identiek aan losse GET,
  secrets gemaskeerd in bulk) — 68 totaal; runtime-verificatie met
  Playwright (request-telling, theme-color, favicon).

---

## [1.11.15] — 2026-07-16

### Toegevoegd — HA-gebruikers ophalen voor het rollenbeheer

- De kaart "Gebruikers & rollen" toont bij het toevoegen nu een
  **keuzelijst met de echte Home Assistant-gebruikers** (naam +
  gebruikersnaam, zonder systeem- en gedeactiveerde accounts) i.p.v.
  alleen vrije invoer. Vrije invoer blijft mogelijk als fallback.
- Nieuw endpoint `GET /api/ha_gebruikers` (beheer-only). De gebruikerslijst
  bestaat alleen op de core-websocket (`config/auth/list`), dus de server
  kreeg een minimale stdlib-RFC6455-websocketclient die via de
  Supervisor-proxy (`/core/websocket`, handshake geverifieerd tegen de
  Supervisor-broncode) één command/response uitwisselt.
- Ingress-gebruikersdetectie: valt nu ook terug op
  `X-Remote-User-Display-Name` (de Supervisor stuurt die naast de
  gebruikersnaam mee wanneer de ingress-sessie gebruikersdata heeft).
- Loginpagina: een 502 toont nu de specifieke oorzaak — "auth_api-recht
  niet actief (stop en start de addon volledig)" versus "onverwachte fout,
  zie addon-logboek" — zodat je niet meer in het logboek hoeft te graven.
- pytest: 5 nieuwe tests, waaronder een volledige websocket-round-trip
  tegen een nep-core-server (handshake, auth-flow, filtering van
  systeem-/inactieve gebruikers) — 66 totaal.

---

## [1.11.14] — 2026-07-16

### Opgelost — HA-login op de directe poort faalde altijd met 401

- De aanroep naar de Supervisor-auth-API stuurde de addon-token mee als
  `Authorization: Bearer …`. Het `/auth`-endpoint van de Supervisor
  interpreteert élke aanwezige `Authorization`-header echter als
  Basic-auth met de gebruikerscredentials en leest de JSON-body dan niet
  meer (geverifieerd in `supervisor/api/auth.py`) — waardoor iedere
  loginpoging op 401 uitdraaide, ook met correcte gegevens.
- De addon-token gaat nu via de `X-Supervisor-Token`-header (de standaard
  voor addon→Supervisor-aanroepen), zodat de `Authorization`-header vrij
  blijft en de JSON-flow met gebruikersnaam/wachtwoord daadwerkelijk
  gevalideerd wordt. De overige Supervisor-aanroepen (core-API-proxy)
  gebruiken terecht wél Bearer en zijn ongewijzigd.

---

## [1.11.13] — 2026-07-16

### Verbeterd — Login-diagnose directe poort + gecentreerd logo

- "Inloggen mislukt" verhulde twee totaal verschillende oorzaken. De
  Supervisor-antwoorden worden nu onderscheiden: **401** = echt verkeerde
  gebruikersnaam/wachtwoord (melding wijst er nu op dat je je
  HA-*gebruikersnaam* nodig hebt, niet je weergavenaam); **403** = de addon
  mag de auth-API (nog) niet gebruiken (`auth_api`-recht niet actief —
  addon volledig herstarten/updaten) → eigen melding + foutregel in het
  addon-logboek met de statuscode; overige fouten (Supervisor onbereikbaar)
  eveneens gelogd. Backend-fouten tellen niet meer mee voor de
  brute-force-limiet en de audit-regel `login_mislukt` kreeg een
  `reden`-veld.
- Loginpagina: logo, titel en ondertitel staan nu gecentreerd.
- pytest: nieuwe test (502 bij auth-backend-fout, geen rate-limit-impact) —
  61 totaal; Playwright-screenshot van de gecentreerde pagina.

---

## [1.11.12] — 2026-07-16

### Toegevoegd — HTTPS met eigen domein op de directe-toegangspoort

- Nieuwe addon-opties `ssl`, `certfile` en `keyfile`: met `ssl: true`
  draait de directe-toegangspoort (8098) HTTPS met certificaten uit de
  HA `/ssl`-map — je eigen domein via de Let's Encrypt- of DuckDNS-addon
  (config.yaml kreeg `map: ssl:ro`). TLS ≥ 1.2.
- **Fail-closed**: is `ssl` aangezet maar het certificaat onbruikbaar
  (ontbrekend bestand, ongeldige naam, padcomponenten), dan start de
  directe poort helemaal niet — er wordt nooit stil teruggevallen op
  onversleuteld. De ingress-poort blijft altijd gewoon draaien.
- Certificaten worden dagelijks opnieuw ingelezen zodat een
  Let's Encrypt-verlenging zonder addon-herstart wordt opgepikt; de
  sessiecookie krijgt de `Secure`-vlag zodra de poort HTTPS draait.
- Bijvangst-fix: `/data/options.json` (addon-opties van de Supervisor)
  wordt nu expliciet uitgesloten van de eenmalige JSON→SQLite-migratie.
- pytest: 3 nieuwe tests (opties + migratie-uitzondering, certvalidatie
  incl. fail-closed en padtraversal, echte TLS-handshake naar de
  loginpagina) — 60 totaal; runtime-smoke: HTTPS met domein-cert,
  hoofdpoort onaangetast, fail-closed zonder key.

---

## [1.11.11] — 2026-07-16

### Toegevoegd — Loginpagina stylebaar vanuit Instellingen

- Nieuwe kaart **"Loginpagina (directe toegang)"** bij Instellingen → App:
  titel, ondertitel en knoptekst; accentkleur (met één klik overnemen van
  het actieve app-thema) en achtergrondkleur; optionele
  achtergrondafbeelding (upload, max 1 MB); toggle om het app-logo op de
  loginpagina te tonen. i18n in alle 5 talen; nieuwe key
  `login_instellingen` (beheer-only) zit mee in de Excel-backup.
- De server rendert de loginpagina met deze styling (`_login_pagina`) met
  strikte validatie omdat dit een pre-auth-pagina is: alle teksten worden
  ge-escaped, kleuren moeten hex zijn en afbeeldingen een geldige
  `data:image/...`-URL — ongeldige waarden vallen stil terug op de
  defaults. Zonder configuratie blijft de pagina exact zoals hij was
  (titel = app-naam, logo = app-logo).
- pytest: styling-/escaping-test (XSS-poging in de titel wordt ge-escaped,
  ongeldige kleur en externe afbeeldings-URL bereiken de pagina nooit,
  logo-toggle) — 57 totaal; runtime-verificatie met Playwright-screenshots
  van pagina én instellingen-kaart.

---

## [1.11.10] — 2026-07-16

### Toegevoegd — Directe toegang met HA-login (tweede poort)

- Nieuwe optionele poort **8098** voor toegang buiten de HA-ingress om
  (bv. een tablet in de brouwerij): standaard **uit**
  (`ports: 8098/tcp: null`) — zet hem aan door in de addon-netwerkconfig
  een hostpoort in te vullen.
- Inloggen gebeurt met je **echte Home Assistant-account**: de Supervisor
  valideert gebruikersnaam/wachtwoord (`auth_api: true`,
  `POST http://supervisor/auth`). Na login volgt een
  HttpOnly/SameSite=Strict-sessiecookie (24 uur glijdend, in-memory —
  addon-herstart = opnieuw inloggen). Donkere loginpagina in appstijl.
- De sessiegebruiker telt volledig mee voor het **rollenmodel** (4.2) en de
  audit; `X-Remote-User`-headers worden op deze poort genegeerd (daar
  spoofbaar). Strenge login-rate-limit (5 mislukte pogingen per 5 min per
  IP, 429) en audit van login/logout/mislukte pogingen — nooit wachtwoorden.
- `GET /api/whoami` meldt nu ook `sessie: true|false`; de kaart
  "Gebruikers & rollen" toont een **uitlogknop** bij sessie-toegang
  (i18n in alle 5 talen). De ingress-route is volledig onveranderd.
- pytest: 5 nieuwe tests (loginpagina + 401 zonder sessie, 503 zonder
  Supervisor, volledige login/rollen/spoofing/logout-flow, login-rate-limit,
  geen login-endpoint op de ingress-poort) — 56 totaal; runtime-smoke van
  beide poorten.

---

## [1.11.9] — 2026-07-16

### Toegevoegd — Delta-sync i.p.v. hele arrays (ERP-plan 4.3)

- Nieuw endpoint `POST /api/delta/<key>`: de client stuurt alleen de
  gewijzigde/nieuwe records (`upsert`) en verwijderde id's (`delete`)
  i.p.v. de complete array — payloads schalen nu met de wijziging, niet
  met de datasetgrootte. Bouwt direct op de rij-per-record-opslag van 4.1
  (update behoudt de positie, nieuwe records komen achteraan).
- Zelfde garanties als de volledige POST: `X-Data-Version` verplicht
  (409 bij conflict), rollen-afdwinging per key (403), append-only-guard
  voor het journaal, één transactie, audit-regel (`delta`) met tellers.
- Client (`api.ts` + nieuw `utils/delta.ts`, onder de strict-ratchet):
  houdt per key een snapshot van de laatst gesynchroniseerde serverstand
  bij en kiest automatisch delta wanneer dat veilig kan — bij herordening,
  invoeging middenin, records zonder id, gelijke of grotere delta-payload
  of een server zonder delta-endpoint (404/400) valt hij stil terug op de
  volledige POST, die het laatste woord houdt.
- Tests: 12 vitest-tests op de pure delta-logica + 4 op de
  api.ts-integratie met gemockte fetch (89 totaal); 5 pytest-tests op het
  endpoint (volgorde, 409, fallback-signalen, append-only, rollen —
  51 totaal); runtime-smoke met curl — **fase 4 en daarmee het volledige
  ERP-verbeterplan compleet**.

---

## [1.11.8] — 2026-07-16

### Toegevoegd — Gebruikers & rollen (ERP-plan 4.2)

- Simpele autorisatie per Home Assistant-gebruiker, server-side afgedwongen
  op basis van de ingress-headers (`X-Remote-User-Name`): **beheer** mag
  alles, **boekhouding** de financiële vastlegging + gedeelde keys,
  **productie** het brouw-/voorraadwerk + gedeelde keys, **alleen-lezen**
  mag niets wijzigen. Zonder rollenconfiguratie — en buiten HA — geldt voor
  iedereen `beheer` (het oude gedrag).
- Afdwinging per data-key (403 met `reden: rol`) op `/api/data`,
  `/api/commit` én de actie-endpoints: nummeruitgifte en factuurbijlagen
  horen bij boekhouding; test-endpoints, backup-download en backup-trigger
  zijn beheer-only. Geweigerde acties worden geauditeerd (`rol_geweigerd`).
- Nieuwe key `gebruikers_rollen` ({gebruikers, standaard_rol}; alleen
  beheer, strikt gevalideerd — 422 bij een onbekende rolnaam) met
  lockout-guard: de beheerder kan zichzelf niet uit `beheer` zetten.
  Nieuw endpoint `GET /api/whoami` (gebruiker + rol).
- UI: kaart "Gebruikers & rollen" bij Instellingen→App (toewijzing per
  gebruiker, standaardrol, eigen rol zichtbaar); een door de rol geweigerde
  wijziging herlaadt de serverstand met een duidelijke melding i.p.v.
  eindeloos herproberen; `gebruikers_rollen` zit mee in de Excel-backup;
  i18n in alle 5 talen.
- pytest: 5 nieuwe tests (rolmatrix/configvalidatie/lockout-helpers,
  whoami + afdwinging per rol, commit-weigering integraal,
  rollenbeheer-guards) — 46 totaal; runtime-smoke van alle rolpaden.

---

## [1.11.7] — 2026-07-16

### Gewijzigd — SQLite als opslaglaag (ERP-plan 4.1)

- Alle app-data leeft nu in één SQLite-database (`/data/brewadmin.db`,
  stdlib `sqlite3`, WAL-mode) i.p.v. losse JSON-bestanden. De
  `/api/data/<key>`-API en de `X-Data-Version`-headers zijn ongewijzigd —
  de frontend merkt er niets van.
- Bestaande `/data/<key>.json`-bestanden worden bij de eerste start
  automatisch geïmporteerd en als veiligheidskopie (0600) verplaatst naar
  `/data/json_voor_sqlite/`; onleesbare bestanden blijven staan en worden
  gelogd. De nummerreeksen en alle instellingen lopen naadloos door.
- `POST /api/commit` is nu één échte databasetransactie (BEGIN…COMMIT met
  rollback) i.p.v. de twee-fasen tempfile+rename-aanpak; array-keys worden
  rij-per-record opgeslagen (tabel `records`) als fundering voor delta-sync
  (plan 4.3). Bewuste afwijkingen van het plan: één generieke records-tabel
  i.p.v. ~85 losse tabellen en geen SQL-foreign-keys — referentiële
  integriteit blijft app-side via `checkIntegriteit` (plan 1.3).
- Dagelijkse backups exporteren elke key weer als leesbaar `<key>.json`
  (zelfde vorm als voorheen, restore-baar zonder tooling) plus een
  consistente kopie van de database zelf (sqlite-backup-API); de
  database en WAL/SHM-sidecars krijgen 0600 (credentials zitten mee in de
  database).
- pytest: 6 nieuwe tests (WAL actief, scalar-keys, versie-header ==
  hash van geserveerde bytes, lege array blijft bestaan, JSON-migratie
  incl. maskering en onleesbaar bestand, backup-export) — 41 totaal;
  runtime-smoke: migratie, 409/422-paden, nextnr vanaf legacy teller,
  herstart-persistentie.

---

## [1.11.6] — 2026-07-16

### Opgelost — pytest-CI-job faalde op runnerrechten (ERP-plan 3.3-fix)

- `server.py` maakt bij import zijn datamappen aan onder `/data`; op
  GitHub Actions-runners (geen root) gaf dat `PermissionError` tijdens de
  testcollectie. `DATA_DIR` is nu overridebaar via de omgevingsvariabele
  `BREWADMIN_DATA_DIR` en `tests/conftest.py` zet die vóór de import naar
  een tijdelijke map — pytest draait daarmee ook zonder root. In de addon
  blijft het pad gewoon `/data`.

---

## [1.11.5] — 2026-07-16

### Toegevoegd — Gestructureerde serverlogging + /api/health (ERP-plan 3.6)

- Serverlogging via stdlib `logging` met JSON-regels naar stdout (één regel
  per gebeurtenis met `ts`/`level`/`msg`/`bron` + contextvelden); alle 26
  `print()`-regels omgezet, fouten loggen op error-niveau, en de
  HTTP-toegangslog (niet-routinestatussen) loopt via dezelfde formatter.
- Nieuw endpoint `GET /api/health`: status van de vier achtergrondthreads
  (backup, auto-metingen, cold-crash, carbonatie-CO₂), laatste lokale
  backupdatum, data-dir-check en uptime. `ok: false` zodra een thread dood
  is of de datamap ontbreekt.
- Dashboard toont een compacte healthregel (groen "Server en
  achtergrondtaken OK · laatste backup {datum}", oranje bij een probleem of
  een backup ouder dan 2 dagen); typed `getServerHealth()` in api.ts,
  i18n in alle 5 talen.
- 4 nieuwe pytest-tests (health zonder threads, laatste-backupdatum, dode
  thread → ok:false, JSON-logformaat) — **fase 3 van het ERP-plan compleet**.

---

## [1.11.4] — 2026-07-16

### Gewijzigd — Pagina's opsplitsen: eerste extracties + boy-scout-regel (ERP-plan 3.5)

- ZIP-schrijver (STORE) uit BoekhoudingPage naar `src/utils/zip.ts`
  (`makeZip`/`crc32`) — puur, getest (referentie-CRC, ZIP-structuur) en
  onder de strict-ratchet.
- `getPeriodes` (kwartaal-/maandperiodes) was gedupliceerd in
  BoekhoudingPage en StatiegeldPage → één gedeelde functie in
  `src/utils/btw.ts` met optionele locale voor maandlabels; getest
  (datumbereiken, schrikkeljaar, labels).
- Boy-scout-regel verankerd in CLAUDE.md: bij onderhoud aan grote pagina's
  pure logica naar `src/utils/` (mét test) en zelfstandige
  modals/tabbladen naar eigen bestanden — geen big-bang-refactors.

---

## [1.11.3] — 2026-07-16

### Toegevoegd — TypeScript aanscherpen (ERP-plan 3.4)

- Nieuwe strict-ratchet `tsconfig.strict.json`: `src/utils`, `src/types` en
  `src/i18n` type-checken onder volledige `strict: true` (bleken al schoon
  dankzij het fase 2/3-werk) en moeten dat blijven; de include mag alleen
  groeien. Draait via het nieuwe `npm run typecheck` en in de CI-workflow.
- Eerste page-props getypt: AccijnsPage heeft nu een `AccijnsPageProps`-
  interface (Batch/AccijnsRecord/AccijnsAangifte/…) i.p.v. `: any`;
  `AccijnsRecord` aangevuld met de runtime-velden die de pagina leest
  (verpakking_type, aantal, batch_nummer, betaal_datum, totaal_liter).
- CLAUDE.md-conventies bijgewerkt (ratchet + boy-scout-regel voor page-props).
- Werkwijze-blok in docs/ERP-STATUS.md geactualiseerd: tests + typecheck
  horen nu expliciet bij elk punt.

---

## [1.11.2] — 2026-07-16

### Toegevoegd — GitHub Actions CI (ERP-plan 3.3)

- Nieuwe workflow `.github/workflows/ci.yml` (push naar main + elke PR) met
  vier jobs: **typecheck + vitest + productie-build** (Node 20, `tsc
  --noEmit` — de drie resterende typefouten in BoekhoudingPage zijn
  daarvoor opgelost), **pytest** voor server.py (Python 3.12),
  **Docker-build** van het addon-image (multi-stage, zonder push) en een
  **versie-bump-lint**: config.yaml moet een bijbehorende
  `## [versie]`-sectie in CHANGELOG.md hebben en op PR's moet de versie
  afwijken van de basisbranch (versie-bump per commit, zie CLAUDE.md).

---

## [1.11.1] — 2026-07-16

### Toegevoegd — pytest-suite voor server.py (ERP-plan 3.2)

- 31 tests in `tests/test_server.py` (`python3 -m pytest`): unit-tests op de
  pure helpers (key- en upload-validatie incl. path-traversal,
  schemavalidatie, append-only-guard, secrets-maskering, atomic write) én
  integratietests tegen de echte handler op een efemere poort met een
  tijdelijke DATA_DIR — optimistic locking (409), schemavalidatie en
  append-only via HTTP (422), atomaire `/api/commit` (conflict of
  append-only-schending schrijft níets), `/api/nextnr` (gescheiden reeksen,
  20 parallelle clients → 0 dubbele nummers), rate-limiting (429 +
  Retry-After), 413 boven de request-limiet, upload/delete-upload,
  sentinel-merge van secrets en de server-audit.
- pytest is een dev-dependency; server.py zelf blijft stdlib-only.
- Documentatie: CLAUDE.md-testsectie uitgebreid; de `/api/ping`-rij in de
  endpointtabel gecorrigeerd (geen echte route — SPA-fallback; een echte
  health-check volgt in ERP 3.6).

---

## [1.11.0] — 2026-07-16

### Toegevoegd — Vitest-testsuite op de pure logica (ERP-plan 3.1)

- Vitest als dev-dependency met `npm test` / `npm run test:watch`; 67 tests
  in `src/utils/__tests__/` over de financiële kernlogica: accijns
  (tarieven, historie, maand-lock), BTW (periodekeys, periode-lock,
  **rollover**, grondslag-BTW), centen/totalisering, journaalboekingen
  (uitsplitsing, storno-flow, W&V uit journaal), bankreconciliatie
  (**MT940-parser**, match-score, saldo-controle, **PSP-combinatie**),
  **voorraadPerLocatie** (cap tegen phantom voorraad), ouderdomsanalyse,
  batchkostprijs/COGS en de **Excel-backup-round-trip** (incl. cel-chunking
  en legacy Uitslagen-migratie).
- Testbaarheids-refactors zonder gedragswijziging: `parseMT940`,
  `isPspTransactie` en `zoekPspCombinatie` verhuisd van BoekhoudingPage naar
  `src/utils/bank.ts`; `excel.ts` gesplitst in puur
  `bouwBackupWerkboek`/`parseBackupWerkboek` + dunne DOM-wrappers;
  `api.ts` werkt nu ook buiten de browser (window-guard).

---

## [1.10.99] — 2026-07-16

### Toegevoegd — COGS-optie: marge op werkelijke kostprijs (ERP-plan 2.6)

- De W&V (Boekhouding → Rapporten) toont naast de bestaande opstelling
  (inkoop direct als kosten) een blok "Marge op werkelijke kostprijs":
  de uitgeleverde liters in de periode tegen de kostprijs per liter van hun
  batch (grondstoffen, utilities, verpakking en accijns), met brutomarge en
  marge-%. Interne uitleveringen tellen niet mee; liters uit batches zonder
  bekende kostprijs worden apart gemeld i.p.v. stil de marge te flatteren.
- `berekenBatchKostprijs` uit `berekenProductKostprijs` gelicht (zelfde
  uitkomst, nu ook per batch bruikbaar) + nieuwe pure functie `berekenCogs`
  in `utils/calculations.ts`.

---

## [1.10.98] — 2026-07-16

### Toegevoegd — Ouderdomsanalyse debiteuren/crediteuren (ERP-plan 2.5)

- Nieuw rapport "Ouderdom" (Boekhouding → Rapporten): openstaande verkoop-
  en inkoopfacturen per relatie in buckets 0-30 / 31-60 / 61-90 / > 90 dagen
  (sinds factuurdatum), met totalenregel en CSV-export. Creditnota's tellen
  negatief mee zodat de totalen exact aansluiten op de balansposten
  debiteuren/crediteuren. Buckets 61-90 en > 90 kleuren oranje/rood.
- Pure functie `ouderdomsAnalyse` in `utils/calculations.ts` (cent-exact,
  relatie-groepering hoofdletterongevoelig) — direct unit-testbaar.

---

## [1.10.97] — 2026-07-16

### Toegevoegd — Bankreconciliatie versterkt (ERP-plan 2.4)

- **Match-score i.p.v. eerste-bedrag-match**: automatische koppeling van
  banktransacties weegt naast het bedrag (toegangseis, ±€0,01) nu ook het
  kenmerk (factuurnummer in omschrijving/referentie, zwaarst) en de
  tegenpartijnaam mee (`scoreMatch`/`besteMatch` in `src/utils/bank.ts`).
  Bij meerdere kandidaten met gelijke score wordt bewust níet gekoppeld:
  de transactie krijgt een "meerdere kandidaten"-markering en wordt
  handmatig gekoppeld — twee gelijke bedragen kunnen niet meer stil aan de
  verkeerde factuur worden gehangen.
- **Saldo-aansluitcontrole per import**: het Bank-tabblad toont na import een
  controlebalk met (1) de saldomutatie van het afschrift vs. de som van de
  transacties (bestand incompleet?), (2) de aansluiting van het beginsaldo op
  het laatst bekende eindsaldo uit `bank_saldi` (ontbreekt er een afschrift?)
  en (3) het gekoppelde vs. ongekoppelde bedrag — dit rekent live mee met
  handmatig (ont)koppelen.

---

## [1.10.96] — 2026-07-16

### Toegevoegd — Balans compleet (ERP-plan 2.3)

- **Crediteuren** op de balans: openstaande inkoopfacturen (was hardcoded €0).
- **Liquide middelen** op de balans: bij elke MT940-import wordt het
  eindsaldo per IBAN vastgelegd in de nieuwe `bank_saldi`-store (nooit
  overschreven door een ouder afschrift); de balans toont de som met
  saldodatum per rekening.
- **Jaarafsluiting met beginbalans-overdracht**: nieuwe `jaarafsluitingen`-store
  en een "Boekjaar afsluiten"-knop op de balans die de balansposten en het
  eigen vermogen vastlegt. De balans toont daarnaast een EV-verloopkaart:
  beginbalans (vorige afsluiting) + resultaat boekjaar (journaal-W&V) =
  berekend eigen vermogen, met het aansluitverschil t.o.v. het EV als
  sluitpost als controlecijfer.
- Beide nieuwe stores zitten in de Excel-backup (sheet resp. Instellingen)
  en in de server-schemavalidatie; i18n in alle 5 talen.

---

## [1.10.95] — 2026-07-16

### Toegevoegd — Bedragen in centen + BTW op grondslag (ERP-plan 2.2)

- Factuurtotalen worden bij het aanmaken cent-exact berekend (integer-centen,
  nieuwe util `src/utils/centen.ts`) en als canonieke cent-velden opgeslagen
  (`netto_cent`/`btw_cent`/`bruto_cent` op verkoopfacturen,
  `totaal_*_cent` op inkoopfacturen); de euro-velden blijven bestaan voor
  weergave en oudere facturen. Geen float-drift meer in totalen.
- De BTW-aangifte berekent de verschuldigde BTW (rubriek 1a/1b én het
  "te betalen"-bedrag op de periodekaart) nu over de som van de grondslag per
  tarief — conform Belastingdienst-regels — in plaats van als optelsom van per
  regel afgeronde bedragen (`omzetBtwOpGrondslag` in `src/utils/btw.ts`).
  De voorbelasting blijft de som van de werkelijk gefactureerde BTW.
- Het ingediende aangiftebedrag is daarmee exact gelijk aan de invulhulp;
  uitlegregel toegevoegd in de invulhulp (alle 5 talen).

---

## [1.10.94] — 2026-07-16

### Toegevoegd — Licht journaalmodel (ERP-plan 2.1)

- Nieuwe append-only datasleutel `journaal`: onveranderlijke journaalregels
  in hele centen, geboekt op het moment dat een financieel feit definitief
  wordt — verkoopfactuur uitgereikt (kassa, order, creditnota, losse factuur,
  bankboeking), inkoopfactuur vastgelegd (incl. bankboekingen en automatische
  PSP-kostenpost), accijnsaangifte ingediend en BTW-aangifte ingediend.
- Correcties zijn altijd tegenboekingen (storno): wijzigen/verwijderen van
  een nog muteerbare inkoopfactuur, BTW-correctie op een orderfactuur en het
  terugzetten van een BTW-aangifte boeken de oude regels exact tegen.
- De server dwingt append-only af: een POST/commit die bestaande
  journaalregels wijzigt of laat verdwijnen wordt met 422 geweigerd.
- Winst & Verlies (rapport + CSV + ZIP-export) leest nu uit het journaal;
  accijnskosten blijven bewust uit de per maand bevroren accijnsrecords komen.
- Nieuw rapport "Journaal" (Boekhouding → Rapporten) met dagboek-badges,
  storno-markering en CSV-export.
- Eenmalige opbouw: bestaande verkoop-/inkoopfacturen en ingediende
  accijns-/BTW-aangiftes worden bij de eerste start als journaalregels
  (gemarkeerd `migratie`) ingeboekt, zodat rapporten direct aansluiten.
- Excel-backup bevat het journaal als eigen sheet; import voegt alleen
  ontbrekende regels toe (union op id) en respecteert append-only.

---

## [1.10.93] — 2026-07-15

### Ontwikkeling — verificatie-skill

- Nieuwe `.claude/skills/verify/SKILL.md` met het recept om de app headless
  te bouwen, te starten en met Playwright end-to-end te verifiëren
  (SPA-pad `/app/static`, testdata-seeding, rate-limiter- en taal-gotcha's).
  Geen functionele wijzigingen in de app zelf.

---

## [1.10.92] — 2026-07-15

### Toegevoegd — Rebranden van afgevulde biervoorraad

- Op de Productenpagina kan (een deel van) de beschikbare voorraad van een
  afvulling naar een ander product worden verplaatst via de nieuwe
  **↪ Rebranden**-knop naast de afboek-knop. De batch en de bevroren
  accijnsgegevens (voorcalc per eenheid + tariefsnapshot) blijven
  ongewijzigd; alleen het product en de bijbehorende artikel-SKU veranderen.
- Bij een deel wordt de afvulling gesplitst in twee rijen; het rebrand-aantal
  is begrensd op de nog beschikbare voorraad, zodat al gepickte, uitgeleverde
  of afgeboekte stuks bij het oorspronkelijke product blijven. Bij de
  volledige (onaangeroerde) afvulling wordt de rij in-place omgehangen zodat
  alle bestaande verwijzingen intact blijven.
- In de modal kan direct een nieuw product worden aangemaakt (zelfde patroon
  als bij het afvullen). Gerebrande rijen tonen een herkomst-badge
  ("Rebrand van …"); elke rebrand wordt vastgelegd in het voorraadlogboek
  (nieuw logtype) en het auditlog.

---

## [1.10.91] — 2026-07-15

### Opgelost — Off-volume backup: Permission denied op /backup/brewadmin

- De addon draait als niet-root (`appuser`), maar Home Assistant mount de
  `/backup`-map als root — de dagelijkse offsite-ZIP faalde daardoor met
  `[Errno 13] Permission denied`. `entrypoint.sh` maakt de submap
  `/backup/brewadmin` nu bij het opstarten (als root) aan en geeft
  `appuser` er schrijfrechten, net zoals dat al voor `/data` gebeurde.
  Alleen de eigen submap wordt aangepast, nooit heel `/backup`.

---

## [1.10.90] — 2026-07-15

### Toegevoegd — Append-only server-audit (ERP-plan 1.5)

- De server logt voortaan élke gegevensmutatie (losse opslag, atomaire
  commit, factuurnummer-uitgifte) naar maandelijkse JSONL-bestanden in
  `/data/server_audit/`: tijdstip, IP, HA-gebruiker (indien door ingress
  meegegeven), omvang en de versie-hash vóór en ná de wijziging.
  Samenhangende commit-writes delen een commit-id.
- Dit logboek is bewust **niet** bereikbaar of wijzigbaar via de app-API
  (in tegenstelling tot het bestaande client-side auditlog) en is daarmee
  het eerste bewijskrachtige mutatiespoor.
- De audit-map wordt meegenomen in de dagelijkse backup en volgt dezelfde
  7-jaarshorizon (maandbestanden ouder dan 7 jaar worden opgeruimd).

---

## [1.10.89] — 2026-07-15

### Toegevoegd — Server-side schemavalidatie (ERP-plan 1.4)

- De server dwingt per bekende gegevenssoort het containertype af (array,
  object of tekst) op zowel `POST /api/data/<key>` als `POST /api/commit`.
  Eén verkeerd verzoek (bijv. een object waar een array hoort) kan de
  app-data dus niet meer vervangen; het antwoord is een 422 met de
  verwachte vorm. Onbekende keys blijven vrij (voorwaartse compatibiliteit).
- De app behandelt zo'n definitieve afwijzing (400/413/422) nu correct:
  geen eindeloze herhaalpogingen meer, maar de actuele serverdata herladen
  en een duidelijke melding (5 talen). Voorheen bleef een afgewezen opslag
  elke 15 seconden opnieuw proberen.

---

## [1.10.88] — 2026-07-15

### Toegevoegd — Data-gezondheid: referentiële integriteit (ERP-plan 1.3)

- Nieuwe sectie **Instellingen → App → Data-gezondheid**: controleert met
  één klik alle onderlinge verwijzingen (20 relaties over 12
  gegevenssoorten) op verweesde records en toont precies welk record met
  welk veld nergens meer naartoe wijst.
- Nieuwe herbruikbare functie `checkIntegriteit` (`src/utils/integriteit.ts`),
  puur en unit-testbaar.
- **Guard bij batch verwijderen:** een batch met uitleveringen of
  accijnsrecords (fiscaal vastgelegd) kan niet meer verwijderd worden —
  voorheen bleven die records verweesd achter.

---

## [1.10.87] — 2026-07-15

### Gewijzigd — Botsingsvrije record-id's (ERP-plan 1.2)

- Nieuwe records krijgen voortaan een tijdgebaseerde, monotone id in plaats
  van `hoogste+1`. Daarmee kan een verwijderd record zijn id niet meer
  "doorgeven" aan een later aangemaakt record (verwijzingen vanuit accijns,
  picks e.d. wezen dan stil naar het verkeerde record) en kunnen twee
  gelijktijdige apparaten geen dubbele id's meer uitdelen.
- Id's blijven bewust numeriek zodat alle bestaande data, vergelijkingen en
  sorteringen ongewijzigd blijven werken. (Afwijking van het oorspronkelijke
  plan-idee "UUID-strings": zelfde doel, zonder risico voor de 95 bestaande
  aanroepplekken die numerieke id's aannemen.)

---

## [1.10.86] — 2026-07-15

### Toegevoegd — Atomaire multi-key opslag (ERP-plan 1.1)

- Nieuw endpoint `POST /api/commit`: schrijft meerdere gegevenssoorten in
  één atomaire transactie (eerst alle tempbestanden, dan alle renames),
  met dezelfde optimistic-locking-controle als losse opslag — bij één
  conflict wordt niets geschreven (409 met de conflicterende keys).
- De app bundelt opslagen die bij één handeling horen (bijv. order
  afronden: picks + uitleveringen + accijns + factuur + bestelling + log)
  nu automatisch tot zo'n commit. Voorheen waren dat 5–6 losse verzoeken
  die half konden slagen bij een fout halverwege.
- Werkt transparant: pagina's hoefden niet aangepast; tegen een oudere
  server valt de app terug op losse opslagen.

---

## [1.10.85] — 2026-07-15

### Gewijzigd — Excel-backup beschermd tegen stille afkapping (ERP-plan 0.8)

- Excel kapt celwaarden boven ~32.767 tekens stil af, wat bij herstel tot
  onherstelbaar kapotte records leidde. Elke cel die daar in de buurt komt
  (grote geneste JSON, base64) wordt nu automatisch opgesplitst in
  chunk-kolommen (`veld~0`, `veld~1`, …) die bij import weer worden
  samengevoegd — zelfde principe als de bestaande logo-chunking, nu voor
  álle data. Oude backups blijven gewoon leesbaar.
- Een mislukte import toont nu de foutdetails in de melding (en console)
  in plaats van alleen een generiek "ongeldige backup".

---

## [1.10.84] — 2026-07-15

### Gewijzigd — Voorraad-lekken gedicht (ERP-plan 0.7)

- **Lot bewerken logt nu in het voorraadverloop:** een wijziging van de
  lothoeveelheid via het bewerkformulier schrijft voortaan — net als de
  correctieknop — een `correctie`-regel in het mutatielog, zodat het
  voorraadverloop sluitend blijft.
- **Bier-telverschillen bij inventarisatie worden echt teruggeboekt:** bij
  het afronden met correcties wordt een tekort als afboeking (vermis) en een
  overschot als bijboeking geregistreerd, inclusief accijns-voorcalc en
  verwijzing naar de inventarisatie. Voorheen werd alleen de accijnsimpact
  getoond en bleef de administratieve voorraad ongewijzigd.
- **Tankvolume-controle bij afvullen** (Batches én Batchflow): wie meer
  liters afvult dan er volgens de volumebalans nog in de tank zit, krijgt
  een expliciete waarschuwing met de resterende liters in plaats van dat de
  overschrijding stil werd weggeclampt (accijns-relevant).

---

## [1.10.83] — 2026-07-15

### Beveiliging — API-geheimen niet meer uitleesbaar via de browser (ERP-plan 0.6)

- `GET /api/data/<creds-key>` maskeert voortaan de gevoelige velden
  (Brewfather-apiKey, WooCommerce-key/secret, Anthropic-apiKey,
  SMTP-wachtwoord) met een `__SECRET__`-sentinel. De browser krijgt de echte
  geheimen dus nooit meer te zien; alleen de server-proxies gebruiken ze.
- Opslaan vanuit de instellingen blijft gewoon werken: stuurt de client de
  sentinel terug, dan vult de server de opgeslagen waarde weer in. Ook de
  test-knoppen (Brewfather/WooCommerce/SMTP) werken met de sentinel.
- Credentials-bestanden in `/data` krijgen bestandsrechten `0600`
  (bij opslaan én eenmalig bij het opstarten van de addon).

---

## [1.10.82] — 2026-07-15

### Gewijzigd — Backup off-volume + bijlagen meegenomen (ERP-plan 0.5)

- De dagelijkse backup neemt nu ook de map met geüploade factuurbijlagen
  (PDF's/afbeeldingen) mee — die vielen voorheen buiten élke backup terwijl
  ze onder de fiscale bewaarplicht vallen.
- Elke backup wordt daarnaast als ZIP weggeschreven naar de Home
  Assistant-backupmap (`/backup/brewadmin/`), een **ander volume** dan
  `/data`. Gaat het datavolume verloren, dan zijn de snapshots daar nog.
  Zelfde retentiebeleid (30 dagen dagelijks / 1 jaar wekelijks / 7 jaar
  maandelijks). Vereist de nieuwe `backup:rw`-mapping in `config.yaml`
  (addon herstart na update volstaat); zonder die map wordt de off-volume
  stap stil overgeslagen.
- De backup-download (`GET /api/backups/<datum>`) bevat nu ook de bijlagen.

---

## [1.10.81] — 2026-07-15

### Gewijzigd — Facturen bevriezen + harde periode-lock (ERP-plan 0.3/0.4)

- Verkoopfacturen krijgen bij het aanmaken (kassa, order afronden, losse
  factuur, bankboeking, statiegeld-creditnota) de vlag `definitief` —
  uitgereikte facturen zijn onveranderlijk; correcties horen via een
  creditnota te lopen. Statuswijzigingen (betaald, herinnering) blijven
  gewoon mogelijk.
- **Harde periode-lock BTW:** inkoopfacturen die meetellen in een ingediende
  of betaalde BTW-periode kunnen niet meer gewijzigd of verwijderd worden
  (duidelijke melding). Ook de BTW-correctieknop op een orderregel is
  geblokkeerd zodra de gekoppelde factuur in een ingediende periode valt.
- **Harde periode-lock accijns:** een AGP-verplaatsing waarvan het
  accijnsrecord in een reeds ingediende (niet alleen betaalde) aangiftemaand
  valt, kan niet meer verwijderd worden.
- Nieuwe herbruikbare helpers: `geslotenPeriodeSets`/`magFactuurMuteren`
  (`src/utils/btw.ts`) en `accijnsMaandGesloten`
  (`src/utils/calculations.ts`).

---

## [1.10.80] — 2026-07-15

### Gewijzigd — Factuurnummering server-side (ERP-plan 0.2)

- Factuur- en creditnotanummers worden nu atomair door de server uitgegeven
  via `POST /api/nextnr` in plaats van door de browser berekend. Twee
  kassa's/vensters kunnen daardoor nooit meer hetzelfde nummer krijgen en
  verwijderde facturen leiden niet meer tot nummer-hergebruik.
- De teller start automatisch vanaf het maximum van de oude tellerstand
  (`factuur_counter`) én het hoogste bestaande factuurnummer — ook veilig na
  een backup-restore.
- Creditnota's (statiegeldretour) hebben nu een eigen nette reeks
  (`CN-jjjj-0001`) los van de factuurreeks; de oude vermenging van twee
  tellerformaten in één object is daarmee opgelost.
- Het nummer wordt pas ná alle validaties opgehaald zodat een afgebroken
  verkoop/afronding geen gat in de reeks veroorzaakt. Bij een
  verbindingsfout stopt de flow met een duidelijke melding (5 talen).

---

## [1.10.79] — 2026-07-15

### Toegevoegd — Conflictdetectie bij gelijktijdig gebruik (ERP-plan 0.1)

- De server geeft bij elke data-GET een versie-hash mee (`X-Data-Version`) en
  controleert die bij opslaan. Slaan twee vensters/apparaten dezelfde
  gegevens tegelijk op, dan wordt de tweede opslag geweigerd (409) in plaats
  van dat die de eerste stilletjes overschrijft (voorheen last-write-wins).
- De app laadt bij zo'n conflict automatisch de actuele gegevens opnieuw en
  toont een duidelijke melding dat de laatste wijziging opnieuw ingevoerd
  moet worden (nieuwe vertaalsleutel in alle 5 talen).
- Opslagverzoeken per gegevenssoort worden nu geserialiseerd zodat snelle
  opeenvolgende wijzigingen geen vals conflict veroorzaken. Oudere frontends
  zonder versie-header blijven werken (geen versiecontrole).

---

## [1.10.78] — 2026-07-15

### Toegevoegd — ERP-verbeterplan: voortgangsstatus

- Nieuw document `docs/ERP-STATUS.md`: afvinkbare checklist van alle punten
  uit het ERP-verbeterplan (fase 0 t/m 4) met logboek. Dient als startpunt
  voor vervolgsessies. Documentatie-only.

---

## [1.10.77] — 2026-07-15

### Toegevoegd — ERP-review & verbeterplan

- Nieuw document `docs/ERP-VERBETERPLAN.md`: volledige review van de app
  vanuit ERP-perspectief (data-integriteit, fiscaal/financieel, voorraad &
  traceability, security, kwaliteit) plus een gefaseerd verbeterplan
  (fase 0 t/m 4) met top-10-risicolijst en sprintvolgorde. Documentatie-only;
  geen functionele wijzigingen.

---

## [1.10.76] — 2026-07-15

### Toegevoegd — Batchflow: ingrediënt koppelen aan alternatief + kosten

- In de afboek-tabel van de Batchflow-pagina (fase **Brouwen**, en de
  dry-hop-afboeking bij **Vergisten**) kan een ingrediëntregel nu — net als op
  de Batches-pagina — via de 🔗-pill gekoppeld worden aan een (alternatief)
  ingrediënt uit de catalogus. Handig wanneer het receptingrediënt niet op
  voorraad is: na koppelen volgen de voorraadcheck en lot-keuze het gekozen
  alternatief.
- Niet-gematchte regels tonen een oranje **Koppelen**-knop; reeds afgeboekte
  regels tonen alleen nog de vastgelegde koppeling (niet meer wijzigbaar).
- De afboek-tabel toont nu ook een **Kosten**-kolom per regel (vastgelegde
  kosten of lotprijs × hoeveelheid) plus een totaalregel — zelfde berekening
  als op de Batches-pagina.

---

## [1.10.75] — 2026-07-15

### Toegevoegd — Bank: gebundelde PSP-uitbetalingen uitsplitsen

- Eén credittransactie van een PSP (Mollie, Stripe, e.d.) kan nu aan
  **meerdere verkoopfacturen** tegelijk gekoppeld worden via de nieuwe knop
  **PSP uitsplitsen** in de Bank-tab.
- De MT940-import **herkent PSP-uitbetalingen** automatisch (op tegenpartij/
  omschrijving) en stelt een passende combinatie van open facturen voor,
  rekening houdend met transactiekosten; de gebruiker bevestigt in de modal.
- Het verschil tussen de som van de facturen en het uitbetaalde bedrag wordt
  automatisch als **betaalde kostenpost** (inkoopfactuur, BTW% instelbaar,
  standaard 21%) geboekt. Gekoppelde facturen gaan op betaald met de
  transactiedatum.
- Ontkoppelen draait alles terug: de kostenpost wordt verwijderd en facturen
  die door de koppeling betaald waren gemarkeerd, gaan terug naar open.
- De koppeling wordt onthouden en bij herimport van het afschrift hersteld.

## [1.10.74] — 2026-07-15

### Toegevoegd — Kassa: prijzen incl. of excl. BTW tonen

- Nieuwe toggle bij de producten in de kassa om de prijzen op de
  productkaarten **incl. of excl. BTW** weer te geven. Standaard excl. BTW
  (de opgeslagen verkoopprijs); de weergave heeft geen invloed op de
  bon of factuur.

## [1.10.73] — 2026-07-15

### Gewijzigd — Kassa: vaste productprijzen met aparte kortingsregel

- De prijs per bonregel is in de kassa **niet meer handmatig aan te passen**;
  de prijs komt altijd uit het artikel (normaal of B2B-prijs).
- Nieuw: **kortingsregel** op de bon — als vast bedrag (€, incl. BTW) of als
  percentage. De korting wordt per BTW-tarief verdeeld en komt als aparte
  kortingsregel op de bestelling en factuur, net als de vaste klantkorting.
  Statiegeld valt buiten de korting.

## [1.10.72] — 2026-07-15

### Opgelost — Klantstatistieken in de kassa tellen nu alle aankopen mee

- **Verkoopfacturen** zonder klantkoppeling worden nu ook automatisch aan de
  klantkaart gekoppeld: eerst via de bijbehorende bestelling (betrouwbaarste
  bron), anders op e-mail of unieke klantnaam. Facturen van vóór de
  order-koppeling telden niet mee in de klantstatistieken, waardoor de kassa
  (en de klantenpagina) te weinig aankopen, een verkeerde laatste
  aankoopdatum en geen openstaand saldo toonden.

## [1.10.71] — 2026-07-15

### Verbeterd — Bestellingen koppelen nu overal automatisch aan de klantkaart

- Bestellingen zonder klantkoppeling die op **e-mail** (of, als de naam
  uniek is, op **exact dezelfde klantnaam**) bij een bestaande klant horen,
  worden nu automatisch gekoppeld — ongeacht waar ze vandaan komen (oude
  WooCommerce-imports, handmatige orders, backup-import). Voorheen gebeurde
  dit alleen bij het opslaan van een klantkaart of via de koppel-knop op de
  klantdetailpagina, waardoor orders van al bestaande klanten ongekoppeld
  bleven.
- Bij de **WooCommerce-import** worden nieuwe orders direct aan de juiste
  klantkaart gekoppeld in plaats van eerst als "ongekoppeld" binnen te komen.
- Bij naamgenoten (twee klanten met exact dezelfde naam) wordt bewust níét
  automatisch gekoppeld; die orders blijven handmatig te koppelen via de
  klantkaart.

## [1.10.70] — 2026-07-14

### Verbeterd — Kassa via het dashboard + lot-voorraad in het Hop-schema

- De **Kassa** is verplaatst uit het hoofdmenu naar een knop bovenaan het
  dashboard — het menu blijft compacter en de kassa is nog steeds met één
  klik bereikbaar.
- In het **Hop-schema** (brouwdag) toont de lot-keuzelijst nu per lot de
  beschikbare voorraad, omgerekend naar de eenheid van de hop-additie.
- Dekt het gekozen lot de hoeveelheid niet, dan verschijnt een waarschuwing
  met een **Splits restant**-knop: de additie wordt gesplitst in een regel
  voor wat het lot nog heeft en een extra regel voor het restant, waarvoor
  een ander lot gekozen kan worden.

## [1.10.69] — 2026-07-14

### Verbeterd — Bestellingen op naam koppelen aan een klant

- Ongekoppelde bestellingen met **exact dezelfde klantnaam** (maar zonder of
  met een afwijkend e-mailadres) zijn nu ook aan de klantkaart te koppelen.
  De hint-banner in de klantdetail telt deze bestellingen mee en de knop
  "Koppel bestellingen aan deze klant" koppelt ze in één keer.
- Bij het opslaan van een klantkaart worden naam-matches ook automatisch
  gekoppeld, net als e-mailmatches.

## [1.10.68] — 2026-07-14

### Nieuw — Kassa (POS) voor directe bierverkoop

- Nieuw **Kassa**-scherm in de hoofdnavigatie: producten aantikken, bon
  opbouwen en direct afrekenen (contant, PIN of op rekening). Eén bevestiging
  boekt alles in één keer: bestelling (afgerond), picks, uitleveringen,
  accijns (bij levering uit AGP), voorraadlog en verkoopfactuur — bij contant/
  PIN meteen op status Betaald.
- **Terugkerende klanten direct in beeld**: recente klanten als één-tik-chips
  (met aantal aankopen en laatste aankoopdatum), zoeken op naam/bedrijf/
  nummer/e-mail, en bij een geselecteerde klant zijn eerdere aankopen als
  snelknoppen om de vaste bestelling te herhalen. Klantkorting en B2B-prijzen
  worden automatisch toegepast; openstaand saldo is zichtbaar.
- Productkaarten tonen live voorraad (FEFO-allocatie bij verkoop; privé/
  balieverkoop alleen uit voorraad buiten AGP, conform de bestaande
  orderregels). Automatische statiegeldregels op de factuur, vrije regels
  voor overige verkoop, en snel een nieuwe klant aanmaken vanaf de kassa.

## [1.10.67] — 2026-07-14

### Nieuw — Tankkeuze met beschikbaarheid bij het plannen van een batch

- De plus-kaart in de batch flow heeft nu ook een tankkeuze. Per tank zie je
  direct de beschikbaarheid: **vrij**, **gepland** (al geclaimd door een
  andere geplande batch — kiezen mag) of **bezet** (er zit bier in de tank —
  niet selecteerbaar), plus de reinigingsstatus als die niet Ontsmet is.

### Gewijzigd — Ontsmet-eis verplaatst van plannen naar brouwdag

- Een tank hoeft niet meer Ontsmet te zijn om hem aan een batch te koppelen:
  ontsmetten doe je op de brouwdag zelf. Bij het plannen (Gepland/Brouwen)
  mag daarom elke tank gekozen worden — in het batchformulier zijn vuile of
  gereinigde tanks niet langer uitgegrijsd; de reinigingsstatus blijft als
  informatie zichtbaar.
- De ontsmet-eis wordt nu afgedwongen op het moment dat het bier de tank in
  gaat: bij het opslaan van een batch met status Vergisten/Conditioneren
  (harde blokkering, zoals voorheen) en bij de flow-overgang naar Vergisten
  (bevestigingsvraag met de huidige tankstatus). Tankverplaatsingen van bier
  vereisen onveranderd een ontsmette doeltank.

## [1.10.66] — 2026-07-14

### Nieuw — Nieuwe batch plannen vanuit de batch flow

- Het batchflow-overzicht heeft naast de actieve batches een plus-kaart
  gekregen: **Nieuwe batch plannen**. Klikken opent een compact formulier in
  dezelfde kaart waarin je een recept kiest (optioneel), de naam en brouwdatum
  invult en het batchnummer automatisch voorgesteld krijgt.
- Bij aanmaken met recept worden — net als via de Recepten-pagina — de
  receptdoelen (OG/FG/ABV) als verwacht-waarden, het volume, kleur, kooktijd,
  vergistings- en maischprofiel én alle recept-ingrediënten overgenomen. De
  nieuwe batch opent direct in de flow op de fase Gepland.

## [1.10.65] — 2026-07-14

### Opgelost — Vergistingsvoortgang weer zichtbaar op dashboard en batchpagina

- Sinds de verwacht-FG/OG-migratie (1.10.62) heeft een batch die nog gist geen
  gemeten FG meer — de voortgangsbalk "Vergistingsvoortgang" op het dashboard
  (tankkaarten) en de batchdetailpagina verdween daardoor. De berekening valt
  nu terug op `verwacht_og`/`verwacht_fg` (recept-doel of Brewfather-schatting),
  net als de batch flow al deed, zodat de voortgang weer toont zodra er een
  SG-meting is.

## [1.10.64] — 2026-07-14

### Gewijzigd — Tijdlijn batch flow: één stap tegelijk

- Een stap selecteren in de tijdlijn deselecteert automatisch de eerder
  geselecteerde stap: je ziet altijd maar één fasekaart tegelijk. Nogmaals
  klikken op de geselecteerde stap klapt de fase weer dicht.

## [1.10.63] — 2026-07-14

### Nieuw — Batch-taken per flow-stap

- Elke stap van de batch flow heeft nu z'n eigen taken. Takengroepen zijn
  gekoppeld aan een flow-stap via een nieuw **Flow-stap**-veld (Instellingen →
  Batch-taken): kies per groep bij welke stap (Gepland, Brouwen, Vergisten,
  Conditioneren, Afvullen, Gereed) de taken horen — of "Geen flow-stap" voor
  groepen die alleen op de batchpagina zichtbaar moeten zijn.
- Nieuwe standaardgroepen **Conditioneren** en **Gereed**, zodat ook die
  stappen een eigen takenlijst hebben. Bestaande installaties krijgen deze
  groepen er via een eenmalige migratie automatisch bij; bestaande groepen
  behouden hun huidige koppeling (Voorbereiding → Gepland, Brouwen/Brouwdag →
  Brouwen, Gisting → Vergisten, Botteldag → Afvullen).
- De fasekaarten Conditioneren en Gereed tonen het takenblok en tellen de
  taken mee in de fase-checklist, net als de andere stappen.

### Opgelost — Selectie-ring in de tijdlijn werd afgesneden

- De ring om het stapcijfer van een geselecteerde fase in de batch flow werd
  aan de bovenkant (en bij de eerste stap aan de linkerkant) afgesneden door
  de scroll-container van de tijdlijn. De tijdlijn heeft nu ruimte rondom
  zodat de ring volledig zichtbaar is.

## [1.10.62] — 2026-07-14

### Gewijzigd — Batchflow beta: fasekaarten zonder header + twee kolommen op desktop

- De fasekaarten (Gepland, Brouwen, Vergisten, …) hebben geen eigen
  inklapheader meer: de tijdlijn bovenaan is dé selector. Selecteer je een
  fase in de tijdlijn, dan zie je alleen die fase — de overige fasen (en hun
  headerbalken) verdwijnen volledig. Dat scheelt ruimte; een compacte
  titelregel met voortgangsteller vervangt de headerbalk.
- Op desktop (breed scherm) staan de stappen van een fase in **twee
  kolommen**, zodat je meer in één oogopslag ziet. Op mobiel blijft het één
  kolom.

## [1.10.61] — 2026-07-14

### Opgelost — Maisch-/brouwzaalrendement stond onterecht op 100%

- De omrekening van Brewfather-`potential` (SG, bv. 1.037) naar extract-yield
  gebruikte een verkeerde factor (`/3.84`), waardoor een mout ~9,6% yield kreeg
  in plaats van ~80%. Daardoor viel het theoretisch maximale extract veel te
  laag uit en werd de maisch-/brouwzaal-efficiency op 100% afgekapt. De
  omrekening is gecorrigeerd (1.037 → ~80%, 1.046 → 100%).
- `_normYield` herkent nu ook een per ongeluk als extract_pct opgeslagen
  SG-potentiaal (1.0–1.2) en valt terug op de standaard-yield (80%) bij een
  onwaarschijnlijk lage waarde (< 30%). Zo wordt de efficiency van bestaande
  batches met foutieve extract-data ook meteen realistisch, zonder migratie.

## [1.10.60] — 2026-07-14

### Gewijzigd — Batchflow beta: echte flow met inklapbare stappen

- Elke fase in de batchflow bestaat nu uit **inklapbare stappen** waarin de
  checklist-status én de velden/acties om die stap af te ronden bij elkaar
  staan. Je hoeft niet meer langs een rij checkboxes naar beneden te scrollen
  om bij de invulvelden te komen — ze zitten in hetzelfde blok.
- Afgeronde stappen klappen automatisch dicht (met een groen vinkje in de
  kop), zodat je per fase alleen ziet wat er nog moet gebeuren. Aanvullende
  (optionele) stappen — schema, temperatuur, verlies, tankverplaatsing,
  extra metingen — starten ingeklapt.
- Bij het doorschuiven naar de volgende fase klapt de afgeronde fase dicht en
  opent alleen de nieuwe actieve fase.

### Opgelost — Verwacht FG/OG/ABV werd getoond als gemeten waarde

- Een batch die uit een recept of uit Brewfather kwam, kreeg de doel-OG/FG/ABV
  direct in de **gemeten** velden gezet. Daardoor toonde een batch die nog aan
  het gisten was al een "definitieve" FG. OG/FG/ABV uit een recept of
  Brewfather-schatting worden nu bewaard als **verwacht** (`verwacht_og/fg/abv`)
  en in de batchflow getoond als placeholder met het label "Verwacht (recept)".
  Pas wanneer je de waarde zelf invult wordt het een echte, gemeten waarde.
- Bestaande batches worden eenmalig gemigreerd: een FG op een nog niet
  uitvergiste batch (en een OG vóór de brouwdag, en een niet-bevestigde ABV)
  verhuist naar het verwacht-veld.

### Opgelost — Foutmelding bij batch met lege pH-/SG-meting

- Een gistingsmeting zonder pH- of SG-waarde (lege invoer) veroorzaakte de
  foutmelding "toFixed is not a function" op de batchdetailpagina. De
  meetwaarden worden nu veilig genumeriseerd voordat ze worden weergegeven.

## [1.10.59] — 2026-07-12

### Opgelost — Recept-ingrediëntentabellen liepen op mobiel buiten beeld

- De ingrediëntentabellen (mout, hop, gist, overig) in het receptdetail
  waren op smalle (mobiele) schermen aan de rechterkant afgekapt: de
  kolommen "Beschikbaar" en de statusbol vielen buiten beeld zonder dat je
  erbij kon. De tabelcontainer gebruikte `overflow-hidden`, waardoor de
  inhoud werd geknipt in plaats van scrollbaar te zijn.
- De container is nu horizontaal scrollbaar (`overflow-x-auto`) en de tabel
  heeft een minimumbreedte, zodat alle kolommen bereikbaar blijven en de
  kolomindeling niet meer wordt platgedrukt — dezelfde aanpak als bij de
  maisch- en vergistingsschema-tabellen.

---

## [1.10.58] — 2026-07-08

### Opgelost — Klanten kwamen niet als suggestie bij handmatige bestelling; e-mail werd niet automatisch ingevuld

- Het naamveld van een handmatige bestelling toont nu een suggestielijst
  (autocomplete) met alle klanten uit het klantenbestand.
- Bij een exacte match op een klantnaam (getypt of via de suggestielijst)
  worden e-mailadres, bedrijf, adres, postcode, plaats en klanttype nu
  automatisch vanaf de klantkaart ingevuld — voorheen werd alleen het
  kortingspercentage herkend maar bleef het e-mailveld leeg.
- De bestelling onthoudt de koppeling naar de klantkaart (`klant_id`),
  zodat de klantkorting en latere weergave/mailing direct via de
  klantkaart matchen in plaats van via naam of e-mail.

---

## [1.10.57] — 2026-07-07

### Opgelost — Voorbelasting-tabel kwam niet overeen met invulhulp (rubriek 5b)

- De tabel **"Voorbelasting per BTW-tarief"** toonde alleen binnenlandse
  inkoop-BTW, terwijl rubriek 5b in de invulhulp daaronder ook de verlegde
  BTW (rubriek 4a/4b) meetelt — die is immers gelijktijdig aftrekbaar als
  voorbelasting. De twee bedragen weken daardoor af zodra er verlegde
  facturen (intracom-EU / import niet-EU) in de periode zaten.
- De tabel toont verlegde BTW nu als aparte paarse rijen ("⇄ BTW verlegd
  4a/4b") met netto-grondslag en zelfberekende BTW; het tabeltotaal is
  daarmee exact gelijk aan rubriek 5b in de invulhulp. De bruto-kolom van
  een verlegde rij is gelijk aan de netto-grondslag, want de leverancier
  factureert bij verlegging zonder BTW.

## [1.10.56] — 2026-07-07

### Nieuw — Waterprofiel: meer stijlprofielen + eigen doelprofielen

- Drie extra ingebouwde doelprofielen: **NEIPA / hazy** (chloride-voorwaarts),
  **Saison** en **Tripel / sterk blond**.
- **Eigen doelprofielen**: maak een leeg doelprofiel aan of kopieer een
  ingebouwd stijlprofiel als startpunt, en pas naam en alle zes ionwaarden
  aan. Eigen profielen verschijnen in de doelprofiel-keuzelijst (gemarkeerd
  met "eigen"), zijn te verwijderen en worden opgeslagen onder de nieuwe
  data-sleutel `water_doelprofielen` (zit ook in de Excel-backup).

## [1.10.55] — 2026-07-07

### Nieuw — Gereedschap: Waterprofiel met PDF-scan en brouwwater-calculator

Nieuw gereedschap **Gereedschap → Waterprofiel**:

- **PDF-upload van het waterkwaliteitsrapport** van je waterbedrijf (bijv.
  Vitens). De brouwrelevante waarden — calcium, magnesium, natrium, chloride,
  sulfaat, waterstofcarbonaat, pH en hardheid — worden lokaal uit de PDF
  gelezen (meest recente periode). Lukt dat niet (afwijkend formaat of
  gescande PDF), dan kan het rapport optioneel met Claude AI worden gelezen.
- Profielen worden opgeslagen (nieuwe data-sleutel `water_profielen`, zit ook
  in de Excel-backup) en zijn achteraf handmatig te corrigeren of volledig
  handmatig aan te maken.
- **Afgeleide waarden**: alkaliniteit (als CaCO₃), restalkaliniteit (Kolbach)
  en de sulfaat/chloride-verhouding met karakterduiding (hoppig / moutig /
  gebalanceerd).
- **Brouwwater-calculator**: kies een doelprofiel per bierstijl (pils, hoppig/
  IPA, gebalanceerd, moutig, donker, tarwe), vul volume en eventuele
  verdunning met RO/demi-water in, en doseer brouwzouten (gips,
  calciumchloride, epsomzout, keukenzout, natriumbicarbonaat) en melkzuur 80%.
  De resultaattabel toont bron → na aanpassing → doel met kleurgecodeerde
  afwijking; "Stel doses voor" berekent automatisch een startdosering.
- PDF-tekstextractie is nu gedeeld tussen factuurscan en waterprofiel
  (`src/utils/pdfText.ts`).
## [1.10.54] — 2026-07-06

### Verbeterd — Verlegd-badge in de facturenlijst + layoutfix

- De inkoop-facturenlijst toont per factuur een paarse badge **"⇄ BTW
  verlegd 4b"** (of 4a bij import) wanneer de opgeslagen factuur verlegde
  regels bevat. De tooltip toont het zelfberekende BTW-bedrag dat in de
  aangifte meetelt. Zo is direct te zien of een intracommunautaire factuur
  correct is opgeslagen — ontbreekt de badge, dan is de factuur nog als
  binnenlands geboekt (openen → BTW-soort omzetten → opslaan).
- Layoutfix in het "Zelf aan te geven BTW"-blok: de uitsplitsing per tarief
  staat nu tussen haakjes, zodat totaal en percentages niet aan elkaar
  plakken.

## [1.10.53] — 2026-07-06

### Verbeterd — Verlegde BTW zichtbaar in de factuurmodal + waarschuwing bij 0%-regels

Bij een verlegde factuur (intracommunautair / import) toonde de modal
"BTW: €0,00" en was de zelfberekende BTW voor rubriek 4a/4b nergens
zichtbaar — het leek alsof er niets berekend werd. Bovendien telde een
verlegde regel die (nog) op 0% stond geruisloos voor €0 mee in rubriek
4a/4b. Nu:

- De factuurmodal toont bij verlegde BTW een paars informatieblok onder de
  totalen: **"Zelf aan te geven BTW (rubriek 4a/4b): €X"** met uitsplitsing
  per tarief, plus uitleg dat dit bedrag niet in de factuurtotalen zit
  (verschuldigd én voorbelasting, per saldo €0).
- Staan er verlegde regels op 0%, dan verschijnt daar een waarschuwing met
  het bedrag en een knop **"Vul standaardtarieven"** (ingrediënten volgens
  ingrediënttype, onderdelen/overig 21%). Handig ook om een eerder
  opgeslagen factuur te repareren: openen → knop → opslaan.
- Het rubriek 4a/4b-kaartje in de BTW-aangifte waarschuwt wanneer er
  verlegde regels op 0% in de periode zitten, met het bedrag waarover geen
  BTW wordt berekend.

## [1.10.52] — 2026-07-06

### Verbeterd — Factuurscan herkent verlegde BTW (intracommunautaire verwerving)

Bij een intracommunautaire verwerving of import van buiten de EU staat 0%
BTW op de factuur, terwijl voor de aangifte (rubriek 4a/4b) het Nederlandse
tarief zelf berekend moet worden. De scan hield daar geen rekening mee:
regels kregen het gescande 0% en de BTW-soort bleef op "Binnenlands" staan.
Nu:

- **De scan herkent verlegde BTW** (0% BTW plus signalen als
  "intracommunautaire levering", "BTW verlegd", "reverse charge",
  buitenlands BTW-nummer) en zet de BTW-soort automatisch op
  Intracommunautair (EU) of Import (niet-EU). Een handmatige keuze van de
  gebruiker wordt nooit overschreven.
- **Bij verlegde BTW vult de scan per regel het Nederlandse tarief in** in
  plaats van het gescande 0%: voor ingrediënten het standaard-BTW% per
  ingrediënttype (instelbaar; anders 9%), voor onderdelen en overige regels
  21%. Zo klopt de zelfberekende BTW in rubriek 4a/4b direct.
- **Handmatig omzetten** van Binnenlands naar een verlegde soort terwijl er
  regels op 0% staan: de app biedt aan om die regels met het
  standaardtarief te vullen.

## [1.10.51] — 2026-07-06

### Toegevoegd — Factuurregels verplaatsen tussen categorieën + zelflerende scan

Een verkeerd ingedeelde regel (bijv. een product dat als onderdeel werd
gezien terwijl het een vrije regel moest zijn) is nu direct te corrigeren:

- Elke regel in de toegevoegde-productenlijst heeft een **⇄-knopje** waarmee
  je hem naar één van de andere twee categorieën verplaatst (ingrediënt ↔
  onderdeel ↔ vrije regel, alle richtingen). Bij het verplaatsen wordt
  automatisch geprobeerd te koppelen aan een bestaand ingredient/onderdeel.
- Een vrije regel heeft geen hoeveelheid; bij verplaatsen náár ingrediënt of
  onderdeel wordt het invoerformulier voorgevuld (incl. gescande hoeveelheid
  en eenheid als die bekend zijn) zodat je alleen hoeft aan te vullen en op
  "Toevoegen" te klikken.
- **De scan leert van je correcties.** Elke verplaatsing wordt opgeslagen
  (nieuwe datasleutel `scan_correcties`, max. 300, zit in de Excel-backup).
  Bij een volgende scan krijgt de AI de eerdere correcties mee in de prompt
  én overrulet de app de classificatie lokaal wanneer dezelfde omschrijving
  opnieuw voorkomt — die regel komt dan meteen in de juiste categorie.

## [1.10.50] — 2026-07-06

### Verbeterd — Factuurscan koppelt regels aan ingrediënten en onderdelen

De factuurscan zette elke herkende regel op het tabblad **Vrije regels**,
waarna alles handmatig verplaatst moest worden. De scan verdeelt de regels
nu automatisch:

- **Ingrediëntregels** (mout, hop, gist, …) komen op het ingrediënten-tabblad
  terecht, mét hoeveelheid, eenheid, prijs per eenheid en BTW. Bestaat het
  ingredient al, dan wordt de regel eraan gekoppeld (het lot komt bij het
  juiste ingredient); anders wordt de regel als nieuw ingredient voorgesteld.
- **Onderdeelregels** (flessen, blikken, kroonkurken, etiketten, …) komen op
  het onderdelen-tabblad en worden gekoppeld aan het bestaande onderdeel
  zodat de voorraad op het juiste product bijgeboekt wordt; onbekende
  onderdelen worden als nieuw onderdeel voorgesteld.
- Alleen wat écht overig is (statiegeld, transport, kortingen, diensten)
  blijft een vrije regel — met een passende kostensoort voorgeselecteerd.

Het herkennen gebeurt op twee manieren: de AI-scan krijgt de lijst met
bekende ingrediënten en onderdelen mee en wijst zelf de match aan, en als
vangnet matcht de app lokaal op (genormaliseerde) naam. Regels zonder
bruikbare hoeveelheid of met een negatief bedrag blijven bewust vrije
regels, zodat er nooit een onbetrouwbare voorraadmutatie ontstaat. De
melding na de scan toont de verdeling over de drie tabbladen.

## [1.10.49] — 2026-07-06

### Toegevoegd — Vast kortingspercentage per klant (niet op verzendkosten)

Op de klantkaart staat een nieuw veld **"Vaste korting (%)"**. Bij het
aanmaken van een handmatige bestelling voor die klant (herkend op e-mail,
anders op exacte naam) wordt de korting automatisch als negatieve
kortingsregel toegevoegd — berekend over de productregels, bewust **niet**
over de verzendkosten. Bij gemengde BTW-tarieven komt er één kortingsregel
per tarief zodat de BTW-aangifte blijft kloppen. Het bestelformulier toont
vooraf een melding dat de korting toegepast gaat worden, en op de
orderdetail is de kortingsregel herkenbaar aan een %-teken.

### Verbeterd — Kosten en marges zichtbaar bij artikelen/SKU's

Bij Producten → Artikelen was de marge maar een kaal percentage. Nu:

- **Tijdens het aanmaken/bewerken** van een artikel verschijnt direct een
  live inschatting: kostprijs per stuk (kostprijs/liter van het product ×
  inhoud van de gekozen verpakking — inclusief ingrediënten, utility,
  verpakking én accijns) en de marge in % en € voor zowel de consumenten-
  als de B2B-prijs. De berekening respecteert de incl/excl-BTW-toggles.
- De **artikeltabel** kreeg een kolom "Kostprijs/stuk" en toont de marge nu
  in % én € (groen/rood), met de B2B-marge eronder.
- Is er nog geen kostprijs (geen afgevulde batch), dan legt een hint dat uit
  in plaats van stil niets te tonen.

---

## [1.10.48] — 2026-07-06

### Toegevoegd — Verkoopfactuur verrekenen met alt-rekening-schuld (aflossing in natura)

Bier leveren en dat als aflossing van de schuld aan bijv. je privérekening
laten tellen, in plaats van een bankbetaling te ontvangen:

- Op een openstaande verkoopfactuur (Boekhouding → Verkoop) staat nu een
  knop **"Verrekenen"** (zichtbaar zodra er alternatieve betaalrekeningen
  bestaan). Kies de rekening: de factuur gaat op **betaald** en het
  **brutobedrag** wordt als aflossing van die schuld geteld.
- De openstaande schuld daalt overal mee: balans (passiva), Bank-tab en de
  rekeningtabel in Instellingen (met de openstaande schuld per rekening ook
  zichtbaar in de keuzemodal).
- De verrekende factuur toont een paars "Verrekend met …"-label; via het
  ×-je is de verrekening ongedaan te maken (factuur terug naar open, schuld
  weer omhoog).
- Omzet, BTW en accijns blijven gewoon via de normale factuur-/bestelflow
  lopen — de verrekening raakt alleen de betaalkant. Zo blijft een levering
  aan de eigenaar fiscaal correct (BTW over de verkoop, accijns via
  picking/uitslag).

---

## [1.10.47] — 2026-07-06

### Toegevoegd — Accijnsbetaling achteraf koppelen op betaalde maanden

Maanden die al (handmatig) op **betaald** stonden vóórdat de accijns-
bankkoppeling bestond, konden het betaalbewijs niet meer koppelen: de
selector verscheen alleen bij status "ingediend". Op zo'n maandkaart
verschijnt nu alsnog de koppel-selector met een hint ("koppel alsnog het
betaalbewijs"), inclusief voorgestelde matches op het maandbedrag. Bij het
koppelen wordt de betaaldatum van de aangifte bijgewerkt naar de werkelijke
transactiedatum. Dit werkt ook voor oude maanden van vóór de
aangifte-workflow (records betaald zonder aangifte-record).

---

## [1.10.46] — 2026-07-06

### Verbeterd — Factuurscanner (AI) fors betrouwbaarder

De AI-factuurscan was onbetrouwbaar door een stapeling van oorzaken; die zijn
stuk voor stuk aangepakt:

- **Gegarandeerd geldige uitvoer.** De scan dwingt nu structured output af via
  tool-use (`tool_choice`) — de API valideert het antwoord tegen een schema.
  Voorheen werd JSON met een regex uit vrije tekst gevist, wat regelmatig
  misging.
- **Deterministische extractie.** `temperature: 0` in plaats van de default
  (1.0) — dezelfde factuur gaf voorheen wisselende resultaten.
- **Beter model.** Scans draaien nu op Claude Sonnet (aanzienlijk sterker op
  gescande/gefotografeerde facturen), met automatische terugval op Haiku als
  de API-sleutel dat model niet ondersteunt.
- **Slimmere prompt.** Expliciete Nederlandse factuurregels: factuurdatum ≠
  vervaldatum, factuurnummer ≠ klant-/order-/BTW-nummer, leverancier = de
  afzender (nooit de eigen brouwerij — de brouwerijnaam gaat mee als context)
  en herkenning van bekende leveranciers zodat de schrijfwijze consistent
  blijft. Ook Nederlandse bedragnotatie (1.234,56) wordt benoemd.
- **Factuurregels worden nu ook gescand.** Naast leverancier/nummer/datum
  neemt de scan de factuurregels over als vrije regels (omschrijving, netto,
  BTW%) — alleen wanneer er nog niets handmatig is ingevoerd. Het tabblad
  springt naar de regels en een melding vraagt om controle.
- **Leesbare foutmeldingen.** API-fouten toonden "[object Object]"; nu de
  echte foutmelding (bijv. ongeldige API-sleutel).

---

## [1.10.45] — 2026-07-06

### Toegevoegd — Accijnsbetaling koppelen aan een banktransactie

De accijnsaangifte kent nu hetzelfde bankkoppelingspad als de BTW-aangifte:

- Bij **"markeer als ingediend"** wordt het maandtotaal als aangiftebedrag
  vastgelegd.
- Bij MT940-import wordt een debettransactie **automatisch gematcht** op een
  ingediende accijnsaangifte (±€1 tolerantie); handmatig koppelen kan via een
  selector op de maandkaart van de Accijns-pagina (voorgestelde matches
  bovenaan).
- Bij het koppelen gaat de aangifte naar **betaald** en worden alle
  accijnsrecords van de maand betaald gemarkeerd met de **werkelijke
  transactiedatum** als betaaldatum (voorheen: de dag van aanklikken) — beter
  audittrail richting Douane, met de banktransactie als betaalbewijs.
- Ontkoppelen draait de status terug naar "ingediend" en herstelt de
  betaald-vlaggen. Koppelingen overleven een MT940-herimport.
- In de banktransactielijst toont een gekoppelde accijnsbetaling een eigen
  "✓ Accijns"-label.

De knop "markeer als betaald" blijft werken als handmatige fallback zonder
bankafschrift.

### Gerepareerd — BTW-teruggave was niet te koppelen

Een aangifte met negatief bedrag (teruggave) wordt door de Belastingdienst
**uitbetaald** en komt dus als credittransactie binnen. De koppel-selector op
de periodekaart en de automatische matching keken alleen naar
debettransacties, waardoor een teruggave nooit te koppelen was en de periode
op "Openstaand" bleef staan. Nu:

- Bij een teruggave toont de selector **credittransacties** ("Koppel
  teruggave") en matcht de MT940-import automatisch op binnenkomende
  betalingen.
- Een positieve aangifte matcht alleen nog op debet-, een negatieve alleen op
  credittransacties (voorheen kon een teruggave per ongeluk aan een
  debettransactie van hetzelfde bedrag gematcht worden).
- De gekoppelde teruggave is ook zichtbaar (en te ontkoppelen) op de
  creditregel in de banktransactielijst.

---

## [1.10.44] — 2026-07-06

### Gerepareerd — WooCommerce-voorraadpush pushte te weinig (of 0)

Twee oorzaken gevonden en verholpen:

1. **Verkeerde artikel↔afvulling-matching.** De push zocht afvullingen
   uitsluitend via de *batch* (batch-productkoppeling of batchnaam ==
   productnaam). Maar bij het afvullen wordt het product juist op de
   *afvulling* gezet (product + artikel-SKU), niet op de batch. Afvullingen
   van batches zonder productkoppeling telden daardoor niet mee en er werd
   te weinig — vaak 0 — naar WooCommerce gepusht. De matching gebruikt nu
   dezelfde drie tiers als de bestellingenpagina: eerst de artikel-SKU op de
   afvulling, dan het product op de afvulling, pas daarna de batch. De
   verpakkingsmatch is bovendien hoofdletterongevoelig gemaakt.

2. **Dubbeltelling tussen picken en afronden.** Bij volledig picken worden
   uitslag-records aangemaakt, maar de picks bleven óók als reservering
   meetellen totdat de order werd afgerond. De beschikbare voorraad (en dus
   de push) was in die periode dubbel verlaagd. Picks waarvoor al een
   uitslag bestaat tellen nu niet meer mee als aparte reservering — dit is
   ook rechtgetrokken in het voorraadoverzicht op de productpagina en in de
   beschikbaarheidscontrole bij het picken.

Daarnaast logt de push nu een waarschuwing in het WC-logboek wanneer een
SKU niet in WooCommerce gevonden wordt, in plaats van het artikel stil over
te slaan.

---

## [1.10.43] — 2026-07-06

### Gewijzigd — WooCommerce-import: privé/zakelijk-detectie gerepareerd

Elke WooCommerce-order werd bij import onterecht als **zakelijk** gemarkeerd.
Oorzaak: de BTW-nummer-detectie matchte op élke metadata-key met "vat" of
"btw" erin, en WooCommerce zet standaard op iedere order de meta
`is_vat_exempt: "no"` — waardoor altijd een "BTW-nummer" gevonden werd. De
detectie kijkt nu alleen naar échte BTW-nummervelden (zoals
`_billing_vat_number`, `billing_eu_vat_number`, `btw_nummer`) en eist dat de
waarde op een BTW-nummer lijkt. Een order is nu alleen zakelijk als er een
bedrijfsnaam of geldig BTW-nummer op staat.

Daarnaast kan het klanttype (privé/zakelijk) van een bestaande order nu op de
orderdetailpagina gecorrigeerd worden zolang er nog niet gepickt is — daarna
is het bevroren omdat de AGP-allocatie erop is gebaseerd.

### Toegevoegd — Voorraadreservering voor open bestellingen

Geïmporteerde (en handmatige) bestellingen reserveren het bestelde bier nu
direct in de voorraad, net zoals WooCommerce zelf de voorraad verlaagt zodra
een bestelling binnenkomt:

- Op de productpagina toont het voorraadoverzicht per verpakkingstype een
  nieuwe telling **"In bestellingen"** (nog niet gepickte regels van open
  orders) en is **"Beschikbaar"** verlaagd met die reservering. De
  voorraad-statistiek van het product rekent de reservering ook mee.
- De **WooCommerce-voorraadpush** trekt de open reserveringen af van de
  gepushte aantallen. Voorheen zette een push de voorraad in WooCommerce
  terug omhoog terwijl daar al een bestelling op die voorraad liep
  (oversell-risico).
- Zodra een regel gepickt is, gaat de reservering over in de bestaande
  "Gereserveerd"-telling (picks); dubbeltellen wordt voorkomen.

---

## [1.10.42] — 2026-07-02

### Toegevoegd — BTW corrigeren op een reeds afgeronde bestelling

Een afgeronde bestelling is normaal vergrendeld, maar een verkeerd
geïmporteerd BTW-tarief (bijv. bier op 9% i.p.v. 21%) moest alsnog te
herstellen zijn. Via de knop **"BTW corrigeren"** in de kop van de
orderregeltabel ontgrendel je bewust de BTW-dropdown op een afgeronde order.

Belangrijk: bij het afronden wordt een verkoopfactuur opgesteld die een
bevroren kopie is van de orderregels, en de BTW-aangifte leest uit die factuur.
De correctie werkt daarom **ook de gekoppelde verkoopfactuur bij** — inclusief
herberekende btw-bedragen, btw-overzicht en totalen — zodat de BTW-aangifte weer
klopt. De wijziging wordt vastgelegd in de audit-log.

---

## [1.10.41] — 2026-07-02

### Toegevoegd — BTW-tarief per orderregel aanpasbaar

Op een bestaande bestelling kun je nu per regel het BTW-tarief wijzigen via een
dropdown in de orderregeltabel (tarieven uit je BTW-instellingen). Zo corrigeer
je bijvoorbeeld een WooCommerce-import waarbij bier op 9% i.p.v. 21% stond,
zonder de bestelling opnieuw te hoeven importeren. Aanpassen kan zolang de
bestelling niet is afgerond of geannuleerd.

### Fixed — Product toonde "0 batches" na afvullen

Een product dat tijdens het afvullen aan een batch werd gekoppeld, toonde op de
Productenpagina "0 batches gebrouwen". De telling keek alleen naar
`batch.product_id`, terwijl de koppeling bij afvullen op de afvulling wordt
gezet. De telling neemt nu ook batches mee die via een afvulling aan het product
hangen.

### Fixed — App crashte bij uploaden van een productfoto

Een productfoto werd ongecomprimeerd (volledige base64) in de lokale opslag
bewaard; een grote foto overschreed de localStorage-quota, wat een onafgevangen
fout en een crash gaf. Foto's worden nu vóór opslag verkleind (max 1000 px) en
als JPEG gecomprimeerd, en een volle localStorage laat de app niet langer
crashen.

---

## [1.10.40] — 2026-07-02

### Fixed — WooCommerce-import zette bier met 21% BTW op 9%

Bij het importeren van WooCommerce-bestellingen kregen alle regels het lage
tarief van 9% BTW, ook bier dat op 21% hoort. Oorzaak: de import las het
BTW-tarief uit het niet-bestaande veld `art.btw` (het artikelveld heet
`btw_pct`), waardoor de code altijd terugviel op de hardcoded `9`.

- **Artikel-tarief wordt nu correct gelezen** via `btw_pct`, zodat bier het
  ingestelde tarief (21%) meekrijgt.
- **Afgeleid tarief als fallback:** is er geen gekoppeld artikel, dan wordt het
  BTW% berekend uit de WooCommerce-belasting op de regel (`total_tax / total`).
- **Standaard 21% i.p.v. 9%** wanneer geen enkele bron een tarief oplevert —
  passend voor bier.

---

## [1.10.39] — 2026-06-15

### Fixed — CO₂-bewaking liet de app vastlopen op opslaan + foute startwaarde

Een carbonisatiesessie met een fout vastgelegd startgewicht (bv. uit een sessie
van vóór de eenheid-fix: `Start 0.02 kg` terwijl de fles 23 kg weegt) bereikte
het doel nooit, waardoor de server `carbonatie_sessies` **elke minuut** bleef
herschrijven en de UI telkens her-renderde — wat als "vastlopen op opslaan"
voelde.

- **Auto-herstel:** is de fles zwaarder dan bij start (> 50 g), dan herijkt de
  server het nulpunt naar de huidige meting. Een mismatch- of verwisselde-fles-
  sessie repareert zichzelf binnen één minuut — herstarten is niet nodig.
- **Geen schrijf-churn meer:** de server schrijft de sessie alleen terug bij een
  echte verandering (≥ 1 g) of wanneer het doel net bereikt is.
- **Frontend pollt gerichter:** de app ververst de sessies alleen nog wanneer er
  daadwerkelijk een actieve bewaakte sessie is.

## [1.10.38] — 2026-06-15

### Fixed — CO₂-eenheid (kg) werd als gram behandeld

De eenheid-keuzelijst toonde standaard "kg" maar sloeg `co2_unit` pas op bij een
actieve wijziging. Een lege waarde werd bij het vastleggen van het startgewicht
als **gram** geïnterpreteerd (alleen exact `kg` telde), terwijl de server juist
kg als standaard nam. Daardoor leek de sensor "in gram" te werken.

- Frontend gaat nu overal uit van **kg als standaard** (gram alleen indien
  expliciet ingesteld), consistent met de server.
- Het flesgewicht in het carbonisatie-blok wordt nu getoond in de gekozen
  eenheid (bv. `6,50 kg` i.p.v. `6500 g`). De *toegevoegde* CO₂ blijft in gram.

> Een carbonisatiesessie die vóór deze fix is gestart heeft het startgewicht in
> de verkeerde eenheid vastgelegd — breek die af en start opnieuw.

## [1.10.37] — 2026-06-15

### Added — Carbonisatiebewaking via CO₂-weegsensor

De carbonisatie-tool kan nu het verbruik van de CO₂-fles live volgen en een
melding geven zodra het berekende doel bereikt is:

- **Instellingen → Home Assistant → CO₂-cilinder weegsensor** — koppel een
  HA-sensor die het flesgewicht meet en kies of die in **kg** of **gram**
  rapporteert (de app rekent intern altijd in gram).
- **Start carbonisatie** legt het flesgewicht vast als nulpunt. De server volgt
  daarna elke minuut het verbruik (start − huidig gewicht) en vergelijkt dit met
  het berekende `doel_co2_gram_verbruik`. Een voortgangsbalk toont het percentage
  in het carbonisatie-blok (Batches én Batchflow). Werkt ook als de browser dicht
  is — de bewaking draait server-side.
- **Instellingen → Meldingen** — nieuwe sectie voor notificaties. Kies een HA
  `notify`-service (bv. `notify.mobile_app_iphone`) en stuur een testmelding.
  Zodra het CO₂-doel bereikt is, verschijnt een melding op het scherm én een
  push naar de gekozen HA-gebruiker. Deze meldingsinstellingen zijn herbruikbaar
  voor toekomstige notificaties.

## [1.10.36] — 2026-06-12

### Added — Batchflow (bèta): volledige werkbladen per fase

Elke fase heeft nu invulvelden en afvinkbare taken voor het hele brouwproces:

- **Gepland** — receptkaart met doelen (OG/FG/ABV/IBU/volume), ingrediëntenlijst
  met voorraadcheck per regel (op voorraad / tekort / geen voorraad), tank- en
  datumkeuze en de Voorbereiding-checklist uit het batch-takensysteem.
- **Brouwen** — chronologisch werkblad: brouwwater (volumes/pH/mineralen) →
  ingrediënten afwegen & per regel afboeken van de voorraad (lot-keuze, zelfde
  FEFO-gedrag als de Batches-pagina) → brouwdag-wizard met maischschema,
  hopschema en meetpunten → wortkoeling → Brouwen/Brouwdag-taken.
- **Vergisten** — vergistingsschema met stap-navigatie (staptemperatuur wordt
  automatisch naar de gekoppelde HA-climate gestuurd), tanktemperatuur lezen
  én setpoint sturen via Home Assistant, fermentatie-progressiebar (OG →
  doel-FG op basis van de laatste meting), snelle metingen + grafiek, dry-hop
  afboeken + dry-hopschema en verliesregistratie (monsters).
- **Conditioneren** — temperatuurcontrols (incl. cold-crash-doel), compacte
  carbonisatiesessies (start/voltooi/afbreek met drukberekening), definitieve
  ABV, verliesregistratie (gist dump e.d.) en tankverplaatsing naar een
  ontsmette bright tank.
- **Afvullen** (hernoemd van "Afgevuld" in de flow) — Botteldag/hygiëne-
  checklist, volledige afvulregistratie (product, verpakking incl. voorraad,
  THT, accijns-voorcalc) en definitieve verliezen met restvolume-indicator.
- **Gereed** (hernoemd van "Gesloten" in de flow) — kerngetallen (OG, FG, ABV,
  rendement, liters, verliezen) en financieel resultaat: kostprijs (brouwkosten
  + verpakking + accijns, per liter/stuk) plus potentiële opbrengst en marge op
  basis van de verkoopprijzen van gekoppelde artikelen.

De fase-checklists zijn per fase gekoppeld aan de juiste takengroepen
(Voorbereiding, Brouwen/Brouwdag, Gisting, Botteldag). De statuslabels elders
in de app blijven ongewijzigd; alleen de flow gebruikt de actiegerichte namen.

Bestanden: `src/pages/BatchFlowPage.tsx`, `src/App.tsx`, `src/i18n/*.json`.

## [1.10.35] — 2026-06-10

### Added — Batches: hoeveelheid aanpasbaar bij het boeken van ingrediënten

In de ingrediëntentabel van een batch is de hoeveelheid nu **inline aan te
passen** zolang de regel nog niet is afgeboekt (klik op het getal en typ een
nieuwe waarde). Wijkt de totale hoeveelheid van een ingredient af van het
gekoppelde recept, dan verschijnt een **subtiele amberkleurige indicator**
(`≠ recept: …`) naast de hoeveelheid, met een tooltip die de receptwaarde
toont. Afgeboekte regels blijven alleen-lezen.

Bestanden: `src/pages/BatchesPage.tsx`, `src/i18n/*.json`.

## [1.10.34] — 2026-06-10

### Changed — Batchflow (bèta): elke fase als inklapbare kaart

De detailweergave toont nu **alle zes fasen als losse inklapbare kaarten** in
plaats van één paneel met een stepper. Daardoor kun je elke fase openen en
bewerken/corrigeren, óók als die nog niet (of niet meer) aan de beurt is:

- De actieve fase klapt automatisch open; de andere staan dicht.
- Open of sluit een kaart via het pijltje in de balk of via de stepper bovenaan.
- Elke kaart toont rechts zijn voortgang (bv. "3/4") en een status-pill
  (Nu / Afgerond / Later).
- Alle invulvelden (tank, datum, OG, FG, ABV, pH's, metingen) zijn in elke
  fase bewerkbaar; de fase-overgangsknoppen blijven alleen op de actieve fase.

Bestanden: `src/pages/BatchFlowPage.tsx`, `src/i18n/*.json`.

## [1.10.33] — 2026-06-10

### Improved — Batchflow (bèta): slimmer invullen

Verfijningen aan het inline-invullen uit 1.10.32:

- **ABV definitief** is nu ook in de Batchflow te bevestigen (met badge,
  log-entry en vergrendeld veld) en weer vrij te geven — net als op de
  Batches-pagina. Voorheen bleef die checklist-regel onbereikbaar.
- **OG invullen berekent automatisch het platogehalte** (zelfde formule als
  de Batches-pagina).
- **Tankkeuze toont de reinigingsstatus** (bv. "FV2 — Vuil") en geeft een
  waarschuwing als de gekozen tank niet ontsmet is; de checklist-status is nu
  vertaald i.p.v. de ruwe waarde.
- **Ongewijzigde velden worden niet meer opgeslagen** (geen overbodige
  server-writes bij het verlaten van een veld).
- **Kook-pH** verschijnt nu ook op de afdruk van een batch.

Bestanden: `src/pages/BatchFlowPage.tsx`, `src/pages/BatchesPage.tsx`,
`src/i18n/*.json`.

## [1.10.32] — 2026-06-10

### Added — Batchflow (bèta): inline invullen + kook-pH

In de Batchflow kun je nu de kerngegevens per fase rechtstreeks invullen
zonder naar de Batches-pagina te springen; het overzicht (fasen-checklist)
vinkt live mee af:

- **Gepland**: tank kiezen en brouwdatum.
- **Brouwen**: OG, vergist volume, maisch-pH en **kook-pH**.
- **Vergisten**: FG.
- **Conditioneren**: ABV en product-pH.

Velden worden bij verlaten (of Enter) opgeslagen, zodat de server niet bij
elke toetsaanslag wordt aangeroepen.

Nieuw batchveld **kook-pH** (`kook_ph`) is ook toegevoegd aan de Batches-pagina
(info-overzicht + bewerkformulier) en aan de Excel-backup.

Bestanden: `src/pages/BatchFlowPage.tsx`, `src/pages/BatchesPage.tsx`,
`src/types/index.ts`, `src/i18n/*.json`.

## [1.10.31] — 2026-06-10

### Fixed — pH-correctie schoot door bij brouwwater

De pH-correctie-tool (1.10.28) gebruikte één rekenmodel voor zowel maisch als
brouwwater. Dat klopt voor maisch/wort (zwaar gebufferd door de mout), maar
schiet fors door bij brouwwater: water heeft nauwelijks buffer en je
neutraliseert er de alkaliniteit (HCO₃⁻), niet een pH-daling. De tool heeft nu
twee modi:

- **Maisch / wort** — onveranderd: volume + huidige pH + doel-pH → dosis schaalt
  met de pH-daling.
- **Brouwwater** — nieuw: volume + alkaliniteit (mg/L CaCO₃) → dosis op basis
  van de te neutraliseren alkaliniteit (1 mEq = 50 mg CaCO₃; effectieve
  zuursterkte ±10,3 mEq/mL voor melkzuur 80%), gedoseerd op ±95% zodat de pH
  niet richting 4,3 doorschiet.

Bestanden: `src/utils/calculations.ts`, `src/utils/constants.ts`,
`src/pages/GereedschapPage.tsx`, `src/i18n/*.json`.

## [1.10.30] — 2026-06-10

### Fixed — Wit scherm in Home Assistant ingress

De security-hardening van 1.10.18 zette `X-Frame-Options: DENY` op elke
response. Home Assistant ingress toont de addon echter in een iframe, dus
elke build vanaf 1.10.18 gaf een wit scherm in HA ("Refused to display …
in a frame"). Dit bleef onopgemerkt doordat de Docker-build sinds 1.10.25
stuk was (gefixt in 1.10.29).

- `X-Frame-Options` is nu `SAMEORIGIN`: de HA-frontend framet de addon
  vanaf dezelfde origin en werkt weer; vreemde sites blijven geblokkeerd.
- CSP uitgebreid met `frame-ancestors 'self'` (het moderne equivalent).

Bestanden: `server.py`.

## [1.10.29] — 2026-06-10

### Fixed — Docker-build van de addon faalde sinds 1.10.25

Sinds 1.10.25 leest `vite.config.ts` de app-versie uit `config.yaml`, maar de
Dockerfile kopieerde dat bestand niet naar de frontend-build-stage. De
addon-build faalde daardoor met `ENOENT: no such file or directory, open
'/build/config.yaml'`. Twee fixes:

- `config.yaml` wordt nu meegekopieerd in de Dockerfile, zodat het juiste
  versienummer in de bundle komt.
- `vite.config.ts` valt terug op `'dev'` als `config.yaml` ontbreekt, zodat
  een ontbrekend bestand de build nooit meer laat crashen.

Bestanden: `Dockerfile`, `vite.config.ts`.

## [1.10.28] — 2026-06-10

### Added — Menu "Gereedschap" met pH-correctie

Nieuw hoofdmenu **Gereedschap** met als eerste tool **pH-correctie**: vul
volume, huidige pH en doel-pH in en kies een zuur (voorlopig melkzuur 80%);
de tool berekent de benodigde dosis in mL en gram, plus een tip om ±80%
vooraf te doseren en daarna bij te meten.

Het rekenmodel is volume-gebaseerd op de brouw-vuistregel (±1 mL melkzuur
88% per 19 L per 0,1 pH, geschaald naar de gekozen concentratie). Zuurmiddelen
staan in `ZUUR_MIDDELEN` (`constants.ts`) zodat extra middelen later met één
regel toegevoegd kunnen worden; de berekening zit in `berekenZuurCorrectie`
(`calculations.ts`).

Bestanden: `src/pages/GereedschapPage.tsx` (nieuw), `src/utils/constants.ts`,
`src/utils/calculations.ts`, `src/App.tsx`, `src/i18n/*.json`.

## [1.10.27] — 2026-06-10

### Added — Fermentatiegrafiek in Batchflow (bèta)

De fermentatiegrafiek (SG/temp/pH met zoom, pan en tooltip) is nu ook
zichtbaar in de Batchflow-fasen Vergisten en Conditioneren. Het
grafiekcomponent is daarvoor uit `BatchesPage.tsx` geëxtraheerd naar het
gedeelde `src/components/batch/FermentatieGrafiek.tsx` — beide pagina's
gebruiken nu exact dezelfde grafiek.

Bestanden: `src/components/batch/FermentatieGrafiek.tsx` (nieuw),
`src/pages/BatchesPage.tsx`, `src/pages/BatchFlowPage.tsx`.

## [1.10.26] — 2026-06-10

### Added — Batchflow (bèta): stapsgewijs door de batch

Nieuwe pagina **Brouwerij → Batchflow (bèta)**: een begeleide, stapsgewijze
weergave die je georganiseerd door de batch heen leidt — van Gepland via
Brouwen, Vergisten en Conditioneren naar Afgevuld en Gesloten.

- Overzicht met voortgangskaarten per actieve batch (fase x van 6).
- Fasen-stepper per batch; eerdere/toekomstige fasen zijn ter referentie te
  bekijken.
- Per fase een automatische checklist op basis van de echte batchdata
  (recept gekoppeld, ingrediënten afgeboekt, OG/FG, SG stabiel,
  carbonatie voltooid, ABV definitief, afvullingen, restvolume).
- Fase-overgangen met bevestiging bij openstaande punten; tank wordt net als
  op de Batches-pagina automatisch op `Vuil` gezet bij vertrek.
- Snelle SG/temp/pH-meting tijdens vergisten/conditioneren en gedeelde
  batchnotities; doorklik naar de volledige Batches-pagina voor de rest.
- Volledig vertaald (nl/en/de/fr/es).

Bestanden: `src/pages/BatchFlowPage.tsx` (nieuw), `src/App.tsx`,
`src/i18n/*.json`.

## [1.10.25] — 2026-06-10

### Fixed — Versienummer in de app liep achter

`__APP_VERSION__` stond hardcoded op `1.8.1` in `vite.config.ts`, waardoor de
UI een verkeerd versienummer toonde. De build leest de versie nu rechtstreeks
uit `config.yaml` (single source of truth), zodat dit niet opnieuw kan
verlopen.

- `vite.config.ts`.

## [1.10.24] — 2026-06-10

### Fixed — BTW-periodestatus gebruikte UTC-datum

Het BTW-aangifte-tabblad bepaalde "vandaag" met `toISOString()` (UTC). Voor
NL/BE (CET/CEST) leverde dat rond middernacht en bij jaar-/kwartaalgrenzen
de verkeerde kalenderdag op, waardoor een periode een dag te vroeg of te
laat als Lopend/Openstaand werd geclassificeerd. Nu via `tod()` (lokale
kalenderdag) uit `format.ts`.

- `src/pages/BoekhoudingPage.tsx`.

## [1.10.23] — 2026-06-10

### Fixed — Lokale PDF-factuur-scan werkte niet (dode pdfjs-dependency)

`extractPdfText()` wachtte op `window.pdfjsLib`, maar niets laadde die global
— de lokale PDF-tekstextractie retourneerde dus altijd een lege string,
waardoor élke PDF-factuur (onnodig) naar de Claude-API ging en gebruikers
zonder Claude-key helemaal niet konden scannen. `pdfjs-dist` wordt nu echt
meegebundeld; de worker draait via een blob-URL (past binnen de CSP
`worker-src blob:`). De `getDocument`-call gebruikt `isEvalSupported: false`
als mitigatie voor CVE-2024-4367 (JS-executie via een kwaadaardig PDF-font).

- `src/components/InkoopFactuurModal.tsx`.

## [1.10.22] — 2026-06-10

### Fixed — Mislukte saves worden automatisch opnieuw geprobeerd

Een POST naar `/api/data/<key>` die faalde (server kort onbereikbaar) liet de
`modified`-vlag permanent op true staan zonder nieuwe poging — de wijziging
stond dan alleen nog in localStorage en kon stil verloren gaan. `useStore`
houdt nu per key de laatste mislukte payload bij en probeert die elke 15
seconden opnieuw; een sequence-nummer per key voorkomt dat een oude retry een
nieuwere save overschrijft.

- `src/utils/api.ts`.

## [1.10.21] — 2026-06-10

### Fixed — `brouwproces_instellingen` ontbrak in Excel-backup

De sleutel `brouwproces_instellingen` (o.a. `hop_storage`) werd door
`doExport`/`doImport` in `App.tsx` wel doorgegeven, maar `excel.ts` schreef
hem niet naar het Instellingen-sheet en las hem niet terug. Hierdoor ging
deze instelling bij elke backup/restore-cyclus verloren.

- `src/utils/excel.ts`.

## [1.10.20] — 2026-06-10

### Security — Custom accijnsformule draait niet langer als JavaScript

De custom accijnsformule werd via `new Function()` als echt JavaScript
uitgevoerd. Omdat `accijns_instellingen` in de Excel-backup zit, kon een
kwaadaardig backup-bestand zo stille code-executie krijgen (toegang tot
`fetch`, `localStorage`, …). De formule gaat nu door een eigen veilige
expressie-evaluator (`evalAccijnsFormule`) die alleen rekenkunde toestaat:
getallen, de variabelen `liter`/`abv`/`hl`/`r1`/`r2`/`plato`, `+ - * / % **`,
vergelijkingen, `&& || !`, ternary en een whitelist van `Math.`-functies.

Tevens gefixt: de formule-preview in Instellingen testte zonder `plato`,
waardoor de preview kon afwijken van de werkelijke berekening — de preview
gebruikt nu exact dezelfde evaluator en parameterset.

- `src/utils/calculations.ts`, `src/pages/InstellingenPage.tsx`.

## [1.10.19] — 2026-06-10

### Security — Stored XSS in pakbon/factuur/herinnering-print verholpen

Klant- en ordervelden uit WooCommerce (bedrijfsnaam, naam, adres, opmerkingen,
biernaam, omschrijvingen) werden zonder HTML-escaping in de print-HTML
geïnterpoleerd die via `document.write` in een same-origin popup wordt gezet.
Een kwaadwillende bestelnaam kon zo scripts uitvoeren in de app-context.
Alle geïnterpoleerde datavelden gaan nu door een `esc()`-helper (zelfde
patroon als `mailTemplate.ts`).

- `src/components/PakbonExport.tsx`.

## [1.10.18] — 2026-06-10

### Security — Server-hardening (security-review)

- **Ingress source-IP-check**: wanneer de app als HA-addon draait
  (`SUPERVISOR_TOKEN` aanwezig) accepteert de server alleen nog requests van
  de HA-ingress-gateway (`172.30.32.2`) en loopback. Voorheen kon elke andere
  addon/container op het interne hassio-netwerk de ongeauthenticeerde API
  benaderen, inclusief opgeslagen credentials en de HA service-call-proxy.
- **CSP aangescherpt**: de CDN-whitelist (`unpkg.com`, `cdn.tailwindcss.com`,
  `cdn.sheetjs.com`) is verwijderd uit `script-src`/`worker-src`/`connect-src`
  — de build is volledig single-file, dus externe scripts zijn nooit nodig.
- **ThreadingHTTPServer**: één trage upstream-call (Claude/Brewfather/SMTP)
  blokkeert niet langer alle andere requests.
- **Atomaire data-writes**: `/api/data/<key>`-saves en interne JSON-writes
  gaan nu via tempbestand + `os.replace` en onder de bestaande `_data_lock`,
  zodat een crash mid-write geen corrupt JSON-bestand achterlaat en
  achtergrondthreads geen halve merges overschrijven.

- `server.py`.

## [1.10.17] — 2026-06-09

### Fixed — Privé-order buiten AGP kon niet afgesloten worden

Bij het picken van een privé-order uit voorraad **buiten de AGP** werden de
uitslagrecords al direct bij het picken aangemaakt (belastbaar feit op moment
van picken). Bij het vervolgens **afsluiten** van de order draaide de privé
pre-flight controle opnieuw over álle picks — óók die al uitgeslagen waren.
Voor die picks was de voorraad-buiten-AGP al afgetrokken, waardoor de controle
de voorraad onterecht als ontoereikend zag en het afsluiten blokkeerde met de
melding "Onvoldoende voorraad buiten AGP".

- De pre-flight in `rondeAf` valideert nu alléén picks die nog géén
  uitslagrecords hebben; reeds uitgeslagen picks (al gevalideerd bij het
  picken) worden niet meer dubbel geteld.

- `src/pages/BestellingenPage.tsx`.

## [1.10.16] — 2026-06-09

### Fixed — Brewfather-sync overschreef de bevestigde definitieve ABV

De Brewfather batch-sync (zowel de automatische in `App.tsx` als de handmatige
`runBfSync` in `BatchesPage.tsx`) zette OG/FG/ABV onvoorwaardelijk terug naar
de Brewfather-waarde. Daardoor werd een door de gebruiker **bevestigde
definitieve ABV** (`abv_definitief`) bij elke sync overschreven met de
Brewfather-/receptwaarde — vandaar dat het ABV-probleem op een afgeronde batch
"terugkeerde".

- Een batch met `abv_definitief` wordt **niet meer overschreven** door de sync.
- Gesynchroniseerde OG/FG (3 dec) en ABV (2 dec) worden nu afgerond, net als
  bij het toepassen van een recept (v1.10.15).

- `src/App.tsx`, `src/pages/BatchesPage.tsx`.

## [1.10.15] — 2026-06-09

### Fixed — Recept koppelen triggerde status-suggestie + OG-afronding

- **Status-suggestie 'Aan het gisten' ging te vroeg af.** De suggestie vuurde
  zodra `OG > 1`, maar dat is ook de overgenomen recept-schatting. Het koppelen
  van een recept suggereerde daardoor meteen 'Aan het gisten'. De suggestie
  verschijnt nu pas wanneer de OG echt gemeten is: status al op 'Brouwen' óf
  de brouwdag afgerond (`brouwdag_voltooid`).
- **OG/FG/ABV werden lelijk afgerond.** Brewfather-recepten kunnen
  floating-point-artefacten teruggeven (bv. `1.0479999…`). Die werden rauw
  overgenomen. OG/FG worden nu op 3 decimalen en ABV op 2 decimalen afgerond,
  zowel bij het toepassen van een recept (`applyReceptToBatch`) als bij de
  Brewfather-mapping (`bfMapRecipe`).

- `src/components/batch/StatusSuggestion.tsx`, `src/pages/BatchesPage.tsx`,
  `src/utils/api.ts`.

## [1.10.14] — 2026-06-09

### Fixed — "Recept toepassen" ook zonder gekoppeld recept

De knop om een recept (opnieuw) op een batch toe te passen verscheen alléén
als de batch al aan een huidig recept gekoppeld was (`recept_id`). Bij een
handmatig aangemaakte batch (of een batch waarvan het recept niet meer als
"huidige" versie bestond) was er dus geen knop — vandaar dat hij niet zichtbaar
was.

De knop verschijnt nu bij elke batch met status **Gepland** zodra er recepten
zijn. Hij opent een **recept-kiezer** (met zoekveld) waarmee je een recept
selecteert; dat wordt gekoppeld (`recept_id`) en de gegevens incl. hopschema
worden overgenomen. Een al gekoppeld recept wordt met "huidig" gemarkeerd.

- `src/pages/BatchesPage.tsx` — `syncReceptToBatch` veralgemeniseerd naar
  `applyReceptToBatch(r)` (zet ook `recept_id`); nieuwe recept-kiezer-modal;
  header-knop toont bij status Gepland (label "Recept toepassen" of, indien al
  gekoppeld, "⟳ Sync recept").
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe `batch_apply_recept*` /
  `batch_recept_picker_*`-sleutels.

## [1.10.13] — 2026-06-09

### Changed — Hopschema bewerkbaar in recept-editor

Onderzoek naar "het hopschema kwam niet goed over" wees uit dat het
overname-pad (recept → batch) de tijden correct mapt (`tijd` → `tijdstip_min`)
in alle drie de routes (Brouwen-vanuit-recept, nieuwe batch, en
recept-opnieuw-toepassen). Het echte gat: **hop-tijden en -gebruik waren in
de recept-editor niet te bewerken** — alleen de ingredient-koppeling. Als de
tijden in een (lokaal) recept ontbraken, kon je ze nergens corrigeren.

- `src/pages/ReceptenPage.tsx` — hop-rijen van de huidige receptversie hebben
  nu een inline-editor voor **gebruik** (koken/whirlpool/dry-hop/maisch) en
  **tijd** (min, of dagen bij dry-hop). Tijd-weergave toont nu ook een waarde
  van 0 (flame-out) i.p.v. die te verbergen.

Workflow: corrigeer het hopschema in het recept en gebruik daarna
**"Recept opnieuw toepassen"** op de batch (beschikbaar zolang de status nog
**Gepland** is, dus vóór 'Brouwen') om de bijgewerkte tijden over te nemen.

## [1.10.12] — 2026-06-09

### Fixed — Carbonatie-kopdruk werd onderschat

`carbDrukBar` gebruikte een lineaire benadering met een te flauwe helling
(0.30 bar per volume CO₂, terwijl de werkelijke ~0.68 bar/vol is). Daardoor
kwam de benodigde kopdruk te laag uit, vooral bij hogere CO₂-volumes
(Belgische stijlen). Vervangen door de standaard carbonatie-vergelijking
`V = (Pg + 14.695)·(0.01821 + 0.09011·e^(−(T_F−32)/43.11)) − 0.003342`,
opgelost naar gauge-druk en omgerekend naar bar.

Voorbeeld (2 °C): 3.5 vols ging van 1.15 bar (16.7 PSI) → 1.38 bar (19.9 PSI);
4.5 vols van 1.45 bar → 2.06 bar. Reeds opgeslagen carbonatie-sessies behouden
hun historische streefdruk; nieuwe sessies en de live-preview gebruiken de
gecorrigeerde formule.

- `src/utils/calculations.ts` — `carbDrukBar` herschreven.

## [1.10.11] — 2026-06-09

### Changed — Notitie-logje standaard ingeklapt

Het notitie-paneel start nu ingeklapt (alleen de balk met de telling); de
in-/uitgeklapte stand wordt nog steeds onthouden.

- `src/pages/BatchesPage.tsx` — default van `batches_notities_ingeklapt` → `true`.

## [1.10.10] — 2026-06-09

### Added — Notitie-logje per batch (altijd zichtbaar)

Je kunt nu heel eenvoudig vrije notities bij een batch maken. Ze komen in een
simpel, getimestampt logje dat **onder de tab-navigatie** staat en dus op
**elk** tabblad zichtbaar is — onafhankelijk van info/brouwdag/vergisting/etc.
Het paneel is inklapbaar (stand wordt onthouden) en toont het aantal notities
in de header. Enter of de "+ Notitie"-knop voegt toe; nieuwste bovenaan.

- `src/components/batch/BatchNotitiesSection.tsx` — nieuw component.
- `src/pages/BatchesPage.tsx` — gerenderd direct onder `<BatchTabs>`; nieuwe
  collapse-state `batches_notities_ingeklapt`.
- `src/App.tsx` — nieuwe data-key `batch_notities` (useStore), doorgegeven aan
  `BatchesPage` en opgenomen in Excel-export/import + reset.
- `src/utils/excel.ts` — sheet `BatchNotities` toegevoegd aan backup.
- `src/types/index.ts` — `BatchNotitie`-interface.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe `batch_notitie(s)_*`-sleutels.

## [1.10.9] — 2026-06-09

### Changed — Koeling-log verplaatst naar brouwdag

De koeling-log registreert wortkoeling (platenwisselaar, dompelkoeler,
counterflow) — dat hoort bij het einde van de brouwdag, niet bij de
conditionering. De sectie staat nu in het **Brouwdag**-tabblad (onder de
water­additie-sectie) in plaats van bij **Conditionering**. Geen datawijziging:
de records (`koel_logs`) blijven ongewijzigd.

- `src/pages/BatchesPage.tsx` — `KoelLogSection` verplaatst van het
  `conditionering`- naar het `brouwdag`-tabblad.

## [1.10.8] — 2026-06-09

### Fixed — Vier batch-issues

- **Definitief ABV-veld sprong/rondde af.** Een number-input gekoppeld aan een
  numerieke state herformatteerde tijdens het typen ("8.10" → 8.1), waardoor
  cijfers wegsprongen. Het veld gebruikt nu een losse tekstbuffer
  (`abvDraft`) en parset de waarde apart; comma-invoer wordt ondersteund.
- **"Klaar met afvullen" bij afgevulde/gesloten batches verborgen.** De
  bevestigingsbalk verschijnt niet langer zodra de status `Afgevuld`,
  `Verpakt` of `Gesloten` is.
- **Priming sugar calculator is nu een instelling (standaard uit).** Toggle
  toegevoegd onder Instellingen → Brouwproces (`brouwproces_instellingen.
  priming_sugar_enabled`); de calculator in het afvul-tabblad verschijnt alleen
  wanneer aangezet.
- **Tank bleef op 'Ontsmet' na afvullen.** De "Klaar met afvullen"-knop zette
  de status direct via `setBat` en omzeilde zo de tank-markering. De knop
  gebruikt nu `handleStatusChange('Afgevuld')`, waardoor de vrijgekomen tank
  automatisch op 'Vuil' wordt gezet (HACCP-traceerbaarheid).

**Gewijzigde bestanden:** `src/pages/BatchesPage.tsx`,
`src/pages/InstellingenPage.tsx`, `src/i18n/{nl,en,de,fr,es}.json`,
`config.yaml`.

## [1.10.7] — 2026-06-09

### Added — Vernietigingsregels bij afgekeurd bier tijdens vergisting

De Douane-vernietigingsflow die al bestond voor afgevuld bier
(ProductenPage) is nu ook beschikbaar in de **verliesregistratie** van een
batch tijdens de vergisting. Wanneer je een verliespost met bron
**Afgekeurd** registreert, start dezelfde 3-staps-flow onder de
schorsingsregeling (AGP):

1. **Aangevraagd** — datum indiening verklaring vernietiging + upload van de
   bij de Douane ingediende verklaring (PDF) zijn verplicht.
2. **Toegestaan** — verwerk de schriftelijke toestemming van de Douane
   (datum + optioneel kenmerk).
3. **Uitgevoerd** — registreer de uitvoeringsdatum en upload bewijs
   (foto/video). Hierbij vervalt de potentiële accijnsschuld voor deze
   hoeveelheid.

De status wordt als pill in de verliestabel getoond met een knop om de
volgende stap te verwerken.

- `src/types/index.ts` — `VerliesRegistratie` uitgebreid met
  `vernietiging_status`, `verklaring_ingediend_op`, `toestemming_ontvangen_op`,
  `kenmerk_douane`, `uitgevoerd_op` en `bijlagen`.
- `src/pages/BatchesPage.tsx` — stap-1-velden in het verlies-formulier,
  statuspill + doorzetknop in de tabel, en een vernietigingsreview-modal.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe `verlies_vern_*`-sleutels.

## [1.10.6] — 2026-05-22

### Added — E-mailtemplates instelbaar + klikbaar logo in mail

**E-mailtemplates** voor pakbon-, factuur- en bestelbevestiging-mails zijn
nu vanuit Instellingen → Bedrijf aanpasbaar. Per template kun je het
onderwerp en de tekst overschrijven; leeg laten = standaardtekst
gebruiken. Per template wordt een knop "Reset naar standaard" getoond
zodra je iets hebt aangepast. Beschikbare placeholders (`{naam}`, `{nr}`,
`{brouwerij}`, …) worden onder elk template opgesomd.

- Nieuwe datasleutel `mail_templates` (object met `pakbon`/`factuur`/
  `bestelling`, elk met `subject` en `body`). Opgenomen in de Excel-backup.
- `BestellingenPage` en `BoekhoudingPage` lezen via een nieuwe
  `tplOrDefault()`-helper; bij lege string valt het terug op de bestaande
  `mail_*_default` i18n-strings — bestaande gebruikers merken niets.

**Klikbaar logo** in uitgaande mails: voeg in Instellingen → Bedrijf het
website-veld in en het logo bovenaan de mail wordt automatisch een
`<a>`-link (met `target="_blank"` en `rel="noopener noreferrer"`) naar
die URL. Bij ontbrekend protocol wordt automatisch `https://` voorgevoegd.

- Nieuw `website`-veld in `brewery_details`
- `MailBrewery`-interface in `mailTemplate.ts` uitgebreid
- Geen wijziging als het website-veld leeg blijft

## [1.10.5] — 2026-05-22

### Fixed — Verschoven borders op gegenereerde PDF-facturen

Bij het mailen van facturen wordt de PDF via `html2canvas` + `jsPDF`
gerasterd. Borders op `td`/`th`-cellen (met `border-collapse: collapse`)
worden door html2canvas per cel gerenderd, waardoor lijnen niet
uitlijnen met de tekst — vooral zichtbaar als gebroken horizontale
streepjes onder cellen en bij de scheidingslijn boven "Totaal incl. BTW".

- Tabel-stijl: `border-collapse: collapse` → `border-collapse: separate;
  border-spacing: 0`. Tussenrij-borders nu via
  `tbody tr + tr td { border-top: 1px solid #f0f0f0 }` (één lijn per rij
  in plaats van per cel-onderkant).
- Totalenblok: omgezet van `<table>` met `border-top` op de grand-total
  rij naar een `<div>`-structuur met een vol-breed `1px`-scheidingsdiv.
  Renders cleaner in html2canvas en de lijn loopt netjes door over de
  hele kolombreedte.

## [1.10.4] — 2026-05-22

### Changed — Zachtere stijl voor factuur- en pakbon-tabellen

De donkere `#333` headerbalken en zware accentlijnen op de factuur (en
pakbon) gaven een harde, "zwarte randen"-uitstraling. Vervangen door een
licht-grijze headerachtergrond (`#f3f4f6`) met donkere tekst en subtiele
borders (`#d1d5db`):

- Tabelheader: lichtgrijze achtergrond + dunne `1px` border-bottom in
  plaats van solide `#333`-balk
- Klantblok (`.kb`): linker accent-border van `#333` naar `#d1d5db`
- Grand-total rij in totalenblok: van `2px solid #333` naar `1px solid
  #d1d5db`

## [1.10.3] — 2026-05-22

### Fixed — Kosten weer zichtbaar bij batch-ingrediënten met meerdere regels

(Eerder geland op `claude/fix-batch-data-loss-qILOs` als 1.9.84, maar die
versie was inmiddels op main toegekend aan een andere feature; daarom nu
opnieuw geland onder 1.10.3.)

Wanneer een ingrediënt in een batch uit meerdere regels bestond (bv. omdat
er meerdere lots aan gekoppeld zijn), werd de Kosten-kolom volledig
verborgen.

- In de groepskop overspande `colSpan={2}` zowel de Lot- als de
  Kosten-kolom voor de boekingsstatus, waardoor de Kosten-cel ontbrak.
- In de detail-rijen werd de Kosten-cel via `{!multi && <td>…</td>}`
  weggelaten zodra het multi-row was, en de Lot-cel gebruikte
  `colSpan={multi ? 2 : 1}` zodat hij de Kosten-kolom inslikte.

Nu toont de groepskop in de Kosten-kolom een **totaal** (som van alle
regels) en toont elke detail-rij zijn eigen kosten — net als bij een
enkele-regel ingrediënt. De boekingsstatus blijft op zijn oude plek in de
Lot-kolom.

## [1.10.2] — 2026-05-22

### Changed — Pakbon toont biernaam i.p.v. batchnaam (batch # blijft staan)

De eerste kolom op de pakbon-PDF gebruikte `batch.naam`, wat
intern-administratieve waarden bevat zoals *"James Blond V1"*. Op de
pakbon hoort gewoon de **biernaam** te staan zoals besteld.

`PakbonExport.buildPakbonBody` zoekt nu eerst de orderregel via
`pick.regel_id` en gebruikt diens `bier_naam`; valt anders terug op
`batch.biernaam` en pas als laatste op `batch.naam`. De `Batch #`-kolom
blijft naast de biernaam staan voor traceability.

## [1.10.1] — 2026-05-22

### Fixed — Pakbon-datum is voortaan de pickdatum (niet de orderdatum)

De pakbon toonde nog steeds `verzend_datum || datum`, wat voor een
net-gepickte (nog niet verzonden) order neerkomt op de orderdatum. Dat
klopt niet: de pakbon hoort de datum van het picken te dragen.

- `savePicks` schrijft nu `pick_datum: tod()` op de order bij volledige
  pickbevestiging (en bij eventueel later opnieuw bevestigen).
- `PakbonExport.buildPakbonBody` leest de datum als
  `pakbon_datum || pick_datum || verzend_datum || datum` — pickmoment
  wint dus altijd zodra dat is vastgelegd.
- `printOrderPakbon` / `mailOrderPakbon` leiden voor oudere 'gepickt'
  orders zonder `pick_datum` de pakbon-datum af uit de gekoppelde
  uitleveringen (die zijn gestempeld op het moment van pickbevestiging).
- Het order-detail-info-blok toont voortaan ook de **Pickdatum** zodra
  die afwijkt van de orderdatum, met nieuwe i18n-sleutel
  `orders_pick_date` in alle vijf de taalbestanden.

### Datumvelden overzicht (ter info)

Voor toekomstige referentie: dit zijn de datumvelden die de app op
bestelling-/factuur-niveau bijhoudt:

| Veld | Wanneer gezet | Waar gebruikt |
|---|---|---|
| `order.datum` | Aanmaak van de bestelling (WC-import of handmatig) | Lijst, orderdetail, factuur (leverdatum-fallback) |
| `order.pick_datum` | Volledige pickbevestiging (`savePicks`) | Pakbon-datum |
| `order.verzend_datum` | *Markeer verzonden* of bij *Afronden* | Order-info, factuur-leverdatum |
| `factuur.datum` | Bij *Afronden* (`rondeAf`) | Factuur, BTW-aangifte, vervaldatum-berekening |
| `uitlevering.datum` | Pickbevestiging | Accijns-, AGP- en voorraad-mutaties |
| `accijns.datum` | Pickbevestiging (AGP) | Accijns-aangifte |

## [1.10.0] — 2026-05-22

### Changed — Klantgegevens overal live uit de klantkaart (PDF, mail, lijsten, export)

De vorige patch (1.9.99) liet de orderdetail-pagina al live klantgegevens
zien, maar de **factuur-PDF** en de **mail-bijlage** lazen nog steeds uit
het opgeslagen snapshot. Daardoor stond op de gegenereerde factuur het
oude e-mailadres, ook al was de klantkaart inmiddels bijgewerkt.

Centrale helpers `findLiveKlant` en `resolveKlantSnapshot`
(in `src/utils/klant.ts`) zoeken de live klantkaart op via `klant_id` of
case-insensitieve email-match en geven een verrijkt snapshot terug met
de actuele klant_*-velden. Deze helpers worden nu gebruikt op alle
plaatsen waar klantgegevens uit een snapshot worden gerenderd of
gemaild:

**BestellingenPage**
- `printPakbon`, `buildPakbonHTML`, `printFactuur`, `buildFactuurHTML`
  ontvangen voortaan een resolved snapshot in plaats van de raw
  `selectedOrder` — de gegenereerde PDF toont de actuele klantgegevens.
- Mail-template variabelen (`naam`) komen uit de resolved snapshot.
- Bij het afronden van een order (`rondeAf`) krijgt het verkoopfactuur-
  record nu ook `klant_id`, `klant_email` en de losse adresvelden mee,
  zodat de boekhoudingspagina dezelfde klant later via id terugvindt.

**BoekhoudingPage**
- `genereerFactuurPDF`, `mailVerkoopFactuur`, `genereerEnMarkeer`
  (herinnering/aanmaning) en de boekhouding-export gebruiken nu de
  resolved snapshot voor PDF-generatie.
- De mailontvanger komt eerst uit de live klantkaart, met de resolved
  snapshot-email als fallback voor losse facturen zonder klant_id.
- Verkoopfacturen-overzichten en CSV-/journaal-exports tonen de klantnaam
  via `klantNaamVoor()`, zodat een hernoemde klant overal direct doorwerkt.

Bestaande factuur-records worden niet aangepast — het snapshot blijft
de historische bron voor reeds gegenereerde PDF's. Alleen nieuwe
rendering en mailing volgen de actuele klantkaart.

## [1.9.99] — 2026-05-22

### Fixed — Orderdetail: klantgegevens & mail-adres lezen live van klantkaart

Wijzigingen op de klantenpagina (vooral het e-mailadres) werkten niet
altijd door naar bestaande bestellingen. De `klant_email` op de
bestelling is een snapshot dat alleen werd bijgewerkt op het moment dat
de gebruiker via *Klanten* opnieuw opslaat — orders die geen `klant_id`
hadden of buiten de syncable-statussen vielen, bleven hangen op het oude
adres. Het mailmodaal vulde daardoor nog het oude adres in als ontvanger.

De orderdetailpagina leest klantgegevens nu eerst van de live klantkaart
(via `klant_id`, met fallback case-insensitieve email-match) en valt
alleen terug op het order-snapshot als er geen koppeling te leggen is.
Dat geldt voor:

- het *Klantgegevens*-blok rechtsboven op het orderdetail,
- de pre-fill van het *Aan*-veld bij *Mail pakbon*, *Mail factuur* en
  *Mail bestelbevestiging*.

Reeds gegenereerde pakbon- en factuur-PDF's blijven hun historische
snapshot houden (de PDF zelf wordt niet aangepast — alleen het verzend-
adres en het scherm-overzicht volgen de actuele klantkaart).

## [1.9.98] — 2026-05-22

### Fixed — Order-detail: pakbon-knoppen op 'gepickt' + mobiele tabel-layout

Op de order-detailpagina liepen twee dingen scheef:

- **Pakbon onbereikbaar bij self-pickup:** zodra alles gepickt was kreeg
  je alleen *Markeer verzonden*, *Afronden* en *Annuleren* te zien. Wie
  de bestelling zelf wegbrengt heeft de pakbon op dat moment nodig, niet
  pas na het verzonden- of afgerond-status. De *Pakbon afdrukken* en
  *Mail pakbon* knoppen worden nu ook getoond bij status `gepickt` zodra
  alle regels gepickt zijn (de bestaande pakbon-bouwer valt netjes terug
  op `P-<id>` zolang er nog geen definitief pakbonnummer is toegekend).
- **Brouwn sectie-header werd op mobiel afgekapt:** de `SectionHeader`
  van *Orderregels* en *Picks overzicht* zat *binnen* hetzelfde
  `overflow-x-auto`-blok als de bredere tabel. Daardoor kreeg de
  bruine balk de breedte van de scrollende content i.p.v. de viewport
  en eindigde halverwege het scherm. Header en scroll-container zijn
  nu gescheiden: de header blijft full-width, alleen de tabel scrolt
  horizontaal.

## [1.9.97] — 2026-05-21

### Changed — Klantnummer is altijd auto-toegekend (geen handmatige invoer)

Het klantnummer-veld in de detail-view van een klant is niet langer
bewerkbaar. Voorheen kon de gebruiker zelf een nummer typen, met als
risico dat per ongeluk duplicaten ontstonden. Vanaf nu:

- Bij **nieuwe klant**: wordt bij opslaan altijd `nextKlantnummer(klanten)`
  toegekend — gegarandeerd uniek omdat het altijd max+1 is.
- Bij **bestaande klant**: blijft het bestaande nummer behouden (of
  wordt het alsnog toegekend als het ergens leeg was, bv. na een
  Excel-restore).
- Het veld op de klantkaart is een grijs, read-only display met de
  monospace nummerweergave en het label "Automatisch" rechts in beeld
  — visueel duidelijk dat het niet bewerkbaar is.

Hiermee is geen "dubbele klantnummers"-scenario meer mogelijk via de
UI. (Eventuele dubbelingen uit vóór deze versie blijven staan; die
zijn met de hand of via een export/import op te lossen.)

### Files

- `src/pages/KlantenPage.tsx` — `save()` negeert nu `form.klantnummer`
  en gebruikt altijd `nextKlantnummer()`. Het Inp-veld voor klantnummer
  is vervangen door een read-only div met label "Automatisch".
- `src/i18n/{nl,en,de,fr,es}.json` — `klanten_klantnummer_auto_hint`
  vervangen door `klanten_klantnummer_auto_label`.

---

## [1.9.96] — 2026-05-21

### Added — Auto-toegekende klantnummers (001, 002, 003, …)

Het `klantnummer`-veld op de klantkaart was voorheen vrije tekst. Nu wordt
het automatisch toegekend bij het opslaan van een nieuwe klant — puur
numeriek, 3-cijferig zero-padded (`001`, `002`, `003`, …), doorlopend
zonder jaar-reset. Tot 999 wordt zero-gepad, daarna loopt het natuurlijk
door (`1000`, `1001`, …).

- Nieuwe util `src/utils/klant.ts` met `nextKlantnummer(klanten)` —
  zoekt de hoogste numerieke waarde in bestaande nummers en geeft de
  volgende terug. Niet-numerieke klantnummers (handmatige imports met
  prefix of letters) worden genegeerd zodat ze de auto-numbering niet
  doorbreken.
- `KlantenPage.save()` kent het nummer toe bij een nieuwe klant met leeg
  veld; bij bestaande klant wordt het oude nummer behouden tenzij dat
  leeg was.
- `BoekhoudingPage.saveKlant()` (gebruikt bij losse facturen) krijgt
  dezelfde auto-toekenning — anders zouden klanten gemaakt vanaf die
  pagina alleen via de backfill een nummer krijgen.
- **Backfill bij eerste pagina-open**: een useEffect detecteert klanten
  zonder klantnummer en kent ze er één toe in aanmaakvolgorde (sorted op
  id). De `needsBackfill`-check is zelf de guard — werkt ook als
  server-data ná de initiële render arriveert of als een Excel-restore
  nieuwe nummer-loze klanten toevoegt. Audit-log noteert "{n}
  klantnummer(s) automatisch toegekend".
- **Zichtbaarheid**: het klantnummer staat nu als kleine monospace
  prefix vóór de naam in zowel de lijst-view als de detail-header.
- Bij het aanmaken van een nieuwe klant toont het klantnummer-veld als
  placeholder het eerstvolgende vrije nummer met label `(automatisch)`.

### WooCommerce-orders: geen impact

WC sync importeert bestellingen met klant_email/klant_naam maar maakt
nooit zelf klanten aan. Pas wanneer de gebruiker via de Klanten-page
een synth-klant omzet naar een echte klantkaart, kent `save()` netjes
een klantnummer toe — los van of de oorspronkelijke order via WC of
handmatig binnenkwam.

### Files

- `src/utils/klant.ts` *(nieuw)* — `nextKlantnummer()` helper.
- `src/pages/KlantenPage.tsx` — backfill useEffect, save() auto-assign,
  klantnummer-prefix in lijst en detail-header, placeholder met
  preview van het volgende vrije nummer.
- `src/pages/BoekhoudingPage.tsx` — `saveKlant()` kent ook auto-nummer
  toe (zowel bij aanmaken als bij bewerken van een klant zonder
  nummer).
- `src/i18n/{nl,en,de,fr,es}.json` — `klanten_klantnummer_auto_hint`.

---

## [1.9.95] — 2026-05-21

### Added — Order-status 'Bevestigd' + logboek per order + klantsync

**Nieuwe order-status 'Bevestigd'** tussen 'Nieuw' en 'Gepickt'. Wordt
automatisch gezet zodra de bestelbevestigingsmail succesvol is
verzonden. De status-overgang gebeurt alleen vanuit `nieuw` —
opnieuw versturen op een `bevestigd` order verandert de status niet
verder. De mail-knop heet bij heropvragen "Bevestiging opnieuw mailen".

- `BestellingStatus`-type uitgebreid met `'bevestigd'`; cyaan-kleur in
  `STATUS_COLORS` (BestellingenPage + DashboardPage).
- Status-filter-tabbalk en alle action-button-condities accepteren
  `bevestigd` overal waar `nieuw` werkte (picken, vrije regel,
  verzendkosten, annuleren). Een bevestigd order gedraagt zich dus als
  een onbewerkte order tot het gepickt wordt.
- Dashboard-widget "Open bestellingen" toont bevestigde orders óók —
  ze zijn immers nog niet ingepakt.

**Logboekje per order**: onderaan de order-detail-view een chronologisch
overzicht (nieuw → oud) van alle audit-log-entries voor die specifieke
bestelling. Toont voor elke actie de omschrijving, tijdstempel en
(indien aanwezig) gebruiker. Gekleurde stip naast elke regel
visualiseert het actietype:
- 🔵 aangemaakt
- 🟡 gewijzigd (status, picks, regels, mail-verzending …)
- 🔴 verwijderd

De entries komen direct uit de globale `auditLog` — geen aparte data-
store nodig. Bestaande logAudit-calls in BestellingenPage worden dus
automatisch zichtbaar in dit logboekje.

### Fixed — Klant-mutaties propageren naar open bestellingen

Wijzigingen aan een bestaande klant (e-mail, naam, bedrijf, adres,
BTW-nr.) werden alleen in de klantkaart opgeslagen, maar niet
overgenomen op reeds gekoppelde bestellingen. Daardoor toonde de
order na een typo-fix nog steeds het oude adres.

Nu schrijft `KlantenPage.save()` de hele klantsnapshot (naam, e-mail,
bedrijf, straat, huisnummer, postcode, stad, BTW-nr., type) naar alle
bestellingen met `klant_id === klantId` ÉN status in `['nieuw',
'bevestigd', 'gepickt']`. Afgeronde / verzonden / geannuleerde orders
worden expliciet NIET aangepast — hun snapshot is al bevroren in de
uitgegeven factuur/pakbon en moet historisch correct blijven. Audit-log
krijgt een regel "Klantgegevens bijgewerkt in N open bestelling(en)"
zodra er iets gesynchroniseerd is.

### Files

- `src/types/index.ts` — `BestellingStatus` uitgebreid met `'bevestigd'`.
- `src/pages/BestellingenPage.tsx` — `STATUS_COLORS` + `StatusFilter`
  uitgebreid; action-button-condities accepteren `bevestigd`; mail-
  modal-state heeft een `kind`-veld dat de bevestiging onderscheidt van
  pakbon/factuur; `onSent` schrijft per-type log-regel en doet status-
  overgang `nieuw → bevestigd` bij succesvolle bevestigingsmail. Nieuw
  logboek-blok onderaan de detail-view.
- `src/pages/DashboardPage.tsx` — open-bestellingen-filter incl.
  `bevestigd`; status-badge kleurt cyaan.
- `src/pages/KlantenPage.tsx` — `save()` propageert klantsnapshot naar
  open gekoppelde bestellingen (status in nieuw/bevestigd/gepickt) en
  logt het aantal gesynchroniseerde orders.
- `src/i18n/{nl,en,de,fr,es}.json` — 9 nieuwe sleutels:
  `orders_filter_bevestigd`, `orders_status_bevestigd`,
  `orders_logboek`, `order_mail_bevestiging_resend`, vier
  `audit_actie_*` labels.

---

## [1.9.94] — 2026-05-21

### Fixed — "Open bestellingen"-widget op het dashboard werkt nu

De stat-card "Open orders" en de "Open bestellingen"-lijst op het
dashboard toonden altijd 0, ongeacht het aantal openstaande
bestellingen. Oorzaak: `openBestellingen` werd berekend als
`bi.filter((b) => ['nieuw','gepickt'].includes(b.status))` — maar `bi`
is `batch_ingredienten` (de koppelingen tussen batches en
ingrediënten), niet bestellingen. Bovendien werd `bestellingen` als
data nooit aan `DashboardPage` doorgegeven.

Fix:
- `App.tsx` geeft nu `bestellingen` en `setOpenOrderId` mee aan
  `DashboardPage`.
- De filter op regel 253 gebruikt nu `bestellingen` i.p.v. `bi`.
- Klikken op een specifieke regel in de "Open bestellingen"-widget
  opent vanaf nu meteen díé order (via `setOpenOrderId(b.id)`), in
  plaats van enkel naar de bestellingen-lijst te navigeren.
- De status-badge gebruikt nu de vertaalde label
  (`t('orders_status_<status>')`) i.p.v. de ruwe waarde.

### Files

- `src/pages/DashboardPage.tsx` — props uitgebreid met `bestellingen`
  en `setOpenOrderId`; filter op de juiste data; click-through naar
  specifieke order; vertaalde status-badge.
- `src/App.tsx` — props doorgeven aan `<DashboardPage>`.

---

## [1.9.93] — 2026-05-21

### Changed — Omzet = strikt gefactureerd; pipeline als aparte stat

Omzet werd in 1.9.91 berekend als facturen + pending orders. Conceptueel
is dat onzuiver: een bestelling is pas omzet zodra hij gefactureerd is
(juridisch / NL GAAP / IFRS 15). Vanaf nu telt de Klanten-pagina:

- **Omzet** — strikt: som van alle verkoopfacturen voor deze klant
  (creditnota's tellen negatief). Consistent met `verkoopTotals.bruto`
  in de Boekhouding-pagina.
- **Open orders** (nieuw) — pipeline: bruto-totaal van bestellingen die
  nog niet gefactureerd zijn, exclusief geannuleerde. Worden omzet
  zodra ze afgerond worden en een factuur krijgen.

Lijstweergave krijgt een extra kolom "Open orders" (blauw) tussen
"Omzet" en "Openstaand". De top-stats-rij gaat van 3 naar 4 kaarten
met "Totaal open orders" erbij. Detail-view stat-cards vervangen de
"Laatste bestelling"-kaart door "Open orders"; de laatste-besteldatum
verschijnt nu als subtitel onder de # bestellingen-kaart.

Sub-labels onder de stat-kaarten verduidelijken de scheiding:
- Omzet → "Gefactureerd"
- Open orders → "Nog te factureren"

Synthetische klanten (uit bestellingen zonder klantkaart) hebben per
definitie nog geen factuur, dus hun Omzet is 0 en hun Open orders =
bruto van alle niet-geannuleerde bestellingen.

### Fixed — "Niet-opgeslagen wijzigingen" verscheen onterecht

Klikken op "+ Nieuwe klant" of een synth-rij "Uit bestelling" markeerde
het formulier meteen als `dirty=true` zodat de Save-knop direct
beschikbaar was. Maar daardoor verscheen óók de
"Niet-opgeslagen wijzigingen, toch terug?"-confirm bij het direct
terugklikken — terwijl je nog niets had aangepast. Nu wordt `dirty`
alleen op `true` gezet wanneer de gebruiker echt iets in een veld
typt (via `update()`). De Save-knop blijft beschikbaar dankzij een
aangepaste enable-conditie: ingeschakeld zodra er een naam ingevuld is
EN (nieuwe klant OF synth-source OF echt gewijzigd).

### Files

- `src/pages/KlantenPage.tsx` — `statsPerKlant.omzet` is nu strikt
  facturen; nieuwe `openOrders`-veld bevat de pipeline. Idem in
  `syntheticKlanten._stats`. Stat-cards (lijst + detail) en
  lijst-tabel uitgebreid met Open orders. `openNew` en
  `openNewFromSynth` zetten `dirty` op false; Save-knop's
  disabled-conditie aangepast.
- `src/i18n/{nl,en,de,fr,es}.json` — 7 nieuwe sleutels:
  `klanten_stat_open_orders`, `_totaal`, `klanten_omzet_sub`,
  `klanten_open_orders_sub`, `klanten_omzet_tooltip`,
  `klanten_open_orders_tooltip`.

---

## [1.9.92] — 2026-05-21

### Fixed — Geannuleerde bestellingen tellen niet mee in omzet

De omzet-berekening op de Klanten-pagina telde alle bestellingen voor
een klant op (gefactureerd + pending). Geannuleerde bestellingen werden
echter óók meegerekend, wat misleidend is — een geannuleerde order is
nooit gefactureerd en levert geen omzet op. Beide stat-berekeningen
(echte klanten in `statsPerKlant` en synthetische klanten via
`_stats.omzet`) filteren nu `status === 'geannuleerd'` weg vóór ze de
pending-orders bij de gefactureerde omzet optellen. De order zelf
blijft zichtbaar in de bestellingen-tabel van de klant (met grijze
"Geannuleerd"-badge), alleen het bedrag telt niet meer mee.

### Fixed — E-mail aanpassen bij synth-klant maakte dubbele klant aan

Sinds 1.9.91 verschenen bestellingen zonder klantkaart als synthetische
"Uit bestelling"-rijen in de Klanten-lijst. Klik je daarop en pas je
het e-mailadres aan (bijv. een typo herstellen), dan zocht de
auto-koppel-logica naar bestellingen met het **nieuwe** adres en vond
niets — de bestelling had immers nog het oude adres. Resultaat: er
verscheen een nieuwe klantkaart **naast** de oorspronkelijke synth-rij,
in plaats van dat die synth-rij in een echte klantkaart werd omgezet.

**Oplossing**: bij het openen van een synth-rij houdt de page de
**synth-source-key** vast (e-mail of naam waarop de synth-groep
gebouwd was). Bij opslaan worden de bestellingen uit die groep alsnog
gekoppeld, onafhankelijk van of de gebruiker het e-mailadres in het
formulier intussen heeft gewijzigd. De typo-fix-flow werkt nu zoals
verwacht: bestelling met `sterrennberg.nl` → klik op synth-rij →
corrigeer naar `sterrenberg.nl` → opslaan → 1 echte klantkaart,
bestelling gekoppeld, synth-rij weg.

Tegelijk dekt de save-logica nu ook drie andere edge-cases:

1. **Nieuwe klant + nieuw e-mailadres**: bestellingen die dat adres
   gebruiken worden meegekoppeld (was er al, blijft).
2. **Bestaande klant, e-mail wijzigen**: bestellingen die via email-
   fallback aan deze klant gematcht waren, krijgen nu hun `klant_id`
   gezet vóórdat het adres verandert — zodat ze niet "ongekoppeld"
   achterblijven.
3. **Synth-source**: zoals beschreven, koppelt op groep-key.

### Files

- `src/pages/KlantenPage.tsx` — nieuwe `synthSourceKey` state, gezet in
  `openNewFromSynth`, gewist in `openDetail` / `openNew` / `goBack`.
  `save()` herschreven met drie-strategie auto-koppel: synth-source-key,
  nieuwe e-mail, oude e-mail bij bestaande klant.

---

## [1.9.91] — 2026-05-21

### Fixed — Nieuwe bestellingen tonen nu automatisch een (synthetische) klant

In 1.9.90 verscheen een klant pas in de Klanten-lijst zodra er een
klantkaart was aangemaakt. Bestellingen die binnenkwamen met alleen
`klant_naam`/`klant_email` (zoals WooCommerce-imports en handmatige
orders) bleven dus onzichtbaar in Klanten tot de gebruiker zelf op
"+ Nieuwe klant" klikte. Dat is precies wat de feedback "ik heb een
nieuwe bestelling die staat al bij orders maar niet bij klanten"
beschreef.

**Oplossing**: de Klanten-lijst toont nu ook **synthetische klantkaarten**
voor elke unieke `klant_email` (of, als die ontbreekt, `klant_naam`) uit
bestellingen die nog niet aan een echte klantkaart zijn gekoppeld.

- Synthetische rijen krijgen een lichtblauwe achtergrond + badge
  **"Uit bestelling"** zodat de gebruiker direct ziet dat dit nog geen
  echte klantkaart is.
- Per synthetische klant worden alle matchende bestellingen geteld en
  hun bruto-totaal getoond als omzet — dezelfde stats als bij echte
  klanten.
- Klikken op een synthetische rij opent het detail-formulier met de
  klantgegevens uit de bestelling al ingevuld. De gebruiker kan ze
  controleren/aanpassen (bijv. een typo in het e-mailadres herstellen)
  en op opslaan worden:
  1. een echte klantkaart aangemaakt
  2. ALLE bestellingen met dat e-mailadres automatisch aan de nieuwe
     klant gekoppeld (`klant_id` ingevuld)
- Bovenaan de lijst staat een korte uitleg-banner wanneer er
  synthetische klanten zijn, en het stat-cijfer "Totaal klanten" toont
  `{echte}+{synth}` zodat duidelijk is dat er nog werk te doen is.
- De detail-view toont nu óók bij het aanmaken van een nieuwe klant een
  preview "{n} bestaande bestelling(en) worden automatisch gekoppeld bij
  opslaan" — vroeger zag je dat alleen voor bestaande klanten.

**Omzet-berekening uitgebreid**: voor bestaande klanten telt nu ook het
bruto-totaal van bestellingen die nog niet aan een factuur gekoppeld
zijn (pending orders). Hiermee zie je direct het effect van een nieuwe
order op je klant-pipeline, zonder te wachten tot de factuur is gemaakt.

### Files

- `src/pages/KlantenPage.tsx` — `syntheticKlanten` useMemo (groepeert
  ongekoppelde bestellingen op e-mail/naam), `openNewFromSynth()` om het
  formulier voor te vullen, auto-koppel-logica in `save()` voor elke
  nieuwe klant met e-mail, lijst-renderer met conditional `_synthetic`
  styling, en banner met `klanten_synth_explainer`. Nieuwe helper
  `orderBruto()` voor de pipeline-omzet.
- `src/i18n/{nl,en,de,fr,es}.json` — 3 nieuwe sleutels:
  `klanten_synth_badge`, `klanten_synth_explainer`,
  `klanten_unlinked_hint_new`.

---

## [1.9.90] — 2026-05-21

### Added — Klanten-pagina met orderhistorie

Een nieuw top-level menu-item **Klanten** (tussen Bestellingen en AGP)
biedt een dedicated klantenbeheer-omgeving. Aanleiding: typefouten in
klantgegevens (zoals `sterrennberg.nl` i.p.v. `sterrenberg.nl` in een
bestelling) zijn nu in één klik te corrigeren — voorheen moest dat per
bestelling apart.

**Lijstweergave**
- Tabel met naam/bedrijf, e-mail, telefoon, # bestellingen, omzet,
  openstaand bedrag en datum laatste bestelling.
- Oranje stip naast klanten met openstaande facturen.
- Vrij-tekst zoekveld over naam, bedrijf, e-mail, telefoon en
  klantnummer.
- Stats-kaarten bovenaan: totaal klanten, totale omzet, totaal
  openstaand.

**Detailweergave**
- Bewerkbaar formulier met klantgegevens (naam, klantnummer, type
  privé/zakelijk, bedrijf, e-mail, telefoon, betalingstermijn) en
  adresvelden (straat, huisnr., postcode, stad, BTW-nr., KvK-nr.,
  notities).
- **Inline e-mail-validatie**: rood kader + waarschuwing bij ongeldig
  formaat, met expliciete hint om typefouten in de domeinnaam te
  checken.
- Vier stats-kaarten boven het formulier: # bestellingen, omzet,
  openstaand, datum laatste bestelling.
- **Bestellingen-tabel**: klik op een rij → opent direct die order in de
  Bestellingen-pagina (via `setOpenOrderId`).
- **Verkoopfacturen-tabel**: status-badge, datum, factuurnummer, bedrag.
- **Mail-knop** opent de MailModal met de klant als ontvanger en een
  voorgevulde aanhef — verstuurt een HTML-mail met logo en signature
  (geen PDF-bijlage; bedoeld voor vrije communicatie).
- **Auto-koppel WC-orders op e-mail**: als er WooCommerce-bestellingen
  zijn met hetzelfde e-mailadres maar zonder `klant_id`, verschijnt een
  blauwe banner met één-klik koppeling.

**Matching-logica**

Bestellingen worden gematcht via `klant_id` OF (fallback)
case-insensitive `klant_email`. Hierdoor tellen losse WooCommerce-orders
die nooit aan een klantkaart zijn gekoppeld, automatisch mee in de
stats. Verkoopfacturen matchen alleen op `klant_id` — facturen worden
altijd aan een klant gekoppeld bij aanmaken, dus die fallback is daar
niet nodig.

Het bestaande Klanten-tabblad in **Boekhouding** blijft beschikbaar
(wordt intern gebruikt bij het maken van losse facturen via
`handleKlantSelectInFactuur`), maar de nieuwe pagina is vanaf nu de
primaire plek voor klantbeheer.

### Files

- `src/pages/KlantenPage.tsx` *(nieuw)* — volledige page met list- en
  detail-view, klant-CRUD, order/factuur-tabellen, e-mail-validatie,
  auto-koppel-flow en MailModal-integratie.
- `src/App.tsx` — nav-item `klanten` toegevoegd; import + routing.
- `src/i18n/{nl,en,de,fr,es}.json` — 39 nieuwe sleutels (klanten_*,
  lbl_straat/huisnummer/postcode/stad/btw_nr/kvk, lbl_dear/kind_regards,
  settings_betalingstermijn, nav_klanten).

---

## [1.9.89] — 2026-05-21

### Added — HTML-mails met inline brouwerijlogo

De mails uit 1.9.87 hadden een plain-text body. Vanaf nu wordt elke mail
verstuurd als **HTML-mail met logo + nette signature** — naast de plain-text
versie als fallback (`multipart/alternative`).

- Het brouwerijlogo (`factuur_logo` of `app_logo`) wordt als RFC-conforme
  CID-inline image meegestuurd: server bouwt een `multipart/mixed >
  multipart/alternative > multipart/related`-structuur en zet
  `Content-Disposition: inline` op de afbeelding. Werkt in Gmail, Outlook
  (web + desktop), Apple Mail, Thunderbird, mobiele clients.
- HTML-template (`src/utils/mailTemplate.ts`) heeft een gecentreerd
  logo-blok, accent-rand bovenaan, body met `<p>`/`<br>`-formatting, en
  een signature-blok met brouwerijnaam, adres, e-mail, telefoon, BTW-nr.
  en IBAN — alle waarden HTML-escaped tegen XSS.
- MailModal bouwt de HTML-body automatisch uit de bewerkte tekst en toont
  standaard een live preview-iframe (data:-URI-variant van het logo, zodat
  CID-verwijzingen in de browser werken). De gebruiker bewerkt alleen
  plain text — de HTML-wrapping gebeurt onzichtbaar.

### Files

- `server.py` — `_build_email` accepteert nu `inlineImages` (lijst met
  `{filename, contentBase64, mimeType, contentId}`); valideert CID strikt
  op `[A-Za-z0-9._-]{1,80}` en alleen `image/*` mimeTypes; gebruikt
  `add_related(..., disposition='inline')` op de HTML-alternative.
- `src/utils/api.ts` — `MailInlineImage` interface; `MailSendBody.inlineImages?`.
- `src/utils/mailTemplate.ts` *(nieuw)* — `buildMailHtml(text, brewery, opts)`
  en `dataUriToInlineImage(dataUri, cid, filename)` helpers.
- `src/components/MailModal.tsx` — interne HTML-body-generatie met
  `useMemo`, automatische omzetting van het brouwerijlogo (data:-URI) naar
  CID-inline image; preview-iframe vervangt CID door data:-URI zodat het
  in de browser te zien is.
- `src/pages/BestellingenPage.tsx`, `BoekhoudingPage.tsx` — geven
  `brewery` en `logoDataUri` mee aan de MailModal; `previewHtml`-prop
  verwijderd uit modal-state (preview wordt nu door MailModal zelf
  gegenereerd uit de tekst).

---

## [1.9.88] — 2026-05-21

### Added — PDF-bijlage in mailmodule

De mailmodule uit 1.9.87 stuurde de pakbon/factuur inline in de HTML-body. Dat
is voor sommige ontvangers prima maar minder geschikt voor archivering of
doorsturen aan de boekhouder. Vanaf nu wordt de pakbon/factuur als echte
**PDF-bijlage** meegestuurd:

- Nieuwe `src/utils/pdf.ts` met `htmlToPdfBase64()`: rendert de standalone
  HTML in een verborgen iframe, captureert met `html2canvas` en pakt het in
  een A4-PDF via `jsPDF` (multi-page wanneer de inhoud langer is dan één
  pagina). Geeft base64 terug zonder `data:`-prefix.
- `BestellingenPage.mailOrderPakbon` en `mailOrderFactuur` zijn async
  geworden: ze genereren eerst de PDF (knop toont "PDF maken…") en openen
  daarna pas de MailModal met de bijlage al ingevoegd.
- `BoekhoudingPage.mailVerkoopFactuur` idem; tijdens generatie toont de
  mail-knop in de tabel een ⏳-spinner per factuur.
- `MailModal` splitst nu `previewHtml` (alleen voor het preview-iframe) van
  de daadwerkelijke mailbody — de mail bevat plain text + PDF-bijlage in
  plaats van een grote HTML-body.

Dependencies: `jspdf` 3.x en `html2canvas` 1.x toegevoegd aan
`package.json`. Bundle-impact: ~780 KB ongezipt (652 → 894 KB gzip). Geen
extra backend-dependencies — `server.py` blijft Python stdlib only.

### Files

- `src/utils/pdf.ts` *(nieuw)* — `htmlToPdfBase64(html)` helper.
- `src/components/MailModal.tsx` — `html` prop hernoemd naar `previewHtml`;
  `html`-veld niet meer doorgegeven aan `mailSendApi`.
- `src/pages/BestellingenPage.tsx` — async mail-handlers, `mailGenerating`-
  state, knoplabels tonen "⏳ PDF maken…" tijdens generatie.
- `src/pages/BoekhoudingPage.tsx` — async `mailVerkoopFactuur`, `mailGenerating`-
  state per factuur-ID, ⏳-spinner in alle drie de tabellen.
- `src/i18n/{nl,en,de,fr,es}.json` — twee nieuwe sleutels:
  `mail_generating_pdf`, `mail_pdf_failed`.
- `package.json` / `package-lock.json` — `jspdf` en `html2canvas` als
  dependencies.
- `CLAUDE.md` — Tech Stack-tabel bijgewerkt met jsPDF + html2canvas.

---

## [1.9.87] — 2026-05-21

### Added — Eigen SMTP-server: pakbon/factuur/bestelling per e-mail

BrewAdmin kan nu vanuit de app rechtstreeks e-mails versturen via een eigen
SMTP-server. Geen externe service nodig — je configureert host, poort,
gebruikersnaam, wachtwoord en afzenderadres in **Instellingen → Koppelingen →
E-mailserver (SMTP)**. Ondersteund: STARTTLS, SSL/TLS en (op eigen
verantwoordelijkheid) een onversleutelde verbinding voor interne mailservers.

- **Verbinding testen** los van het verzenden: één klik probeert verbinding
  + login zonder iets op te slaan, en geeft een korte foutclassificatie
  (`auth`, `SMTPException`, `SSLError`, `timeout`) terug.
- **Testmail-knop** stuurt een vooraf gevuld testbericht naar een opgegeven
  adres — handig om DNS/SPF/relay-instellingen te controleren.
- **Pakbon mailen** vanuit de orderdetail-pagina: de pakbon-HTML wordt
  inline als mailbody verstuurd (zelfde lay-out als de print-versie),
  ontvanger-/onderwerp-/tekstvelden zijn vóór verzenden te bewerken.
- **Verkoopfactuur mailen** vanuit Boekhouding (drie tabellen: vervallen,
  hoofdoverzicht, klantdetail) én vanuit Bestellingen. Onderwerp en
  begeleidende tekst worden automatisch ingevuld met factuurnummer, bedrag,
  vervaldatum, IBAN en brouwerijnaam.
- **Bestelbevestiging mailen** bij nieuwe bestellingen, met automatisch
  gegenereerde regel-opsomming.
- Een `<MailModal>`-component biedt een uniforme verzend-UI met optioneel
  HTML-voorbeeld via `<iframe srcDoc>`.

Beveiliging: SMTP-credentials worden net als `brewfather_creds`,
`woocommerce_creds` en `claude_creds` als `secure: true` opgeslagen — niet
in localStorage, niet in de Excel-backup. De backend valideert payloads
streng (max 50 ontvangers, max 15 MB aan bijlagen, alleen toegestane
e-mailtekens) en classificeert SMTP-fouten zonder credentials of stack
traces terug te geven.

### Files

- `server.py` — `smtplib`/`email.message`-imports toegevoegd; helpers
  `_load_smtp_creds`, `_smtp_connect`, `_valid_recipient_list`,
  `_build_email`; endpoints `POST /api/mail/test` en `POST /api/mail/send`
  met handlers `_mail_test`/`_mail_send`.
- `src/utils/api.ts` — `mailTestApi()`, `mailSendApi()` en `MailAttachment`-
  interface.
- `src/App.tsx` — `smtpCreds`-useStore (secure) en wiring naar
  `InstellingenPage`, `BestellingenPage` en `BoekhoudingPage`.
- `src/components/MailModal.tsx` — nieuwe generieke verzend-modal.
- `src/components/PakbonExport.tsx` — `buildPakbonHTML()`-helper (analoog
  aan `buildFactuurHTML`).
- `src/pages/InstellingenPage.tsx` — SMTP-card in de Koppelingen-sectie
  met host/poort/security/credentials, test- en testmail-knop.
- `src/pages/BestellingenPage.tsx` — mail-knoppen voor pakbon, factuur en
  bestelbevestiging in de orderdetail-actiebar.
- `src/pages/BoekhoudingPage.tsx` — mail-knop in alle drie de
  verkoopfactuur-tabellen.
- `src/i18n/{nl,en,de,fr,es}.json` — 47 nieuwe sleutels voor SMTP-
  configuratie, mailmodal-labels en standaard onderwerp-/lichaam-templates.

---

## [1.9.86] — 2026-05-21

### Changed — Definitief ABV gereed product

Het invoerveld "ABV gereed product" was tot nu toe altijd zichtbaar zodra de
brouwdag voorbij was en gaf geen feedback wanneer de waarde definitief
gemaakt werd. Dat veld is nu een expliciet bevestigingsproces:

- Het veld verschijnt pas vanaf de fase **Conditioneren**. Daarvoor is
  geen ABV-invoer zichtbaar (de berekende ABV uit metingen blijft wel
  zichtbaar tijdens Vergisten).
- Tijdens Conditioneren staat het veld open met een **Bevestig
  definitief**-knop. Na bevestiging wordt het ABV vastgelegd als
  `abv_definitief: true` en is dit de basis voor accijns en afvulling.
- Daarna toont het veld een groene **Definitief**-badge en de waarde
  read-only in een groen kader. Een **Bewerken**-knop ontgrendelt het
  veld weer (met confirm-dialog), zodat rekenfouten gecorrigeerd kunnen
  worden.
- Voor batches die al in Afgevuld/Gesloten staan en al een ABV-waarde
  hebben (legacy data zonder de definitief-flag), behandelt de UI de
  bestaande waarde als definitief.
- De voor-afvul-waarschuwing "ABV is vermoedelijk een schatting" wordt
  overgeslagen wanneer `abv_definitief` op true staat.

### Files

- `src/pages/BatchesPage.tsx` — ABV-blok herschreven met definitief/edit-
  toestanden, `bevestigDefinitief()`/`startBewerken()` handlers, en
  `doAfvullen()` skipt de schatting-waarschuwing voor bevestigde ABVs.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe sleutels voor de bevestig-,
  bewerk- en badge-labels plus de bijbehorende confirm-tekst.

---

## [1.9.85] — 2026-05-21

### Changed — Eindfase batch springt naar Financieel-tabblad

Na "Klaar met afvullen" (of een handmatige statuswissel naar
`Afgevuld`/`Verpakt`/`Gesloten`) opent voortaan automatisch het
Financieel-tabblad en verschuift de groene fase-indicator van het
Afvulling-tabblad naar Financieel. De brouwer ziet zo direct het
kostprijsoverzicht in plaats van het inmiddels afgeronde afvulscherm.

De UI-teksten zijn gelijk getrokken op "Afgevuld" (canoniek datamodel
sinds v1.9.75): de bevestigingsdialogen en de helptekst onder de
"Klaar met afvullen"-knop spreken niet langer over "Verpakt".

### Files

- `src/components/batch/BatchTabs.tsx` — groene fase-indicator verplaatst
  van Afvulling-tab naar Financieel-tab voor `Afgevuld/Verpakt/Gesloten`.
- `src/pages/BatchesPage.tsx` — `handleStatusChange()` en de "Klaar met
  afvullen"-knop wisselen `activeTab` naar `financieel`; tab-default voor
  Afgevuld/Verpakt/Gesloten gaat naar Financieel.
- `src/i18n/nl.json` — `batch_ready_text`, `err_confirm_mark_packed` en
  `carb_no_session_confirm` gebruiken consequent "Afgevuld".

---

## [1.9.84] — 2026-05-21

### Added — Brewfather batch-import via bevestigings-popup

Bij een Brewfather-sync werden alle nieuwe batches die nog niet in BrewAdmin
stonden voorheen stilletjes geïmporteerd. Dat is nu opt-in: na `Sync
Brewfather` opent een popup met alle nieuwe BF-batches en een checkbox per
batch. De gebruiker selecteert welke daadwerkelijk in BrewAdmin terecht
komen.

- Bestaande batches worden, net als voorheen, automatisch bijgewerkt
  (status, OG/FG/ABV, profielen, etc.).
- De auto-sync bij het opstarten van de app importeert geen nieuwe batches
  meer — alleen handmatige sync triggert de import-popup.

### Files

- `src/pages/BatchesPage.tsx` — `runBfSync()` verzamelt nieuwe batches als
  kandidaten; nieuwe `doBfImport()` voert de import uit na bevestiging;
  modal aan render toegevoegd.
- `src/App.tsx` — auto-sync slaat nieuwe batches over (`continue`) zodat ze
  niet ongezien worden aangemaakt.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe sleutels voor de import-popup.

---

## [1.9.83] — 2026-05-18

### Fixed — Batch-data-verlies door race tussen migraties en server-fetch

Twee migraties in `App.tsx` startten meteen op de localStorage-cache zonder te
wachten op de server-fetch voor `batches` (en `recepten`):

- de sanitizer voor `vergistings-/maischprofiel`-tijden;
- de backfill van `kleur`/`vergistingsprofiel`/`maischprofiel`/`kooktijd`/
  `kook_volume` vanuit het gekoppelde recept (geïntroduceerd in v1.9.81).

Als de cache verouderd was (bv. omdat de batches op een ander apparaat zijn
aangemaakt of bewerkt), patchten deze migraties de oude versie en riepen
direct `setBat()` aan. Dat zette `modified.current = true` in `useStore`,
waardoor de daaropvolgende server-response werd verworpen en de
gecachte/gepatchte versie naar de server werd weggeschreven. Nieuwere batches
of veld-edits die alleen op de server stonden gingen daardoor verloren.

Beide migraties wachten nu expliciet tot `_fetchedKeys` aangeeft dat de
server-fetch voor `batches` (en voor de backfill ook `recepten`) is voltooid
voordat ze draaien — dezelfde guard die de andere migraties in dit bestand
(taken, tank-status, lege facturen, Verpakt→Afgevuld) al hadden.

### Files

- `src/App.tsx` — `_fetchedKeys.has('batches')`-guard toegevoegd aan de
  vergistings-/maischprofiel-sanitizer en aan de recept-backfill (die ook op
  `recepten` wacht).

---

## [1.9.82] — 2026-05-18

### Added — Alternatieve betaalrekeningen met schuldregistratie

Soms betaal je een inkoopfactuur niet vanaf de eigen bankrekening, maar vanaf
een privérekening of een andere rekening. Voorheen kon je dit niet zuiver in de
boekhouding verwerken: de factuur bleef "open" tot er een MT940-transactie was
om te koppelen, terwijl de uitgave wél al was gedaan. Daardoor werd ook de
schuld die de brouwerij zo opbouwt aan de eigenaar/derde niet zichtbaar.

Deze release voegt een volwaardig systeem toe voor alternatieve betaal­rekeningen:

- **Instellingen → Bedrijf → "Alternatieve betaalrekeningen"** — beheer een lijst
  van rekeningen (naam, IBAN, eigenaar, notitie). Per rekening wordt het
  openstaand saldo in real-time getoond.
- **Boekhouding → Inkoop** — op elke open inkoopfactuur staat nu een paarse
  knop **"Via alt. rekening"**. Daarmee markeer je de factuur als betaald vanaf
  de gekozen rekening; de factuur krijgt status `betaald` met een paarse
  badge `↪ <naam>` (te ontkoppelen via het `×`-icoon).
- **Boekhouding → Bank** — een nieuwe sectie **"Schulden aan alternatieve
  rekeningen"** toont per rekening de totale opname, aflossing en
  openstaande schuld. Bij elke debettransactie kun je nu naast "Nieuwe boeking"
  ook een **"Aflossing"**-koppeling maken: kies de rekening en de transactie
  telt automatisch mee als aflossing van die schuld.
- **Boekhouding → Rapporten → Balans** — onder Passiva is een rij
  **"Schuld alt. rekeningen"** toegevoegd, zodat de schuld correct meetelt in
  het eigen vermogen.

De aflossing-koppelingen worden in `bank_koppelingen` opgeslagen met
`{soort:'aflossing', altRekeningId, bedrag}` en worden bij MT940-herimport
automatisch hersteld. De alt-rekeningen zelf zitten in een nieuwe data-key
`alt_rekeningen` en worden meegenomen in de Excel backup/restore.

### Files
- `src/types/index.ts` — `AltRekening`-interface; `InkoopFactuur.betaald_via_alt_id`.
- `src/App.tsx` — `useStore('alt_rekeningen')`, props naar Instellingen-/Boekhoudingpage, backup/restore.
- `src/pages/InstellingenPage.tsx` — CRUD-card "Alternatieve betaalrekeningen" onder bedrijf.
- `src/pages/BoekhoudingPage.tsx` — Schulden-overzicht op Bank-tab, "Via alt. rekening"-knop op Inkoop-tab, Aflossing-koppeling op debet-transacties, balans-uitbreiding, MT940-herstel.
- `src/utils/excel.ts` — nieuw `AltRekeningen`-sheet in export/import.
- `src/i18n/{nl,en,de,fr,es}.json` — ~30 nieuwe sleutels.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.81 → 1.9.82.

---

## [1.9.81] — 2026-05-17

### Fixed — Bestaande batches vullen brouwkundige info alsnog aan vanuit recept

Aanvulling op v1.9.80. De fix daar zorgde dat **nieuwe** batches vanuit een lokaal recept de juiste velden meekrijgen, maar **bestaande** batches in de database bleven met lege `kleur` / `vergistingsprofiel` zitten. `App.tsx` voert nu een eenmalige backfill uit zodra batches én recepten geladen zijn: voor elke batch met een geldige `recept_id` worden ontbrekende velden (`kleur`, `kooktijd`, `kook_volume`, `vergistingsprofiel`, `maischprofiel`) alsnog uit het gekoppelde recept gehaald.

De backfill is **niet-destructief**: bestaande waarden op de batch worden nooit overschreven. Een door de gebruiker bewust geleegde `vergistingsprofiel: []` (length 0) wordt met rust gelaten — alleen `undefined` wordt aangevuld. Batches zonder `recept_id` (bijv. Brewfather-imports, die de velden al direct hebben, of puur handmatig aangemaakte batches zonder recept-koppeling) worden niet aangeraakt.

### Files
- `src/App.tsx` — eenmalige `receptBackfillRef`-migratie naast de bestaande sanitizer; vult ontbrekende brouwkundige velden vanuit het gekoppelde recept.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.80 → 1.9.81.

---

## [1.9.80] — 2026-05-17

### Fixed — Kleur en vergistingsschema ontbraken op Dashboard bij batch vanuit lokaal recept

Wanneer je via de "Brouwen"-knop op een recept een nieuwe batch startte, werden alleen de basisvelden (`naam`, `stijl`, `OG`, `FG`, `ABV`, `liter_vergist`) overgenomen. De brouwkundige eigenschappen `kleur`, `vergistingsprofiel`, `maischprofiel`, `kooktijd` en `kook_volume` bleven leeg, waardoor het Dashboard de bierkleur in de tankvisualisatie en het vergistingsschema niet kon tonen. Bij een Brewfather-import (`bfMapBatch` in `src/utils/api.ts`) werden deze velden al wel correct gemapt — vandaar dat geïmporteerde batches het probleem niet hadden.

De `setPreNieuwBatch`-aanroep in `ReceptenPage.tsx` neemt nu dezelfde velden mee als `bfMapBatch`, zodat een handmatig gestarte batch precies dezelfde dashboard-weergave krijgt als een geïmporteerde batch.

### Files
- `src/pages/ReceptenPage.tsx` — `setPreNieuwBatch` neemt nu ook `kleur`, `kooktijd`, `kook_volume`, `vergistingsprofiel` en `maischprofiel` over van het bronrecept.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.79 → 1.9.80.

---

## [1.9.79] — 2026-05-15

### Fixed — α-percentage ook overgenomen bij lot-select op batch-ingrediënten

De lot-`<select>` in de Ingrediënten-sectie van de batch (`BatchesPage.tsx`, rij 2521) was de tweede plek waar lots aan een batch worden gekoppeld — daar gebeurde de α-overname nog niet. Nu wordt voor hop-ingrediënten `alpha_pct` direct gevuld met `getEffectiveBrewProp(lot, ingredient, 'alpha')` zodra je een lot kiest. Dezelfde resolver-volgorde als in `IngredientenPage`: lot wint, anders fallback naar het ingrediënt.

### Changed — Hop-schema sortering: whirlpool/dry-hop ná boil

De hop-schema-tabel in de brouwdag-wizard sorteerde puur op `tijdstip_min` aflopend. Daardoor kwam een whirlpool met tijdstip 10' tussen boil-hops met tijdstip 15' en 5' te staan. De nieuwe groep-volgorde is **mash → boil → whirlpool → dry hop** (binnen elke groep nog steeds aflopend op tijdstip). Whirlpool-toevoegingen staan nu altijd onder de kook-additions, dry-hops onderaan.

### Files
- `src/pages/BatchesPage.tsx` — `getEffectiveBrewProp`-import; lot-`<select>` in ingrediënten-sectie zet ook `alpha_pct` voor hop-rijen.
- `src/components/batch/BrouwdagWizard.tsx` — hop-schema-sortering eerst op groep, dan op tijdstip.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.78 → 1.9.79.

---

## [1.9.78] — 2026-05-15

### Fixed — α-percentage hop-schema toonde nog steeds leeg veld

De v1.9.77-fix vulde α alleen aan bij een nieuwe lot-keuze, en keek alleen naar `lot.bf_props.alpha`. Twee aanvullingen:

- **Ingredient-fallback**: bij lot-keuze wordt nu `getEffectiveBrewProp(lot, ing, 'alpha')` gebruikt — als het lot geen α heeft, valt het terug op de α van het ingrediënt zelf. Identiek aan hoe `IngredientenPage` lot-waarden resolved.
- **Eenmalige sync bij open van wizard**: voor elke hop met een gekoppeld lot/ingredient maar leeg `alpha_pct`, wordt de effectieve α nu alsnog ingevuld. Dit lost batches op die vóór v1.9.77 een lot kregen zonder dat α werd overgenomen. De sync runt één keer per batch-open (via `hopAlphaSyncRef`) zodat een handmatige leegmaak binnen dezelfde sessie niet wordt overschreven.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — `getEffectiveBrewProp`-import; `updHopLot` met ingredient-fallback; nieuwe `useEffect` met `hopAlphaSyncRef` voor eenmalige sync.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.77 → 1.9.78.

---

## [1.9.77] — 2026-05-15

### Fixed — α-percentage van lot wordt nu overgenomen in hop-schema

Wanneer je in het hop-schema een lot selecteert, neemt het α-veld direct de waarde uit `lot.bf_props.alpha` over. Daarvoor moest je de waarde uit de placeholder/tooltip aflezen — het invoerveld bleef leeg of toonde een oudere waarde.

**Gedrag:**
- Lot-keuze ⇒ `alpha_pct` van de batch-hop wordt gevuld met de raw α uit het lot.
- Verouderings-correctie blijft via `effectieveAlpha` werken (kijkt naar `lot.bf_props.year`), dus de IBU-berekening verandert niet — alleen het zichtbare veld klopt nu.
- "Geen lot" kiezen laat de overgenomen waarde staan als handmatige override.
- Bestaande batches met al-gekoppeld lot maar leeg α-veld: kies het lot opnieuw om α over te nemen.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — nieuwe `updHopLot`-handler die lot_id + alpha_pct gelijktijdig zet; lot-`<select>` gebruikt deze nu.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.76 → 1.9.77.

---

## [1.9.76] — 2026-05-15

### Fixed — IBU Tinseth-berekening gaf te hoge waarde bij ontbrekende OG

Wanneer een batch nog geen gemeten OG had **én** het gekoppelde recept geen OG-doel had, viel de bigness-factor in de Tinseth-formule terug op `1.65` (maximum, alsof het wort water was). Dit gaf ~30-70% te hoge IBU t.o.v. een normale 1.050 wort. De berekening returnt nu `0` (en de UI toont "OG nodig") in plaats van een misleidende waarde — pas zodra OG bekend is komt er een IBU op het scherm.

### Added — Recept-doel naast berekende waarden in brouwdag

Drie plekken tonen nu ook wat het recept als doel heeft, zodat afwijkingen direct zichtbaar zijn:

- **Live calculaties (CalcCard's)**: IBU-card toont `Doel: 40.0` onder de berekende waarde wanneer het recept een IBU-doel heeft.
- **Hop-schema header**: tekstje `12 hopen · IBU 35.2` wordt `12 · IBU 35.2 / doel 40.0`.
- **Batch-log entries**: bij wijziging van OG/FG/ABV via het batch-formulier wordt het recept-doel meegelogd, bijv. `OG: 1.048 → 1.052 (doel: 1.055)`.

### Files
- `src/utils/calculations.ts` — `iBUTinseth` returnt 0 bij ontbrekende OG; comment toegevoegd.
- `src/components/batch/BrouwdagWizard.tsx` — `ibuBijdrageVoor` zelfde fix; `CalcCard` accepteert `target`-prop; IBU-card en hop-schema header tonen doel.
- `src/pages/BatchesPage.tsx` — `wijz`-mapper voegt recept-doel toe achter OG/FG/ABV in log-regel.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe sleutel `brouwdag_ibu_geen_og`.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.75 → 1.9.76.

---

## [1.9.75] — 2026-05-15

### Changed — Status 'Verpakt' hernoemd naar 'Afgevuld'

De canonieke batch-status voor de fase na conditioneren is nu **'Afgevuld'** (sluit aan op de activiteit "Afvullen" en het tabblad "Afvulling"). 'Verpakt' blijft als alias herkend zodat oude backups/data nooit breken.

**Eenmalige migratie** via nieuwe data-key `batch_status_afgevuld_migratie_v1` zet bestaande batches met `status='Verpakt'` éénmalig om naar `'Afgevuld'` bij de eerste app-load. Daarna staat de migratie op `'v1'` zodat deze niet opnieuw draait.

**Bijkomende fix:** in v1.9.69–1.9.74 had `StatusSuggestion.tsx` al `'Afgevuld'` als doel-status terwijl `STATUSSEN` nog `'Verpakt'` als waarde had. Daardoor kon de "Bevestig status"-knop een waarde zetten die niet in de status-dropdown stond. Met deze release zijn beide gelijk getrokken.

### Files
- `src/utils/constants.ts` — `STATUSSEN` array, `STATUS_CLR` map en `BF_TO_APP` mapping gebruiken nu `'Afgevuld'`; `'Verpakt'` blijft als alias in `STATUS_CLR`.
- `src/components/ui/Badge.tsx` — `STATUS_LABELS` accepteert beide.
- `src/pages/DashboardPage.tsx`, `src/pages/InstellingenPage.tsx`, `src/pages/ProductenPage.tsx` — beide status-waarden behandelen.
- `src/pages/BatchesPage.tsx` — alle `'Verpakt'`-checks accepteren ook `'Afgevuld'`; nieuwe status-write gebruikt `'Afgevuld'`.
- `src/components/batch/BatchTabs.tsx`, `src/components/batch/StatusSuggestion.tsx` — `'Verpakt'` als afgeronde-status alias toegevoegd.
- `src/App.tsx` — nieuwe `batchAfgevuldMigratieRef`-useEffect met migratie-flag `batch_status_afgevuld_migratie_v1`.
- `src/i18n/nl.json` — `status_packaged` value: "Verpakt" → "Afgevuld".
- `config.yaml`, `CHANGELOG.md` — versie 1.9.74 → 1.9.75.

---

## [1.9.74] — 2026-05-15

### Fixed — Lot-α wint nu van recept-α voor IBU-berekening

Wanneer een hop-additie zowel een gekoppeld lot (met α uit `bf_props.alpha`) als een batch_ingredient.alpha_pct had (uit recept-import), werd ten onrechte de recept-α gebruikt. De resolutie volgorde was `manual > lot > ingredient` — maar bij batches die uit een recept zijn aangemaakt is `alpha_pct` altijd gevuld, waardoor het lot nooit doorkwam.

**Nieuwe volgorde:** `lot > batch_ingredient > ingredient`. Een gekoppeld lot represente­ert de chargespecifieke gemeten waarde (uit de lab-analyse op die specifieke partij) en wint daarom van zowel recept-default als handmatige invoer. De gebruiker kiest impliciet welke α wordt gebruikt door wel/niet een lot te selecteren in de ingrediënten-sectie.

Voor brouwers die echt handmatig willen overschrijven: laat de lot-keuze leeg, of pas `bf_props.alpha` op het lot zelf aan in de lot-edit modal.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — `effectieveAlpha()` resolutie-volgorde gewijzigd; lot-check staat nu eerst.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.73 → 1.9.74.

---

## [1.9.73] — 2026-05-15

### Fixed — IBU te hoog bij batch zonder gemeten OG

Zonder gemeten OG kreeg de Tinseth-formule `sg = 0 || 1 = 1` als invoer, waardoor de bigness-factor altijd maximaal werd (1.65) — dit verhoogde de IBU met ~70% t.o.v. een werkelijk wort van 1.060.

**Fixes:**

- **OG-fallback uit recept-doel.** `ibuOG = batch.OG > 0 ? batch.OG : recept.OG > 0 ? recept.OG : 0`. Voor een geplande batch wordt nu de recept-doel-OG gebruikt zodat de IBU consistent is met Brewfather. Zodra de werkelijke OG wordt ingevuld, schakelt de berekening over.
- **Per-hop IBU-kolom in het Hop-schema** toont de bijdrage van elke individuele hop (afgerond op 0.1). Whirlpool/dry-hop/mash tonen een `—` omdat Tinseth daar verwaarloosbare bijdrage aan toekent.
- **Hover-tooltip op de IBU-totaalbox** toont welke OG (gemeten of doel) en welk kook-volume zijn gebruikt — handig om verschillen met Brewfather snel te herleiden.

Met deze fix zou de berekende IBU binnen ~1–2 IBU van Brewfather's output moeten zitten voor dezelfde inputs. Overgebleven kleine verschillen kunnen komen door Brewfather's "Hop Utilization Factor" (default 100%, configureerbaar per equipment-profile) of doordat BF whirlpool-IBU bijtelt op basis van temperatuur — die laatste correctie voegen we later toe als gewenst.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — `ibuOG`-fallback uit `batchRecept.OG`; `ibuBijdrageVoor()`-helper per hop; nieuwe "IBU"-kolom in het Hop-schema; hover-tooltip op IBU-box met OG-bron en volume.
- `src/i18n/{nl,en,de,fr,es}.json` — 1 nieuwe sleutel (`brouwdag_calc_ibu_volume`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.72 → 1.9.73.

---

## [1.9.72] — 2026-05-15

### Fixed — IBU-berekening werkte niet (gram vs hoeveelheid mismatch)

De Tinseth-formule las `h.gram` maar `batch_ingredienten` slaan de hoeveelheid op als `h.hoeveelheid` — door de `as any`-cast bij de aanroep zag TypeScript dit niet, en omdat `Number(undefined) || 0 = 0` werd elke hop als 0 gram behandeld en kwam de IBU altijd uit op 0.

**Twee fixes:**

1. `iBUTinseth()` leest nu `h.gram ?? h.hoeveelheid` zodat beide naamgevingen werken. `HopVoorIBU` interface bijgewerkt: beide velden zijn optioneel.
2. `BrouwdagWizard` zet `gram: Number(h.hoeveelheid)` expliciet in de IBU-map om de Tinseth-aanname te ondersteunen.

**Volume-fallback verbeterd.** Voor het kookvolume valt het systeem nu in deze volgorde terug:
`kook_volume_eind_l` (gemeten post-boil) → `kook_volume` (recept boil size) → `gist_volume_l` → `liter_vergist`

Hierdoor werkt IBU ook in geplande batches die nog geen kook-volume gemeten hebben.

### Files
- `src/utils/calculations.ts` — `HopVoorIBU.gram` en `.hoeveelheid` beide optioneel; Tinseth-reader gebruikt `gram ?? hoeveelheid`.
- `src/components/batch/BrouwdagWizard.tsx` — `hopsVoorIBU` zet `gram: Number(h.hoeveelheid)` expliciet; volume-fallback uitgebreid met `gist_volume_l` en `liter_vergist`.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.71 → 1.9.72.

---

## [1.9.71] — 2026-05-15

### Fixed — Brewfather "Aroma" hops mappen naar whirlpool + whirlpool-temperatuur overgenomen

Brewfather levert voor flame-out / hopstand-additions de use-waarde **"Aroma"** (en soms "Hopstand" of "Hop Stand"). Onze app kende alleen `boil`/`whirlpool`/`dry hop`/`mash`, dus die Aroma-hops vielen onder de generieke `boil`-fallback en telden ten onrechte mee voor IBU.

**Nieuwe normaliser** `mapHopGebruik()` mapt Brewfather's use-waarden naar onze 4 categorieën:
- `Boil`, `First Wort` → `boil`
- `Aroma`, `Whirlpool`, `Hopstand`, `Hop Stand` → `whirlpool`
- `Dry Hop` → `dry hop`
- `Mash` → `mash`

Wordt nu toegepast in `bfMapRecept` (recept-import), `bfMapBis` (batch-import) en `syncHopUitRecept` ("Tijden uit recept"-knop in Hop-schema). Tinseth-IBU excludeert al niet-boil hops, dus whirlpool-additions tellen nu correct met ~0 IBU.

**Whirlpool-temperatuur overgenomen.** Brewfather's `h.temp` (typisch 75–90°C voor whirlpool/aroma) wordt nu doorgezet via `Recept.hop.temp_c` en `BatchIngredient.temp_c`. In het Hop-schema is een **extra kolom "Temp (whirlpool)"** toegevoegd die alleen voor whirlpool-rijen bewerkbaar is — voor boil/dry-hop/mash toont een `—`.

### Files
- `src/utils/api.ts` — nieuwe `mapHopGebruik()`-helper; `bfMapRecept` en `bfMapBis` normaliseren `gebruik` en nemen `temp_c` over uit `h.temp`.
- `src/types/index.ts` — `BatchIngredient.temp_c?` en `ReceptIngredient.temp_c?` toegevoegd.
- `src/pages/ReceptenPage.tsx` — `_receptIngredienten` mapping neemt `temp_c` mee.
- `src/pages/BatchesPage.tsx` — `pendingBatchIngredienten` save en `syncReceptToBatch` schrijven `temp_c`.
- `src/components/batch/BrouwdagWizard.tsx` — `syncHopUitRecept` normaliseert gebruik via `mapHopGebruik` en kopieert `temp_c`; Hop-schema krijgt nieuwe `Temp`-kolom met whirlpool-input.
- `src/i18n/{nl,en,de,fr,es}.json` — 1 nieuwe sleutel (`hop_schema_temp`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.70 → 1.9.71.

---

## [1.9.70] — 2026-05-15

### Added — Doel-waardes uit recept en IBU prominent in Hop-schema

**Doel-waardes onder kerngegevens.** Bij elke invoer in de Brouwdag-tab toont nu een mini-label de doelwaarde uit het gekoppelde recept — zo zie je tijdens het brouwen direct waar je naartoe werkt:

- **Pre-boil SG**: berekend uit recept-OG × (batch_size / kook_volume)
- **Pre-boil volume**, **kook-volume start**: `recept.kook_volume`
- **Kook-volume eind**, **gist-volume**, **liter vergist**: `recept.batch_size`
- **OG**: `recept.OG`
- **Maisch-pH / product-pH**: typische bereiken (5.2–5.4 / 4.2–4.6) — staan zelden in een recept

Velden zonder doelwaarde tonen niets — geen lege "Doel: —" labels.

**IBU prominent in het Hop-schema.** De berekende IBU staat nu op twee plekken in de Brouwdag-tab:

1. In de **section-header** van het Hop-schema, naast het aantal hops: `5 · IBU 42.3`.
2. In een **highlightbox bovenaan de tabel** met de berekende IBU groot (themakleur) plus — indien aanwezig — het doel-IBU uit het recept en het verschil (+/−) in amber/blauw.

De IBU-tegel boven de kerngegevens blijft behouden voor het overzicht. Wijzigen van lot, α, tijdstip of gebruik werkt direct door op alle drie de displays.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — `<Doel>`-helper-component voor mini-labels onder inputs; doel-waardes uit `batchRecept` + afgeleide pre-boil SG; IBU-totaalbox boven de hop-tabel; IBU in SectionHeader-info naast aantal hops.
- `src/i18n/{nl,en,de,fr,es}.json` — 1 nieuwe sleutel (`brouwdag_typisch`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.69 → 1.9.70.

---

## [1.9.69] — 2026-05-15

### Added — "Tijden uit recept"-knop in Hop-schema

Bestaande batches die zijn aangemaakt vóór v1.9.64 hadden geen hop-tijden in `batch_ingredienten`, omdat de "Brouwen"-flow toen alleen naam/hoeveelheid overdroeg. Ook batches uit lokale recepten zonder ingevulde tijden bleven leeg. Een nieuwe knop **"Tijden uit recept"** verschijnt in het Hop-schema (alleen als de batch een `recept_id` heeft) en kopieert tijden, α-zuur en gebruik uit het gekoppelde recept naar de batch.

Matching gebeurt op hop-naam (case-insensitive). De knop is een vangnet: het overschrijft géén bestaande handmatige waarden, alleen lege velden worden gevuld. Voor batches zonder gekoppeld recept verschijnt de knop niet — daar moeten tijden handmatig of via Brewfather-sync komen.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — nieuwe `syncHopUitRecept()`-functie + "Tijden uit recept"-knop naast "Sync hop-stappen" in het Hop-schema; prop `recepten` toegevoegd.
- `src/pages/BatchesPage.tsx` — `recepten` doorgegeven aan `BrouwdagWizard`.
- `src/i18n/{nl,en,de,fr,es}.json` — 3 nieuwe sleutels (`hop_schema_uit_recept`, `hop_schema_uit_recept_hint`, `hop_schema_recept_geen_hops`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.68 → 1.9.69.

---

## [1.9.68] — 2026-05-15

### Changed — Instellingen-card hernoemd naar "Hop-opslag defaults"

De in v1.9.67 toegevoegde card "Brouwproces-defaults" heeft alleen een hop-opslag instelling — de titel is daarom aangescherpt naar **"Hop-opslag defaults"**. Beschrijving en field-label aangepast voor consistentie (`settings_hop_storage` → "Opslag-conditie" want context is via de card-titel al duidelijk).

De onderliggende data-key (`brouwproces_instellingen`) blijft ongewijzigd — geen migratie nodig.

### Files
- `src/i18n/{nl,en,de,fr,es}.json` — `settings_brouwproces_title`, `settings_brouwproces_desc`, `settings_hop_storage` aangepast in alle 5 talen.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.67 → 1.9.68.

---

## [1.9.67] — 2026-05-15

### Added — Globale hop-opslag default in instellingen

Nieuwe instellingen-card **"Brouwproces-defaults"** met daarin de standaard hop-opslag conditie. Deze geldt als globale fallback voor alle hop-lots die geen eigen `bf_props.storage` hebben — handig wanneer je hele inventaris in dezelfde koelkast/diepvries staat en je niet per lot apart wilt instellen.

Resolutie-volgorde voor opslag-conditie in de IBU-verouderingsberekening:
1. **Lot-eigen** `bf_props.storage` (per-lot override in de lot-edit modal)
2. **Globale default** uit instellingen (`brouwproces_instellingen.hop_storage`)
3. Hardcoded fallback `vacuum_koel`

Nieuwe data-key `brouwproces_instellingen` wordt in de Excel-backup meegenomen.

### Files
- `src/App.tsx` — `useStore('brouwproces_instellingen', {hop_storage:'vacuum_koel'})`, doorgegeven aan `BatchesPage` en `InstellingenPage`, opgenomen in Excel-export/import.
- `src/pages/InstellingenPage.tsx` — nieuwe card "Brouwproces-defaults" naast Planning-card met dropdown voor 5 opslag-opties.
- `src/pages/BatchesPage.tsx` — prop `brouwprocesInst` toegevoegd; doorgegeven aan `BrouwdagWizard` als `hopStorageDefault`.
- `src/components/batch/BrouwdagWizard.tsx` — `effectieveAlpha()` neemt nu een `storageDefault`-parameter (default `vacuum_koel`); lot-dropdown-preview gebruikt ook globale default.
- `src/i18n/{nl,en,de,fr,es}.json` — 4 nieuwe sleutels (`settings_brouwproces_title`, `settings_brouwproces_desc`, `settings_hop_storage`, `settings_brouwproces_hop_storage_hint`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.66 → 1.9.67.

---

## [1.9.66] — 2026-05-15

### Added — Hop-veroudering in IBU-berekening (Garetz / Hieronymus)

α-zuur in hop degradeert exponentieel afhankelijk van opslag-conditie en leeftijd. De IBU-berekening past nu automatisch verouderings-correctie toe wanneer een hop-lot een oogstjaar (`bf_props.year`) of een aankoopdatum heeft.

**Formule** (vereenvoudigde Garetz/Hieronymus):

`α(t) = α₀ × e^(−k · t · hsi/0.30)`

waarbij `k` de opslag-constante is (verlies per jaar bij standaard HSI=0.30), `t` de leeftijd in jaren sinds oogst en `hsi` de Hop Stability Index (default 0.30 wanneer onbekend). Een vacuum-verpakt lot in de koelkast verliest ~10%/jaar bij gemiddelde HSI; in een luchtdoorlatende zak bij kamertemp ~50%/jaar.

**Opslag-constanten:**
| Opslag | Verlies/jaar |
|---|---|
| Vacuum + diepvries (-18°C) | 5% |
| Vacuum + koel (4°C) / Lucht + diepvries | 10% |
| Lucht + koel | 20% |
| Lucht + kamertemp | 50% |

**UI in het Hop-schema:**
- Lot-dropdown toont per optie de verouderingsindicatie: `Galaxy 2024 · α 14.0% → 13.2% (8m)`.
- α-cel kleurt **amber** wanneer verouderings-correctie wordt toegepast (vs groen voor lot-α zonder leeftijd). Tooltip toont oorspronkelijke α, leeftijd, behoud% en opslag-conditie.
- Onder de α-cel een mini-label `uit lot · 94% behoud`.
- IBU-tegel boven het schema werkt direct met de gecorrigeerde α.

**Lot-edit modal** (IngredientenPage): Hop-lots krijgen een extra `storage`-veld (select met 5 opties) in de brouw-eigenschappen sectie naast de bestaande `alpha`/`hsi`/`year`. Defaults op `vacuum_koel`.

De brouwdatum geldt als referentie voor de leeftijd-berekening, zodat IBU consistent blijft als de batch later opnieuw wordt geopend.

### Files
- `src/utils/calculations.ts` — `HOP_OPSLAG_FACTOR`-lookup, `hopOpslagFactor()`, `hopVerouderdeAlpha()`-helper met Garetz/Hieronymus-formule.
- `src/utils/constants.ts` — `LOT_BREW_FIELDS_PER_TYPE.Hop` krijgt `storage`-select met 5 opslag-opties.
- `src/components/batch/BrouwdagWizard.tsx` — `effectieveAlpha()` past nu verouderings-correctie toe wanneer lot een oogstjaar/aankoopdatum heeft; nieuwe bron `lot_verouderd`. Hop-schema toont verouderde α + leeftijd in dropdown, behoud% onder α-cel, amber kleur en uitgebreide tooltip.
- `src/i18n/{nl,en,de,fr,es}.json` — 13 nieuwe sleutels (`hop_schema_bron_lot_verouderd`, `hop_schema_alpha_verouderd`, `hop_opslag_*`, `brew_storage_*`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.65 → 1.9.66.

---

## [1.9.65] — 2026-05-15

### Added — IBU-berekening met chargespecifieke α-zuur uit hop-lots

De IBU-berekening (Tinseth) gebruikt nu de **lot-specifieke α-zuur waarde** uit `Lot.bf_props.alpha` wanneer een hop-additie aan een lot is gekoppeld. Een Galaxy-lot uit 2024 kan bv. 13.8% α leveren terwijl het recept generiek 14.0% noteert — het verschil werkt nu direct door in de IBU-berekening.

In het Hop-schema is een **lot-dropdown** toegevoegd per hop-additie. De α%-cel toont:
- Achtergrondkleur **groen** wanneer α uit lot komt (chargespecifiek).
- Achtergrondkleur **blauw** wanneer α uit de ingredient-default komt (`Ingredient.bf_props.alpha`).
- Geen kleur wanneer de gebruiker een handmatige waarde heeft ingevuld — die overruled de lot/ingredient-default.

De resolutie-volgorde voor α: **handmatige override → lot.bf_props.alpha → ingredient.bf_props.alpha**. Wijzigen van het lot of het invullen van α werkt direct door in de IBU-tegel boven het schema.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — `effectieveAlpha()`-helper, IBU-berekening map nu hop's met effectieve α, hop-schema-tabel kreeg lot-kolom met dropdown en bron-indicator op de α-cel. Props `lots` en `ingredienten` toegevoegd.
- `src/pages/BatchesPage.tsx` — `lots` en `ing` doorgegeven aan `BrouwdagWizard`.
- `src/i18n/{nl,en,de,fr,es}.json` — 7 nieuwe sleutels (`hop_schema_lot`, `hop_schema_geen_lot`, `hop_schema_alpha_uit_*`, `hop_schema_bron_*`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.64 → 1.9.65.

---

## [1.9.64] — 2026-05-15

### Fixed — Hop-tijden en mout-extract% uit recept overnemen bij batch-creatie

Wanneer een batch werd aangemaakt vanuit een (lokaal of Brewfather-)recept via de "Brouwen"-knop, gingen alleen naam/hoeveelheid/eenheid mee naar `batch_ingredienten`. De hop-tijden (`tijd`/`gebruik`) en alpha%, plus mout-yield, bleven leeg — waardoor de IBU- en efficiency-berekeningen in de Brouwdag-wizard niet werkten en hop-stappen "@ ?min" toonden.

Nu wordt bij batch-creatie én bij "Sync recept" overgenomen:
- **Mout / Suiker**: `extract_pct` uit `recept.mout.extract_pct` of fallback uit `Ingredient.bf_props.yield`.
- **Hop**: `tijdstip_min` (uit `recept.hop.tijd`), `alpha_pct` (uit recept of `bf_props.alpha`), `gebruik` (boil/whirlpool/dry-hop/mash) — default `boil`.

Voor recepten die uit Brewfather zijn gesynchroniseerd worden yield% en alpha% nu ook in het recept zelf bewaard (`bfMapRecept`), zodat de waarden ook bij latere wijzigingen behouden blijven.

### Files
- `src/types/index.ts` — `ReceptIngredient.alpha_pct?` en `extract_pct?` toegevoegd.
- `src/utils/api.ts` — `bfMapRecept` neemt nu `yield`/`potential` (mout → extract_pct) en `alpha` (hop → alpha_pct) over uit Brewfather.
- `src/pages/ReceptenPage.tsx` — "Brouwen"-knop neemt `extract_pct` (mout), `tijdstip_min`/`gebruik`/`alpha_pct` (hop), en `gebruik` (overig) mee in `_receptIngredienten`.
- `src/pages/BatchesPage.tsx` — `pendingBatchIngredienten`-verwerking én `syncReceptToBatch` zetten brouwkundige velden op nieuwe `batch_ingredienten` met fallback uit `Ingredient.bf_props`.
- `config.yaml`, `CHANGELOG.md` — versie 1.9.63 → 1.9.64.

---

## [1.9.63] — 2026-05-15

### Fixed — Hop-additie stappen tonen werkelijke tijd

Hop-additie stappen in de Brouwdag-stappenlijst toonden "@ ?min" als het tijdstip op het moment van genereren leeg was (oude batches of Brewfather-recepten zonder hop-timing). Het label was statisch en updatete niet wanneer de gebruiker het tijdstip in het Hop-schema invulde.

- `BrouwdagStap` heeft nu een optioneel `batch_ingredient_id` veld dat de stap koppelt aan de bron-hop. Bij render wordt het label live opgebouwd uit `batch_ingredienten`, zodat wijzigingen in het Hop-schema (tijdstip, naam, α-zuur) direct doorwerken in de stappenlijst.
- Voor bestaande stappen zonder `batch_ingredient_id` valt de render-laag terug op naam-matching uit het opgeslagen label ("Hop-additie: NAAM @").
- Nieuwe **"Sync hop-stappen"** knop in de Hop-schema-sectie wist en regenereert alle hop-stappen op basis van het actuele schema. Handig wanneer hops zijn toegevoegd/verwijderd of wanneer de oude labels niet meer kloppen.
- Bij genereren worden alleen hops met `gebruik=boil` (of leeg) als koken-stap toegevoegd; dry-hop/whirlpool/mash-hops verschijnen niet meer in de kook-fase.

### Files
- `src/types/index.ts` — `BrouwdagStap.batch_ingredient_id?: number` toegevoegd.
- `src/components/batch/BrouwdagWizard.tsx` — `hopAddLabel()`-helper, `resolveStapLabel()` met fallback-name-match, `syncHopStappen()`-knop, `genereerStappen` zet nu `batch_ingredient_id` en filtert op `gebruik`, `StapRij` accepteert `label`-override prop.
- `src/i18n/{nl,en,de,fr,es}.json` — 2 nieuwe sleutels (`hop_schema_sync`, `hop_schema_sync_hint`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.62 → 1.9.63.

---

## [1.9.62] — 2026-05-15

### Changed — Brouwdag-wizard verfijnd op basis van feedback

- **pH-velden toegevoegd** aan de kerngegevens van de Brouwdag-tab: maisch-pH en product-pH zijn nu direct invulbaar naast OG/SG/volumes. De velden bestonden al op `Batch` (en werden in de Info-card getoond) maar konden niet zonder via-de-edit-modal worden bijgewerkt.
- **Tank-selector** toegevoegd aan de kerngegevens. Bij batches met geconfigureerde tanks wordt een dropdown getoond; anders een vrije tekstinvoer. Zo wordt de tank al gekoppeld tijdens het brouwen i.p.v. pas bij overgang naar Vergisten.
- **Hop-schema** als nieuwe sub-sectie onder de kerngegevens. Tabel met alle hop-ingrediënten van de batch (sortering op tijdstip aflopend) met directe invoer voor α-zuur%, tijdstip in minuten vóór einde koken, en gebruik (Koken / Whirlpool / Dry-hop / Maisch). Wijzigingen werken direct door in de IBU-berekening (Tinseth).
- **Stappenlijst inklapbaar** gemaakt met een SectionHeader; toont voortgang (`voltooid/totaal`) in de header. Hop-schema is ook inklapbaar.
- **Volumes & gistingsvoortgang** worden niet meer getoond zolang de batch op status `Gepland` of `Brouwen` staat (tenzij `brouwdag_voltooid=true`). Hierdoor lijkt een uit Brewfather geïmporteerde `estimatedBatchSize` niet ten onrechte "in tank" te staan voordat er werkelijk is gebrouwen.

### Files
- `src/components/batch/BrouwdagWizard.tsx` — kerngegevens uitgebreid met `maisch_ph`, `product_ph` en tank-selector; nieuwe sub-sectie `hop-schema` met inline-edit op `batch_ingredienten` (alpha_pct, tijdstip_min, gebruik); stappenlijst nu in inklapbare SectionHeader; extra props `setBi`, `tanks`.
- `src/pages/BatchesPage.tsx` — `setBi` en `tanks` doorgegeven aan `BrouwdagWizard`; volumes-blok en gistingsvoortgang-blok krijgen extra guard (`status in {Vergisten,Conditioneren,Verpakt,Afgevuld,Gesloten} || brouwdag_voltooid`).
- `src/i18n/{nl,en,de,fr,es}.json` — 10 nieuwe sleutels (`brouwdag_stappen_titel`, `hop_schema_*`, `hop_gebruik_*`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.61 → 1.9.62.

---

## [1.9.61] — 2026-05-15

### Added — Brouwdag-wizard, batch-tabs en extra calculaties

De batch-detailweergave is opgesplitst in zes tabbladen (**Info**, **Brouwdag**, **Vergisting**, **Conditionering**, **Afvulling**, **Financieel**) die automatisch de actieve fase volgen. Boven de tabs verschijnt een statussuggestie-banner zodra een overgang voor de hand ligt (OG gemeten → Vergisten, FG stabiel → Conditioneren, tank leeg → Afgevuld) — de gebruiker bevestigt of negeert.

In de **Brouwdag**-tab staat een wizard die stappen uit het recept genereert (water → maisch → lauter → koken met hop-additie-momenten → koelen → OG). Per stap toon je verwachte vs gemeten waarde, plus een opmerking. Onder de wizard berekent het systeem live: maisch-efficiency (uit pre-boil SG + volume + extract% van de mout), brouwzaal-efficiency (uit OG + volume-naar-gisttank), kook-verdamping per uur en IBU volgens Tinseth (uit hop-additie-tijden + α-zuur).

Nieuwe registraties: **Water-addities & mineralen** (per fase: volume, pH, EC, vrije mineralen-string), **Dry-hop / fermentatie-addities** (datum, gram, contactdagen + automatische verwijderdatum), **Koel-log** (start/eindtemp, duur, methode). Op de **Afvulling**-tab staat een **priming-sugar-calculator** met suikertype-keuze (dextrose/sucrose/DME/honing/bruine suiker), residueel-CO₂ uit biertemperatuur en doel-CO₂-vols.

Nieuwe calculaties in `calculations.ts`: `sgToPlato`/`platoToSg`, `apparentAttenuation`, `realAttenuation`, `voorspelFG`, `mashEfficiency`, `brouwzaalEfficiency`, `kookVerdampingPct`, `iBUTinseth`, `primingSugarG`, `residualCO2`, `fgStabiel`. Brewfather-import in `bfMapBis` neemt nu yield% (extract), α-zuur en hop-kooktijden over.

Bestaande data blijft volledig intact en bewerkbaar — er is geen migratie nodig. De nieuwe data-sleutels `brouwdag_stappen`, `water_addities`, `hop_addities`, `dry_hops` en `koel_logs` zijn toegevoegd aan de Excel-backup.

### Files
- `src/types/index.ts` — 5 nieuwe interfaces (`BrouwdagStap`, `WaterAdditie`, `HopAdditie`, `DryHop`, `KoelLog`) + uitbreiding `Batch` (pre_boil_sg/volume, kook_volume_start/eind_l, gist_volume_l, mash/brouwzaal_efficiency_pct, kook_verdamping_pct, ibu_berekend, gist_attenuation_pct, brouwdag_voltooid) + uitbreiding `BatchIngredient` (extract_pct, alpha_pct, tijdstip_min, gebruik).
- `src/utils/calculations.ts` — 11 nieuwe brouw-calculaties (Plato↔SG, attenuatie, FG-voorspelling, mash/brouwzaal-efficiency, kookverdamping, IBU Tinseth, priming sugar, residueel CO₂, FG-stabiliteit).
- `src/utils/api.ts` — `bfMapBis` neemt nu yield/extract% (mout), alpha%, kooktijd en gebruik (hop) over uit Brewfather.
- `src/utils/excel.ts` — 5 nieuwe sheets (BrouwdagStappen, WaterAddities, HopAddities, DryHops, KoelLogs) in backup-export/import.
- `src/components/batch/BatchTabs.tsx` — tabnavigatie met fase-indicator.
- `src/components/batch/BrouwdagWizard.tsx` — wizard met stappen, kerngegevens-invoer en live calculaties.
- `src/components/batch/DryHopSection.tsx` — dry-hop registratie met contactdagen-teller en verwijder-suggestie.
- `src/components/batch/KoelLogSection.tsx` — koeling-log.
- `src/components/batch/WaterAdditieSection.tsx` — water/mineralen-registratie.
- `src/components/batch/PrimingSugarCalc.tsx` — priming-sugar calculator.
- `src/components/batch/StatusSuggestion.tsx` — banner met status-suggesties.
- `src/pages/BatchesPage.tsx` — tab-state, conditionele rendering, nieuwe componenten geïntegreerd, nieuwe props.
- `src/App.tsx` — 5 nieuwe `useStore`-sleutels (`brouwdag_stappen`, `water_addities`, `hop_addities`, `dry_hops`, `koel_logs`), excel-export/import wiring, reset-app uitgebreid.
- `src/i18n/{nl,en,de,fr,es}.json` — ~110 nieuwe i18n-sleutels (tabs, brouwdag-wizard, dry-hop, water, koeling, priming, attenuatie, status-suggesties, calc-labels).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.60 → 1.9.61.

---

## [1.9.60] — 2026-05-15

### Added — "Sync recept"-knop op geplande batches

Wanneer een batch via de Recepten-pagina is aangemaakt (knop "Brouwen") wordt het recept-id voortaan op de batch bewaard (`recept_id`). Zolang de batch op status **Gepland** staat verschijnt in de batch-header een nieuwe knop **⟳ Sync recept** waarmee het oorspronkelijke recept opnieuw naar de batch kan worden gesynchroniseerd. Dit is handig wanneer het recept ná het aanmaken van de batch nog is aangepast (bijvoorbeeld via Brewfather-sync of een lokale wijziging).

De synchronisatie vervangt de batch-velden (naam, stijl, OG/FG/ABV, batch-volume, kook-/vergistings-/maischprofiel) én de volledige ingrediëntenlijst van de batch. Lot-koppelingen worden gereset omdat de hoeveelheden en typen kunnen wijzigen. Een bevestigingsdialoog waarschuwt vooraf, en de actie wordt gelogd in zowel het batch-log als de audit trail. Zodra de batch verder is dan "Gepland" verdwijnt de knop, zodat eenmaal geboekte ingrediënten of metingen niet per ongeluk worden overschreven.

### Files
- `src/types/index.ts` — `Batch.recept_id?: string` toegevoegd.
- `src/pages/ReceptenPage.tsx` — `recept_id` doorgegeven aan `setPreNieuwBatch`.
- `src/pages/BatchesPage.tsx` — `recepten`-prop, `syncReceptToBatch`-handler en "Sync recept"-knop in zowel desktop- als mobiele headerbalk.
- `src/App.tsx` — `recepten` doorgegeven aan `BatchesPage`.
- `src/i18n/{nl,en,de,fr,es}.json` — 5 nieuwe vertalingen (`batch_sync_recept*`).
- `config.yaml`, `CHANGELOG.md` — versie 1.9.59 → 1.9.60.

---

## [1.9.59] — 2026-05-13

### Fixed — Dashboard-tegel "Voorraad beschikbaar" leidt nu naar AGP

De `StatCard` "Voorraad beschikbaar" op het dashboard riep `setPage('voorraad')` aan, maar die routesleutel bestaat niet in `App.tsx`. Daardoor gebeurde er niets bij klikken. De waarde wordt berekend uit `voorraadPerLocatie`, dezelfde bron die de AGP-pagina gebruikt om bier­voorraad per locatie te tonen, dus de tegel verwijst nu naar `'agp'`.

### Files
- `src/pages/DashboardPage.tsx` — `onClick` van `lbl_stock_available` zet pagina op `'agp'` in plaats van een niet-bestaande `'voorraad'`.
- `config.yaml` — versie bump 1.9.58 → 1.9.59.

---

## [1.9.58] — 2026-05-13

### Fixed — Productkostprijs/liter komt nu overeen met het kostprijsoverzicht op de Batch-pagina

De kostprijs/liter op de Producten-pagina liet alleen ingrediënten en utility-kosten zien, gedeeld door `liter_vergist`. Op de Batch-pagina wordt voor verpakte/gesloten batches een uitgebreider kostprijsoverzicht getoond dat naast brouwkosten ook verpakkingskosten en accijns meeneemt, gedeeld door de werkelijk afgevulde liters uit `afvullingen`. Daardoor week de productkostprijs structureel af.

`berekenProductKostprijs` is uitgebreid met `afvullingen`, `verpakkingen`, `onderdelen` en `accijns`, en past nu exact dezelfde logica toe als het batch-overzicht: per batch worden brouwoverhead, ingrediënten, verpakkingskosten per type (incl. onderdelen-fallback) en accijns (werkelijk geboekt of voorcalc-snapshot) opgeteld en gedeeld door de som van afgevulde liters. Batches zonder afvullingen tellen niet mee, anders zou hun volume nul zijn en zou alleen hun kostpost de uitkomst vertekenen. `ProductenPage.productStats` gebruikt nu deze gedeelde util.

### Files
- `src/utils/calculations.ts` — `berekenProductKostprijs` rekent inclusief verpakking + accijns op basis van afgevulde liters.
- `src/pages/ProductenPage.tsx` — `productStats` gebruikt `berekenProductKostprijs`; ontvangt `onderdelen` als prop.
- `src/App.tsx` — `onderdelen`-prop doorgegeven aan `ProductenPage`.
- `config.yaml` — versie bump 1.9.57 → 1.9.58.

---

## [1.9.57] — 2026-05-13

### Added — Per verpakkingssoort instellen of voorraad naar WooCommerce wordt gepusht

Op de Producten-pagina staat bij elk artikel een nieuwe checkbox "Meenemen in WooCommerce-voorraadpush". Standaard staat die aan, bestaande artikelen behouden hun huidige gedrag (ontbrekend `wc_push` wordt als ingeschakeld behandeld). Zet hem uit voor verpakkingen die je niet in je webshop verkoopt (bijv. losse 30L-fusten voor horeca), dan slaat de WooCommerce-push die SKU over. Naast de verpakkingsnaam staat een klein WooCommerce-paars bolletje als visuele indicator; grijs-transparant betekent uitgeschakeld.

### Files
- `src/types/index.ts` — `ProductArtikel.wc_push?: boolean`.
- `src/pages/ProductenPage.tsx` — toggle in artikel-form, indicator in tabel, `wcPushAll` filtert `wc_push === false`.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe sleutels `lbl_artikel_wc_push`, `tip_artikel_wc_push`, `tip_artikel_wc_push_aan`, `tip_artikel_wc_push_uit`.
- `config.yaml` — versie bump 1.9.56 → 1.9.57.

---

## [1.9.56] — 2026-05-13

### Fixed — Productkostprijs en marge te laag/hoog door ontbrekende lot-fallback

Op de Producten-pagina werd de kostprijs per liter berekend door alleen het expliciete `kosten`-veld van elke batch-ingredient op te tellen. Wanneer de gebruiker bij het toewijzen van een lot geen handmatig bedrag invoerde, blijft `kosten` echter `null` en hoort de prijs uit `lot.prijs_per_eenheid × hoeveelheid` te komen — precies wat `ingKosten()` op de Batches-pagina al doet. Door die ontbrekende fallback kwamen ingrediënten zonder expliciete kosten als gratis uit de berekening, viel de productkostprijs te laag uit en zag de getoonde marge er onrealistisch hoog uit.

De fallback uit `BatchesPage.ingKosten()` is overgenomen in `productStats` en in de gedeelde util `berekenProductKostprijs` (waarvan de `lots`-parameter al bestond maar niet gebruikt werd).

### Files
- `src/pages/ProductenPage.tsx` — `productStats`-memo gebruikt nu de lot-prijs als fallback en heeft `lots` in zijn dependency-array.
- `src/utils/calculations.ts` — `berekenProductKostprijs` past dezelfde fallback toe; `_lots` → `lots`.
- `config.yaml` — versie bump 1.9.55 → 1.9.56.

---

## [1.9.55] — 2026-05-13

### Changed — Planning en tank-bezetting samengevoegd tot één agenda

De Planning-pagina had drie aparte secties: maand-grid, lijstweergave en tank-bezetting. Die zijn vervangen door één tank-tijdlijn die als agenda werkt. Geplande batches zijn nu sleepbaar: horizontaal versleept de brouwdatum, verticaal naar een andere rij wijst een andere tank toe. Batches zonder tank verschijnen in een aparte rij "Zonder tank" bovenaan; sleep ze naar een tankrij om toe te wijzen. Tijdens het slepen toont een verticale lijn met datum-label de nieuwe positie. Klikken op een geplande balk selecteert hem voor de "Behoefte vs voorraad"-berekening (zoals voorheen in de maand-grid).

Lopende batches (Vergisten/Conditioneren) staan informatief in de tijdlijn maar zijn niet sleep- of klikbaar.

### Files
- `src/pages/PlanningPage.tsx` — maand-grid en lijstweergave verwijderd; één agenda-sectie met HTML5 drag-and-drop op de tank-tijdlijn (incl. "Zonder tank"-rij en drop-preview).
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe sleutels `plan_agenda_help`, `plan_agenda_sleep_tip`.
- `config.yaml` — versie bump 1.9.54 → 1.9.55.

---

## [1.9.54] — 2026-05-13

### Fixed — Geplande brouwsels op dashboard toonden liters als bedrag

De agenda-widget op het dashboard formatteerde `liter_vergist` met `fmt()`, die het euroteken én twee decimalen forceert. Een batch van 20 L verscheen daardoor als `€20,00 L` (en bij 1 L als `€1,00 L`), wat overkwam als een kostprijs van een euro per liter. De waarde wordt nu via `fmtQty()` getoond — gewoon `20 L` zonder euroteken.

### Files
- `src/pages/DashboardPage.tsx` — agenda-widget gebruikt `fmtQty(b.liter_vergist)` in plaats van `fmt(b.liter_vergist)`.
- `config.yaml` — versie bump 1.9.53 → 1.9.54.

---

## [1.9.53] — 2026-05-11

### Changed — Coldcrash streept warmere vergistingsstappen af

Als de brouwer op **Cold-crash** klikt, springen alle vergistingsprofiel-stappen met een temperatuur hoger dan de cold-crash target nu automatisch naar de status "afgerond" (line-through). De `vergisting_stap_idx` wordt verplaatst naar de eerste stap die op of onder het target ligt — typisch de cold-crash-stap zelf, of de laatste stap als er geen lagere temp in het profiel staat.

De doel-stap wordt nooit teruggedraaid: als de batch al verder was dan de berekende sprong, blijft de huidige positie staan.

### Files
- `src/pages/DashboardPage.tsx` — `startColdCrash` zoekt de eerste stap met `temp ≤ target` en update `vergisting_stap_idx` + `vergisting_stap_start` in dezelfde batch-patch; audit-omschrijving vermeldt de stapsprong.
- `config.yaml` — versie bump 1.9.52 → 1.9.53.

---

## [1.9.52] — 2026-05-11

### Fixed — Status-pill en actieknop overlapten tanknaam

Op smalle tank-cards (288 px) viel de combinatie `[pill] [Naar Schoon/Ontsmet]` rechts naast de tanknaam over de naam heen. Pill en knop staan nu verticaal gestapeld in een kolom rechtsboven, pill bovenaan met `whitespace-nowrap` zodat hij niet breekt, actieknop daaronder.

### Files
- `src/pages/DashboardPage.tsx` — top-row gewijzigd naar `flex-col items-end` voor de status-kolom.
- `config.yaml` — versie bump 1.9.51 → 1.9.52.

---

## [1.9.51] — 2026-05-11

### Fixed — Lege tank toonde nog "In gebruik" na Verpakt-overgang

`anyBatch` op het dashboard filterde tot nu toe op `status !== 'Gesloten'`, waardoor een batch met status `Verpakt` (of `Gepland`) de tank visueel nog steeds als "In gebruik" markeerde — terwijl de tank fysiek leeg is en de auto-Vuil trigger al gevuurd had. De filter gebruikt nu `TANK_STATUSSEN` uit `calculations.ts` (`Brouwen` / `Vergisten` / `Conditioneren`), wat overeenkomt met de logica van de auto-Vuil trigger. Een Verpakt/Gesloten batch laat `batch.tank` nog als historische referentie staan, maar telt niet meer mee voor de "In gebruik"-pill.

### Files
- `src/pages/DashboardPage.tsx` — `anyBatch` filtert op `TANK_STATUSSEN`; import uitgebreid.
- `config.yaml` — versie bump 1.9.50 → 1.9.51.

---

## [1.9.50] — 2026-05-11

### Changed — Tank-cyclus en dashboard-layout

`In gebruik` valt nu samen met de hygiënecyclus, zodat elke tank op het dashboard precies één status-pill heeft i.p.v. twee badges naast elkaar:

- Volgorde: **In gebruik → Vuil → Schoon → Ontsmet → In gebruik**. "In gebruik" is een afgeleide status (computed) zodra er een actieve batch in de tank zit; zodra die de tank verlaat valt de tank terug op `Vuil` (auto-trigger).
- Top-right van elke tank-card toont één pill (amber/rood/blauw/groen) met direct ernaast de actieknop voor de volgende stap (`Naar Schoon` bij Vuil, `Naar Ontsmet` bij Schoon). Bij `Ontsmet` en `In gebruik` is er geen knop — er valt niets te doen.
- De batch-status (Vergisten/Conditioneren) is verplaatst naar het batch-info-blokje onder de tank-naam, weg uit de drukke header-rij.
- De "Markeer Vuil"-actie voor herreiniging is een onopvallende ghost-link onderaan de card, alleen zichtbaar bij Schoon/Ontsmet.
- Voor lege tanks toont het lege-staat-label nu ook de datum sinds wanneer de tank leeg/op die status staat.

### Files
- `src/pages/DashboardPage.tsx` — top-row vereenvoudigd, hygiëne en batch-status samengevoegd in één cyclus, dead code (`statusBadgeCls`) verwijderd.
- `config.yaml` — versie bump 1.9.49 → 1.9.50.

---

## [1.9.49] — 2026-05-11

### Changed — Tankhygiëne verhuist naar het dashboard

De aparte Tanks-pagina verviel; alle reinigingsstatus + acties zijn nu geïntegreerd in de bestaande tank-cards op het dashboard.

- Elke tank-card toont een `Hygiëne`-rij met statusbadge (Vuil/Schoon/Ontsmet) en de datum sinds wanneer.
- Wanneer een tank in gebruik is door een batch verschijnt een amberkleurige `In gebruik`-badge naast de status-pill; de reinigingsknoppen zijn dan verborgen.
- Voor lege tanks zijn de stapsgewijze actieknoppen direct beschikbaar op de card (`Naar Schoon` → `Naar Ontsmet`, plus `Markeer Vuil` voor herreiniging). De modal voor uitvoerder/middel/CIP/opmerking opent vanaf de card.
- De Tanks-navigatie-entry onder Brouwerij is verwijderd. De HACCP-audittrail blijft raadpleegbaar onder HACCP → Tankreiniging.

### Files
- `src/pages/DashboardPage.tsx` — tank-card uitgebreid met hygiëne-rij, `In gebruik`-badge en reinigingsmodal; nieuwe props `tankStatussen` / `setTankStatussen` / `tankLog` / `setTankLog`.
- `src/pages/TanksPage.tsx` — verwijderd.
- `src/App.tsx` — `TanksPage`-import, nav-entry en render-blok verwijderd; dashboard krijgt tank-status props.
- `src/i18n/{nl,en,de,fr,es}.json` — sleutels `tanks_hygiene` en `tanks_in_gebruik` toegevoegd.
- `config.yaml` — versie bump 1.9.48 → 1.9.49.

---

## [1.9.48] — 2026-05-11

### Added — Tankreinigingsstatus + HACCP-logging

Iedere tank krijgt nu een reinigingsstatus (`Vuil` → `Schoon` → `Ontsmet`) die de HACCP-flow tussen twee batches afdwingt:

- Zodra een batch een tank verlaat (overpompen naar bright tank, status naar `Verpakt`/`Gesloten`, of tankwijziging via formulier/verplaatsmodal) gaat de oude tank automatisch op `Vuil`. De auto-trigger is idempotent — herhaaldelijke statuswijzigingen produceren slechts één log-entry.
- De brouwer schakelt handmatig naar `Schoon` en daarna naar `Ontsmet` via een nieuwe **Tanks**-pagina onder Brouwerij. Elke stap vraagt om uitvoerder, schoonmaakmiddel, CIP/handmatig en opmerking — opgeslagen in een onuitwisbare HACCP-log.
- Een batch kan alleen aan een tank toegewezen worden die status `Ontsmet` heeft. Zowel het nieuwe-batch-formulier als de verplaatsmodal disablen niet-ontsmette tanks; `saveBatch` en `handleMoveTank` blokkeren extra met `err_tank_not_sanitized`.
- HACCP-pagina krijgt een tab **Tankreiniging** met de volledige (read-only) log: tank-filter, statusfilter, datumbereik en vrije tekstzoek.
- Bestaande tanks krijgen via een eenmalige migratie (`tank_status_migratie_v1`) default status `Ontsmet` zodat huidige workflows niet breken.

### Files
- `src/types/index.ts` — `TankReinigingStatus`, `TankStatusEntry`, `TankStatusMap`, `TankReinigingLog` toegevoegd.
- `src/utils/constants.ts` — `TANK_REINIGING_STATUSSEN`, `TANK_REINIGING_KLEUR`, `TANK_REINIGING_LABEL_KEY`.
- `src/utils/calculations.ts` — `markTankVuilBijVertrek` helper (idempotent, forceert `Vuil` ongeacht oude status).
- `src/utils/excel.ts` — backup-sheets `TankStatussen` (object plat geslagen) + `TankReinigingLog`.
- `src/App.tsx` — nieuwe `useStore`-keys, migratie-effect, nav-entry `tanks`, render-blok, doImport-handlers.
- `src/pages/TanksPage.tsx` *(nieuw)* — statusoverzicht per soort + modal + per-tank log.
- `src/pages/HACCPPage.tsx` — tab `tankreiniging` + `TankReinigingTab` (raadpleegbare audittrail).
- `src/pages/BatchesPage.tsx` — guards, disabled-filters in beide tank-dropdowns, auto-Vuil triggers bij tankwijziging en batch-statusovergang naar `Verpakt`/`Gesloten`.
- `src/i18n/{nl,en,de,fr,es}.json` — alle nieuwe sleutels in 5 talen.
- `config.yaml` — versie bump 1.9.47 → 1.9.48.

---

## [1.9.47] — 2026-05-09

### Fixed — Dashboard: beschikbare voorraad en THT-alerts kloppen weer

De stat-kaart "Voorraad beschikbaar" en de THT-waarschuwingen op het dashboard rekenden op `uitleveringen.aantal − uitleveringen.verkocht_stuks`. Sinds `verkocht_stuks` bij het aanmaken van een uitlevering automatisch gelijk wordt gezet aan `aantal` (`BestellingenPage.tsx:515`) was het verschil voor nieuwe data altijd 0 — de teller kwam structureel te laag uit en de THT-alerts pakten alleen oude (niet-WC-gemigreerde) records.

De berekening gebruikt nu dezelfde bron als de AGP-, Bestellingen- en Producten-pagina's: `voorraadPerLocatie(afv, locaties, uit, verplaatsingen, afboekingen)` per afvulling, gesommeerd over alle locaties. De THT-waarschuwingen zijn eveneens omgezet naar afvullingen (de bron van waarheid voor THT en resterende voorraad), zodat alleen bier dat fysiek nog op voorraad staat een waarschuwing genereert.

### Files
- `src/pages/DashboardPage.tsx` — `voorraadPerLocatie` import toegevoegd; `beschVoorraad`, `uitMetTht`, `uitVerlopen` en `uitBinnen30` afgeleid van afvullingen i.p.v. uitleveringen; `VoorraadRow` accepteert nu `{afv, beschik}` met de werkelijk resterende voorraad.
- `config.yaml` — versie bump 1.9.46 → 1.9.47.

---

## [1.9.46] — 2026-05-09

### Fixed/Added — AGP-Mutaties: alle verplaatsingen zichtbaar + verwijderbaar

De Mutaties-tabel op de AGP-pagina toonde alleen de 20 meest recente verplaatsingen (`recenteMutaties.slice(0, 20)`). Bij meer dan 20 verplaatsingen verdween een ouder record uit het zicht — terwijl `voorraadPerLocatie` het record nog wél meetelt. Effect: een afvulling kon "buiten AGP" staan zonder dat er een zichtbare mutatie voor te vinden was.

De slice is verwijderd: alle verplaatsingen zijn nu zichtbaar, gesorteerd op datum (nieuwste eerst), met een zoekveld erboven dat filtert op batchnaam, batchnummer, verpakking, locatie en datum. De badge-info naast de header toont voortaan het werkelijke aantal records (niet de gefilterde count).

Tegelijkertijd is een verwijder-knop per regel toegevoegd, zodat een foutieve verplaatsing direct kan worden teruggedraaid:

- Voert een bevestigingsdialoog uit met een duidelijke beschrijving (aantal, van, naar) en — indien van toepassing — het accijnsbedrag dat wordt teruggedraaid.
- Verwijdert het verplaatsings-record uit `verplaatsingen`.
- Verwijdert het gekoppelde accijnsrecord (`accijns_record_id`) als de verplaatsing AGP→buiten was. Hierdoor keert de voorraad terug onder schorsing op AGP.
- Blokkeert verwijdering als het gekoppelde accijnsrecord al `betaald: true` is — in dat geval moet eerst de betaling worden ontkoppeld.
- Logt de actie in de audit-log.

### Files
- `src/pages/AgpPage.tsx` — `.slice(0, 20)` verwijderd; `mutZoek`-state + `SearchInput`; nieuwe `deleteVerplaats`-handler met betaald-blokkade en automatische accijns-teruggave; extra kolom met verwijder-knop in de Mutaties-tabel.
- `src/i18n/{nl,en,de,fr,es}.json` — 5 nieuwe sleutels: `agp_zoek_mutaties`, `agp_zoek_geen_resultaten`, `agp_verplaats_delete_confirm`, `agp_verplaats_delete_confirm_acc`, `agp_err_verplaats_acc_betaald`.
- `config.yaml` — versie bump 1.9.45 → 1.9.46.

---

## [1.9.45] — 2026-05-09

### Fixed — Datum-stempels rond middernacht en AGP-gemiddelden in CET/CEST

In de hele app werd "vandaag" en het einde van een datum-iteratie afgeleid uit
`new Date().toISOString().slice(0,10)`. Die geeft de **UTC-dag** terug, niet de
lokale kalenderdag. Voor een brouwerij in Nederland/België (CET = UTC+1, CEST =
UTC+2) leverde dat twee concrete fouten op:

1. **Records gestempeld met de verkeerde datum.** Tussen lokaal middernacht en
   01:00 (winter) of 02:00 (zomer) staat de UTC-klok nog op de vorige dag. Een
   afboeking, gistingsmeting, herinnering, factuur-betaaldatum, etc. die op
   16 januari 00:30 lokaal werd ingevoerd, kreeg `datum: "2024-01-15"` in plaats
   van `2024-01-16`. Dit verstoorde latere periode-filters (BTW-aangifte, accijns,
   statiegeld, omzet per kwartaal).
2. **`gemAgpInPeriode` itereerde over de verkeerde dagen.** De helper bouwde
   `cur` op met lokale dag-componenten en haalde er vervolgens `toISOString()`
   uit — een dubbele conversie die in CET één dag terug schuift. Een gemiddelde
   over "1–31 januari" werd dus berekend over "31 december – 30 januari". Dat
   raakte de Vorige maand / Dit jaar / Vorig jaar AGP-gemiddelden op de AGP-pagina.

Daarnaast was `firstOfYear` op de Boekhoudingspagina via dezelfde dubbele
conversie verkeerd: `new Date(now.getFullYear(), 0, 1).toISOString().slice(0,10)`
gaf in CET "31 december van vorig jaar" terug, waardoor het standaard
datumbereik van de boekhoudingsfilter een dag te vroeg begon.

### Aanpak

Centraal in `src/utils/format.ts` is een nieuwe helper `ymd(d)` toegevoegd die
een Date naar `YYYY-MM-DD` formatteert volgens de **lokale** tijdzone via
`getFullYear()`/`getMonth()`/`getDate()`, zonder UTC-tussenstap. `tod()`
gebruikt deze helper en is nu lokaal-correct. De UTC-patronen in `App.tsx`,
de boekhouding-, dashboard-, statiegeld-, voorraadverloop-, producten- en
instellingenpagina's zijn vervangen door `tod()` / `ymd(d)`. De backupfile-naam
in `excel.ts` is bewust UTC gelaten (filename-consistentie tussen tijdzones).

### Files
- `src/utils/format.ts` — `ymd(d)` helper toegevoegd; `tod()` gebruikt nu lokale dag-componenten.
- `src/utils/calculations.ts` — `gemAgpInPeriode` gebruikt `ymd(cur)` i.p.v. `cur.toISOString().slice(0,10)`; import van `ymd` toegevoegd.
- `src/pages/BoekhoudingPage.tsx` — `firstOfYear`, `dateTo`, `rapportVan`, `rapportTot`, `factuurDatum` en alle `vandaag`/`today`/`betaald_datum` stempels via `tod()`/`ymd()`; import uitgebreid.
- `src/pages/DashboardPage.tsx` — `gist_meting.datum` en `haccp_log.datum` via `tod()`; import uitgebreid.
- `src/pages/StatiegeldPage.tsx` — periodestatus-vergelijking en factuurdatum via `tod()`; import uitgebreid.
- `src/pages/VoorraadverloopPage.tsx` — `today`-filter via `tod()`; import toegevoegd.
- `src/pages/ProductenPage.tsx` — alle afboeking- en log-datumstempels (3×) via `tod()`.
- `src/pages/InstellingenPage.tsx` — voorbeeld-factuurdatum via `tod()`; import uitgebreid.
- `src/App.tsx` — uitlevering-migratie datum-fallback via `tod()`.
- `config.yaml` — versie bump 1.9.44 → 1.9.45.

---

## [1.9.44] — 2026-05-09

### Fixed — Ontbrekende vertalingen en hardcoded UI-strings opgeschoond

Een controle van de hele app legde vier ontbrekende i18n-sleutels en een reeks
hardcoded Nederlandse strings bloot die de meertalige UI doorbraken. Drie
sleutels (`excise_release_date`, `lbl_betaald`, `err_cannot_delete_has_releases`)
waren in **geen enkele** taal gedefinieerd, waardoor accijns-tabelheaders, de
Boekhouding-klantentabel en een verwijdermelding op afvullingen de ruwe sleutel
toonden in plaats van een label. Daarnaast bestond `order_mark_shipped` alleen
in NL en viel terug op Nederlands voor EN/DE/FR/ES.

Tegelijk zaten er nog negen hardcoded gebruikersgerichte strings in de code (4
`alert(...)`-meldingen, 1 `throw new Error`, 3 `title`-tooltips en 1
`placeholder`), die in strijd zijn met de i18n-regel uit `CLAUDE.md` ("NOOIT
hardcoded gebruikersgerichte tekst"). Alle nieuwe sleutels zijn toegevoegd in
nl/en/de/fr/es; alle 5 taalbestanden hebben nu exact 1.812 sleutels.

### Files
- `src/i18n/{nl,en,de,fr,es}.json` — 10 nieuwe sleutels toegevoegd in alle 5 talen, plus `order_mark_shipped` aangevuld in EN/DE/FR/ES.
- `src/pages/BatchesPage.tsx` — `err_cannot_delete_has_releases` → `err_cannot_delete_filling` (bestaande sleutel hergebruikt).
- `src/pages/AccijnsPage.tsx` — alert vervangen door `t('excise_reviewer_required')`.
- `src/pages/BestellingenPage.tsx` — alert + tooltip via `t('err_no_invoice_for_order')` resp. `t('tooltip_logistical_status')`.
- `src/pages/IngredientenPage.tsx` — alert via `t('err_cannot_delete_active_lots')`; placeholder `"— kies type —"` → `t('packaging_choose_type')`.
- `src/pages/ProductenPage.tsx` — tooltip via `t('tooltip_status_per_douane')`.
- `src/pages/BoekhoudingPage.tsx` — tooltip via `t('tooltip_expired_invoices')`.
- `src/components/InkoopFactuurModal.tsx` — `throw new Error(...)` via `t('err_no_json_in_claude_response')`.
- `src/utils/excel.ts` — `t`-import toegevoegd; export-fout via `t('err_export_failed')` met `{msg}`-substitutie.
- `config.yaml` — versie bump 1.9.43 → 1.9.44.

---

## [1.9.43] — 2026-05-09

### Fixed — Phantom voorraad per locatie bij inconsistente verplaatsingen

Op de Productenpagina kon de voorraad-per-locatie groter zijn dan het aantal afgevulde stuks. Voorbeeld uit het veld: 1× Poly Fust 20 afgevuld, "Beschikbaar: 1×", maar de locatie-badge toonde "Bijkeuken: 2×". Oorzaak zat in `voorraadPerLocatie` (`src/utils/calculations.ts`): elke verplaatsing/uitlevering/afboeking werd ongecapt op de bestemming opgeteld, waarna de bron-locatie met een eventuele negatieve waarde naar 0 werd geclampt. Een verplaatsing van 2× terwijl er maar 1× op de bron stond (bv. door een data-inconsistentie of een afvulling die later naar beneden is bijgesteld), resulteerde dan in 0 op AGP + 2 op Bijkeuken — phantom voorraad.

Elke beweging wordt nu gecapt op werkelijk beschikbare bron-voorraad: een verplaatsing kan nooit meer verzetten dan er op dat moment op de bron staat. De som over alle locaties is daarmee altijd ≤ `afgevuld − uitgeleverd − afgeboekt`, en de badge ‘Bijkeuken: 2×’ verandert in het werkelijke aantal (1× in dit geval). De `voorraadPerLocatieRaw`-variant blijft ongewijzigd, zodat de S-5-signalering voor negatieve voorraad ruwe waarden blijft tonen voor diagnostiek.

### Files
- `src/utils/calculations.ts` — `voorraadPerLocatie`: verplaatsingen, uitleveringen en afboekingen worden gecapt op `Math.min(aantal, max(0, result[bron]))`. `voorraadPerLocatieRaw` blijft gelijk.
- `config.yaml` — versie bump 1.9.42 → 1.9.43.

---

## [1.9.42] — 2026-05-09

### Added — Toon ABV waarmee de accijns is berekend in batch-kostprijs

In het kostprijsoverzicht van een batch staat nu achter elke accijnsregel het ABV-percentage waarmee de accijns is gerekend (bv. *"Accijns · 5,5% ABV (voorcalc.)"*). Bron:

- Voor werkelijke accijns: `abv` op het accijnsrecord (door de uitleverflow gezet).
- Voor voorcalc-fallback: `voorcalc_tarief_snapshot.abv` op de afvulling, bevroren bij afvullen.

Zo kan de brouwer in één oogopslag controleren of de berekening klopt — bijvoorbeeld of de gebruikte ABV daadwerkelijk de gemeten ABV is en niet de receptschatting (zie ook de waarschuwing toegevoegd in 1.9.41).

Het ABV wordt zowel per verpakkingstype als in de eindregel "Totaal accijns" getoond. Als er meerdere verschillende ABV-waarden in de bron zitten (zou eigenlijk niet voorkomen binnen één batch) wordt het ABV-suffix bewust weggelaten om misleiding te voorkomen.

### Files
- `src/pages/BatchesPage.tsx` — `typeData`-loop bepaalt `abvUsed` uit `accRows[].abv` (werkelijk) of `rows[].voorcalc_tarief_snapshot.abv` (voorcalc); `somAbvUsed` voor het eindtotaal werkt alleen als alle types dezelfde ABV gebruiken. Toegevoegd aan zowel de per-type accijnsregel als de totaal-regel.
- `config.yaml` — versie bump 1.9.41 → 1.9.42.

---

## [1.9.41] — 2026-05-09

### Added — Waarschuwing bij afvullen als batch-ABV nog de receptschatting kan zijn

De voorcalculatie-accijns wordt op het moment van afvullen bevroren op de afvulling. Die berekening leest `batch.ABV` direct — er wordt niet zelf uit OG/FG herrekend en de schatting uit het recept (`b.measuredAbv || b.estimatedAbv` bij Brewfather-import) wordt niet onderscheiden van een echte meting. Als de brouwer vergeet de gemeten ABV in te vullen, wordt het voorcalc-bedrag dus berekend met de receptschatting en blijft dat bedrag onherroepelijk op de afvulling staan.

`doAfvullen` controleert nu vóór afvullen:

1. **`batch.ABV` ontbreekt of is 0** — confirm-dialoog: "Geen ABV ingevuld op deze batch. De voorcalculatie van de accijns valt terug op het basistarief (€/hL zonder ABV-component) en wordt zo vastgelegd op de afvulling. Wil je toch afvullen?"
2. **`batch.ABV` is wél gezet, maar er is géén FG ingevuld én géén `gist_metingen`-record met `sg`-waarde** — confirm-dialoog: "Er is geen FG-meting of eind-SG ingevuld op deze batch. De ABV ({abv}%) op de batch komt vermoedelijk nog uit het recept (schatting), niet uit een werkelijke meting. Dit beïnvloedt de voorcalculatie-accijns die op de afvulling wordt bevroren. Wil je toch afvullen?"

Beide dialogen zijn niet-blokkerend: de brouwer kan bewust doorgaan (bv. als er andere bewijsstukken zijn).

### Files
- `src/pages/BatchesPage.tsx` — `doAfvullen` toetst `selB.ABV` en de aanwezigheid van een FG / SG-meting (via `gistMetingen`) vóór de voorcalc-snapshot wordt vastgelegd; toont confirms met de bestaande i18n-helpers.
- `src/i18n/{nl,en,de,fr,es}.json` — 2 nieuwe sleutels: `warn_afvullen_no_abv`, `warn_afvullen_abv_estimate`.
- `config.yaml` — versie bump 1.9.40 → 1.9.41.

---

## [1.9.40] — 2026-05-09

### Fixed/Changed — Accijns op €0 in batch-kostprijs + duidelijke "excl. BTW"-vermelding

Twee problemen in het kostprijsoverzicht van een batch:

1. **Accijns stond op €0 zolang er nog niets was uitgeleverd.** De berekening telde alleen daadwerkelijk geboekte accijnsregels op (uit uitslagen/orders). Een net afgevulde batch heeft die nog niet, dus de regel bleef leeg — terwijl op elke afvulling al een voorcalculatie-snapshot (`voorcalc_accijns_totaal`) staat. De kostprijs valt nu terug op die voorcalc als er nog geen werkelijke accijns is geboekt; de regel krijgt het label `(voorcalc.)` zodat zichtbaar is dat het om de potentiële accijnsschuld onder schorsing gaat. Zodra de batch wordt uitgeleverd en de werkelijke accijns geboekt is, schakelt het overzicht automatisch over op de werkelijke bedragen.

2. **Niet duidelijk dat alle bedragen excl. BTW zijn.** Het info-label rechtsboven was klein en makkelijk te missen. Direct onder de header staat nu een opvallende amber hint-strook: "**EXCL. BTW** — Alle bedragen zijn exclusief BTW. BTW op grondstoffen, verpakking en overhead is aftrekbaar als voorbelasting."

### Files
- `src/pages/BatchesPage.tsx` — `typeData`-loop berekent nu `totAccActueel` (uit `batchAcc`) en `totAccVoorcalc` (uit `rows.voorcalc_accijns_totaal`); `totAcc` neemt de actuele waarde, anders de voorcalc, met flag `accIsVoorcalc`. `somAcc` somt nu `typeData.totAcc` op (zodat fallback ook in het eindtotaal meeloopt). UI: amber hint-strook "excl. BTW" onder de SectionHeader, en `(voorcalc.)`-label achter de accijnsregels wanneer fallback actief is.
- `src/i18n/{nl,en,de,fr,es}.json` — 2 nieuwe sleutels: `lbl_voorcalc`, `batch_costs_excl_vat_hint`.
- `config.yaml` — versie bump 1.9.39 → 1.9.40.

---

## [1.9.39] — 2026-05-09

### Fixed — Verpakkingskosten in batch-kostprijsoverzicht (onderdelen-verpakkingen)

In het kostprijsoverzicht van een batch (status Verpakt/Gesloten) werd "Verpakkingskosten" altijd op 0 / "Niet opgegeven" gezet wanneer de verpakking is opgebouwd uit onderdelen (bv. krat = 1× kratbodem + 24× kroonkurk + 24× etiket). De berekening keek alleen naar de oude directe velden `kosten_verpakking`/`kosten_afsluiting`/`kosten_label` en negeerde de samengestelde onderdelen. Het overzicht in `IngredientenPage` deed dit al wel correct via `vpKosten`, dus de bedragen klopten daar — alleen de batch-kostprijs niet.

Vanaf nu sommeert de batch-kostprijs voor onderdelen-verpakkingen `onderdeel.kosten_per_stuk × onderdeel.aantal`, en valt pas terug op de legacy velden als de verpakking geen onderdelen heeft. Het totaal verschijnt zowel per verpakkings­type als in de eindregel "Totaal verpakkingskosten".

### Files
- `src/pages/BatchesPage.tsx` — `kPerStuk` in het kostprijsoverzicht berekent nu eerst via `vp.onderdelen` (met lookup in `onderdelen` voor `kosten_per_stuk`); fallback op `kosten_verpakking + kosten_afsluiting + kosten_label`. Spiegelt de logica van `vpKosten` in `IngredientenPage.tsx`.
- `config.yaml` — versie bump 1.9.38 → 1.9.39.

---

## [1.9.38] — 2026-05-09

### Added — Intracommunautaire BTW-compliance op inkoopfacturen (rubriek 4a/4b)

Wanneer je inkoopt bij een Belgische (of andere EU-)leverancier rekent die geen BTW (BTW-verlegd binnen de EU). De afnemer moet die BTW echter zelf berekenen en aangeven in **rubriek 4b** (verschuldigd) én tegelijk aftrekken in **rubriek 5b** (voorbelasting). Per saldo €0, maar wettelijk verplicht te rapporteren. Voor invoer van buiten de EU geldt hetzelfde via **rubriek 4a**.

De inkoopfactuur-modal heeft nu een **"BTW-soort van factuur"**-keuze:

- **Binnenlands (NL)** — leverancier rekent BTW (huidige gedrag, default)
- **Intracommunautaire verwerving (EU)** — BTW verlegd, automatisch in rubriek 4b/5b
- **Invoer van buiten EU** — BTW verlegd, automatisch in rubriek 4a/5b

Bij verlegde facturen factureert de leverancier €0 BTW. De app slaat het regel-tarief (21%/9%) wel op — dat is de rate die de afnemer over de netto-grondslag zelf berekent voor de aangifte. In het BTW-aangiftepaneel zijn twee nieuwe kaarten toegevoegd (rubriek 4a en 4b) en de rubriek 5b-totaal telt de zelfberekende verlegde BTW automatisch op bij de binnenlandse voorbelasting.

### Files
- `src/types/index.ts` — `FactuurRegel.btw_soort?: 'binnenlands' | 'intracom_eu' | 'import_niet_eu'` + `btw_bedrag?` toegevoegd. Backwards compatible: regels zonder `btw_soort` worden behandeld als `binnenlands`.
- `src/components/InkoopFactuurModal.tsx` — `btwSoort`-state + dropdown bovenin het factuurpaneel; pre-select op basis van bestaande regels bij bewerken; verlegd-hintbox; `totaalBtw`/`btwTarieven`-totals worden 0 bij verlegde facturen; `btw_soort` propageert via `factuurForm` naar de save-handlers.
- `src/pages/BoekhoudingPage.tsx` — `saveVrijeFactuur`, `updateFactuur` en `saveBoekingFactuur` zetten `btw_soort` op elke regel en `btw_bedrag = 0` bij verlegd. Nieuwe memo `verlegdAangifte` aggregeert netto+verschuldigde BTW per soort over de geselecteerde periode/jaar. `btwPerTariefAangifte` filtert nu alleen binnenlandse regels (verlegde regels gaan naar 4a/4b). Twee nieuwe rubriekkaarten (4a + 4b) in het BTW-hulppaneel; rubriek 5b-totaal includeert nu zowel binnenlandse voorbelasting als verlegde BTW uit 4a+4b.
- `src/pages/IngredientenPage.tsx` — `saveOntvangst` propageert `btw_soort` naar elke regel en zet `btw_bedrag = 0` bij verlegde facturen.
- `src/i18n/{nl,en,de,fr,es}.json` — 11 nieuwe sleutels: `lbl_rubriek_4a`/`_hint`, `lbl_rubriek_4b`/`_hint`, `lbl_btw_soort`, `lbl_btw_soort_binnenlands`/`_intracom_eu`/`_import_niet_eu`, `hint_btw_verlegd_intracom`/`_import`.
- `config.yaml` — versie bump 1.9.37 → 1.9.38.

---

## [1.9.37] — 2026-05-06

### Changed — Carbonisatie-richtlijn op basis van BKG Biertypen v2.4 (2021)

De CO₂-richtlijntabel is volledig hergeijkt op de officiële Nederlandse stijlgids van het Bierkeurmeestersgilde (`BKG Biertypen v2.4 — juli 2021`, 69 typen). Voor elke stijl wordt nu het door BKG opgegeven koolzuurgehalte in **g/L** omgerekend naar vols via de bestaande constante `CO2_G_PER_L_PER_VOL` (1 vol ≈ 1.9632 g/L). Dat geeft o.a.:

- Berliner Weisse: 5,0–6,5 g/L → 2,5–3,3 vols
- Tripel: 5,5–7,0 g/L → 2,8–3,6 vols
- Russian Imperial Stout: 3,2–4,5 g/L → 1,6–2,3 vols
- Saison: 6,5–8,0 g/L → 3,3–4,1 vols
- Brut (Méthode Champenoise): 8,0–10,0 g/L → 4,1–5,1 vols

De stijl-keuze in de carbonisatie-sectie toont nu **alle 69 BKG-stijlen** verdeeld over de vier BKG-klassen (A-licht-licht, B-donker-licht, C-licht-zwaar, D-donker-zwaar) met de exacte stijlnamen uit de gids ("Pils(ener)", "Bo(c)kbier", "Sterke Vlaamse Bruine", "Bière de Garde (Ambreé)", enz.). De auto-detectie op `selB.stijl` werkt onveranderd via case-insensitive `includes`-match; sleutels zijn nu gesorteerd op aflopende lengte zodat specifieke namen ("russian imperial stout") altijd vóór generieke ("stout") matchen.

Voor freeform stijlen die niet exact in BKG voorkomen (bv. "IPA", "Stout", "Pale Ale") is een korte aliassen-tabel toegevoegd die naar het meest passende BKG-bereik wijst.

### Files
- `src/utils/calculations.ts` — `BkgKlasse`-type, `BkgStyle`-interface en `BKG_BEER_STYLES`-array (69 entries, 4 klassen, met g/L-bron) toegevoegd. `CARB_RANGES` en `CARB_STYLE_OPTIONS` afgeleid uit deze bron via `_gToVols`-helper. Korte aliassen via `BKG_ALIASES`.
- `src/pages/BatchesPage.tsx` — picker rendert nu de BKG-naam direct (`opt.label`) i.p.v. via i18n; `displayStijl` gebruikt de BKG-label-tekst in de hint zodat overrides als "Tripel" of "Russian Imperial Stout" leesbaar blijven.
- `src/i18n/{nl,en,de,fr,es}.json` — 9 oude `carb_style_grp_*`-sleutels plus ~50 obsolete `carb_style_opt_*`-sleutels verwijderd; vervangen door 4 nieuwe `carb_style_grp_klasse_a/b/c/d`-sleutels met BKG-klassebeschrijving (kleur + OG-grens). Hint-strings vermelden `(BKG)` als bron bij gekozen preset.
- `config.yaml` — versie bump 1.9.36 → 1.9.37.

---

## [1.9.36] — 2026-05-06

### Changed — Carbonisatie-stijltabel uitgebreid van 17 naar ±70 stijlen

De CO₂-richtlijntabel matcht nu een veel bredere set BJCP-2021-stijlen, waaronder Belgian Blonde Ale, Belgian Strong Ale, Belgian Strong Dark Ale, Belgian Pale Ale, Bière de Garde, Helles, Dunkel, Doppelbock, Maibock, Eisbock, Schwarzbier, Märzen/Oktoberfest, Vienna Lager, Kölsch, Altbier, Rauchbier, NEIPA/Hazy IPA, Double/Imperial IPA, Black IPA, Session IPA, Belgian IPA, Amber/Red/Brown/Cream/Blonde Ale, Imperial Stout, Milk Stout, Oatmeal Stout, Bitter/ESB, Mild, Scotch Ale/Wee Heavy, Barleywine, Old Ale, Berliner Weisse, Gose, Lambic, Gueuze, Kriek, Wild Ale, Weizenbock en American Wheat. Generieke matches (`pils`, `lager`, `ipa`, `stout`, `bock`, `blonde`, `wheat`, …) staan nu **na** de specifieke varianten, zodat bv. "Imperial Russian Stout" eerst op `imperial stout` matcht voordat het naar `stout` zou vallen.

De handmatige stijl-kiezer onder het CO₂-veld toont de presets nu in 9 categorie-`<optgroup>`'s (Lager & Pils, Pale Ale & IPA, Amber/Red/Brown, Stout & Porter, English & Scottish, Belgian, Wheat & Witbier, Sour & Wild, Other) zodat de ±50 opties scanbaar blijven.

### Files
- `src/utils/calculations.ts` — `CARB_RANGES` herordend en uitgebreid (specifiek→generiek); `CARB_STYLE_OPTIONS` heeft nu een `groupKey`-veld per preset.
- `src/pages/BatchesPage.tsx` — de picker rendert `<optgroup>`'s op basis van de `groupKey`-volgorde uit `CARB_STYLE_OPTIONS`.
- `src/i18n/{nl,en,de,fr,es}.json` — 9 groep-sleutels (`carb_style_grp_*`) en ~40 nieuwe optie-sleutels (`carb_style_opt_*`) toegevoegd; bestaande sleutels (pils, lager, ipa, …) behouden.
- `config.yaml` — versie bump 1.9.35 → 1.9.36.

---

## [1.9.35] — 2026-05-06

### Added — Stijl-keuze voor CO₂-richtlijn als batch-stijl niet matcht

Wanneer de batch geen stijl heeft of de stijl niet voorkomt in de tabel met gangbare CO₂-bereiken, verschijnt onder de hint nu een dropdown waarmee de gebruiker handmatig een stijl-preset kan kiezen (Pils, Tripel, Stout, Witbier, …). Direct na keuze toont de hint de richtwaarde voor die stijl en wordt de placeholder van het "Doel CO₂"-veld bijgewerkt naar het midden van het bereik. De out-of-range ⚠-detectie werkt op de gekozen range. De override is lokaal voor de huidige batch en wordt automatisch gewist bij het wisselen van batch — `selB.stijl` wordt niet aangepast.

### Files
- `src/utils/calculations.ts` — `CARB_STYLE_OPTIONS` array (15 unieke presets) toegevoegd, met `value`-keys die matchen op `CARB_RANGES` en i18n `labelKey`-verwijzingen.
- `src/pages/BatchesPage.tsx` — `carbStyleOverride` state (lokaal, reset op batch-wissel via `useEffect([sel])`); `effectiveStijl` afgeleid en gebruikt voor `defaultCarbVols` + `carbRangeForStyle`; dropdown rendert alleen wanneer `selB.stijl` niet auto-matcht.
- `src/i18n/{nl,en,de,fr,es}.json` — 18 nieuwe sleutels: `carb_style_range_picked`, `carb_style_pick_placeholder`, `carb_style_pick_tooltip` + 15 `carb_style_opt_*`-labels.
- `config.yaml` — versie bump 1.9.34 → 1.9.35.

---

## [1.9.34] — 2026-05-06

### Added — Carbonisatie toont gangbaar CO₂-bereik per bierstijl

De carbonisatie-sectie op de batchpagina toont onder het "Doel CO₂ (vols)"-veld een hint met het gangbare CO₂-bereik voor de stijl van de batch. Zodra de gebruiker een waarde buiten dat bereik invult, kleurt de hint oranje met een ⚠-indicator. Wanneer de batch geen stijl heeft of de stijl niet matcht in de tabel, valt de hint terug op een algemeen ale/lager-bereik (2.3–2.7 vols) in lichtgrijs. Bron: BJCP-stijlgidsen + brouwersconsensus (Palmer "How To Brew").

De bestaande default-vols-placeholder werkt door op de nieuwe range: het midden van de range wordt als suggestie ingevuld, zodat de hint en de placeholder altijd consistent zijn.

### Files
- `src/utils/calculations.ts` — `CARB_RANGES` map (17 stijlen) + `carbRangeForStyle(stijl)` helper toegevoegd; `defaultCarbVols` derived uit het midden van de range zodat één bron-of-truth blijft.
- `src/pages/BatchesPage.tsx` — `carbRangeForStyle` import; hint-regel onder `carb_target_vols` met out-of-range-detectie (oranje ⚠ als de ingevulde waarde buiten min/max valt).
- `src/i18n/{nl,en,de,fr,es}.json` — twee nieuwe sleutels: `carb_style_range` (`Gangbaar voor {stijl}: {min}–{max} vols`) en `carb_style_range_unknown` (fallback-tekst zonder stijl).
- `config.yaml` — versie bump 1.9.33 → 1.9.34.

---

## [1.9.33] — 2026-05-05

### Added — Hop-lot-overzicht toont nu alfazuur en oogstjaar per lot

- `src/pages/IngredientenPage.tsx` — De lot-tabel onder een hop-ingredient krijgt twee extra kolommen: **Alfazuur** (%) en **Oogstjaar**. Beide gebruiken `getEffectiveBrewProp(lot, selIng, key)` zodat de waarde valt onder dezelfde fallback-regel — eerst lot.bf_props, anders Ingredient.bf_props (Brewfather-bron). Ontbrekende waardes tonen `—`. Voor andere ingredient-typen blijft de tabel ongewijzigd (4 kolommen). Werkt zowel voor actieve als gearchiveerde lots; lege-state colSpan is dynamisch.
- Geen aanpassingen aan i18n nodig — bestaande sleutels `bf_alpha` en `bf_year` worden hergebruikt.
- Branch gemerged met `origin/main` (PR #132 douane-terminologie en PR #133 recept-voorraadcheck-aggregatie inbegrepen).
- `config.yaml` — versie bump 1.9.32 → 1.9.33.

---

## [1.9.32] — 2026-05-05

### Fixed — Recept-voorraadcheck somt nu regels met hetzelfde ingrediënt op

Wanneer een recept hetzelfde ingrediënt op meerdere regels gebruikt (bijv. dezelfde mout in twee giften, of dezelfde hop op verschillende kookmomenten), werd elke regel afzonderlijk tegen de totale voorraad vergeleken. Daardoor kon je per regel groen krijgen terwijl het opgetelde recept-totaal de voorraad overschreed.

`checkStock` in `src/pages/ReceptenPage.tsx` aggregeert nu alle regels binnen het geselecteerde recept die naar hetzelfde ingrediënt verwijzen (op `ingredient_id`, met fallback naar naam-match) en vergelijkt die som met de actieve lots. De per-regel-status (groen/geel/rood), de sectie-badge, de overall-status én de status-stip in de receptenlijst gebruiken vanaf nu deze geaggregeerde behoefte.

In de "Benodigd"-kolom verschijnt een klein grijs label `(totaal: X eenheid)` op regels die een ingrediënt delen, met een tooltip die het receptaire totaal voluit toont.

### Files
- `src/pages/ReceptenPage.tsx` — `findIngMatch` helper toegevoegd; `checkStock(item, recept?)` somt nu binnen het recept; `IngRow`/`IngSection`/`cardStocks` geven het recept mee.
- `src/i18n/{nl,en,de,fr,es}.json` — twee nieuwe sleutels: `recipe_total_short`, `recipe_total_in_recipe`.
- `config.yaml` — versie bump 1.9.31 → 1.9.32.

---

## [1.9.31] — 2026-05-05

### Changed — Douane-terminologie "Latente schuld" → "Pot. accijnsschuld" (§7.4)

Voorraadverloop — kolomlabel hernoemd zodat de app dezelfde terminologie hanteert als bedrijfshandboek v2.4 §7.4 en consistent is met de reeds gebruikte i18n-sleutel `lbl_pot_accijnsschuld`:

- UI-tabel: "Latente schuld" → "Pot. accijnsschuld"
- Excel-export (sheet "Gereed product"): "Potentiële accijnsschuld (€)" via nieuwe i18n-sleutel `gpa_accijns_latent_eind_excel`
- Group-tooltip (Accijns-kolomgroep) bijgewerkt naar "Potentiële accijnsschuld" in alle 5 talen

Onderliggende dataveldnamen (`accijnsLatentEind`) en sleutelnaam `gpa_accijns_latent_eind` blijven ongewijzigd — alleen de gebruikersgerichte labels verschuiven.

### Files
- `src/pages/VoorraadverloopPage.tsx`
- `src/i18n/{nl,en,de,fr,es}.json` (3 sleutels per bestand)
- `config.yaml` — versie bump 1.9.30 → 1.9.31.

---

## [1.9.30] — 2026-05-05

### Added — Oogstjaar (`year`) als optioneel veld op hop-lots

- `src/utils/constants.ts` — `LOT_BREW_FIELDS_PER_TYPE.Hop` heeft nu een extra veld `year` (Brewfather-key, integer 4-cijferig). Belangrijk omdat alpha-zuren gemiddeld zo'n 5–15% per jaar afnemen — combineer met HSI om de effectieve alpha te schatten op moment van brouwen.
- `src/i18n/{nl,en,de,fr,es}.json` — Nieuwe sleutel `bf_year` (NL "Oogstjaar", EN "Crop year", DE "Erntejahr", FR "Année de récolte", ES "Año de cosecha"). Bestaande `bf_*`-fallback-resolver pakt automatisch `Ingredient.bf_props.year` uit Brewfather-sync.
- Geen unit in `BREW_PROP_UNITS` (een jaartal heeft geen suffix), geen verdere code-aanpassingen nodig — het curated formulier en de fallback-hint werken automatisch via dezelfde generieke render-logica.
- `config.yaml` — versie bump 1.9.29 → 1.9.30.

---

## [1.9.29] — 2026-05-05

### Fixed — Klikbare BF-fallback geeft nu exact dezelfde waarde als de hint toont

- `src/pages/IngredientenPage.tsx` + `src/components/InkoopFactuurModal.tsx` — Bij het klikken op de Brewfather-fallback-link wordt nu de **geformatteerde** waarde in het invoerveld gezet via `formatBrewValue`, in plaats van de rauwe `Number(ingFallback)`. Voorheen kon de hint bijvoorbeeld "82.5" tonen (door `formatBrewValue`-afronding van een float-artefact als `82.4999999999999...`) terwijl bij klikken de rauwe `82.4999999999999...` in het veld belandde — wat de gebruiker zag als "afronding gaat fout". Nu zijn hint-tekst en click-resultaat altijd identiek, en wordt de geformatteerde tekst voor number-velden weer naar `Number()` geparsed zodat bf_props een echt getal blijft.
- `config.yaml` — versie bump 1.9.28 → 1.9.29.

---

## [1.9.28] — 2026-05-05

### Fixed — Brewfather-waardes werden onterecht naar 2 decimalen afgerond

- `src/utils/brewProps.ts` — Nieuwe helper `formatBrewValue` die getallen naar maximaal 6 decimalen formatteert via `toLocaleString('en-US', { maximumFractionDigits: 6, useGrouping: false })`. Behoudt de oorspronkelijke precisie en strijkt float-artefacten als `1.0370000000000001` glad zonder echte waardes te verminken.
- `src/pages/IngredientenPage.tsx` — Brewfather-info-paneel én effectieve-waardes-paneel én fallback-hint gebruiken nu `formatBrewValue`. Voorheen werd `v.toFixed(2).replace(/\.?0+$/, '')` gebruikt, wat o.a. `1.037` (SG potential) als `1.04` toonde en heel kleine waardes (`0.005`) als lege string. Nu klopt de weergave: `1.037` blijft `1.037`, `78.5` blijft `78.5`, `100` blijft `100`.
- `src/components/InkoopFactuurModal.tsx` — Idem voor de fallback-hint onder elk veld in het Inkoopfactuur-modal: de getoonde Brewfather-waarde gebruikt nu `formatBrewValue` zodat klikken niet leidt tot een onverwachte waarde in het invoerveld.
- `config.yaml` — versie bump 1.9.27 → 1.9.28.

---

## [1.9.27] — 2026-05-05

### Changed — Brouw-props: `potentialPercentage` als BF-key voor extractrendement, SG-veld weg, GN-code uit lot-edit

- `src/utils/constants.ts` — Voor mout en suiker is `LOT_BREW_FIELDS_PER_TYPE` aangepast naar key **`potentialPercentage`** in plaats van `yield`. Dat is het Brewfather-veld dat het extract-potentieel als percentage van het droge gewicht weergeeft, dus nu klopt de fallback naar `Ingredient.bf_props.potentialPercentage` (en de klikbare hint vult de juiste BF-waarde). `BREW_PROP_UNITS` kreeg `potentialPercentage: '%'`.
- Het losse **Potentieel (SG)**-invoerveld is verwijderd uit het mout- en suiker-formulier (zinloos zolang het percentage al volstaat). Het `potential`-veld blijft wel zichtbaar in het algemene Brewfather-info-paneel als BF die data levert, met label "Potentieel (SG)" zodat onderscheid met het percentage duidelijk is.
- `src/i18n/{nl,en,de,fr,es}.json` — Nieuwe sleutel `bf_potentialPercentage` (NL "Extractrendement", EN "Extract yield", DE "Extraktausbeute", FR "Rendement extrait", ES "Rendimiento extracto"). `bf_yield` is nu generieker "Yield" zodat als BF beide raw-velden levert, ze ieder hun eigen label hebben in het info-paneel. `bf_potential` heeft nu de SG-toevoeging in het label.
- `src/pages/IngredientenPage.tsx` — Het GN-code-invoerveld is uit het lot-bewerk-modal gehaald. GN-code is een douane-nomenclatuur voor verpakt bier (zie batch- en afvulling-niveau), niet voor een ingredient-charge. Bestaande `lot.gn_code`-data blijft behouden via openLot/saveLot (backward-compat), enkel het input-veld is weg.
- `config.yaml` — versie bump 1.9.26 → 1.9.27.

---

## [1.9.26] — 2026-05-05

### Changed — Brouwkundige eigenschappen: potentieel-veld, klikbare BF-fallback overal, dubbele eenheden weg

- `src/utils/constants.ts` — Nieuwe flat map `BREW_PROP_UNITS` als enige bron voor BF-prop-eenheden (`alpha:%`, `color:EBC`, `minTemp:°C`, `diastaticPower:°L`, …). `LOT_BREW_FIELDS_PER_TYPE` heeft geen `unit`-veld meer; alle eenheden komen uit `BREW_PROP_UNITS`. Nieuw veld **`potential`** toegevoegd voor Mout en Suiker (Brewfather's `potential` is de extract-SG, bv. 1.037 voor pilsmout — naast `yield` (% extractrendement)).
- `src/i18n/{nl,en,de,fr,es}.json` — Eenheden uit `bf_*`-labels gestript (NL: "Kleur (EBC)" → "Kleur"; "Vergistingsgraad %" → "Vergistingsgraad"; "Min. temp. (°C)" → "Min. temp."; etc. in alle 5 talen). Hierdoor verschijnt elke eenheid nog maar één keer in de UI in plaats van zowel in het label als achter het veld. Nieuwe sleutel `bf_potential` voor het potentieel-veld.
- `src/pages/IngredientenPage.tsx` — Brewfather-info-paneel onder de lot-tabel toont nu de eenheid achter de waarde via `BREW_PROP_UNITS`. Brouwkundige eigenschappen-blok in de lot-popup is nu **inklapbaar** (default open, persistent via `lot_brew_open`). Effectieve-waardes-paneel toont eenheid achter de waarde en routeert lange waardes (>60 tekens of key `note*`) naar de "Notitie bekijken"-modal — dezelfde behandeling als het Brewfather-info-paneel.
- `src/components/InkoopFactuurModal.tsx` — Bij het toevoegen van een nieuw lot is per veld nu een klikbare *Brewfather*-fallback-link onder het invoerveld (alleen bij een gekozen bestaand ingredient). Eén klik vult de Brewfather-waarde — gelijk aan het lot-bewerk-modal. Werkt voor number, text en select. De "Neem over van vorig lot"-knop blijft bestaan voor één-klik-overname van het hele vorige lot.
- `config.yaml` — versie bump 1.9.25 → 1.9.26.

---

## [1.9.25] — 2026-05-05

### Changed — Brewfather-paneel overzichtelijker en BF-fallback klikbaar

- `src/i18n/{nl,en,de,fr,es}.json` — `bf_yield` heet nu *Extractrendement %* (NL) / *Extract yield %* / *Extraktausbeute %* / *Rendement extrait %* / *Rendimiento extracto %*. Brewfather's `yield`-veld is het extract-potentieel als percentage van het droge gewicht (correleert met PPG); de eerdere generieke "Rendement"-vertaling was verwarrend. Nieuwe sleutels `bf_notes`, `lbl_view_note`, `btn_use_bf_value` toegevoegd.
- `src/pages/IngredientenPage.tsx` — In de lot-bewerk-modal is de Brewfather-fallback-hint per veld nu een klikbare knop: één klik vult de getoonde Brewfather-waarde in het invoerveld (number/text/select). Hover toont *Gebruik Brewfather-waarde*.
- `src/pages/IngredientenPage.tsx` — Het Brewfather-paneel onder de lot-tabel is nu collapsible (standaard ingeklapt, persistent via `useStore('ing_bf_panel_open')`). Header toont aantal velden zodat je weet hoeveel BF-data verborgen zit.
- `src/pages/IngredientenPage.tsx` — Lange Brewfather-waardes (string > 60 tekens of veld-key beginnend met `note`) worden nu gerenderd als *Notitie bekijken →*-link in het paneel; klik opent een modal met de volledige tekst (`whitespace-pre-wrap`, scroll bij heel lange notities). Voorheen werd de hele notitie als platte tekst getruncated of de cel werd onevenredig breed.
- `config.yaml` — versie bump 1.9.24 → 1.9.25.

---

## [1.9.24] — 2026-05-05

### Added — Brouwkundige eigenschappen per Lot (met fallback naar Ingredient)

Een lot kan nu optioneel charge-specifieke brouwkundige waardes bevatten (alpha% bij hop, kleur/yield bij mout, attenuation/min-max-temp/flocculatie bij gist, …). Lege waardes vallen automatisch terug op `Ingredient.bf_props` (Brewfather-bron), zodat één plek volstaat als alle charges hetzelfde zijn.

- `src/types/index.ts` — `Lot.bf_props?: Record<string, any>` toegevoegd, gespiegeld aan `Ingredient.bf_props`.
- `src/utils/constants.ts` — `LOT_BREW_FIELDS_PER_TYPE` curates per ingredient-type welke velden zichtbaar zijn (Mout: kleur/yield/diastatisch/vocht; Hop: alpha/beta/cohumulone/HSI; Gist: attenuation/min-/maxTemp/flocculatie/alcoholtolerantie; Suiker: yield/kleur; Overig: concentratie/kleur). Keys zijn identiek aan `extractBfProps`-output zodat fallback een directe key-lookup is.
- `src/utils/brewProps.ts` (nieuw) — `getEffectiveBrewProp`, `getEffectiveBrewProps` (met bron `'lot'|'ingredient'`) en `stripEmptyBrewProps`.
- `src/components/InkoopFactuurModal.tsx` — collapsible sectie *Brouwkundige eigenschappen (optioneel)* in het Ontvangst-modal, dynamisch op basis van `productForm.type`. Knop *Neem over van vorig lot* hergebruikt de bestaande `lastLot`-detectie zodat één klik de waardes van de vorige charge kopieert (geen autoprefill — anders blokkeert het de fallback).
- `src/pages/IngredientenPage.tsx` — `saveOntvangst` strip lege waardes en schrijft `lot.bf_props`. Lot-bewerk-modal heeft nu een edit-sectie met fallback-hint per veld ("← Brewfather: 5,5") plus een read-only effectieve-waardes-paneel met badge `lot` of `Brewfather` per key.
- `src/pages/BoekhoudingPage.tsx` — mirror van saveOntvangst-uitbreiding zodat ook via *Boekhouding → Inkoopfactuur* de brouwwaardes op het lot terechtkomen.
- `src/i18n/{nl,en,de,fr,es}.json` — 5 nieuwe sleutels: `brew_props_section`, `btn_copy_from_last_lot`, `brew_props_fallback_hint`, `src_lot`, `src_ingredient`. Bestaande `bf_*`-keys (alpha, color, yield, attenuation, …) worden hergebruikt voor veldlabels.
- Excel-backup ondersteunt `lot.bf_props` automatisch — `excel.ts` JSON-stringifyt geneste objecten en parsed bij import terug.
- Toekomst: dezelfde resolver vormt het fundament voor automatische substitutie-suggesties bij voorraadtekort tijdens brouwen — niet onderdeel van deze release.
- `config.yaml` — versie bump 1.9.23 → 1.9.24.

---

## [1.9.23] — 2026-05-05

### Changed — Ingrediëntenlijst: fabrikant zichtbaar en strakker uitgelijnd

- `src/pages/IngredientenPage.tsx` — De linkerlijst toont nu per ingredient de fabrikant als kleine, grijze ondertitel onder de naam (alleen als die is ingevuld). De voorraadkolom is uitgelijnd met `tabular-nums` (gelijke cijferbreedte) en geformatteerd via `fmtQty` (Nederlandse notatie). De eenheid staat als kleine, grijze achtervoegsel zodat het getal zelf strak rechts uitlijnt over alle rijen heen. Cellen gebruiken `align-top` zodat namen + fabrikanten en hoeveelheden netjes naast elkaar starten. Het zoekveld doorzoekt nu ook de fabrikant.
- `config.yaml` — versie bump 1.9.22 → 1.9.23.

---

## [1.9.22] — 2026-05-05

### Changed — Fabrikant beter zichtbaar bij toevoegen en in dropdowns

- `src/components/InkoopFactuurModal.tsx` — het Fabrikant-veld in het Ontvangst-modal verschijnt nu zodra er geen bestaand ingredient gekozen is (eerder pas nadat er een nieuwe naam was getypt). Daardoor is direct duidelijk dat je bij een nieuw ingredient ook de fabrikant kan vastleggen.
- `src/pages/BatchesPage.tsx` — ingredient-dropdowns (zowel de receptkoppeling als de hoofdkeuze "ingredient toevoegen aan batch") tonen nu `Naam (Fabrikant)` waar een fabrikant ingevuld is, in lijn met het Ontvangst-modal.
- `src/pages/ReceptenPage.tsx` — receptkoppelings-dropdown toont eveneens `Naam (Fabrikant)`.
- `config.yaml` — versie bump 1.9.21 → 1.9.22.

---

## [1.9.21] — 2026-05-05

### Changed — Ingrediëntenpagina: "+ lot" vult ingredient-context vooraf in

- `src/components/InkoopFactuurModal.tsx` — nieuwe optionele prop `lots`. Wanneer het Ontvangst-modal wordt geopend met een specifiek `initialIngId` (via *+ lot* op de Ingrediëntenpagina), worden product-velden afgeleid uit het ingredient en zijn laatste lot:
  - `type` = type van het ingredient (zonder dit verscheen het ingredient niet eens in de dropdown).
  - `eenh` = meest gebruikte eenheid van eerdere lots (fallback: laatste lot).
  - `prijs` = `prijs_per_eenheid` van het laatste lot.
  - `btw_tarief` = `btw_tarief` van het laatste lot, anders mapping op type.
  - Leverancier wordt voorgeselecteerd op de laatst gebruikte leverancier voor dit ingredient (in de bekend-lijst of als nieuw).
- `src/pages/IngredientenPage.tsx` — geeft `lots` door aan `<InkoopFactuurModal>`.
- `config.yaml` — versie bump 1.9.20 → 1.9.21.

---

## [1.9.20] — 2026-05-05

### Changed — Batch-detail UI: header opgesplitst en fase-bewuste section cards

- `src/pages/BatchesPage.tsx` — *Header card* bevat nu alleen nog de status-snapshot (titel + acties + tank-picker + Vergistingsvoortgang + Volumes). De **Info collapse** en **Kosten samenvatting** zijn uit de header gehaald en zijn nu eigen uitklapbare section cards (consistent met Gistgrafiek, Verliesregistratie en Taken).
- Nieuwe per-batch open-states `batches_info_open` en `batches_kosten_open` (vervangen de oude lokale `infoIngeklapt`-state). De Kosten-card staat direct vóór het Kostprijsoverzicht zodat alle financiële info bij elkaar zit.
- Nieuwe helper `sectieOpen(map, batchId, fase, sectie)` past **fase-bewuste defaults** toe wanneer de gebruiker zelf nog geen voorkeur heeft gekozen:
  - `gist`: open bij *Vergisten*
  - `verlies`: open bij *Vergisten* en *Conditioneren*
  - `kosten`: open bij *Verpakt* en *Gesloten*
  - `info`: standaard dicht
  - User-toggles worden persistent bewaard en winnen altijd van de fase-default.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe sleutel `batch_kosten_card_title` (NL: *Kosten samenvatting*).
- `config.yaml` — versie bump 1.9.19 → 1.9.20.

---

## [1.9.19] — 2026-05-05

### Changed — Batchpagina: volumes, verlies en duidelijkere CCP-meting

- `src/utils/constants.ts` + `src/types/index.ts` — nieuwe verlies-bron `gist_dump` (Gist dump) toegevoegd aan `VERLIES_BRONNEN` en `VerliesBron`-type.
- `src/utils/calculations.ts` — `tankRestVolume` accepteert nu een derde parameter `verliezen` en trekt die liters af van het tankvolume zodat het in-tank volume altijd klopt. Negatieve verliezen werken als correctie (bijvoorbeeld wanneer er meer is afgevuld dan in tank zat). `tankAccijnsWaarde` en `agpOverzicht` kregen dezelfde optionele parameter.
- `src/pages/BatchesPage.tsx` — nieuwe sectie **Volumes** direct onder *Vergistingsvoortgang* met Vergist, In tank, Verpakt en Verlies (met klikbare snelkoppeling naar verliesregistratie). De oude volume-strook in de kostensamenvatting is verwijderd. Het verlies-invoerveld accepteert nu negatieve waarden voor correcties. Bij Kritische Controle Punten toont het meetformulier nu de eenheid in het label (`Gemeten waarde (°C)`), een placeholder en een expliciete `Kritische grens`-regel zodat duidelijk is wat ingevuld moet worden.
- `src/i18n/{nl,en,de,fr,es}.json` — sleutel `batch_abv_accijns_label` hernoemd van *ABV voor accijns* naar *ABV gereed product* (en hint bijgewerkt). Nieuwe sleutels `verlies_bron_gist_dump` en `batch_volumes_header` in alle 5 talen.
- `config.yaml` — versie bump 1.9.18 → 1.9.19.

---

## [1.9.18] — 2026-05-04

### Added — Eenmalige opruiming van lege inkoopfacturen

- `src/App.tsx` — eenmalige migratie die bij het opstarten controleert of er bestaande `inkoop_facturen` zijn zonder leverancier én zonder factuurnummer. Als die er zijn, wordt de gebruiker eenmalig gevraagd of de records opgeruimd mogen worden. Bij bevestiging worden de facturen verwijderd plus alle `bank_koppelingen` met `soort: 'inkoop'` die naar deze facturen verwezen. De bijbehorende `lots` en `voorraad_log`-entries blijven onaangeroerd, zodat de fysieke voorraad klopt zonder financiële tegenboeking.
- Status wordt vastgelegd in nieuwe data-key `lege_facturen_migratie_v1` (`null` → `'done'`) zodat de prompt na keuze (ja of nee) niet opnieuw verschijnt.
- Wijziging logt audit-entry via `logAudit`.
- i18n: nieuwe sleutels `confirm_lege_facturen_opruimen` en `audit_lege_facturen_opgeruimd` in `nl/en/de/fr/es`.
- `config.yaml` — versie bump 1.9.17 → 1.9.18.

---

## [1.9.17] — 2026-05-04

### Changed — Lot toevoegen zonder factuur in boekhouding

- `InkoopFactuurModal` slaat geen `inkoop_facturen`-record meer op wanneer zowel leverancier als factuurnummer leeg zijn. De ontvangst wordt dan beschouwd als voorraadcorrectie: lots en `voorraad_log`-entries worden wél aangemaakt, zodat de fysieke voorraad klopt zonder financiële tegenboeking.
- `src/pages/IngredientenPage.tsx` — `saveOntvangst` controleert `factuurForm.leverancier` en `factuurForm.factuur` voordat een inkoopfactuur wordt weggeschreven.
- `src/pages/BoekhoudingPage.tsx` — `saveVrijeFactuur` past dezelfde logica toe.
- `src/components/InkoopFactuurModal.tsx` — toont een blauwe info-hint zodra beide velden leeg zijn, zodat de gebruiker weet dat de ontvangst als correctie wordt opgeslagen.
- i18n: nieuwe sleutel `hint_correctie_geen_factuur` toegevoegd aan `nl/en/de/fr/es`.
- `config.yaml` — versie bump 1.9.16 → 1.9.17.

---

## [1.9.16] — 2026-05-04

### Removed — Opruiming van dode paginabestanden

- `src/pages/HygienePage.tsx` verwijderd: 8-regelige stub die `null` returnde. De hygiëne-checklist zit ingebed in `BatchesPage`; `DEFAULT_HYGIENE_GROUPS` en `DEFAULT_HYGIENE_ITEMS` worden direct uit `src/utils/constants.ts` geïmporteerd, dus de re-export was overbodig.
- `src/pages/AfvullenPage.tsx` verwijderd: werd geïmporteerd in `App.tsx` maar nergens als JSX gerenderd. De afvul-flow zit in `BatchesPage` en `ProductenPage`.
- `src/pages/VoorraadPage.tsx` verwijderd: nergens geïmporteerd. Voorraad-functionaliteit zit in `IngredientenPage`, `InventarisatiePage` en `VoorraadverloopPage`.
- Ongebruikte `AfvullenPage`-import uit `src/App.tsx` verwijderd.
- `config.yaml` — versie bump 1.9.15 → 1.9.16.

---

## [1.9.15] — 2026-05-04

### Changed — Consistente afronding van bedragen en hoeveelheden

- **Bedragen altijd op 2 decimalen:** netto, btw_bedrag en totalen worden nu bij opslag afgerond via een nieuwe `r2()` helper i.p.v. ruwe float-arithmetic. Voorkomt floating-point junk zoals `0.30000000000000004` in de opgeslagen data — daardoor blijven sommen ook na meerdere bewerkingen schoon.
- **Hoeveelheden tot maximaal 3 decimalen** (`r3` voor opslag, `fmtQty` voor display) zonder geforceerde trailing zeros: `0.500` → `0,5`, `1.2300004` → `1,23`. Lot-mutaties bij correctie en afboeking ronden nu ook stelselmatig af.
- Nieuwe helpers in `src/utils/format.ts`: `fmtAmt(v)`, `fmtQty(v, max=3)`, `r2(n)`, `r3(n)`.
- Display van `lot.hoeveelheid` en bewegingsregels gaat nu via `fmtQty` op alle relevante plekken: ingrediëntlijst, voorraadlog, batch-grondstoffen, lot-keuze, dashboard-waarschuwingen, statiegeldoverzicht, factuurregels in pakbon en productenlog.
- Raakt geen bestaande data aan (alleen nieuwe opslagen worden afgerond), en breekt niet met formuliervelden — input blijft ongerond zodat de gebruiker tijdens typen vrij is.
- `config.yaml` — versie bump 1.9.14 → 1.9.15.

---

## [1.9.14] — 2026-05-04

### Added — BTW-suppletie via doorrol naar huidige aangifte

- Inkoopfacturen die in een al **ingediende of betaalde** BTW-periode worden geboekt, krijgen automatisch het veld `btw_periode` met de huidige openstaande periodeKey (bv. `2026-Q2`). De BTW van deze factuur wordt zo in de lopende aangifte meegenomen i.p.v. de afgesloten periode achteraf te wijzigen.
- **Waarschuwingsbanner in de inkoopfactuurmodal:** zodra de gekozen factuurdatum in een afgesloten periode valt, ziet de gebruiker direct dat de BTW doorgerold wordt en naar welke periode (`msg_btw_rollover`).
- **Badge in de inkoopfacturenlijst:** facturen met `btw_periode` tonen `↪ BTW {periode}` zodat in één oogopslag zichtbaar is dat de BTW elders wordt geclaimd.
- **BTW-overzicht per periode** filtert nu op effectieve periodeKey (`btw_periode || datum`) i.p.v. op datumbereik. Doorgerolde facturen verschijnen in de huidige openstaande aangifte; afgesloten perioden blijven onaangeroerd.
- Nieuwe utility `src/utils/btw.ts` met `datumToPeriodeKey`, `huidigePeriodeKey`, `isPeriodeGesloten`, `effectievePeriodeKey` en `bepaalRollover`.
- Werkt in alle 4 inkoopfactuur-flows: ingrediëntontvangst, vrije inkoopfactuur, factuur bewerken én bankboeking.
- Vertalingen toegevoegd in NL, EN, DE, FR, ES.
- `config.yaml` — versie bump 1.9.13 → 1.9.14.

---

## [1.9.13] — 2026-04-27

### Changed — Belastbaar feit verschoven naar Picken (Douane v2.4 §10.2)

- **Picken = uitslag uit AGP.** `savePicks()` maakt nu zelf de `Uitlevering`- en `Accijns`-records aan zodra alle picks compleet zijn; voorheen ontstonden die pas bij Afronden. Dit volgt §10.2 van het bedrijfshandboek: "Op dit moment verlaat het bier de AGP en is het veraccijnsd."
- **Nieuwe knop "📦 Markeer verzonden"** tussen Gepickt en Afgerond — een logistieke statusovergang zonder fiscaal effect.
- **Order afronden** is teruggebracht tot factuur + pakbon + status `'afgerond'`. De afrondmodal communiceert dit nu expliciet.
- **Picking-modal sectie "Uitslag uit AGP"** — `type_uitlevering` (binnenland / intra-EU / export), bestemming en vervoerder worden nu vóór bevestiging ingevuld.
- **Achterwaarts compatibel:** legacy-picks zonder `uitlevering_ids` triggeren een fallback in `rondeAf` zodat oude data probleemloos blijft werken.
- Refactor: `bouwUitslagRecords()` extraheert de per-locatie-allocatie en record-creatie uit `rondeAf` voor hergebruik.

### Changed — Vernietigingsflow met statussen Aangevraagd → Toegestaan → Uitgevoerd (Douane v2.4 §7.2.3)

- **Stap 1 — Aangevraagd.** Bij aanmaken van een vernietiging is verplicht: datum indiening verklaring + minstens één bijlage met rol `douane_verklaring`. De UI verwijst naar het Douane-formulier "Verklaring vernietiging accijns- of verbruiksbelastinggoederen vanuit een schorsingsregeling/vrijstelling" op www.douane.nl. Voorraad wordt gereserveerd.
- **Stap 2 — Toegestaan.** Nieuwe vervolgmodal voor het verwerken van schriftelijke toestemming Douane: datum + optioneel kenmerk.
- **Stap 3 — Uitgevoerd.** Datum uitvoering + minstens één bijlage met rol `bewijs` (foto/video). Bij bevestigen wordt de voorraad definitief afgeboekt en logt het auditlog dat de potentiële accijnsschuld vervalt voor de vernietigde hoeveelheid.
- **Statusbadges** (Aangevraagd geel, Toegestaan blauw, Uitgevoerd groen) in de afboekingenlijst per afvulling, met "→ Toestemming verwerken" / "→ Uitvoeren registreren" knoppen.
- **Bijlagen tonen hun rol** als label ("verklaring" / "bewijs").
- Legacy-afboekingen zonder status worden weergegeven als `'aangevraagd'`.

### Fixed — Pre-existing TypeScript-errors

Alle 17 baseline-tsc-errors opgelost zodat `tsc --noEmit` nu schoon door komt:
- `Btn.title?: string` toegevoegd aan `BtnProps` (lost BatchesPage 1396 + nieuwe BestellingenPage-knop op).
- `IngredientenPage.Props` uitgebreid met optionele `auditLog` en `setAuditLog` (lost App.tsx 824 op).
- `BestellingenPage` `draftPicks` type uitgebreid met `bron_locatie_id?: number | null`.
- `InkoopFactuurModal` `parseFloat(...||0)` → `parseFloat(String(...||'0'))` (2x).
- `BoekhoudingPage.knownLeveranciers` als `useMemo<string[]>` getypeerd; `replace('{n}', n)` met `String(...)` cast.
- `DashboardPage` `<SectionHeader rounded>` → `rounded="top"`.
- `IngredientenPage` `<Btn onClick={(e) => ...}>` met argument verpakt in `<span onClick>` wrapper (2x); `setOdEditForm({...})` aangevuld met `od_id` + `lotnr`; `replace('{n}', ...)` met `String()` cast.

### Bestanden gewijzigd

- `src/pages/BestellingenPage.tsx` — belastbaar feit naar picken, `markVerzonden`, picking-modal uitlevering-sectie.
- `src/pages/ProductenPage.tsx` — 3-staps vernietigingsflow + vernietigingsreview-modal.
- `src/i18n/nl.json` — `order_mark_shipped` toegevoegd, `order_complete` herbenoemd naar "Afronden".
- `src/components/ui/Btn.tsx` — `title?: string` prop.
- `src/components/InkoopFactuurModal.tsx` — type-coercion fix.
- `src/pages/BoekhoudingPage.tsx`, `DashboardPage.tsx`, `IngredientenPage.tsx` — diverse type-fixes.
- `config.yaml` — versie bump 1.9.12 → 1.9.13.

---

## [1.9.12] — 2026-04-27

### Improved — CCP-meting invoer is nu zelfsturend

- **Eenheid in label** — het waarde-veld toont de eenheid van de gekozen CCP direct in het label (bv. "Gemeten waarde (°C)").
- **Acceptabele waarde inline** — onder het invoerveld verschijnen de min/max-grenzen uit de CCP-definitie, zodat duidelijk is wat als afwijking telt.
- **Monitoring-methode + kritische grens bovenin** — direct onder de CCP-keuze tonen we de bijhorende monitoringmethode en de tekstuele kritische grens, zodat de operator niet hoeft te zoeken wat er gemeten moet worden.
- **Real-time afwijkingsindicator** — wanneer de ingevulde waarde buiten de grenzen valt, kleurt het help-blokje rood met een waarschuwingspictogram en de melding dat een CAPA-record automatisch wordt aangemaakt.
- **HTML5 min/max** — browser-validatie via min/max-attributen op de number input.

### Bestanden gewijzigd
- `src/pages/HACCPPage.tsx` — `ccp_met`-modal omgebouwd tot IIFE die de geselecteerde CCP-definitie ophaalt en context toont; placeholder, label-suffix met eenheid en help-strip met range + out-of-range-indicator toegevoegd.
- `src/i18n/{nl,en,de,fr,es}.json` — 4 nieuwe sleutels (`haccp_ccp_waarde_ph`, `haccp_ccp_waarde_ph_geen_eenheid`, `haccp_ccp_acceptabele_range`, `haccp_ccp_buiten_grenzen`).

---

## [1.9.11] — 2026-04-27

### Changed — AGP is geen geldige bestemming voor verplaatsingen

- Bier dat de AGP heeft verlaten kan niet onder schorsing terug — dat is geen
  reguliere voorraadbeweging maar een teruggaaf-procedure (apart traject).
- AGP-locatie is uit de `naar_locatie`-dropdown van de verplaatsing-modal
  gefilterd; harde guard in `saveVerplaats` met duidelijke foutmelding.
- AGP-eind in Voorraadverloop telt geen verplaatsingen-naar-AGP meer als
  positieve instroom — bier komt op AGP alleen via afvullen (productie).
- i18n: `agp_info_geen_accijns_retour` (5 talen) vervangen door
  `agp_err_geen_retour_naar_agp` met de juiste juridische framing.

---

## [1.9.10] — 2026-04-27

### Fixed — Dockerfile kopieert vendor/ vóór npm install

- `COPY package.json package-lock.json ./` + `COPY vendor/ ./vendor/`
  vóór `RUN npm ci`. De vorige stap kopieerde alleen `package.json`,
  waardoor de `file:./vendor/xlsx-0.20.3.tgz`-dependency niet gevonden
  werd en de HA-addon-build faalde met `ENOENT: vendor/xlsx-0.20.3.tgz`.
- Switch van `npm install` naar `npm ci` voor deterministische installs
  (vereist `package-lock.json`, ~3× sneller).

---

## [1.9.9] — 2026-04-27

### Changed — `package-lock.json` synchroniseren met vendored xlsx

- Lockfile geregenereerd zodat de `resolved`-URL voor `xlsx` naar
  `file:vendor/xlsx-0.20.3.tgz` wijst in plaats van naar de CDN. Maakt
  `npm ci` reproduceerbaar in de Claude Code-sandbox.

---

## [1.9.8] — 2026-04-27

### Changed — `xlsx` gevendord + SessionStart-hook voor Claude Code op het web

- `xlsx@0.20.3` wordt nu vanuit `vendor/xlsx-0.20.3.tgz` geïnstalleerd in plaats
  van `https://cdn.sheetjs.com/...`. SheetJS publiceert niet op npm en de
  CDN is onbereikbaar vanuit de Claude Code-sandbox; vendoren maakt installs
  deterministisch en offline-capable.
- `.claude/hooks/session-start.sh` + registratie in `.claude/settings.json`
  draait `npm install` bij sessiestart in de remote-sandbox (idempotent: skipt
  als `node_modules` al gevuld is). Lokale dev-omgevingen worden niet geraakt
  (`CLAUDE_CODE_REMOTE`-guard).
- `vendor/README.md` documenteert hoe de tarball ververst wordt.

---

## [1.9.7] — 2026-04-27

### Added — AGP-perspectief en accijns in Voorraadverloop

- **Voorraadverloop "Gereed product"-tabel uitgebreid** met drie kolomgroepen:
  totaalvoorraad (begin/productie/binnenland/export/bijz./eind), AGP-voorraad onder
  schorsing (begin/uitgeslagen/eind) en accijns (latente schuld op AGP-eindvoorraad +
  te betalen accijns over de periode).
- **Latente schuld** wordt berekend met de bevroren `voorcalc_accijns_per_eenheid`
  snapshot per afvulling, zodat tariefwijzigingen historische cijfers niet aantasten.
- **Te betalen accijns** somt alle uitstroom uit AGP in de periode (uitleveringen +
  verplaatsingen naar niet-AGP-locaties), met export als niet-belastbaar feit.
- Excel-export bevat de nieuwe kolommen.

### Removed — Intracommunautair en e-AD geschrapt

- `TypeUitlevering = 'intracommunautair'` is verwijderd. Bestaande records met
  deze waarde renderen leeg in de UI.
- e-AD register-tab in `AccijnsPage` is verwijderd, inclusief `EADDocument`,
  `EADType`, `EADStatus` types en de `ead_documenten`-data sleutel.
- IC-optie + e-AD-waarschuwing in de bestelling-uitleverings-modal verdwenen.
- `agp_stroom_eu` badge in het AGP-stroomdiagram (Instellingen) verdwenen.
- ARC-nummer-veld op ingrediëntlots verdwenen. e-AD-sheet uit Excel-backup verdwenen.
- 30+ i18n-sleutels in 5 talen opgeruimd, AGP/accijns-sleutels toegevoegd.
- BTW-rubriek 2a (intracommunautaire BTW-aangifte) blijft staan — separate van accijns.

---

## [1.9.6] — 2026-04-27

### Added — Privé vs. zakelijk onderscheid op orders + AGP-restrictie privé

- **Klanttype op `Bestelling` en `Klant`** — nieuw veld `klant_type: 'prive' | 'zakelijk'`. Handmatige orders krijgen een toggle bij het aanmaken, met privé als default. Bedrijfsnaam is verplicht voor zakelijke orders.
- **WooCommerce-import** — `klant_type` wordt afgeleid uit `billing.company` (en BTW-nummer indien aanwezig in metadata): gevuld → zakelijk, anders → privé.
- **Hard blokkeren AGP voor privéklanten** — privéklanten mogen wettelijk niet uit de Accijnsgoederenplaats geleverd worden. De picking modal toont voor privé-orders alleen voorraad buiten AGP, de locatie-keuze sluit AGP uit, en `rondeAf` valt niet meer terug op AGP. Bij ontoereikende non-AGP-voorraad volgt een duidelijke foutmelding met instructie om eerst voorraad uit AGP te verplaatsen.
- **Lazy backfill** — bestaande orders zonder `klant_type` worden afgeleid uit `klant_bedrijf`, maar alleen voor niet-verzonden orders, zodat historische allocaties intact blijven.
- **UI** — privé/zakelijk-badges op de orderlijst en order-detailpagina; info-banner op de pickmodal voor privé-orders.

### Bestanden gewijzigd
- `src/types/index.ts` — `KlantType`-type, `klant_type` op `Bestelling` en `Klant`.
- `src/pages/BestellingenPage.tsx` — `effectiveKlantType`, `beschikbaarBuitenAgpVoorAfvulling`, klant-type-toggle in handmatige order-modal, AGP-filter in pick modal, validatie in `savePicks` en `rondeAf`, badges in lijst en detail.
- `src/i18n/{nl,en,de,fr,es}.json` — 7 nieuwe sleutels (`lbl_klant_type`, `lbl_zakelijk`, `lbl_prive`, `info_prive_buiten_agp`, `err_order_company_required`, `err_prive_geen_agp`, `err_prive_buiten_agp_ontoereikend`).

---

## [1.9.5] — 2026-04-25

### Added — Douane-compliance v2.4 (reactie Douane op Bedrijfshandboek v2.3)

Deze release verwerkt de aanvullende eisen van de Nederlandse Douane op het Craftery Brewing-bedrijfshandboek v2.3, en bevat direct de kwaliteitspas die uit een test-pass van de v2.4-implementatie naar voren kwam.

- **Voorcalculatie accijns per afvulling (§7.1)** — bij elke afvulling wordt nu automatisch de potentiële accijnsschuld berekend en bevroren opgeslagen op basis van ABV/Plato/volume + tarief uit de stamgegevens. Zichtbaar op het batchverpakkingsformulier en in de afvullingstabel. Werkt zowel via `BatchesPage` als `AfvullenPage`.
- **Voorcalculatie bij afboekingen (§7.2.1)** — bij het registreren van vermis, intern gebruik of vernietiging toont BrewAdmin direct het accijnsbedrag dat met de afboeking gemoeid is. Bedrag wordt vastgelegd op de mutatie en meegenomen in het maandoverzicht.
- **Verklaring vernietiging vanuit schorsingsregeling (§7.2.3)** — vernietiging-mutaties hebben nu een statusflow `aangevraagd → toegestaan → uitgevoerd` met verplichte upload van de Douane-verklaring (PDF) en bewijsmateriaal (foto/video) bij `uitgevoerd`.
- **Voorcalc + kleurcodering bij inventarisatie (§7.3)** — afwijkingen tonen direct de accijnsimpact (verschil × voorcalc per eenheid). Totaalbalk splitst tekorten en overschotten.
- **Voorraadverloop met potentiële accijnsschuld (§7.4)** — gereed-product-rapport bevat de kolom "Pot. accijnsschuld (€)" en totaal per periode. Excel-export bevat de extra kolommen.
- **Webshop §10.2: belastbaar feit bij picken** — voor consumentenorders verlaten goederen de AGP op het moment van picken, niet bij verzenden. BrewAdmin maakt vanaf nu de Uitslag- en AccijnsRecord-records aan tijdens `savePicks`. De afrond-flow vult alleen bestemmingsdetails aan en maakt factuur/pakbon. Pickmodal toont een Douane-banner.
- **4-ogen-controle op aangiftes (§12.2 + §12.4)** — controleblokken op zowel accijns- als BTW-aangifte met reviewer (default Elise Kok), controle-datum, bevindingen en statussen `open / akkoord / opmerkingen`. Accijnsaangifte kan pas naar `ingediend` na `akkoord`. Alle controleacties belanden in het `audit_log`.
- **Nieuw datatype:** `btw_aangiftes` (`useStore('btw_aangiftes', [])`) — wordt meegenomen in export, import en reset.

### Fixed — kwaliteitspas op v2.4-implementatie
- **Runtime crash AccijnsPage** — verwijzing naar niet-bestaande `getGn(...)` in de lopende-maand-tabel vervangen door `getGnForRecord(...)`. Voorheen ReferenceError zodra je een lopende maand zonder aangifte-view opende.
- **Backup-dekking** — `useStore('btw_aangiftes')` is nu opgenomen in `excelExport`/`excelImport` (sheet `BtwAangiftes`). Voorheen ging de 4-ogen-controlevastlegging op BTW-aangiftes verloren bij een Excel-roundtrip.
- **Voorcalc-snapshot consistent** — `AfvullenPage` zet net als `BatchesPage` de drie `voorcalc_*`-velden bij het aanmaken van een afvulling, zodat de claim "bevroren op afvullingsmoment" voor élke afvulling klopt.
- **Type-interfaces aangevuld** — `BatchesPageProps` (`preNieuwBatch`, `setPreNieuwBatch`) en `BestellingenPageProps` (`klanten`, `setKlanten`) declareren nu de props die `App.tsx` doorgeeft.
- **i18n volledig hersteld** — alle door v2.4 geïntroduceerde gebruikersgerichte teksten lopen via `t()` met sleutels in alle 5 taalbestanden. Drie reeds ontbrekende oude FR/ES-sleutels (`err_confirm_delete_inkoop`, `msg_fetch_error`, `msg_wc_not_active_settings`) ook ingevuld. Pariteit hersteld op 1167+ sleutels per taal.

### Bestanden gewijzigd
- `src/types/index.ts` — uitbreiding `Afvulling`, `Afboeking`, `InventarisatieTelling`, `AccijnsAangifte`. Nieuw: `AfboekingBijlage`, `VernietigingStatus`, `AangifteControle`, `BtwAangifte`, `ControleStatus`.
- `src/utils/calculations.ts` — nieuwe helper `berekenVoorcalcVoorAfvulling()`.
- `src/utils/excel.ts` — nieuwe sheet `BtwAangiftes` voor backup/restore.
- `src/pages/BatchesPage.tsx`, `AfvullenPage.tsx`, `ProductenPage.tsx`, `InventarisatiePage.tsx`, `VoorraadverloopPage.tsx`, `BestellingenPage.tsx`, `AccijnsPage.tsx`, `BoekhoudingPage.tsx` — implementatie + i18n.
- `src/App.tsx` — `btwAangiftes` store toegevoegd, doorgegeven aan `BoekhoudingPage`.
- `src/i18n/{nl,en,de,fr,es}.json` — nieuwe v2.4-sleutels.

---

## [1.9.4] — 2026-04-24

### Fixed — Dashboard toonde "Invalid Date" bij cold-crash start

`fmtD` plakte altijd `T12:00:00` achter de input, wat prima werkt voor
`YYYY-MM-DD`-strings maar een volledige ISO-timestamp corrumpeerde
(`…Z` + `T12:00:00` → onparseerbaar). `cold_crash_datum` wordt opgeslagen
als `new Date().toISOString()`, dus op het dashboard stond altijd
"Gestart: Invalid Date".

- `fmtD` detecteert nu of de input al een `T`-separator bevat en parseert
  ISO-timestamps direct. Bestaande callsites met `YYYY-MM-DD` blijven werken.
- Ongeldige input levert lege string i.p.v. "Invalid Date".

## [1.9.3] — 2026-04-24

### Fixed — Cold-crash tick crashte op "can't subtract offset-naive and offset-aware datetimes"

De frontend slaat `cold_crash_laatste_stap` op met `new Date().toISOString()`,
wat altijd UTC met `Z`-suffix oplevert (offset-aware). De backend deed echter
`datetime.datetime.now()` (offset-naive) en kon daarom geen `now - last_dt`
uitrekenen. Gevolg: in elke tick een exception en geen enkele stap.

- `now` gebruikt nu `datetime.datetime.now(datetime.timezone.utc)`.
- `last_dt` wordt genormaliseerd: `Z` → `+00:00` vóór `fromisoformat`, en
  naive timestamps uit oudere batches krijgen alsnog UTC-tzinfo.

## [1.9.2] — 2026-04-24

### Fixed — Cold-crash reageert nu binnen een minuut en logt diagnostisch

De cold-crash-stapper zat mee in de auto-metingen-loop (elke 10 min). Daardoor
kon er na het uur-moment nog tot 10 min vertraging zitten voor het setpoint
werd verlaagd, en waren er geen logregels om te zien waarom een stap niet
gebeurde.

- Eigen `_cold_crash_loop` thread gestart die elke 60 seconden tikt. De
  ramp-stap blijft strikt uurlijks (alleen de reactietijd is sneller).
- `_cold_crash_tick` logt nu expliciet waarom een batch wordt overgeslagen:
  `climates_enabled=false`, geen climate gekoppeld, setpoint niet te lezen,
  target bereikt, set_temperature faalde. Als er >0 actieve batches zijn en
  het uur nog niet voorbij is, volgt elke 10 min een heartbeat-regel.
- Iedere geslaagde stap logt `batch X: setpoint → Y°C (N stap(pen))` zoals
  voorheen.

Bekijk `Addons → BrewAdmin → Log` om te zien wat de thread aan het doen is.

## [1.9.1] — 2026-04-24

### Added — Cold-crash toggle en live voortgangsindicator op het Dashboard

Aanvulling op 1.9.0: de cold-crash-ramp draait in de achtergrond-thread van de
server (dus ook als de app-tab dicht staat), maar dat was op het Dashboard niet
zichtbaar.

- Cold-crash-knop gedraagt zich nu als een toggle. Tijdens een actieve
  cold-crash verschijnt een knipperende paarse pill ("Cold-crash actief")
  met daarnaast een **Stop**-knop. Als het setpoint het target bereikt,
  wordt de pill groen ("Target bereikt").
- Onder de pill staat een regel met het huidige setpoint → target, de
  ramp-snelheid, en een aftelling "Volgende stap over X min" (elke 30s
  ververst op de UI). Zo is in één oogopslag te zien dat de app bezig is.
- Stoppen wist alleen de cold-crash-metadata op de batch; het status-veld
  blijft op Conditioneren staan.

## [1.9.0] — 2026-04-24

### Changed — Cold-crash verloopt nu geleidelijk in plaats van direct

Voorheen werd bij het starten van de cold-crash het setpoint van het gekoppelde
climate-apparaat ineens op de doeltemperatuur gezet; de ramp-snelheid was
slechts een referentiewaarde.

- Bij klikken op de cold-crash-knop wordt het setpoint nu één ramp-stap onder
  het huidige setpoint gezet (begrensd door het target).
- Een achtergrondthread in `server.py` verlaagt vervolgens elk uur het
  setpoint met de geconfigureerde `ramp_per_uur`, tot de doeltemperatuur is
  bereikt. De laatste stap wordt per batch bijgehouden in
  `cold_crash_laatste_stap`, dus onderbrekingen (app gesloten, server
  herstart) halen hun achterstand automatisch in.
- `settings_coldcrash_desc` in alle 5 talen bijgewerkt om het nieuwe gedrag
  te beschrijven.

## [1.8.99] — 2026-04-23

### Changed — Instellingen-pagina: multi-column layout op brede schermen

De Instellingen-content zat met een `max-w-2xl` cap (672px), waardoor
op een breed scherm alle cards smal onder elkaar stonden met veel lege
ruimte rechts.

- Max-width cap verwijderd; content gebruikt nu de volledige beschikbare
  breedte naast de linker-navigatie.
- Op schermen ≥1280px (xl) stromen de cards in 2 kolommen via
  CSS `columns: 2`. Elke card krijgt `break-inside-avoid` zodat hij
  niet over de kolom-grens splitst.
- Brede cards (Auditlog, Accijnstarieven per jaar, Goederenstroom-AGP,
  Batch-taken) krijgen `[column-span:all]` zodat ze over beide kolommen
  blijven — dat zijn de secties met een brede tabel of horizontale
  flow die te smal zou worden in een enkele kolom.
- Op mobiel/tablet/desktop-tot-1280px blijft alles 1-koloms (zoals
  voorheen), zonder regressies.

## [1.8.98] — 2026-04-23

### Added — Accijnstarieven per jaar + impact-rapport

Accijnstarieven kunnen nu per jaar worden vastgelegd. Elke batch gebruikt
bij berekening automatisch het tarief van het brouwjaar (fallback:
root-level tarief). Historische berekeningen blijven dus correct wanneer
het tarief mid-jaar of met terugwerkende kracht wijzigt.

- **Nieuwe tab-card "💶 Accijnstarieven per jaar"** in Instellingen →
  Financieel, onder de bestaande accijns-card. Tabel met kolommen jaar,
  €/hL×ABV%, €/hL basis, €/hL×Plato, notitie.
- **📊 Impact-knop** per jaar: opent een modaal rapport dat elke batch
  van dat jaar herberekent met het voorgestelde nieuwe tarief en toont:
  oude accijns, nieuwe accijns, verschil per batch, en totaal. Kleurcode:
  rood = bijbetalen, groen = retour. Inclusief CSV-export en print.
- **Retro-situatie support**: handig als de bieraccijns met
  terugwerkende kracht stijgt of daalt — je ziet meteen wat er per batch
  nog verschuldigd is of terug te ontvangen.
- `AccijnsInst.tarieven_historie: AccijnsTariefJaar[]` — nieuw veld.
  `tariefVoorDatum(inst, datum)` helper kiest het geldende tarief.
  `accijnsCalcBatch` en alle relevante callers (App.tsx, AgpPage,
  BestellingenPage, tankAccijnsWaarde, agpOverzicht, agpValueAt) kijken
  nu naar het jaar van de batch.
- `berekenAccijnsImpact(batches, inst, jaar, nieuwTarief)` helper
  produceert het impact-rapport.

### Changed

- **Inkoop-factuurbijlagen** verhuizen terug van **Bedrijf** naar
  **Financieel** (accounting-bewaarplicht hoort bij de financiële
  administratie).

### Fixed

- `saveTarieven`/`resetTarieven` wisten voorheen het hele `accijnsInst`
  object; nu wordt `tarieven_historie` en andere velden behouden.

## [1.8.97] — 2026-04-23

### Changed — Cold-crash preset verhuist naar Brouwerij-tab

Cold-crash is conceptueel een brouwproces­instelling (doeltemperatuur,
ramp-snelheid) vergelijkbaar met de conditioneren-duur in Planning-
defaults — dat de trigger-knop via een HA-climate-call loopt is een
implementatie­detail. De card is daarom verhuisd van **Home Assistant**
naar **Brouwerij**, direct onder Planning-defaults. HA-sectie bevat nu
alleen nog de pure integratie (sensoren, climate/dimmer/switch entities).

## [1.8.96] — 2026-04-23

### Changed — Instellingen-pagina herindeling

De Instellingen-pagina had door recente uitbreidingen 9 tabbladen en een
paar dubbele `activeSection`-blokken, waardoor sommige kaarten op een
onlogische plek stonden. Navigatie is teruggebracht naar 8 heldere tabs:

- **🏭 Brouwerij** — branding, tanks, planning-defaults
- **🏢 Bedrijf** *(nieuw)* — bedrijfsgegevens, factuurlogo,
  factuurvelden, verzendkosten, inkoop-factuurbijlagen-download
- **💶 Financieel** — accijns, BTW-periode, BTW-tarieven, AGP,
  GN-codes (uit eigen tab hierheen)
- **🔗 Koppelingen** — Brewfather, WooCommerce, Claude AI
- **🏠 Home Assistant** — sensoren, climate, dimmers, switches,
  cold-crash
- **🗂 Categorieën** *(nieuw)* — ingrediënttypen, kostensoorten,
  mutatielog-opruim (drie losse tabs samengevoegd)
- **📋 Batch-taken** — ongewijzigd
- **⚙️ App** — thema, taal, data import/export, backup, audit

Geen dubbele `activeSection`-blokken meer. Geen verwijderde
functionaliteit — alle kaarten verhuisd naar hun logische tab.
Nieuwe i18n-sleutels `settings_bedrijf` en `settings_categorieen`
toegevoegd in alle 5 talen.

## [1.8.95] — 2026-04-23

### Added — Tanktijd berekenen uit vergistingsprofiel + conditioneren-basis

De tanktijd op zowel Planning als Batch-info kan nu berekend worden vanuit
het vergistingsprofiel van de batch plus een instelbare conditioneren-duur.

- **Instellingen → Brouwerij → Planning-defaults**: nieuw card met
  `Conditioneren-duur` (dagen, default 14). Dit is de basis die bij de
  som van de vergistingsstappen wordt opgeteld.
- **Batch-info**: naast het tanktijd-invoerveld verschijnt een 🔢 Bereken
  knop. Klikken zet tanktijd = som(vergistingsprofiel.tijd + ramp/24) +
  conditioneren-dagen (afgerond naar boven). De tooltip toont de splitsing.
  Knop is disabled als er geen vergistingsprofiel is. Het invoerveld
  blijft vrij editeerbaar — de gebruiker kan de berekende waarde altijd
  overschrijven.
- **Planning-tabel**: zelfde 🔢 knop inline naast de tanktijd-cel, zodat
  je meerdere batches achter elkaar kunt berekenen zonder naar Batch-info
  te navigeren.
- Nieuwe data-key `planning_instellingen` + opgenomen in Excel-backup
  export/import.
- Nieuwe type `PlanningInst` + utility-functies `sumVergistingDagen()`
  en `berekenTanktijd()` in `src/utils/calculations.ts`.

## [1.8.94] — 2026-04-23

### Changed — Tankkaart: metingen nu boven klimaatpaneel

De volgorde op elke tankkaart op het Dashboard is aangepast zodat de
frequent gebruikte meet-acties bovenaan staan:

1. Tank visueel + batch-info
2. SG-voortgangsbalk
3. + Meting toevoegen
4. Klimaatpaneel (setpoint/HVAC) + vergistingsschema + cold-crash knop

Voorheen stond het klimaatpaneel tussen tank-info en SG-voortgang in.

## [1.8.93] — 2026-04-23

### Added — Tank climate control, vergistingsschema & cold-crash op Dashboard

Het Dashboard laat nu per tank met een gekoppeld climate-apparaat een
compacte controlepaneel zien. Daarnaast is er een cold-crash preset dat
centraal geconfigureerd wordt.

- **Climate op tankkaart**: huidige temperatuur + setpoint + HVAC-modus
  direct bedienbaar vanuit het Dashboard. Elke 60s ververst gelijk met
  de bestaande sensor-refresh.
- **Vergistingsschema**: toont alle stappen uit `batch.vergistingsprofiel`
  met de actieve stap gehighlight, hoeveel dagen er verstreken zijn en
  hoeveel er nog gepland staan (inclusief "gepland verlopen"-markering).
  Met een dropdown of ◀/▶ knoppen kun je direct naar een andere stap;
  bij doorklikken wordt het setpoint meteen naar het climate-apparaat
  gestuurd.
- **Cold-crash preset** in Instellingen → Home Assistant: doeltemperatuur
  (°C) + ramp-snelheid (°C/uur). De waarden worden getoond op de
  tankkaart naast de cold-crash knop.
- **Cold-crash knop** per tank (als er een climate gekoppeld is): zet
  het climate-setpoint direct naar de doeltemperatuur, wijzigt de batch
  naar status `Conditioneren` en slaat `cold_crash_datum`, `_target` en
  `_ramp` op de batch op voor audit/trace.
- Batch-type: nieuwe velden `vergisting_stap_idx`, `vergisting_stap_start`,
  `cold_crash_datum`, `cold_crash_target`, `cold_crash_ramp`.
- Nieuwe data-key `coldcrash_instellingen` + toegevoegd aan Excel-backup
  (export en import) zodat instellingen meereizen.

## [1.8.92] — 2026-04-23

### Changed — HA entity-picker: zoekveld, type-filter en PWM-herdefinitie

Opvolger van 1.8.91. Twee verbeteringen:

- **Zoek- en typefilter**: elke entity-dropdown (sensor, climate, light, switch)
  heeft nu een zoekveld erboven dat filtert op entity_id én friendly name.
  Voor elk domein met meerdere `device_class`-waarden komt er bovenin ook
  een dropdown "Alle types" om bv. alleen temperature-sensoren te tonen.
  Het aantal gefilterde/totaal wordt in de placeholder getoond.
- **Dimmers als PWM i.p.v. lamp**: het `light`-domein wordt in brouwsetups
  vooral gebruikt als PWM-regeling (hitte-elementen, regelbare pompen,
  ventilatoren) — niet voor verlichting. Sectie hernoemd naar
  "Dimmers (PWM)", slider-label naar "Vermogen (PWM duty)", placeholders
  passen daarbij. De onderliggende HA-service-calls blijven identiek
  (`light.turn_on` met `brightness_pct`).

## [1.8.91] — 2026-04-23

### Added — Home Assistant: Climate, Dimmers & Switches

De Home Assistant-koppeling ondersteunde tot nu toe alleen temperatuur­sensoren
(lezen). Vanaf deze versie kunnen ook **klimaatapparaten**, **dimbare
verlichting** en **switches** gekoppeld én **bestuurd** worden vanuit
Instellingen → Home Assistant.

- **Climate** (thermostaten, koelcellen, HVAC): koppeling per entiteit,
  optioneel aan een tank; setpoint (`set_temperature`) en HVAC-modus
  (`set_hvac_mode`) direct instellen; "Auto setpoint" om het
  vergistingsprofiel te volgen.
- **Lampen & dimmers**: aan/uit en helderheidsslider (0–100%) via
  `light.turn_on` / `light.turn_off`; min%/max% om de slider te begrenzen
  (bijv. een warmtelamp nooit boven 60%).
- **Switches**: `switch.turn_on`, `switch.turn_off` en `toggle` voor pompen,
  ventilatoren, verwarming en andere brouwapparatuur.
- **Entity-discovery**: een "Entiteiten ophalen"-knop per domein vult een
  dropdown met alle beschikbare entities (geen handmatig typen meer nodig).
- **Security**: de HA-proxy (`/api/homeassistant/_service/<domain>/<service>`)
  heeft een strikte whitelist op toegestane services en valideert dat het
  entity_id in het juiste domein zit.
- Instellingen zitten in dezelfde `ha_instellingen` key en reizen dus
  automatisch mee in de Excel-backup.

## [1.8.90] — 2026-04-23

### Changed — Eén unified batch-takensysteem (vervangt 4 losse systemen)

In een batch werden voorheen vier aparte "af te vinken"-lijsten getoond:
hygiëne-checklist, brouwdag-checklist, botteldag-checklist en CCP-monitoring.
Dat leverde vier configuratieplekken in Instellingen en vier secties in de
batch-weergave op.

Vanaf deze versie is dat één systeem geworden: **Batch-taken**. Elke taak is
ofwel een aanvink-item (`check`) of een numerieke meting met limieten
(`meting`). Taken worden in zelfgekozen groepen gezet (bv. Voorbereiding,
Brouwdag, Botteldag, Kritische controlepunten) en samen getoond in één sectie
per batch. De CCP-afwijking → automatische CAPA-flow blijft identiek.

- Nieuwe data-keys: `batch_taken_items`, `batch_taken_groepen`.
- Nieuwe instellingensectie: "Batch-taken" (vervangt "Hygiëne" + "Checklists").
- Nieuw batch-veld: `taken_checks: Record<number, boolean>`.
- Bestaande gebruikers: bij eerste load worden hygiëne-items, brouwdag- en
  botteldag-checklists en CCP-definities automatisch samengevoegd tot het
  nieuwe model; afgevinkte items en metingen blijven behouden.
- Oude data-keys blijven op de server staan voor veiligheid (read-only).
- Backup (Excel): nieuwe sheets `BatchTakenItems` en `BatchTakenGroepen`.

## [1.8.89] — 2026-04-23

### Added — Live alcoholpercentage uit SG-metingen + expliciet accijns-ABV

Op het batch-detailpaneel toont de sectie "Gistingsvoortgang" nu het
actuele alcoholpercentage, berekend uit de SG-metingen tijdens de
vergisting (formule: `ABV = (OG − FG) × 131.25`). Zolang de gisting
loopt wordt het gemarkeerd als *voorlopig*.

Daarnaast staat naast de berekende waarde een duidelijk invoerveld
**"ABV voor accijns"** dat direct schrijft naar `batch.ABV` — het veld
dat `accijnsCalcBatch` gebruikt voor de accijnsberekening. Een
"Neem over"-knop kopieert de berekende waarde één-op-één naar het
accijnsveld.

- **Frontend** (`src/pages/BatchesPage.tsx`): nieuwe berekening- en
  invoerrij in de fermentatie-progressiesectie; gebruikt
  `berekenLiveABV` om OG (of eerste SG) en laatste SG-meting te
  combineren.
- **Utils** (`src/utils/calculations.ts`): nieuwe helpers `berekenABV`
  (OG/FG → %) en `berekenLiveABV` (batch + metingen → actuele ABV met
  bron-indicatie).
- **i18n**: 8 nieuwe sleutels in nl/en/de/fr/es.

## [1.8.88] — 2026-04-22

### Fixed — Logo's raken niet meer weg bij Excel-backup import

Voorheen schreef `excelExport` de logo's wél als argument door, maar ze
belandden niet in het Instellingen-sheet (het oude compromis "te groot
voor cellen"). Bij import werd `instMap['app_logo']` dus `undefined` en
liet de `|| null`-fallback het bestaande logo wissen.

- **Export** (`src/utils/excel.ts`): `app_logo` en `factuur_logo`
  worden als base64 in het Instellingen-sheet geschreven. Bij base64
  groter dan de Excel-cel-limiet (~32767 chars) wordt de string
  opgesplitst in chunks van 30 000 tekens (`app_logo__0`,
  `app_logo__1`, …).
- **Import**: nieuwe `readLogo(key)` leest het logo uit een enkele cel
  óf voegt de chunks weer aaneen. Ontbreekt de sleutel volledig in de
  backup, dan retourneert het `undefined` zodat `doImport` het
  bestaande logo ongemoeid laat (eerder werd dat naar `null` gezet).
- Backward compatible: oudere backups zonder logo-velden overschrijven
  niets meer, en backups met één enkele logo-cel blijven leesbaar.

---

## [1.8.87] — 2026-04-22

### Added — Aanpasbare brouwdag- en botteldag-checklists
- **Instellingen → Checklists**: nieuwe sectie waar de items van de
  Brouwdag- en Botteldag-checklist volledig aanpasbaar zijn. De
  standaardlijst (12 brouwdag- + 9 botteldag-items) staat vooringevuld,
  maar items kunnen worden verwijderd, hernoemd (klik op een item om te
  bewerken), herschikt met pijltjes omhoog/omlaag, en nieuwe items
  kunnen worden toegevoegd. Knoppen voor "Terugzetten naar standaard"
  per checklist. De per-batch checklist op de detailpagina gebruikt
  automatisch de ingestelde items.
- Nieuwe datasleutels `brouwdag_checklist` en `botteldag_checklist`
  (incl. Excel-backup/restore).

---

## [1.8.86] — 2026-04-22

### Added — Batch-ingredienten koppelen aan voorraad-ingredienten

- In de batch-detailweergave (ingrediënten-tabel) staat nu naast de
  ingrediëntnaam een koppel-pill. Wanneer de naam niet overeenkomt
  met een voorraad-ingrediënt verschijnt een oranje "Koppelen"-knop
  die een dropdown opent met alle voorraad-ingredienten van het
  juiste type (Mout/Hop/Gist/Suiker/Overig). Bij expliciete koppeling
  verschijnt een blauwe 🔗-pill.
- De koppeling werkt op **groepsniveau**: alle batch-regels met
  hetzelfde `ingredient_id` of dezelfde naam krijgen in één keer de
  nieuwe koppeling. Handig bij meerdaagse dryhops of gefaseerde
  giststortingen waar dezelfde ingredient vaker voorkomt.
- Hergebruikt de i18n-sleutels uit v1.8.85 (`recipe_link_auto`,
  `recipe_link_edit`, `recipe_link_none`).

---

## [1.8.85] — 2026-04-22

### Added — Recept-ingredienten koppelen aan voorraad-ingredienten

- In de recept-detailweergave staat nu een extra kolom "Gekoppeld aan"
  met per rij een koppel-control. Als de recept-ingrediëntnaam exact
  overeenkomt met een voorraad-ingrediënt wordt die automatisch
  getoond; bij afwijkende namen verschijnt een oranje "Koppelen"-knop
  die een dropdown opent met alle ingredienten van het juiste type
  (Mout/Hop/Gist/Overig — voor "Overig" wordt ook "Suiker" getoond).
- `ReceptIngredient` uitgebreid met `ingredient_id?: number | null`.
  De voorraadcheck (`checkStock`) geeft voorrang aan deze expliciete
  koppeling en valt terug op naam-matching voor backward compat.
- Bij de "Brouwen"-actie wordt `ingredient_id` meegegeven aan
  `BatchIngredient`, zodat de batch direct gekoppeld start.
- De Brewfather-sync bewaart gebruikersgekoppelingen: per recept-id
  en per sectie wordt op naam gematcht om `ingredient_id` over te
  nemen van de oude naar de nieuwe receptversie.
- Versie-snapshots zijn alleen-lezen; koppelen kan alleen op de
  huidige versie.
- Nieuwe i18n-sleutels (nl/en/de/fr/es): `recipe_linked_to`,
  `recipe_link_auto`, `recipe_link_edit`, `recipe_link_none`.

---

## [1.8.84] — 2026-04-22

### Added — Brewfather-recept-versies ophalen en tonen

- De Brewfather-sync haalt nu per recept ook de versie-snapshots op via
  `GET /recipes/{id}/versions`. Snapshots worden als aparte, alleen-
  lezen entries onder het hoofdrecept getoond met een collapsible
  versie-lijst en een versie-pill in de detail-header.
- Nieuwe helpers `bfMapRecipe()`, `bfGetRecipeVersions()` en
  `bfGetRecipesWithVersions()` in `src/utils/api.ts`. Versies worden
  in parallelle batches van 10 opgehaald.
- Defensief: als het versies-endpoint niet beschikbaar is (404/403/501),
  slaat de sync dit stil over en toont de melding
  `msg_bf_sync_no_versions`.
- `Recept` interface uitgebreid met `versie`, `versie_id`, `parent_id`,
  `is_huidige` en `versie_datum`. Backward compatible: bestaande
  recepten zonder deze velden gedragen zich als huidige versie, en
  bestaande batch-/productkoppelingen via `recept_id`/`rid` blijven
  matchen op de parent `_id`.
- Brouwen is alleen mogelijk vanaf de huidige versie; snapshots tonen
  een "alleen-lezen" label.
- Nieuwe i18n-sleutels (nl/en/de/fr/es): `recipe_version_current`,
  `recipe_version_snapshot`, `recipe_version_readonly`,
  `recipe_versions_count`, `msg_bf_sync_with_versions`,
  `msg_bf_sync_no_versions`.

---

## [1.8.83] — 2026-04-22

### Added — Brewfather-batchnummer zichtbaar in batch-detail

- In de batch-detail-header wordt nu naast het app-eigen `#batch_nummer`
  ook `BF #brewfather_batch_nummer` getoond (alleen als dat veld
  gevuld is, voorafgegaan door een bullet-scheiding).
- In de info-grid (`BatchesPage.tsx:1309`) is een nieuwe rij
  "Brewfather #" toegevoegd, alleen zichtbaar voor batches die via
  Brewfather zijn geïmporteerd.
- Nieuwe i18n-sleutel `batch_info_bf_batch_nr` in nl/en/de/fr/es.

---

## [1.8.82] — 2026-04-22

### Fixed — Brewfather-sync koppelt geen batches meer verkeerd

Voorheen kon een Brewfather-sync twee verschillende batches per ongeluk
aan elkaar koppelen omdat matching naast `brewfather_id` ook op een
toevallige gelijkenis tussen app-`batch_nummer` en BF-`batchNo`
plaatsvond. Dat overschreef status, OG/FG/ABV, rendement en vergistings-/
maischprofielen van de verkeerde batch en plakte die permanent aan het
verkeerde `brewfather_id` vast.

### Changed — App-eigen batchnummering losgekoppeld van Brewfather

- **Nieuw veld** `brewfather_batch_nummer` (zie `src/types/index.ts`) houdt
  het Brewfather-`batchNo` als losstaande referentie bij; `batch_nummer`
  blijft het app-eigen nummer. Bij bestaande batches vult de sync
  `brewfather_batch_nummer` één keer aan (zonder te overschrijven).
- **Bij nieuwe BF-import** kent de app automatisch een eigen volgnummer
  toe via de gedeelde helper `nextBatchNummer(batches)` in
  `src/utils/calculations.ts` (zelfde logica als de "Nieuwe batch"-knop:
  prefix/jaar/padding behouden, staart met 1 verhoogd).
- **Sync matcht alléén nog op `brewfather_id`** (in `App.tsx` auto-sync
  én `BatchesPage.tsx` `runBfSync`). Zo kan toevallige gelijkenis tussen
  twee onafhankelijke nummerruimten nooit meer leiden tot verstrengelde
  batches.

---

## [1.8.81] — 2026-04-22

### Changed — Fermentatiegrafiek: X-as vanaf Vergisten-moment

- De X-as van de gistgrafiek (`FermentatieGrafiek` in `BatchesPage.tsx`)
  start nu bij het moment dat de batch op **Vergisten** ging, niet bij de
  eerste meting. Bron: eerste `tank_historie`-entry met
  `status='Vergisten'`, fallback `batch.datum`. Zo is de volledige
  fermentatie-aanloop zichtbaar — óók als de eerste meting pas later is
  gedaan.
- Een groene gestippelde verticale lijn met label "Vergisten" markeert
  het startmoment in de grafiek (alleen zichtbaar als het vóór de eerste
  meting ligt en binnen de huidige zoomview valt).
- Nieuwe i18n-sleutel `batch_gist_start` in alle 5 talen.

---

## [1.8.80] — 2026-04-22

### Fixed — Nette afhandeling van rate-limit-fouten (HTTP 429)

- **Server**: de 429-respons (`{"error":"too many requests"}`) bevat voortaan
  een `Retry-After`-header met het aantal seconden tot de oudste request in
  het per-IP-venster vervalt, zodat clients weten hoe lang te wachten.
- **Frontend (`src/utils/api.ts`)**: alle calls naar `/api/data/`,
  Brewfather, WooCommerce, Home Assistant en Claude gaan nu via
  `_fetchWithRetry`, die automatisch opnieuw probeert bij 429 met respect
  voor de `Retry-After`-header (min. 1s, max. 30s). 429-responses tellen
  niet meer mee als sync-fout en de client hamert de server niet langer.
- **UI**: de `SyncDot` heeft een nieuwe oranje pulserende status
  **rate_limited** met de tooltip "Te veel verzoeken — even wachten"
  (5 talen), zodat de gebruiker onderscheid ziet tussen een echte
  verbindingsfout en tijdelijke throttling.

---

## [1.8.79] — 2026-04-18

### Added — Auto-invul batchnummer bij nieuwe batch
- Het veld **Batch #** wordt bij het aanmaken van een nieuwe batch
  automatisch ingevuld met het volgende opeenvolgende nummer, afgeleid
  van de meest recente bestaande batch. De numerieke staart wordt met 1
  verhoogd met behoud van prefix en zero-padding (bv. `B-2026-012` →
  `B-2026-013`). Werkt zowel voor de gewone "Nieuwe batch"-knop als voor
  batches die vanuit een recept worden aangemaakt. Fallback bij een lege
  lijst: `B-{huidigjaar}-001`.

---

## [1.8.78] — 2026-04-18

### Added — Visuele tank-bezetting + slimme tank-keuze in batchformulier
- **PlanningPage**: de oude gegroepeerde "Tank-planning" is vervangen door
  een horizontale Gantt-achtige tijdlijn. Één rij per tank, bars met de
  bezetting per batch (datum → datum + tank_dagen). Kleuren markeren de
  status: Gepland (amber), Vergisten (groen), Conditioneren (paars).
  Gestippelde rand betekent dat er geen `tank_dagen` is ingevuld en er een
  default van 14 dagen wordt getoond. Lopende batches in Vergisten/
  Conditioneren tellen mee, niet alleen de geplande.
- **BatchesPage** (nieuw-/bewerk-formulier):
  - Tank-dropdown toont naast elke tank of hij vrij is of bezet door welke
    batch (met bezettingsperiode) — gebaseerd op datum-overlap, niet meer
    alleen "is er ergens een actieve batch".
  - Nieuw veld **Tanktijd (dgn)** naast Tank en Datum; wordt opgeslagen
    als `batch.tank_dagen`.
  - Inline waarschuwing onder de tank-dropdown als de geselecteerde tank
    overlapt in de planning.
  - Bij opslaan: confirm-dialog bij niet-blokkerende datum-overlap (Gepland);
    harde block blijft voor actief gebruik (Vergisten/Conditioneren) zoals
    voorheen.
- i18n: nieuwe sleutels `plan_status_gepland`, `plan_status_vergisten`,
  `plan_status_conditioneren`, `plan_tank_legend_schatting`,
  `plan_tank_schatting`, `plan_geen_tanks`, `tank_vrij`, `tank_bezet`,
  `tank_overlap_waarschuwing`, `err_tank_overlap` (nl/en/de/fr/es).

---

## [1.8.77] — 2026-04-18

### Fixed — Gist-grafiek: data van verwijderde batch niet meer zichtbaar op nieuwe batch
- `removeBatch` (BatchesPage) cascade-ruimt nu alle aan de batch gekoppelde
  records op: `afvullingen`, `gist_metingen`, `carbonatie_sessies`,
  `verlies_registraties`, `ccp_metingen` en batch-log-entries. Voorheen bleven
  deze achter met `batch_id` dat verwees naar de verwijderde batch.
- `newId` hergebruikt het laagste vrije id, dus een nieuw aangemaakte
  (geplande) batch kon het id van een eerder verwijderde batch overerven,
  waardoor oude gistmetingen plotseling in de gist-grafiek van de nieuwe
  geplande batch verschenen. Cascade-cleanup voorkomt deze "spookdata".

---

## [1.8.76] — 2026-04-18

### Fixed — Planning behoefte: reeds afgeboekte ingrediënten niet meer meegeteld
- `aggregateBatchNeeds` negeert nu `batch_ingredienten` met
  `afgeboekt: true`. Die items zijn al gededuceerd uit de voorraad en horen
  niet meer als "nodig" in de bestellijst/planning te verschijnen. Dit
  voorkomt dat ingrediënten van een reeds gebrouwen batch per ongeluk bij
  de behoefte van een geselecteerde geplande batch opgeteld leken.

---

## [1.8.75] — 2026-04-18

### Changed — Planning: tank-toewijzing + tanktijd per brouwdag
- Nieuw veld `tank_dagen` op Batch: geplande tank-bezetting in dagen.
- **PlanningPage** lijstweergave: brouwdag, tank en tanktijd zijn nu
  inline-bewerkbare invulvelden. Een extra kolom "Tank vrij op" toont de
  afgeleide einddatum (`datum + tank_dagen`).
- Nieuwe sectie **"Tank-planning"** groepeert de geplande brouwsels per
  tank met hun bezettingsperiode (start → eind) en dagen, zodat je in
  één oogopslag ziet wanneer welke tank bezet is.
- i18n-sleutels `plan_tank_tijd`, `plan_tank_vrij_op`, `plan_tank_planning`,
  `plan_zonder_tank`, `plan_dagen` in nl/en/de/fr/es.

---

## [1.8.74] — 2026-04-18

### Added — Planningsmodule: brouwagenda + bestellijst
- **DashboardPage**: nieuwe sectie "Brouwagenda" toont de eerstvolgende 8
  geplande brouwsels (status `Gepland` met `datum ≥ vandaag`). Klik op een
  regel opent de Planning-pagina met die batch vooraf-geselecteerd.
- **Nieuwe Planning-pagina** (`src/pages/PlanningPage.tsx`) met twee
  weergaven: maand-grid (7×6, maandag-eerst) en lijst. Multi-select van
  geplande brouwdagen via checkboxes plus "Alles deze maand" / "Selectie
  leegmaken"-shortcuts. Zoek in de lijstweergave op biernaam.
- **Behoefte vs voorraad**: voor de geselecteerde batches wordt de
  aggregaat-ingrediëntbehoefte per categorie (mout/hop/gist/overig)
  afgezet tegen de huidige voorraad (som van actieve lots).
  Eenheidverschillen worden automatisch omgerekend waar mogelijk;
  incompatibele eenheden krijgen een waarschuwing.
- **BestellijstModal** (`src/components/BestellijstModal.tsx`): bekijkbare
  lijst met alleen de tekorten, gegroepeerd per categorie, met laatste
  leverancier uit de meest recente lot. Sessie-lokale "besteld"-checkboxes.
- Nieuwe helpers in `src/utils/calculations.ts`: `scaleRecipeNeeds`,
  `aggregateBatchNeeds`, `compareNeedsToStock`.
- Navigatie: nieuwe submenu-entry "Planning" onder "Brouwerij".
- i18n-sleutels (`nav_planning`, `plan_*`) toegevoegd in nl/en/de/fr/es.

---

## [1.8.73] — 2026-04-18

### Added — BTW-aangifte indienen + dashboard-signalering openstaande aangiftes
- Nieuwe data-key `btw_aangiftes` (array van `{periodeKey, ingediend_datum,
  bedrag}`), opgenomen in Excel-backup/-import.
- **BoekhoudingPage**: openstaande BTW-periode-kaart krijgt nu een knop
  "Aangifte ingediend". Daarna verandert de status naar "Ingediend"
  (amber) en verschijnt een koppel-selector met een voorgesteld-match-
  groep voor banktransacties binnen € 1 van het aangifte-bedrag (BTW
  wordt afgerond op hele euro's). MT940-import koppelt automatisch een
  debittransactie met dezelfde tolerantie.
- **DashboardPage**: nieuwe oranje stat-cards "BTW-aangifte open" en
  "Accijnsaangifte open" verschijnen alleen als de afgelopen periode
  resp. afgelopen maand nog niet als ingediend is gemarkeerd. Klik
  navigeert naar de boekhouding.
- i18n-sleutels toegevoegd in nl/en/de/fr/es.

---

## [1.8.72] — 2026-04-18

### Changed — SearchInput met loep-icoon + uniforme knopmaat Producten
- `SearchInput` toont nu links een loep-icoon (inspringing via `pl-9`) —
  alle zoekvelden in de app krijgen dit vanzelf.
- Placeholder `ph_product_zoek` vereenvoudigd naar "Zoek product" (nl/en/
  de/fr/es).
- `btn_wc_push_stock`-knop op ProductenPage heeft nu dezelfde hoogte en
  padding als de `+ Product`-knop (`px-4 py-1.5 text-sm rounded-lg`).

---

## [1.8.71] — 2026-04-18

### Changed — ProductenPage in BatchesPage-stijl
- Titel en actieknoppen (inclusief `+ Product`) staan nu rechtsboven boven de
  lijst, consistent met BatchesPage.
- Lijst is omgezet van thumbnail-kaarten naar compacte rij-weergave met
  `flex-1 min-w-0` detail-pane, `w-60` sidebar en mobile back-knop.
- Gearchiveerde producten verhuizen van checkbox-toggle naar ingeklapt
  `SectionHeader`-blok onderaan de lijst.
- Logboek staat nu als volledig-brede sectie onder de lijst i.p.v. in de
  smalle sidebar.
- Knoplabel `btn_nieuw_product` genormaliseerd naar `+ Product` in nl/en/de/
  fr/es.

---

## [1.8.70] — 2026-04-18

### Changed — Uniforme sectieheaders & zoekbalken
- Nieuwe UI-primitives `SectionHeader` en `SearchInput` in `src/components/ui/`.
- Alle klikbare sectieheaders gebruiken nu dezelfde afgeronde bruine `t-hdr`
  balk met links één roterend `▶` en extra info rechts zonder achtergrondkleur.
- Alle zoekvelden op Recepten, Batches, Ingrediënten, Producten en HACCP
  delen dezelfde stijl (border, padding, focus-ring).
- **AccijnsPage**: maand-kaart-header is niet meer groen/amber afhankelijk van
  status; de statuspill blijft semantisch gekleurd maar staat rechts in de
  headerbalk.
- **BatchesPage**: emoji's 🍺, 🛢, 🫙, 🖨, ↪ verwijderd uit de batch-detail-
  header en knoplabels.
- **Dashboard**: navigatieheaders (open bestellingen, HACCP-widget, actieve
  batches) tonen nu het links-roterende `▶` in plaats van `→` rechts.

---

## [1.8.69] — 2026-04-17

### Added — S-5: Negatieve-voorraad-signalering
- **DashboardPage**: nieuwe rode stat-card "Negatieve voorraad" die alleen
  verschijnt als er één of meer voorraadposities met een negatief saldo zijn.
  Klik navigeert naar de voorraadverloop-pagina.
- **VoorraadverloopPage**: nieuwe tab **Controle negatieve voorraad** met
  detaillijst (batch #, product, verpakking, locatie, voorraad) en een
  **CSV-export**-knop. Toont uitleg over oorzaken (uitlevering groter dan
  voorraad op locatie, onjuiste verplaatsingen, dubbele afboekingen) en
  suggereert correctie via inventarisatie of mutatie-aanpassing.
- **utils/calculations.ts**: nieuwe helpers `voorraadPerLocatieRaw()` (zonder
  normalisatie naar 0) en `getNegatieveVoorraadPosities()` bouwen op de
  bestaande `voorraadPerLocatie`-logica; geen nieuwe data-stores nodig.
- Vertaald in alle 5 talen (nl/en/de/fr/es).

---

## [1.8.68] — 2026-04-17

### Added — S-4: Brouwdag- & botteldag-checklists (HACCP Bijlage A.1 / A.2)
- **BatchesPage**: twee nieuwe checklists per batch, uitklapbaar en standaard
  ingeklapt. De **brouwdag-checklist** (12 items — A.1) verschijnt in de
  `Brouwen`-fase naast de bestaande hygiëne-checklist. De **botteldag-checklist**
  (9 items — A.2) verschijnt bij de afvul-/botteling-stap.
- Voortgang wordt per batch opgeslagen in de nieuwe velden `brouwdag_checks`
  en `botteldag_checks` op `Batch` (beide `Record<number, boolean>`) en via
  de bestaande Excel-backup automatisch meegenomen.
- Elk item (vinken/ontvinken/reset) logt naar de audit-trail.
- Routinekarakter — helpend, niet blokkerend voor batch-statuswijzigingen.
- **constants.ts**: `DEFAULT_BROUWDAG_CHECKLIST` (12) en
  `DEFAULT_BOTTELDAG_CHECKLIST` (9) met i18n-labelKeys.
- Vertaald in alle 5 talen (nl/en/de/fr/es).

---

## [1.8.67] — 2026-04-17

### Added — M-1: Bijzondere mutaties (vermis / intern gebruik / vernietiging)
- **ProductenPage**: het afboek-modaal kreeg tabbladen per reden. Voor de reden
  **vernietiging** is een Douane-compliance-paneel toegevoegd met verplichte
  velden: toestemming Douane (checkbox), toestemmingsdatum, kenmerk/referentie
  en minimaal één bewijsbijlage (foto of PDF). Zonder deze velden kan de
  afboeking niet worden opgeslagen.
- Bewijsmateriaal wordt via `/api/upload/{filename}` op de add-on-server
  opgeslagen. Toegestane formaten: PDF, JPG, PNG, GIF, WebP, TIFF, BMP,
  HEIC/HEIF (video niet ondersteund — expliciet alleen in-app, geen
  automatische Douane-e-mail).
- **types/index.ts**: Afboeking uitgebreid met `toestemming_douane`,
  `toestemming_datum`, `kenmerk_douane` en `bijlagen: AfboekingBijlage[]`;
  nieuwe `AfboekingBijlage`-interface.
- Audit-log registreert iedere vernietigings-afboeking met verwijzing naar
  de bijlagen.
- Vertaald in alle 5 talen (nl/en/de/fr/es).

---

## [1.8.66] — 2026-04-16

### Added — Bierverlies-registratie module
- Nieuwe "Verliesregistratie" sectie op de batch-detailweergave waar verlies
  per bron (tankrest, leidingrest, schuim, monsters, afgekeurde flessen,
  overig) met datum, liters en notitie kan worden vastgelegd.
- Per batch tonen we het totaal geregistreerde verlies, het afgeleide verlies
  (liter_vergist − totaal afgevuld) en het nog-niet-toegewezen deel, plus een
  uitsplitsing per bron.
- Het kostprijsblok toont onder "Verlies" een klikbare snelkoppeling naar de
  registratie-sectie. De kostprijs per liter blijft afgeleid van het
  werkelijk afgevulde volume.
- Nieuwe data-sleutel `verlies_registraties` (patroon van `gist_metingen` /
  `carbonatie_sessies`); opgenomen in Excel-backup en -restore.
- Vertaald in alle 5 talen (nl/en/de/fr/es).

---

## [1.8.65] — 2026-04-16

### Added — Dashboard: HACCP taken widget
- Nieuwe widget op het dashboard toont achterstallige en vandaag-te-doen
  schoonmaaktaken direct, zonder naar de HACCP-pagina te hoeven navigeren.
- Per taak is een **Uitvoeren**-knop beschikbaar die een inline formulier opent
  (Uitgevoerd door, Opmerking, CIP-cyclus) — analoog aan de bestaande inline
  gistmeting op tankkaarten.
- Open CAPA's worden eveneens in de widget getoond met status-badge.
- Bij alle taken bijgewerkt toont de widget een groene "Alles bijgewerkt ✓" staat.
- De widget-header is klikbaar en navigeert naar de volledige HACCP-pagina.
- Vertaald in alle 5 talen (nl/en/de/fr/es).

---

## [1.8.64] — 2026-04-16

### Fixed — Bestellingen: verwarrende dubbele "Annuleren" knoppen
- In de bevestigingsdialoog voor het annuleren van een bestelling stonden twee
  knoppen met exact dezelfde tekst "Annuleren". De bevestig-knop toont nu
  "Ja, annuleren" zodat duidelijk is welke knop de bestelling daadwerkelijk
  annuleert en welke de dialoog sluit.

---

## [1.8.63] — 2026-04-15

### Added — Carbonisatie: tanktemperatuur uit HA-sensor
- **BatchesPage**: in de Carbonisatie-sectie wordt de actuele tanktemperatuur
  nu automatisch gebruikt als pre-fill wanneer er een Home Assistant-sensor
  aan de tank van de batch gekoppeld is. Een **🌡 HA: x.x°C** knop onder het
  tanktemperatuur-veld neemt de meting met één klik over.
- **Placeholder**: het invoerveld toont de live sensorwaarde als placeholder
  zodat de gebruiker direct ziet welke temperatuur de tank heeft.
- **i18n**: nieuwe sleutel `carb_use_sensor_tooltip` (NL/EN/DE/FR/ES).

---

## [1.8.62] — 2026-04-15

### Added — Carbonisatie per batch (CO₂ + carb stone of kopdruk)
- **BatchesPage**: nieuwe **Carbonisatie**-sectie in de `Conditioneren`-fase
  per batch. Brouwer kiest methode (carb stone of kopdruk), doel-CO₂ in vols
  en tanktemperatuur. De app berekent live de benodigde **kopdruk in bar +
  PSI** (Henry's-law lineaire benadering) én het benodigde **CO₂-gewicht** in
  gram (opgelost + totaalverbruik incl. verliesfactor). Dit laat een brouwer
  met een weegschaal onder de fles werken zonder Zahm-Nagel meter.
- **Live indicator** tijdens een actieve sessie: groen / geel / rood naast
  het verbruikt-CO₂-veld — vergelijkt de werkelijke gewichtsname tegen het
  doel (±10% groen, ±25% geel, >25% rood).
- **Standaard CO₂-volumes per bierstijl** (case-insensitive `includes` op
  `batch.stijl`): Pils/Lager/IPA → 2.5, Weizen → 3.2, Stout → 2.0, Saison →
  3.0, Cider → 3.5 (fallback 2.5). Pre-fillt het doel-veld bij start.
- **Sessie-historie**: tabel onder de actieve sessie met alle voltooide en
  afgebroken sessies (datum, methode, doel, druk, verbruikt CO₂, gemeten,
  duur, status). Eén actieve sessie per batch tegelijk.
- **Verpakt-overgang**: bij `Conditioneren → Verpakt` waarschuwt de app als
  er geen voltooide carbonisatie is geregistreerd. Niet blokkerend.

### Data
- Nieuwe datasleutel `carbonatie_sessies` (array). Volgt het `gist_metingen`-
  patroon: gepersisteerd in `/data/carbonatie_sessies.json`, opgenomen in
  Excel-backup als sheet `CarbonatieSessies`, audit-log via entiteit
  `Carbonatiesessie`.
- Nieuw type `CarbonatieSessie` in `src/types/index.ts`.

### Helpers (calculations.ts)
- `carbDrukBar(vols, tempC)` — lineaire Henry's-law benadering (±0.05 bar
  in 0–10 °C / 1.8–3.8 vols)
- `co2GramOpgelost(vols, L)` — opgeloste massa via `1.9632 g/L per vol`
- `co2GramTotaalVerbruik(vols, L, verlies)` — opgelost × (1 + verlies)
- `barToPsi(bar)` — eenheidsconversie
- `defaultCarbVols(stijl)` — pre-fill via `CARB_DEFAULT_VOLS` lookup

### i18n (nl/en/de/fr/es)
- Nieuw: 41 `carb_*`-sleutels (titel, methode, doel, indicatorlabels,
  status, knoppen, bevestigingsdialogen).

## [1.8.61] — 2026-04-14

### Added — Voorraad per locatie + locatie-keuze bij picken
- **ProductenPage**: elke afvulling toont nu per locatie hoeveel er beschikbaar
  is (bv. `AGP: 20×`, `Magazijn: 10×`) als pills onder de regel. Voorraad in AGP
  krijgt een paarse badge, voorraad buiten AGP een blauwe.
- **Picking modal (BestellingenPage)**: bij elke pick-regel verschijnt een
  locatie-dropdown waarin de gebruiker kan kiezen uit welke voorraad-locatie
  het bier gepakt wordt. De opties tonen de huidige beschikbare hoeveelheid
  per locatie. "Automatisch" laat het systeem zelf kiezen (niet-AGP eerst,
  dan AGP) — bestaand gedrag.
- **Validatie**: bij het opslaan van picks wordt gecontroleerd of de gekozen
  locatie voldoende voorraad heeft; anders foutmelding met locatie-naam.
- **`BestellingPick.bron_locatie_id`**: nieuw optioneel veld; bij order
  afronden wordt de `Uitlevering` met deze locatie aangemaakt (accijns wordt
  alleen geboekt als de gekozen locatie AGP is).

### i18n (nl/en/de/fr/es)
- Nieuw: `picking_bron_locatie`, `picking_locatie_auto`,
  `err_locatie_voorraad_ontoereikend`, `lbl_agp_voorraad`,
  `lbl_niet_agp_voorraad`.

---

## [1.8.60] — 2026-04-14

### Changed — "Uitslaan" terminologie opschonen
Volledige rename van de verkoop-entiteit naar `Uitlevering` conform de AGP-definitie:
"Uitslaan = bier uit de AGP halen" (via uitlevering óf verplaatsing AGP → niet-AGP).

- **Datamodel**: `Uitslag` → `Uitlevering`, `TypeUitslag` → `TypeUitlevering` met nieuwe
  waarde `'intern'`. `AccijnsRecord.uitslag_id` → `uitlevering_id`,
  `bron: 'uitslag'` → `'uitlevering'`. `EADDocument.uitslag_id` → `uitlevering_id`.
- **Afboeking**: reden `'intern_gebruik'` verwijderd — verhuisd naar de
  uitlevering-flow mét accijnsboeking (`type_uitlevering = 'intern'`).
- **AgpPage**: bij AGP → niet-AGP verplaatsing wordt nu ook een `voorraad_log`
  entry met type `'uitslaan'` aangemaakt (dit is óók AGP-exit).
- **VoorraadPage**: misleidende instructie "Sla bier uit via de Batches pagina"
  verwijderd uit de leegstaat.
- **UI-labels**: "Uitgeslagen" → **"Uitgeleverd"** in verkoopcontext
  (ProductenPage-tegel, VoorraadPage, BatchesPage, AfvullenPage, DashboardPage).
  AGP-context behoudt terecht "Uitslag/Uitgeslagen voorraad".
- **Backup (Excel)**: sheet `Uitslagen` → `Uitleveringen`, met fallback-migratie
  voor oude backups.
- **Data-migratie**: one-shot bij app-load — oude `uitslagen`-sleutel wordt
  omgezet naar `uitleveringen`, `AccijnsRecord`-velden worden hernoemd, en
  `intern_gebruik`-afboekingen worden geconverteerd naar uitleveringen mét
  accijnsboeking. Beveiligd met een localStorage-flag `brewadmin_migrated_uitlevering_v1`.

### i18n (nl/en/de/fr/es)
- Nieuw: `lbl_product_uitgeleverd`, `voorraad_uitgeleverd`, `batch_stat_uitgeleverd`,
  `filling_summary_uitgeleverd`, `stock_date_uitgeleverd`, `stock_no_uitgeleverd`,
  `lbl_units_uitgeleverd`, `lbl_type_uitlevering`, `ead_gekoppelde_uitlevering`,
  `type_uitlevering_intern`.
- `stock_no_uitgeleverd` bevat geen verwijzing meer naar de Batches-pagina.
- `stock_archive_count` gebruikt nu "gearchiveerd" i.p.v. "uitgeslagen".

---

## [1.8.59] — 2026-04-14

### Added — Voorraad per locatie zichtbaar bij picken + uitgeslagen-tegel
- **Picking modal**: per afvulling-optie wordt nu de voorraadverdeling per locatie
  getoond (bv. "AGP: 20, Magazijn: 10"). Per reeds toegevoegde pick-regel
  verschijnt onder de regel een kleine info-tekst met de huidige verdeling.
- **ProductenPage**: extra KPI-tegel "Uitgeslagen" naast Beschikbare voorraad,
  toont totaal aantal uitgeslagen eenheden per product.
- Nieuwe helper `voorraadPerLocLabel(a)` in `BestellingenPage` die compact
  voorraad per locatie weergeeft.

### Changed — Naamswijziging "Voorraad buiten AGP" → "Uitgeslagen voorraad"
- Sectie-titel op AGP-pagina hernoemd in alle 5 talen
- Bijbehorende empty-state melding aangepast

### i18n
- Nieuw: `lbl_product_uitgeslagen`, `picking_voorraad_per_locatie` in
  nl/en/de/fr/es

---

## [1.8.58] — 2026-04-14

### Added — Historische gemiddelden op AGP-tegels
- Nieuwe tegel "Totale accijnswaarde AGP" (verpakt + tank)
- Onder elke accijnstegel staan nu kleine subregels met:
  - Gemiddelde waarde van vorige maand
  - Gemiddelde waarde van dit jaar
  - In januari ook het gemiddelde van vorig jaar (omdat dit jaar nog kort is)
- Tegellabels expliciet voorzien van "in AGP" / "(AGP)" zodat duidelijk
  is dat de waarden over de accijnsgoederenplaats gaan
- Nieuwe helpers `agpValueAt(datum,...)` en `gemAgpInPeriode(start,end,...)`
  in `calculations.ts` die de AGP-waarde reconstrueren uit historische
  events (afvullingen, uitslagen, verplaatsingen, afboekingen)

---

## [1.8.57] — 2026-04-14

### Changed — AGP als top-level menu + correctie tank-statussen
- AGP-overzicht verplaatst van Accijns-tab naar eigen pagina in hoofdmenu (`AgpPage`)
- TANK_STATUSSEN gecorrigeerd: `Vergisten` (i.p.v. `Gisten`) — tanks met bier in vergisting waren onzichtbaar
- Afvulling-veldnamen genormaliseerd: gebruikt nu `hoeveelheid`/`inhoud_per_eenheid` met fallback op `aantal`/`inhoud_liter` — verpakte voorraad werd niet getoond

---

## [1.8.56] — 2026-04-14

### Added — AGP-inzicht & verplaats-flow
- Nieuw `Locatie`-model met `is_agp`-vlag; standaardlocatie "AGP" wordt automatisch geseed
- Nieuw `Verplaatsing`-model voor stockmutaties tussen locaties (met automatische accijnsboeking bij vertrek uit AGP)
- Nieuw tabblad **AGP** in Accijns-pagina toont voorraad en accijnswaarde van bier in tank (geschat ABV uit OG) en verpakt
- Verplaats-modal: stock buiten AGP halen → genereert AccijnsRecord met bron `'verplaatsing'`
- Locatiebeheer-modal: locaties toevoegen, hernoemen, verwijderen (AGP beschermd)
- Verkoop-flow splitst pick per locatie: niet-AGP eerst (geen extra accijns), AGP-deel boekt accijns
- `Uitslag.bron_locatie_id`, `AccijnsRecord.bron`/`verplaatsing_id`, `BestellingPick.uitslag_ids/accijns_ids` toegevoegd
- Locaties + verplaatsingen meegenomen in Excel backup/restore

---

## [1.8.55] — 2026-04-14

### Fixed — Accijns pagina crash
- `getGn(a.batch_id)` → `getGnForRecord(a)` — niet-bestaande functie veroorzaakte runtime error

---

## [1.8.54] — 2026-04-14

### Changed — Inkoop factuur modal
- Label "Aankoopdatum" hernoemd naar "Factuurdatum" in het inkoop factuur formulier
- Bij een betaalde factuur wordt bovenin de modal "Betaald op: [datum]" getoond
- Betaaldatum wordt ook opgehaald uit eerder gekoppelde bankmutaties (bankTransacties + bankKoppelingen fallback)

---

## [1.8.52] — 2026-04-14

### Added — CCP Monitoring in batch detail
- **CCP-sectie** bij de hygiëne-checklist in de batch-detailweergave
- Snel CCP-metingen registreren per batch met dropdown, waarde, datum en uitvoerder
- Automatische limiet-check met visuele groen/rood indicator
- Bij afwijking wordt automatisch een CAPA aangemaakt
- Metingenlog met status per batch
- Badge toont aantal metingen en eventuele afwijkingen

---

## [1.8.51] — 2026-04-13

### Added — NVWA/HACCP Compliance pagina
- **Nieuwe HACCP-pagina** met 9 tabs: Dashboard, Schoonmaak, CCP Monitoring,
  Allergenen, Traceerbaarheid, CAPA, Waterkwaliteit, Ongedierte, Opleidingen
- **Schoonmaakschema**: Definieer terugkerende schoonmaaktaken (dagelijks/wekelijks/
  maandelijks/per batch) met logboek en achterstallig-indicator
- **CCP Monitoring**: Definieer Critical Control Points met grenswaarden, registreer
  metingen per batch. Automatische CAPA-aanmaak bij afwijkingen
- **Allergenenbeheer**: Allergeenmatrix op ingrediënten met automatische per-batch
  allergeendeclaratie afgeleid uit batch-ingrediënten
- **Traceerbaarheidstool**: Trace forward (lot → batch → verpakking → klant) en
  backward (batch → lot → leverancier) met mock recall rapportgenerator
- **CAPA**: Corrigerende acties registratie met statusworkflow (open → in behandeling → afgerond)
- **Waterkwaliteit**: Testregistratie met pH, hardheid, chloor en waarschuwing bij >6 maanden
- **Ongediertebestrijding**: Controle- en waarnemingslogboek
- **Opleidingen**: Medewerkersopleidingen met geldigheid en verloopwaarschuwing
- **Dashboard**: Compliance-overzicht met kleurgecodeerde statuscards
- **8 nieuwe data keys** voor HACCP-registraties (haccp_schoonmaak_taken, etc.)
- **Excel backup**: Alle HACCP-data meegenomen in export/import
- **i18n**: Alle 5 talen (NL/EN/DE/FR/ES) voorzien van ~120 HACCP-sleutels
- **Allergeen-veld** toegevoegd aan Ingredient type (gluten, gerst, tarwe, etc.)

---

## [1.8.50] — 2026-04-13

### Added — Hygiëne groepen hernoembaar in instellingen
- **Inline hernoemen**: Klik op een groepsnaam in Instellingen → Hygiëne om deze
  te hernoemen. Enter bevestigt, Escape annuleert. Duplicaatnamen worden geblokkeerd.

---

## [1.8.49] — 2026-04-13

### Fixed — Lot-informatie verdwenen door Brewfather-eigenschappen
- **Layout fix**: Het Brewfather-properties blok was een apart flex-item in de
  desktop layout waardoor de lots tabel weggedrukt werd. Nu zitten de lots card
  en het Brewfather blok samen in één `flex-1` wrapper zodat ze verticaal
  gestapeld worden.

---

## [1.8.48] — 2026-04-13

### Added — Filter "Alleen op voorraad" op ingrediëntenpagina
- **Checkbox**: Boven de ingrediëntenlijst staat nu een vinkbox "Alleen op voorraad"
  die ingrediënten zonder voorraad verbergt. Instelling wordt onthouden via `useStore`.

---

## [1.8.47] — 2026-04-13

### Enhanced — Alle Brewfather ingrediënt-eigenschappen ophalen
- **Complete data**: Brewfather ingrediënt sync haalt nu alle beschikbare
  eigenschappen op (`complete=true`): alfazuur, kleur, rendement, vergistingsgraad,
  temperatuurbereik, uitvlokking, herkomst, etc.
- **bf_props veld**: Extra Brewfather-eigenschappen worden opgeslagen in `bf_props`
  op het Ingredient object (behalve voorraad, THT en productiedatum).
- **Detail weergave**: Bij het selecteren van een ingrediënt worden alle
  Brewfather-eigenschappen getoond in een compact grid onder de lots tabel.
- **i18n**: Labels voor 30+ Brewfather-veldnamen in alle 5 talen.

---

## [1.8.46] — 2026-04-13

### Fixed — Gist afboeken eenheidsconversie (stuk/stuks/pkg)
- **Bug fix**: Bij het afboeken van gist in een batch kwam de foutmelding
  "Kan stuk niet omrekenen naar stuks". De eenheden `stuk`, `stuks` en `pkg`
  zijn nu als equivalente count-eenheden geregistreerd in `UNIT_BASE`.
- **Data fix**: Brewfather batch import gebruikte `'stuk'` als eenheid voor
  gist, gewijzigd naar `'stuks'` (de standaard eenheid in de app).

---

## [1.8.45] — 2026-04-13

### Added — Brewfather ingrediënten import + voorraad push
- **Ingrediënten sync**: Nieuwe "Sync Brewfather" knop op de ingrediëntenpagina
  importeert alle ingrediënten (fermentables, hops, yeasts, miscs) vanuit
  Brewfather's inventory API. Deduplicatie op `brewfather_id` of naam.
- **Type mapping**: Brewfather fermentable subtypes worden correct gemapt
  (Grain/Extract → Mout, Sugar/Honey → Suiker, Adjunct/Juice → Overig).
- **Voorraad push**: Per ingrediënt met Brewfather-koppeling kan de totale
  voorraad gepusht worden naar Brewfather via PATCH API.
- **Server PATCH proxy**: Nieuwe `_bf_proxy_patch()` route in server.py
  voor write-operaties naar de Brewfather API.

---

## [1.8.44] — 2026-04-13

### Fixed — Kostensoort in inkoop popup op ingrediëntenpagina
- **Bug fix**: De kostensoort-dropdown in de inkoop boeken popup op de ingrediëntenpagina
  gebruikte altijd de standaard kostensoorten in plaats van de aangepaste instellingen.
  De `kostenSoorten` prop wordt nu correct doorgegeven van App → IngredientenPage → InkoopFactuurModal.

---

## [1.8.43] — 2026-04-13

### Added — HA User Login Tracking & Audit Trail Gebruiker
- **Login-tracking**: Bij het openen van de app wordt automatisch gedetecteerd
  welke Home Assistant gebruiker ingelogd is (via `window.__hass.user`).
  Er wordt een audit trail entry aangemaakt met actie "Ingelogd" (met 5-min dedup).
- **Automatische gebruiker in audit trail**: Alle bestaande audit entries krijgen
  nu automatisch de naam van de ingelogde HA-gebruiker mee via `setAuditUser()`.
- **Gebruiker-kolom in audit trail**: De audit trail tabel in Instellingen toont
  nu een "Gebruiker" kolom zodat zichtbaar is wie elke actie heeft uitgevoerd.
- **HAUser type**: Nieuw `HAUser` interface (id, name, is_admin, is_owner) als
  voorbereiding op toekomstig accountbeheer en restricties.
- **i18n**: Nieuwe vertaalsleutels voor login-tracking in alle 5 talen.

## [1.8.42] — 2026-04-13

### Added — Hygiëne checklist in audit trail
- **BatchesPage**: Elk afvinken/ongedaan maken van een hygiëne-item per batch
  wordt nu gelogd in de audit trail, inclusief groep- en itemnaam.
- Ook de "checklist reset" actie wordt gelogd.

## [1.8.41] — 2026-04-13

### Fixed — Build error: esbuild `as` casts in parameter defaults
- Verwijderd `as any[]` / `as any` type casts uit destructured parameter defaults
  in 7 pagina-bestanden. Esbuild ondersteunt deze syntax niet in default values.

## [1.8.40] — 2026-04-13

### Added — Uitgebreide audit trail logging
- **Alle pagina's** loggen nu mutaties naar de audit trail via `logAudit()`:
  - BatchesPage (11): status, tank, aanmaken, bewerken, afvullen, metingen
  - IngredientenPage (21): ingrediënt/lot CRUD, correcties, afboeken, ontvangst
  - InstellingenPage (31): tanks, credentials, thema, taal, accijns, BTW, hygiëne, ingTypes
  - BoekhoudingPage (22): in-/verkoopfacturen, klanten, bankkoppelingen, kapitaal
  - ProductenPage (9): producten, artikelen, WooCommerce sync
  - BestellingenPage (9): orders, picks, afronden, annuleren, vrije regels
  - AccijnsPage (5): aangifte status, maand betaald, e-AD documenten
  - StatiegeldPage (3): verpakkingen, creditnota's
  - InventarisatiePage (3): inventarisaties aanmaken/afronden
  - DashboardPage (2): gistmetingen
  - ReceptenPage (2): Brewfather sync
- **118 logAudit calls** in totaal, waardoor elke data-mutatie in de app
  wordt vastgelegd met entiteit, actie, omschrijving en timestamp.

## [1.8.39] — 2026-04-13

### Fixed — Race condition HA gist_metingen sync
- **api.ts**: `useStore` retourneert nu een derde `refresh()`-functie die
  server-data ophaalt en lokaal bijwerkt **zonder** terug te posten naar de
  server. Voorkomt dat de periodieke sync lokale wijzigingen overschrijft.
- **App.tsx**: HA gist_metingen periodic sync gebruikt nu `refresh()` in
  plaats van de save-functie. Dit voorkomt de race condition waarbij net
  toegevoegde metingen werden overschreven met verouderde server-data.

## [1.8.38] — 2026-04-13

### Fixed — Brewfather sync overschrijft handmatige status niet meer
- **App.tsx / BatchesPage.tsx**: Brewfather sync kan batchstatus alleen nog
  *vooruit* zetten in de lifecycle (Gepland→Brouwen→Vergisten→Conditioneren→
  Verpakt→Gesloten), niet meer achteruit. Voorkomt dat handmatige statuswijzigingen
  (bijv. "Conditioneren") worden teruggedraaid naar een eerdere Brewfather-status
  (bijv. "Vergisten").
- **api.ts**: `_syncErrors` reset verplaatst naar na `r.ok` check, zodat
  foutstatussen niet gemaskeerd worden.

## [1.8.37] — 2026-04-13

### Fixed — Caching-problemen opgelost
- **server.py**: `Cache-Control: no-store` header toegevoegd aan alle API-responses,
  `Cache-Control: no-cache, must-revalidate` aan de SPA HTML-response. Voorkomt
  dat browsers verouderde data of een oude app-versie serveren.
- **api.ts**: `modified` flag in `useStore` reset nu na succesvolle server-sync,
  zodat server-updates niet permanent genegeerd worden na een lokale wijziging.
- **api.ts**: `_syncErrors` teller reset naar 0 bij succesvolle sync, zodat de
  sync-indicator (SyncDot) niet permanent op fout blijft staan na een tijdelijke
  netwerkstoring.
- **api.ts**: `Cache-Control: no-cache` header toegevoegd aan fetch-calls om
  browser-caching van API-requests te voorkomen.

## [1.8.36] — 2026-04-13

### Fixed — Dubbel puntje gistgrafiek header
- **BatchesPage**: Groen pulserend bolletje vervangt nu de ▶ chevron bij actieve
  vergisting, zodat er geen twee puntjes naast elkaar staan.

## [1.8.35] — 2026-04-13

### Changed — Alleen handmatige metingen tellen in header
- **BatchesPage**: Aantal metingen in gistgrafiek header telt alleen handmatige
  metingen, niet de automatische.

## [1.8.34] — 2026-04-13

### Fixed — Actief-bolletje gistgrafiek header
- **BatchesPage**: Pulserend groen bolletje terug bij "Actief" indicator in de
  gistgrafiek header (was verloren gegaan bij t-hdr omzetting).

## [1.8.33] — 2026-04-13

### Changed — Automatische metingen zonder punten in grafiek
- **BatchesPage**: Automatische metingen (server-side) tonen alleen de lijn in de
  gistgrafiek, geen puntjes. Handmatige metingen behouden hun punten.

## [1.8.32] — 2026-04-13

### Changed — Server-side automatische gistingsmetingen
- **server.py**: Automatische 10-minuut temperatuurmetingen draaien nu server-side
  in een achtergrondthread, onafhankelijk van of de app open is in de browser.
- **App.tsx**: Client-side auto-fetch verwijderd; periodieke sync (5 min) haalt
  server-side metingen op zodat ze zichtbaar worden in de UI.

## [1.8.31] — 2026-04-13

### Fixed — Vergistingsgrafiek header kleurstelling
- **BatchesPage**: Header van de gistgrafiek gebruikt nu `t-hdr` themastyling
  (was `bg-gray-50` grijs) met `→` pijl, consistent met alle andere secties.

## [1.8.30] — 2026-04-13

### Added — Product & SKU selectie bij afvullen
- **BatchesPage**: Verplicht productveld toegevoegd aan het afvulformulier. Een
  batch kan nu naar verschillende producten afgevuld worden.
- **BatchesPage**: Automatische SKU-weergave op basis van product + verpakking
  combinatie. Als geen SKU bestaat, kan deze inline worden aangemaakt.
- **BatchesPage**: Inline nieuw product aanmaken via simpel naamveld.
- **BatchesPage**: Product- en SKU-kolom toegevoegd aan afgevulde voorraad-tabel.
- **ProductenPage**: Voorraadberekening prefereert nu `afvulling.product_id`
  boven `batch.product_id` voor nauwkeurigere productkoppeling.
- **BestellingenPage**: Picking-logica uitgebreid met `afvulling.product_id`.
- **Types**: `product_id` en `artikel_sku` toegevoegd aan Afvulling interface.

## [1.8.29] — 2026-04-12

### Changed — Tank in batch header
- **BatchesPage**: Huidige tank wordt getoond in de batch header (naast
  batchnummer/stijl) met een icoontje (🫙 fermentatie, 🛢 barrel). Alleen
  zichtbaar als de batch actief in een tank zit (status Vergisten/Conditioneren).

## [1.8.28] — 2026-04-12

### Improved — Batch info UI responsive + gistingsvoortgang
- **BatchesPage**: Header-knoppen wrappen nu op mobiel (status dropdown
  full-width, compactere knoppen).
- **BatchesPage**: Gistingsvoortgangsbalk (SG progress) is nu zichtbaar in de
  batch-detailweergave, identiek aan het dashboard — altijd zichtbaar boven de
  inklapbare info-sectie.
- **BatchesPage**: Batch info-sectie is standaard ingeklapt.
- **BatchesPage**: Kostenoverzicht grid is responsive (1 kolom op mobiel,
  2 kolommen op tablet+).

## [1.8.27] — 2026-04-12

### Fixed — Vergistingsprofiel duur uit Brewfather
- **api.ts**: `bfGetRecipes()` gebruikte `actualTime` (unix-ms-timestamp) als
  fallback voor `stepTime` — hierdoor werden vergistingsstappen weergegeven als
  bijv. 1775858400000 dagen i.p.v. 14 dagen. Fallback verwijderd.
- **App.tsx / BatchesPage.tsx**: Bij Brewfather-sync wordt het vergistings- en
  maischprofiel nu ook bijgewerkt voor reeds geïmporteerde batches.
- **App.tsx**: Eénmalige data-sanitizer die bij het laden corrupte `tijd`-waarden
  (>365) in bestaande batches herstelt.

## [1.8.26] — 2026-04-11

### Changed — Barrel cradle en bunghole
- **DashboardPage**: `BarrelVisual` heeft nu een compactere, gebogen
  cradle die met dezelfde straal als het vat meeloopt — de bovenkant van
  de wieg volgt de onderkant van de cirkel in plaats van een plat
  trapezium eronder. De cradle is zo'n 2/3e lager dan voorheen.
- **DashboardPage**: de bunghole zit nu als een ellips bovenop het vat
  (op de top van de cirkel) in plaats van op de voorkant, wat het
  perspectief vanaf de voorkant natuurlijker maakt.

## [1.8.25] — 2026-04-11

### Changed — Barrel vanaf de voorkant
- **DashboardPage**: `BarrelVisual` is opnieuw getekend als een ronde
  kopkant gezien vanaf de voorkant — een cirkel met een donkere metalen
  hoepel eromheen, houten duig-naden binnen de kopkant, en een bunghole
  bovenin. De vloeistof vult het vat als een horizontale chord door de
  cirkel. Een trapezoidale houten wieg houdt het ronde vat vast.

## [1.8.24] — 2026-04-11

### Added — Tank-geschiedenis per batch
- **BatchesPage**: nieuwe sectie "Tank geschiedenis" in het batch-info
  blok toont alle tanks waarin de batch heeft gezeten, gestapeld van oud
  naar nieuw. De onderste regel is de huidige tank en telt dagen vanaf
  het moment van verplaatsen (start dus op 0).
- **Batch-interface**: nieuw veld `tank_historie` met entries
  `{tank, from, to?, status}`. `handleMoveTank` en het bewerken van de
  tank via het edit-formulier werken de historie automatisch bij.
  Legacy-batches zonder historie krijgen een gesynthetiseerde eerste
  entry op basis van `batch.datum` + `batch.tank`.
- **DashboardPage**: het "X dagen in tank"-label op de tankkaart gebruikt
  nu de tijd sinds de laatste verplaatsing in plaats van de brouwdatum —
  direct na een move staat de teller op 0.

### Fixed — Brewfather vergistingsprofiel in batches
- `bfMapBatch` in `utils/api.ts` las `s.actualTime` (een unix
  ms-timestamp, bijv. `1775858400000`) als de geplande duur in dagen,
  waardoor het vergistingsprofiel op de batchpagina absurd hoge waarden
  toonde. Nu wordt `s.stepTime` gebruikt — dezelfde bron als de
  recept-mapping — zodat de waarden overeenkomen met wat in het recept
  staat (bijv. 14 d, 2 d).

## [1.8.23] — 2026-04-11

### Fixed — Dashboard tankvormen
- **Bright tank**: de poten zijn nu recht in plaats van licht naar buiten
  hellend, matching de stijl van de fermentor.
- **Barrel**: het houten vat ligt nu horizontaal op een cradle met twee
  driehoekige steunen in plaats van rechtop te staan. De metalen hoepels
  zijn herschikt als verticale banden, de duigen lopen horizontaal langs
  de lengte van het vat, en de bunghole zit bovenop.

## [1.8.22] — 2026-04-11

### Added — Bright tanks, barrels en verplaatsen tussen tanks
- **Tank-instellingen**: elke tank krijgt een soort (`fermentatie`,
  `bright` of `barrel`). Bij het toevoegen kies je de soort en bestaande
  tanks kunnen achteraf omgeschakeld worden via een dropdown.
- **Batch verplaatsen**: in de batch-header verschijnt een
  `↪ Verplaatsen`-knop wanneer de batch in status *Vergisten* of
  *Conditioneren* staat. De inline picker toont alle beschikbare tanks
  (inclusief de soort) en respecteert tank-bezetting. Bij verplaatsen
  van een fermentatietank naar een bright tank of barrel wisselt de
  batch automatisch naar *Conditioneren*. De verplaatsing wordt
  gelogd onder `gewijzigd`.
- **Dashboard**: bright tanks krijgen een rechtopstaande drukketel met
  twee koepels en een drukmeter; barrels worden weergegeven als houten
  vat met duigen en metalen hoepels. Fermentatietanks behouden de
  bestaande conische vorm.

## [1.8.21] — 2026-04-11

### Fixed — Hygiëne-instellingen
- **InstellingenPage**: hygiënegroepen worden nu opgeslagen met het juiste
  veld `naam` (i.p.v. `label`), waardoor toevoegen, weergeven en verwijderen
  van groepen weer correct werkt. De duplicaat-check leest eveneens uit
  `naam`. Nieuwe groepen en items krijgen automatisch een `volgorde`-veld,
  consistent met de defaults.
- **BatchesPage** hygiëne-checklist: groepskoppen en log-referenties tonen
  nu `group.naam` in plaats van het niet-bestaande `group.label`, zodat
  groepsnamen niet meer als `undefined` verschijnen.

## [1.8.20] — 2026-04-09

### Fixed — Productnaam in Voorraadverloop
- **VoorraadverloopPage** toont nu de productnaam (via `product_id`) in plaats van de batchnaam in het gereed product-overzicht. Fallback op `biernaam` en `naam` als er geen product gekoppeld is.

## [1.8.19] — 2026-04-09

### Fixed — Uniforme paginaheaders
- **ProductenPage**: header gebruikt nu standaard `h2 text-gray-800` i.p.v. accentkleur `h1`.
- **VoorraadverloopPage**: paginatitel toegevoegd (ontbrak).
- **InventarisatiePage**: font aangepast naar `text-xl font-bold` (was `text-lg font-semibold`).

## [1.8.18] — 2026-04-09

### Changed — Administratie-menu
- **Administratie-dropdown** toegevoegd met Boekhouding, Inventarisatie, Voorraadverloop en Statiegeld als sub-items.
- **Voorraadverloop** pagina nu bereikbaar via navigatie (was eerder niet gerouteerd).
- **Dropdown-logica gegeneraliseerd** — meerdere dropdown-menu's ondersteunen via dezelfde code.

## [1.8.17] — 2026-04-09

### Changed — Navigatie herstructurering
- **Brouwerij-menu** toegevoegd als dropdown met Ingrediënten, Recepten en Batches als sub-items.
- **Navigatie vereenvoudigd** — minder items op het hoogste niveau, logische groepering van brouwerij-gerelateerde pagina's.

## [1.8.16] — 2026-04-09

### Changed — BierVoorraadPage samengevoegd met ProductenPage
- **BierVoorraadPage verwijderd** — voorraadoverzicht, afboeken en logboek zijn nu geïntegreerd in de Producten-pagina.
- **Logboek** met voorraadmutaties (afvullen, uitslaan, afboeken) en WooCommerce sync-log toegevoegd aan ProductenPage.
- **WooCommerce push** knop verplaatst naar de Producten-pagina.
- **Navigatie vereenvoudigd** — "Voorraad" menu-item verwijderd.

## [1.8.15] — 2026-04-09

### Fixed — Picking en kostensoorten
- **Picking-bug opgelost** — orders met verpakkingstype uit productArtikelen ("fles") matchen nu correct met afvullingen die het oude naam-formaat gebruiken ("Fles 33cL") via de verpakkingen-store.
- **GN-code selector** op artikelniveau met beheerbare codes in Instellingen.
- **BTW incl/excl toggle** op verkoopprijs en B2B-prijs bij productartikelen.
- **B2B-prijs** per artikel, met per-orderregel prijstype (Normaal/B2B) bij bestellingen.
- **Verzendkosten** toevoegbaar bij handmatige bestellingen.
- **Negatief afboeken** toegestaan bij voorraadcorrecties.

## [1.8.14] — 2026-04-09

### Changed — Producten-pagina verbeterd
- **ABV, EBC en IBU** toegevoegd als bierkenmerken op het product.
- **Foto upload limiet** verhoogd van 500KB naar 2MB per afbeelding.
- **Voorraad-overzicht geïntegreerd** in productdetailpagina — per verpakkingstype worden afvullingen, gepickt, uitgeslagen, afgeboekt en beschikbaar getoond, inclusief afboekfunctionaliteit.
- **GN-code verwijderd** van Product (blijft op Batch-niveau).

## [1.8.13] — 2026-04-09

### Added — Producten-pagina
- **Product als first-class entiteit** — nieuw concept dat recepten, batches, voorraad en verkoop verbindt.
- **Producten-pagina** — beheer producten met naam, stijl, categorie, productfoto's (max 5), en gekoppelde recepten.
- **Product-artikelen (SKU's)** — per product meerdere verpakkingsvarianten met artikelnummer, EAN, verkoopprijs en BTW%.
- **Kostprijs & marge** — automatische berekening van kostprijs per liter op basis van ingrediënt- en utilitykosten, met marge per SKU.
- **Product-selector in batches** — bij het aanmaken van een batch kan een product worden geselecteerd, waarmee biernaam, stijl en GN-code automatisch worden ingevuld.
- **Automatische migratie** — bestaande biernamen en artikelen worden automatisch omgezet naar Product-entiteiten bij eerste gebruik.
- **WooCommerce-integratie uitgebreid** — voorraadsync en bestellingen werken nu ook met product-artikelen.
- **Excel backup** — producten en product-artikelen worden meegenomen in backup export/import.

## [1.8.12] — 2026-04-09

### Changed — GN-codes bij afvulling + automatische Plato-berekening
- **GN-codes verplaatst naar afvulling** — GN-code wordt nu per afvulling gekozen (niet meer op batch-niveau), omdat het afhankelijk is van het verpakkingsformaat.
- **Nieuwe GN-codes** — 2203 00 01 (kleine verpakking), 2203 00 09 (groot formaat), 2206 (bier-frisdrankmengsel), 2202 91 00 (alcoholvrij bier).
- **Automatische Plato-berekening** — bij het invullen van OG wordt het platogehalte automatisch berekend. Ook bij Brewfather-sync wordt Plato automatisch afgeleid uit OG.

## [1.8.11] — 2026-04-09

### Added — EBC-bierkleur in tankvisualisatie
- **Realistische bierkleur** — de vloeistof in de fermentatietank toont nu de werkelijke bierkleur op basis van de EBC-waarde uit het recept (SRM-kleurtabel, 40 tinten van lichtgeel tot zwart).
- **Fallback** — zonder EBC-waarde valt de kleur terug op blauw (gisting) of amber (conditionering).

## [1.8.10] — 2026-04-09

### Improved — Fermentatietank-visualisatie op dashboard
- **Nieuwe SVG-tank** — de eenvoudige CSS-rechthoek is vervangen door een realistische conische fermentor met cilindervormig lichaam, conische bodem, manway/dome, poten, voetjes en aftapkraan.
- **Metallic gradient** op de tankwand voor een professionele uitstraling.
- **Geanimeerde bubbels** tijdens actieve gisting (status "Vergisten").
- **Vloeistofvulling** met gradient, oppervlaktegolf en percentage-label, geclipped op de tankvorm.

## [1.8.9] — 2026-04-09

### Improved — Security hardening, code cleanup en dode code verwijderd
- **SSRF bescherming** — `_wc_test()` blokkeert nu requests naar private/interne IP-adressen.
- **Error message hardening** — foutmeldingen lekken geen interne details meer naar de client.
- **CSP aangescherpt** — `unsafe-eval` verwijderd uit Content Security Policy.
- **CORS beperkt** — alleen nog `localhost:5173` en `localhost:8099` als trusted origins.
- **Type safety** — 6x `@ts-ignore` in DashboardPage vervangen door correcte `.getTime()` calls.
- **Dode code verwijderd** — ongebruikte `verpKostenLabels` functie verwijderd, `SUPPORTED_LANGS` niet meer geëxporteerd.
- **i18n opgeschoond** — ~236 ongebruikte vertaalsleutels verwijderd uit alle 5 taalbestanden.

## [1.8.8] — 2026-04-09

### Added — Herinnering, 2e herinnering en aanmaning voor verkoopfacturen
- **Vervallen facturen sectie** — boven de factuurlijst verschijnt een rood gemarkeerd blok met alle facturen waarvan de betaaltermijn verstreken is, direct zichtbaar ongeacht datumfilter.
- **Escalatie-actieknoppen** — elke vervallen factuur toont de volgende logische stap: "1e Herinnering" → "2e Herinnering" → "Aanmaning". Klikken genereert direct het PDF-document én past de status aan.
- **Herinnering/aanmaning PDF** — professionele documenten met brouwerijlogo, klantgegevens, factuurreferentie, openstaand bedrag en nieuwe betaaldeadline. Stijl past zich aan op urgentie (oranje/rood).
- **4 statusniveaus** — facturen kunnen nu `open`, `herinnering`, `tweede_herinnering`, `aanmaning` of `betaald` zijn, elk met eigen badge-kleur (oranje → geel → oranje → rood → groen).
- **Dashboard widget** — vervallen facturen verschijnen als aparte widget op het dashboard met een rode teller-badge en overzicht van de eerste 5. Stat card vervangt BTW-openstaand.
- **Datumlogs** — `herinnering_datum`, `tweede_herinnering_datum` en `aanmaning_datum` worden bijgehouden zodat je weet wanneer elke stap is verzonden.
- **Klant factuurhistorie** — ook in de klant-detailweergave zijn de nieuwe statussen en escalatieknoppen zichtbaar.

---

## [1.8.7] — 2026-04-09

### Added — Bijschrift koppelen aan negatieve inkoopfactuur
- **Creditnota leverancier via MT940** — een bijschrift (geld ontvangen) kan nu ook gekoppeld worden aan een inkoopfactuur met negatief totaalbedrag (creditnota). Een tweede dropdown "of creditnota inkoop:" verschijnt automatisch zodra er open negatieve inkoopfacturen bestaan.
- **Auto-matching** — bij het importeren van een MT940-bestand worden bijschriften nu ook automatisch gematcht aan negatieve inkoopfacturen als er geen verkoopfactuur overeenkomt.
- **Wederzijdse uitsluiting** — koppelen aan inkoop wist automatisch de eventuele verkoopkoppeling en vice versa.

---

## [1.8.6] — 2026-04-09

### Fixed — MT940 beginsaldo
- **Beginsaldo correct bij meerdere statements** — bij MT940 bestanden met meerdere bankafschriften werd het beginsaldo overschreven door het beginsaldo van het laatste statement (dat gelijk is aan het eindsaldo van het voorgaande). Nu wordt alleen het eerste beginsaldo bewaard.

---

## [1.8.5] — 2026-04-09

### Fixed — Banktransactie-koppelingen (onthouden)
- **Dropdown toont nu ook betaalde facturen** — als een onthouden koppeling naar een reeds betaalde factuur verwijst, verschijnt deze alsnog in de dropdown
- **Kapitaalstortingen worden nu correct onthouden** — bij herimport van MT940 wordt `gekoppeldKapitaalId` hersteld
- **Knoppen verborgen bij onthouden koppelingen** — "+Nieuwe boeking" en "+Kapitaalstorting" worden niet meer getoond wanneer een boeking al onthouden is
- **Onthouden koppelingen opnieuw koppelen** — ×-knop naast "↩ Onthouden koppeling" badge om een onjuiste koppeling te wissen en opnieuw in te stellen

---

## [1.8.4] — 2026-04-09

### Added — Factuurvelden zichtbaarheid
- **Zichtbare velden op factuur & pakbon** — per veld instellen welke bedrijfsgegevens op facturen en pakbonnen verschijnen (logo, adres, BTW-nr, KvK, IBAN, e-mail, telefoon, betaalblok)
- **Factuurvoorbeeld** — preview-knop in Instellingen → Brouwerij om direct te zien hoe de factuur eruitziet met de huidige instellingen

---

## [1.8.3] — 2026-04-09

### Added — App reset
- **Reset App knop** — alle data wissen en app herstellen naar fabrieksinstellingen via Instellingen → App, met dubbele bevestiging (typ "RESET")

---

## [1.8.2] — 2026-04-09

### Added — Kostensoorten
- **Kostensoorten op inkoopfacturen** — vrije regels op inkoopfacturen krijgen een kostensoort-dropdown (Grondstoffen, Verpakkingsmateriaal, Energie, Huur, Transport, Onderhoud, Marketing, Administratie, Overig)
- **Dynamische Winst & Verlies rapportage** — inkoopkosten worden nu per kostensoort uitgesplitst in plaats van de vaste driedeling ingrediënten/verpakking/overig
- **Aanpasbare kostensoorten** — eigen kostensoorten toevoegen, hernoemen of verwijderen via Instellingen
- **Excel backup** — kostensoorten worden meegenomen in backup export/import

---

## [1.8.1] — 2026-04-09

### Added — AGP-compliance (Accijnsgoederenplaats)
- **e-AD Register** — volledig documentbeheer voor e-AD's, noodprocedures en ontvangstbevestigingen met ARC-nummers, statusverloop (aangemaakt → verzonden → ontvangen → geannuleerd), bestemming, vervoerder en audit trail
- **Voorraadverloop / GPA-rapport** — nieuw tabblad in Boekhouding met per periode (maand/kwartaal/jaar): beginvoorraad + inslagen + productie − uitslagen (binnenland/EU/export) − bijzondere mutaties = eindvoorraad, voor zowel grondstoffen als gereed product; Excel-export
- **Inventarisatiemodule** — eigen pagina voor voorraadtellingen (ingrediënten, bier of volledig); administratieve vs. fysieke voorraad per item, verschilverklaring verplicht, optioneel automatische correcties doorvoeren
- **GN-code en Platogehalte** — beschikbaar op batches en lots; GN-code selecteerbaar uit standaardlijst (2203 00 01/09/10); Platogehalte geïntegreerd in accijnsberekening
- **Type uitslag** — uitslagen registreren nu type (binnenland/intracommunautair/export), bestemming (naam, adres, land), vervoerder en e-AD/ARC-koppeling
- **Accijns-aangifteworkflow** — statusverloop per maand: open → berekend → ingediend → betaald, met datumregistratie per stap
- **Audit trail** — alle wijzigingen aan kritieke entiteiten worden gelogd met tijdstip, entiteit, actie, veldwijzigingen en gebruikersnaam; viewer in Instellingen met filters
- **Geautomatiseerde backups** — dagelijkse server-side backups met AGP-retentiebeleid (dagelijks 30 dagen, wekelijks 1 jaar, maandelijks 7 jaar); backup-overzicht en handmatige trigger in Instellingen
- **Negatieve-voorraadvalidatie** — harde validatie op 4 plaatsen: ingrediëntcorrecties, ingrediëntafboekingen, batchproductie en bestelling-picking
- **Goederenstroomdiagram** — visueel AGP-stroomdiagram in Instellingen (inkoop → opslag → productie → verpakking → opslag → uitslag)
- **Inslag-e-AD koppeling** — lots kunnen nu gelinkt worden aan een ontvangen e-AD via ARC-nummer
- **AGP-instellingen** — AGP-nummer, Douane-nummer en accijns-verantwoordelijke in brouwerijgegevens
- **Versieweergave** — app-versie zichtbaar in Instellingen
- **Stamgegevensvalidatie** — waarschuwing bij ontbrekende GN-code/Platogehalte, duplicaat-preventie ingrediënten
- **Gebruikersidentificatie** — audit trail detecteert HA-gebruikersnaam of valt terug op accijns-verantwoordelijke
- **created_at timestamps** — automatisch op batches, lots, uitslagen en afboekingen

### Changed
- Accijnsberekening ondersteunt nu Plato-tarief naast ABV- en minimum-tarief
- i18n uitgebreid met ~150 keys in alle 5 talen (nl/en/de/fr/es)

---

## [1.7.0] — 2026-03-31

### Added
- **Transactieoverzicht** — nieuw 4e sub-tabblad in Rapporten (Boekhouding) met een chronologisch overzicht van alle inkoop-, verkoop- en accijnsmutaties per dagboek; gefilterd op de ingestelde rapportageperiode; CSV-export en kleurgecodeerde dagboekbadges
- **Alles exporteren als ZIP** — knop in de datumfilter-balk van Rapporten downloadt alle CSV's (W&V, omzet per categorie, inkoop, verkoop, transactieoverzicht) plus HTML-versies van verkoopfacturen en originele inkoop­bijlagen in één ZIP-bestand
- **JSON back-up export/import** — vervangt de Excel import/export in Instellingen → App; exporteert een volledig `brewadmin_backup_YYYY-MM-DD.json` met alle app-data (batches, ingrediënten, lots, recepten, facturen, bestellingen, klanten, instellingen, enz.); importeer een back-upbestand om alle data te herstellen
- **MT940 .swi bestandsformaat** — bankafschriften met de extensie `.swi` (ING/SWIFT) worden nu herkend en geïmporteerd; ook `.940` en `.swift` toegevoegd naast de bestaande `.sta`, `.txt` en `.mt940`
- **PDF bestandsnaam** — gedownloade factuur-PDF's en pakbonnen gebruiken nu het factuur-/pakbonnummer als bestandsnaam in plaats van een timestamp

### Changed
- **Verkoopfacturen als HTML in ZIP** — factuur-HTML kan in de browser worden geopend en via Afdrukken → PDF worden opgeslagen
- Verwijder push-voorraad knop van de VoorraadPage (was duplicaat van WC sync)
- BF JSON-importknop verwijderd van Batches-pagina (Brewfather-sync via API volstaat)
- Losse verkoopfactuur (niet gekoppeld aan bestelling) toegevoegd in Boekhouding

### Fixed
- WC pull-knop kleur gecorrigeerd (bg-purple-600)
- Accijnsrijen in Transactieoverzicht worden alleen getoond bij `betaald = true` (afdracht)
- Diverse responsive verbeteringen op kleine schermen

---

## [1.6.4] — 2026-03-30

### Changed
- **Navigatie volgorde** — Recepten staat nu voor Batches; Voorraad staat voor Bestellingen
- **Logo upload stijl** — App logo gebruikt dezelfde stijl als factuurlogo (gestippelde rand, ✕ overlay knop)
- **Verzendkosten standaard prijs** — Nieuw veld in Instellingen voor een standaard verzendkosten prijs
- **BTW per tarief** verplaatst van inkoop sub-tab naar BTW aangifte pagina (berekend per jaar); inkoop sub-tabs (Facturen / BTW tarief) verwijderd — facturen tabel altijd zichtbaar
- **BTW aangifte invoerhulp** — Rubriek 1a/1b toont nu de totale omzetbelasting voor het geselecteerde jaar (eigen verkoopfacturen + WooCommerce orders)
- **Verkoopfacturen in BTW aangifte** — Waarden worden altijd weergegeven, ook zonder WooCommerce koppeling of eigen facturen in de periode

### Fixed
- Jaar werd naast "Boekhouding" getoond bij BTW aangifte tab — verwijderd
- CSV knop verkoop verplaatst naar het periode-filter bovenaan (consistent met inkoop); koptekst "Eigen verkoopfacturen" verwijderd

---

## [1.6.0]

### Added —
 i18n-translation, Vite/React/TS-migratie, bundled Tailwind, multi-stage Docker build


## [1.5.1]

### Added
- **Invoice scanning with Claude AI** — upload a PDF or image of a purchase invoice and let Claude AI extract the supplier, date, invoice number and all line items (with VAT per line) automatically; a local PDF text-extraction step runs first so no API call is needed for plain-text PDFs
- **PDF viewer in invoice form** — preview the uploaded attachment side by side with the entry form while filling in invoice details
- **Number of units + content per unit** — ingredient lines in the invoice form now support `aantal stuks` × `inhoud per stuk`; this is also extracted during scanning and stored on the invoice record
- **Inline editing of invoice line items** — click any ingredient, packaging or free-form line in the invoice form to edit it in place; no need to remove and re-add
- **BTW toggle (excl / incl)** — each price field in the invoice form has an optional toggle to enter prices including VAT; the exclusive amount is calculated automatically
- **Editable end totals** — the netto, BTW and bruto totals at the bottom of the invoice form can be manually overridden for rounding differences; a recalculate button restores the computed values
- **BTW breakdown per tariff** in the invoice totals section showing the split between 0 %, 9 % and 21 % VAT lines
- **BTW per ingredient type** — default VAT rate can be configured per ingredient type in Settings; automatically pre-filled when adding an ingredient line to an invoice
- **Edit existing purchase invoice** — clicking a row in the Accounting → Inkoop table opens the full invoice form pre-filled with all existing data (supplier, date, line items, attachment); save updates the record in place
- **Ingredient edit & delete** — existing ingredients can be edited (name, type, unit, notes) and deleted directly from the Ingredients page
- **Configurable ingredient types** — add or remove ingredient types (Mout, Hop, Gist, etc.) in Settings; custom types are available throughout the app

### Changed
- **Accounting date filter** defaults to 1 January of the current year instead of the first of the current month, so all invoices for the year are visible immediately
- **Excel import/export** now includes all ingredient and lot fields (lot number, best-before date, price, supplier, invoice number, etc.)
- **Push stock tooltip** no longer states that only stock with paid excise duty is synchronised
- **Collapse/expand arrows** are now consistently positioned on the left throughout the entire app (batch archive, batch info, fill registration, filled stock, archived tags, hidden articles)

### Fixed
- Manually adjusted invoice totals (netto/BTW/bruto overrides) are now correctly saved when booking from both the Ingredients page and the Accounting page
- Modal overlay (blur) now fully covers the sticky navigation bar by rendering via `ReactDOM.createPortal`
- Warning shown in the invoice edit popup when stock movements will not be reprocessed

---

## [1.5.0]

### Added
- **Boekhouding (Accounting) page** — new navigation item and module for purchase invoice management
- **Purchase invoice attachments** — upload PDF or image files (JPG, PNG, WEBP, GIF, TIFF, BMP, HEIC) to individual invoices; download all attachments for a given year as a ZIP
- **Packaging components** — define and manage individual packaging components (bottle, cap, label, etc.) with type, cost per unit and available quantity; assign components with qty-per-unit to packaging types
- **Excise duty declaration view** — grouped month view with month totals, rate per litre display, one-click mark-all-paid per month and collapse/expand per month
- **App branding settings** — customise the app name shown in the navigation bar alongside the logo
- Separate **Webshop** tab in Settings sidebar for WooCommerce configuration
- New server endpoints: `POST /api/upload/<filename>`, `GET /api/file/<filename>`, `POST /api/delete_upload/<filename>`, `GET /api/download_bijlagen/<year>`

### Changed
- Settings → Logo section renamed to **Branding**; now also exposes the app-name field
- Settings sidebar split: WooCommerce moved to its own **Webshop** tab, separate from **Brewery**

---

## [1.4.0]

### Added
- Colour theme system: six themes (Amber, Green, Blue, Slate, Red, Purple) — select in Settings → Appearance
- Subtle per-theme page background tint applied app-wide for a more cohesive feel
- Beer stock page
- Brewfather sync button always visible on the Batches page (disabled when Brewfather is not configured), consistent with the Recipes page
- Clickable logo in the navigation bar (returns to Dashboard)

### Changed
- Complete UI restyle using modern Tailwind design: cards with shadows, rounded corners, improved spacing
- Navigation renamed: "Brewery Admin" → "Dashboard"
- Default header logo replaced with `logo.png` (brewery logo)
- All section headers, modal headers and card tops now use the active theme colour palette
- All hardcoded amber UI elements replaced with theme-aware CSS variables (`--t-accent`, `--t-light`, `--t-pale`, `--t-text`, `--t-btn`, etc.)
- Ingredient and packaging receiving modals merged into one unified form

### Fixed
- Logo in navigation limited to 36 px height to prevent layout overflow
- Page layout no longer shifts when a scrollbar appears (scrollbar-gutter: stable)
- Responsive server-URL field, colour-theme spelling correction, missing translations

---

## [1.3.1]

### Fixed
- Batch status dropdown in the detail header rendered raw Dutch values instead of the active language — now translated via lookup object
- Dashboard tank status badge rendered raw Dutch status — now translated
- Ingredient type column in the batch ingredient list rendered raw Dutch data keys — now translated
- Status `<Badge>` component translated correctly across all pages (batch list, archive, detail info card)
- Packaging type selectors on Ingredients and Batches pages now show translated labels
- Unit selectors (EENHEDEN) on Ingredients and Batches pages now show translated labels
- Ingredient type selectors (ING_TYPES) on Ingredients and Batches pages now show translated labels
- Brewfather status mapping display translated to active language
- HA server status labels and descriptions translated to active language
- Settings: logo upload button, add-row buttons, Excel import/export, log count/clear, hygiene buttons, excise tariff fields and formula label all translated
- Translation object syntax errors (double commas `,,`) fixed — caused all translations to fall back to raw keys

---

## [1.3.0]

### Added
- Internationalisation (i18n): full UI available in Dutch, English, German, French and Spanish
- Separate language files (`lang/nl.js`, `lang/en.js`, `lang/de.js`, `lang/fr.js`, `lang/es.js`)
- Automatic browser/system language detection on first launch — falls back to English if unsupported
- Language selector in Settings → Language (flag buttons, preference stored persistently)
- Custom excise duty formula: define a free-form JavaScript expression in Settings → Excise Duty
  - Available variables: `liter`, `abv`, `hl` (= liter/100), `r1`, `r2`
  - Formula is validated on save and highlighted inline on error
- Mobile collapsible sidebars on Ingredients, Batches, Packaging and Recipes pages — list hides when an item is selected, "← Back to overview" button appears

### Fixed
- Blank page on startup caused by optional catch binding (`catch {}`) not supported by the Babel standalone version in use — fixed to `catch(e) {}`
- "Invalid Date" shown for last sync timestamp — `fmtD` was incorrectly used for full ISO timestamps; switched to `fmtTs`
- WooCommerce stock push incorrectly included releases with unpaid excise duty — now uses `filter` + `every` to check all excise records per release (handles duplicate records)
- JSX fragment (`<>`) not closed correctly in BatchesPage and AfvullenPage after mobile refactor, causing parse errors

---

## [1.2.5]

### Added
- WooCommerce integration: automatically update stock in the webshop on release
- Manual bidirectional sync on the Stock page (↕ WC Sync button): pulls sales from WooCommerce and distributes the difference FIFO across releases
- WooCommerce API settings in Settings (URL, Consumer Key, Consumer Secret, enabled toggle, connection test)
- Hygiene checklist per batch: configurable items with group structure (Preparation, Brewing, Filling, etc.)
- Hygiene check-off actions are now recorded in the batch log

---

## [1.2.0]

### Added
- Article master data per beer + packaging type (SKU, EAN, selling price, VAT)
- Red indicator in released stock for unpaid excise duty
- Tank cards on dashboard enlarged for better readability of status labels
- Brewfather sync extended: brewhouse and mash efficiency, pH values, notes
- Collapsible "Batch info" section on the batches page
- Log now shows all changed fields on batch edits

### Changed
- Excise duty is now tracked per release (via `uitslag_id`)
- Stock archive is included in totals on the stock page

---

## [1.1.0]

### Added
- Released stock with sales tracking per packaging type
- Excise duty calculation and overview
- Archiving of fully sold releases
- Best-before warnings on the dashboard (expired + within 30/90 days)
- Brewfather recipe synchronisation

### Changed
- Navigation extended with Stock and Excise Duty pages

---

## [1.0.0]

### Initial release
- Batch management (create, edit, status changes)
- Ingredients and lots
- Tank overview and occupancy validation
- Home Assistant ingress support
- Data synchronisation via HA API + localStorage fallback

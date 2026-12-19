# Batavieren

Een Batavier vecht zich een naam bij elkaar in Germania Inferior: eerst het woud, dan de Romeinse arena van Nijmegen, en daarna steeds meer gebieden op de reiskaart.

## Opbouw

`src/main.js` start alleen het spel. De rest staat in mappen; schermen kennen elkaar alleen bij naam (`ga("kamp")`), dus er zijn geen kringverwijzingen.

- `src/kern/`: wat elk scherm gebruikt.
  - `schermen.js`: de router. `registreer(naam, open)`, `ga(naam, ...args)`, `bijVertrek(f)` (opruimen) en `hier()` (is dit scherm nog open?).
  - `opslag.js`: de save (versie 5: `voortgang` per gebied, spullen als exemplaren, `vlaggen` voor eenmalige dingen, `overleven`), `migreer()` voor oude saves, `bewaar()`, en `wolk`: de exportcode en de kopie op de server.
  - `instellingen.js`: geluid, stemmen en trillen (per apparaat, niet in de save).
  - `geluid.js`: Web Audio. Effecten (`speel`; `public/audio/auw/1..20.mp3` zijn de kreten als jij geraakt wordt), sfeer (`sfeer("bos"|"arena")`) en ingesproken regels (`zeg`).
  - `podium.js`: het 640×360 podium (geschaald), figuren, poses, portretjes. Op een computer kan er een balk onder voor de knoppen.
  - `verteller.js`: de verteltekst onderin beeld, gelijk met de stem.
  - `menu.js` (en `paneel()` in `schermen.js`): Meer opent als venster over het spel, zodat je daarna verder kunt waar je was. De menuknop bovenin elk podium (geluid, stemmen, Meer, en per scherm extra, zoals Opgeven in een gevecht). Ook met Esc.
  - `dom.js`: kleine hulpjes (`el`, `tween`, …).
- `src/spel/`: zonder graphics-afhankelijkheden waar het kan.
  - `regels.js`: de bouwstenen van een gevecht (data): schadesoorten, wapens, pantser, aanvallen en `maakStrijder`. Een strijder is gewone data (JSON) met een `id`, een `team` ("a" links, "b" rechts), een vak `x`, een `grootte` (een groot monster neemt meer vakken in) en een `besturing` ("speler", "ai" of later "afstand").
  - `strijd.js`: de gevechtsmotor. Twee teams met elk één of meer strijders op een baan van vakken (standaard 9; een gebied kan een grotere arena geven, `baan`, dan zoomt de camera uit). De teams wisselen om de beurt; binnen een team is steeds de volgende aan de beurt, wie knock-out is slaat over. Acties: lopen, rennen (tot 3 vakken), aanvallen, schoppen (duwt 2 vakken weg), verdedigen, uitdagen, rusten, elk met een `doel` (standaard de dichtstbijzijnde vijand). Het publiek is de derde speler: een meter van -100 tot +100. Missen heeft gevolgen: je bouwt focus op (tot 3 punten, meer trefkans en kritiekkans voor je volgende treffer), maar je staat open tot je volgende beurt (de ander raakt je makkelijker en harder, en wie verdedigde slaat meteen terug). Puur en voorspelbaar: al het toeval komt uit een seed (`toeval.js`), elke actie gaat in `g.log`.
  - `ai.js`: hoe een computerstrijder een actie en doelwit kiest (met een eigen toevalsstroom, zodat zijn keuzes de worpen van het gevecht niet verschuiven). Het karakter zit in een `brein` uit `BREINEN` (standaard, woest, voorzichtig, showman, beest): gewichten per soort actie en hoe hij een doelwit kiest.
  - `vaardigheden.js`: speciale aanvallen met kosten en afkoeltijd (`VAARDIGHEDEN`). Elk wapentype geeft er een (`WAPENSOORTEN` in `regels.js`: speer → doorsteek, zwaard → flits, knots → verpletter, bijl → splijt); monsters hebben eigen (vuuradem, staartzwaai, brul). Een vaardigheid krijgt van de motor een klein, veilig gereedschap (`klap`, `duw`, `moe`, `publiek`, `vijanden`) en hoeft de motor zelf niet te kennen.
  - Bazen met **fases**: `fases: [{ onder: 0.35, naam, tekst, stats, vaardigheden, brein, herstel }]` op een strijder. Zakt zijn leven onder de grens, dan verandert hij (één keer per fase) en verschijnt er een aankondiging.
  - `naspel.js`: `speelNa(opzet, acties, { ai })` speelt een gevecht precies na uit seed + acties; computerstrijders kiezen daarbij opnieuw (niet te vervalsen). De basis voor de server als scheidsrechter en voor raids.
  - `toeval.js`: voorspelbaar toeval (mulberry32) met een seed. In `spel/` nooit `Math.random` gebruiken voor iets dat de uitkomst bepaalt.
  - `inventaris.js`: je spullen als losse exemplaren (zie Inventaris hieronder).
  - `mods.js`: eigenschappen van uitrusting (betoveringen, elementen) met haakjes in het gevecht (nu: `drakenvuur` op de drakentand).
  - `winkel.js`: slijtage en repareren, de look van je uitrusting en `vechtwaarden()` (basis + skills + uitrusting).
  - `skills.js`: de skills met xp en levels (zie Skills en kenmerken hieronder).
  - `kenmerken.js`: kenmerken op acties en de aanpassingen die uitrusting en skills daarop geven.
  - `handelingen.js`: kopen, verkopen, repareren, verven en aantrekken; dezelfde code in het spel en op de server.
  - `grootboek.js`: welke delen van de save de server bijhoudt (`GROOTBOEK`).
  - `figuur.js`: de 3D-pixelfiguren (three.js): lichaam met vaste keuzes en lagen eroverheen.
  - `modellen.js`: andere lijven dan mensen (`MODELLEN`, nu de draak). Een model is een rig met dezelfde poses als een mens (`zetPose`, `zetVal`), dus alle animaties werken vanzelf.
  - `vlaggen.js`: `heeftVlag`/`zetVlag` voor dingen die maar één keer mogen (missies, unieke buit).
- `src/data/`: inhoud.
  - `gebieden.js`: de lijst met gebieden en hoe een gebied eruitziet. **Een nieuw gebied**: zie de uitleg bovenin dat bestand.
  - `gebied/woud.js` (gebied 1, met de proloog en de baas), `gebied/noviomagus.js` (gebied 2, de arena), `gebied/later.js` (staan al op de kaart).
  - `kaart.js`: plekken en paden op `/bg/kaart.webp`.
  - `verhaal.js`: alle verteltekst. Een gewijzigde regel heeft een nieuwe opname nodig (`public/audio/stem/<hash>.mp3`, zie `tekstSleutel` en `stemmen.json`); zonder opname is er alleen tekst.
  - `tegenstanders.js`: de arena; na de laatste komen ze sterker terug.
  - `monsters.js`: monsters en bazen die geen mens zijn (de draak Nidhögg): waarden, schubben als vast pantser, vaardigheden, fases.
  - `missies.js`: eenmalige missies op het missiebord in het kamp (wanneer ze opengaan, wie meevecht, de beloning).
  - `modi/`: **spelmodi**. `ga("gevecht", gebied, n)` met een getal (arena), `"vrij"`, of `{ modus: "missie", id }` / `{ modus: "overleven" }`. Een modus (`MODI` in `modi/index.js`) geeft `ploeg()` (vijanden, bondgenoten, je leven), `titel`, `baan`, `intro`, `uitslag` en `opgeven`; het gevechtsscherm zelf weet niets van missies. `golven.js` maakt de golven van Overleven (puur, getest).
- `src/data/items.js`: de catalogus: alle soorten spullen (naam, prijs, look, waar te koop, tabblad).
- `src/schermen/`: titel, proloog, maker, kamp, winkel, uitrusting (je inventaris), reis (de kaart), gevecht (algemeen; het gebied doet intro en uitslag), meer en ranglijst.

### De UI: één vaste indeling

Alles staat **in het beeld**, ook op een telefoon (liggend): je strijder blijft altijd zichtbaar en niets staat eronder. Scrollen is het laatste redmiddel. Elk scherm op het podium heeft dezelfde vaste plekken (zones), die `podium()` aanmaakt:

```
┌ ui.links: terug, titelbord, geld …                 ui.rechts: strijder, menu ☰ ┐
│ ui.paneel: paneel links of rechts van je strijder            ui.rail: afdelingen │
└ ui.onder: actiebalk met grote knoppen (wijkt als er een paneel open is)          ┘
```

Een scherm vult ze met onderdelen: `zet(ui.links, terugKnop(…), titelbord("ARMAMENTARIUM"), geld(save))`, `ui.rechts.prepend(knop("", f, { icoon: "gezicht" }))` (de menuknop staat er al), `zet(ui.rail, rail(AFDELINGEN, actief, kies))`, `zet(ui.onder, knop("Kaart", f, { icoon: "kaart" }))`. Alle maten (knophoogte, letters, ruimte) komen uit een paar variabelen in `ui/ui.css` (`--knop`, `--pix`, `--tekst`, `--gat`) die meeschalen met de hoogte van het scherm: duimvriendelijk op een telefoon, niet te groot op een computer.

**Als app op een telefoon of tablet** (`kern/app.js`): geen kop, het spel vult het hele scherm (het beeld past erin; ernaast een vage versie van de achtergrond, waar de knoppen staan) en de eerste tik zet het op volledig scherm (Android). Op een iPhone kan dat niet vanuit Safari: daar zet je het op je beginscherm (`public/manifest.webmanifest`, `display: fullscreen`), dan start het zonder balken. Het menu heeft een schakelaar Volledig scherm.

- `src/ui/`: bouwstenen voor schermen.
  - `onderdelen.js`: de indeling (`indeling`, `zet`) en de onderdelen: `knop()` (met pixel-icoon en kleine tekst eronder), `terugKnop()`, `titelbord()`, `geld()` (munt met bedrag; werkt zichzelf bij en laat +/− zien), `chip()`, `rail()`, `tabs()`, `keuzes()` (een rij keuzeknoppen), `stalen()` (kleurvakjes), `schakelaar()` (aan/uit), `lijstrij()` (een rij in een lijst: plaatje, titel, regel eronder, iets erachter), `tegel()` (een grote tegel naar een plek, met een plaatje of icoon), `zijpaneel()`, `venster()`, `balk()` (een rij met een balkje), `zweef()` (zwevende tekst) en `bordje()`.
  - `pixel.js`: alle pixel-iconen (munt, wapens, pantser, kaart …) als lijstjes letters; een nieuw icoon is één regel, daarna werkt `icoon("naam")` overal.
  - `ui.css`: de stijl van de onderdelen en de app-modus.
  - `stats.js`: alle getallen in beeld: `itemStats()`, `strijderStats()` (met ▲▼ als je iets past), `uitrustingLijst()`.
  - `strijder.js`: het strijderscherm (`toonStrijder(scherm, save)`): je strijder om te draaien, met alle getallen en je uitrusting.
  - `draaifiguur.js`: een strijder die je met muis of vinger ronddraait. `draaitafel.js`: ronddraaiende plaatjes van losse items (`buildItem` in `figuur.js` bouwt alleen het ding zelf).
- `src/ui/hud.js`: de HUD tijdens een gevecht. Houten borden met hartjes in het woud, vaandels met een amfora in de arena; leven en uithouding altijd als getal. Op een telefoon staan de knoppen in beeld (alleen liggend), op een computer in een balk eronder.
- `worker/index.js`: de server. Bewaart de save bij een exportcode (een Durable Object per speler, alleen een hash van de code). `POST /api/nieuw`, `GET/PUT /api/spel` met header `X-Code`. Bij elke PUT zet hij een samenvatting in de ranglijst (één Durable Object `Ranglijst` met een SQLite-tabel): `GET /api/ranglijst?soort=sterk|actief`.
- `scripts/check.js`: speelt duizenden gevechten en controleert de balans (ook dat het eerste gevecht in het bos kort blijft: jij hebt daar minder leven en uithouding, `PROLOOG_SPELER` in `gebied/woud.regels.js`, en de kale man maar 18 leven), of elk gebied op de kaart staat, of naspelen precies hetzelfde gevecht geeft en of twee tegen twee en grote monsters kloppen.

## Opslag

De voortgang staat in localStorage en (op de achtergrond) op de server. Bij de eerste keer opslaan krijg je ongemerkt een code; die staat in **Meer** (☰) met een kopieerknop. Op een ander apparaat voer je hem in onder "Code van een ander apparaat invoeren". Bij het opstarten wint de nieuwste versie.

## Ontwikkelen

- Alleen de site: `npx vite --config games/batavieren/vite.config.js` (zonder `/api`: de code werkt dan niet).
- Met de server: `npx wrangler dev -c games/batavieren/wrangler.jsonc`.
- Demo (slaat niets op): `?demo=0` (arena-gevecht 0, 1, 2…), `&kamp[=woud|noviomagus]`, `&vrij[=gebied]` (vrij spel), `&kaart`, `&meer`, `&verhaal` (proloog), `&bos` (eerste gevecht), `&woud=3` (de baas), `&sterk` (makkelijk winnen).

## Gebieden, kampen, verhaal en vrij spel

- Elk gebied heeft een eigen kamp (`gebied.kamp`: achtergrond, bordjes, naam). Staand staan de winkels en de skills (bordje training) ook als grote tegels onder het beeld (`.plekken`; een knop met de klas `liggend` zie je alleen in landschap). Er is geen los kamp meer op de kaart; `ga("kamp", id)` opent het kamp van een gebied, zonder id dat van waar je bent.
- Elk gebied heeft een verhaal van vier mensen: drie uitdagers en een baas (`data/verhaal.js`: `WOUD`, `STAD`). Elk heeft een eigen stem (`stem`), een `intro` en `na` (wat ze zeggen nadat je ze voor het eerst verslaat).
- Vrij spel (`data/vrijspel.js`): eindeloos vechten tegen willekeurige tegenstanders, zo sterk als de baas van het vorige gebied, en per vrije overwinning 2% sterker (tot +40%). Stand per gebied in `save.vrij`.
- Gedeelde stukken (kaartladder, na-regels, vrij spel) staan in `data/gebied/gemeen.js`.

## Winkels, wapens en pantser

- `data/winkels.js`: per gebied een smid, kleermaakster en restaurant (nog dicht), met interieur
  (`public/bg/winkel/*.webp`), de plek van de toonbank en de verkoper. Elke verkoper heeft een
  uiterlijk en 15 ingesproken regels: welkom (5), niks (3, als je de vorige keer niks kocht),
  gekocht (3), duur (2) en dag (2). Elke regel moet uniek zijn: de opname hangt aan de tekst.
- `schermen/winkel.js`: het winkelscherm (`ga("winkel", gebied, "smid" | "kleermaker")`). De
  verkoper staat kleiner achter de toonbank; de toonbank is een uitsnede van de achtergrond die
  over hem heen ligt.
- `data/items.js`: de items. `waar` zegt in welke gebieden iets te koop is, `tab` onder welk
  tabblad. Wat je koopt wordt een exemplaar (zie Inventaris); je kunt hetzelfde nog eens kopen
  (munt-knop) en verkopen voor ongeveer een derde (twee keer tikken: "Zeker?").
- `spel/regels.js`: `SOORTEN` (schadesoorten: snijden, doorboren, stomp), `WAPENS` (`delen`:
  uit welke soorten een klap bestaat, samen 1; door pantser, pantser breken, door schild,
  kritiek, verdoven) en `PANTSER`. Een klap valt op een zone (`ZONES`: hoofd, romp, armen,
  benen). Elk stuk dekt een deel van een of meer zones (`dekt`) en heeft per soort een
  weerstand (`weer`); wat het tegenhoudt is Σ deel × weerstand. Speren en de pugio doorboren
  (goed tegen maliën en leer), zwaarden snijden (ijzer houdt dat tegen), knotsen zijn stomp (een
  wambuis vangt dat op). `zit` en `duur` bepalen de slijtage. Kleding beschermt ook een beetje
  (`vast`: slijt niet). Onder de helft en onder een kwart deukt en scheurt pantser zichtbaar
  (`e.deuk`), op 0 valt het eraf (`pantserweg`). Verdoofd: `verdoofd`, de volgende beurt `suf`.
  Hoe goed een klap raakt (`GRADEN`, `graadVan`) hangt af van hoe ver de worp onder de trefkans
  blijft: net eronder schampt hij (halve schade, nooit kritiek of verdoving, minder slijtage), ver
  eronder is het een voltreffer (pantserstuk vangt de helft op, ×1,3 schade), daartussen gewoon
  raak. De gebeurtenis heeft `graad`: `mis`, `schampt`, `raak` of `voltreffer`.
- Demo: `?demo&winkel=woud:smid`, `&pantser` (leer en kap aan), `&kapot` (en kapot), `&romein`
  (volle Romeinse uitrusting), `&deuk` (gehavende lorica), `&lang` (lange strijder),
  `&kamp=noviomagus&aankomst` (de aankomst in de stad), `&kist` (een volle inventaris, met een
  rode mantel en een zeldzame seax +2).

## Inventaris

- `save.inventaris`: alle exemplaren, `{ uid, basis, duur?, verf?, niveau?, zeldzaam?, mods? }`.
  `basis` is het item-id uit de catalogus; het eerste exemplaar van een soort heeft dat ook als
  `uid`, een volgende `basis~xxxx` (dus `basisVan(uid)` werkt overal, ook in de worker).
- `save.aan`: per slot de `uid` van wat je draagt. "Niks" (geen helm, blootsvoets, …) is geen
  exemplaar: daar staat het item-id (`LEEG`). Gratis spul heb je altijd.
- Elk exemplaar heeft zijn eigen slijtage (`duur`) en kleuren (`verf`). Het gevecht krijgt de
  `uid` mee in elk stuk pantser (`stuk.ref`), zodat `naGevecht` het juiste exemplaar bijwerkt.
- `waarden(x)` in `spel/inventaris.js` is de enige plek waar de waarden van een exemplaar
  ontstaan: catalogus + `niveau` (+8% schade en weerstand per niveau) + `mods`
  (`MODS[id].pas`). Upgrades bij de smid, betoveringen en gevonden legendarisch spul hoeven
  daar alleen `niveau`, `zeldzaam` en `mods` te zetten.
- Mods (`spel/mods.js`) kunnen ook iets doen in het gevecht: `beurt`, `bijRaak` en
  `bijGeraakt` worden aangeroepen vanuit `strijd.js` (alleen `g.rnd` voor toeval). Een element (vuur, ijs) is een regel in
  `SOORTEN`, weerstanden in `PANTSER` en een mod die een deel van de klap omzet (`meng`).
- Oude saves (v3: `bezit`, `slijt`, één `verf`) worden bij het laden exemplaren (`naarExemplaren`).
- Het scherm Uitrusting (kist-knop in het kamp), zoals een RPG-inventaris: om je strijder heen
  de gedragen vakken in beeld (liggend in twee rijen naast hem, staand links en rechts van hem
  in blokjes van 2×3), in het paneel de tas als
  raster met filterknopjes per soort (`filterknoppen` in `ui/onderdelen.js`). Elk vakje toont de
  zeldzaamheid (kleur van de rand, `zeldzaamVan`) en de belangrijkste waarde (`kernWaarde` in
  `ui/stats.js`). Het gekozen ding toont alle getallen, het verschil als je het aantrekt en een
  stukje geschiedenis. Verkopen en repareren doe je in de winkels.
- Zeldzaamheid van de catalogus volgt uit de prijs (tot 60 gewoon, tot 150 goed, daarboven
  zeldzaam), tenzij een item `zeldzaam` zelf zet; een exemplaar kan het overschrijven.
- `data/geschiedenis.js`: per item een of twee zinnen echte geschiedenis (ook in de winkel).

## Groot scherm (computer)

Op een computer vult het spel het venster zo breed als de hoogte toelaat (16:9; `#app` en `.top` in `style.css`). Knoppen en tekst groeien mee met het beeld: `html:not(.app) .wrap` zet de maten (`--knop`, `--pix`, `--tekst`, `--gat`, `--rand`) in `cqh` met een hoge bovengrens (`ui/ui.css`). Gebruik in nieuwe onderdelen die variabelen in plaats van vaste pixels, dan schaalt het vanzelf mee.

Een computer laat ook meer zien dan een telefoon:
- Zijpanelen zijn breder (`.zijpaneel` 50% van het beeld, winkel 58%) en de skills staan in drie kolommen.
- In de winkel staat op elke tegel de naam, en het detail toont altijd de vergelijking met wat je draagt en de beschrijving.
- Bij elke skill staat wat het volgende level oplevert, hoeveel xp dat nog kost en de volgende mijlpaal (★).
- Tekst die alleen op een groot scherm hoort, krijgt de class `alleenruim`. Die is op een telefoon verborgen.
- In een gevecht houdt `.verloop` (linksonder, `schermen/gevecht.js`) de laatste zeven gebeurtenissen bij. Klik erop om het in te klappen; die keuze blijft bewaard in `localStorage` (`batavieren-verloop`). Namen gaan door `esc()`.

## Sneltoetsen (computer)

Alles in het spel kan met het toetsenbord (`kern/toetsen.js`). Geef een knop een toets en hij werkt meteen, met het teken klein in de hoek (alleen op een computer; `kbd.toets` in `ui/ui.css`):

- `knop(tekst, f, { toets: "k" })`, ook bij `tegel`, `lijstrij` en `bordje`. Meer toetsen voor één knop: `"enter 1"` (de eerste wordt getoond). `terugKnop` heeft altijd ⌫; de rail en de filterknoppen krijgen vanzelf 1, 2, 3 ….
- Een toets werkt alleen in het bovenste venster (Meer, het menu ☰, een venster) en alleen als de knop zichtbaar is en aan staat. Iets met `.voorrang` (de uitdaging van een andere speler) gaat voor.
- Een toets zonder knop, voor een heel scherm (← → door de waren in de winkel en je tas, ↑ ↓ op de ranglijst): `schermToetsen({ arrowleft: f })`.
- Het gevecht heeft eigen toetsen (`TOETSEN` in `schermen/gevecht.js`); de HUD laat ze alleen zien (`toonToets`).
- **?** opent overal het overzicht: het blok Sneltoetsen in Meer (`SNELTOETSEN` in `kern/toetsen.js`). Een nieuwe toets zet je daar ook in.

## Lettertypes en icoontjes
- Twee lettertypes, als CSS-variabelen in `src/style.css`: `--font-pix` (Press Start 2P: koppen, knoppen, bordjes) en `--font-tekst` (Pixelify Sans, variabel 400–700: alles wat je leest). Ander lettertype = één regel aanpassen. Beide in `public/fonts` met hun OFL-licentie.
- De actiebalk van het kamp en de rail (winkelafdelingen, ranglijst) hebben alleen icoontjes; de naam staat in de tooltip (`knop("", …, { icoon, titel })`). Bordjes op het podium kunnen ook een icoon krijgen: `bordje(stage, naam, xy, klik, { icoon: "hamer" })`.
- Schermen zonder podium (karaktermaker, Meer) krijgen staand dezelfde houten balk bovenin: `kopbalk({ terug, titel })` uit `ui/kopbalk.js` (terug, titel, geld, menu ☰). Zo heeft elk scherm staand dezelfde navigatie.
- Titelscherm (`schermen/titel.js`): logo met lint op het podium, je strijder tegenover je volgende tegenstander (of een legionair), één grote startknop en icoontjes. Staand komt eronder een kaartje (`.alleenstaand`, het tegendeel van `.liggend`).

## Staand spelen (telefoon rechtop)

Op een telefoon werkt het liggend én staand (`html.staand`, zie `kern/app.js`). Staand komt bovenin een houten **balk** met wat er in de zones links en rechts staat (titel, geld, knoppen, menu), daaronder het beeld over de hele breedte (er staat niets overheen) en daaronder alles wat je bedient. Het podium meet waar het beeld komt via de lege zone `beeld` (`podium.js` zet `--balk-h`, `--beeld-h` en `--podium-h`); elk scherm met de vaste indeling doet dat vanzelf (`ui/ui.css`, blok "Staand"). In de balk zie je van een titel als "NOVIOMAGUS · DE MARKT" alleen het deel vóór de `·`.

Het gevecht heeft geen zones, maar krijgt staand toch een balk bovenin met een titel en het menu (`podium(bg, { ui: false, balk: { titel, sub } })`). Het toont staand verder alleen de strijders (ingezoomd: `podium(bg, { smal: 480 })`, de camera volgt ze) en eronder het **pult** (`ui/pult.js`): levensbalken als in een vechtspel, het publiek, links lopen en rennen, rechts de drie aanvallen als ronde knoppen met kans en kosten, onderin schoppen, verdedigen, uitdagen en rusten. Na afloop staan de uitslagknoppen op het pult. Het gevecht voedt de HUD en het pult tegelijk (`samen()`), CSS laat de juiste zien: draaien midden in een gevecht kan gewoon. Een nieuwe actie in `spel/strijd.js` krijgt een regel in `LOPEN`/`OVERIG`/`AANVALLEN` en staat dan vanzelf op het pult.

## Ranglijst

Elke speler met een code die Noviomagus heeft uitgespeeld (de kampioen verslagen) staat op de ranglijst (rechtsboven in het kamp, of op het titelscherm): naam, uiterlijk, uitrusting, overwinningen, gebied en wanneer hij voor het laatst speelde. Je ziet de gekozen strijder groot op het podium en kunt hem ronddraaien. In **Meer → Instellingen** zet je jezelf er af ("Op de ranglijst").

- Spelers staan erop met een publiek id: een hash van hun code (`pidVan` in de worker, `mijnPid` in `opslag.js`). De code zelf komt nooit op de lijst.
- De server neemt alleen over wat de lijst nodig heeft en schoont het op (`samenvatting()`): korte naam zonder tekens als `<`, alleen kleuren als `#rrggbb`, getallen begrensd. Wie in één keer veel meer overwinningen heeft dan een paar per minuut, gaat maar langzaam omhoog.
- **Tegen valsspelen** (de save komt van de speler zelf; zie de kop van `worker/index.js`):
  - schrijven (POST/PUT) alleen vanaf de site zelf (Origin);
  - per speler maximaal 30 keer opslaan per minuut;
  - op de lijst pas als je Noviomagus hebt uitgespeeld (`ranglijstOpen()` in `data/gebieden.js`, `STAD_KLAAR` in de worker); daarvoor zie je de ranglijst ook niet en kun je niemand uitdagen;
  - overwinningen op de lijst: hooguit 3 + 2 per minuut sinds je code bestaat (nieuw), of sinds je vorige plek;
  - namen: alleen letters, cijfers en `' - .`; scheldwoorden worden "Batavier" (`schoneNaam()`);
  - overwinningen en voortgang komen uit het **grootboek** van de server (zie Scheidsrechter hieronder), niet uit de save.
- **Een nieuwe lijst** (bv. meeste sestertii): een `soort` in `Ranglijst.lijst()` (worker, met de juiste `ORDER BY`) en een regel in `SOORTEN` (`schermen/ranglijst.js`); hij verschijnt dan vanzelf in de rail.

## Scheidsrechter (de server speelt elk gevecht na)

Elk gevecht bestaat uit twee lagen. De **regels** (zonder beeld, ook op de server): wie er vechten, de baan, of je het al mag en wat het oplevert. Het **beeld**: intro, animaties en het eindscherm.

- `data/gevechten.js`: `soortVan(gebied, n)` (tegen, ploeg, baan, mag, verwerk, opgeven), `bouwOpzet(save, gebied, n, seed)` en `uitkomstVan(g, ik)`. De regels per gebied staan in `data/gebied/<id>.regels.js` (beloningen samen in `gebied/beloning.js`), per spelmodus in `data/modi/<modus>.regels.js`. De beeldbestanden (`gebied/<id>.js`, `modi/<modus>.js`) nemen de regels over (`...regels`) en roepen in hun `uitslag` `verwerk(save, n, ctx.uit)` aan.
- Het spel vraagt bij elk gevecht de server om de opzet (`kern/scheidsrechter.js` → `POST /api/gevecht`). De server bouwt hem met dezelfde code en een eigen seed. Na afloop stuurt het spel de actielog (`POST /api/gevecht/klaar`); de server speelt het gevecht na (`speelNa`, de computerstrijders kiest hij zelf) en rekent de beloning uit (`worker/scheidsrechter.js`).
- Wat de server zo bijhoudt, is het **grootboek** (`GROOTBOEK` in `spel/grootboek.js`): winst, verlies, voortgang, verhaal, vlaggen, overleven, vrij spel, tweegevechten, en ook je geld, je spullen (inventaris, wat je aanhebt, de uid-teller) en je xp. De ranglijst kijkt alleen daarnaar.
- Na een gevecht rekent de server ook de slijtage aan je pantser en je xp uit, met dezelfde code als het spel (`naGevecht`, `xpVan`, `geefXp`). Wie een tweegevecht opgeeft, krijgt geen xp. Een speler van vóór de scheidsrechter telt zijn save één keer als beginstand.
- Een gevecht afbreken (een nieuw beginnen terwijl er nog een open staat) telt als opgegeven. Een melding die niet aankomt, bewaart het spel en stuurt het mee bij het volgende gevecht.
- Offline, zonder code of in de demo speel je gewoon: het gevecht telt in je save, maar niet op de ranglijst.
- **Unieke items** (`uniek: true` in `ITEMS`): er bestaat er maar één. De eerste die er een verdient, krijgt hem (tabel `uniek` in de Ranglijst); anderen geeft het spel hem terug, en op de lijst draagt alleen de eigenaar hem.
- **Handelingen** (`spel/handelingen.js`): kopen, verkopen, repareren, verven en aantrekken. Het spel voert ze meteen uit (`kern/handel.js`), zet ze in een wachtrij (localStorage `batavieren-handelingen`) en stuurt ze op volgorde naar `POST /api/handeling`; de server voert ze opnieuw uit op het grootboek en weigert wat niet mag (422: te duur, niet te koop hier, niet van jou). Uids zijn voorspelbaar (`save.teller`), zodat spel en server dezelfde exemplaren krijgen.
- **De server wint**: is de wachtrij leeg, dan neemt het spel het grootboek van de server over (bij het opstarten, na elk gevecht en na een handeling; `neemOver`). Wat je offline of met de hand aan je save verandert, is dan weg. In de demo en zonder code speel je alleen lokaal.
- `scripts/check.js` speelt gevechten via de scheidsrechter na en controleert dat die precies hetzelfde uitrekent als het spel, en vervalste of onaffe logs weigert.

## Raids (samen spelen)

Twee tot vier spelers vechten samen tegen een sterke vijand, om de beurt zoals altijd. Op het missiebord maak je een raid (je krijgt een code van 5 tekens) of doe je mee met een code; wie hem maakte, begint.

- `data/raids.js`: de raids (wie, hoeveel spelers, vanaf wanneer, beloning; de vijand groeit mee met het aantal spelers). `data/modi/raid.regels.js`: de opzet uit de saves van alle spelers en de beloning (`verwerk`, ook in het grootboek).
- `spel/raidtafel.js`: het verloop zonder netwerk (lobby, wie er aan zet is, de computer, de klok: 30 seconden per zet, daarna verdedig je vanzelf). Getest in `scripts/check.js`.
- `worker/raid.js`: één Durable Object (`Raid`) per lobbycode, met een WebSocket per speler (hibernation). De server houdt het gevecht bij en stuurt elke zet, ook die van de computer, in volgorde naar iedereen. Je strijder komt uit je save op de server, niet uit wat je browser stuurt.
- In het spel: `kern/raid.js` (de verbinding, opnieuw verbinden als hij wegvalt), `schermen/raid.js` (de lobby) en het gewone gevechtsscherm: de andere spelers hebben daar besturing `"afstand"`, hun zetten komen van de verbinding.
- Na afloop rekent elke speler zijn beloning uit en de server doet hetzelfde in ieders grootboek (ranglijst).

## Tweegevechten (1 tegen 1, live)

Op de ranglijst zie je wie er nu **online** is (groen bolletje, en de tab "Online"). Kies iemand en tik **Uitdagen**: de ander krijgt over elk scherm een balkje "X daagt je uit" (niet midden in een gevecht; dan na afloop). Neemt hij aan, dan begint het gevecht meteen, live en om de beurt.

- Een tweegevecht is een tafel op de raid-server (`raid: "duel"`, `DUEL` in `data/raids.js`): twee teams van één (`"a"` links, de uitdager; `"b"` rechts), alleen die twee mogen erin (`alleen`), en het begint vanzelf zodra ze er allebei zijn. De regels staan in `data/modi/raid.regels.js` (`duelRegels`, `tafelRegels(id)` kiest raid of duel).
- Telt **apart** (`save.duel = { w, v }`, ook in het grootboek en op de ranglijst als ⚔ w–v), niet bij je overwinningen in het verhaal: anders klim je met twee codes de ranglijst op. Winnen geeft 25 sestertii.
- Weglopen (menu → Opgeven, of de verbinding sluiten met Opgeven) is verliezen: de server zet de uitslag en de ander wint meteen. Wie gewoon de verbinding kwijt is, verdedigt na 8 seconden vanzelf, zoals in een raid.
- **Online**: het spel vraagt elke 8 seconden `GET /api/uitdagingen` (`kern/uitdagingen.js`); dat is ook "ik ben er" (tabel `aanwezig` in de Ranglijst, online = afgelopen 30 s). Een uitdaging staat 2 minuten open (tabel `uitdaging`); hooguit 3 tegelijk per speler.
- Afwijzen: `POST /api/uitdaging/nee`; de wachtende uitdager hoort het meteen (`Raid.afgewezen`). Gaat de uitdager weg voor het begon, dan vervalt de uitdaging.
- Het gevechtsscherm werkt voor beide kanten: wie `"b"` is, staat rechts en de pijltjestoetsen draaien mee; de uitslag komt uit `uitkomstVan(g, ik)`.

## Skills en kenmerken

Geen klassen: je wordt beter in wat je doet, en wat je draagt en kunt, maakt bepaalde acties beter.

- **Skills** (`SKILLS` in `spel/skills.js`), level 1 tot **100**, om te grinden zoals in RuneScape. Tien skills die je nu al traint, in drie groepen:
  - Strijd: **aanval** (raakkans), **kracht** (schade), **verdediging** (blokken: er komt minder door, `stat: "blok"`).
  - Lijf en adem: **gezondheid** (leven), **behendigheid** (raken en ontwijken), **uithouding** (adem, rennen goedkoper), **pantserdracht** (zwaar pantser hindert minder en slijt minder, `stat: "slijt"`).
  - Kunsten: **wapenkunst** (de vaardigheden van je wapen), **vechtkunst** (schoppen, blote handen, moves), **charisma** (het publiek).
  - Vier staan al klaar maar zijn nog niet te trainen (`later`): **afstand** (bogen, slingers, werpsperen), **bezwering** (spreuken), **temmen** (dieren die meevechten) en **leiderschap** (bondgenoten). Het kamp toont ze grijs; `geefXp` geeft ze niets. Komt zo'n onderdeel erbij: regels in `XP_REGELS`, `aanpassingen` en `mijlpalen` invullen, `later` weghalen.
- **De kromme** (`XP_VOOR`) verdubbelt elke 10 levels: level 2 = 70 xp, 10 ≈ 1.000, 20 ≈ 3.600, 50 ≈ 33.000, 70 ≈ 120.000, 100 ≈ 885.000; op level 89 ben je halverwege 100. Het idee: level ~5 na het woud, ~10–20 in Noviomagus, ~70 aan het eind van het tiende gebied, en 100 is voor wie blijft grinden. `scripts/check.js` bewaakt het tempo (na één gevecht hoogstens level 3, na het woud rond 5, na honderd gevechten rond 20).
- **Xp** komt uit wat er in het gevecht gebeurde: `xpVan(opzet, log, id)` speelt het gevecht na en telt per gebeurtenis (`XP_REGELS`). Hoe je vecht, bepaalt wat je traint (zoals de aanvalsstijlen in RuneScape): snel → aanval, zwaar → kracht, normaal → allebei; met blote handen ook vechtkunst. Gezondheid groeit mee met de schade die je doet en opvangt. Blokken → verdediging, klappen op je pantser → pantserdracht, ontwijken → behendigheid, rennen en rusten → uithouding, je wapenvaardigheden → wapenkunst, het publiek → charisma. Xp hangt aan de schade, dus sterkere tegenstanders (latere gebieden) geven vanzelf meer.
- Elk level levert een klein beetje op (`aanpassingen(L)`); op 25, 50, 75 en 100 komt er een **mijlpaal** bij (`mijlpalen`, iets extra's, ★ in het kamp en na het gevecht). `aanpassingenOp(id, L)` geeft beide. `strijdniveau(save)` is je gevechtswaarde in één getal (zoals het combat level).
- **Eisen op uitrusting** (`eis: { verdediging: 10 }` in `ITEMS`): kopen en aantrekken mag pas met dat level (`koop` en `draag` in `spel/handelingen.js`, dus ook op de server). De winkel en de kist tonen het (`Eerst Aanval 10`); wat je al aanhebt, houd je aan.
- Oude saves: de eerste kromme (tot 99, veel te snel) wordt één keer omgezet (`migreerXp`, `save.xp._v = 2`): ongeveer het halve level, want een level levert nu ongeveer twee keer zoveel op. Dat gebeurt in `vulAan`, dus ook in het grootboek van de server. De oude training met geld wordt ook xp (`vanTraining`).
- Na een gevecht komen de xp-chips met de uitslag in beeld, onder de knoppen (`toonXp` in `schermen/gevecht.js`), dus nooit over de verteller. Goud: een level erbij; ★: een mijlpaal.
- **Kenmerken** (`spel/kenmerken.js`): labels op acties (`ACTIE_KENMERKEN`: aanval, snel, zwaar, schop, lopen, ren, verdedig, rust, publiek, vaardigheid) en op vaardigheden (`kenmerken: [...]`).
- **Aanpassingen** op items (`aanpassingen: [...]` in `ITEMS`) en skills: `{ kenmerk, kost }` (× uithouding), `{ kenmerk, kans }` (+ trefkans), `{ kenmerk, schade }` (× schade), `{ stat, plus }`, eventueel met een `voorwaarde` (`VOORWAARDEN`: zonderSchild, lichtGekleed, zwaarGepantserd …). `vechtwaarden` bouwt ze in `strijder.aanp`; de motor vraagt alleen `kostVan`, `kansErbij` en `schadeMaal`. Zo werken laarzen (rennen goedkoper), een lorica (rennen duurder) of een mouwloze tuniek (snelle aanvallen harder zonder schild) zonder dat de motor items kent.
- Winkel en strijderscherm tonen de aanpassingen vanzelf (`aanpassingTekst`).
- **Moves en movesets** (`data/moves.js`, `spel/moves.js`): moves zijn vaardigheden die je leert in plaats van van je wapen krijgt (`set: "monnik"` in `VAARDIGHEDEN`, kenmerk `martiaal`). Je neemt er hoogstens `MAX_GEKOZEN` (3) mee, naast wat je wapen kan; dat kies je in het kamp onder je skills (handeling `moves`). Zolang je een move uit een set meeneemt, gelden de aanpassingen van die set: de monnik (De open hand: handpalmstoot, wervelschop, drukpunt, vuistenregen, ijzeren adem) vecht beter licht gekleed en met blote handen (wapen "Blote handen"), en zijn moves worden sterker met behendigheid. Geen klassen: moves uit verschillende sets mag je combineren.
- `save.moves = { geleerd, gekozen }` staat in het grootboek en komt nooit uit een save: alleen `leer(save, id)` in een beloning (`verwerk` in de regels van een missie of verhaal) geeft een move, en dan rekent de server het ook zo. **Nu geeft nog niets een move**: de verhaallijn komt later (`scripts/check.js` bewaakt dat). Uitproberen kan met `?demo&monnik`.

## Zo voeg je iets toe

- **Een wapen**: waarden in `WAPENS` (`spel/regels.js`), een model in `LAYERS.wapen` (`spel/figuur.js`) en een item in `ITEMS` (`data/items.js`, met `waar` en `tab`). Het plaatje, de getallen en de winkel volgen vanzelf.
- **Pantser of kleding die beschermt**: zelfde rijtje, met `PANTSER` in plaats van `WAPENS`. Een nieuw slot (zoals `armen`) krijgt een laag in `LAYERS`, een plek in `ORDER`, een `geen-<slot>`-item en een tabblad in `TABS`.
- **Een actie in het gevecht**: wanneer het mag in `opties()` en wat het doet in `ACTIES` (`spel/strijd.js`), hoe de AI hem kiest in `spel/ai.js`, een animatie per gebeurtenis in `speel()` (`schermen/gevecht.js`) en een knop in `ui/hud.js`/`ui/pult.js`.
- **Meer strijders in een gevecht**: geef `maakGevecht` meer strijders met elk een eigen `id` en `team`; het scherm maakt per strijder een figuur, de camera houdt ze allemaal in beeld en je kiest je doelwit door erop te tikken (of Tab).
- **Een vaardigheid**: een regel in `VAARDIGHEDEN` (`spel/vaardigheden.js`: naam, icoon, kost, afkoel, bereik, `doe(m)` en `ai`). Zet hem in `WAPENSOORTEN` of op een strijder (`vaardigheden: [...]`). Knop, AI en controle volgen vanzelf; een eigen animatie is een `anim` in `speel()`.
- **Een monster of baas**: een regel in `MONSTERS` (`data/monsters.js`) of `fases` op een tegenstander; een nieuw lijf is een functie in `MODELLEN` (`spel/modellen.js`).
- **Een missie**: een regel in `MISSIES` (`data/missies.js`); het missiebord toont hem vanzelf zodra `open(save)` waar is.
- **Een raid**: een regel in `RAIDS` (`data/raids.js`). Missiebord, lobby, server en beloning volgen vanzelf.
- **Een spelmodus**: de regels in `data/modi/<modus>.regels.js` (tegen, ploeg, baan, mag, verwerk, opgeven) met een regel in `MODUS_REGELS`, en het beeld in `data/modi/<modus>.js` met een regel in `MODI`. Server en ranglijst volgen vanzelf.
- **Een schadesoort** (vuur, gif …): een regel in `SOORTEN` (`spel/regels.js`), `weer` erbij in `PANTSER` waar het tegen beschermt, en wapens of mods die `delen` ervan hebben. De getallen in de winkel volgen vanzelf.
- **Een mod** (betovering, eigenschap van een uniek wapen): een regel in `MODS` (`spel/mods.js`) met `pas` en/of haken; zet hem op een exemplaar met `mods: [{ id }]`.
- **Een skill**: een regel in `SKILLS` (`spel/skills.js`: naam, icoon, groep, tekst, xp, `aanpassingen(L)`, `mijlpalen`) en regels in `XP_REGELS` die er xp voor geven. Kamp, xp-balk en server volgen vanzelf. Een skill die nog niet kan: `later: "tekst"`.
- **Een eis op uitrusting**: `eis: { skill: level }` op het item in `ITEMS`.
- **Een item dat een actie beter maakt**: `aanpassingen: [{ kenmerk: "ren", kost: 0.85 }]` op het item; met een voorwaarde `{ ..., voorwaarde: "zonderSchild" }`.
- **Een move of moveset**: de move als vaardigheid in `VAARDIGHEDEN` met `set` en kenmerk `martiaal` (of een eigen kenmerk), de set in `MOVESETS` (`data/moves.js`) met zijn aanpassingen. Geef hem als beloning met `leer(save, id)`. Een korte naam voor de telefoonknoppen is `kort`.
- **Een kenmerk of voorwaarde**: een label in `KENMERKEN` en op de acties of vaardigheden die het hebben; een voorwaarde is een functie in `VOORWAARDEN` (krijgt wat je aanhebt).
- **Een handeling** (iets met je spullen buiten het gevecht): een functie in `HANDELINGEN` (`spel/handelingen.js`) die alles controleert wat de speler meestuurt; in een scherm `handel(soort, args)` uit `kern/handel.js`.
- **Een stat**: zet hem in `WAPENS`/`PANTSER` en voeg één regel toe in `ui/stats.js`; dan staat hij in de winkel en in het strijderscherm.
- **Een paneel in een scherm**: `zijpaneel(scherm, { kant, titel, sluit })` en vul het met `P.vul(...)`; voor iets groots `venster(scherm, titel, ...)`.
- **Knoppen en lijsten**: maak nooit zelf een `<button>`, maar gebruik de onderdelen uit `ui/onderdelen.js` (`knop`, `keuzes`, `stalen`, `schakelaar`, `lijstrij`, `tegel`, `rail`, `tabs`). Dan ziet alles er hetzelfde uit en werkt het op een telefoon. Alleen het gevecht heeft eigen knoppen in podiumpixels (`ui/hud.js`).
- **Een knop of afdeling**: `knop(tekst, f, { icoon, hoofd, sub })` in een zone; een winkelafdeling is een regel in `TABS` (`data/items.js`: id, naam, kort, icoon) en verschijnt dan in de rail. Een icoon dat nog niet bestaat teken je in `ui/pixel.js`.
- **Een nieuw scherm**: `registreer("naam", () => { const { wrap, stage, scherm, ui } = podium(bg); … app().replaceChildren(wrap); })` en vul de zones; dan klopt het meteen op telefoon en computer.
- **Een scène bij aankomst in een gebied**: `aankomst(ctx)` in het gebied (zie `gebied/noviomagus.js`); `kamp.js` speelt hem één keer af (`save.gezien`).
- **Een gebied, verkoper of verhaalregel**: zie hierboven. `node scripts/check.js` controleert balans, opnames en plaatjes.

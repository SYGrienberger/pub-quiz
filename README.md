# 🎮 Grienberger games

Elke map in `games/` is een eigen spel. Het draait als eigen Cloudflare Worker op **https://&lt;mapnaam&gt;.grienberger.net**.

| Map | Adres | Wat |
|---|---|---|
| `games/games` | https://games.grienberger.net | Overzicht van alle games, met foto's |
| `games/account` | https://account.grienberger.net | Accounts: voortgang van alle games op al je apparaten (niet op het overzicht) |
| `games/pubquiz` | https://pubquiz.grienberger.net | Pubquiz voor op de tv met telefoons (zie hieronder) |
| `games/prik` | https://prik.grienberger.net | Prik Nederland: plekken zoeken op de satellietkaart (overgenomen uit de repo Prik-nederland) |
| `games/regex` | https://regex.grienberger.net | Regex Express: leer reguliere expressies met treinen (React + Vite) |

## Een nieuwe game toevoegen

```bash
npm run new-game -- mijnspel
```

Dit maakt `games/mijnspel/` aan met een `wrangler.jsonc` en een startpagina in `public/`. Push naar `main` en de game staat op https://mijnspel.grienberger.net. Het subdomein en het certificaat maakt Cloudflare zelf aan.

Regels (gecontroleerd door `npm run check`):

- De mapnaam bestaat uit kleine letters, cijfers en `-`.
- In `wrangler.jsonc` is `"name"` gelijk aan de mapnaam.
- `"routes"` is precies `[{ "pattern": "<mapnaam>.grienberger.net", "custom_domain": true }]`.
- Heeft een game een `scripts/check.js`, dan draait die mee in de check (bij pubquiz: 10 × 10 vragen en het tekstformaat).

Een map die met `_` of `.` begint, wordt overgeslagen.

### Voortgang bewaren met een account

Elke game kan de gedeelde accountservice gebruiken (`games/account`, zelfde idee als Geefleoneensnack):
spelers krijgen vanzelf een account, zonder inloggen. Hun code (bijv. `3f9a1c22b0.9d4e…`) kopiëren ze naar een
ander apparaat om daar verder te spelen. Het account zit in een cookie op `.grienberger.net`, dus het geldt meteen voor alle games.

```html
<script async src="https://account.grienberger.net/sdk.js"></script>
<script>
  addEventListener("ggaccount:ready", () => GGAccount.init({
    game: "mijnspel",
    snapshot: () => voortgang,                       // alles wat bewaard moet worden (JSON)
    merge: (server) => voegSamen(voortgang, server), // nooit iets kwijtraken: neem van beide het beste
  }));
  // na elke wijziging: GGAccount.changed();   knop voor de code: GGAccount.open();
</script>
```

Zie `games/account/public/sdk.js` voor de details, en Prik en Regex Express als voorbeeld.

### Een game met React (of een andere build)

Zet een `"build": { "command": "…" }` in de `wrangler.jsonc` van de game; wrangler draait dat vóór elke deploy, vanuit de root van de repo. `games/regex` doet dit met Vite: `npx vite build --config games/regex/vite.config.js` bouwt naar `games/regex/dist/`, en `"assets": { "directory": "./dist" }` deployt dat. React en Vite staan in de `package.json` in de root, dus `npm install` is genoeg.

Snel ontwikkelen met live herladen: `npx vite --config games/regex/vite.config.js`.

### Op het overzicht (games.grienberger.net)

Elke game verschijnt vanzelf op https://games.grienberger.net. Titel, tekst en foto's komen uit `games/<naam>/showcase/`:

```jsonc
// games/<naam>/showcase/game.json  (alles optioneel)
{
  "title": "Pubquiz",
  "emoji": "🍺",
  "tagline": "Eén zin over het spel",
  "order": 1,          // volgorde op het overzicht (laag = eerst)
  "soon": false,       // true: knop "Binnenkort" in plaats van "Spelen"
  "hidden": false,     // true: niet op het overzicht
  "photos": [{ "file": "tv-lobby.jpg", "caption": "Onderschrift" }]
}
```

Zet de foto's (jpg, png, webp, gif) in dezelfde map. De eerste foto is de grote; foto's die niet in `"photos"` staan, komen er op alfabet achteraan bij. `scripts/build-hub.mjs` zet bij elke deploy alles om naar `games/games/public/games.json` en `photos/` (staan in `.gitignore`). Verandert er iets aan een game, dan deployt de workflow het overzicht ook opnieuw.

## Lokaal draaien

```bash
npm install
npm run dev -- pubquiz
```

## Deployen

Elke push naar `main` deployt via GitHub Actions (`.github/workflows/deploy.yml`) alleen de games die veranderd zijn. Het overzicht (`games`) gaat altijd mee als er een game verandert. Verandert er iets gedeelds (`scripts/`, `package.json`, de workflow), dan worden alle games gedeployed. Via *Actions → Run workflow* deploy je ook alles.

Daarvoor zijn twee repository secrets nodig (*Settings → Secrets and variables → Actions*):

- `CLOUDFLARE_API_TOKEN`: een API-token met het sjabloon *Edit Cloudflare Workers* (account + zone grienberger.net)
- `CLOUDFLARE_ACCOUNT_ID`: `3399a068d0a5e223792e3f2c37f2c519`

Handmatig kan ook: `npm run deploy -- pubquiz` (na `npx wrangler login`).

---

# 🍺 Pubquiz

## Zo werkt het

1. Open **pubquiz.grienberger.net/tv** in de browser van de tv. Je krijgt een roomcode van 4 cijfers.
2. Elk team opent **pubquiz.grienberger.net** op de telefoon, vult de code in en kiest een teamnaam (de standaardquiz heeft 2 teams, een eigen quiz maximaal 6).
3. Start de quiz met de knop op de tv (Enter op de afstandsbediening) of op een telefoon.
4. 10 rondes van 10 vragen, elke ronde één onderwerp. De vraag staat op de tv en de telefoons; teams typen hun antwoord. Hebben alle teams geantwoord, dan gaat de quiz na 3 seconden vanzelf door (instelbaar per quiz). De knop *Volgende vraag* slaat een vraag over.
5. Na vraag 10 staan alle antwoorden met een korte uitleg op de tv. Elk team geeft op de telefoon per vraag aan of het goed of fout was en drukt op *Klaar*.
6. Daarna komt de tussenstand op de tv, en met *Volgende ronde* begint de volgende ronde. Een team kan maximaal 100 punten halen.

Herlaad je een telefoon of de tv, dan kom je gewoon terug in hetzelfde spel. Een room verdwijnt na 8 uur zonder activiteit.

## Je eigen quiz

Op **pubquiz.grienberger.net/maak** (of via *Andere quiz of zelf maken* op de tv) maakt de quizmaster een eigen quiz, als platte tekst die je kunt typen, plakken, downloaden en doorsturen:

```text
Titel: Quiz bij Sanne
Teams: 4          # 1 t/m 6
Wachttijd: 3      # seconden tot de volgende vraag als iedereen geantwoord heeft; 0 = alleen met de knop

Ronde: Muziek
V: Van welke band is 'Hotel California'?
A: Eagles
U: Uitleg bij het nakijken (optioneel)
```

Zo veel rondes en vragen als je wilt (max. 20 rondes, 30 vragen per ronde). Fouten zie je meteen, met regelnummer. De quizzen worden bewaard in het grienberger.net-account (game `pubquiz`), dus op de laptop aan de tv plak je je accountcode en staan ze er ook. *Gebruik op de tv* zet de quiz klaar; een tv-scherm dat al openstaat wisselt vanzelf zolang de quiz nog niet begonnen is.

## Techniek

| Bestand | Wat |
|---|---|
| `games/pubquiz/src/index.js` | Worker (API) en de Durable Object `QuizRoom`: één per roomcode, met WebSockets (hibernation) en de spelstatus |
| `games/pubquiz/src/questions.js` | De standaardquiz: 10 onderwerpen × 10 vragen, met antwoord en uitleg |
| `games/pubquiz/public/quizformat.js` | Het tekstformaat voor eigen quizzen (gebruikt door de browser én de server) |
| `games/pubquiz/public/maak.html`, `games/pubquiz/public/quizzes.js` | Eigen quizzen maken en bewaren (lokaal + account) |
| `games/pubquiz/public/tv.html` | Tv-scherm |
| `games/pubquiz/public/index.html` | Telefoonscherm |
| `games/pubquiz/public/common.js`, `games/pubquiz/public/style.css` | Gedeelde verbinding en stijl |

Alleen de tv die de room maakte mag hem besturen: die krijgt een geheime sleutel bij het maken van de room.

## Lokaal testen

`npm run dev -- pubquiz`, open dan http://localhost:8787/tv en, in een ander venster of op je telefoon, http://localhost:8787.

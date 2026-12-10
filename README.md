# 🍺 Pubquiz

Pubquiz voor op de tv, met telefoons als antwoordapparaat. Draait als één Cloudflare Worker op **https://pubquiz.grienberger.net**.

## Zo werkt het

1. Open **pubquiz.grienberger.net/tv** in de browser van de tv. Je krijgt een roomcode van 4 cijfers.
2. Elk team opent **pubquiz.grienberger.net** op de telefoon, vult de code in en kiest een teamnaam (POC: maximaal 2 teams, bijvoorbeeld *Mannen* en *Vrouwen*).
3. Start de quiz met de knop op de tv (Enter op de afstandsbediening) of op een telefoon.
4. 10 rondes van 10 vragen, elke ronde één onderwerp. De vraag staat op de tv en de telefoons; teams typen hun antwoord. Hebben alle teams geantwoord, dan gaat de quiz na 2,5 seconde vanzelf door. De knop *Volgende vraag* slaat een vraag over.
5. Na vraag 10 staan alle antwoorden met een korte uitleg op de tv. Elk team geeft op de telefoon per vraag aan of het goed of fout was en drukt op *Klaar*.
6. Daarna komt de tussenstand op de tv, en met *Volgende ronde* begint de volgende ronde. Een team kan maximaal 100 punten halen.

Herlaad je een telefoon of de tv, dan kom je gewoon terug in hetzelfde spel. Een room verdwijnt na 8 uur zonder activiteit.

## Techniek

| Bestand | Wat |
|---|---|
| `src/index.js` | Worker (API) en de Durable Object `QuizRoom`: één per roomcode, met WebSockets (hibernation) en de spelstatus |
| `src/questions.js` | De 100 vragen: 10 onderwerpen × 10 vragen, met antwoord en uitleg. Alleen de server kent de antwoorden |
| `public/tv.html` | Tv-scherm |
| `public/index.html` | Telefoonscherm |
| `public/common.js`, `public/style.css` | Gedeelde verbinding en stijl |

Het maximum aantal teams staat in `MAX_TEAMS` in `src/index.js`.

## Lokaal draaien

```bash
npm install
npm run dev
```

Open dan http://localhost:8787/tv en, in een ander venster of op je telefoon, http://localhost:8787.

## Deployen

Bij elke push naar `main` deployt GitHub Actions (`.github/workflows/deploy.yml`) de Worker met `wrangler deploy`. Daarvoor heeft de repository twee secrets nodig (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_ACCOUNT_ID`: `3399a068d0a5e223792e3f2c37f2c519`
- `CLOUDFLARE_API_TOKEN`: een API-token met de template **Edit Cloudflare Workers**, voor dit account en de zone `grienberger.net`

Handmatig deployen kan ook:

```bash
npx wrangler deploy
```

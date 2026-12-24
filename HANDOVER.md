# Handover — Worship Hitster

Overdragelsesnotat så arbejdet kan fortsættes i en ny session eller på en anden konto.
Sidst opdateret: 2026-11-27.

---

## 1. Hvad er det

En standalone webapp der spiller **Hitster med kristne sange** — salmer, gospel, CCM,
lovsang, pop og rock. Spillerne hører en sang via Spotify og skal placere den
kronologisk på deres egen tidslinje. Første spiller med 10 kort i korrekt
årgangsrækkefølge vinder.

| | |
|---|---|
| **Live** | <https://allanattach.github.io/Worship-hitster/> |
| **Repo** | `allanattach/Worship-hitster` (offentligt) |
| **Default branch** | `main` |
| **Stak** | React 19 + TypeScript + Vite 8, ingen backend |
| **Sprog i UI** | Dansk |

---

## 2. ⚠️ Læs dette først: brug `main`

Repoet blev oprettet tomt, så den første udviklingsbranch
(`claude/hitsper-sullet-webapp-3fjsz9`) blev automatisk default branch. Senere blev
`main` oprettet og gjort til default — **men den gamle branch står stadig på et
forældet commit (`ff7d64d`) og mangler 12 commits arbejde.**

En ny session kan blive tjekket ud på den gamle branch og tro at halvdelen af
funktionerne mangler. De gør de ikke.

```bash
git checkout main && git pull
```

Tre branches kan slettes (alle er forfædre til `main`, intet går tabt) — se §8.

---

## 3. Nuværende tilstand (verificeret 2026-11-27)

- `origin/main` = `688b36f`, og det er præcis det der er live.
- `npm run lint` og `npm run build` kører rent. Lokal build gav samme bundle-hash
  (`index-C-1ktXNX.js`) som den live side serverer.
- Live side svarer HTTP 200 med alle 257 sange og alle funktioner til stede.
- Ingen ucommittede ændringer.

---

## 4. Spillet som det er implementeret

Rundeforløbet er **ikke** trivielt — det blev lavet om undervejs, og rækkefølgen er
hele pointen:

```
playing → placing → bidding ⇄ bidPlacing → reveal → (næste tur / gameover)
```

1. **playing** — spilleren i tur trykker "Afspil sang". Sangen starter i Spotify.
2. **placing** — spilleren vælger en plads på sin egen tidslinje. Kortet lægges
   **med bagsiden op**. Intet er afsløret.
3. **bidding** — de andre kan nu **byde ind**: betal én brik, placér kortet på sin
   *egen* tidslinje, også blindt. Flere kan byde i samme runde.
4. **reveal** — først når der trykkes "Vend kortet" afsløres årstal, titel og
   kunstner, og alle placeringer afgøres på én gang.

**Afgørelsen:** spilleren i tur tjekkes først. Kun hvis de ramte forkert, kan det
første rigtige bud vinde kortet. Et rigtigt bud mod en rigtig placering taber
stadig brikken. Vandt ingen kortet, kasseres det ved turskifte.

**Brikker:** alle starter med 2. Man tjener en ved — ud over årstallet — også at
kunne sige titel og kunstner. Det er tillidsbaseret; appen tæller bare.

**To slags årstal** (`yearMode`): `original` bruger årstallet i `songs.ts`.
`recording` bruger året den fundne indspilning udkom. `card.year` er altid det
årstal der spilles om; ved `recording` flyttes sangens eget år til
`card.originalYear`. `findRecording` tager den tidligste udgivelse af samme
optagelse, fordi søgningen ofte rammer et senere opsamlingsalbum. Kortet kan ikke
placeres før året er hentet, og startkort dateres inden spillet går i gang.

**Årstalsreglen** (`original`) følger Hitsters egen: året sangen første gang udkom **i sin
oprindelige form** — ikke indspilningen man hører, ikke et cover, og for salmer
ikke en senere oversættelse. Derfor står "Be Thou My Vision" til ca. 750 (irsk
originaltekst) og ikke 1912 (engelsk gendigtning).

---

## 5. Filkort

```
src/
  types.ts                 Alle domænetyper. Start her.
  config.ts                Spotify Client ID (se §6)
  data/songs.ts            526 sange, 405–2025. Årstalsreglen står i filens toptekst.
  lib/
    gameLogic.ts           Rene funktioner: deck, placering, bud, afsløring, brikker
    genres.ts              Kategoriernes navne og rækkefølge, valg/fravalg
    storage.ts             localStorage + migrering af gamle gemte spil
    spotifyAuth.ts         PKCE-login og token-fornyelse
    spotifyApi.ts          Søgning (med fallback-kæde) og afspilning
    recordingNote.ts       Teksten der skelner indspilning fra oprindelig sang
    songLinks.ts           "Læs om sangen"-links
  hooks/
    useGameState.ts        Spiltilstand + fortryd-historik
    useSpotifyAuth.ts      Tokens, redirect-callback
    useSpotifyPlayer.ts    Web Playback SDK
    useTheme / useFullscreen / useElementWidth / useViewportSize
  components/
    PlayerSetup            Spillere, kategorier, ældste årgang, sejrstavle
    GameScreen             Orkestrering; ejer valg af kort og zoom
    Timeline               Brættet. Al layoutmatematik ligger her.
    CardTile / CardDetails Kort og udfoldning
    MysteryCard            Alle fem faser af midterkortet
    PlayerSwitcher / ZoomControls / TopBar / RulesModal / WinnerScreen
  index.css                Alt styling, inkl. to media queries (§7)
```

---

## 6. Spotify

Client ID ligger i `src/config.ts`:

```
1703d11cb4124bcb8b0fe8a62799c60c
```

**Det er med vilje committet.** Appen bruger Authorization Code flow med **PKCE**,
som er designet til klienter uden backend: der er ingen client secret, og et
Client ID alene giver ingen adgang. Spillerne logger ind med deres egen konto.

Kan overskrives ved build med repo-variablen `VITE_SPOTIFY_CLIENT_ID`.

**Registreret Redirect URI:** `https://allanattach.github.io/Worship-hitster/`

**Begrænsninger der ikke kan kodes væk:**

- Afspilning kræver **Spotify Premium**. Rene mobil-abonnementer er udelukket
  (Spotifys egen formulering).
- Spotify-appen står i **Development mode**: kun konti tilføjet under
  *User Management* i dashboardet kan logge ind, højst 25. I praksis uden
  betydning — kun den enhed der afspiller musikken skal logge ind.
- På iOS starter afspilning ifølge Spotify ikke altid af sig selv efter skift af
  enhed. `activateElement()` kaldes i klik-handleren for at afbøde det.

---

## 7. Beslutninger værd at kende (så de ikke laves om ved et uheld)

**Hvorfor brættet er så omstændeligt i `Timeline.tsx`**
Kortbredden beregnes af både vandret *og* lodret plads. Fjerner man højdeloftet,
skubber et bræt med få store kort mystery-kortet ud under skærmkanten i landskab.

**Hvorfor rækkerne deles i koden og ikke med `flex-wrap`**
`flex-wrap` fylder første række grådigt: 10 kort blev 5+5, men 6 kort blev 5+1.
Og tvang man bruddet med en maks-bredde, røg 10 kort på tre rækker. Rækkerne
deles derfor eksplicit, så fordelingen altid er lige.

**Hvorfor udfoldningen ligger *oven på* brættet**
Et panel i det normale flow ville klemme brættet på en lav landskabsskærm og
bryde løftet om at intet skal scrolle.

**Hvorfor sejre gemmes som én post pr. spil-id**
Ikke som et tal. Det gør registreringen idempotent (en genrendering kan ikke tælle
dobbelt) og gør en sejr *fjernbar* igen når det vindende træk fortrydes.

**Hvorfor salmer søges på titel alene i Spotify og Wikipedia**
Salmer er krediteret deres forfatter, ikke en indspilningskunstner. `track:Amazing
Grace artist:John Newton` giver nul resultater — alle salmer var lydløse indtil
dette blev rettet. Feltet `traditional: true` i `songs.ts` styrer det.

**Hvorfor der ikke linkes til Hymnary**
Hymnary er den bedste kilde til salmers udgivelseshistorie, men deres
søge-endpoint svarer **403**, også med browser-UA. Kun slug-URL'er pr. salme
virker. Wikipedia blev testet og rammer den rigtige artikel.

**De to media queries i `index.css`**
- Landskab (≤900 px høj): to kolonner — bræt til venstre, banner + mystery-kort
  til højre. Hele spillet skal kunne være på skærmen uden scroll.
- Portræt (≥700 px bred): banner | kort | info side om side under brættet.
  Telefon stabler fortsat.

---

## 8. Udestående — kræver din hånd

Proxyen i dette miljø blokerer alle disse, så de kan ikke gøres fra en session:

**Slet tre branches** på <https://github.com/allanattach/Worship-hitster/branches>
(alle er forfædre til `main`, intet går tabt):

- `claude/hitsper-sullet-webapp-3fjsz9` — gammel udviklingsbranch
- `tmp-rename-probe` — efterladt testbranch
- `allanattach-patch-1` — fra PR #1, som blev merget

Blokerede API-kald, dokumenteret så de ikke prøves igen:
`PATCH /repos/…` (repo-indstillinger), `POST /branches/…/rename`,
`DELETE /git/refs/…`, og `git push --delete`.

---

## 9. Kendte begrænsninger (bevidste valg, ikke fejl)

- **Telefon i portræt scroller lodret** med mange kort. 10 læsbare kort kan ikke
  være på 390 px. Tablet i landskab og portræt scroller ikke.
- **Fortryd gælder kun den igangværende session.** Historikken gemmes ikke, da 25
  snapshots af en bunke på 526 sange ville fylde unødigt i localStorage.
- **Brik-tildeling er tillidsbaseret.** Appen kan ikke høre om nogen sagde titlen
  rigtigt.
- **Ingen tests i repoet.** Al verifikation er sket med ad hoc Playwright-scripts
  i scratchpad, som ikke overlever. Opskriften står i §10.

---

## 10. Udvikling

```bash
npm install
npm run dev      # dev-server
npm run build    # tsc -b && vite build
npm run lint     # oxlint
```

**Deploy** sker automatisk ved push til `main` via `.github/workflows/deploy.yml`.

Deploy-jobbet er betinget af at branchen er default branch. Det er ikke pynt:
`github-pages`-miljøet **afviser deployments fra enhver anden branch** — verificeret
ved at et forsøg fra `main` blev afvist før der overhovedet blev tildelt en runner,
dengang `main` ikke var default endnu.

**Sådan verificeres ændringer i browser** (browser-egress er blokeret i miljøet, så
man kan *ikke* ramme den live side fra Playwright — byg og server lokalt i stedet):

```bash
npm run build
mkdir -p /tmp/sim/Worship-hitster && cp -r dist/* /tmp/sim/Worship-hitster/
(cd /tmp/sim && python3 -m http.server 8096 --bind 127.0.0.1 &)
# Playwright: executablePath = /opt/pw-browsers/chromium-1194/chrome-linux/chrome,
# args ['--no-sandbox'], og gå til http://127.0.0.1:8096/Worship-hitster/
```

Undermappen `Worship-hitster/` er vigtig: den efterligner GitHub Pages' subpath, som
Vite er konfigureret til med `base: './'`.

Spiltilstand kan sættes direkte med `page.addInitScript` →
`localStorage.setItem('wh_game_state_v1', …)` for at ramme en bestemt fase uden at
spille sig derhen.

**localStorage-nøgler:**

| Nøgle | Indhold |
|---|---|
| `wh_game_state_v1` | Hele spiltilstanden (migreres ved indlæsning) |
| `wh_results_v1` | Vundne spil, én post pr. spil-id |
| `wh_min_year_v1` | Valgt ældste årgang |
| `wh_year_mode_v1` | `original` eller `recording` (se §4) |
| `wh_genres_v1` | Valgte kategorier (tom liste = alle) |
| `wh_theme_v1` | Lyst/mørkt tema |
| `wh_spotify_tokens_v1` | Access/refresh token |
| `wh_spotify_client_id_v1` | Kun hvis brugeren indtastede sit eget |
| `wh_spotify_track_cache_v1` | Sang-id → Spotify-URI + cover |

---

## 11. Oplagte næste skridt

Intet af dette er lovet eller påbegyndt — det er blot hvad der lå i luften:

- Flere sange, f.eks. danske salmer (Grundtvig, Kingo, Brorson). Bemærk at
  `traditional: true` skal sættes, ellers fejler Spotify-opslaget.
- Ombrydning til to rækker på telefon i portræt, hvis man vil undgå lodret scroll
  der også.
- Spotify Connect som alternativ til Web Playback SDK, så musikken kan sendes til
  en højttaler eller telefonens Spotify-app i stedet for at spille i browseren.
- Automatiserede tests, så verifikationen ikke skal genskabes hver gang.

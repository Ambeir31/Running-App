# Running Coach

Marathon-trainingsapp (React Native + Expo) met een schema dat zich aanpast aan je conditie.

## De app uitproberen op je iPhone

1. **iPhone:** installeer **Expo Go** uit de App Store.
2. **Computer:** installeer **Node.js (LTS)** via https://nodejs.org en **Git** via https://git-scm.com.
3. **Code ophalen** (in Terminal of PowerShell):
   ```sh
   git clone https://github.com/ambeir31/running-app.git
   cd running-app
   git checkout claude/awesome-maxwell-saybbt
   ```
   De repo is privé: log in bij GitHub als daarom gevraagd wordt.
4. **Pakketten installeren:** `npm install`
5. **App starten:** `npx expo start`. In de terminal verschijnt een QR-code.
6. **Openen op je iPhone:** zorg dat iPhone en computer op **hetzelfde wifi-netwerk** zitten. Scan de QR-code met de Camera-app en tik op de melding om te openen in Expo Go.
   Lukt dat niet (bv. bedrijfsnetwerk)? Start dan met `npx expo start --tunnel`.
7. **Aanpassingen bekijken:** schud je telefoon en kies **Reload**.

Als Expo Go meldt dat de SDK-versie niet ondersteund wordt, is een development build nodig (`eas build --profile development`). Dat vraagt een Expo-account en, om op een iPhone te installeren, een Apple Developer-account.

## Webapp (installeerbaar op je iPhone)

De app draait ook als webapp (PWA). Je gegevens (instellingen, feedback) worden bewaard in de browser van dat toestel; ze worden niet gesynchroniseerd tussen telefoon en computer.

**Online zetten met GitHub Pages** (de build gebeurt in de cloud, je hebt geen computer nodig):
1. Ga op GitHub naar de repo `running-app` > **Settings** > **Pages** > bij *Source* kies **GitHub Actions**.
   (Pages op een privé repo vereist GitHub Pro of Team; anders gebruik je Netlify of Vercel, zie verder.)
2. Ga naar **Actions** > *Deploy web app* > **Run workflow** (of push naar `main` / `claude/awesome-maxwell-saybbt`).
3. Na enkele minuten staat de app op `https://<jouw-gebruikersnaam>.github.io/running-app/`.
4. Is de deploy geblokkeerd door een branchregel? Ga naar Settings > Environments > `github-pages` en laat de branch toe.

**Op je iPhone installeren:** open de link in **Safari** > tik op **Deel** > **Zet op beginscherm**. De app opent dan schermvullend.

**Netlify of Vercel:** importeer de repo; `netlify.toml` en `vercel.json` bevatten de juiste instellingen (build `npm run build:web`, map `dist`).

**Lokaal bouwen:** `npm run build:web` (voor een subpad: `EXPO_BASE_URL=/running-app npm run build:web`).

## Ontwikkelen

```sh
npm test             # unit tests van de planner
npx tsc --noEmit     # typecontrole
```

## Routes: kaart, voorkeuren en piste
1. Routes worden zonder sleutel gemaakt: eerst via Valhalla (met voorkeuren voor rustige straten en paden), en als die niet bereikbaar is via de basisroute van OSRM. openrouteservice wordt niet gebruikt, omdat die servers geen aanvragen vanuit een webapp toelaten.
2. De kaart gebruikt OpenStreetMap/CARTO (webversie). Op native toont de app voorlopig enkel de omtrek.
3. Bij interval- en tempotrainingen staat "Op de piste (400 m)" aan: de app zoekt de dichtstbijzijnde atletiekpiste (OpenStreetMap, 15 km), maakt een warming-uproute ernaartoe en toont het baanschema.

## Routescherm
De kaart vult het hele scherm (3D-kaart via MapLibre met OpenFreeMap; wisselen tussen 3D-kaart, satelliet en eenvoudig kan rechtsboven). Onderaan staan drie routevoorstellen: tik op een kaartje of op een lijn op de kaart om er één te kiezen, of tik op "Andere routes" voor drie nieuwe. Instellingen (rondje of A naar B, voorkeuren, piste) zitten ingeklapt onderaan.

## Startpagina, schema, voortgang en doel (ronde 13)
- **Vandaag**: enkel de training van vandaag (km, duur, tempo, hartslagzone), "Gedaan ✓" loggen, grafiek van de week.
- **Schema**: huidige week + 3 volgende weken (meer weken met één tik), volumegrafiek van het hele plan, **Coachcontrole** (automatische toets aan trainingsrichtlijnen: opbouw ≤ 10%/week, herstelweken, lange loop, 80/20, afbouw, kracht, haalbaarheid streeftijd) en een knop om het schema te delen met een coach/fysio. De controle vervangt geen erkende coach of arts.
- **Voortgang**: % van de weg, voorspelde eindtijd (start / nu / doel), volume gepland vs gedaan, langste loop, mijlpalen. Vult zich met wat je logt.
- **Doel**: kies 5 km, 10 km, halve marathon, marathon, trail of eigen afstand, met datum en streeftijd; het schema wordt opnieuw opgebouwd.

### Waarop het schema steunt
Het schema volgt algemeen bekende richtlijnen; de app toont per controle de bron. Belangrijkste:
- Tempo's en voorspellingen: VDOT-model van Daniels/Gilbert (*Daniels' Running Formula*).
- Ongeveer 80% rustig / 20% hard: Seiler & Tønnessen (2009), Stöggl & Sperlich (2014, 2015).
- Afbouw (taper): 41-60% minder volume over ≤ 21 dagen, intensiteit en frequentie behouden: Bosquet e.a. (2007), meta-analyse 2023.
- Lange loop ≤ 3 uur, geleidelijk +1-2 mijl per week, piek ~20 mijl: o.a. Hal Higdon en TrainingPeaks-plannen; Daniels geeft 25-30% van de week / 150 min bij hoog volume (bronnen verschillen).
- 10%-regel: een conventie; onderzoek (Groningen 2008, Damsted 2018) vindt geen harde grens, wel risico bij plotse sprongen per sessie.
Dit blijft een automatische toets, geen vervanging van een coach, sportarts of fysio.

## Tabbladen

Vijf tabbladen in een zwevende balk onderaan: **Home · Kalender · Kaart · Coach · Voortgang**. Rechtsboven staan het tandwiel (alle instellingen) en je profielknop.

- **Home**: begroeting, een strook met de 7 dagen van deze week (tik een dag om die training te zien), een grote kaart met die training ("Gedaan? Log het", route, details) en blokken met je week, lange loop, wedstrijd, voortgang, coachcontrole en hartslagzone.
- **Kalender**: kalender en weekschema in één. De gekozen weergave (Maand, Week of Dag) wordt onthouden, net als de kaartstijl, 3D, je rondje-instellingen en open- of dichtgeklapte blokken. Kies Maand, Week of Dag in het keuzemenu rechtsboven. Swipe links/rechts voor de volgende/vorige periode. Houd een training vast en sleep ze naar een andere dag (binnen dezelfde week, vanaf vandaag); tikken en "Verplaats" kan ook.
- **Kaart**: de routekaart los van een training. Tik op het getal om zelf een afstand in te typen (of gebruik − en +). Bij *Start › Wijzig* kies je waar de ronde begint: je huidige locatie, een adres, of een pin op de kaart (de startpin kan je ook verslepen); onder "Rondje of A→B, voorkeuren" kies je een rondje of van A naar B en rustige/groene wegen.
- **Coach**: coachcontrole en AI-nakijken, je traject, de opbouw in kilometers, spelregels en bronnen, telkens ingeklapt.
- **Voortgang**: bovenaan je doel (dagen tot de wedstrijd, streeftijd, "Doel aanpassen"), daarna drie kerncijfers, je voorspelde eindtijd tegenover je doel, kilometers per week en mijlpalen.

**Training loggen**: na "Gedaan? Log het" opent één blad met km en minuten al ingevuld (en je gemiddelde hartslag), plus "Hoe voelde het?" (inspanning 1–10, hoe je je nu voelt, pijn). Eén tik op Bewaar.

**Uiterlijk** (Instellingen › Uiterlijk): een kleurpatroon (60 % hoofdkleur · 30 % tweede kleur · 10 % signaalkleur): **Storm** (storm grey · matte black · safety orange), **Desert** (desert sand · olive drab · signal yellow) of **Polar** (polar white · glacier blue · racing red). Of “Eigen kleur”: licht, donker of automatisch (volgt je iPhone), en één van 8 accentkleuren. Dit wordt per profiel bewaard, zodat iedereen meteen ziet wiens schema openstaat.

## Profielen en accounts
Iedereen opent dezelfde link en maakt een eigen profiel (eigen doel, schema, logboek en gegevens). Andermans doel wijzigt het jouwe nooit.

- **Met account (aanbevolen):** kies bij *Profiel toevoegen* een gebruikersnaam (of e-mailadres) en een wachtwoord, of later via ⚙ Instellingen › Account. Je profiel wordt dan online bewaard op de tussenserver: elke wijziging een paar seconden later, en meteen wanneer je de app verlaat.
- **Op een ander toestel:** Profielen › *Inloggen met je account* (of "Al een account? Inloggen" op het eerste scherm). Doel, schema, logboek, herstelgegevens en de Garmin-koppeling staan er meteen.
- Wijzig je op twee toestellen tegelijk, dan wint de nieuwste versie voor instellingen; gelogde trainingen, feedback en activiteiten van beide blijven bewaard.
- *Uitloggen op dit toestel* bewaart eerst alles en haalt het profiel daarna van het toestel; online blijft het staan. *Account verwijderen* wist alles online en ontkoppelt Garmin.
- Wachtwoorden worden als PBKDF2-hash bewaard (nooit als tekst). Er is geen e-mail om een vergeten wachtwoord te herstellen: noteer het goed.
- **Zonder account** blijft een profiel alleen in die browser; *Exporteer dit profiel* maakt dan een back-up.

## Instellingen en AI-coach

- **⚙ Instellingen** (rechtsboven op elk tabblad) bevat alle instellingen, ook je doel, je account en het uiterlijk.
- **AI-coach**: Schema › Coachcontrole.
  - *Zonder sleutel:* "Laat AI nakijken" kopieert de vraag en opent Claude. Kopieer daar het antwoord en tik op "Plak antwoord en pas aan".
  - *Met je eigen Claude-sleutel* (Instellingen › AI-coach): één knop.
  - In beide gevallen geeft de AI een aanpassingscode terug die de app meteen in je schema verwerkt, met "Ongedaan maken".

## Tussenserver (Cloudflare): accounts, Strava en Garmin

Een kleine gratis tussenserver bij Cloudflare (`server/strava-worker`) bewaart de accounts, de geheime Strava-sleutel en ontvangt de gegevens van Garmin. Geheime waarden gaan **alleen** in GitHub Secrets, nooit in de code of in een chat.

1. **Cloudflare** (dash.cloudflare.com):
   - **Account ID**: op de startpagina van je account, of in het adres (`dash.cloudflare.com/<account-id>`).
   - **API-token**: profielicoon rechtsboven › *Profiel* › *API-tokens* › *Token maken* › sjabloon **Cloudflare Workers bewerken** (Edit Cloudflare Workers) › *Sjabloon gebruiken*. Voeg het recht **Workers KV Storage: Edit** toe. Kies bij *Accountresources* je account, bij *Zoneresources* "Alle zones" › *Doorgaan naar overzicht* › *Token maken*.
2. **GitHub**: repo › *Settings › Secrets and variables › Actions › New repository secret*: `CLOUDFLARE_API_TOKEN` en `CLOUDFLARE_ACCOUNT_ID`.
3. **GitHub › Actions › Deploy bridge (accounts + Strava + Garmin) › Run workflow.** De workflow maakt je `workers.dev`-adres en de opslag (KV) aan, zet de tussenserver online en bouwt de app opnieuw met het juiste adres.

Wat de tussenserver bewaart: per account de wachtwoord-hash en het profiel; per Garmin-koppeling de Garmin-tokens en tot 30 dagen ingekorte gegevens (geen GPS-sporen, geen toestelnummers).

## Koppeling: Garmin via intervals.icu (gratis, aanbevolen)

Garmin Connect stuurt elke activiteit en je herstelgegevens (rusthartslag, HRV, slaap) naar intervals.icu; de app leest ze daar met je persoonlijke API-sleutel. Gratis, zonder goedkeuring. De koppeling hoort bij je profiel en werkt via je account op al je toestellen.

1. **intervals.icu › Settings › Garmin Connect › Connect.** Zet *Download activities* en *Download wellness* aan. Koppel Garmin rechtstreeks: activiteiten die intervals.icu uit Strava haalt, geeft het niet door aan andere apps.
2. **Settings › Developer Settings › API key:** maak een sleutel aan en kopieer hem.
3. **In de app:** Instellingen › Koppelingen › plak de sleutel › *Koppel intervals.icu*. De laatste 4 maanden worden opgehaald; daarna kijkt de app bij elke opening (hoogstens om de 15 minuten).

De aanvragen lopen via je tussenserver (alleen doorgeven, niets bewaren), want browsers mogen intervals.icu niet altijd rechtstreeks aanspreken. De sleutel wordt bij je profiel bewaard (en dus online bij je account), nooit in een profielexport.

## Koppeling: Garmin via Strava (vraagt een Strava-abonnement)

Garmin Connect stuurt elke activiteit vanzelf door naar Strava; de app haalt ze daar op. Sinds juni 2026 vraagt Strava een betalend abonnement om een eigen API-app te gebruiken. De koppeling hoort bij je profiel en werkt via je account op al je toestellen.

> **Makkelijkst:** open in de app *Instellingen › Koppelingen*. Het stappenplan bij "Garmin via Strava" heeft alle waarden klaar om te kopiëren en knoppen naar de juiste pagina's.

1. **Garmin Connect-app:** Meer › Instellingen › Verbonden apps › Strava › Verbinden.
2. **Strava:** maak een API-app op https://www.strava.com/settings/api. *Authorization Callback Domain* = `running-coach-strava.<jouw-subdomein>.workers.dev` (staat klaar in de app). Upload een willekeurig icoon. Noteer **Client ID** en **Client Secret**. Een nieuwe Strava-app werkt eerst alleen voor je eigen Strava-account; voor meer personen vraag je bij Strava (gratis) een hogere limiet aan.
3. **GitHub** (*Settings › Secrets and variables › Actions*): *Variable* `STRAVA_CLIENT_ID`; *Secret* `STRAVA_CLIENT_SECRET`.
4. **GitHub › Actions › Deploy bridge (accounts + Strava + Garmin) › Run workflow.** De app wordt daarna vanzelf opnieuw gebouwd.
5. **In de app:** Instellingen › Koppelingen › *Controleer* › *Koppel Strava*.

## Koppeling: Garmin Connect rechtstreeks (officieel Garmin-programma)

Hiermee komt **alles van je horloge** binnen: loopjes, andere sporten (fietsen, zwemmen, kracht…), slaap, HRV, rusthartslag en stress. Garmin geeft deze toegang alleen na goedkeuring. De koppeling hoort bij je profiel en reist dus mee met je account.

> **Makkelijkst:** open in de app *Instellingen › Garmin Connect*. Daar staat een stappenplan met alle adressen klaar om te kopiëren (callback-URL, push-URL met een zelf gemaakte push-sleutel) en knoppen die de juiste GitHub-pagina's openen. Je vult enkel je eigen Consumer Key en Secret in, en tikt daarna op *Controleer*.

1. **Aanvragen:** https://developer.garmin.com/gc-developer-program/ › *Request access*. Vraag de **Health API** en **Activity API** aan. Goedkeuring kan enkele weken duren en is niet gegarandeerd.
2. **In het Garmin developer portal:**
   - Maak een app en noteer de **Consumer Key** (client ID) en het **Consumer Secret** (geheim).
   - Redirect-/callback-adres: `https://running-coach-strava.<jouw-subdomein>.workers.dev/garmin/callback`
   - Push-adres voor *Activities, Dailies, Sleeps, HRV* en *Deregistrations*: `https://running-coach-strava.<jouw-subdomein>.workers.dev/garmin/push/<GARMIN_PUSH_KEY>`. Kies **push** (of ping).
   - Andere adressen voor inloggen of tokens in het portal? Zet ze als `GARMIN_AUTH_URL` / `GARMIN_TOKEN_URL` in `server/strava-worker/wrangler.toml` (`[vars]`).
3. **GitHub** (*Settings › Secrets and variables › Actions*): *Variable* `GARMIN_CLIENT_ID`; *Secrets* `GARMIN_CLIENT_SECRET` en `GARMIN_PUSH_KEY`.
4. **GitHub › Actions › Deploy bridge (accounts + Strava + Garmin) › Run workflow.**
5. **In de app:** Instellingen › Garmin Connect › *Koppel Garmin Connect*. Garmin stuurt je laatste 30 dagen binnen enkele minuten door. *Ontkoppel* meldt je af bij Garmin en wist alles op de tussenserver.


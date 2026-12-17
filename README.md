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

## Meerdere personen
Iedereen opent dezelfde link, vult bij het eerste bezoek zijn/haar eigen gegevens en doel in (welkomscherm) en krijgt een eigen schema. Alles staat lokaal in de browser van dat toestel: andermans doel wijzigt het jouwe nooit. Op één toestel kunnen meerdere profielen bestaan (profielknop rechtsboven › Profielen beheren). Er is geen account of synchronisatie: gebruik "Exporteer dit profiel" om gegevens naar een ander toestel te verhuizen of als back-up (wissen van browserdata wist het profiel).

## Instellingen, koppelhulp en AI-coach

- **⚙ Instellingen** (rechtsboven op elk tabblad) bevat alle instellingen, ook je doel en het uiterlijk.
- **Koppelhulp**: Instellingen › Apps koppelen (of de stap "Koppelingen" in de intake) begeleidt je per scherm: wat je moet openen, wat je moet kopiëren (met Kopieer-knoppen) en waar je de sleutel plakt. Op het einde wordt de koppeling meteen gemaakt.
- **AI-coach**: Schema › Coachcontrole.
  - *Zonder sleutel:* "Laat AI nakijken" kopieert de vraag en opent Claude. Kopieer daar het antwoord en tik op "Plak antwoord en pas aan".
  - *Met je eigen Claude-sleutel* (Instellingen › AI-coach): één knop.
  - In beide gevallen geeft de AI een aanpassingscode terug die de app meteen in je schema verwerkt, met "Ongedaan maken".

## Koppeling: Garmin (via Strava of rechtstreeks)

In de app: **⚙ Instellingen › Apps koppelen**. De koppelingen moeten één keer ingesteld worden. De waarden hieronder zijn geen wachtwoorden, behalve waar "geheim" staat. Geheime waarden gaan **alleen** in GitHub Secrets, nooit in de code of in een chat.

### 1. Garmin via Strava — eenvoudige manier (aanbevolen, ±5 minuten)
1. Garmin Connect-app: Meer › Instellingen › Verbonden apps › Strava › Verbinden.
2. Open https://www.strava.com/settings/api en maak een app:
   - naam "Running Coach", categorie "Training";
   - website `https://ambeir31.github.io/Running-App`;
   - Authorization Callback Domain `ambeir31.github.io`.
3. In de app: Instellingen › Apps koppelen › *Zelf invullen*. Plak de **Client ID** en het **Client Secret**, tik *Bewaar* en daarna *Koppel met Strava*.

Het Client Secret blijft alleen op dat toestel en gaat niet mee in een profielexport. Lukt deze manier niet (bv. omdat Strava de browser blokkeert), gebruik dan de tussenserver hieronder.

### Tussenserver (Cloudflare) voor Strava

Een kleine gratis tussenserver bij Cloudflare (`server/strava-worker`) bewaart de geheime **Strava**-sleutel, wat een webapp niet zelf mag. Ze slaat zelf niets op. Nodig:

1. **Cloudflare** (dash.cloudflare.com):
   - **Account ID**: op de startpagina van je account, of in het adres (`dash.cloudflare.com/<account-id>`).
   - **API-token**: profielicoon rechtsboven › *Profiel* › *API-tokens* › *Token maken* › sjabloon **Cloudflare Workers bewerken** (Edit Cloudflare Workers) › *Sjabloon gebruiken*. Kies bij *Accountresources* je account, bij *Zoneresources* "Alle zones" › *Doorgaan naar overzicht* › *Token maken*. Kopieer de token (geheim, wordt maar één keer getoond).
2. **GitHub**: repo › *Settings › Secrets and variables › Actions › New repository secret*: `CLOUDFLARE_API_TOKEN` en `CLOUDFLARE_ACCOUNT_ID`.
3. **GitHub › Actions › Deploy bridge (Strava + Garmin) › Run workflow.** De workflow maakt zelf je `workers.dev`-adres aan als je er nog geen hebt, zet de tussenserver online en bouwt de app opnieuw met het juiste adres.

### 1b. Garmin via Strava — met tussenserver (gevorderd)
Garmin geeft rechtstreekse toegang alleen aan goedgekeurde bedrijven. Daarom loopt de koppeling via Strava: Garmin Connect stuurt elke activiteit automatisch door naar Strava. Strava vraagt een geheime sleutel, en die kan niet in een webapp staan. Een kleine gratis tussenserver bij Cloudflare (`server/strava-worker`) bewaart die sleutel. De tussenserver slaat zelf niets op.

1. **Garmin Connect-app:** Meer › Instellingen › Verbonden apps › Strava › Verbinden.
2. **Cloudflare**: zie *Tussenserver* hierboven (de twee Cloudflare-sleutels). Je `workers.dev`-adres staat na de eerste deploy in de samenvatting van de workflow.
3. **Strava:** maak een API-app op strava.com/settings/api.
   - Website: `https://ambeir31.github.io/Running-App`
   - Authorization Callback Domain: `running-coach-strava.<jouw-subdomein>.workers.dev`
   - Noteer de **Client ID** en de **Client Secret** (geheim).
   - Een nieuwe Strava-app werkt eerst alleen voor jouw eigen account. Voor meer personen vraag je bij Strava een hogere limiet aan.
4. **GitHub:** ga in de repo naar *Settings › Secrets and variables › Actions*.
   - *Secret*: `STRAVA_CLIENT_SECRET` (naast de twee Cloudflare-secrets)
   - *Variable*: `STRAVA_CLIENT_ID`
5. **GitHub › Actions:** start **Deploy bridge (Strava + Garmin)** (*Run workflow*); de app wordt daarna vanzelf opnieuw gebouwd.
6. **In de app:** Instellingen › Apps koppelen › *Koppel met Strava*.
   - Daarna haalt de app je loopjes op bij het openen en telkens je terugkeert naar de app (hoogstens om de 15 minuten).
   - Je niveau wordt bijgewerkt (Instellingen › Niveau & Garmin).
   - Trainingen waarop je gelopen hebt, worden afgevinkt.

Alle waarden kunnen ook rechtstreeks in de app ingevuld worden: Koppelingen › *Zelf invullen*.

### 2. Garmin Connect rechtstreeks (officieel Garmin-programma)

Hiermee komt **alles van je horloge** binnen: loopjes, andere sporten (fietsen, zwemmen, kracht…), slaap, HRV, rusthartslag en stress. Garmin geeft deze toegang alleen na goedkeuring.

> **Makkelijkst:** open in de app *Instellingen › Koppelingen*. Daar staat een stappenplan met alle adressen klaar om te kopiëren (callback-URL, push-URL met een zelf gemaakte push-sleutel) en knoppen die de juiste GitHub-pagina's openen. Je vult enkel je eigen Consumer Key en Secret in, en tikt daarna op *Controleer*.

1. **Aanvragen:** https://developer.garmin.com/gc-developer-program/ › *Request access*. Vraag de **Health API** en **Activity API** aan. Beschrijf het als een persoonlijke trainingsapp. Goedkeuring kan enkele weken duren en is niet gegarandeerd.
2. **Na goedkeuring, in het Garmin developer portal:**
   - Maak een app en noteer de **Consumer Key** (client ID) en het **Consumer Secret** (geheim).
   - Redirect-/callback-adres: `https://running-coach-strava.<jouw-subdomein>.workers.dev/garmin/callback`
   - Push-adres (Endpoint Configuration) voor *Activities, Dailies, Sleeps, HRV* en *Deregistrations*: `https://running-coach-strava.<jouw-subdomein>.workers.dev/garmin/push/<GARMIN_PUSH_KEY>`. Kies **push** (of ping, dat werkt ook).
   - Staan er in het portal andere adressen voor inloggen of tokens dan `connect.garmin.com/oauth2Confirm` en `diauth.garmin.com/di-oauth2-service/oauth/token`, zet ze dan als variabele `GARMIN_AUTH_URL` / `GARMIN_TOKEN_URL` in `server/strava-worker/wrangler.toml` (`[vars]`).
3. **Cloudflare-token:** voeg aan je API-token het recht **Workers KV Storage: Edit** toe. Garmin *stuurt* zijn gegevens, dus de tussenserver bewaart ze maximaal 30 dagen in een kleine opslag tot de app ze ophaalt.
4. **GitHub** (*Settings › Secrets and variables › Actions*):
   - *Variable*: `GARMIN_CLIENT_ID`
   - *Secrets*: `GARMIN_CLIENT_SECRET` en `GARMIN_PUSH_KEY` (zelf te kiezen, lange willekeurige tekst: maakt het push-adres geheim)
5. **GitHub › Actions › Deploy bridge (Strava + Garmin) › Run workflow.** Het push-adres staat daarna in de samenvatting.
6. **In de app:** Instellingen › Apps koppelen › *Koppel Garmin Connect*. Log in bij Garmin en geef toestemming. Garmin stuurt je laatste 30 dagen binnen enkele minuten door.

Wat de tussenserver bewaart: per persoon de Garmin-tokens en tot 30 dagen ingekorte gegevens (geen GPS-sporen, geen toestelnummers). *Ontkoppel* in de app meldt je af bij Garmin en wist alles op de tussenserver.


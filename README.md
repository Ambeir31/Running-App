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

Vijf tabbladen in een zwevende balk onderaan: **Home · Schema · Kaart · Coach · Voortgang**. Rechtsboven staan het tandwiel (alle instellingen) en je profielknop.

- **Home**: begroeting, een strook met de 7 dagen van deze week (tik een dag om die training te zien), een grote kaart met die training ("Gedaan? Log het", route, details) en blokken met je week, lange loop, wedstrijd, voortgang, coachcontrole en hartslagzone.
- **Schema**: kalender en weekschema in één. Kies Maand, Week of Dag in het keuzemenu rechtsboven. Swipe links/rechts voor de volgende/vorige periode. Houd een training vast en sleep ze naar een andere dag (binnen dezelfde week, vanaf vandaag); tikken en "Verplaats" kan ook.
- **Kaart**: de routekaart los van een training. Tik op het getal om zelf een afstand in te typen (of gebruik − en +); onder "Rondje of A→B, voorkeuren" kies je een rondje of van A naar B en rustige/groene wegen.
- **Coach**: coachcontrole en AI-nakijken, je traject, de opbouw in kilometers, spelregels en bronnen, telkens ingeklapt.
- **Voortgang**: bovenaan je doel (dagen tot de wedstrijd, streeftijd, "Doel aanpassen"), daarna drie kerncijfers, je voorspelde eindtijd tegenover je doel, kilometers per week en mijlpalen.

**Training loggen**: na "Gedaan? Log het" opent één blad met km en minuten al ingevuld, plus "Hoe voelde het?" (inspanning 1–10, hoe je je nu voelt, pijn). Eén tik op Bewaar.

**Uiterlijk** (Instellingen › Uiterlijk): licht, donker of automatisch (volgt je iPhone), en één van 8 accentkleuren. Dit wordt per profiel bewaard, zodat iedereen meteen ziet wiens schema openstaat.

### iPhone-agenda (via de app Opdrachten)

Een webapp mag de agenda van je iPhone niet zelf lezen. De app **Opdrachten** (Shortcuts) van Apple kan dat wel, voor alle agenda's die in de Agenda-app staan (iCloud, werk, Google, …). Eén keer instellen, ± 3 minuten; de app begeleidt je: **⚙ Instellingen › Agenda › Koppel mijn iPhone-agenda**.

1. Opdrachten › **+** › noem de opdracht *Agenda naar Running Coach*.
2. Taak **Zoek agenda-activiteiten** (Find Calendar Events), filter: Begindatum ligt in de volgende 120 dagen.
3. **Herhaal met elk** met daarin een **Tekst**: `Begindatum | Einddatum | Titel` (via Herhaalitem).
4. Onderaan **Kopieer naar klembord** (Herhaalresultaten). Gereed.
5. Voer de opdracht uit (de eerste keer: *Sta toe*), open de app en tik op **Plak mijn iPhone-agenda**.

Bijwerken: voer de opdracht opnieuw uit en tik op *Werk iPhone-agenda bij*. Na een week toont Instellingen een herinnering. Alleen titel en uur worden bewaard, op dit toestel.

## Meerdere personen
Iedereen opent dezelfde link, vult bij het eerste bezoek zijn/haar eigen gegevens en doel in (welkomscherm) en krijgt een eigen schema. Alles staat lokaal in de browser van dat toestel: andermans doel wijzigt het jouwe nooit. Op één toestel kunnen meerdere profielen bestaan (profielknop rechtsboven › Profielen beheren). Er is geen account of synchronisatie: gebruik "Exporteer dit profiel" om gegevens naar een ander toestel te verhuizen of als back-up (wissen van browserdata wist het profiel).

## Instellingen, koppelhulp en AI-coach

- **⚙ Instellingen** (rechtsboven op elk tabblad) bevat alle instellingen, ook je doel en het uiterlijk.
- **Koppelhulp**: Instellingen › Apps koppelen (of de stap "Koppelingen" in de intake) begeleidt je per scherm: wat je moet openen, wat je moet kopiëren (met Kopieer-knoppen) en waar je de sleutel plakt. Op het einde wordt de koppeling meteen gemaakt.
- **AI-coach**: Schema › Coachcontrole.
  - *Zonder sleutel:* "Laat AI nakijken" kopieert de vraag en opent Claude. Kopieer daar het antwoord en tik op "Plak antwoord en pas aan".
  - *Met je eigen Claude-sleutel* (Instellingen › AI-coach): één knop.
  - In beide gevallen geeft de AI een aanpassingscode terug die de app meteen in je schema verwerkt, met "Ongedaan maken".

## Koppelingen: Garmin (via Strava), Google Agenda, Outlook

In de app: **⚙ Instellingen › Apps koppelen**. De koppelingen moeten één keer ingesteld worden. De waarden hieronder zijn geen wachtwoorden, behalve waar "geheim" staat. Geheime waarden gaan **alleen** in GitHub Secrets, nooit in de code of in een chat.

### 1. Garmin via Strava — eenvoudige manier (aanbevolen, ±5 minuten)
1. Garmin Connect-app: Meer › Instellingen › Verbonden apps › Strava › Verbinden.
2. Open https://www.strava.com/settings/api en maak een app:
   - naam "Running Coach", categorie "Training";
   - website `https://ambeir31.github.io/Running-App`;
   - Authorization Callback Domain `ambeir31.github.io`.
3. In de app: Instellingen › Apps koppelen › *Zelf invullen*. Plak de **Client ID** en het **Client Secret**, tik *Bewaar* en daarna *Koppel met Strava*.

Het Client Secret blijft alleen op dat toestel en gaat niet mee in een profielexport. Lukt deze manier niet (bv. omdat Strava de browser blokkeert), gebruik dan de tussenserver hieronder.

### Tussenserver (Cloudflare): iPhone-agenda automatisch, en Strava

Een kleine gratis tussenserver bij Cloudflare (`server/strava-worker`) doet twee dingen die een webapp niet zelf mag: je **iCloud-agenda** ophalen en de geheime **Strava**-sleutel bewaren. Ze slaat zelf niets op. Voor de agenda zijn enkel twee Cloudflare-sleutels nodig:

1. **Cloudflare** (dash.cloudflare.com):
   - **Account ID**: op de startpagina van je account, of in het adres (`dash.cloudflare.com/<account-id>`).
   - **API-token**: profielicoon rechtsboven › *Profiel* › *API-tokens* › *Token maken* › sjabloon **Cloudflare Workers bewerken** (Edit Cloudflare Workers) › *Sjabloon gebruiken*. Kies bij *Accountresources* je account, bij *Zoneresources* "Alle zones" › *Doorgaan naar overzicht* › *Token maken*. Kopieer de token (geheim, wordt maar één keer getoond).
2. **GitHub**: repo › *Settings › Secrets and variables › Actions › New repository secret*: `CLOUDFLARE_API_TOKEN` en `CLOUDFLARE_ACCOUNT_ID`.
3. **GitHub › Actions › Deploy bridge (Strava + agenda) › Run workflow.** De workflow maakt zelf je `workers.dev`-adres aan als je er nog geen hebt, zet de tussenserver online en bouwt de app opnieuw met het juiste adres.
4. **In de app**: Instellingen › Agenda › *Koppel mijn iPhone-agenda*. Per agenda: Agenda-app › *Agenda's* › ⓘ › *Openbare agenda* › *Deel link…* › *Kopieer*, en plak de link in de app. Daarna haalt de app je afspraken vanzelf op als je ze opent (hoogstens om de 3 uur).

Agenda's die niet in iCloud staan (werk/Exchange, "Op mijn iPhone") deel je via de app Opdrachten (zie hieronder).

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
5. **GitHub › Actions:** start **Deploy bridge (Strava + agenda)** (*Run workflow*); de app wordt daarna vanzelf opnieuw gebouwd.
6. **In de app:** Instellingen › Apps koppelen › *Koppel met Strava*.
   - Daarna haalt de app je loopjes op, minstens om de 3 uur bij het openen.
   - Je niveau wordt bijgewerkt (Instellingen › Niveau & Garmin).
   - Trainingen waarop je gelopen hebt, worden afgevinkt.

### 2. Google Agenda
Hiervoor is geen server nodig: de browser vraagt zelf leestoegang.
1. Maak op console.cloud.google.com een project aan (bv. "Running Coach").
2. Ga naar *APIs & Services › Library*, zoek **Google Calendar API** en klik op **Enable**.
3. Stel het *OAuth consent screen* (Google Auth Platform) in:
   - type External, met een naam en je e-mailadres;
   - bij *Data access*: scope `.../auth/calendar.readonly`;
   - bij *Audience*: laat de status op **Testing** en voeg jezelf (en wie de app nog gebruikt) toe als **test user**.
4. Kies *Credentials › Create credentials › OAuth client ID*:
   - type **Web application**;
   - *Authorized JavaScript origins*: `https://ambeir31.github.io`.
5. Zet de Client ID in GitHub als *Variable* `GOOGLE_CLIENT_ID` en start **Deploy web app**.

Google toont bij het verbinden "Google heeft deze app niet geverifieerd". Voor je eigen testproject is dat normaal: kies *Doorgaan*.

### 3. Outlook / Microsoft 365
1. Kies op entra.microsoft.com *App registrations › New registration*:
   - *Supported account types*: organisaties **en** persoonlijke Microsoft-accounts;
   - *Redirect URI*: platform **Single-page application**, `https://ambeir31.github.io/Running-App/koppeling`.
2. Voeg bij *API permissions* toe: Microsoft Graph › Delegated › `Calendars.Read`.
3. Zet de **Application (client) ID** in GitHub als *Variable* `MS_CLIENT_ID` en start **Deploy web app**.

Een persoonlijk Microsoft-account heeft soms eerst een (gratis) Azure-directory nodig voor je apps kan registreren.

Alle waarden kunnen ook rechtstreeks in de app ingevuld worden: Koppelingen › *Zelf invullen*. Voor de agenda van je iPhone: zie hieronder.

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

## Meerdere personen
Iedereen opent dezelfde link, vult bij het eerste bezoek zijn/haar eigen gegevens en doel in (welkomscherm) en krijgt een eigen schema. Alles staat lokaal in de browser van dat toestel: andermans doel wijzigt het jouwe nooit. Op één toestel kunnen meerdere profielen bestaan (Doel › Profielen). Er is geen account of synchronisatie: gebruik "Exporteer dit profiel" om gegevens naar een ander toestel te verhuizen of als back-up (wissen van browserdata wist het profiel).

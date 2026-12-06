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

## Ontwikkelen

```sh
npm test             # unit tests van de planner
npx tsc --noEmit     # typecontrole
```

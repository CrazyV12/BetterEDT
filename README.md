# BetterEDT — Emploi du temps UCA

Application mobile **Android & iOS** (React Native / Expo / TypeScript) permettant aux étudiants de l'Université Clermont Auvergne (UCA) de consulter leur emploi du temps de manière fluide, minimaliste et hors-ligne à partir des flux iCalendar (`.ics`) ADE Campus.

## Fonctionnalités

- **Sélection par formation & groupes** : navigation dans les 33 composantes de l'UCA ou recherche instantanée, avec génération automatique du lien `.ics` sur l'année universitaire complète.
- **Vues optimisées 120 FPS** :
  - **Semaine** (vue par défaut) : grille horaire adaptée à la hauteur de l'écran sans scroll vertical, swipe latéral 1:1.
  - **Jour** : bandeau continu sur 7 jours et liste des cours avec swipe latéral.
  - **À venir** : chronologie des prochains cours.
- **Mode hors-ligne & détection des changements** : sauvegarde locale automatique (`AsyncStorage`), actualisation à l'ouverture et pull-to-refresh animé, mise en évidence des cours modifiés ou ajoutés.
- **Thèmes** : Clair, Sombre ou Appareil (par défaut).
- **Parser ADE Campus dédié** (`src/core/`) : dépliage RFC 5545, conversion UTC → `Europe/Paris` (CET/CEST), extraction des types (`CM`, `TD`, `TP`, `EXAMEN`, `TUTORAT`), salles, enseignants, outils et groupes.

## Télécharger l'APK (Android)

L'APK autonome compilé localement (`arm64-v8a` + `armeabi-v7a`, Android 7.0+) est téléchargeable directement ici :

- **[Télécharger BetterEDT-v1.0.0.apk](https://github.com/CrazyV12/BetterEDT/raw/main/releases/BetterEDT-v1.0.0.apk)**

## Version Web & iPhone (PWA responsive)

BetterEDT fonctionne aussi en **application web responsive** (PC, tablette et iPhone via Safari → *Partager → Sur l'écran d'accueil*).

### Tester en local (avec synchronisation UCA en direct)

```bash
npm install
npm run build:web
npm run web:preview
```

Puis ouvrez `http://localhost:4173` dans votre navigateur.

### Déployer gratuitement (Vercel ou Cloudflare Pages)

Le dépôt inclut déjà le relais serverless sécurisé `/api/ics` (nécessaire pour contourner la restriction CORS du serveur UCA depuis un navigateur) :

- **Vercel** (`vercel.json` + `api/ics.ts`) : importez le dépôt GitHub `CrazyV12/BetterEDT` et cliquez sur **Deploy** (configuration détectée automatiquement).
- **Cloudflare Pages** (`functions/api/ics.ts`) : connectez le dépôt avec la commande de build `npm run build:web` et le dossier de sortie `dist`.

## Démarrage rapide (Expo Go)

```bash
npm install
npx expo start
```

Scannez le QR code avec **Expo Go** sur Android ou iOS.

## Scripts utiles

```bash
npm test          # Lance la suite de tests unitaires (Vitest)
npm run typecheck # Vérifie le typage TypeScript strict
```

> Application étudiante indépendante, non affiliée à l'Université Clermont Auvergne.

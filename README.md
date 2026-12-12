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

L'APK autonome compilé localement (`arm64-v8a` + `armeabi-v7a`, Android 7.0+) est disponible directement dans le dépôt :

- **[BetterEDT-v1.0.0.apk](./releases/BetterEDT-v1.0.0.apk)** *(cliquez sur « Download raw file » sur GitHub puis installez-le sur votre téléphone Android)*

## Démarrage rapide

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

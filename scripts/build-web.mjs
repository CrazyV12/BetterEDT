import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const publicDir = path.join(rootDir, 'public');
const indexPath = path.join(distDir, 'index.html');

console.log('[build-web] Exporting Expo Web bundle...');
execSync('npx expo export --platform web --clear', {
  cwd: rootDir,
  stdio: 'inherit',
});

// Copy PWA assets from public/ into dist/
if (fs.existsSync(publicDir)) {
  for (const entry of fs.readdirSync(publicDir)) {
    const src = path.join(publicDir, entry);
    const dst = path.join(distDir, entry);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

if (!fs.existsSync(indexPath)) {
  throw new Error(`Missing exported index.html at ${indexPath}`);
}

let html = fs.readFileSync(indexPath, 'utf8');

// Ensure French language attribute
html = html.replace(/<html\b[^>]*>/i, '<html lang="fr">');

// Replace or ensure proper viewport-fit=cover for iPhone notch/home bar & mobile Safari
html = html.replace(
  /<meta\s+name="viewport"[^>]*>/i,
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
);

// Set clean page title
html = html.replace(
  /<title>[^<]*<\/title>/i,
  '<title>BetterEDT — Emploi du temps UCA</title>',
);

const pwaHeadTags = `
  <meta name="description" content="Emploi du temps fluide, minimaliste et hors-ligne pour les étudiants de l'Université Clermont Auvergne." />
  <meta name="theme-color" content="#151F32" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="BetterEDT" />
  <meta name="mobile-web-app-capable" content="yes" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <style id="betteredt-responsive-reset">
    html, body {
      height: 100%;
      height: 100dvh;
      margin: 0;
      padding: 0;
      overflow: hidden;
      overscroll-behavior: none;
      -webkit-tap-highlight-color: transparent;
      background-color: #151F32;
    }
    #root {
      display: flex;
      height: 100%;
      height: 100dvh;
      width: 100%;
      padding-top: env(safe-area-inset-top);
      padding-bottom: env(safe-area-inset-bottom);
      padding-left: env(safe-area-inset-left);
      padding-right: env(safe-area-inset-right);
      box-sizing: border-box;
    }
    * {
      scrollbar-width: thin;
    }
  </style>
`;

if (!html.includes('id="betteredt-responsive-reset"')) {
  html = html.replace('</head>', `${pwaHeadTags}\n</head>`);
}

const swRegisterScript = `
  <script>
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      });
    }
  </script>
`;

if (!html.includes("navigator.serviceWorker.register('/sw.js')")) {
  html = html.replace('</body>', `${swRegisterScript}\n</body>`);
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('[build-web] PWA metadata, iOS safe-area & responsive styles injected into dist/index.html');

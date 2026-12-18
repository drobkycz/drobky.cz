# drobky.cz (Astro + Tailwind)

Statický Astro web připravený pro Cloudflare Pages deployment.

## Lokální spuštění

1. Nainstaluj Node.js 20.
2. Nainstaluj závislosti:
   ```bash
   npm install
   ```
3. Spusť dev server:
   ```bash
   npm run dev
   ```
4. Produkční build:
   ```bash
   npm run build
   ```

## Deploy na Cloudflare Pages

Nastav v Cloudflare Pages:

- Framework preset: `Astro`
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: `20`

Projekt používá statický Astro výstup (`output: static`), tedy bez serverových endpointů.

## Instagram API cache

Cache feedu je v souboru `src/data/instagram.json`.

Lokální refresh:

```bash
INSTAGRAM_ACCESS_TOKEN=... npm run fetch:instagram
```

Při chybě API, chybějícím tokenu nebo selhání stažení skript skončí chybou. Web používá poslední uložené fotky z `public/instagram/`.
`INSTAGRAM_USER_ID` je volitelný (když chybí, používá se endpoint `/me/media`).

### GitHub Actions cron

Workflow je v `/.github/workflows/instagram-cache.yml` a běží každých 6 hodin.

Nastav v repozitáři secrets:

- `INSTAGRAM_ACCESS_TOKEN`
- `INSTAGRAM_USER_ID` (volitelné)
- `INSTAGRAM_STATE_KEY` (32 náhodných bajtů v hexadecimálním zápisu)

Použij dlouhodobý token pro Instagram Login s oprávněním `instagram_business_basic`.
Po prvním úspěšném načtení dat workflow obnoví token při prvním běhu po 25 hodinách
a potom každých 30 dní. Aktivní token a termín další obnovy ukládá do
`.github/instagram.enc` pomocí AES-256-GCM. Původní secret zůstává stejný.
Při ruční změně tokenu nebo klíče začíná nový cyklus. Při výměně klíče proto
nastav i nový platný token. Po změně spusť Refresh Instagram Cache ručně.
Pokud obnova selže, další běh ji zopakuje.

## Admin (Decap CMS)

Admin je dostupný na `/admin`.

Konfigurace je v `public/admin/config.yml`:

- články se ukládají do `src/content/posts/*.md`
- media upload jde do `public/uploads`
- pro lokální práci je zapnuté `local_backend: true`

Důležité:

- v `public/admin/config.yml` změň `backend.repo` z `OWNER/REPO` na skutečný GitHub repozitář
- přihlášení/autorizaci pro produkci doplníme v dalším kroku

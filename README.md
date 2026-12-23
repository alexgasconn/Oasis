# Oasis

Oasis is a mobile-first progressive web application for locating nearby water fountains, drinking water taps, and natural springs while moving outdoors. It is designed for runners, cyclists, hikers, walkers, and urban travelers who need fast hydration decisions without navigating a generic map workflow.

The application combines live device geolocation, open geospatial data from OpenStreetMap via Overpass API, and an offline-oriented map experience. The result is a focused field utility that answers one question with minimal friction: where is the nearest usable water source from my current or selected position?

## Project Overview

### What the app does

Oasis continuously tracks the user's location, queries nearby drinking water features, ranks them by distance, and presents the result through two synchronized interfaces:

- An interactive map with proximity context, nearest-source guidance, and direct navigation actions.
- A sortable proximity list optimized for quick scanning and one-tap route launch.

The app is optimized for on-the-go use on phones, including high-accuracy GPS tracking, a compass mode, haptic feedback, persistent screen wake lock, and progressive offline behavior.

### Who it is for

- Runners who need hydration points without breaking pace.
- Cyclists and bikepackers who need fast visual confirmation of refill options.
- Hikers and trail users who need natural springs and drinking water points.
- Travelers exploring unfamiliar cities where public fountains are not obvious.

### Problem it solves

Generic map apps can show water points, but they usually require manual search, are cluttered with unrelated places, and behave poorly when signal is weak. Oasis reduces that interaction cost by:

- fetching only water-related features,
- computing distance and nearest-target status automatically,
- exposing fast navigation and share actions,
- including local Catalunya map tiles and fountain locations for offline use.

## Data Sources

### Primary source

The app uses public OpenStreetMap data through multiple Overpass API mirrors. It queries point features around the target coordinate for:

- `amenity=drinking_water`
- `amenity=fountain` with `drinking_water=yes`
- `man_made=water_tap` with `drinking_water=yes`

### Data formats involved

- JSON responses returned by Overpass API.
- Browser geolocation coordinates from the W3C Geolocation API.
- Device orientation events from the browser sensor APIs.
- Local browser storage via `localStorage` and Cache Storage.
- PWA manifest metadata and static icon assets under `public/`.

### Ratings backend

Fountain data comes directly from open data providers. Optional community ratings use Supabase; the app has no user accounts or custom API server.

### Configurar Supabase para las valoraciones

1. Crea una cuenta en [Supabase](https://supabase.com/) y un proyecto nuevo. Guarda la contraseña de la base de datos en un lugar seguro; no hace falta incluirla en Oasis.
2. Cuando el proyecto esté listo, abre **SQL Editor**, crea una consulta y ejecuta, por orden, el contenido completo de estos archivos: `supabase/migrations/0000_enable_pgcrypto.sql`, `supabase/migrations/0001_create_ratings.sql` y `supabase/migrations/0002_rating_criteria.sql`. Son migraciones consecutivas: ejecuta cada una una sola vez. Si el proyecto ya tenía las dos primeras aplicadas, ejecuta solo la tercera.
3. En **Connect** o en **Project Settings → API**, copia la URL del proyecto y la clave **Publishable** (o la antigua clave **anon public**). Nunca uses la clave `secret` ni `service_role` en la app.
4. Añade a tu archivo `.env` local, sin borrar otras variables que necesites:

   ```dotenv
   VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
   VITE_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICA
   ```

5. Reinicia `npm run dev`. Abre una fuente desde el mapa o pulsando su nombre en la lista, valora al menos un criterio y envía. Comprueba en **Table Editor → ratings** que aparece la fila y vuelve a abrir la fuente para ver la media.
6. Para una versión alojada o Capacitor, configura las mismas variables en el entorno de compilación y vuelve a ejecutar `npm run build`; en móvil ejecuta también `npx cap sync`. Las variables `VITE_` se incorporan al código público al compilar: no contienen secretos.

Las puntuaciones de temperatura, sabor, caudal y valoración general son independientes y opcionales. Tanto en los detalles como en cada tarjeta de la lista se muestran las medias y el número de votos de cada criterio, además del total de valoraciones. Los criterios sin votos se indican explícitamente, incluso si hay notas en otros criterios. En Ajustes se puede filtrar el mapa y la lista por una nota general mínima. El filtro excluye fuentes sin nota general y no se aplica mientras se cargan las valoraciones o si no están disponibles; la app avisa en ambos casos. Las valoraciones requieren conexión; no se guardan para enviarlas más tarde. Los nombres y comentarios son públicos. Cualquier visitante puede enviar varias valoraciones: esta configuración anónima no impide el spam ni los votos repetidos y necesita protección adicional antes de confiar en ellos.

## Key Features

### Nearby fountain discovery

Oasis fetches fountains around the current or selected coordinate and filters them to the user-configured radius. The app always computes the nearest fountain and uses it to drive the proximity indicator, compass target, list ordering, and map polyline.

The map and fountain search start in Barcelona while waiting for GPS, and remain there if location is unavailable or permission is denied. Barcelona is a browsing default, not a simulated user position: the blue location marker only appears after a real GPS fix.

### Map-first field workflow

The main map view shows:

- the user position and accuracy ring,
- the selected target pin if the user taps the map,
- visible fountain markers only within the current viewport buffer,
- a dashed line to the nearest fountain when compass mode is active,
- custom zoom controls and map-style selection.

### Hydration safety indicator

The top status banner classifies the nearest water point into three practical thresholds:

- `<= 150 m`: Oasis
- `<= 500 m`: Safe
- `> 500 m`: Caution

This turns raw distance into an action-oriented signal suitable for mobile use.

### Compass guidance

When device orientation is available, the compass widget computes the bearing from the user's coordinates to the nearest fountain and rotates a needle smoothly using spring animation. This is intended for real-world directional guidance rather than decorative UI.

### List mode

List mode transforms the same fountain dataset into a ranked, scrollable set of cards with distance, estimated walking time, potability badge, one-tap navigation, and per-criterion rating averages and vote counts. The fixed list header includes an X to return to the map, including when the list is empty or location is pending.

### Offline behavior

Oasis bundles OpenStreetMap-derived vector tiles and fountain locations for Catalunya. The 7,682 fountain locations, including 2,418 in Barcelona and its immediate surroundings, are compiled directly into the app and available immediately, without a separate data request or a previous fountain search. Standard, light, and dark offline styles share the same local tiles.

- Android/iOS: `npm run build` followed by `npx cap sync` copies the maps and fountains into the native app. They are available from installation, without a first online session.
- Web/PWA: the generated service worker precaches the app (including all fountain locations) and only the 26 vector tiles covering Barcelona and its immediate surroundings at zooms 0–12, on the first production visit over HTTPS (or localhost). It no longer blocks installation on 2,429 Catalunya tile downloads. The initial download must finish online before offline use; installing the PWA is not required. Browser storage quotas or eviction can remove offline availability. Other Catalunya vector tiles remain served by the app and are cached when requested, but are not automatically downloaded.
- Chrome/Android installation uses one generated manifest with valid PNG icons at 192×192 and 512×512. The legacy duplicate manifest has been removed, and corrupted PNG files (including the Apple touch icon) have been regenerated from `public/icon.svg` using `node generate-icons.js`.
- When a newer web version has finished installing, Oasis offers an update button. It reloads only when selected, so an open rating is not interrupted. The app checks for updates again when returning to the foreground or reconnecting.
- Offline mode never queries Overpass. Nearby fountains, pin selection, the list, and straight-line compass guidance use local data; GPS still requires location permission.
- Satellite and terrain styles require a connection and fall back to standard when offline. Online fountain updates, ratings, and external navigation remain network-dependent.
- The extract contains detail up to zoom 12, enlarged at higher zoom levels; the current local style has no street/place labels. Native basemap coverage is Catalunya; guaranteed precached web basemap coverage is Barcelona and its immediate surroundings, not all of Spain.

The app does not bulk-download tiles from the public OpenStreetMap tile servers. Map data is extracted from the local OSM dataset instead. To verify offline behavior, use `npm run build` and `npm run preview`, wait for the service worker to activate, disconnect, reload, and explore Barcelona without a previous fountain search. The development server does not install this production service worker.

The static fountain snapshot is in `src/data/fountains-catalunya.json` and is OpenStreetMap data © OpenStreetMap contributors, available under the [ODbL](https://www.openstreetmap.org/copyright). To regenerate it from a newer local Catalunya OSM extract, run `node scripts/extract-fountains.cjs <input.osm.pbf> src/data/fountains-catalunya.json`. It is a snapshot, not a guarantee of current fountain operation or water quality.

## Architecture Summary

Oasis is a client-side React + TypeScript application. Its architecture is intentionally thin:

- `src/App.tsx` orchestrates application state, settings, and top-level view selection.
- `src/hooks/` contains browser capability integrations such as geolocation, device orientation, wake lock, network status, and fountain retrieval.
- `src/services/overpass.ts` encapsulates external data acquisition and short-lived in-memory caching.
- `src/components/` renders the map, list, compass, bottom sheet, badges, and error handling surfaces.
- `vite.config.ts` configures the single production manifest, generated service worker, and Barcelona basemap precaching.

The app follows a frontend-centric data flow:

1. Barcelona is used until a real device location is acquired.
2. Bundled fountain candidates are available immediately; online Overpass results update them.
3. Features are normalized into the internal `Fountain` model.
4. Distances and nearest-target derivatives are computed client-side.
5. The result is rendered in map and list views.

For a full technical walkthrough, see [TECHNICAL_GUIDE.md](TECHNICAL_GUIDE.md).

## Technical Stack

### Frontend

- React 19
- TypeScript
- Vite 6
- Tailwind CSS 4
- Leaflet + React Leaflet
- Lucide icons
- Motion for animated compass rotation

### Platform and packaging

- Progressive Web App support through Vite PWA tooling and automatic local-data precaching.
- Capacitor configuration for Android and iOS packaging.

### Data and connectivity

- OpenStreetMap / Overpass API
- Browser Geolocation API
- Device Orientation API
- Screen Wake Lock API
- Cache Storage API and `localStorage`

### Observability

- Vercel Analytics is mounted in the app shell.

## How to Run the Project

### Prerequisites

- Node.js 20+ recommended.
- npm 10+ recommended.

### Install dependencies

```bash
npm install
```

### Start the development server

```bash
npm run dev
```

The app runs on port `3000` by default.

### Type-check the project

```bash
npm run lint
```

### Build for production

```bash
npm run build
```

After building, verify the bundled fountain coverage, install icons, and service-worker download budget:

```bash
node --import tsx --test src/services/localFountains.test.ts scripts/pwa.test.ts src/utils/ratings.test.ts src/components/ListView.test.ts
```

### Capacitor mobile packaging

If you intend to package the app as a native shell:

```bash
npx cap sync
```

Additional platform commands such as `npx cap add android` or `npx cap add ios` depend on your local setup and are not currently encoded in the repository scripts.

## Environment Variables and API Keys

Ratings require the public Supabase URL and publishable/anon key described above. No service-role key or other application secret belongs in the frontend.

Notes:

- The build config exposes `process.env.GEMINI_API_KEY`, but there is no active usage of Gemini in the shipped frontend code path.
- Overpass API is public and unauthenticated.

## System Design Highlights

### State management

State is managed with idiomatic React hooks rather than a global state library. This is sufficient because the domain is small and the state graph is local:

- persistent user preferences live in `localStorage`,
- operational UI state lives in `App.tsx`,
- device capability state lives inside dedicated hooks,
- derived values such as nearest fountain are computed with `useMemo`.

### Performance strategy

Key performance choices in the current implementation include:

- viewport-based marker rendering to avoid mounting every fountain marker at once,
- in-memory request caching for Overpass responses,
- distance-based refetch throttling tied to movement,
- canvas-preferred Leaflet rendering,
- cached tiles and same-origin assets for degraded networks.

### Data quality strategy

The app performs light but practical normalization:

- potability is inferred from multiple OSM tags,
- natural springs are classified separately from urban fountains,
- invalid coordinates are rejected before rendering,
- broken operational status is mapped when tagged in the source.

## Visual Experience

Oasis is not a dashboard product. It prioritizes field usability over dense analytics. There are no charts in the current version. Instead, visual communication is built through:

- colored fountain markers,
- safety-state banner thresholds,
- directional compass needle,
- distance badges,
- potability and spring badges,
- route polyline from the current target to the nearest fountain.

## Limitations

- Fountain completeness depends entirely on OpenStreetMap coverage and tagging quality.
- The web offline vector basemap preload is limited to Barcelona and its immediate surroundings. Native builds include the full Catalunya extract.
- Very high zoom levels enlarge the local zoom-12 tiles rather than adding street-level detail.
- No clustering is implemented yet for extremely dense urban areas.
- No user reporting or source validation workflow exists for confirming whether a fountain is currently functional.

## Future Improvements

- Add explicit offline download progress and region management.
- Add fountain clustering for dense city centers.
- Add confidence scoring based on source tags and recency.
- Add richer operational-state inference for dry, closed, and maintenance conditions.
- Add curated regional datasets to complement OSM where quality gaps exist.
- Add automated tests around the Overpass normalization and offline caching behavior.

## Repository Structure

```text
.
├── public/                # Manifest, icons, and service worker
├── src/
│   ├── components/        # UI building blocks and map/list surfaces
│   ├── hooks/             # Browser/device/data hooks
│   ├── services/          # External data access
│   ├── utils/             # Geospatial utility functions
│   ├── App.tsx            # Main application composition
│   ├── main.tsx           # React bootstrap and service worker registration
│   ├── translations.ts    # Localized copy and distance formatting
│   └── types.ts           # Shared domain model types
├── capacitor.config.ts    # Native shell configuration
├── vite.config.ts         # Build and PWA configuration
└── TECHNICAL_GUIDE.md     # Detailed engineering guide
```

## Technical Guide

The complete engineering guide is available in [TECHNICAL_GUIDE.md](TECHNICAL_GUIDE.md). It covers architecture, ETL flow, component responsibilities, caching strategy, feature-by-feature behavior, and current technical limitations in detail.

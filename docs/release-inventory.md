# Release inventory

What this package contains, where it comes from and why it may be passed on. Checked on 29 December 2026. This is a technical inventory, not legal advice.

| Item | Source | Basis | Decision |
| --- | --- | --- | --- |
| Application code, tests, scripts | Written for this edition. No file is copied from the earlier private application. | Owner's own work | Include under Apache-2.0 |
| `reported.geojson` | Overture Maps Places, release of 16 December 2026, filtered by `scripts/build-reported.ts` | CDLA-Permissive-2.0. The licence text ships beside it | Include, without contact details, never counted, marked as not checked |
| `earlier.geojson` | All the Places, run of 3 January 2026, the two brands listed then, built by `scripts/build-watch-data.ts` | CC0 | Include, without contact details, read only by the view Changes |
| `houses.geojson` | All the Places, run of 12 December 2026, processed by the same script | As for `watches.geojson` | Include, without contact details, never counted |
| `watches.geojson` | All the Places, run of 19 December 2026, processed by `scripts/build-watch-data.ts` | CC0 waiver stated on alltheplaces.xyz. The project gathers facts from brand websites, whose own terms were not reviewed | Include, without contact details. See [data.md](data.md) |
| `land.geojson`, `borders.geojson` | Natural Earth 1:50m, through the npm package `world-atlas` 2.0.2 | Public domain data, ISC package | Include. Credit is shown on the map |
| `share-atlas.jpg`, `share-study.jpg` | Pictures of this application, taken from its own pages without street tiles | Owner's own work with the data listed here | Include |
| Archivo typeface | npm package `@fontsource-variable/archivo` | SIL Open Font License 1.1 | Include, with its licence text |
| Runtime libraries: React, MapLibre GL JS, h3-js and their dependencies | npm, versions in `package-lock.json` | MIT, ISC, BSD, Apache-2.0. `npm run check:release` fails on anything else | Include. The build writes every licence text to `third-party-licences.txt`. |
| Icon, ring, pins | Drawn in code | Owner's own work | Include |
| Street map | OpenFreeMap, loaded by the visitor's browser when it zooms in | Not part of the package. The map shows the OpenStreetMap credit | Link only |

`scripts/check-release.mjs` contains real watch brand names as the list of words it searches for. Elsewhere they appear only in the open data and its description.

Left out on purpose: store lists that may not be shared, logos and brand markers, location data derived from OpenStreetMap, Overture records under any licence other than CDLA-Permissive-2.0, canton boundaries, screenshots, internal notes and deployment settings of the earlier application.

## Before publishing

1. The name Dial Stroll was searched in TMview on 28 December 2026: no such mark in any register it covers. The nearest is the figurative STROLL of World Walks (WIPO 1709601) for guided tours and travel services, which also designates the EU. In the US, STROLL is registered for mobile software (searched on 25 December 2026). This is a search, not legal advice.
2. The whole history was searched on 28 December 2026 for keys, passwords, private paths, contact details and lists that may not be shared. None were found.
3. Security reports go through private vulnerability reporting on GitHub.

## Licences

Code: Apache-2.0, chosen for wide use and its explicit patent grant. Data: CC0 1.0, except `reported.geojson` under CDLA-Permissive-2.0.

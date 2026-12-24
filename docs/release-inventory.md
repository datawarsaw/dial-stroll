# Release inventory

What this package contains, where it comes from and why it may be passed on. Checked on 24 December 2026. This is a technical inventory, not legal advice.

| Item | Source | Basis | Decision |
| --- | --- | --- | --- |
| Application code, tests, scripts | Written for this edition. No file is copied from the earlier private application. | Owner's own work | Include once the owner picks a licence |
| `watches.geojson` | All the Places, run of 19 December 2026, processed by `scripts/build-watch-data.ts` | CC0 waiver stated on alltheplaces.xyz. The project gathers facts from brand websites, whose own terms were not reviewed | Include, without contact details. See [data.md](data.md) |
| `demo-*.geojson` | `scripts/generate-demo.ts`, seeded random generator, invented brands | Owner's own work | Include |
| City names and rounded coordinates in the generator | General geographic knowledge | Facts | Include |
| `land.geojson`, `borders.geojson` | Natural Earth 1:50m, through the npm package `world-atlas` 2.0.2 | Public domain data, ISC package | Include. Credit is shown on the map |
| Archivo typeface | npm package `@fontsource-variable/archivo` | SIL Open Font License 1.1 | Include, with its licence text |
| Runtime libraries: React, MapLibre GL JS, h3-js and their dependencies | npm, versions in `package-lock.json` | MIT, ISC, BSD, Apache-2.0. `npm run check:release` fails on anything else | Include. The build writes every licence text to `third-party-licences.txt`. |
| Icon, ring, pins | Drawn in code | Owner's own work | Include |
| Street map | OpenFreeMap, loaded by the visitor's browser only when switched on | Not part of the package. Its style carries the OpenStreetMap credit | Link only |

`scripts/check-release.mjs` contains real watch brand names as the list of words it searches for. Elsewhere they appear only in the open data and its description.

Left out on purpose: the private store list of the earlier application, logos and brand markers, location data derived from OpenStreetMap or Overture, canton boundaries, screenshots, internal notes and deployment settings of the earlier application.

## Before publishing

1. Choose a licence for the code and add `LICENSE`. See below.
2. Check the name Dial Stroll and the invented example brands against trademark registers. A search of the US register on 25 December 2026 showed no DIAL STROLL among the top results, but STROLL is registered there for mobile software. The EU, Polish and WIPO registers were not searched.
3. Publish from a new repository without the private history.
4. Decide where security reports go.

## Licence options

| | Good for | Cost |
| --- | --- | --- |
| **Apache-2.0** (suggested) | Wide use, including inside companies. Has an explicit patent grant. | Others may build closed products on it |
| MIT | The shortest and best known | No patent grant |
| AGPL-3.0 | Anyone who runs a changed version as a service must share the changes | Many companies avoid it |

Demo data: CC0-1.0 is suggested, so examples can be copied freely. A user's own data stays theirs. The code licence does not touch it.

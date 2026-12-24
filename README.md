# Watch Atlas Open

A map for comparing the store networks of competing brands. Give it a GeoJSON or CSV file and it shows where everyone is, where your brand is missing, who you usually share a city with, and what surrounds a new site.

It runs in the browser. There is no server, no account and no key, and your file is never uploaded.

> Prototype. The licence is not chosen yet, so there is no permission to reuse this code until a `LICENSE` file is added.

It is not a shop finder and not a general map tool. [What else exists and how this differs](docs/direction.md).

## Run it

You need Node.js 22.12 or newer (22.18 or newer for the tests and generators).

```
npm ci
npm run dev
```

Open the address it prints. The demo data is fictional: the brands are invented and the stores come from a seeded random generator.

## What it does

| View | Question |
| --- | --- |
| Explore | Where is everyone? Filter by brand, country or text. Switch between places and H3 density. |
| White space | Which cities have your competitors but not you, and which of them look most like your cities? |
| Overlap | Which brands turn up in the same cities? |
| New site | What stands within a radius of a point, and which of your current cities is it like? |
| Changes | What was added, removed or moved between two snapshots? |

**The ring.** Each brand keeps one fixed position on a ring, like an hour on a watch. Blue means listed, a thin grey line means not listed, and red is your brand. You can see who is missing without learning a colour per brand. Past 24 brands, the smallest share the last position, and yours always has its own.

**The ranking tests itself.** White space hides two cities at a time, one with your brand and one without, scores both from the others, and reports how often the right one came out ahead. It shows the plain brand count next to it, so you can see when the cleverer score adds nothing. [How it works](docs/method.md).

## Your data

Open the dataset name at the top right. Column names are recognised in English and Polish, and you can map the rest by hand.

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | recommended | Unique and stable. Changes matches places by it, then by brand and position. |
| `brand` | yes | |
| `lng`, `lat` | yes for CSV | WGS 84 degrees. GeoJSON uses `Point` geometry, longitude first. |
| `city`, `country` | recommended | Without a city, a place is on the map but not in city analysis. |
| `address` | no | If there is no city, the town after the postcode is used. |
| `name` | no | |
| `precision` | no | `address`, `street`, `venue` or `city`. City-level points are drawn hollow and are never counted in a radius. |
| `source` | no | Where the record came from. |
| `capturedAt` | no | Date of the snapshot. |

Several files can be opened together, for example one per brand. [All the Places](https://www.alltheplaces.xyz/) publishes store lists of many brands under CC0, and its GeoJSON files open as they are. Two-letter country codes are turned into names.

When a chain lists each shop format as a brand, join or rename them while loading.

Rows with a repeated ID, a missing brand or impossible coordinates are left out, and each is listed with its row number. Different brands at one address are all kept.

To change the bundled demo, replace `public/data/demo-2026.geojson` and `demo-2025.geojson`. No code changes are needed.

## Network requests

By default the app contacts no one but its own origin. The **Street map** box loads tiles from [OpenFreeMap](https://openfreemap.org), which then sees your IP address and the area you look at. If it fails, the plain map stays.

## Commands

| Command | |
| --- | --- |
| `npm run build` | Type check and production build in `dist/`. Serve it from any static host. |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests on desktop and phone sizes. Run `npx playwright install chromium` first or set `CHROME_PATH`. |
| `npm run check:release` | Looks for real brand names, private paths, secrets and unknown licences |
| `npm run validate` | All of the above |
| `npm run generate:demo`, `generate:land` | Rebuild the bundled data |

See [CONTRIBUTING.md](CONTRIBUTING.md), [the release inventory](docs/release-inventory.md) and [the direction](docs/direction.md).

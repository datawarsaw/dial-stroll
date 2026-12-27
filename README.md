# Dial Stroll

**Walk the world's watch streets.**

An open atlas of the streets where luxury watches are sold. It finds the watch streets by itself from a list of shops, shows which brands stand on each one and which are missing, and suggests an order to visit them.

Watch brands seek each other's company, so the street says more than the city. The same views also work city by city.

It runs in the browser. There is no server, no account and no key, and your file is never uploaded.

> Early version. Not affiliated with any watch brand.

It is a partial atlas, not a complete dealer directory. [What else exists and how this differs](docs/direction.md).

## Run it

You need Node.js 22.12 or newer (22.18 or newer for the tests and generators).

```
npm ci
npm run dev
```

Open the address it prints. It opens with real shops of four brands from an open list, [described here](docs/data.md). An invented example with two dates shows the Changes view: open the data name at the top right.

## What it does

| View | Question |
| --- | --- |
| Explore | Which streets hold the most brands, and who is missing? Open one for its shops in a suggested order, and save the stops as GPX for a phone. The numbers in the list are the numbers on the map. |
| White space | Which streets or cities have your competitors but not you, and does that say anything about your brand? |
| Overlap | Which brands are neighbours, and is that more than chance? The [case study](case-study.html) explains the test and how it can mislead. |
| New site | What stands within a radius of a point, and which of your current cities is it like? |
| Changes | What was added, removed or moved between two snapshots? |

**The ring.** Each brand keeps one fixed position on a ring, like an hour on a watch. Blue means listed, a thin grey line means not listed, and red is your brand. You can see who is missing without learning a colour per brand. Past 24 brands, the smallest share the last position, and yours always has its own.

**The ranking comes with a test.** White space puts streets or cities with the most competitors first, then checks how well that order fits your brand: for some chains it says a lot, for others almost nothing. [How it works](docs/method.md), and why there is no smarter score.

## Your data

Open the dataset name at the top right. Column names are recognised in English and Polish, and you can map the rest by hand.

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | recommended | Unique and stable. Changes matches places by it, then by brand and position. |
| `brand` | yes | |
| `lng`, `lat` | yes for CSV | WGS 84 degrees. GeoJSON uses `Point` geometry, longitude first. |
| `city`, `country` | recommended | Without a city, a place is on the map but not in city analysis. |
| `address` | recommended | Gives a street its name. If there is no city, the town after the postcode is used. |
| `streetName` | no | Names the street or mall when the addresses would give a poor name. One place per street is enough. |
| `name` | no | |
| `precision` | no | `address`, `street`, `venue` or `city`. City-level points are drawn hollow and are never counted in a radius or a street. |
| `source` | no | Where the record came from. |
| `capturedAt` | no | Date of the snapshot. |

Several files can be opened together, for example one per brand. [All the Places](https://www.alltheplaces.xyz/) publishes store lists of many brands under CC0, and its GeoJSON files can be imported. Rows that cannot be used are listed. Two-letter country codes are turned into names.

When a chain lists each shop format as a brand, join or rename them while loading.

Rows with a repeated ID, a missing brand or impossible coordinates are left out, and each is listed with its row number. Different brands at one address are all kept.

To change what the app opens with, replace `public/data/watches.geojson`. No code changes are needed.

## Network requests

By default the app contacts no one but its own origin. The **Street map** box loads tiles from [OpenFreeMap](https://openfreemap.org), which then sees your IP address and the area you look at. If it fails, the plain map stays. Browsers without WebGL2 get a simpler 2D map from the same local files.

## Commands

| Command | |
| --- | --- |
| `npm run build` | Type check and production build in `dist/`. Serve it from any static host. |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests on desktop and phone sizes. Run `npx playwright install chromium` first or set `CHROME_PATH`. |
| `npm run check:release` | Looks for real brand names outside the open data, private paths, secrets and unknown licences |
| `npm run validate` | All of the above |
| `npm run generate:demo`, `generate:land` | Rebuild the bundled data |

See [CONTRIBUTING.md](CONTRIBUTING.md), [the release inventory](docs/release-inventory.md) and [the direction](docs/direction.md).

## Licence

Code under [Apache-2.0](LICENSE). Data in `public/data` under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). [Details](NOTICE).

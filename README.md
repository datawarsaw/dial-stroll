# Dial Stroll

**Walk the world's watch streets.** [Open the atlas](https://stroll.wds.quest) or [read the case study](https://stroll.wds.quest/case-study).

A [Warsaw Digital Studio](https://wds.quest/dial-stroll/) project.

[![The same shops as rings, as columns and as streets pulled straight](public/share-study.jpg)](https://stroll.wds.quest/case-study)

An open atlas of the streets where luxury watches are sold. It finds the watch streets by itself from a list of shops, shows which brands stand on each one and which are missing, and suggests an order to visit them.

Watch brands seek each other's company, so the street says more than the city. The same views also work city by city.

It runs in the browser. There is no server, no account and no key.

Not affiliated with any watch brand. It is a partial atlas, not a complete dealer directory. [What else exists and how this differs](docs/direction.md).

## Run it

You need Node.js 22.12 or newer (22.18 or newer for the tests and generators).

```
npm ci
npm run dev
```

Open the address it prints. It opens with real shops of five brands from an open list, [described here](docs/data.md).

## What it does

| View | Question |
| --- | --- |
| Explore | Which streets hold the most brands, and who is missing? Open one for its shops in a suggested order, and save the stops as GPX for a phone. The numbers in the list are the numbers on the map. |
| White space | Which streets or cities have your competitors but not you, and does that say anything about your brand? |
| Overlap | Which brands are neighbours, and is that more than chance? [Next door](https://stroll.wds.quest/next-door) explains the test and how it can mislead. |
| New site | What stands within a radius of a point, and which of your current cities is it like? |
| Changes | What was added, removed or moved between two snapshots? |

**The ring.** Each brand keeps one fixed position on a ring, like an hour on a watch. A thick arc means listed, a thin line means not listed, and red is your brand. You can see who is missing without learning a colour per brand. Past 24 brands, the smallest share the last position, and yours always has its own.

**Three ways to see the same shops.** *Rings* show who is where: the ring grows with the number of shops, and a brand's arc is thicker the more shops it has. *Relief* shows how many, as columns on a tilted map that split as you zoom in. *Unrolled* shows how close: every street pulled straight and drawn to one scale.

The [case study](https://stroll.wds.quest/case-study) walks through all three and says what each one hides.

**The ranking comes with a test.** White space puts streets or cities with the most competitors first, then checks how well that order fits your brand: for some chains it says a lot, for others almost nothing. [How it works](docs/method.md), and why there is no smarter score.

## The data file

The app reads `public/data/watches.geojson`: one `Point` per shop, longitude first, with `id`, `brand`, `city`, `country`, `address`, `precision`, `source` and `capturedAt`. `streetName` names a street when its addresses would give a poor name. City-level points are drawn hollow and never counted in a radius or a street. Replace the file to show other places. No code changes are needed.

## Network requests

The app starts from its own files. From zoom level 5 on, the browser loads streets and buildings from [OpenFreeMap](https://openfreemap.org), which then sees its IP address and the area it looks at. If they do not arrive, the plain map stays. Browsers without WebGL2 get a simpler 2D map from the same local files.

## Commands

| Command | |
| --- | --- |
| `npm run build` | Type check and production build in `dist/`. Serve it from any static host. |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests on desktop and phone sizes. Run `npx playwright install chromium` first or set `CHROME_PATH`. With `ALL_BROWSERS=1` it also runs in Firefox and in WebKit, the engine of Safari. |
| `npm run check:release` | Looks for real brand names outside the open data, private paths, secrets and unknown licences |
| `npm run validate` | All of the above |
| `npm run generate:land` | Rebuild the plain world map |

See [CONTRIBUTING.md](CONTRIBUTING.md), [the release inventory](docs/release-inventory.md) and [the direction](docs/direction.md).

## Licence

Code under [Apache-2.0](LICENSE). The shop lists in `public/data` are under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), except `reported.geojson` from Overture Maps, which is under [CDLA-Permissive-2.0](public/data/CDLA-Permissive-2.0.txt). [Details](NOTICE).

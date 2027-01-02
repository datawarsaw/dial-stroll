# The bundled watch data

`public/data/watches.geojson` lists the shops of five watch brands: Omega, Breitling, Cartier, TAG Heuer and Grand Seiko.

**Source.** [All the Places](https://www.alltheplaces.xyz/), a project that collects store lists from brand websites. Its site states that the downloads and the data in them are released under the CC0 waiver. Run of 26 December 2026.

**What is kept.** Brand, shop name, address, city, country, position and the link to the brand's own page. Phone numbers, e-mail addresses and opening hours are dropped.

**What is changed.** Names in capitals are written normally. In large cities, wards and names in other scripts are replaced by the common English city name. Thirty-four shops are left out: 29 because their position is wrong or shared, five because they are listed as closed. Seven have a corrected city or country. Forty-one streets carry a hand-picked name, mostly that of the mall, because the addresses gave a poor one. Lists of IWC (mainland China only) and Bulgari (six shops) exist but are left out: an incomplete brand would look absent from streets where it has a shop. Every one is in `scripts/watch-data-fixes.json` with its reason.

**What to know**

- It is a small part of the trade. Only five brands are included, so their absence says nothing about a street.
- Every shop was checked against its named city and country, and the suspicious ones against their address. Most street addresses were not checked one by one, so an error of a few kilometres can remain. It is most likely for Omega in mainland China.
- Omega and TAG Heuer mix their own boutiques with shops run by partners. The data does not say which is which.
- Grand Seiko is listed with its boutiques and, in Japan, mostly with watch salons inside department stores.
- Shops open, move and close. Check with the brand before you travel.
- A few near-identical entries may be the same shop.

## Houses that also make watches

`public/data/houses.geojson` holds shops of luxury houses whose main trade is something else: Hermès, Tiffany and Montblanc. The app loads it only when the reader ticks "Also make watches", draws it as pale squares and never counts it: not in a street, the ring, a gap or a total. Same source and rules as above, run of 12 December 2026.

- The data does not say whether a shop sells watches.
- Partner companies placed at their office, service desks, a café and a few wrong positions are left out. Montblanc gives no addresses, so its positions could only be checked by country.
- Chanel and Louis Vuitton are left out because their lists are far from complete. The reasons are in `scripts/watch-data-fixes.json`.
- To rebuild it, run `npm run build:data -- <folder> 2026-12-12 houses`.

## What changed in 2026

`public/data/earlier.geojson` holds Omega and TAG Heuer as listed on 3 January 2026, from the same source. The view Changes compares it with the current file. Breitling, Cartier and Grand Seiko have no list from that date.

- Shops are matched by number, then by brand and position within 150 m. Omega gave more than twenty shops a new number in early October, and none of them counts as a change. Two shops that also got a new position are matched by hand, see `renumbered` in `scripts/watch-data-fixes.json`.
- "Removed" means removed from the brand's list. Four changes were compared with news and shop pages, and all four held: two TAG Heuer closures in England and two Omega openings. The others were not looked up one by one.
- To rebuild it, run `node scripts/build-watch-data.ts <folder of that run> 2026-01-03 earlier`.

## Reported, not checked

`public/data/reported.geojson` names shops of brands that have no open store list, such as Rolex, Patek Philippe and Vacheron Constantin. It holds 159 shops, all within 150 m of a shop on one of our streets. The source is [Overture Maps Places](https://docs.overturemaps.org/guides/places/), release 2026-12-16.0, under CDLA-Permissive-2.0. The licence text is beside the file.

- An open street shows them as "Reported here, not checked". They are in no count, ring, gap or total, and not in the walk.
- The source misses many shops, most of all in East Asia. A brand that is not named here may well have a shop.
- Kept: watch and jewellery shops whose name starts with the brand or says "boutique", with a confidence of at least 0.77. Left out: closed shops, service desks and second-hand dealers, and records under other licences.
- To rebuild it, export the places whose name holds one of the brands to a CSV with the columns `id, name, category_primary, confidence, operating_status, address_freeform, lon, lat, licenses` (values of `licenses` joined with `|`), then run `npm run build:reported -- <file> 2026-12-16`.

Not affiliated with, endorsed by or sponsored by any brand named here. Names are used only to say whose shop it is. No logos are used.

**To rebuild it,** put the `.geojson` files in a folder and run `npm run build:data -- <folder> 2026-12-26`.

# The bundled watch data

`public/data/watches.geojson` lists the shops of four watch brands: Omega, Breitling, Cartier and TAG Heuer.

**Source.** [All the Places](https://www.alltheplaces.xyz/), a project that collects store lists from brand websites. Its site states that the downloads and the data in them are released under the CC0 waiver. Run of 19 December 2026.

**What is kept.** Brand, shop name, address, city, country, position and the link to the brand's own page. Phone numbers, e-mail addresses and opening hours are dropped.

**What is changed.** Names in capitals are written normally. In large cities, wards and names in other scripts are replaced by the common English city name. Thirty-five shops are left out: 30 because their position is wrong or shared, five because they are listed as closed. Five have a corrected city or country. Thirty-five streets carry a hand-picked name, mostly that of the mall, because the addresses gave a poor one. Lists of IWC (mainland China only) and Bulgari (six shops) exist but are left out: an incomplete brand would look absent from streets where it has a shop. Every one is in `scripts/watch-data-fixes.json` with its reason.

**What to know**

- It is a small part of the trade. Only four brands are included, so their absence says nothing about a street.
- Every shop was checked against its named city and country, and the suspicious ones against their address. Most street addresses were not checked one by one, so an error of a few kilometres can remain. It is most likely for Omega in mainland China.
- Omega and TAG Heuer mix their own boutiques with shops run by partners. The data does not say which is which.
- Shops open, move and close. Check with the brand before you travel.
- A few near-identical entries may be the same shop.

Not affiliated with, endorsed by or sponsored by any brand named here. Names are used only to say whose shop it is. No logos are used.

**To rebuild it,** put the `.geojson` files in a folder and run `npm run build:data -- <folder> 2026-12-19`.

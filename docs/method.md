# Method

**City.** Places are grouped by country and city name, ignoring case, accents and a trailing qualifier: `Milano (MI)` equals `MILANO`. Places that share a name but lie more than 40 km apart are separate cities. Translations (`Milan`, `Milano`) are not merged. Clean them in the file.

A place without a city gets the town that follows the postcode in its address, when there is one. A place without coordinates is put in the middle of its city, marked as city level, and never enters a distance count.

**Street.** Places no more than 150 m from the next one form a chain. A chain with at least three brands is a street. A mall or two joined streets can therefore count as one. City-level points are left out, because they have no real position. The name is the most common street in the addresses, unless the file gives one in `streetName`. Streets are built from all places in the file, so a filter never changes them. The app opens on streets when there are at least 10, and on cities otherwise.

On a private list of 2,798 watch shops of 15 brands this finds 282 streets, half of them no longer than 140 m. The count stays between 265 and 291 for any limit from 120 to 250 m.

**The walk** starts from the nearest-neighbour order and is improved by reversing sections (2-opt). Its length is in straight lines, so it is a suggested order of stops and not a route. Some legs may need a detour or may not be walkable. It knows nothing about rivers, crossings, floors or opening hours.

**Overlap** of two brands is the number of streets or cities both are in, divided by the number either is in (Jaccard index).

**Side by side, or chance?** For a pair of brands the app counts the shops of either one that have the other within 150 m. Then it leaves every shop where it is and deals the brand names out again, 1,999 times, and compares. City-level points are left out. The random seed is fixed, so the same file always gives the same figures.

What counts as chance decides the answer. The app deals names out within each country and never makes more pairs of neighbours of one brand than there are now. Without that second rule nearly every pair looks like a pattern, because brands hardly ever open two shops side by side and a free shuffle does it all the time. The deals are sampled by swapping two names at a time (200 swaps per shop to start, 10 between samples).

A pair is called different only when it passes at 5% after Holm's correction for all pairs in the file. That is why the test is offered for up to 10 brands, and for up to 5,000 places to keep it quick. It says nothing about the reason, and a dealer who sells both brands looks the same as two shops. The [chapter Next door](../next-door.html) runs three versions of the test at four distances, including one that shuffles only inside each city. There, places within the distance of each other belong to one city, because brands write it differently (Toronto and North York).

**White space** lists the streets or cities without your brand, those with the most competing brands first and then those with the most places. When a country is chosen, only that country is used.

A street gap is marked when the file puts your brand somewhere in that city without an exact position. It may well be on that street.

**The test beside it** takes every pair of a city with your brand and a city without it, both with at least one competitor. The figure is the share of pairs in which the city with your brand has more competing brands, with ties counted as half (AUC). 50% is a coin toss. It needs 8 cities on each side. Your own brand is never part of the count. When every pair ties, the app says that the order means nothing. This always happens for streets with only four brands in the data. For streets, only those with three *other* brands take part, because a street that exists thanks to your brand would skew the figure.

What it does not show: presence follows city size, wealth and tourism. A high figure means the brand goes where similar brands go. It does not mean a new store there would do well. Cities with no store of any brand are not in the data at all.

### Why there is no smarter score

The first version weighted each brand by how often it appears beside yours. The rule, fixed before testing: a score stays only if it beats the plain count by at least 0.03 AUC on average.

| Data | Plain count | Weighted by overlap | Regression with population and income |
| --- | --- | --- | --- |
| Watch shops, 15 brands, 526 cities, worldwide | 0.878 | 0.888 | 0.893 |
| Grocery chains, 9 brands, 3,079 cities in Poland | 0.781 | 0.799 | not tested |

Both gains were seen in these tests and fell below the threshold, so the score was dropped. Population alone reached 0.638 on the watch data. Every figure is out of sample, with both cities of a pair hidden while weights were learned. The watch data is private. The grocery data is from All the Places, run 2026-12-12. Population: GeoNames (CC BY 4.0). Income: World Bank (CC BY 4.0).

**New site** uses great-circle distance on a sphere of 6,371.0088 km. City-level points are counted apart. Likeness to a current city is the Jaccard index of the two sets of competing brands.

**Changes** matches by ID. A place whose ID is gone is still the same place when the same brand is within 150 m of it. A place that keeps its ID and changes brand counts as removed for one and added for the other. A shift over 150 m between two exact points is a move. The app warns when a brand loses more than half of its places, which is more often an incomplete file.

**Relief** counts the filtered places per H3 cell. A column's height and colour follow the square root of that count, so that small groups stay visible, compared with the fullest cell at the same zoom, so heights at two zoom levels cannot be compared. Columns are drawn narrower than their cells.

**Rings** on the map group shops that would overlap on the screen. A ring grows with the count, up to a limit. The arc of a brand compares it with the largest brand in that group.

**Unrolled** lays a street along the suggested order of its shops, with straight-line distances between them. Doors within 14 m share one spot. It is not the length of the street itself.

**Resolution.** From resolution 5 on, city-level points are left out.

# Method

**City.** Places are grouped by country and city name, ignoring case, accents and a trailing qualifier: `Milano (MI)` equals `MILANO`. Places that share a name but lie more than 40 km apart are separate cities. Translations (`Milan`, `Milano`) are not merged. Clean them in the file.

A place without a city gets the town that follows the postcode in its address, when there is one. A place without coordinates is put in the middle of its city, marked as city level, and never enters a distance count.

**Overlap** of two brands is the number of cities both are in, divided by the number either is in (Jaccard index).

**Fit** of a city for brand *f* is

```
sum of overlap(f, b) for brands b in the city  /  sum of overlap(f, b) for all other brands
```

When a country is chosen, the overlaps, the fit and the test use that country alone.

**Backtest.** Take one city that has *f* and one that does not, both with at least one other brand. Recompute the overlaps without those two cities, then score both. AUC is the share of such pairs in which the city with *f* scores higher, with ties counted as half: 0.5 is a coin toss, 1 is perfect. The same figure is given for the plain number of other brands. It needs 8 cities on each side. Above 400,000 pairs, an even sample is used.

Hiding pairs matters. Hiding one city at a time shifts the weights against the right answer and can rank identical cities backwards.

What it does not show: presence follows city size, wealth and tourism, none of which are in the data. A high AUC means the brand tends to go where similar brands go. It does not mean a new store there would do well.

**New site** uses great-circle distance on a sphere of 6,371.0088 km. City-level points are counted apart. Likeness to a current city is the Jaccard index of the two sets of competing brands.

**Changes** matches by ID. A place whose ID is gone is still the same place when the same brand is within 150 m of it. A place that keeps its ID and changes brand counts as removed for one and added for the other. A shift over 150 m between two exact points is a move. The app warns when a brand loses more than half of its places, which is more often an incomplete file.

**Density** counts the filtered places per H3 cell. From resolution 5 on, city-level points are left out.

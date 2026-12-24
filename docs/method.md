# Method

**City.** Places are grouped by country and city name, ignoring case, accents and a trailing qualifier: `Milano (MI)` equals `MILANO`. Translations (`Milan`, `Milano`) are not merged. Clean them in the file.

**Overlap** of two brands is the number of cities both are in, divided by the number either is in (Jaccard index).

**Fit** of a city for brand *f* is

```
sum of overlap(f, b) for brands b in the city  /  sum of overlap(f, b) for all other brands
```

**Backtest.** For every city with at least one other brand, *f* is hidden, the overlaps are recomputed without that city, and the city is scored. AUC is the chance that a random city with *f* scores above a random city without it: 0.5 is a coin toss, 1 is perfect. The same figure is given for the plain number of other brands. It needs 8 cities on each side.

What it does not show: presence follows city size, wealth and tourism, none of which are in the data. A high AUC means the brand tends to go where similar brands go. It does not mean a new store there would do well.

**New site** uses great-circle distance on a sphere of 6,371.0088 km. City-level points are counted apart. Likeness to a current city is the Jaccard index of the two sets of competing brands.

**Changes** matches by ID. A shift over 150 m between two exact points is a move. If fewer than half of the earlier IDs are found, the app warns that IDs may have been renumbered.

**Density** counts the filtered places per H3 cell. From resolution 5 on, city-level points are left out.

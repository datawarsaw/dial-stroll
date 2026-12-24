# Direction

**Aim.** The open tool people reach for to understand a network of places against its competitors: watches first, then any category with branded locations, such as cafés, chargers, clinics or gyms. A question that now needs a GIS analyst or a paid platform should take one file and one minute.

**What already exists** (searched on 24 December 2026)

| Kind | Example | What it does well | What it leaves open |
| --- | --- | --- | --- |
| Watch shop finders | [WatchFlow](https://www.mywatchflow.com/dealer-locator), [Grail Track](https://grailtrack.com/retailers/map) | Finding a dealer. WatchFlow states over 15,000 locations of 46 brands | Their pages mention no comparison of networks and no download |
| Atlases of makers | [Watchatlas](https://watch-atlas.com/), [Microbrand Atlas](https://microbrandatlas.com/map) | Where brands come from | Where they sell |
| General map tools | [kepler.gl](https://docs.kepler.gl/) | Any data, large files, all in the browser | You must know which layer and calculation answers your question |
| Retail platforms | [Maptive](https://www.maptive.com/solutions/franchise-mapping-software/competitor-white-space/) and many others | Drive times, demographics, territories | Paid. The page we read shows no test of whether a gap is a good one |
| Open source site selection | [Starbucks model](https://github.com/adityaaviero47/retail-site-selection), [NW Arkansas grocery](https://github.com/maxhdodson/nwa-retail-access) | Real demand models | Built for one chain or region, and run as code |
| Open store data | [All the Places](https://github.com/alltheplaces/alltheplaces) | Store lists of many brands under CC0 | Data, not answers |

So this project does not try to be the biggest list of shops or another general map. It is the short step between open store data and an answer.

**What sets it apart**

- *One question at a time.* Each view answers one question about networks, with no setup.
- *It checks itself.* The ranking of gaps reports how well it fits the brand. We did not find that in the tools above.
- *The ring.* Who is present and who is missing, read at a glance.
- *Open data in, any category.* All the Places files open as they are. Tested on eight Polish grocery chains from two builds: 99% of the rows load, and shops are matched between builds even when a chain's IDs change.

- *Your side.* Every view is drawn from the position of one brand, not from above.
- *Local.* Sensitive network data never leaves the computer.
- *Honest.* Precision, gaps and the strength of each score are on screen, not in a footnote.

## Steps

Each step has a test that decides whether it was worth it.

1. **First public release.** Licence, notices, a clean repository. *Test: a stranger loads their own file in under five minutes without help.*
2. **Data you can trust.** A dataset manifest with source, date and licence. City aliases the user can edit. Opening date and format of a shop. A picker that fetches chosen brands from All the Places, off until used. *Test: two people who load the same source get the same cities.*
3. **A score that beats counting.** Tried and dropped on 24 December 2026: overlap weights and population with income gained 0.01 to 0.02 AUC, under the bar of 0.03 set beforehand. Reopen it only with city-level data on spending or visitors. *Test: the same bar.*
4. **Time.** More than two snapshots, a timeline, rate of opening per brand. *Test: the known openings of one brand over a year are found.*
5. **Planning.** Choose the best few sites from many under a coverage goal, and show how much they take from each other. *Test: beats a greedy pick by hand on a past expansion.*
6. **Share.** Save a workspace as one file, export a map or a short report, embed one view.

## Not planned

Accounts, a hosted database, tracking, or a bundled list of real stores.

# Direction

**Aim.** The open atlas of the streets where luxury watches are sold: for collectors who want to walk them, and for people in the trade who want to know who stands next to whom.

**Why streets.** On a private list of 2,798 watch shops of 15 brands, 74% have another brand within 250 m. A city-level map hides exactly that.

**What already exists** (searched on 24 December 2026)

| Kind | Example | What it does well | What it leaves open |
| --- | --- | --- | --- |
| Watch shop finders | [WatchFlow](https://www.mywatchflow.com/dealer-locator), [Grail Track](https://grailtrack.com/retailers/map) | Finding a dealer. WatchFlow states over 15,000 locations of 46 brands | Their pages mention no comparison of networks and no download |
| Walking guides | Self-guided tours and magazine guides, one city at a time | A curated round with stories | Made by hand, not comparable between cities |
| Atlases of makers | [Watchatlas](https://watch-atlas.com/), [Microbrand Atlas](https://microbrandatlas.com/map) | Where brands come from | Where they sell |
| General map tools | [kepler.gl](https://docs.kepler.gl/) | Any data, large files, all in the browser | You must know which layer and calculation answers your question |
| Open store data | [All the Places](https://github.com/alltheplaces/alltheplaces) | Store lists of many brands under CC0 | Data, not answers |

We found nothing that measures and compares watch streets across the world. That is a search result, not proof that it does not exist.

**What sets it apart**

- *The street is the unit.* Found from the shops themselves, named from their addresses, comparable from one country to the next.
- *The ring.* Who is on a street and who is missing, read at a glance like a dial.
- *A walk to take along.* Every street gives its shops in a suggested order as a GPX file.
- *It shows its limits.* The ranking of gaps reports how well it fits the brand.
- *Yours.* No account, no server, no key. It began as a tool for your own list. Since 27 December 2026 it is a finished study of one subject instead.

## Steps

Each step has a test that decides whether it was worth it.

1. **First public release.** A name check in the trademark registers, a public repository, a public site. *Test: a stranger can say what each of the three map views is for.*
2. **Open watch data.** The app now ships four brands under CC0, which give over 80 streets. Most leading brands have no open list. They need another source, or people who add shops with a source, date and licence per record. *Test: the ten best known watch streets appear with the right brands.*
3. **Boutique or dealer.** Tell a brand's own boutique from an authorised dealer, and group brands by owner on the ring. *Test: it changes the answer to who is missing on a real street.*
4. **Streets over time.** Which streets gain brands and which lose them. *Test: known openings of one year are found.*
5. **City guides.** One page per city with its streets and walks, ready to print or share. *Test: someone uses one on a trip.*

6. **Case studies.** Pages that each answer one spatial question on this data, run in the reader's browser and show where the method can mislead. The first asks whether brands stand side by side by choice. *Test: a reader who knows statistics finds no claim that the data does not carry.*

A smarter gap score was tried and dropped on 24 December 2026: it gained 0.01 to 0.02 AUC, under the bar of 0.03 set beforehand.

## Not planned

Prices, stock, a shop finder, accounts, tracking, or store lists copied from sources that do not allow it. Other categories work, since the file format is general, but they do not steer the design. Polish grocery chains served only as a load test of the import.

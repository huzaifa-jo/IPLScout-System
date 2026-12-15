# IPLScout

IPLScout is a frontend prototype for a cricket auction and scouting system built
around two logical database domains:

1. Auction and franchise management
2. Scouting and performance analytics

The current implementation uses HTML, CSS, JavaScript and JSON datasets. These
JSON collections are temporary frontend sources and are not presented as a
relational database. The project keeps data retrieval separate from presentation
so it can be migrated to server-side processing and relational storage later.

## Planned structure

```text
IPLScout/
├── index.html
├── pages/
│   ├── dashboard.html
│   ├── players.html
│   ├── player-details.html
│   ├── franchises.html
│   ├── auction.html
│   ├── scouting.html
│   ├── comparison.html
│   └── analytics.html
├── css/
│   ├── style.css
│   ├── dashboard.css
│   ├── players.css
│   └── components.css
├── js/
│   ├── app.js
│   ├── data-loader.js
│   ├── player-functions.js
│   ├── auction-functions.js
│   ├── scouting-functions.js
│   └── analytics-functions.js
├── data/
│   ├── data.js
│   ├── auction-franchise-db/
│   │   ├── franchises.json
│   │   ├── players.json
│   │   ├── auction-bids.json
│   │   └── completed-transfers.json
│   └── scouting-performance-db/
│       ├── current-performance.json
│       ├── scouting-reports.json
│       ├── shortlists.json
│       └── shortlist-players.json
├── season-history.json
└── README.md
```

## Stage 1

Stage 1 establishes the landing page, responsive global navigation, shared visual
system and reusable component styles. Page-specific features and datasets will
be introduced in later stages.

## Stage 2

Stage 2 adds the dashboard, central data loader, all eight relational collections
and a season archive covering IPL 2008-2026. Dashboard figures are calculated
from the datasets. 2026 season results and award leaders are sourced from the
official IPL website and the 2026 season record; player and auction values
marked `illustrative` are clearly identified as prototype data.

## Stage 4

Stage 4 adds the franchise directory and auction room. The directory uses the ten
official IPL 2027 remaining purses and calculates acquired-player counts and
recorded spending from the transfer relation. The auction room uses the official
base prices, validates bids against the highest current bid and remaining purse,
and persists simulated bids and completed purchases in localStorage.

## Stage 5

Stage 5 adds the scouting workspace, player comparison and manager-focused
analytics. Shortlists and scouting reports persist locally. Analytics uses
CSS-rendered doughnut and bar charts, with explicit coverage labels: roster and
auction insights use all 294 records, while performance rankings use IPL
2008-2024 aggregate records generated from the complete ball-by-ball dataset.

The JSON files are loaded when the project is served through Live Server. A
browser-compatible data bundle is also included so the dashboard remains usable
when `dashboard.html` is opened directly from the local file system.

## Stage 3

Stage 3 adds the player market and player profile pages. The market uses the
official IPL 2027 auction register for 282 players, which is already below the
requested 500-player cap. The original 12 prototype records remain for existing
dashboard and relational examples, for a total of 294 records. Official fields
include name, role, nationality, age, base price, capped status, availability
and auction lot. Performance fields remain unavailable unless a matching
prototype record exists.

const DATA_ROOT = new URL("../data/", document.currentScript.src);

const DATA_PATHS = {
  franchises: new URL("auction-franchise-db/franchises.json", DATA_ROOT),
  players: new URL("auction-franchise-db/players.json", DATA_ROOT),
  auctionBids: new URL("auction-franchise-db/auction-bids.json", DATA_ROOT),
  completedTransfers: new URL("auction-franchise-db/completed-transfers.json", DATA_ROOT),
  currentPerformance: new URL("scouting-performance-db/current-performance.json", DATA_ROOT),
  scoutingReports: new URL("scouting-performance-db/scouting-reports.json", DATA_ROOT),
  shortlists: new URL("scouting-performance-db/shortlists.json", DATA_ROOT),
  shortlistPlayers: new URL("scouting-performance-db/shortlist-players.json", DATA_ROOT),
  seasonHistory: new URL("season-history.json", DATA_ROOT)
};

async function fetchJson(path) {
  const response = await fetch(path);

  if (!response.ok) {
    throw new Error(`Unable to load ${path}: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function loadAllData() {
  if (window.location.protocol === "file:") {
    if (!window.IPLScoutData) {
      throw new Error("Local data bundle is unavailable.");
    }

    const data = mergeAuctionState(window.IPLScoutData);
    validateRelations(data);
    return data;
  }

  const entries = await Promise.all(
    Object.entries(DATA_PATHS).map(async ([key, path]) => [key, await fetchJson(path)])
  );
  const data = mergeAuctionState(Object.fromEntries(entries));

  validateRelations(data);
  return data;
}

function mergeAuctionState(data) {
  const storedState = window.localStorage.getItem("iplscout-auction-state");

  if (!storedState) {
    return data;
  }

  try {
    const state = JSON.parse(storedState);
    return {
      ...data,
      auctionBids: [...data.auctionBids, ...(state.bids || [])],
      completedTransfers: [
        ...data.completedTransfers,
        ...(state.transfers || [])
      ]
    };
  } catch (error) {
    console.error("Unable to read the saved auction state.", error);
    return data;
  }
}

function validateRelations(data) {
  const franchiseIds = new Set(data.franchises.map(({ franchise_id }) => franchise_id));
  const playerIds = new Set(data.players.map(({ player_id }) => player_id));

  const references = [
    [data.auctionBids, "franchise_id", franchiseIds, "auction bids"],
    [data.auctionBids, "player_id", playerIds, "auction bids"],
    [data.completedTransfers, "franchise_id", franchiseIds, "completed transfers"],
    [data.completedTransfers, "player_id", playerIds, "completed transfers"],
    [data.currentPerformance, "player_id", playerIds, "performance records"],
    [data.scoutingReports, "franchise_id", franchiseIds, "scouting reports"],
    [data.scoutingReports, "player_id", playerIds, "scouting reports"],
    [data.shortlists, "franchise_id", franchiseIds, "shortlists"],
    [data.shortlistPlayers, "player_id", playerIds, "shortlist players"],
    [data.shortlistPlayers, "shortlist_id", new Set(data.shortlists.map(({ shortlist_id }) => shortlist_id)), "shortlist players"]
  ];

  references.forEach(([records, field, validIds, label]) => {
    const invalid = records.find((record) => !validIds.has(record[field]));

    if (invalid) {
      throw new Error(`Invalid ${field} in ${label}: ${invalid[field]}`);
    }
  });
}

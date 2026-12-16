const fs = require("fs");
const path = require("path");
const readline = require("readline");

const root = path.resolve(__dirname, "..");
const sourcePath = process.argv[2];
const playersPath = path.join(
  root,
  "data",
  "auction-franchise-db",
  "players.json"
);
const outputPath = path.join(
  root,
  "data",
  "scouting-performance-db",
  "current-performance.json"
);

if (!sourcePath) {
  throw new Error("Usage: node scripts/import-ipl-performance.js <deliveries.csv>");
}

const players = JSON.parse(fs.readFileSync(playersPath, "utf8"));
const nameOverrides = new Map([
  ["rg sharma", "Rohit Sharma"],
  ["sa yadav", "Suryakumar Yadav"],
  ["v kohli", "Virat Kohli"],
  ["k rabada", "Kagiso Rabada"],
  ["n pooran", "Nicholas Pooran"],
  ["sumit sharma", "Sumit Sharma"]
]);

function normalize(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function splitCsvLine(line) {
  const fields = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      fields.push(field.trim());
      field = "";
    } else {
      field += character;
    }
  }

  fields.push(field.trim());
  return fields;
}

function createPlayerLookup() {
  const lookup = new Map();

  players.forEach((player) => {
    const normalized = normalize(player.name);
    const aliases = new Set([normalized]);

    aliases.forEach((alias) => {
      const matches = lookup.get(alias) || [];
      matches.push(player);
      lookup.set(alias, matches);
    });
  });

  return lookup;
}

const lookup = createPlayerLookup();
const playerByDatasetName = new Map();
const unmatchedNames = new Set();

function resolvePlayer(name) {
  const normalized = normalize(name);
  if (playerByDatasetName.has(normalized)) {
    return playerByDatasetName.get(normalized);
  }

  const override = nameOverrides.get(normalized);
  let matches = override
    ? players.filter((player) => player.name === override)
    : lookup.get(normalized) || [];
  const parts = normalized.split(" ");

  if (
    matches.length !== 1 &&
    parts.length >= 2 &&
    parts[0].length === 2
  ) {
    const initial = parts[0][0];
    const surname = parts.at(-1);
    matches = players.filter((player) => {
      const playerParts = normalize(player.name).split(" ");
      return (
        playerParts[0][0] === initial &&
        playerParts.at(-1) === surname
      );
    });
  }

  const player = matches.length === 1 ? matches[0] : null;

  if (!player) {
    unmatchedNames.add(name);
  }

  playerByDatasetName.set(normalized, player);
  return player;
}

function createStats(player) {
  return {
    player,
    matches: new Set(),
    ballsFaced: 0,
    runs: 0,
    dismissals: 0,
    ballsBowled: 0,
    runsConceded: 0,
    wickets: 0
  };
}

const statsByPlayerId = new Map(
  players.map((player) => [player.player_id, createStats(player)])
);

function addRecord(stats, record) {
  const matchId = record.match_id;
  const batter = resolvePlayer(record.batter);
  const bowler = resolvePlayer(record.bowler);
  const batterStats = batter ? statsByPlayerId.get(batter.player_id) : null;
  const bowlerStats = bowler ? statsByPlayerId.get(bowler.player_id) : null;
  const batsmanRuns = Number(record.batsman_runs) || 0;
  const totalRuns = Number(record.total_runs) || 0;
  const isWicket = Number(record.is_wicket) === 1;
  const dismissalKind = record.dismissal_kind;
  const isBowlerWicket =
    isWicket &&
    !["run out", "retired hurt", "obstructing the field"].includes(
      dismissalKind
    );

  if (batterStats) {
    batterStats.matches.add(matchId);
    batterStats.runs += batsmanRuns;
    if (record.extras_type !== "wides") {
      batterStats.ballsFaced += 1;
    }
    if (
      isWicket &&
      record.player_dismissed &&
      dismissalKind !== "run out" &&
      dismissalKind !== "retired hurt" &&
      dismissalKind !== "obstructing the field"
    ) {
      batterStats.dismissals += 1;
    }
  }

  if (bowlerStats) {
    if (!["wides", "noballs"].includes(record.extras_type)) {
      bowlerStats.ballsBowled += 1;
    }
    if (!["byes", "legbyes"].includes(record.extras_type)) {
      bowlerStats.runsConceded += totalRuns;
    }
    if (isBowlerWicket) {
      bowlerStats.wickets += 1;
    }
  }
}

async function importPerformance() {
  const input = fs.createReadStream(sourcePath, { encoding: "utf8" });
  const lines = readline.createInterface({ input, crlfDelay: Infinity });
  let headers;
  let rowCount = 0;

  for await (const line of lines) {
    const fields = splitCsvLine(line);
    if (!headers) {
      headers = fields;
      continue;
    }

    const record = Object.fromEntries(headers.map((header, index) => [header, fields[index]]));
    addRecord(statsByPlayerId, record);
    rowCount += 1;
  }

  const records = players.map((player, index) => {
    const stats = statsByPlayerId.get(player.player_id);
    const strikeRate = stats.ballsFaced
      ? (stats.runs / stats.ballsFaced) * 100
      : null;
    const battingAverage = stats.dismissals
      ? stats.runs / stats.dismissals
      : stats.runs > 0
        ? null
        : 0;
    const economy = stats.ballsBowled
      ? stats.runsConceded / (stats.ballsBowled / 6)
      : null;

    return {
      stat_id: `ST${String(index + 1).padStart(3, "0")}`,
      player_id: player.player_id,
      season: "2008-2024 aggregate",
      matches: stats.matches.size,
      runs: stats.runs,
      strike_rate: strikeRate === null ? null : Number(strikeRate.toFixed(2)),
      batting_avg:
        battingAverage === null ? null : Number(battingAverage.toFixed(2)),
      wickets: stats.wickets,
      economy: economy === null ? null : Number(economy.toFixed(2)),
      recent_form_index: null,
      source: "ipl-2008-2024-ball-by-ball"
    };
  });

  fs.writeFileSync(outputPath, `${JSON.stringify(records, null, 2)}\n`);
  const matched = records.filter(
    (record) => record.matches > 0 || record.wickets > 0
  ).length;
  console.log(`Imported ${records.length} player records from ${rowCount} deliveries.`);
  console.log(`${matched} players have IPL 2008-2024 performance data.`);
  console.log(`${unmatchedNames.size} dataset names could not be matched.`);
}

importPerformance().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

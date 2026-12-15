const comparisonElements = {
  selector: document.querySelector("[data-comparison-selector]"),
  table: document.querySelector("[data-comparison-table]"),
  status: document.querySelector("[data-comparison-status]")
};

const comparisonFields = [
  ["Age", "age", null],
  ["Nationality", "nationality", null],
  ["Role", "role", null],
  ["Base price", "base_price", "currency"],
  ["Matches", "matches", null],
  ["Runs", "runs", null],
  ["Batting average", "batting_avg", null],
  ["Strike rate", "strike_rate", null],
  ["Wickets", "wickets", null],
  ["Economy", "economy", null],
  ["Recent form", "recent_form_index", "score"]
];

function formatValue(value, type) {
  if (value === null || value === undefined) {
    return "N/A";
  }
  if (type === "currency") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(value);
  }
  if (type === "score") {
    return `${value}/100`;
  }
  return value;
}

function renderComparison(players, performanceByPlayer) {
  if (players.length < 2) {
    comparisonElements.table.innerHTML =
      '<tr><td class="empty-state">Select at least two players to compare.</td></tr>';
    return;
  }

  comparisonElements.table.innerHTML = `
    <thead>
      <tr><th>Metric</th>${players
        .map((player) => `<th>${player.name}</th>`)
        .join("")}</tr>
    </thead>
    <tbody>
      ${comparisonFields
        .map(([label, field, type]) => {
          const values = players.map((player) => {
            const value =
              field in player
                ? player[field]
                : performanceByPlayer.get(player.player_id)?.[field];
            return formatValue(value, type);
          });
          return `<tr><th>${label}</th>${values.map((value) => `<td>${value}</td>`).join("")}</tr>`;
        })
        .join("")}
    </tbody>
  `;
}

async function initialiseComparison() {
  try {
    const data = await loadAllData();
    const performanceByPlayer = new Map(
      data.currentPerformance.map((item) => [item.player_id, item])
    );
    const requested = new URLSearchParams(window.location.search)
      .get("players")
      ?.split(",")
      .filter(Boolean)
      .slice(0, 4);

    comparisonElements.selector.innerHTML = data.players
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(
        (player) =>
          `<option value="${player.player_id}" ${
            requested?.includes(player.player_id) ? "selected" : ""
          }>${player.name}</option>`
      )
      .join("");

    const renderSelected = () => {
      const options = [...comparisonElements.selector.options];
      const selectedOptions = options.filter((option) => option.selected);

      if (selectedOptions.length > 4) {
        selectedOptions[0].selected = false;
      }

      const selectedIds = options
        .filter((option) => option.selected)
        .map((option) => option.value);
      const players = selectedIds
        .map((id) => data.players.find((player) => player.player_id === id))
        .filter(Boolean);
      renderComparison(players, performanceByPlayer);
      comparisonElements.status.textContent =
        `${players.length} player${players.length === 1 ? "" : "s"} selected`;
    };

    comparisonElements.selector.addEventListener("change", renderSelected);
    renderSelected();
  } catch (error) {
    console.error(error);
    comparisonElements.status.textContent = "Comparison data could not load.";
    comparisonElements.status.classList.add("status-error");
  }
}

initialiseComparison();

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
  return escapeHtml(value);
}

function renderComparison(players) {
  if (players.length < 2) {
    comparisonElements.table.innerHTML =
      '<tr><td class="empty-state">Select at least two players to compare.</td></tr>';
    return;
  }

  comparisonElements.table.innerHTML = `
    <thead>
      <tr><th>Metric</th>${players
        .map((player) => `<th>${escapeHtml(player.name)}</th>`)
        .join("")}</tr>
    </thead>
    <tbody>
      ${comparisonFields
        .map(([label, field, type]) => {
          const values = players.map((player) => formatValue(player[field], type));
          return `<tr><th>${escapeHtml(label)}</th>${values.map((value) => `<td>${value}</td>`).join("")}</tr>`;
        })
        .join("")}
    </tbody>
  `;
}

async function fetchSelectedPlayers(selectedIds) {
  if (selectedIds.length < 2) {
    renderComparison([]);
    comparisonElements.status.textContent =
      `${selectedIds.length} player${selectedIds.length === 1 ? "" : "s"} selected`;
    comparisonElements.status.classList.remove("status-error");
    return;
  }

  try {
    const data = await apiGet("comparison.php", { players: selectedIds.join(",") });
    renderComparison(data.players);
    comparisonElements.status.textContent =
      `${data.players.length} player${data.players.length === 1 ? "" : "s"} selected`;
    comparisonElements.status.classList.remove("status-error");
  } catch (error) {
    console.error(error);
    comparisonElements.status.textContent = error.message || "Comparison data could not load.";
    comparisonElements.status.classList.add("status-error");
  }
}

async function initialiseComparison() {
  try {
    const requested = (new URLSearchParams(window.location.search)
      .get("players")
      ?.split(",")
      .filter(Boolean) || []
    ).slice(0, 4);

    const data = await apiGet(
      "comparison.php",
      requested.length ? { players: requested.join(",") } : {}
    );

    comparisonElements.selector.innerHTML = data.options
      .map(
        (player) =>
          `<option value="${escapeHtml(player.player_id)}" ${
            requested.includes(player.player_id) ? "selected" : ""
          }>${escapeHtml(player.name)}</option>`
      )
      .join("");

    renderComparison(data.players);
    comparisonElements.status.textContent =
      `${data.players.length} player${data.players.length === 1 ? "" : "s"} selected`;
    comparisonElements.status.classList.remove("status-error");

    comparisonElements.selector.addEventListener("change", () => {
      const options = [...comparisonElements.selector.options];
      const selectedOptions = options.filter((option) => option.selected);

      if (selectedOptions.length > 4) {
        selectedOptions[0].selected = false;
      }

      const selectedIds = options
        .filter((option) => option.selected)
        .map((option) => option.value);

      fetchSelectedPlayers(selectedIds);
    });
  } catch (error) {
    console.error(error);
    comparisonElements.status.textContent = error.message || "Comparison data could not load.";
    comparisonElements.status.classList.add("status-error");
  }
}

initialiseComparison();

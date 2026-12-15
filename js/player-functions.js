const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const marketElements = {
  form: document.querySelector("[data-player-filters]"),
  tableBody: document.querySelector("[data-player-table-body]"),
  resultCount: document.querySelector("[data-result-count]"),
  status: document.querySelector("[data-market-status]"),
  clearButton: document.querySelector("[data-clear-filters]"),
  pagination: document.querySelector("[data-pagination]")
};

const PAGE_SIZE = 25;
let currentPage = 1;
let filteredPlayers = [];

function toNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getPerformance(playerId, performanceByPlayer) {
  return performanceByPlayer.get(playerId) || null;
}

function matchesNumericFilter(value, minimum, maximum) {
  if (value === null || value === undefined) {
    return false;
  }

  if (minimum !== null && value < minimum) {
    return false;
  }

  if (maximum !== null && value > maximum) {
    return false;
  }

  return true;
}

function filterPlayers(players, performanceByPlayer, filters) {
  const query = filters.search.trim().toLowerCase();

  return players.filter((player) => {
    const performance = getPerformance(player.player_id, performanceByPlayer);

    if (query && !player.name.toLowerCase().includes(query)) {
      return false;
    }

    if (filters.role && player.role !== filters.role) {
      return false;
    }

    if (filters.nationality && player.nationality !== filters.nationality) {
      return false;
    }

    if (filters.availability && player.availability !== filters.availability) {
      return false;
    }

    if (!matchesNumericFilter(player.age, filters.ageMin, filters.ageMax)) {
      return false;
    }

    if (!matchesNumericFilter(player.base_price, filters.priceMin, filters.priceMax)) {
      return false;
    }

    if (
      filters.battingAverageMin !== null ||
      filters.battingAverageMax !== null
    ) {
      if (
        !performance ||
        !matchesNumericFilter(
          performance.batting_avg,
          filters.battingAverageMin,
          filters.battingAverageMax
        )
      ) {
        return false;
      }
    }

    if (filters.strikeRateMin !== null || filters.strikeRateMax !== null) {
      if (
        !performance ||
        !matchesNumericFilter(
          performance.strike_rate,
          filters.strikeRateMin,
          filters.strikeRateMax
        )
      ) {
        return false;
      }
    }

    if (filters.wicketsMin !== null || filters.wicketsMax !== null) {
      if (
        !performance ||
        !matchesNumericFilter(
          performance.wickets,
          filters.wicketsMin,
          filters.wicketsMax
        )
      ) {
        return false;
      }
    }

    if (filters.economyMin !== null || filters.economyMax !== null) {
      if (
        !performance ||
        performance.economy === null ||
        !matchesNumericFilter(
          performance.economy,
          filters.economyMin,
          filters.economyMax
        )
      ) {
        return false;
      }
    }

    return true;
  });
}

function sortPlayers(players, performanceByPlayer, sortBy) {
  const sorted = [...players];

  const performanceValue = (player, field) =>
    getPerformance(player.player_id, performanceByPlayer)?.[field] ?? -Infinity;

  const sorters = {
    "price-desc": (a, b) => b.base_price - a.base_price,
    "price-asc": (a, b) => a.base_price - b.base_price,
    "age-asc": (a, b) => a.age - b.age,
    "age-desc": (a, b) => b.age - a.age,
    "runs-desc": (a, b) => performanceValue(b, "runs") - performanceValue(a, "runs"),
    "strike-rate-desc": (a, b) =>
      performanceValue(b, "strike_rate") - performanceValue(a, "strike_rate"),
    "wickets-desc": (a, b) =>
      performanceValue(b, "wickets") - performanceValue(a, "wickets")
  };

  return sorted.sort(sorters[sortBy] || sorters["price-desc"]);
}

function readFilters(form) {
  const formData = new FormData(form);
  const get = (name) => formData.get(name)?.toString().trim() || "";

  return {
    search: get("search"),
    role: get("role"),
    nationality: get("nationality"),
    availability: get("availability"),
    ageMin: toNumber(get("ageMin")),
    ageMax: toNumber(get("ageMax")),
    priceMin: toNumber(get("priceMin")),
    priceMax: toNumber(get("priceMax")),
    battingAverageMin: toNumber(get("battingAverageMin")),
    battingAverageMax: toNumber(get("battingAverageMax")),
    strikeRateMin: toNumber(get("strikeRateMin")),
    strikeRateMax: toNumber(get("strikeRateMax")),
    wicketsMin: toNumber(get("wicketsMin")),
    wicketsMax: toNumber(get("wicketsMax")),
    economyMin: toNumber(get("economyMin")),
    economyMax: toNumber(get("economyMax"))
  };
}

function formatMetric(value, suffix = "") {
  return value === null || value === undefined ? "N/A" : `${value}${suffix}`;
}

function renderPlayerRows(players, performanceByPlayer) {
  if (players.length === 0) {
    marketElements.tableBody.innerHTML =
      '<tr><td colspan="10" class="empty-state">No players match the selected filters.</td></tr>';
    return;
  }

  marketElements.tableBody.innerHTML = players
    .map((player) => {
      const performance = getPerformance(player.player_id, performanceByPlayer);
      const sourceLabel =
        player.source === "iplt20-2027-auction" ? "Official IPL auction list" : "Prototype";

      return `
        <tr>
          <td>
            <a class="player-link" href="player-details.html?id=${encodeURIComponent(player.player_id)}">
              <strong>${player.name}</strong>
              <span>${sourceLabel}</span>
            </a>
            <a class="analytics-link" href="analytics.html?player=${encodeURIComponent(player.player_id)}">Analytics</a>
          </td>
          <td>${player.role}</td>
          <td>${player.nationality}</td>
          <td>${player.age}</td>
          <td>${currencyFormatter.format(player.base_price)}</td>
          <td><span class="badge">${player.availability}</span></td>
          <td>${formatMetric(performance?.batting_avg)}</td>
          <td>${formatMetric(performance?.strike_rate)}</td>
          <td>${formatMetric(performance?.wickets)}</td>
          <td>${formatMetric(performance?.economy)}</td>
        </tr>
      `;
    })
    .join("");
}

function renderPagination() {
  const pageCount = Math.ceil(filteredPlayers.length / PAGE_SIZE);

  if (pageCount <= 1) {
    marketElements.pagination.innerHTML = "";
    return;
  }

  const previousDisabled = currentPage === 1 ? "disabled" : "";
  const nextDisabled = currentPage === pageCount ? "disabled" : "";

  marketElements.pagination.innerHTML = `
    <button type="button" data-page="${currentPage - 1}" ${previousDisabled}>Previous</button>
    <span>Page ${currentPage} of ${pageCount}</span>
    <button type="button" data-page="${currentPage + 1}" ${nextDisabled}>Next</button>
  `;
}

function renderMarket(data) {
  const performanceByPlayer = new Map(
    data.currentPerformance.map((performance) => [performance.player_id, performance])
  );
  const filters = readFilters(marketElements.form);
  const sortBy = new FormData(marketElements.form).get("sort")?.toString() || "price-desc";

  filteredPlayers = sortPlayers(
    filterPlayers(data.players, performanceByPlayer, filters),
    performanceByPlayer,
    sortBy
  );
  currentPage = Math.min(
    currentPage,
    Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE))
  );

  const start = (currentPage - 1) * PAGE_SIZE;
  const pagePlayers = filteredPlayers.slice(start, start + PAGE_SIZE);

  renderPlayerRows(pagePlayers, performanceByPlayer);
  renderPagination();
  marketElements.resultCount.textContent =
    `${filteredPlayers.length.toLocaleString("en-IN")} of ${data.players.length.toLocaleString("en-IN")} players`;
  marketElements.status.textContent =
    "Official IPL auction records are shown first; performance fields are available where sample statistics exist.";
}

function populateFilterOptions(data) {
  const nationalitySelect = marketElements.form.elements.nationality;
  const nationalities = [...new Set(data.players.map((player) => player.nationality))].sort();

  nationalitySelect.innerHTML = [
    '<option value="">All nationalities</option>',
    ...nationalities.map(
      (nationality) => `<option value="${nationality}">${nationality}</option>`
    )
  ].join("");
}

function initialisePlayerMarket(data) {
  if (!marketElements.form) {
    return;
  }

  populateFilterOptions(data);

  marketElements.form.addEventListener("input", () => {
    currentPage = 1;
    renderMarket(data);
  });

  marketElements.form.addEventListener("change", () => {
    currentPage = 1;
    renderMarket(data);
  });

  marketElements.clearButton.addEventListener("click", () => {
    marketElements.form.reset();
    currentPage = 1;
    renderMarket(data);
  });

  marketElements.pagination.addEventListener("click", (event) => {
    const button = event.target.closest("[data-page]");

    if (!button || button.disabled) {
      return;
    }

    currentPage = Number(button.dataset.page);
    renderMarket(data);
    marketElements.tableBody.scrollIntoView({ block: "start", behavior: "smooth" });
  });

  renderMarket(data);
}

async function initialiseMarketPage() {
  if (!marketElements.form) {
    return;
  }

  try {
    const data = await loadAllData();
    initialisePlayerMarket(data);
  } catch (error) {
    console.error(error);
    marketElements.status.textContent = "The player market could not load its data.";
    marketElements.status.classList.add("status-error");
  }
}

initialiseMarketPage();

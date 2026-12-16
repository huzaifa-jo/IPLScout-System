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
let nationalitiesLoaded = false;
let activeAbortController = null;
let debounceTimer = null;

function readFilterParams() {
  const formData = new FormData(marketElements.form);
  const params = {
    page: currentPage,
    pageSize: PAGE_SIZE
  };

  for (const [key, rawValue] of formData.entries()) {
    const value = rawValue.toString().trim();
    if (value !== "") {
      params[key] = value;
    }
  }

  return params;
}

function formatMetric(value, suffix = "") {
  return value === null || value === undefined ? "N/A" : `${value}${suffix}`;
}

function populateNationalities(nationalities) {
  if (nationalitiesLoaded) {
    return;
  }

  const nationalitySelect = marketElements.form.elements.nationality;
  const previous = nationalitySelect.value;

  nationalitySelect.innerHTML = [
    '<option value="">All nationalities</option>',
    ...nationalities.map(
      (nationality) =>
        `<option value="${escapeHtml(nationality)}">${escapeHtml(nationality)}</option>`
    )
  ].join("");

  if (previous) {
    nationalitySelect.value = previous;
  }
  nationalitiesLoaded = true;
}

function renderPlayerRows(players) {
  if (players.length === 0) {
    marketElements.tableBody.innerHTML =
      '<tr><td colspan="10" class="empty-state">No players match the selected filters.</td></tr>';
    return;
  }

  marketElements.tableBody.innerHTML = players
    .map((player) => {
      const performance = player.performance;
      const sourceLabel =
        player.source === "iplt20-2027-auction" ? "Official IPL auction list" : "Prototype";

      return `
        <tr>
          <td>
            <a class="player-link" href="player-details.html?id=${encodeURIComponent(player.player_id)}">
              <strong>${escapeHtml(player.name)}</strong>
              <span>${escapeHtml(sourceLabel)}</span>
            </a>
            <a class="analytics-link" href="analytics.html?player=${encodeURIComponent(player.player_id)}">Analytics</a>
          </td>
          <td>${escapeHtml(player.role)}</td>
          <td>${escapeHtml(player.nationality)}</td>
          <td>${player.age}</td>
          <td>${currencyFormatter.format(player.base_price)}</td>
          <td><span class="badge">${escapeHtml(player.availability)}</span></td>
          <td>${formatMetric(performance?.batting_avg)}</td>
          <td>${formatMetric(performance?.strike_rate)}</td>
          <td>${formatMetric(performance?.wickets)}</td>
          <td>${formatMetric(performance?.economy)}</td>
        </tr>
      `;
    })
    .join("");
}

function renderPagination(pagination) {
  if (pagination.pageCount <= 1 || pagination.filteredCount === 0) {
    marketElements.pagination.innerHTML = "";
    return;
  }

  const previousDisabled = pagination.page === 1 ? "disabled" : "";
  const nextDisabled = pagination.page === pagination.pageCount ? "disabled" : "";

  marketElements.pagination.innerHTML = `
    <button type="button" data-page="${pagination.page - 1}" ${previousDisabled}>Previous</button>
    <span>Page ${pagination.page} of ${pagination.pageCount}</span>
    <button type="button" data-page="${pagination.page + 1}" ${nextDisabled}>Next</button>
  `;
}

async function fetchAndRenderMarket() {
  if (activeAbortController) {
    activeAbortController.abort();
  }
  activeAbortController = new AbortController();

  try {
    const data = await apiGet("players.php", readFilterParams(), {
      signal: activeAbortController.signal
    });

    currentPage = data.pagination.page;
    populateNationalities(data.nationalities);
    renderPlayerRows(data.players);
    renderPagination(data.pagination);

    marketElements.resultCount.textContent =
      `${data.pagination.filteredCount.toLocaleString("en-IN")} of ${data.pagination.totalCount.toLocaleString("en-IN")} players`;
    marketElements.status.textContent =
      "Player market filtered and sorted live via MySQL.";
    marketElements.status.classList.remove("status-error");
  } catch (error) {
    if (error.name === "AbortError") {
      return;
    }
    console.error(error);
    marketElements.status.textContent = error.message || "The player market could not load its data.";
    marketElements.status.classList.add("status-error");
  }
}

function scheduleMarketRefresh() {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    currentPage = 1;
    fetchAndRenderMarket();
  }, 150);
}

function initialiseMarketPage() {
  if (!marketElements.form) {
    return;
  }

  marketElements.form.addEventListener("input", scheduleMarketRefresh);
  marketElements.form.addEventListener("change", () => {
    window.clearTimeout(debounceTimer);
    currentPage = 1;
    fetchAndRenderMarket();
  });

  marketElements.clearButton.addEventListener("click", () => {
    marketElements.form.reset();
    currentPage = 1;
    fetchAndRenderMarket();
  });

  marketElements.pagination.addEventListener("click", (event) => {
    const button = event.target.closest("[data-page]");
    if (!button || button.disabled) {
      return;
    }

    currentPage = Number(button.dataset.page);
    fetchAndRenderMarket();
    marketElements.tableBody.scrollIntoView({ block: "start", behavior: "smooth" });
  });

  fetchAndRenderMarket();
}

initialiseMarketPage();

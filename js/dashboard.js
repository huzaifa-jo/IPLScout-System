const formatCurrency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const formatCompactCurrency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1
});

const elements = {
  status: document.querySelector("[data-dashboard-status]"),
  playerCount: document.querySelector("[data-player-count]"),
  franchiseCount: document.querySelector("[data-franchise-count]"),
  transferCount: document.querySelector("[data-transfer-count]"),
  bidCount: document.querySelector("[data-bid-count]"),
  purseTotal: document.querySelector("[data-purse-total]"),
  auctionActivity: document.querySelector("[data-auction-activity]"),
  performanceHighlights: document.querySelector("[data-performance-highlights]"),
  spendingChart: document.querySelector("[data-spending-chart]"),
  roleChart: document.querySelector("[data-role-chart]"),
  seasonHistory: document.querySelector("[data-season-history]")
};

function byId(records, idField) {
  return new Map(records.map((record) => [record[idField], record]));
}

function sum(records, field) {
  return records.reduce((total, record) => total + Number(record[field] || 0), 0);
}

function renderMetrics(data) {
  elements.playerCount.textContent = data.players.length.toLocaleString("en-IN");
  elements.franchiseCount.textContent = data.franchises.length.toLocaleString("en-IN");
  elements.transferCount.textContent = data.completedTransfers.length.toLocaleString("en-IN");
  elements.bidCount.textContent = data.auctionBids.length.toLocaleString("en-IN");
  elements.purseTotal.textContent = formatCompactCurrency.format(
    sum(data.franchises, "purse_budget")
  );
}

function renderAuctionActivity(data) {
  const players = byId(data.players, "player_id");
  const franchises = byId(data.franchises, "franchise_id");
  const activity = [...data.auctionBids]
    .sort((a, b) => b.bid_date.localeCompare(a.bid_date))
    .slice(0, 5);

  elements.auctionActivity.innerHTML = activity
    .map((bid) => {
      const player = players.get(bid.player_id);
      const franchise = franchises.get(bid.franchise_id);
      return `
        <li>
          <div>
            <strong>${player.name}</strong>
            <span>${franchise.short_name} &middot; ${bid.status}</span>
          </div>
          <strong>${formatCompactCurrency.format(bid.bid_amount)}</strong>
        </li>
      `;
    })
    .join("");
}

function renderPerformanceHighlights(data) {
  const players = byId(data.players, "player_id");
  const highlights = [...data.currentPerformance]
    .sort((a, b) => b.recent_form_index - a.recent_form_index)
    .slice(0, 4);

  elements.performanceHighlights.innerHTML = highlights
    .map((stat) => {
      const player = players.get(stat.player_id);
      const primaryMetric =
        player.role === "Bowler"
          ? `${stat.wickets} wickets`
          : `${stat.runs.toLocaleString("en-IN")} runs`;

      return `
        <li>
          <div>
            <strong>${player.name}</strong>
            <span>${player.role} &middot; ${primaryMetric}</span>
          </div>
          <span class="form-score">${stat.recent_form_index}</span>
        </li>
      `;
    })
    .join("");
}

function renderSpendingChart(data) {
  const franchises = byId(data.franchises, "franchise_id");
  const spending = new Map();

  data.completedTransfers.forEach((transfer) => {
    spending.set(
      transfer.franchise_id,
      (spending.get(transfer.franchise_id) || 0) + transfer.final_price
    );
  });

  const rows = [...spending.entries()]
    .map(([franchise_id, amount]) => ({
      franchise: franchises.get(franchise_id),
      amount
    }))
    .sort((a, b) => b.amount - a.amount);
  const maximum = Math.max(...rows.map(({ amount }) => amount), 1);

  elements.spendingChart.innerHTML = rows
    .map(({ franchise, amount }) => `
      <li>
        <div class="chart-label">
          <span>${franchise.short_name}</span>
          <strong>${formatCompactCurrency.format(amount)}</strong>
        </div>
        <div class="chart-track">
          <span
            class="chart-fill"
            style="width: ${(amount / maximum) * 100}%; background: ${franchise.primary_color}"
          ></span>
        </div>
      </li>
    `)
    .join("");
}

function renderRoleChart(data) {
  const counts = data.players.reduce((result, player) => {
    result[player.role] = (result[player.role] || 0) + 1;
    return result;
  }, {});
  const maximum = Math.max(...Object.values(counts), 1);

  elements.roleChart.innerHTML = Object.entries(counts)
    .map(([role, count]) => `
      <li>
        <div class="chart-label">
          <span>${role}</span>
          <strong>${count}</strong>
        </div>
        <div class="chart-track">
          <span class="chart-fill chart-fill-accent" style="width: ${(count / maximum) * 100}%"></span>
        </div>
      </li>
    `)
    .join("");
}

function renderSeasonHistory(data) {
  const latest = [...data.seasonHistory].sort((a, b) => b.season - a.season).slice(0, 5);

  elements.seasonHistory.innerHTML = latest
    .map((season) => `
      <article class="season-card">
        <div class="season-card-heading">
          <span>IPL ${season.season}</span>
          <span>${season.matches} matches</span>
        </div>
        <h3>${season.champion}</h3>
        <p>defeated ${season.runner_up}</p>
        <dl>
          <div>
            <dt>Orange Cap</dt>
            <dd>${season.orange_cap} &middot; ${season.orange_cap_runs} runs</dd>
          </div>
          <div>
            <dt>Purple Cap</dt>
            <dd>${season.purple_cap} &middot; ${season.purple_cap_wickets} wickets</dd>
          </div>
        </dl>
        <a href="${season.source}" target="_blank" rel="noreferrer">Season record &rarr;</a>
      </article>
    `)
    .join("");
}

function renderDashboard(data) {
  renderMetrics(data);
  renderAuctionActivity(data);
  renderPerformanceHighlights(data);
  renderSpendingChart(data);
  renderRoleChart(data);
  renderSeasonHistory(data);
  elements.status.textContent = "All dashboard metrics loaded from the project datasets.";
}

async function initialiseDashboard() {
  try {
    const data = await loadAllData();
    renderDashboard(data);
  } catch (error) {
    console.error(error);
    elements.status.textContent = "The dashboard could not load its data.";
    elements.status.classList.add("status-error");
  }
}

initialiseDashboard();

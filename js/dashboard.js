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

function renderMetrics(metrics) {
  elements.playerCount.textContent = metrics.playerCount.toLocaleString("en-IN");
  elements.franchiseCount.textContent = metrics.franchiseCount.toLocaleString("en-IN");
  elements.transferCount.textContent = metrics.transferCount.toLocaleString("en-IN");
  elements.bidCount.textContent = metrics.bidCount.toLocaleString("en-IN");
  elements.purseTotal.textContent = formatCompactCurrency.format(metrics.purseTotal);
}

function renderAuctionActivity(activity) {
  if (!activity.length) {
    elements.auctionActivity.innerHTML = '<li class="empty-state">No auction bids recorded.</li>';
    return;
  }

  elements.auctionActivity.innerHTML = activity
    .map(
      (bid) => `
        <li>
          <div>
            <strong>${escapeHtml(bid.player_name)}</strong>
            <span>${escapeHtml(bid.franchise_short_name)} &middot; ${escapeHtml(bid.status)}</span>
          </div>
          <strong>${formatCompactCurrency.format(bid.bid_amount)}</strong>
        </li>
      `
    )
    .join("");
}

function renderPerformanceHighlights(highlights) {
  elements.performanceHighlights.innerHTML = highlights
    .map((stat) => {
      const primaryMetric =
        stat.role === "Bowler"
          ? `${stat.wickets} wickets`
          : `${stat.runs.toLocaleString("en-IN")} runs`;
      const score = stat.recent_form_index ?? stat.display_form_score;

      return `
        <li>
          <div>
            <strong>${escapeHtml(stat.player_name)}</strong>
            <span>${escapeHtml(stat.role)} &middot; ${primaryMetric}</span>
          </div>
          <span class="form-score">${escapeHtml(score)}</span>
        </li>
      `;
    })
    .join("");
}

function renderSpendingChart(rows) {
  const maximum = Math.max(...rows.map(({ amount }) => amount), 1);

  elements.spendingChart.innerHTML = rows.length
    ? rows
        .map(
          (row) => `
            <li>
              <div class="chart-label">
                <span>${escapeHtml(row.short_name)}</span>
                <strong>${formatCompactCurrency.format(row.amount)}</strong>
              </div>
              <div class="chart-track">
                <span
                  class="chart-fill"
                  style="width: ${(row.amount / maximum) * 100}%; background: ${escapeHtml(row.primary_color)}"
                ></span>
              </div>
            </li>
          `
        )
        .join("")
    : '<li class="empty-state">No completed transfers recorded yet.</li>';
}

function renderRoleChart(roles) {
  const maximum = Math.max(...roles.map(({ count }) => count), 1);

  elements.roleChart.innerHTML = roles
    .map(
      ({ role, count }) => `
        <li>
          <div class="chart-label">
            <span>${escapeHtml(role)}</span>
            <strong>${count}</strong>
          </div>
          <div class="chart-track">
            <span class="chart-fill chart-fill-accent" style="width: ${(count / maximum) * 100}%"></span>
          </div>
        </li>
      `
    )
    .join("");
}

function renderSeasonHistory(seasons) {
  elements.seasonHistory.innerHTML = seasons
    .map(
      (season) => `
        <article class="season-card">
          <div class="season-card-heading">
            <span>IPL ${season.season}</span>
            <span>${season.matches} matches</span>
          </div>
          <h3>${escapeHtml(season.champion)}</h3>
          <p>defeated ${escapeHtml(season.runner_up)}</p>
          <dl>
            <div>
              <dt>Orange Cap</dt>
              <dd>${escapeHtml(season.orange_cap)} &middot; ${season.orange_cap_runs} runs</dd>
            </div>
            <div>
              <dt>Purple Cap</dt>
              <dd>${escapeHtml(season.purple_cap)} &middot; ${season.purple_cap_wickets} wickets</dd>
            </div>
          </dl>
          <a href="${escapeHtml(season.source)}" target="_blank" rel="noreferrer">Season record &rarr;</a>
        </article>
      `
    )
    .join("");
}

function renderDashboard(data) {
  renderMetrics(data.metrics);
  renderAuctionActivity(data.auctionActivity);
  renderPerformanceHighlights(data.performanceHighlights);
  renderSpendingChart(data.spendingByFranchise);
  renderRoleChart(data.roleDistribution);
  renderSeasonHistory(data.seasonHistory);
  elements.status.textContent = "All dashboard metrics loaded from MySQL.";
  elements.status.classList.remove("status-error");
}

async function initialiseDashboard() {
  try {
    const data = await apiGet("dashboard.php");
    renderDashboard(data);
  } catch (error) {
    console.error(error);
    elements.status.textContent = error.message || "The dashboard could not load its data.";
    elements.status.classList.add("status-error");
  }
}

initialiseDashboard();

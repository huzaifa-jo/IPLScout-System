const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1
});

const analyticsElements = {
  status: document.querySelector("[data-analytics-status]"),
  playerInsight: document.querySelector("[data-player-insight]"),
  rosterCount: document.querySelector("[data-roster-count]"),
  performanceCount: document.querySelector("[data-performance-count]"),
  averagePrice: document.querySelector("[data-average-price]"),
  averageRuns: document.querySelector("[data-average-runs]"),
  roleChart: document.querySelector("[data-role-chart]"),
  nationalityChart: document.querySelector("[data-nationality-chart]"),
  priceChart: document.querySelector("[data-price-chart]"),
  topRuns: document.querySelector("[data-top-runs]"),
  topWickets: document.querySelector("[data-top-wickets]"),
  spendingChart: document.querySelector("[data-spending-chart]")
};

function renderBarChart(element, entries, options = {}) {
  if (!entries.length) {
    element.innerHTML = '<li class="empty-state">No records available.</li>';
    return;
  }

  const max = Math.max(...entries.map(([, value]) => value), 1);
  element.innerHTML = entries
    .map(
      ([label, value]) => `
        <li>
          <div class="chart-label"><span>${escapeHtml(label)}</span><strong>${options.format ? options.format(value) : value}</strong></div>
          <div class="chart-track"><span class="chart-fill" style="width: ${(value / max) * 100}%; background: ${options.color || "var(--color-accent)"}"></span></div>
        </li>
      `
    )
    .join("");
}

function renderDonut(element, counts) {
  const entries = Object.entries(counts);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  const colors = ["#39d98a", "#4d96ff", "#f2b84b", "#f06c9b", "#9c7cff", "#50c8d7"];
  let cursor = 0;
  const segments = entries.map(([, value], index) => {
    const start = cursor;
    cursor += total > 0 ? (value / total) * 100 : 0;
    return `${colors[index % colors.length]} ${start}% ${cursor}%`;
  });

  element.innerHTML = `
    <div class="donut-chart" style="--donut: conic-gradient(${segments.join(",")})">
      <span>${total}<small>players</small></span>
    </div>
    <ul class="donut-legend">
      ${entries
        .map(
          ([label, value], index) =>
            `<li><span style="background:${colors[index % colors.length]}"></span>${escapeHtml(label)}<strong>${value}</strong></li>`
        )
        .join("")}
    </ul>
  `;
}

function renderRankedList(element, records, field, suffix) {
  element.innerHTML = records
    .slice(0, 5)
    .map(
      (record, index) => `
        <li>
          <span class="rank">${index + 1}</span>
          <div><strong>${escapeHtml(record.name)}</strong><span>${escapeHtml(record.role)}</span></div>
          <strong>${record[field]}${suffix}</strong>
        </li>
      `
    )
    .join("");
}

function renderSelectedPlayerInsight(player) {
  if (!player) {
    analyticsElements.playerInsight.hidden = true;
    return;
  }

  analyticsElements.playerInsight.hidden = false;

  if (player.notFound) {
    analyticsElements.playerInsight.innerHTML =
      '<div class="empty-state">The requested player was not found.</div>';
    return;
  }

  analyticsElements.playerInsight.innerHTML = `
    <div class="selected-player-summary">
      <p class="eyebrow">Selected player</p>
      <h2>${escapeHtml(player.name)}</h2>
      <p>${escapeHtml(player.role)} &middot; ${escapeHtml(player.nationality)} &middot; ${player.age} years</p>
      <dl>
        <div><dt>Base price</dt><dd>${currencyFormatter.format(player.base_price)}</dd></div>
        <div><dt>Availability</dt><dd>${escapeHtml(player.availability)}</dd></div>
        <div><dt>Category</dt><dd>${player.capped === null ? "N/A" : player.capped ? "Capped" : "Uncapped"}</dd></div>
      </dl>
    </div>
    <div class="player-insight-metrics">
      <article><span>IPL runs</span><strong>${player.runs ?? "N/A"}</strong></article>
      <article><span>Run rank</span><strong>${player.run_rank ? `#${player.run_rank}` : "N/A"}</strong></article>
      <article><span>IPL wickets</span><strong>${player.wickets ?? "N/A"}</strong></article>
      <article><span>Wicket rank</span><strong>${player.wicket_rank ? `#${player.wicket_rank}` : "N/A"}</strong></article>
      <article><span>Strike rate</span><strong>${player.strike_rate ?? "N/A"}</strong></article>
      <article><span>Economy</span><strong>${player.economy ?? "N/A"}</strong></article>
    </div>
    <div class="player-insight-actions">
      <a href="player-details.html?id=${encodeURIComponent(player.player_id)}">View full player profile &rarr;</a>
      <a href="players.html">&larr; Back to player market</a>
    </div>
  `;
}

function renderAnalytics(data) {
  analyticsElements.rosterCount.textContent = data.metrics.rosterCount.toLocaleString("en-IN");
  analyticsElements.performanceCount.textContent = data.metrics.performanceCount.toLocaleString("en-IN");
  analyticsElements.averagePrice.textContent = currencyFormatter.format(data.metrics.averagePrice);
  analyticsElements.averageRuns.textContent = data.metrics.averageRuns.toFixed(1);

  renderDonut(analyticsElements.roleChart, data.roleCounts);
  renderDonut(analyticsElements.nationalityChart, data.nationalityCounts);
  renderBarChart(analyticsElements.priceChart, data.priceBands);
  renderRankedList(analyticsElements.topRuns, data.topRuns, "runs", "");
  renderRankedList(analyticsElements.topWickets, data.topWickets, "wickets", "");
  renderBarChart(analyticsElements.spendingChart, data.spendingEntries, {
    format: (value) => currencyFormatter.format(value),
    color: "#4d96ff"
  });

  renderSelectedPlayerInsight(data.selectedPlayer);
  analyticsElements.status.textContent =
    `Roster insights use all ${data.metrics.rosterCount} records; performance rankings use ${data.metrics.performanceCount} players with IPL 2008-2024 data in MySQL.`;
  analyticsElements.status.classList.remove("status-error");
}

async function initialiseAnalytics() {
  try {
    const playerId = new URLSearchParams(window.location.search).get("player");
    const data = await apiGet("analytics.php", playerId ? { player: playerId } : {});
    renderAnalytics(data);
  } catch (error) {
    console.error(error);
    analyticsElements.status.textContent = error.message || "Analytics could not load.";
    analyticsElements.status.classList.add("status-error");
  }
}

initialiseAnalytics();

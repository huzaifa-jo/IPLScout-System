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

function countBy(records, field) {
  return records.reduce((counts, record) => {
    counts[record[field]] = (counts[record[field]] || 0) + 1;
    return counts;
  }, {});
}

function average(records, field) {
  const values = records
    .map((record) => Number(record[field]))
    .filter(Number.isFinite);
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : 0;
}

function renderBarChart(element, entries, options = {}) {
  const max = Math.max(...entries.map(([, value]) => value), 1);
  element.innerHTML = entries
    .map(([label, value]) => `
      <li>
        <div class="chart-label"><span>${label}</span><strong>${options.format ? options.format(value) : value}</strong></div>
        <div class="chart-track"><span class="chart-fill" style="width: ${(value / max) * 100}%; background: ${options.color || "var(--color-accent)"}"></span></div>
      </li>
    `)
    .join("");
}

function renderDonut(element, counts) {
  const entries = Object.entries(counts);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  const colors = ["#39d98a", "#4d96ff", "#f2b84b", "#f06c9b", "#9c7cff", "#50c8d7"];
  let cursor = 0;
  const segments = entries.map(([label, value], index) => {
    const start = cursor;
    cursor += (value / total) * 100;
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
            `<li><span style="background:${colors[index % colors.length]}"></span>${label}<strong>${value}</strong></li>`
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
          <div><strong>${record.name}</strong><span>${record.role}</span></div>
          <strong>${record[field]}${suffix}</strong>
        </li>
      `
    )
    .join("");
}

function renderAnalytics(data) {
  const playersById = new Map(
    data.players.map((player) => [player.player_id, player])
  );
  const performance = data.currentPerformance
    .map((stat) => ({ ...stat, ...playersById.get(stat.player_id) }))
    .filter(
      (player) =>
        player.name && (Number(player.matches) > 0 || Number(player.wickets) > 0)
    );

  analyticsElements.rosterCount.textContent = data.players.length.toLocaleString("en-IN");
  analyticsElements.performanceCount.textContent = performance.length.toLocaleString("en-IN");
  analyticsElements.averagePrice.textContent = currencyFormatter.format(
    average(data.players, "base_price")
  );
  analyticsElements.averageRuns.textContent = average(performance, "runs").toFixed(1);

  renderDonut(
    analyticsElements.roleChart,
    countBy(data.players, "role")
  );
  renderDonut(
    analyticsElements.nationalityChart,
    Object.fromEntries(
      Object.entries(countBy(data.players, "nationality"))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
    )
  );

  const priceBands = [
    ["Under ₹1 Cr", (player) => player.base_price < 10000000],
    ["₹1–2 Cr", (player) => player.base_price >= 10000000 && player.base_price < 20000000],
    ["₹2–3 Cr", (player) => player.base_price >= 20000000 && player.base_price < 30000000],
    ["₹3–5 Cr", (player) => player.base_price >= 30000000 && player.base_price < 50000000],
    ["₹5 Cr+", (player) => player.base_price >= 50000000]
  ].map(([label, predicate]) => [label, data.players.filter(predicate).length]);
  renderBarChart(analyticsElements.priceChart, priceBands);

  const topRuns = [...performance].sort((a, b) => b.runs - a.runs);
  const topWickets = [...performance].sort((a, b) => b.wickets - a.wickets);
  renderRankedList(analyticsElements.topRuns, topRuns, "runs", "");
  renderRankedList(analyticsElements.topWickets, topWickets, "wickets", "");

  const spendingByFranchise = data.completedTransfers.reduce((totals, transfer) => {
    totals[transfer.franchise_id] =
      (totals[transfer.franchise_id] || 0) + transfer.final_price;
    return totals;
  }, {});
  const franchisesById = new Map(
    data.franchises.map((franchise) => [franchise.franchise_id, franchise])
  );
  const spendingEntries = Object.entries(spendingByFranchise)
    .map(([id, amount]) => [franchisesById.get(id)?.short_name || id, amount])
    .sort((a, b) => b[1] - a[1]);
  renderBarChart(analyticsElements.spendingChart, spendingEntries, {
    format: (value) => currencyFormatter.format(value),
    color: "#4d96ff"
  });

  renderSelectedPlayerInsight(data, performance);
  analyticsElements.status.textContent =
    `Roster insights use all ${data.players.length} records; performance rankings use ${performance.length} players with IPL 2008-2024 data.`;
}

function renderSelectedPlayerInsight(data, performance) {
  const playerId = new URLSearchParams(window.location.search).get("player");
  if (!playerId) {
    analyticsElements.playerInsight.hidden = true;
    return;
  }

  const player = data.players.find((item) => item.player_id === playerId);
  const record = performance.find((item) => item.player_id === playerId);
  analyticsElements.playerInsight.hidden = false;

  if (!player) {
    analyticsElements.playerInsight.innerHTML =
      '<div class="empty-state">The requested player was not found.</div>';
    return;
  }

  const runRank =
    [...performance].sort((a, b) => b.runs - a.runs).findIndex(
      (item) => item.player_id === playerId
    ) + 1;
  const wicketRank =
    [...performance].sort((a, b) => b.wickets - a.wickets).findIndex(
      (item) => item.player_id === playerId
    ) + 1;

  analyticsElements.playerInsight.innerHTML = `
    <div class="selected-player-summary">
      <p class="eyebrow">Selected player</p>
      <h2>${player.name}</h2>
      <p>${player.role} &middot; ${player.nationality} &middot; ${player.age} years</p>
      <dl>
        <div><dt>Base price</dt><dd>${currencyFormatter.format(player.base_price)}</dd></div>
        <div><dt>Availability</dt><dd>${player.availability}</dd></div>
        <div><dt>Category</dt><dd>${player.capped ? "Capped" : "Uncapped"}</dd></div>
      </dl>
    </div>
    <div class="player-insight-metrics">
      <article><span>IPL runs</span><strong>${record?.runs ?? "N/A"}</strong></article>
      <article><span>Run rank</span><strong>${runRank > 0 ? `#${runRank}` : "N/A"}</strong></article>
      <article><span>IPL wickets</span><strong>${record?.wickets ?? "N/A"}</strong></article>
      <article><span>Wicket rank</span><strong>${wicketRank > 0 ? `#${wicketRank}` : "N/A"}</strong></article>
      <article><span>Strike rate</span><strong>${record?.strike_rate ?? "N/A"}</strong></article>
      <article><span>Economy</span><strong>${record?.economy ?? "N/A"}</strong></article>
    </div>
    <div class="player-insight-actions">
      <a href="player-details.html?id=${encodeURIComponent(player.player_id)}">View full player profile &rarr;</a>
      <a href="players.html">&larr; Back to player market</a>
    </div>
  `;
}

async function initialiseAnalytics() {
  try {
    const data = await loadAllData();
    renderAnalytics(data);
  } catch (error) {
    console.error(error);
    analyticsElements.status.textContent = "Analytics could not load.";
    analyticsElements.status.classList.add("status-error");
  }
}

initialiseAnalytics();

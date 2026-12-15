const detailElements = {
  status: document.querySelector("[data-profile-status]"),
  content: document.querySelector("[data-player-profile]")
};

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function formatValue(value, suffix = "") {
  return value === null || value === undefined ? "N/A" : `${value}${suffix}`;
}

function renderProfile(player, performance, reports) {
  const source =
    player.source === "iplt20-2027-auction"
      ? "Official IPL 2027 auction register"
      : "IPLScout prototype record";

  detailElements.content.innerHTML = `
    <header class="profile-header">
      <div>
        <p class="eyebrow">${source}</p>
        <h1>${player.name}</h1>
        <p>${player.nationality} &middot; ${player.role} &middot; ${player.age} years</p>
      </div>
      <div class="profile-actions">
        <span class="profile-status">${player.availability}</span>
        <a class="button button-secondary" href="analytics.html?player=${encodeURIComponent(player.player_id)}">View in analytics</a>
      </div>
    </header>

    <section class="profile-grid" aria-label="Player overview">
      <article class="profile-panel">
        <h2>Player information</h2>
        <dl class="profile-details">
          <div><dt>Player ID</dt><dd>${player.player_id}</dd></div>
          <div><dt>Role</dt><dd>${player.role}</dd></div>
          <div><dt>Nationality</dt><dd>${player.nationality}</dd></div>
          <div><dt>Age</dt><dd>${player.age}</dd></div>
          <div><dt>Base price</dt><dd>${formatCurrency(player.base_price)}</dd></div>
          <div><dt>Availability</dt><dd>${player.availability}</dd></div>
          <div><dt>Player category</dt><dd>${player.capped ? "Capped" : "Uncapped"}</dd></div>
          <div><dt>Auction lot</dt><dd>${formatValue(player.auction_lot)}</dd></div>
        </dl>
      </article>

      <article class="profile-panel">
        <h2>IPL 2008-2024 performance</h2>
        ${
          performance
            ? `
              <dl class="profile-details">
                <div><dt>Matches</dt><dd>${performance.matches}</dd></div>
                <div><dt>Runs</dt><dd>${performance.runs}</dd></div>
                <div><dt>Batting average</dt><dd>${formatValue(performance.batting_avg)}</dd></div>
                <div><dt>Strike rate</dt><dd>${formatValue(performance.strike_rate)}</dd></div>
                <div><dt>Wickets</dt><dd>${performance.wickets}</dd></div>
                <div><dt>Economy</dt><dd>${formatValue(performance.economy)}</dd></div>
                <div><dt>Recent form</dt><dd>${formatValue(performance.recent_form_index)}</dd></div>
              </dl>
            `
            : '<p class="profile-empty">No performance record is included for this player in the current prototype dataset.</p>'
        }
      </article>
    </section>

    <section class="profile-panel report-panel">
      <h2>Scouting reports</h2>
      ${
        reports.length
          ? `<div class="report-list">${reports
              .map(
                (report) =>
                  `<article><div><strong>${report.rating}/10</strong><span>${report.franchise_id}</span></div><p>${report.notes}</p></article>`
              )
              .join("")}</div>`
          : '<p class="profile-empty">No scouting reports have been recorded for this player.</p>'
      }
    </section>
  `;
}

async function initialiseProfile() {
  if (!detailElements.content) {
    return;
  }

  try {
    const data = await loadAllData();
    const playerId = new URLSearchParams(window.location.search).get("id");
    const player = data.players.find((item) => item.player_id === playerId);

    if (!player) {
      detailElements.status.textContent = "Player not found.";
      detailElements.status.classList.add("status-error");
      detailElements.content.innerHTML =
        '<div class="empty-state">The requested player is not present in the player dataset.</div>';
      return;
    }

    const performance = data.currentPerformance.find(
      (item) => item.player_id === player.player_id
    );
    const reports = data.scoutingReports.filter(
      (item) => item.player_id === player.player_id
    );

    renderProfile(player, performance, reports);
    detailElements.status.textContent = "Player profile loaded.";
  } catch (error) {
    console.error(error);
    detailElements.status.textContent = "The player profile could not load.";
    detailElements.status.classList.add("status-error");
  }
}

initialiseProfile();

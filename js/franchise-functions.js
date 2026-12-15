const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const franchiseElements = {
  grid: document.querySelector("[data-franchise-grid]"),
  profile: document.querySelector("[data-franchise-profile]"),
  status: document.querySelector("[data-franchise-status]")
};

function getFranchiseMetrics(franchise, transfers) {
  const franchiseTransfers = transfers.filter(
    (transfer) => transfer.franchise_id === franchise.franchise_id
  );

  return {
    acquired: franchiseTransfers.length,
    spending: franchiseTransfers.reduce(
      (total, transfer) => total + transfer.final_price,
      0
    )
  };
}

function renderFranchiseGrid(data) {
  franchiseElements.grid.innerHTML = data.franchises
    .map((franchise) => {
      const metrics = getFranchiseMetrics(franchise, data.completedTransfers);

      return `
        <article class="franchise-card">
          <div class="franchise-card-heading">
            <span class="franchise-monogram" style="--franchise-color: ${franchise.primary_color}">
              ${franchise.short_name}
            </span>
            <span>${franchise.franchise_id}</span>
          </div>
          <h2>${franchise.name}</h2>
          <dl>
            <div><dt>Remaining purse</dt><dd>${currencyFormatter.format(franchise.purse_budget)}</dd></div>
            <div><dt>Players acquired</dt><dd>${metrics.acquired}</dd></div>
            <div><dt>Recorded spending</dt><dd>${currencyFormatter.format(metrics.spending)}</dd></div>
          </dl>
          <a href="franchises.html?id=${encodeURIComponent(franchise.franchise_id)}">
            View franchise profile &rarr;
          </a>
        </article>
      `;
    })
    .join("");
}

function renderFranchiseProfile(data, franchiseId) {
  if (!franchiseId) {
    franchiseElements.profile.hidden = true;
    return;
  }

  const franchise = data.franchises.find(
    (item) => item.franchise_id === franchiseId
  );

  if (!franchise) {
    franchiseElements.profile.hidden = false;
    franchiseElements.profile.innerHTML =
      '<div class="empty-state">The requested franchise was not found.</div>';
    return;
  }

  const playersById = new Map(data.players.map((player) => [player.player_id, player]));
  const transfers = data.completedTransfers.filter(
    (transfer) => transfer.franchise_id === franchise.franchise_id
  );
  const metrics = getFranchiseMetrics(franchise, data.completedTransfers);

  franchiseElements.profile.hidden = false;
  franchiseElements.profile.innerHTML = `
    <div class="profile-heading">
      <div>
        <p class="eyebrow">Franchise profile</p>
        <h2>${franchise.name}</h2>
      </div>
      <span class="franchise-monogram franchise-monogram-large" style="--franchise-color: ${franchise.primary_color}">
        ${franchise.short_name}
      </span>
    </div>
    <div class="franchise-profile-grid">
      <article>
        <span>Remaining purse</span>
        <strong>${currencyFormatter.format(franchise.purse_budget)}</strong>
      </article>
      <article>
        <span>Players acquired</span>
        <strong>${metrics.acquired}</strong>
      </article>
      <article>
        <span>Recorded spending</span>
        <strong>${currencyFormatter.format(metrics.spending)}</strong>
      </article>
    </div>
    <h3>Acquired players</h3>
    ${
      transfers.length
        ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Player</th><th>Role</th><th>Final price</th></tr></thead><tbody>${transfers
            .map((transfer) => {
              const player = playersById.get(transfer.player_id);
              return `<tr><td>${player?.name || transfer.player_id}</td><td>${player?.role || "N/A"}</td><td>${currencyFormatter.format(transfer.final_price)}</td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : '<p class="profile-empty">No completed purchases are recorded for this franchise.</p>'
    }
  `;
}

async function initialiseFranchisePage() {
  try {
    const data = await loadAllData();
    renderFranchiseGrid(data);
    renderFranchiseProfile(
      data,
      new URLSearchParams(window.location.search).get("id")
    );
    franchiseElements.status.textContent = "Franchise records loaded.";
  } catch (error) {
    console.error(error);
    franchiseElements.status.textContent = "Franchise records could not load.";
    franchiseElements.status.classList.add("status-error");
  }
}

initialiseFranchisePage();

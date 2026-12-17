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

function renderFranchiseGrid(franchises) {
  franchiseElements.grid.innerHTML = franchises
    .map(
      (franchise) => `
        <article class="franchise-card">
          <div class="franchise-card-heading">
            <span class="franchise-monogram" style="--franchise-color: ${escapeHtml(franchise.primary_color)}">
              ${escapeHtml(franchise.short_name)}
            </span>
            <span>${escapeHtml(franchise.franchise_id)}</span>
          </div>
          <h2>${escapeHtml(franchise.name)}</h2>
          <dl>
            <div><dt>Remaining purse</dt><dd>${currencyFormatter.format(franchise.purse_budget)}</dd></div>
            <div><dt>Players acquired</dt><dd>${franchise.acquired_count}</dd></div>
            <div><dt>Recorded spending</dt><dd>${currencyFormatter.format(franchise.total_spending)}</dd></div>
          </dl>
          <a href="franchises.html?id=${encodeURIComponent(franchise.franchise_id)}">
            View franchise profile &rarr;
          </a>
        </article>
      `
    )
    .join("");
}

function renderFranchiseProfile(selectedProfile, notFound) {
  if (notFound) {
    franchiseElements.profile.hidden = false;
    franchiseElements.profile.innerHTML =
      '<div class="empty-state">The requested franchise was not found.</div>';
    return;
  }

  if (!selectedProfile) {
    franchiseElements.profile.hidden = true;
    return;
  }

  const { franchise, acquisitions } = selectedProfile;

  franchiseElements.profile.hidden = false;
  franchiseElements.profile.innerHTML = `
    <div class="profile-heading">
      <div>
        <p class="eyebrow">Franchise profile</p>
        <h2>${escapeHtml(franchise.name)}</h2>
      </div>
      <span class="franchise-monogram franchise-monogram-large" style="--franchise-color: ${escapeHtml(franchise.primary_color)}">
        ${escapeHtml(franchise.short_name)}
      </span>
    </div>
    <div class="franchise-profile-grid">
      <article>
        <span>Remaining purse</span>
        <strong>${currencyFormatter.format(franchise.purse_budget)}</strong>
      </article>
      <article>
        <span>Players acquired</span>
        <strong>${franchise.acquired_count}</strong>
      </article>
      <article>
        <span>Recorded spending</span>
        <strong>${currencyFormatter.format(franchise.total_spending)}</strong>
      </article>
    </div>
    <h3>Acquired players</h3>
    ${
      acquisitions.length
        ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Player</th><th>Role</th><th>Final price</th></tr></thead><tbody>${acquisitions
            .map(
              (deal) =>
                `<tr><td>${escapeHtml(deal.player_name)}</td><td>${escapeHtml(deal.player_role)}</td><td>${currencyFormatter.format(deal.final_price)}</td></tr>`
            )
            .join("")}</tbody></table></div>`
        : '<p class="profile-empty">No completed purchases are recorded for this franchise.</p>'
    }
  `;
}

async function initialiseFranchisePage() {
  try {
    const franchiseId = new URLSearchParams(window.location.search).get("id");
    const data = await apiGet("franchises.php", franchiseId ? { id: franchiseId } : {});
    renderFranchiseGrid(data.franchises);
    renderFranchiseProfile(data.selectedProfile, data.notFound);
    franchiseElements.status.textContent = "Franchise records loaded from MySQL.";
    franchiseElements.status.classList.remove("status-error");
  } catch (error) {
    console.error(error);
    franchiseElements.status.textContent = error.message || "Franchise records could not load.";
    franchiseElements.status.classList.add("status-error");
  }
}

initialiseFranchisePage();

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const auctionElements = {
  form: document.querySelector("[data-auction-form]"),
  franchiseSelect: document.querySelector("[data-franchise-select]"),
  playerSelect: document.querySelector("[data-player-select]"),
  bidAmount: document.querySelector("[data-bid-amount]"),
  basePrice: document.querySelector("[data-base-price]"),
  highestBid: document.querySelector("[data-highest-bid]"),
  remainingPurse: document.querySelector("[data-remaining-purse]"),
  status: document.querySelector("[data-auction-status]"),
  history: document.querySelector("[data-auction-history]"),
  completeList: document.querySelector("[data-complete-list]"),
  resetButton: document.querySelector("[data-reset-auction]")
};

let auctionState = null;

function setStatus(message, isError = false) {
  auctionElements.status.textContent = message;
  auctionElements.status.classList.toggle("status-error", isError);
}

function populateSelections(preserveSelection = true) {
  const previousFranchise = preserveSelection ? auctionElements.franchiseSelect.value : "";
  const previousPlayer = preserveSelection ? auctionElements.playerSelect.value : "";

  auctionElements.franchiseSelect.innerHTML = [
    '<option value="">Select franchise</option>',
    ...auctionState.franchises.map(
      (franchise) =>
        `<option value="${escapeHtml(franchise.franchise_id)}">${escapeHtml(franchise.name)}</option>`
    )
  ].join("");

  auctionElements.playerSelect.innerHTML = [
    '<option value="">Select player</option>',
    ...auctionState.availablePlayers.map(
      (player) =>
        `<option value="${escapeHtml(player.player_id)}">${escapeHtml(player.name)} - ${currencyFormatter.format(player.base_price)}</option>`
    )
  ].join("");

  if (previousFranchise) {
    auctionElements.franchiseSelect.value = previousFranchise;
  }
  if (previousPlayer) {
    auctionElements.playerSelect.value = previousPlayer;
  }
}

function updateSelectedPlayer() {
  const player = auctionState.availablePlayers.find(
    (item) => item.player_id === auctionElements.playerSelect.value
  );

  if (!player) {
    auctionElements.basePrice.textContent = "Select a player";
    auctionElements.highestBid.textContent = "No bid";
    auctionElements.bidAmount.min = "0";
    auctionElements.bidAmount.value = "";
    return;
  }

  const minimumBid = Math.max(
    player.base_price,
    player.highest_bid > 0 ? player.highest_bid + 1000000 : player.base_price
  );

  auctionElements.basePrice.textContent = currencyFormatter.format(player.base_price);
  auctionElements.highestBid.textContent =
    player.highest_bid > 0
      ? currencyFormatter.format(player.highest_bid)
      : "No bid";
  auctionElements.bidAmount.min = String(minimumBid);
  auctionElements.bidAmount.value = String(minimumBid);
}

function updateSelectedFranchise() {
  const franchise = auctionState.franchises.find(
    (item) => item.franchise_id === auctionElements.franchiseSelect.value
  );

  auctionElements.remainingPurse.textContent = franchise
    ? currencyFormatter.format(franchise.purse_budget)
    : "Select a franchise";
}

function renderHistory() {
  const history = auctionState.history;

  auctionElements.history.innerHTML = history.length
    ? history
        .map(
          (bid) => `
            <tr>
              <td>${escapeHtml(bid.player_name || bid.player_id)}</td>
              <td>${escapeHtml(bid.franchise_short_name || bid.franchise_id)}</td>
              <td>${currencyFormatter.format(bid.bid_amount)}</td>
              <td><span class="badge">${escapeHtml(bid.status)}</span></td>
            </tr>
          `
        )
        .join("")
    : '<tr><td colspan="4" class="empty-state">No auction bids have been recorded.</td></tr>';
}

function renderCompletableBids() {
  const candidates = auctionState.completableBids;

  auctionElements.completeList.innerHTML = candidates.length
    ? candidates
        .map(
          (bid) => `
            <li>
              <div>
                <strong>${escapeHtml(bid.player_name || bid.player_id)}</strong>
                <span>${escapeHtml(bid.franchise_name || bid.franchise_id)} &middot; ${currencyFormatter.format(bid.bid_amount)}</span>
              </div>
              <button type="button" data-complete-bid="${escapeHtml(bid.bid_id)}">Complete purchase</button>
            </li>
          `
        )
        .join("")
    : '<li class="empty-state">No pending highest bids are available.</li>';
}

function renderAll(preserveSelection = true) {
  populateSelections(preserveSelection);
  renderHistory();
  renderCompletableBids();
  updateSelectedPlayer();
  updateSelectedFranchise();
}

async function submitBid(event) {
  event.preventDefault();

  const franchiseId = auctionElements.franchiseSelect.value;
  const playerId = auctionElements.playerSelect.value;
  const bidAmount = Number(auctionElements.bidAmount.value);
  const franchise = auctionState.franchises.find(
    (item) => item.franchise_id === franchiseId
  );
  const player = auctionState.availablePlayers.find(
    (item) => item.player_id === playerId
  );

  if (!franchise || !player) {
    setStatus("Select both a franchise and player.", true);
    return;
  }

  const minimumBid = Math.max(
    player.base_price,
    player.highest_bid > 0 ? player.highest_bid + 1000000 : player.base_price
  );

  if (bidAmount < minimumBid) {
    setStatus(`Bid must be at least ${currencyFormatter.format(minimumBid)}.`, true);
    return;
  }

  if (bidAmount > franchise.purse_budget) {
    setStatus(`${franchise.short_name} does not have enough remaining purse.`, true);
    return;
  }

  try {
    const response = await apiPost("auction.php", {
      action: "bid",
      franchise_id: franchiseId,
      player_id: playerId,
      bid_amount: bidAmount
    });
    auctionState = response;
    renderAll(true);
    setStatus(response.message || `Bid recorded for ${player.name}.`);
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Unable to record bid.", true);
  }
}

async function completePurchase(bidId) {
  try {
    const response = await apiPost("auction.php", {
      action: "complete",
      bid_id: bidId
    });
    auctionState = response;
    renderAll(true);
    setStatus(response.message || "Purchase completed in MySQL.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Unable to complete purchase.", true);
  }
}

async function resetAuction() {
  const confirmed = window.confirm(
    "Reset the simulated auction? This will remove all simulated bids and completed purchases from MySQL and restore original purses."
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await apiPost("auction.php", { action: "reset" });
    auctionState = response;
    auctionElements.form.reset();
    renderAll(false);
    setStatus(response.message || "Auction reset. Original purses and auction records restored.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Unable to reset auction.", true);
  }
}

async function initialiseAuctionPage() {
  try {
    auctionState = await apiGet("auction.php");
    renderAll(false);

    auctionElements.playerSelect.addEventListener("change", updateSelectedPlayer);
    auctionElements.franchiseSelect.addEventListener("change", updateSelectedFranchise);
    auctionElements.form.addEventListener("submit", submitBid);
    auctionElements.completeList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-complete-bid]");
      if (button) {
        completePurchase(button.dataset.completeBid);
      }
    });
    auctionElements.resetButton.addEventListener("click", resetAuction);

    setStatus("Auction state is persisted live in MySQL.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "The auction room could not load.", true);
  }
}

initialiseAuctionPage();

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

let auctionData;

function getSavedState() {
  try {
    return JSON.parse(window.localStorage.getItem("iplscout-auction-state")) || {
      bids: [],
      transfers: [],
      bidStatuses: {}
    };
  } catch (error) {
    console.error("Unable to parse the saved auction state.", error);
    return { bids: [], transfers: [], bidStatuses: {} };
  }
}

function saveState(state) {
  window.localStorage.setItem("iplscout-auction-state", JSON.stringify(state));
}

function getFranchiseSpending(franchiseId, transfers) {
  return transfers
    .filter((transfer) => transfer.franchise_id === franchiseId)
    .reduce((total, transfer) => total + transfer.final_price, 0);
}

function getRemainingPurse(franchise, transfers) {
  return franchise.purse_budget - getFranchiseSpending(franchise.franchise_id, transfers);
}

function getHighestBid(playerId, bids) {
  const playerBids = bids.filter((bid) => bid.player_id === playerId);
  return playerBids.reduce(
    (highest, bid) => (bid.bid_amount > highest.bid_amount ? bid : highest),
    { bid_amount: 0 }
  );
}

function populateSelections() {
  const completedPlayerIds = new Set(
    auctionData.completedTransfers.map((transfer) => transfer.player_id)
  );

  auctionElements.franchiseSelect.innerHTML = [
    '<option value="">Select franchise</option>',
    ...auctionData.franchises.map(
      (franchise) =>
        `<option value="${franchise.franchise_id}">${franchise.name}</option>`
    )
  ].join("");

  auctionElements.playerSelect.innerHTML = [
    '<option value="">Select player</option>',
    ...auctionData.players
      .filter(
        (player) =>
          player.availability === "Available" &&
          !completedPlayerIds.has(player.player_id)
      )
      .sort((a, b) => b.base_price - a.base_price)
      .map(
        (player) =>
          `<option value="${player.player_id}">${player.name} - ${currencyFormatter.format(player.base_price)}</option>`
      )
  ].join("");
}

function updateSelectedPlayer() {
  const player = auctionData.players.find(
    (item) => item.player_id === auctionElements.playerSelect.value
  );

  if (!player) {
    auctionElements.basePrice.textContent = "Select a player";
    auctionElements.highestBid.textContent = "No bid";
    auctionElements.bidAmount.min = "0";
    return;
  }

  const highest = getHighestBid(player.player_id, auctionData.auctionBids);
  const minimumBid = Math.max(player.base_price, highest.bid_amount + 1000000);

  auctionElements.basePrice.textContent = currencyFormatter.format(player.base_price);
  auctionElements.highestBid.textContent =
    highest.bid_amount > 0
      ? currencyFormatter.format(highest.bid_amount)
      : "No bid";
  auctionElements.bidAmount.min = String(minimumBid);
  auctionElements.bidAmount.value = String(minimumBid);
}

function updateSelectedFranchise() {
  const franchise = auctionData.franchises.find(
    (item) => item.franchise_id === auctionElements.franchiseSelect.value
  );

  auctionElements.remainingPurse.textContent = franchise
    ? currencyFormatter.format(
        getRemainingPurse(franchise, auctionData.completedTransfers)
      )
    : "Select a franchise";
}

function renderHistory() {
  const playersById = new Map(
    auctionData.players.map((player) => [player.player_id, player])
  );
  const franchisesById = new Map(
    auctionData.franchises.map((franchise) => [
      franchise.franchise_id,
      franchise
    ])
  );
  const state = getSavedState();

  const history = [...auctionData.auctionBids].sort((a, b) =>
    (b.bid_date || "").localeCompare(a.bid_date || "")
  );

  auctionElements.history.innerHTML = history.length
    ? history
        .map((bid) => {
          const player = playersById.get(bid.player_id);
          const franchise = franchisesById.get(bid.franchise_id);
          const status = state.bidStatuses[bid.bid_id] || bid.status;

          return `
            <tr>
              <td>${player?.name || bid.player_id}</td>
              <td>${franchise?.short_name || bid.franchise_id}</td>
              <td>${currencyFormatter.format(bid.bid_amount)}</td>
              <td><span class="badge">${status}</span></td>
            </tr>
          `;
        })
        .join("")
    : '<tr><td colspan="4" class="empty-state">No auction bids have been recorded.</td></tr>';
}

function renderCompletableBids() {
  const playersById = new Map(
    auctionData.players.map((player) => [player.player_id, player])
  );
  const franchisesById = new Map(
    auctionData.franchises.map((franchise) => [
      franchise.franchise_id,
      franchise
    ])
  );
  const completedPlayerIds = new Set(
    auctionData.completedTransfers.map((transfer) => transfer.player_id)
  );
  const state = getSavedState();
  const candidates = auctionData.auctionBids
    .filter((bid) => {
      const status = state.bidStatuses[bid.bid_id] || bid.status;
      return status !== "Completed" && !completedPlayerIds.has(bid.player_id);
    })
    .filter(
      (bid) =>
        getHighestBid(bid.player_id, auctionData.auctionBids).bid_id === bid.bid_id
    );

  auctionElements.completeList.innerHTML = candidates.length
    ? candidates
        .map((bid) => {
          const player = playersById.get(bid.player_id);
          const franchise = franchisesById.get(bid.franchise_id);
          return `
            <li>
              <div>
                <strong>${player?.name || bid.player_id}</strong>
                <span>${franchise?.name || bid.franchise_id} &middot; ${currencyFormatter.format(bid.bid_amount)}</span>
              </div>
              <button type="button" data-complete-bid="${bid.bid_id}">Complete purchase</button>
            </li>
          `;
        })
        .join("")
    : '<li class="empty-state">No pending highest bids are available.</li>';
}

function submitBid(event) {
  event.preventDefault();

  const franchiseId = auctionElements.franchiseSelect.value;
  const playerId = auctionElements.playerSelect.value;
  const bidAmount = Number(auctionElements.bidAmount.value);
  const franchise = auctionData.franchises.find(
    (item) => item.franchise_id === franchiseId
  );
  const player = auctionData.players.find((item) => item.player_id === playerId);

  if (!franchise || !player) {
    auctionElements.status.textContent = "Select both a franchise and player.";
    auctionElements.status.classList.add("status-error");
    return;
  }

  const highest = getHighestBid(playerId, auctionData.auctionBids);
  const remainingPurse = getRemainingPurse(
    franchise,
    auctionData.completedTransfers
  );
  const minimumBid = Math.max(player.base_price, highest.bid_amount + 1000000);

  if (bidAmount < minimumBid) {
    auctionElements.status.textContent =
      `Bid must be at least ${currencyFormatter.format(minimumBid)}.`;
    auctionElements.status.classList.add("status-error");
    return;
  }

  if (bidAmount > remainingPurse) {
    auctionElements.status.textContent =
      `${franchise.short_name} does not have enough remaining purse.`;
    auctionElements.status.classList.add("status-error");
    return;
  }

  const state = getSavedState();
  const bid = {
    bid_id: `BID-${Date.now()}`,
    player_id: playerId,
    franchise_id: franchiseId,
    bid_amount: bidAmount,
    status: "Pending",
    bid_date: new Date().toISOString().slice(0, 10)
  };

  state.bids.push(bid);
  saveState(state);
  auctionData.auctionBids.push(bid);
  renderHistory();
  renderCompletableBids();
  updateSelectedPlayer();
  auctionElements.status.textContent =
    `Bid of ${currencyFormatter.format(bidAmount)} recorded for ${player.name}.`;
  auctionElements.status.classList.remove("status-error");
}

function completePurchase(bidId) {
  const bid = auctionData.auctionBids.find((item) => item.bid_id === bidId);

  if (!bid) {
    return;
  }

  const franchise = auctionData.franchises.find(
    (item) => item.franchise_id === bid.franchise_id
  );
  const remainingPurse = getRemainingPurse(
    franchise,
    auctionData.completedTransfers
  );

  if (bid.bid_amount > remainingPurse) {
    auctionElements.status.textContent =
      "This purchase exceeds the franchise's remaining purse.";
    auctionElements.status.classList.add("status-error");
    return;
  }

  const state = getSavedState();
  const transfer = {
    deal_id: `DL-${Date.now()}`,
    player_id: bid.player_id,
    franchise_id: bid.franchise_id,
    final_price: bid.bid_amount
  };

  state.transfers.push(transfer);
  state.bidStatuses[bid.bid_id] = "Completed";
  saveState(state);
  auctionData.completedTransfers.push(transfer);
  renderHistory();
  renderCompletableBids();
  updateSelectedFranchise();
  auctionElements.status.textContent =
    `Purchase completed for ${currencyFormatter.format(bid.bid_amount)}.`;
  auctionElements.status.classList.remove("status-error");
}

function resetAuction() {
  const confirmed = window.confirm(
    "Reset the simulated auction? This will remove all bids and completed purchases created during this session."
  );

  if (!confirmed) {
    return;
  }

  window.localStorage.removeItem("iplscout-auction-state");
  auctionData.auctionBids = auctionData.auctionBids.filter(
    (bid) => !bid.bid_id.startsWith("BID-")
  );
  auctionData.completedTransfers = auctionData.completedTransfers.filter(
    (transfer) => !transfer.deal_id.startsWith("DL-")
  );

  auctionElements.form.reset();
  populateSelections();
  renderHistory();
  renderCompletableBids();
  updateSelectedPlayer();
  updateSelectedFranchise();
  auctionElements.status.textContent =
    "Auction reset. Original purses and auction records restored.";
  auctionElements.status.classList.remove("status-error");
}

async function initialiseAuctionPage() {
  try {
    auctionData = await loadAllData();
    populateSelections();
    renderHistory();
    renderCompletableBids();

    auctionElements.playerSelect.addEventListener("change", updateSelectedPlayer);
    auctionElements.franchiseSelect.addEventListener(
      "change",
      updateSelectedFranchise
    );
    auctionElements.form.addEventListener("submit", submitBid);
    auctionElements.completeList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-complete-bid]");

      if (button) {
        completePurchase(button.dataset.completeBid);
      }
    });
    auctionElements.resetButton.addEventListener("click", resetAuction);

    auctionElements.status.textContent =
      "Auction state is saved locally in this browser.";
  } catch (error) {
    console.error(error);
    auctionElements.status.textContent = "The auction room could not load.";
    auctionElements.status.classList.add("status-error");
  }
}

initialiseAuctionPage();

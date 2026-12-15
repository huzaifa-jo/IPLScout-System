const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const scoutingElements = {
  form: document.querySelector("[data-shortlist-form]"),
  shortlistSelect: document.querySelector("[data-shortlist-select]"),
  playerSelect: document.querySelector("[data-shortlist-player]"),
  status: document.querySelector("[data-scouting-status]"),
  list: document.querySelector("[data-shortlist-table]"),
  reportForm: document.querySelector("[data-report-form]"),
  reportPlayer: document.querySelector("[data-report-player]"),
  reportFranchise: document.querySelector("[data-report-franchise]"),
  createFranchise: document.querySelector("[data-create-franchise]"),
  reportTable: document.querySelector("[data-report-table]")
};

let scoutingData;

function getState() {
  try {
    return JSON.parse(window.localStorage.getItem("iplscout-scouting-state")) || {
      shortlists: [],
      shortlistPlayers: [],
      reports: []
    };
  } catch (error) {
    console.error("Unable to read saved scouting state.", error);
    return { shortlists: [], shortlistPlayers: [], reports: [] };
  }
}

function saveState(state) {
  window.localStorage.setItem("iplscout-scouting-state", JSON.stringify(state));
}

function getShortlists() {
  const state = getState();
  return [...scoutingData.shortlists, ...state.shortlists];
}

function getShortlistPlayers() {
  const state = getState();
  return [...scoutingData.shortlistPlayers, ...state.shortlistPlayers];
}

function getReports() {
  const state = getState();
  return [...scoutingData.scoutingReports, ...state.reports];
}

function populateSelections() {
  const shortlists = getShortlists();
  const playerOptions = [...scoutingData.players]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(
      (player) =>
        `<option value="${player.player_id}">${player.name} - ${player.role}</option>`
    );

  scoutingElements.shortlistSelect.innerHTML = [
    '<option value="">Select shortlist</option>',
    ...shortlists.map(
      (list) => `<option value="${list.shortlist_id}">${list.list_name}</option>`
    )
  ].join("");
  scoutingElements.playerSelect.innerHTML =
    '<option value="">Select player</option>' + playerOptions.join("");
  scoutingElements.reportPlayer.innerHTML =
    '<option value="">Select player</option>' + playerOptions.join("");
  const franchiseOptions = [
    '<option value="">Select franchise</option>',
    ...scoutingData.franchises.map(
      (franchise) =>
        `<option value="${franchise.franchise_id}">${franchise.name}</option>`
    )
  ];
  scoutingElements.reportFranchise.innerHTML = franchiseOptions.join("");
  scoutingElements.createFranchise.innerHTML = franchiseOptions.join("");
}

function renderShortlists() {
  const shortlists = getShortlists();
  const shortlistPlayers = getShortlistPlayers();
  const playersById = new Map(
    scoutingData.players.map((player) => [player.player_id, player])
  );
  const franchisesById = new Map(
    scoutingData.franchises.map((franchise) => [
      franchise.franchise_id,
      franchise
    ])
  );

  scoutingElements.list.innerHTML = shortlists
    .map((shortlist) => {
      const members = shortlistPlayers.filter(
        (item) => item.shortlist_id === shortlist.shortlist_id
      );
      const franchise = franchisesById.get(shortlist.franchise_id);

      const playerNames = members.length
        ? members
            .map((item) => {
              const player = playersById.get(item.player_id);
              return `
                <span class="shortlist-player">
                  ${player?.name || item.player_id}
                  <button type="button" data-remove-player="${shortlist.shortlist_id}:${item.player_id}" aria-label="Remove ${player?.name || "player"}">x</button>
                </span>
              `;
            })
            .join("")
        : '<span class="profile-empty">No players added</span>';
      const compareLink =
        members.length > 1
          ? `<a href="comparison.html?players=${members
              .map((item) => item.player_id)
              .join(",")}">Compare</a>`
          : '<span class="table-muted">Add 2+ players</span>';

      return `
        <tr>
          <td><strong>${shortlist.list_name}</strong></td>
          <td>${franchise?.name || shortlist.franchise_id}</td>
          <td><div class="shortlist-player-list">${playerNames}</div></td>
          <td>${members.length}</td>
          <td>${compareLink}</td>
        </tr>
      `;
    })
    .join("");
}

function renderReports() {
  const reports = getReports();
  const playersById = new Map(
    scoutingData.players.map((player) => [player.player_id, player])
  );

  scoutingElements.reportTable.innerHTML = reports.length
    ? [...reports]
        .sort((a, b) => b.rating - a.rating)
        .map((report) => {
          const player = playersById.get(report.player_id);
          return `
            <tr>
              <td>${player?.name || report.player_id}</td>
              <td>${report.franchise_id}</td>
              <td><span class="rating-score">${report.rating}/10</span></td>
              <td>${report.notes}</td>
            </tr>
          `;
        })
        .join("")
    : '<tr><td colspan="4" class="empty-state">No scouting reports have been recorded.</td></tr>';
}

function createShortlist(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = formData.get("name")?.toString().trim();
  const franchiseId = formData.get("franchise")?.toString();

  if (!name || !franchiseId) {
    scoutingElements.status.textContent = "Enter a shortlist name and franchise.";
    scoutingElements.status.classList.add("status-error");
    return;
  }

  const state = getState();
  const shortlist = {
    shortlist_id: `SL-${Date.now()}`,
    franchise_id: franchiseId,
    list_name: name
  };
  state.shortlists.push(shortlist);
  saveState(state);
  event.currentTarget.reset();
  populateSelections();
  renderShortlists();
  scoutingElements.status.textContent = `"${name}" was created.`;
  scoutingElements.status.classList.remove("status-error");
}

function addPlayer(event) {
  event.preventDefault();
  const shortlistId = scoutingElements.shortlistSelect.value;
  const playerId = scoutingElements.playerSelect.value;

  if (!shortlistId || !playerId) {
    scoutingElements.status.textContent = "Select both a shortlist and player.";
    scoutingElements.status.classList.add("status-error");
    return;
  }

  const members = getShortlistPlayers();
  if (
    members.some(
      (item) =>
        item.shortlist_id === shortlistId && item.player_id === playerId
    )
  ) {
    scoutingElements.status.textContent = "This player is already on the shortlist.";
    scoutingElements.status.classList.add("status-error");
    return;
  }

  const state = getState();
  state.shortlistPlayers.push({ shortlist_id: shortlistId, player_id: playerId });
  saveState(state);
  renderShortlists();
  scoutingElements.status.textContent = "Player added to the shortlist.";
  scoutingElements.status.classList.remove("status-error");
}

function removePlayer(key) {
  const [shortlistId, playerId] = key.split(":");
  const state = getState();
  state.shortlistPlayers = state.shortlistPlayers.filter(
    (item) =>
      !(item.shortlist_id === shortlistId && item.player_id === playerId)
  );

  const baseMembers = scoutingData.shortlistPlayers.filter(
    (item) =>
      !(item.shortlist_id === shortlistId && item.player_id === playerId)
  );
  if (baseMembers.length !== scoutingData.shortlistPlayers.length) {
    scoutingElements.status.textContent =
      "The sample shortlist is read-only. Create a shortlist to manage its players.";
    scoutingElements.status.classList.add("status-error");
    return;
  }

  saveState(state);
  renderShortlists();
  scoutingElements.status.textContent = "Player removed from the shortlist.";
  scoutingElements.status.classList.remove("status-error");
}

function saveReport(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const playerId = formData.get("player")?.toString();
  const franchiseId = formData.get("franchise")?.toString();
  const rating = Number(formData.get("rating"));
  const notes = formData.get("notes")?.toString().trim();

  if (!playerId || !franchiseId || !notes || rating < 1 || rating > 10) {
    scoutingElements.status.textContent =
      "Complete every report field with a rating from 1 to 10.";
    scoutingElements.status.classList.add("status-error");
    return;
  }

  const state = getState();
  state.reports.push({
    report_id: `RP-${Date.now()}`,
    player_id: playerId,
    franchise_id: franchiseId,
    rating,
    notes
  });
  saveState(state);
  event.currentTarget.reset();
  renderReports();
  scoutingElements.status.textContent = "Scouting report saved.";
  scoutingElements.status.classList.remove("status-error");
}

async function initialiseScouting() {
  try {
    scoutingData = await loadAllData();
    populateSelections();
    renderShortlists();
    renderReports();

    document
      .querySelector("[data-create-shortlist]")
      .addEventListener("submit", createShortlist);
    document
      .querySelector("[data-add-player]")
      .addEventListener("submit", addPlayer);
    scoutingElements.list.addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove-player]");
      if (button) {
        removePlayer(button.dataset.removePlayer);
      }
    });
    scoutingElements.reportForm.addEventListener("submit", saveReport);
    scoutingElements.status.textContent = "Scouting workspace ready.";
  } catch (error) {
    console.error(error);
    scoutingElements.status.textContent = "Scouting data could not load.";
    scoutingElements.status.classList.add("status-error");
  }
}

initialiseScouting();

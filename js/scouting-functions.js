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

let scoutingState = null;

function setStatus(message, isError = false) {
  scoutingElements.status.textContent = message;
  scoutingElements.status.classList.toggle("status-error", isError);
}

function populateSelections(preserveDropdowns = true) {
  const previousShortlist = preserveDropdowns ? scoutingElements.shortlistSelect.value : "";
  const playerOptions = scoutingState.players
    .map(
      (player) =>
        `<option value="${escapeHtml(player.player_id)}">${escapeHtml(player.name)} - ${escapeHtml(player.role)}</option>`
    )
    .join("");

  scoutingElements.shortlistSelect.innerHTML = [
    '<option value="">Select shortlist</option>',
    ...scoutingState.shortlists.map(
      (list) => `<option value="${escapeHtml(list.shortlist_id)}">${escapeHtml(list.list_name)}</option>`
    )
  ].join("");

  if (previousShortlist) {
    scoutingElements.shortlistSelect.value = previousShortlist;
  }

  scoutingElements.playerSelect.innerHTML = '<option value="">Select player</option>' + playerOptions;
  scoutingElements.reportPlayer.innerHTML = '<option value="">Select player</option>' + playerOptions;

  const franchiseOptions = [
    '<option value="">Select franchise</option>',
    ...scoutingState.franchises.map(
      (franchise) =>
        `<option value="${escapeHtml(franchise.franchise_id)}">${escapeHtml(franchise.name)}</option>`
    )
  ].join("");

  scoutingElements.reportFranchise.innerHTML = franchiseOptions;
  scoutingElements.createFranchise.innerHTML = franchiseOptions;
}

function renderShortlists() {
  const { shortlists, shortlistPlayers } = scoutingState;

  scoutingElements.list.innerHTML = shortlists.length
    ? shortlists
        .map((shortlist) => {
          const members = shortlistPlayers.filter(
            (item) => item.shortlist_id === shortlist.shortlist_id
          );

          const playerNames = members.length
            ? members
                .map(
                  (item) => `
                    <span class="shortlist-player">
                      ${escapeHtml(item.player_name || item.player_id)}
                      <button
                        type="button"
                        data-remove-player="${escapeHtml(shortlist.shortlist_id)}:${escapeHtml(item.player_id)}"
                        aria-label="Remove ${escapeHtml(item.player_name || "player")}"
                      >x</button>
                    </span>
                  `
                )
                .join("")
            : '<span class="profile-empty">No players added</span>';

          const compareLink =
            members.length > 1
              ? `<a href="comparison.html?players=${members
                  .map((item) => encodeURIComponent(item.player_id))
                  .join(",")}">Compare</a>`
              : '<span class="table-muted">Add 2+ players</span>';

          return `
            <tr>
              <td><strong>${escapeHtml(shortlist.list_name)}</strong></td>
              <td>${escapeHtml(shortlist.franchise_name || shortlist.franchise_id)}</td>
              <td><div class="shortlist-player-list">${playerNames}</div></td>
              <td>${members.length}</td>
              <td>${compareLink}</td>
            </tr>
          `;
        })
        .join("")
    : '<tr><td colspan="5" class="empty-state">No scouting lists created.</td></tr>';
}

function renderReports() {
  const { reports } = scoutingState;

  scoutingElements.reportTable.innerHTML = reports.length
    ? reports
        .map(
          (report) => `
            <tr>
              <td>${escapeHtml(report.player_name || report.player_id)}</td>
              <td>${escapeHtml(report.franchise_short_name || report.franchise_id)}</td>
              <td><span class="rating-score">${report.rating}/10</span></td>
              <td>${escapeHtml(report.notes)}</td>
            </tr>
          `
        )
        .join("")
    : '<tr><td colspan="4" class="empty-state">No scouting reports have been recorded.</td></tr>';
}

async function createShortlist(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const name = formData.get("name")?.toString().trim();
  const franchiseId = formData.get("franchise")?.toString();

  if (!name || !franchiseId) {
    setStatus("Enter a shortlist name and franchise.", true);
    return;
  }

  try {
    const response = await apiPost("scouting.php", {
      action: "create_shortlist",
      name,
      franchise_id: franchiseId
    });
    scoutingState = response;
    form.reset();
    populateSelections(false);
    renderShortlists();
    setStatus(response.message || `"${name}" was created.`);
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Could not create shortlist.", true);
  }
}

async function addPlayer(event) {
  event.preventDefault();
  const shortlistId = scoutingElements.shortlistSelect.value;
  const playerId = scoutingElements.playerSelect.value;

  if (!shortlistId || !playerId) {
    setStatus("Select both a shortlist and player.", true);
    return;
  }

  try {
    const response = await apiPost("scouting.php", {
      action: "add_player",
      shortlist_id: shortlistId,
      player_id: playerId
    });
    scoutingState = response;
    renderShortlists();
    setStatus(response.message || "Player added to the shortlist.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Could not add player to shortlist.", true);
  }
}

async function removePlayer(key) {
  const [shortlistId, playerId] = key.split(":");

  try {
    const response = await apiDelete("scouting.php", {
      shortlist_id: shortlistId,
      player_id: playerId
    });
    scoutingState = response;
    renderShortlists();
    setStatus(response.message || "Player removed from the shortlist.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Could not remove player from shortlist.", true);
  }
}

async function saveReport(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const playerId = formData.get("player")?.toString();
  const franchiseId = formData.get("franchise")?.toString();
  const rating = Number(formData.get("rating"));
  const notes = formData.get("notes")?.toString().trim();

  if (!playerId || !franchiseId || !notes || rating < 1 || rating > 10) {
    setStatus("Complete every report field with a rating from 1 to 10.", true);
    return;
  }

  try {
    const response = await apiPost("scouting.php", {
      action: "save_report",
      player_id: playerId,
      franchise_id: franchiseId,
      rating,
      notes
    });
    scoutingState = response;
    form.reset();
    renderReports();
    setStatus(response.message || "Scouting report saved.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Could not save scouting report.", true);
  }
}

async function initialiseScouting() {
  try {
    scoutingState = await apiGet("scouting.php");
    populateSelections(false);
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
    setStatus("Scouting workspace synced with MySQL.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Scouting data could not load.", true);
  }
}

initialiseScouting();

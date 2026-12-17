<?php
/**
 * Scouting API endpoint:
 * - GET                     : Shortlists, shortlist members, scouting reports, plus player/franchise dropdown options
 * - POST (create_shortlist) : Create a franchise shortlist (INSERT)
 * - POST (add_player)       : Add a player to a shortlist via M:N junction (INSERT)
 * - POST (save_report)      : Submit a coach/scout evaluation report (INSERT)
 * - DELETE                  : Remove a player from a non-seeded shortlist (DELETE)
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

function buildScoutingState(mysqli $conn): array
{
    $shortlistsRes = $conn->query("
        SELECT
            s.shortlist_id,
            s.franchise_id,
            s.list_name,
            s.is_seeded,
            f.name AS franchise_name,
            f.short_name AS franchise_short_name
        FROM shortlists s
        INNER JOIN franchises f ON s.franchise_id = f.franchise_id
        ORDER BY s.created_at ASC, s.shortlist_id ASC
    ");
    $shortlists = [];
    while ($row = $shortlistsRes->fetch_assoc()) {
        $row['is_seeded'] = (int) $row['is_seeded'] === 1;
        $shortlists[] = $row;
    }

    $membersRes = $conn->query("
        SELECT
            sp.shortlist_id,
            sp.player_id,
            p.name AS player_name,
            p.role AS player_role
        FROM shortlist_players sp
        INNER JOIN players p ON sp.player_id = p.player_id
        ORDER BY sp.added_at ASC, p.name ASC
    ");
    $shortlistPlayers = [];
    while ($row = $membersRes->fetch_assoc()) {
        $shortlistPlayers[] = $row;
    }

    $reportsRes = $conn->query("
        SELECT
            sr.report_id,
            sr.player_id,
            sr.franchise_id,
            sr.rating,
            sr.notes,
            sr.created_at,
            p.name AS player_name,
            f.name AS franchise_name,
            f.short_name AS franchise_short_name
        FROM scouting_reports sr
        INNER JOIN players p ON sr.player_id = p.player_id
        INNER JOIN franchises f ON sr.franchise_id = f.franchise_id
        ORDER BY sr.rating DESC, sr.created_at DESC
    ");
    $reports = [];
    while ($row = $reportsRes->fetch_assoc()) {
        $row['rating'] = (float) $row['rating'];
        $reports[] = $row;
    }

    $playersRes = $conn->query('SELECT player_id, name, role FROM players ORDER BY name ASC');
    $players = [];
    while ($row = $playersRes->fetch_assoc()) {
        $players[] = $row;
    }

    $franchisesRes = $conn->query('SELECT franchise_id, name, short_name FROM franchises ORDER BY franchise_id ASC');
    $franchises = [];
    while ($row = $franchisesRes->fetch_assoc()) {
        $franchises[] = $row;
    }

    return [
        'shortlists' => $shortlists,
        'shortlistPlayers' => $shortlistPlayers,
        'reports' => $reports,
        'players' => $players,
        'franchises' => $franchises,
    ];
}

$method = $_SERVER['REQUEST_METHOD'];
$conn = getDbConnection();

try {
    if ($method === 'GET') {
        sendJson(buildScoutingState($conn));
    }

    if ($method === 'DELETE') {
        $body = readJsonBody();
        $shortlistId = trim((string) ($_GET['shortlist_id'] ?? $body['shortlist_id'] ?? ''));
        $playerId = trim((string) ($_GET['player_id'] ?? $body['player_id'] ?? ''));

        if ($shortlistId === '' || $playerId === '') {
            sendError('Both shortlist_id and player_id are required.', 400);
        }

        $chkStmt = $conn->prepare('SELECT is_seeded FROM shortlists WHERE shortlist_id = ?');
        $chkStmt->bind_param('s', $shortlistId);
        $chkStmt->execute();
        $listRow = $chkStmt->get_result()->fetch_assoc();
        $chkStmt->close();

        if (!$listRow) {
            sendError('Shortlist not found.', 404);
        }

        if ((int) $listRow['is_seeded'] === 1) {
            sendError('The sample shortlist is read-only. Create a shortlist to manage its players.', 403);
        }

        $delStmt = $conn->prepare('DELETE FROM shortlist_players WHERE shortlist_id = ? AND player_id = ?');
        $delStmt->bind_param('ss', $shortlistId, $playerId);
        $delStmt->execute();
        $deleted = $delStmt->affected_rows;
        $delStmt->close();

        if ($deleted === 0) {
            sendError('Player was not found on this shortlist.', 404);
        }

        $state = buildScoutingState($conn);
        $state['message'] = 'Player removed from the shortlist.';
        sendJson($state);
    }

    if ($method !== 'POST') {
        sendError('Method not allowed.', 405);
    }

    $body = readJsonBody();
    $action = trim((string) ($body['action'] ?? ''));

    if ($action === 'create_shortlist') {
        $name = trim((string) ($body['name'] ?? ''));
        $franchiseId = trim((string) ($body['franchise_id'] ?? ''));

        if ($name === '' || $franchiseId === '') {
            sendError('Enter a shortlist name and franchise.', 400);
        }

        $dupStmt = $conn->prepare('SELECT shortlist_id FROM shortlists WHERE franchise_id = ? AND list_name = ? LIMIT 1');
        $dupStmt->bind_param('ss', $franchiseId, $name);
        $dupStmt->execute();
        $exists = $dupStmt->get_result()->fetch_assoc();
        $dupStmt->close();

        if ($exists) {
            sendError('A shortlist with this name already exists for the selected franchise.', 409);
        }

        $shortlistId = 'SL-' . (int) round(microtime(true) * 1000);
        $insStmt = $conn->prepare('
            INSERT INTO shortlists (shortlist_id, franchise_id, list_name, is_seeded)
            VALUES (?, ?, ?, 0)
        ');
        $insStmt->bind_param('sss', $shortlistId, $franchiseId, $name);
        $insStmt->execute();
        $insStmt->close();

        $state = buildScoutingState($conn);
        $state['message'] = '"' . $name . '" was created.';
        sendJson($state, 201);
    }

    if ($action === 'add_player') {
        $shortlistId = trim((string) ($body['shortlist_id'] ?? ''));
        $playerId = trim((string) ($body['player_id'] ?? ''));

        if ($shortlistId === '' || $playerId === '') {
            sendError('Select both a shortlist and player.', 400);
        }

        $dupStmt = $conn->prepare('SELECT 1 FROM shortlist_players WHERE shortlist_id = ? AND player_id = ? LIMIT 1');
        $dupStmt->bind_param('ss', $shortlistId, $playerId);
        $dupStmt->execute();
        $exists = $dupStmt->get_result()->fetch_assoc();
        $dupStmt->close();

        if ($exists) {
            sendError('This player is already on the shortlist.', 409);
        }

        $insStmt = $conn->prepare('INSERT INTO shortlist_players (shortlist_id, player_id) VALUES (?, ?)');
        $insStmt->bind_param('ss', $shortlistId, $playerId);
        $insStmt->execute();
        $insStmt->close();

        $state = buildScoutingState($conn);
        $state['message'] = 'Player added to the shortlist.';
        sendJson($state, 201);
    }

    if ($action === 'save_report') {
        $playerId = trim((string) ($body['player_id'] ?? ''));
        $franchiseId = trim((string) ($body['franchise_id'] ?? ''));
        $rating = is_numeric($body['rating'] ?? null) ? (float) $body['rating'] : -1.0;
        $notes = trim((string) ($body['notes'] ?? ''));

        if ($playerId === '' || $franchiseId === '' || $notes === '' || $rating < 1.0 || $rating > 10.0) {
            sendError('Complete every report field with a rating from 1 to 10.', 400);
        }

        $reportId = 'RP-' . (int) round(microtime(true) * 1000);
        $insStmt = $conn->prepare('
            INSERT INTO scouting_reports (report_id, player_id, franchise_id, rating, notes)
            VALUES (?, ?, ?, ?, ?)
        ');
        $insStmt->bind_param('sssds', $reportId, $playerId, $franchiseId, $rating, $notes);
        $insStmt->execute();
        $insStmt->close();

        $state = buildScoutingState($conn);
        $state['message'] = 'Scouting report saved.';
        sendJson($state, 201);
    }

    sendError('Unsupported scouting action.', 400);
} catch (Throwable $e) {
    sendError('Scouting request failed: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

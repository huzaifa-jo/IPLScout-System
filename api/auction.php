<?php
/**
 * Auction API endpoint:
 * - GET             : Load franchises, unsold available players, bid history, and completable highest bids
 * - POST (bid)      : Record a new Pending bid (INSERT) after base-price, increment, and purse checks
 * - POST (complete) : Transactional purchase completion (UPDATE purse + INSERT transfer + UPDATE bid status)
 * - POST (reset)    : Transactional reset restoring purses and deleting simulated bids/transfers (DELETE + UPDATE)
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

function buildAuctionState(mysqli $conn): array
{
    $franchisesRes = $conn->query("
        SELECT franchise_id, name, short_name, purse_budget, primary_color
        FROM franchises
        ORDER BY franchise_id ASC
    ");
    $franchises = [];
    while ($row = $franchisesRes->fetch_assoc()) {
        $row['purse_budget'] = (float) $row['purse_budget'];
        $franchises[] = $row;
    }

    // Available unsold players along with their current highest bid via LEFT JOIN + subquery
    $availSql = "
        SELECT
            p.player_id,
            p.name,
            p.role,
            p.base_price,
            p.nationality,
            COALESCE(hb.highest_bid, 0) AS highest_bid
        FROM players p
        LEFT JOIN completed_transfers ct ON p.player_id = ct.player_id
        LEFT JOIN (
            SELECT player_id, MAX(bid_amount) AS highest_bid
            FROM auction_bids
            GROUP BY player_id
        ) hb ON p.player_id = hb.player_id
        WHERE p.availability = 'Available'
          AND ct.deal_id IS NULL
        ORDER BY p.base_price DESC, p.name ASC
    ";
    $availRes = $conn->query($availSql);
    $availablePlayers = [];
    while ($row = $availRes->fetch_assoc()) {
        $row['base_price'] = (float) $row['base_price'];
        $row['highest_bid'] = (float) $row['highest_bid'];
        $availablePlayers[] = $row;
    }

    // Full auction bid history (3-table INNER JOIN)
    $historySql = "
        SELECT
            b.bid_id,
            b.player_id,
            b.franchise_id,
            b.bid_amount,
            b.status,
            b.bid_date,
            b.is_seeded,
            p.name AS player_name,
            f.short_name AS franchise_short_name,
            f.name AS franchise_name
        FROM auction_bids b
        INNER JOIN players p ON b.player_id = p.player_id
        INNER JOIN franchises f ON b.franchise_id = f.franchise_id
        ORDER BY b.bid_date DESC, b.created_at DESC, b.bid_id DESC
    ";
    $historyRes = $conn->query($historySql);
    $history = [];
    while ($row = $historyRes->fetch_assoc()) {
        $row['bid_amount'] = (float) $row['bid_amount'];
        $row['is_seeded'] = (int) $row['is_seeded'] === 1;
        $history[] = $row;
    }

    // Completable bids: current highest non-completed bid per unsold player (correlated subquery)
    $completableSql = "
        SELECT
            b.bid_id,
            b.player_id,
            b.franchise_id,
            b.bid_amount,
            b.status,
            p.name AS player_name,
            f.name AS franchise_name,
            f.short_name AS franchise_short_name
        FROM auction_bids b
        INNER JOIN players p ON b.player_id = p.player_id
        INNER JOIN franchises f ON b.franchise_id = f.franchise_id
        LEFT JOIN completed_transfers ct ON b.player_id = ct.player_id
        WHERE b.status <> 'Completed'
          AND ct.deal_id IS NULL
          AND b.bid_amount = (
              SELECT MAX(b2.bid_amount)
              FROM auction_bids b2
              WHERE b2.player_id = b.player_id
          )
        ORDER BY b.bid_date DESC, b.created_at DESC, b.bid_id DESC
    ";
    $compRes = $conn->query($completableSql);
    $completableBids = [];
    while ($row = $compRes->fetch_assoc()) {
        $row['bid_amount'] = (float) $row['bid_amount'];
        $completableBids[] = $row;
    }

    return [
        'franchises' => $franchises,
        'availablePlayers' => $availablePlayers,
        'history' => $history,
        'completableBids' => $completableBids,
    ];
}

$method = $_SERVER['REQUEST_METHOD'];
$conn = getDbConnection();

try {
    if ($method === 'GET') {
        sendJson(buildAuctionState($conn));
    }

    if ($method !== 'POST') {
        sendError('Method not allowed.', 405);
    }

    $body = readJsonBody();
    $action = trim((string) ($body['action'] ?? ''));

    if ($action === 'bid') {
        $franchiseId = trim((string) ($body['franchise_id'] ?? ''));
        $playerId = trim((string) ($body['player_id'] ?? ''));
        $bidAmount = is_numeric($body['bid_amount'] ?? null) ? (float) $body['bid_amount'] : 0.0;

        if ($franchiseId === '' || $playerId === '') {
            sendError('Select both a franchise and player.', 400);
        }

        $conn->begin_transaction();

        $frStmt = $conn->prepare('SELECT franchise_id, short_name, purse_budget FROM franchises WHERE franchise_id = ? FOR UPDATE');
        $frStmt->bind_param('s', $franchiseId);
        $frStmt->execute();
        $franchise = $frStmt->get_result()->fetch_assoc();
        $frStmt->close();

        if (!$franchise) {
            $conn->rollback();
            sendError('Selected franchise was not found.', 404);
        }

        $plStmt = $conn->prepare('SELECT player_id, name, base_price, availability FROM players WHERE player_id = ?');
        $plStmt->bind_param('s', $playerId);
        $plStmt->execute();
        $player = $plStmt->get_result()->fetch_assoc();
        $plStmt->close();

        if (!$player || $player['availability'] !== 'Available') {
            $conn->rollback();
            sendError('Selected player is not available for bidding.', 400);
        }

        $soldStmt = $conn->prepare('SELECT deal_id FROM completed_transfers WHERE player_id = ? LIMIT 1');
        $soldStmt->bind_param('s', $playerId);
        $soldStmt->execute();
        $alreadySold = $soldStmt->get_result()->fetch_assoc();
        $soldStmt->close();

        if ($alreadySold) {
            $conn->rollback();
            sendError('This player has already been purchased.', 409);
        }

        $maxStmt = $conn->prepare('SELECT COALESCE(MAX(bid_amount), 0) AS highest_bid FROM auction_bids WHERE player_id = ?');
        $maxStmt->bind_param('s', $playerId);
        $maxStmt->execute();
        $highestBid = (float) $maxStmt->get_result()->fetch_assoc()['highest_bid'];
        $maxStmt->close();

        $basePrice = (float) $player['base_price'];
        $minimumBid = max($basePrice, $highestBid + 1000000);
        $remainingPurse = (float) $franchise['purse_budget'];

        if ($bidAmount < $minimumBid) {
            $conn->rollback();
            sendError('Bid must be at least ₹' . number_format($minimumBid, 0) . '.', 400);
        }

        if ($bidAmount > $remainingPurse) {
            $conn->rollback();
            sendError($franchise['short_name'] . ' does not have enough remaining purse.', 400);
        }

        $bidId = 'BID-' . (int) round(microtime(true) * 1000);
        $insStmt = $conn->prepare("
            INSERT INTO auction_bids (bid_id, player_id, franchise_id, bid_amount, status, bid_date, is_seeded)
            VALUES (?, ?, ?, ?, 'Pending', CURDATE(), 0)
        ");
        $insStmt->bind_param('sssd', $bidId, $playerId, $franchiseId, $bidAmount);
        $insStmt->execute();
        $insStmt->close();

        $conn->commit();

        $state = buildAuctionState($conn);
        $state['message'] = 'Bid of ₹' . number_format($bidAmount, 0) . ' recorded for ' . $player['name'] . '.';
        sendJson($state, 201);
    }

    if ($action === 'complete') {
        $bidId = trim((string) ($body['bid_id'] ?? ''));
        if ($bidId === '') {
            sendError('Missing bid_id.', 400);
        }

        $conn->begin_transaction();

        $bidStmt = $conn->prepare('SELECT * FROM auction_bids WHERE bid_id = ? FOR UPDATE');
        $bidStmt->bind_param('s', $bidId);
        $bidStmt->execute();
        $bid = $bidStmt->get_result()->fetch_assoc();
        $bidStmt->close();

        if (!$bid) {
            $conn->rollback();
            sendError('Bid not found.', 404);
        }

        if ($bid['status'] === 'Completed') {
            $conn->rollback();
            sendError('This bid has already been completed.', 409);
        }

        $soldStmt = $conn->prepare('SELECT deal_id FROM completed_transfers WHERE player_id = ? LIMIT 1');
        $soldStmt->bind_param('s', $bid['player_id']);
        $soldStmt->execute();
        $alreadySold = $soldStmt->get_result()->fetch_assoc();
        $soldStmt->close();

        if ($alreadySold) {
            $conn->rollback();
            sendError('This player already has a completed transfer.', 409);
        }

        $maxStmt = $conn->prepare('SELECT MAX(bid_amount) AS max_amount FROM auction_bids WHERE player_id = ?');
        $maxStmt->bind_param('s', $bid['player_id']);
        $maxStmt->execute();
        $maxAmount = (float) $maxStmt->get_result()->fetch_assoc()['max_amount'];
        $maxStmt->close();

        $bidAmount = (float) $bid['bid_amount'];
        if ($bidAmount < $maxAmount) {
            $conn->rollback();
            sendError('Only the highest current bid for a player can be completed.', 400);
        }

        $frStmt = $conn->prepare('SELECT purse_budget FROM franchises WHERE franchise_id = ? FOR UPDATE');
        $frStmt->bind_param('s', $bid['franchise_id']);
        $frStmt->execute();
        $franchise = $frStmt->get_result()->fetch_assoc();
        $frStmt->close();

        if (!$franchise || (float) $franchise['purse_budget'] < $bidAmount) {
            $conn->rollback();
            sendError("This purchase exceeds the franchise's remaining purse.", 400);
        }

        // 1. Deduct final price from franchise purse
        $updPurse = $conn->prepare('UPDATE franchises SET purse_budget = purse_budget - ? WHERE franchise_id = ? AND purse_budget >= ?');
        $updPurse->bind_param('dsd', $bidAmount, $bid['franchise_id'], $bidAmount);
        $updPurse->execute();
        $updPurse->close();

        // 2. Insert completed transfer record
        $dealId = 'DL-' . (int) round(microtime(true) * 1000);
        $insDeal = $conn->prepare('
            INSERT INTO completed_transfers (deal_id, player_id, franchise_id, final_price, is_seeded)
            VALUES (?, ?, ?, ?, 0)
        ');
        $insDeal->bind_param('sssd', $dealId, $bid['player_id'], $bid['franchise_id'], $bidAmount);
        $insDeal->execute();
        $insDeal->close();

        // 3. Mark winning bid as Completed
        $updBid = $conn->prepare("UPDATE auction_bids SET status = 'Completed' WHERE bid_id = ?");
        $updBid->bind_param('s', $bidId);
        $updBid->execute();
        $updBid->close();

        $conn->commit();

        $state = buildAuctionState($conn);
        $state['message'] = 'Purchase completed for ₹' . number_format($bidAmount, 0) . '.';
        sendJson($state, 200);
    }

    if ($action === 'reset') {
        $conn->begin_transaction();

        // Refund franchise purses for simulated transfers created in this database
        $conn->query("
            UPDATE franchises f
            INNER JOIN (
                SELECT franchise_id, SUM(final_price) AS refund_total
                FROM completed_transfers
                WHERE is_seeded = 0
                GROUP BY franchise_id
            ) r ON f.franchise_id = r.franchise_id
            SET f.purse_budget = f.purse_budget + r.refund_total
        ");

        $conn->query('DELETE FROM completed_transfers WHERE is_seeded = 0');
        $conn->query('DELETE FROM auction_bids WHERE is_seeded = 0');
        $conn->query("UPDATE auction_bids SET status = 'Pending' WHERE is_seeded = 1 AND status = 'Completed'");

        $conn->commit();

        $state = buildAuctionState($conn);
        $state['message'] = 'Auction reset. Original purses and auction records restored.';
        sendJson($state, 200);
    }

    sendError('Unsupported auction action.', 400);
} catch (Throwable $e) {
    if ($conn->errno === 0) {
        // Ignore rollback if no transaction is active
    }
    try {
        $conn->rollback();
    } catch (Throwable $ignored) {
    }
    sendError('Auction request failed: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

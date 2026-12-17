<?php
/**
 * Dashboard API endpoint: KPI totals, recent bids, performance highlights,
 * franchise spending aggregates, role counts, and IPL season history.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$conn = getDbConnection();

try {
    // 1. System-wide KPI summary using scalar subqueries
    $kpiSql = "
        SELECT
            (SELECT COUNT(*) FROM players) AS player_count,
            (SELECT COUNT(*) FROM franchises) AS franchise_count,
            (SELECT COUNT(*) FROM completed_transfers) AS transfer_count,
            (SELECT COUNT(*) FROM auction_bids) AS bid_count,
            (SELECT COALESCE(SUM(purse_budget), 0) FROM franchises) AS combined_purse
    ";
    $kpiRow = $conn->query($kpiSql)->fetch_assoc();

    // 2. Latest 5 auction bids with player and franchise details (3-table INNER JOIN)
    $activitySql = "
        SELECT
            b.bid_id,
            b.player_id,
            b.franchise_id,
            b.bid_amount,
            b.status,
            b.bid_date,
            p.name AS player_name,
            f.short_name AS franchise_short_name
        FROM auction_bids b
        INNER JOIN players p ON b.player_id = p.player_id
        INNER JOIN franchises f ON b.franchise_id = f.franchise_id
        ORDER BY b.bid_date DESC, b.created_at DESC, b.bid_id DESC
        LIMIT 5
    ";
    $activityRes = $conn->query($activitySql);
    $auctionActivity = [];
    while ($row = $activityRes->fetch_assoc()) {
        $row['bid_amount'] = (float) $row['bid_amount'];
        $auctionActivity[] = $row;
    }

    // 3. Top 4 performance highlights (prefers recent_form_index, falls back to IPL impact)
    $highlightsSql = "
        SELECT
            cp.stat_id,
            cp.player_id,
            p.name AS player_name,
            p.role,
            cp.matches,
            cp.runs,
            cp.wickets,
            cp.recent_form_index,
            ROUND(
                COALESCE(
                    cp.recent_form_index,
                    LEAST(100, (cp.runs / 85.0) + (cp.wickets * 0.45))
                ),
                1
            ) AS display_form_score
        FROM current_performance cp
        INNER JOIN players p ON cp.player_id = p.player_id
        WHERE cp.matches > 0 OR cp.wickets > 0
        ORDER BY COALESCE(cp.recent_form_index, 0) DESC, (cp.runs + cp.wickets * 25) DESC
        LIMIT 4
    ";
    $highlightsRes = $conn->query($highlightsSql);
    $performanceHighlights = [];
    while ($row = $highlightsRes->fetch_assoc()) {
        $row['matches'] = (int) $row['matches'];
        $row['runs'] = (int) $row['runs'];
        $row['wickets'] = (int) $row['wickets'];
        $row['recent_form_index'] = nullableFloat($row['recent_form_index']);
        $row['display_form_score'] = (float) $row['display_form_score'];
        $performanceHighlights[] = $row;
    }

    // 4. Franchise auction spending via LEFT JOIN + GROUP BY + HAVING
    $spendingSql = "
        SELECT
            f.franchise_id,
            f.short_name,
            f.primary_color,
            COALESCE(SUM(ct.final_price), 0) AS amount
        FROM franchises f
        LEFT JOIN completed_transfers ct ON f.franchise_id = ct.franchise_id
        GROUP BY f.franchise_id, f.short_name, f.primary_color
        HAVING amount > 0
        ORDER BY amount DESC
    ";
    $spendingRes = $conn->query($spendingSql);
    $spendingByFranchise = [];
    while ($row = $spendingRes->fetch_assoc()) {
        $row['amount'] = (float) $row['amount'];
        $spendingByFranchise[] = $row;
    }

    // 5. Player distribution by role (GROUP BY)
    $roleSql = "
        SELECT role, COUNT(*) AS player_count
        FROM players
        GROUP BY role
        ORDER BY player_count DESC
    ";
    $roleRes = $conn->query($roleSql);
    $roleDistribution = [];
    while ($row = $roleRes->fetch_assoc()) {
        $roleDistribution[] = [
            'role' => $row['role'],
            'count' => (int) $row['player_count'],
        ];
    }

    // 6. Latest 5 IPL seasons from season_history
    $seasonSql = "
        SELECT season, champion, runner_up, orange_cap, orange_cap_runs,
               purple_cap, purple_cap_wickets, matches, source
        FROM season_history
        ORDER BY season DESC
        LIMIT 5
    ";
    $seasonRes = $conn->query($seasonSql);
    $seasonHistory = [];
    while ($row = $seasonRes->fetch_assoc()) {
        $row['season'] = (int) $row['season'];
        $row['orange_cap_runs'] = (int) $row['orange_cap_runs'];
        $row['purple_cap_wickets'] = (int) $row['purple_cap_wickets'];
        $row['matches'] = (int) $row['matches'];
        $seasonHistory[] = $row;
    }

    sendJson([
        'metrics' => [
            'playerCount' => (int) $kpiRow['player_count'],
            'franchiseCount' => (int) $kpiRow['franchise_count'],
            'transferCount' => (int) $kpiRow['transfer_count'],
            'bidCount' => (int) $kpiRow['bid_count'],
            'purseTotal' => (float) $kpiRow['combined_purse'],
        ],
        'auctionActivity' => $auctionActivity,
        'performanceHighlights' => $performanceHighlights,
        'spendingByFranchise' => $spendingByFranchise,
        'roleDistribution' => $roleDistribution,
        'seasonHistory' => $seasonHistory,
    ]);
} catch (Throwable $e) {
    sendError('Failed to load dashboard metrics: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

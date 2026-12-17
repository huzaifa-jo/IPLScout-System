<?php
/**
 * Recruitment Analytics API endpoint:
 * - Aggregate KPIs (COUNT, AVG, SUM)
 * - Role & top-6 nationality distributions (GROUP BY)
 * - Base-price band histogram (CASE + GROUP BY)
 * - Franchise spending (LEFT JOIN + GROUP BY + HAVING)
 * - Top run scorers & wicket takers (INNER JOIN)
 * - Optional ?player=<id> insight with SQL subquery rankings & above-average check
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$conn = getDbConnection();

try {
    // 1. Overview KPIs
    $kpiSql = "
        SELECT
            (SELECT COUNT(*) FROM players) AS roster_count,
            (SELECT AVG(base_price) FROM players) AS average_price,
            (SELECT COUNT(*) FROM current_performance WHERE matches > 0 OR wickets > 0) AS performance_count,
            (SELECT AVG(runs) FROM current_performance WHERE matches > 0 OR wickets > 0) AS average_runs
    ";
    $kpiRow = $conn->query($kpiSql)->fetch_assoc();

    // 2. Role counts
    $roleRes = $conn->query('SELECT role, COUNT(*) AS cnt FROM players GROUP BY role ORDER BY cnt DESC');
    $roleCounts = [];
    while ($row = $roleRes->fetch_assoc()) {
        $roleCounts[$row['role']] = (int) $row['cnt'];
    }

    // 3. Top 6 nationalities
    $natRes = $conn->query('SELECT nationality, COUNT(*) AS cnt FROM players GROUP BY nationality ORDER BY cnt DESC LIMIT 6');
    $nationalityCounts = [];
    while ($row = $natRes->fetch_assoc()) {
        $nationalityCounts[$row['nationality']] = (int) $row['cnt'];
    }

    // 4. Base-price bands via SQL CASE
    $bandSql = "
        SELECT
            CASE
                WHEN base_price < 10000000 THEN 'Under ₹1 Cr'
                WHEN base_price >= 10000000 AND base_price < 20000000 THEN '₹1–2 Cr'
                WHEN base_price >= 20000000 AND base_price < 30000000 THEN '₹2–3 Cr'
                WHEN base_price >= 30000000 AND base_price < 50000000 THEN '₹3–5 Cr'
                ELSE '₹5 Cr+'
            END AS band_label,
            CASE
                WHEN base_price < 10000000 THEN 1
                WHEN base_price >= 10000000 AND base_price < 20000000 THEN 2
                WHEN base_price >= 20000000 AND base_price < 30000000 THEN 3
                WHEN base_price >= 30000000 AND base_price < 50000000 THEN 4
                ELSE 5
            END AS band_order,
            COUNT(*) AS player_count
        FROM players
        GROUP BY band_label, band_order
        ORDER BY band_order ASC
    ";
    $bandRes = $conn->query($bandSql);
    $bandMap = [];
    while ($row = $bandRes->fetch_assoc()) {
        $bandMap[$row['band_label']] = (int) $row['player_count'];
    }
    $bandLabels = ['Under ₹1 Cr', '₹1–2 Cr', '₹2–3 Cr', '₹3–5 Cr', '₹5 Cr+'];
    $priceBands = [];
    foreach ($bandLabels as $label) {
        $priceBands[] = [$label, $bandMap[$label] ?? 0];
    }

    // 5. Top 5 run scorers & Top 5 wicket takers (INNER JOIN)
    $topRunsRes = $conn->query("
        SELECT p.player_id, p.name, p.role, cp.runs
        FROM current_performance cp
        INNER JOIN players p ON cp.player_id = p.player_id
        WHERE cp.matches > 0 OR cp.wickets > 0
        ORDER BY cp.runs DESC, p.name ASC
        LIMIT 5
    ");
    $topRuns = [];
    while ($row = $topRunsRes->fetch_assoc()) {
        $row['runs'] = (int) $row['runs'];
        $topRuns[] = $row;
    }

    $topWicketsRes = $conn->query("
        SELECT p.player_id, p.name, p.role, cp.wickets
        FROM current_performance cp
        INNER JOIN players p ON cp.player_id = p.player_id
        WHERE cp.matches > 0 OR cp.wickets > 0
        ORDER BY cp.wickets DESC, p.name ASC
        LIMIT 5
    ");
    $topWickets = [];
    while ($row = $topWicketsRes->fetch_assoc()) {
        $row['wickets'] = (int) $row['wickets'];
        $topWickets[] = $row;
    }

    // 6. Completed franchise spending (LEFT JOIN + GROUP BY + HAVING)
    $spendingRes = $conn->query("
        SELECT
            f.short_name,
            COALESCE(SUM(ct.final_price), 0) AS amount
        FROM franchises f
        LEFT JOIN completed_transfers ct ON f.franchise_id = ct.franchise_id
        GROUP BY f.franchise_id, f.short_name
        HAVING amount > 0
        ORDER BY amount DESC
    ");
    $spendingEntries = [];
    while ($row = $spendingRes->fetch_assoc()) {
        $spendingEntries[] = [$row['short_name'], (float) $row['amount']];
    }

    // 7. Optional ?player=<id> selected insight with subquery rank & above-average runs check
    $selectedPlayerInsight = null;
    if (isset($_GET['player']) && trim((string) $_GET['player']) !== '') {
        $playerId = trim((string) $_GET['player']);

        $insightSql = "
            SELECT
                p.player_id,
                p.name,
                p.role,
                p.nationality,
                p.age,
                p.base_price,
                p.availability,
                p.capped,
                cp.matches,
                cp.runs,
                cp.wickets,
                cp.strike_rate,
                cp.economy,
                CASE
                    WHEN cp.matches > 0 OR cp.wickets > 0 THEN (
                        SELECT COUNT(*) + 1
                        FROM current_performance cp2
                        WHERE (cp2.matches > 0 OR cp2.wickets > 0)
                          AND cp2.runs > cp.runs
                    )
                    ELSE NULL
                END AS run_rank,
                CASE
                    WHEN cp.matches > 0 OR cp.wickets > 0 THEN (
                        SELECT COUNT(*) + 1
                        FROM current_performance cp3
                        WHERE (cp3.matches > 0 OR cp3.wickets > 0)
                          AND cp3.wickets > cp.wickets
                    )
                    ELSE NULL
                END AS wicket_rank,
                CASE
                    WHEN cp.runs > (
                        SELECT AVG(runs)
                        FROM current_performance
                        WHERE matches > 0 OR wickets > 0
                    ) THEN 1
                    ELSE 0
                END AS above_avg_runs
            FROM players p
            LEFT JOIN current_performance cp ON p.player_id = cp.player_id
            WHERE p.player_id = ?
            LIMIT 1
        ";
        $stmt = $conn->prepare($insightSql);
        $stmt->bind_param('s', $playerId);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$row) {
            $selectedPlayerInsight = ['notFound' => true];
        } else {
            $hasPerf = ($row['matches'] !== null && ((int) $row['matches'] > 0 || (int) $row['wickets'] > 0));
            $selectedPlayerInsight = [
                'notFound' => false,
                'player_id' => $row['player_id'],
                'name' => $row['name'],
                'role' => $row['role'],
                'nationality' => $row['nationality'],
                'age' => (int) $row['age'],
                'base_price' => (float) $row['base_price'],
                'availability' => $row['availability'],
                'capped' => nullableBool($row['capped']),
                'hasPerformance' => $hasPerf,
                'runs' => $hasPerf ? (int) $row['runs'] : null,
                'wickets' => $hasPerf ? (int) $row['wickets'] : null,
                'strike_rate' => $hasPerf ? nullableFloat($row['strike_rate']) : null,
                'economy' => $hasPerf ? nullableFloat($row['economy']) : null,
                'run_rank' => nullableInt($row['run_rank']),
                'wicket_rank' => nullableInt($row['wicket_rank']),
                'above_avg_runs' => (int) $row['above_avg_runs'] === 1,
            ];
        }
    }

    sendJson([
        'metrics' => [
            'rosterCount' => (int) $kpiRow['roster_count'],
            'performanceCount' => (int) $kpiRow['performance_count'],
            'averagePrice' => round((float) $kpiRow['average_price'], 2),
            'averageRuns' => round((float) $kpiRow['average_runs'], 1),
        ],
        'roleCounts' => $roleCounts,
        'nationalityCounts' => $nationalityCounts,
        'priceBands' => $priceBands,
        'topRuns' => $topRuns,
        'topWickets' => $topWickets,
        'spendingEntries' => $spendingEntries,
        'selectedPlayer' => $selectedPlayerInsight,
    ]);
} catch (Throwable $e) {
    sendError('Failed to load analytics: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

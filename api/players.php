<?php
/**
 * Players API endpoint:
 * - GET ?id=<player_id> : Full player profile, stats, scouting reports, and transfer status
 * - GET (no id)         : Search, filter, sort, and paginate the player market
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$conn = getDbConnection();

function formatPlayerRow(array $row): array
{
    return [
        'player_id' => $row['player_id'],
        'name' => $row['name'],
        'age' => (int) $row['age'],
        'role' => $row['role'],
        'base_price' => (float) $row['base_price'],
        'nationality' => $row['nationality'],
        'availability' => $row['availability'],
        'capped' => nullableBool($row['capped']),
        'is_overseas' => nullableBool($row['is_overseas']),
        'auction_lot' => nullableInt($row['auction_lot']),
        'source' => $row['source'],
        'performance' => $row['stat_id'] !== null ? [
            'stat_id' => $row['stat_id'],
            'season' => $row['season'],
            'matches' => (int) $row['matches'],
            'runs' => (int) $row['runs'],
            'strike_rate' => nullableFloat($row['strike_rate']),
            'batting_avg' => nullableFloat($row['batting_avg']),
            'wickets' => (int) $row['wickets'],
            'economy' => nullableFloat($row['economy']),
            'recent_form_index' => nullableFloat($row['recent_form_index']),
        ] : null,
    ];
}

try {
    if (isset($_GET['id']) && trim((string) $_GET['id']) !== '') {
        $playerId = trim((string) $_GET['id']);

        $profileSql = "
            SELECT
                p.*,
                cp.stat_id, cp.season, cp.matches, cp.runs,
                cp.strike_rate, cp.batting_avg, cp.wickets, cp.economy, cp.recent_form_index
            FROM players p
            LEFT JOIN current_performance cp ON p.player_id = cp.player_id
            WHERE p.player_id = ?
            LIMIT 1
        ";
        $stmt = $conn->prepare($profileSql);
        $stmt->bind_param('s', $playerId);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$row) {
            sendError('Player not found.', 404);
        }

        $reportsSql = "
            SELECT
                sr.report_id,
                sr.player_id,
                sr.franchise_id,
                f.name AS franchise_name,
                f.short_name AS franchise_short_name,
                sr.rating,
                sr.notes,
                sr.created_at
            FROM scouting_reports sr
            INNER JOIN franchises f ON sr.franchise_id = f.franchise_id
            WHERE sr.player_id = ?
            ORDER BY sr.rating DESC, sr.created_at DESC
        ";
        $repStmt = $conn->prepare($reportsSql);
        $repStmt->bind_param('s', $playerId);
        $repStmt->execute();
        $repRes = $repStmt->get_result();
        $reports = [];
        while ($rep = $repRes->fetch_assoc()) {
            $rep['rating'] = (float) $rep['rating'];
            $reports[] = $rep;
        }
        $repStmt->close();

        $formatted = formatPlayerRow($row);
        sendJson([
            'player' => $formatted,
            'performance' => $formatted['performance'],
            'reports' => $reports,
        ]);
    }

    // Build dynamic prepared WHERE clauses for the player market filters
    $conditions = [];
    $types = '';
    $params = [];

    $strFilter = static function (string $key): string {
        return isset($_GET[$key]) ? trim((string) $_GET[$key]) : '';
    };
    $numFilter = static function (string $key): ?float {
        if (!isset($_GET[$key]) || trim((string) $_GET[$key]) === '') {
            return null;
        }
        $val = $_GET[$key];
        return is_numeric($val) ? (float) $val : null;
    };

    $search = $strFilter('search');
    if ($search !== '') {
        $conditions[] = 'p.name LIKE ?';
        $types .= 's';
        $params[] = '%' . $search . '%';
    }

    foreach (['role' => 'p.role', 'nationality' => 'p.nationality', 'availability' => 'p.availability'] as $key => $col) {
        $val = $strFilter($key);
        if ($val !== '') {
            $conditions[] = "$col = ?";
            $types .= 's';
            $params[] = $val;
        }
    }

    $numericBounds = [
        ['ageMin', 'p.age >= ?', 'i'],
        ['ageMax', 'p.age <= ?', 'i'],
        ['priceMin', 'p.base_price >= ?', 'd'],
        ['priceMax', 'p.base_price <= ?', 'd'],
        ['battingAverageMin', 'cp.batting_avg IS NOT NULL AND cp.batting_avg >= ?', 'd'],
        ['battingAverageMax', 'cp.batting_avg IS NOT NULL AND cp.batting_avg <= ?', 'd'],
        ['strikeRateMin', 'cp.strike_rate IS NOT NULL AND cp.strike_rate >= ?', 'd'],
        ['strikeRateMax', 'cp.strike_rate IS NOT NULL AND cp.strike_rate <= ?', 'd'],
        ['wicketsMin', 'cp.wickets IS NOT NULL AND cp.wickets >= ?', 'i'],
        ['wicketsMax', 'cp.wickets IS NOT NULL AND cp.wickets <= ?', 'i'],
        ['economyMin', 'cp.economy IS NOT NULL AND cp.economy >= ?', 'd'],
        ['economyMax', 'cp.economy IS NOT NULL AND cp.economy <= ?', 'd'],
    ];

    foreach ($numericBounds as [$key, $sqlExpr, $paramType]) {
        $val = $numFilter($key);
        if ($val !== null) {
            $conditions[] = $sqlExpr;
            $types .= $paramType;
            $params[] = $paramType === 'i' ? (int) $val : $val;
        }
    }

    $whereSql = $conditions ? ('WHERE ' . implode(' AND ', $conditions)) : '';

    $sortMap = [
        'price-desc' => 'p.base_price DESC, p.player_id ASC',
        'price-asc' => 'p.base_price ASC, p.player_id ASC',
        'age-asc' => 'p.age ASC, p.player_id ASC',
        'age-desc' => 'p.age DESC, p.player_id ASC',
        'runs-desc' => 'COALESCE(cp.runs, -1) DESC, p.base_price DESC',
        'strike-rate-desc' => 'COALESCE(cp.strike_rate, -1) DESC, p.base_price DESC',
        'wickets-desc' => 'COALESCE(cp.wickets, -1) DESC, p.base_price DESC',
    ];
    $sortKey = $strFilter('sort');
    $orderBySql = $sortMap[$sortKey] ?? $sortMap['price-desc'];

    // Count matching rows and total rows
    $totalRes = $conn->query('SELECT COUNT(*) AS total FROM players');
    $totalCount = (int) $totalRes->fetch_assoc()['total'];

    $countSql = "
        SELECT COUNT(*) AS filtered_total
        FROM players p
        LEFT JOIN current_performance cp ON p.player_id = cp.player_id
        $whereSql
    ";
    $countStmt = $conn->prepare($countSql);
    if ($types !== '') {
        $countStmt->bind_param($types, ...$params);
    }
    $countStmt->execute();
    $filteredCount = (int) $countStmt->get_result()->fetch_assoc()['filtered_total'];
    $countStmt->close();

    // Pagination parameters
    $pageSize = max(1, min(100, (int) ($numFilter('pageSize') ?? 25)));
    $pageCount = max(1, (int) ceil($filteredCount / $pageSize));
    $page = max(1, min($pageCount, (int) ($numFilter('page') ?? 1)));
    $offset = ($page - 1) * $pageSize;

    $querySql = "
        SELECT
            p.*,
            cp.stat_id, cp.season, cp.matches, cp.runs,
            cp.strike_rate, cp.batting_avg, cp.wickets, cp.economy, cp.recent_form_index
        FROM players p
        LEFT JOIN current_performance cp ON p.player_id = cp.player_id
        $whereSql
        ORDER BY $orderBySql
        LIMIT ? OFFSET ?
    ";
    $listStmt = $conn->prepare($querySql);
    $listTypes = $types . 'ii';
    $listParams = array_merge($params, [$pageSize, $offset]);
    $listStmt->bind_param($listTypes, ...$listParams);
    $listStmt->execute();
    $res = $listStmt->get_result();

    $players = [];
    while ($row = $res->fetch_assoc()) {
        $players[] = formatPlayerRow($row);
    }
    $listStmt->close();

    // Distinct nationalities for filter dropdown
    $natRes = $conn->query('SELECT DISTINCT nationality FROM players ORDER BY nationality ASC');
    $nationalities = [];
    while ($natRow = $natRes->fetch_assoc()) {
        $nationalities[] = $natRow['nationality'];
    }

    sendJson([
        'players' => $players,
        'nationalities' => $nationalities,
        'pagination' => [
            'page' => $page,
            'pageSize' => $pageSize,
            'pageCount' => $pageCount,
            'filteredCount' => $filteredCount,
            'totalCount' => $totalCount,
        ],
    ]);
} catch (Throwable $e) {
    sendError('Failed to query players: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

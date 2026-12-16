<?php
/**
 * Player Comparison API endpoint:
 * - Returns player options list for multi-select
 * - Returns joined player + performance metrics for 2–4 requested ?players=ID1,ID2
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$conn = getDbConnection();

try {
    $optionsRes = $conn->query('SELECT player_id, name FROM players ORDER BY name ASC');
    $options = [];
    while ($row = $optionsRes->fetch_assoc()) {
        $options[] = $row;
    }

    $selectedPlayers = [];
    $rawIds = isset($_GET['players']) ? trim((string) $_GET['players']) : '';
    if ($rawIds !== '') {
        $ids = array_values(array_unique(array_filter(array_map('trim', explode(',', $rawIds)))));
        $ids = array_slice($ids, 0, 4);

        if (count($ids) > 0) {
            $placeholders = implode(', ', array_fill(0, count($ids), '?'));
            $sql = "
                SELECT
                    p.player_id,
                    p.name,
                    p.age,
                    p.nationality,
                    p.role,
                    p.base_price,
                    cp.matches,
                    cp.runs,
                    cp.batting_avg,
                    cp.strike_rate,
                    cp.wickets,
                    cp.economy,
                    cp.recent_form_index
                FROM players p
                LEFT JOIN current_performance cp ON p.player_id = cp.player_id
                WHERE p.player_id IN ($placeholders)
            ";
            $stmt = $conn->prepare($sql);
            $types = str_repeat('s', count($ids));
            $stmt->bind_param($types, ...$ids);
            $stmt->execute();
            $res = $stmt->get_result();

            $byId = [];
            while ($row = $res->fetch_assoc()) {
                $byId[$row['player_id']] = [
                    'player_id' => $row['player_id'],
                    'name' => $row['name'],
                    'age' => (int) $row['age'],
                    'nationality' => $row['nationality'],
                    'role' => $row['role'],
                    'base_price' => (float) $row['base_price'],
                    'matches' => nullableInt($row['matches']),
                    'runs' => nullableInt($row['runs']),
                    'batting_avg' => nullableFloat($row['batting_avg']),
                    'strike_rate' => nullableFloat($row['strike_rate']),
                    'wickets' => nullableInt($row['wickets']),
                    'economy' => nullableFloat($row['economy']),
                    'recent_form_index' => nullableFloat($row['recent_form_index']),
                ];
            }
            $stmt->close();

            foreach ($ids as $id) {
                if (isset($byId[$id])) {
                    $selectedPlayers[] = $byId[$id];
                }
            }
        }
    }

    sendJson([
        'options' => $options,
        'players' => $selectedPlayers,
    ]);
} catch (Throwable $e) {
    sendError('Failed to load comparison data: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

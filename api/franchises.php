<?php
/**
 * Franchises API endpoint:
 * - GET (no id)         : All 10 franchises with aggregated transfer count and total spending
 * - GET ?id=<franchise> : Franchise directory + detailed squad acquisitions
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$conn = getDbConnection();

try {
    $listSql = "
        SELECT
            f.franchise_id,
            f.name,
            f.short_name,
            f.purse_budget,
            f.primary_color,
            COUNT(ct.deal_id) AS acquired_count,
            COALESCE(SUM(ct.final_price), 0) AS total_spending
        FROM franchises f
        LEFT JOIN completed_transfers ct ON f.franchise_id = ct.franchise_id
        GROUP BY f.franchise_id, f.name, f.short_name, f.purse_budget, f.primary_color
        ORDER BY f.franchise_id ASC
    ";
    $res = $conn->query($listSql);
    $franchises = [];
    while ($row = $res->fetch_assoc()) {
        $franchises[] = [
            'franchise_id' => $row['franchise_id'],
            'name' => $row['name'],
            'short_name' => $row['short_name'],
            'purse_budget' => (float) $row['purse_budget'],
            'primary_color' => $row['primary_color'],
            'acquired_count' => (int) $row['acquired_count'],
            'total_spending' => (float) $row['total_spending'],
        ];
    }

    $selectedProfile = null;
    if (isset($_GET['id']) && trim((string) $_GET['id']) !== '') {
        $franchiseId = trim((string) $_GET['id']);
        $match = null;
        foreach ($franchises as $f) {
            if ($f['franchise_id'] === $franchiseId) {
                $match = $f;
                break;
            }
        }

        if ($match === null) {
            sendJson([
                'franchises' => $franchises,
                'selectedProfile' => null,
                'notFound' => true,
            ]);
        }

        $squadSql = "
            SELECT
                ct.deal_id,
                ct.player_id,
                ct.final_price,
                ct.deal_date,
                p.name AS player_name,
                p.role AS player_role,
                p.nationality
            FROM completed_transfers ct
            INNER JOIN players p ON ct.player_id = p.player_id
            WHERE ct.franchise_id = ?
            ORDER BY ct.final_price DESC, p.name ASC
        ";
        $stmt = $conn->prepare($squadSql);
        $stmt->bind_param('s', $franchiseId);
        $stmt->execute();
        $squadRes = $stmt->get_result();
        $acquisitions = [];
        while ($item = $squadRes->fetch_assoc()) {
            $item['final_price'] = (float) $item['final_price'];
            $acquisitions[] = $item;
        }
        $stmt->close();

        $selectedProfile = [
            'franchise' => $match,
            'acquisitions' => $acquisitions,
        ];
    }

    sendJson([
        'franchises' => $franchises,
        'selectedProfile' => $selectedProfile,
        'notFound' => false,
    ]);
} catch (Throwable $e) {
    sendError('Failed to load franchises: ' . $e->getMessage(), 500);
} finally {
    $conn->close();
}

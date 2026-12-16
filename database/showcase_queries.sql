-- ============================================================================
-- IPLScout: Curated DBMS Showcase Queries for phpMyAdmin Verification
-- Database: iplscout_db (CSE311 Project)
-- Run inside phpMyAdmin with `iplscout_db` selected.
-- Queries 1-7 are read-only analytical/relational queries.
-- Queries 8-10 demonstrate persistent INSERT, UPDATE, and DELETE operations
-- on a sample record (`BID-DEMO-01`) and clean up cleanly at the end.
-- ============================================================================

USE iplscout_db;

-- ----------------------------------------------------------------------------
-- Query 1: 3-Table INNER JOIN — Live Auction Bid Feed
-- Purpose : Displays recent auction bids alongside the player name and
--           bidding franchise short name (used by api/dashboard.php & auction.php).
-- ----------------------------------------------------------------------------
SELECT
    b.bid_id,
    p.name AS player_name,
    p.role,
    f.short_name AS franchise,
    b.bid_amount,
    b.status,
    b.bid_date
FROM auction_bids b
INNER JOIN players p ON b.player_id = p.player_id
INNER JOIN franchises f ON b.franchise_id = f.franchise_id
ORDER BY b.bid_date DESC, b.bid_id DESC;

-- ----------------------------------------------------------------------------
-- Query 2: LEFT JOIN — Player Market Roster with Optional IPL Career Stats
-- Purpose : Returns players along with their ball-by-ball performance stats,
--           preserving players who have not yet played in IPL 2008-2024.
--           (Used by api/players.php)
-- ----------------------------------------------------------------------------
SELECT
    p.player_id,
    p.name,
    p.role,
    p.nationality,
    p.base_price,
    p.availability,
    cp.matches,
    cp.runs,
    cp.batting_avg,
    cp.strike_rate,
    cp.wickets,
    cp.economy
FROM players p
LEFT JOIN current_performance cp ON p.player_id = cp.player_id
WHERE p.role = 'Bowler'
  AND cp.wickets >= 100
ORDER BY cp.wickets DESC, p.base_price DESC;

-- ----------------------------------------------------------------------------
-- Query 3: LEFT JOIN + GROUP BY + HAVING — Franchise Transfer Spending Summary
-- Purpose : Aggregates completed transfer count and total expenditure per
--           franchise, filtering to franchises that have completed purchases.
--           (Used by api/dashboard.php, api/franchises.php, api/analytics.php)
-- ----------------------------------------------------------------------------
SELECT
    f.franchise_id,
    f.short_name,
    f.name AS franchise_name,
    f.purse_budget AS remaining_purse,
    COUNT(ct.deal_id) AS players_acquired,
    COALESCE(SUM(ct.final_price), 0) AS total_spent
FROM franchises f
LEFT JOIN completed_transfers ct ON f.franchise_id = ct.franchise_id
GROUP BY f.franchise_id, f.short_name, f.name, f.purse_budget
HAVING total_spent > 0
ORDER BY total_spent DESC;

-- ----------------------------------------------------------------------------
-- Query 4: CASE + GROUP BY — Player Base-Price Tier Distribution
-- Purpose : Groups all 294 players into auction valuation bands using SQL
--           conditional expressions and aggregate COUNT. (Used by api/analytics.php)
-- ----------------------------------------------------------------------------
SELECT
    CASE
        WHEN base_price < 10000000 THEN 'Under 1 Cr'
        WHEN base_price >= 10000000 AND base_price < 20000000 THEN '1-2 Cr'
        WHEN base_price >= 20000000 AND base_price < 30000000 THEN '2-3 Cr'
        WHEN base_price >= 30000000 AND base_price < 50000000 THEN '3-5 Cr'
        ELSE '5 Cr+'
    END AS price_band,
    COUNT(*) AS player_count,
    ROUND(AVG(base_price), 2) AS avg_base_price
FROM players
GROUP BY price_band
ORDER BY MIN(base_price) ASC;

-- ----------------------------------------------------------------------------
-- Query 5: Correlated Subquery — Highest Pending Bid per Unsold Player
-- Purpose : Identifies the single active highest bid eligible for purchase
--           completion for each unsold player. (Used by api/auction.php)
-- ----------------------------------------------------------------------------
SELECT
    b.bid_id,
    p.name AS player_name,
    f.name AS franchise_name,
    b.bid_amount,
    b.status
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
ORDER BY b.bid_amount DESC;

-- ----------------------------------------------------------------------------
-- Query 6: Non-Correlated Subquery — Players Performing Above IPL Run Average
-- Purpose : Finds players whose career IPL runs exceed the average runs across
--           all players with historical IPL records. (Used by api/analytics.php)
-- ----------------------------------------------------------------------------
SELECT
    p.player_id,
    p.name,
    p.role,
    cp.matches,
    cp.runs,
    cp.strike_rate,
    cp.batting_avg
FROM players p
INNER JOIN current_performance cp ON p.player_id = cp.player_id
WHERE (cp.matches > 0 OR cp.wickets > 0)
  AND cp.runs > (
      SELECT AVG(cp2.runs)
      FROM current_performance cp2
      WHERE cp2.matches > 0 OR cp2.wickets > 0
  )
ORDER BY cp.runs DESC
LIMIT 15;

-- ----------------------------------------------------------------------------
-- Query 7: M:N Junction Query — Franchise Scouting Shortlists & Members
-- Purpose : Resolves the many-to-many relationship between shortlists and
--           players via shortlist_players using multi-table INNER JOIN + GROUP_CONCAT.
--           (Used by api/scouting.php)
-- ----------------------------------------------------------------------------
SELECT
    s.shortlist_id,
    s.list_name,
    f.short_name AS franchise,
    COUNT(sp.player_id) AS player_count,
    GROUP_CONCAT(p.name ORDER BY p.name SEPARATOR ', ') AS shortlisted_players
FROM shortlists s
INNER JOIN franchises f ON s.franchise_id = f.franchise_id
LEFT JOIN shortlist_players sp ON s.shortlist_id = sp.shortlist_id
LEFT JOIN players p ON sp.player_id = p.player_id
GROUP BY s.shortlist_id, s.list_name, f.short_name
ORDER BY s.shortlist_id ASC;

-- ----------------------------------------------------------------------------
-- Query 8: INSERT — Record a New Simulated Auction Bid
-- Purpose : Persists a new bid in auction_bids (mirrors POST action=bid in
--           api/auction.php).
-- ----------------------------------------------------------------------------
INSERT INTO auction_bids (bid_id, player_id, franchise_id, bid_amount, status, bid_date, is_seeded)
VALUES ('BID-DEMO-01', 'PL013', 'FR010', 5000000.00, 'Pending', CURDATE(), 0);

SELECT * FROM auction_bids WHERE bid_id = 'BID-DEMO-01';

-- ----------------------------------------------------------------------------
-- Query 9: UPDATE — Complete Purchase & Deduct Franchise Remaining Purse
-- Purpose : Atomically deducts the bid amount from the winning franchise's
--           purse and updates the bid status (mirrors POST action=complete).
-- ----------------------------------------------------------------------------
START TRANSACTION;

UPDATE franchises
SET purse_budget = purse_budget - 5000000.00
WHERE franchise_id = 'FR010'
  AND purse_budget >= 5000000.00;

UPDATE auction_bids
SET status = 'Completed'
WHERE bid_id = 'BID-DEMO-01';

COMMIT;

SELECT franchise_id, short_name, purse_budget
FROM franchises
WHERE franchise_id = 'FR010';

-- ----------------------------------------------------------------------------
-- Query 10: DELETE + Purse Restore — Clean Up / Reset Simulated Bid
-- Purpose : Restores the franchise purse and deletes the non-seeded demo bid
--           (mirrors POST action=reset in api/auction.php).
-- ----------------------------------------------------------------------------
START TRANSACTION;

UPDATE franchises
SET purse_budget = purse_budget + 5000000.00
WHERE franchise_id = 'FR010';

DELETE FROM auction_bids
WHERE bid_id = 'BID-DEMO-01'
  AND is_seeded = 0;

COMMIT;

SELECT franchise_id, short_name, purse_budget
FROM franchises
WHERE franchise_id = 'FR010';

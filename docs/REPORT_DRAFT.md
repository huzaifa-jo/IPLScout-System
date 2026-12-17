# CSE311 Database Management Systems — Project Report Draft

**Project Title:** IPLScout: Cricket Auction & Scouting System  
**Environment:** Full-Stack Web Application (HTML5, CSS3, JavaScript, PHP 8.2 `mysqli`, MySQL / MariaDB on XAMPP)  
**Target URL:** `http://localhost/IPLScout-System`

---

## Section 1: Project Goals and Objectives

### 1.1 Problem Statement
Indian Premier League (IPL) franchise recruitment involves high-stakes financial decisions under strict salary-cap ("purse") rules. During a live auction, team analysts, scouts, and franchise managers must rapidly evaluate hundreds of domestic and overseas players, verify historical performance statistics (runs, batting average, strike rate, wickets, bowling economy), consult qualitative scouting evaluations, shortlist priority targets, and place incremental bids without exceeding remaining team budgets.

When this information is scattered across static spreadsheets or unlinked files, decision-makers risk data redundancy, inconsistent squad totals, invalid bids exceeding remaining purse budgets, and loss of traceability between scouting observations and auction outcomes.

### 1.2 Project Goals
The primary goal of **IPLScout** is to design and implement a normalized, relational database-driven web application that models the full IPL scouting and auction lifecycle while demonstrating core Database Management System (DBMS) principles taught in **CSE311**:
1. **Normalized Relational Schema (3NF / BCNF):** Model franchises, players, performance aggregates, auction bids, completed transfers, scouting reports, shortlists, and season archives with strict entity and referential integrity.
2. **Real-Time Multi-Criteria Player Discovery:** Enable fast server-side filtering, sorting, and pagination across 294 player records joined with historical IPL ball-by-ball statistics.
3. **Transactional Auction Simulation:** Enforce realistic auction rules—minimum bid increments, unsold player checks, and remaining purse validation—using atomic MySQL transactions (`INSERT`, `UPDATE`, `DELETE`).
4. **Collaborative Scouting & Player Comparison:** Allow franchises to maintain named shortlists (via a many-to-many junction table), record 1–10 scouting ratings, and compare up to four shortlisted players side by side.
5. **Executive Recruitment Analytics:** Aggregate roster composition, base-price valuation tiers, franchise expenditure, and statistical leaderboards directly from SQL queries.

### 1.3 Expected Outcomes
- A unified, production-style web application hosted on XAMPP (`http://localhost/IPLScout-System`) backed by the `iplscout_db` MySQL database.
- Persistent storage where every bid, completed transfer, purse deduction, scouting report, and shortlist update survives page reloads and updates every view (`Dashboard`, `Franchises`, `Player Profile`, `Analytics`).
- Verified SQL operations showcasing `INNER JOIN`, `LEFT JOIN`, `GROUP BY`, `HAVING`, aggregate functions (`COUNT`, `SUM`, `AVG`, `MAX`), correlated and non-correlated subqueries, and ACID transactions.

---

## Section 2: Project Contribution to Achieving the Goals

IPLScout translates the recruitment objectives into an integrated, eight-module web platform backed by a single normalized database (`iplscout_db`):

### 2.1 Feature Breakdown
| Module | Page & API Endpoint | Contribution to Project Goals |
| :--- | :--- | :--- |
| **Operational Dashboard** | `pages/dashboard.html` & `api/dashboard.php` | Displays live system KPIs (total players, franchises, completed purchases, auction bids, combined remaining purse), latest 5 bids, top performance highlights, franchise spending bars, role distribution, and the latest 5 IPL seasons (`2022–2026`). |
| **Player Market** | `pages/players.html` & `api/players.php` | Provides dynamic server-side search and filtering across 16 parameters (name, role, nationality, availability, min/max age, base price, batting average, strike rate, wickets, economy), 7 sorting modes, and 25-row pagination using prepared statements. |
| **Player Profile** | `pages/player-details.html` & `api/players.php?id=...` | Joins `players`, `current_performance`, and `scouting_reports` + `franchises` to display complete bio/auction metadata, IPL 2008–2024 career aggregates, and scout ratings/notes. |
| **Franchise Directory** | `pages/franchises.html` & `api/franchises.php` | Summarizes all 10 IPL franchises (`CSK`, `MI`, `RCB`, `KKR`, `RR`, `SRH`, `DC`, `PBKS`, `GT`, `LSG`) with live remaining purse (`purse_budget`), acquired player counts, and recorded transfer spending, plus drill-down squad acquisition tables. |
| **Simulated Auction Room** | `pages/auction.html` & `api/auction.php` | Enables real-time bidding on available unsold players (`base_price` or `highest_bid + ₹10,00,000` minimum), transactional purchase completion (`UPDATE franchises`, `INSERT completed_transfers`, `UPDATE auction_bids`), and full auction reset. |
| **Scouting & Shortlists** | `pages/scouting.html` & `api/scouting.php` | Supports creating franchise shortlists, managing shortlist membership (`shortlist_players` M:N table), protecting seeded sample lists, launching side-by-side comparisons, and submitting 1–10 scouting reports. |
| **Player Comparison** | `pages/comparison.html` & `api/comparison.php` | Compares 2 to 4 selected or shortlist-linked players across 11 demographic, financial, and performance attributes using SQL `LEFT JOIN` + `IN (...)`. |
| **Recruitment Analytics** | `pages/analytics.html` & `api/analytics.php` | Computes KPIs, role and nationality distributions, SQL `CASE` base-price bands, franchise spending totals (`HAVING`), top run/wicket leaders, and per-player rank subqueries (`?player=<id>`). |

### 2.2 End-to-End Recruitment Workflow
1. **Discover:** A scout opens **Player Market** (`pages/players.html`), filters for `Available` players by role, nationality, price ceiling, or career economy/strike rate, and opens individual **Player Profiles** (`pages/player-details.html`).
2. **Evaluate:** Using **Scouting** (`pages/scouting.html`) and **Analytics** (`pages/analytics.html`), the recruitment analyst reviews historical 2008–2024 IPL output, inspects run/wicket ranks, and records new scouting ratings (`1.0–10.0`) and tactical notes directly into `scouting_reports`.
3. **Shortlist & Compare:** Target players are grouped into franchise-owned shortlists (`shortlists` + `shortlist_players`), then passed directly to **Player Comparison** (`pages/comparison.html?players=...`) for side-by-side evaluation.
4. **Bid & Acquire:** In the **Auction Room** (`pages/auction.html`), franchise representatives place validated incremental bids (`auction_bids`) and finalize purchases. An atomic SQL transaction deducts the winning amount from `franchises.purse_budget`, inserts the deal into `completed_transfers`, and marks the winning bid `Completed`—immediately updating **Dashboard**, **Franchises**, and **Analytics**.

---

## Section 3: Tools and Technologies Used

| Technology | Role in IPLScout | Where It Is Used |
| :--- | :--- | :--- |
| **HTML5** | Semantic page structure, accessible forms, tables, ARIA status regions, and multi-page navigation | `index.html` and 8 workspace pages in `pages/*.html` |
| **CSS3** | Dark analytical design system (`#07111f` canvas, `#39d98a` accent), Flexbox/Grid layouts, pure-CSS bar charts and `conic-gradient` donut charts, and responsive media queries | 6 modular stylesheets in `css/` (`style.css`, `components.css`, `dashboard.css`, `players.css`, `franchise-auction.css`, `scouting-analytics.css`) |
| **JavaScript (ES6+)** | Asynchronous `fetch()` API calls, DOM rendering, debounced filtering, client-side form validation, and XSS-safe HTML escaping (`escapeHtml`) | `js/app.js`, `js/data-loader.js`, and 8 page controllers in `js/*.js` |
| **PHP 8.2 (`mysqli`)** | Server-side REST-style JSON API, prepared statements (`prepare`/`bind_param`), input validation, and ACID transaction management | `api/db.php` and 7 endpoint scripts (`dashboard.php`, `players.php`, `franchises.php`, `auction.php`, `scouting.php`, `analytics.php`, `comparison.php`) |
| **MySQL / MariaDB** | Normalized 3NF/BCNF relational storage (`InnoDB`, `utf8mb4`), foreign keys, `UNIQUE`/`CHECK` constraints, indexes, and multi-table SQL analytics | `database/iplscout_db.sql` (`iplscout_db` schema + migrated seed data) and `database/showcase_queries.sql` |
| **XAMPP (Apache + MariaDB)** | Local web server and database runtime serving the full-stack application at `http://localhost/IPLScout-System` | Apache HTTP server (`htdocs/IPLScout-System`) and MariaDB daemon (`localhost`, port 3306 / socket) |
| **phpMyAdmin** | Web-based database administration tool used to import `database/iplscout_db.sql`, inspect table structures/FK relations, and run `database/showcase_queries.sql` | Accessed via `http://localhost/phpmyadmin` |
| **GitHub** | Version control, collaborative source hosting, and earlier static frontend prototype preview (`huzaifa-jo.github.io/IPLScout-System`) | Repository history, `README.md`, and backup/collaboration workflow |

---

## Section 4: Updated ER Diagram and Relational Schema

### 4.1 Entity-Relationship (ER) Diagram
The updated ER diagram below reflects the exact implemented schema in `database/iplscout_db.sql`, including the 9 normalized tables across the Auction & Franchise, Scouting & Analytics, and IPL Season Archive domains:

```mermaid
erDiagram
    franchises {
        varchar franchise_id PK
        varchar name UK
        varchar short_name UK
        decimal purse_budget
        char primary_color
    }

    players {
        varchar player_id PK
        varchar name
        tinyint age
        enum role
        decimal base_price
        varchar nationality
        enum availability
        tinyint capped
        tinyint is_overseas
        int auction_lot UK
        varchar source
    }

    current_performance {
        varchar stat_id PK
        varchar player_id FK
        varchar season
        int matches
        int runs
        decimal strike_rate
        decimal batting_avg
        int wickets
        decimal economy
        decimal recent_form_index
        varchar source
    }

    auction_bids {
        varchar bid_id PK
        varchar player_id FK
        varchar franchise_id FK
        decimal bid_amount
        enum status
        date bid_date
        tinyint is_seeded
        timestamp created_at
    }

    completed_transfers {
        varchar deal_id PK
        varchar player_id FK
        varchar franchise_id FK
        decimal final_price
        timestamp deal_date
        tinyint is_seeded
    }

    scouting_reports {
        varchar report_id PK
        varchar player_id FK
        varchar franchise_id FK
        decimal rating
        text notes
        timestamp created_at
    }

    shortlists {
        varchar shortlist_id PK
        varchar franchise_id FK
        varchar list_name
        tinyint is_seeded
        timestamp created_at
    }

    shortlist_players {
        varchar shortlist_id PK,FK
        varchar player_id PK,FK
        timestamp added_at
    }

    season_history {
        smallint season PK
        varchar champion
        varchar runner_up
        varchar orange_cap
        int orange_cap_runs
        varchar purple_cap
        int purple_cap_wickets
        tinyint matches
        varchar source
    }

    franchises ||--o{ auction_bids : "places (1:N)"
    players ||--o{ auction_bids : "targets (1:N)"
    franchises ||--o{ completed_transfers : "buys (1:N)"
    players ||--o| completed_transfers : "acquires (1:0..1)"
    franchises ||--o{ scouting_reports : "submits (1:N)"
    players ||--o{ scouting_reports : "evaluates (1:N)"
    franchises ||--o{ shortlists : "manages (1:N)"
    shortlists ||--o{ shortlist_players : "contains (1:N)"
    players ||--o{ shortlist_players : "listed_in (1:N)"
    players ||--o{ current_performance : "has_stats (1:N)"
```

### 4.2 Relational Schema Specification (3NF / BCNF)
All 9 tables satisfy **Boyce-Codd Normal Form (BCNF)** because every non-trivial functional dependency has a superkey on its left-hand side:

1. **`franchises`** (`franchise_id` **PK**, `name` **UNIQUE**, `short_name` **UNIQUE**, `purse_budget`, `primary_color`)
   - *Constraints:* `purse_budget >= 0`, `primary_color REGEXP '^#[0-9A-Fa-f]{6}$'`
2. **`players`** (`player_id` **PK**, `name`, `age`, `role`, `base_price`, `nationality`, `availability`, `capped`, `is_overseas`, `auction_lot` **UNIQUE**, `source`)
   - *Constraints:* `age BETWEEN 14 AND 55`, `base_price > 0`, `auction_lot IS NULL OR auction_lot > 0`, `role` & `availability` `ENUM`s
3. **`current_performance`** (`stat_id` **PK**, `player_id` **FK**, `season`, `matches`, `runs`, `strike_rate`, `batting_avg`, `wickets`, `economy`, `recent_form_index`, `source`)
   - *Keys & Constraints:* **FK** `player_id` -> `players(player_id)` (`ON DELETE CASCADE ON UPDATE CASCADE`); **UNIQUE** `(player_id, season)`; non-negative `CHECK` constraints on rates/averages and `0 <= recent_form_index <= 100`
4. **`auction_bids`** (`bid_id` **PK**, `player_id` **FK**, `franchise_id` **FK**, `bid_amount`, `status`, `bid_date`, `is_seeded`, `created_at`)
   - *Keys & Constraints:* **FK** `player_id` -> `players(player_id)` (`ON DELETE CASCADE`); **FK** `franchise_id` -> `franchises(franchise_id)` (`ON DELETE RESTRICT`); `bid_amount > 0`; `status ENUM('Pending','Accepted','Completed','Rejected')`
5. **`completed_transfers`** (`deal_id` **PK**, `player_id` **UNIQUE FK**, `franchise_id` **FK**, `final_price`, `deal_date`, `is_seeded`)
   - *Keys & Constraints:* **FK** `player_id` -> `players(player_id)` (`ON DELETE RESTRICT`); **FK** `franchise_id` -> `franchises(franchise_id)` (`ON DELETE RESTRICT`); `UNIQUE(player_id)` enforces at most one transfer deal per player; `final_price > 0`
6. **`scouting_reports`** (`report_id` **PK**, `player_id` **FK**, `franchise_id` **FK**, `rating`, `notes`, `created_at`)
   - *Keys & Constraints:* **FK** `player_id` -> `players(player_id)` (`ON DELETE CASCADE`); **FK** `franchise_id` -> `franchises(franchise_id)` (`ON DELETE CASCADE`); `rating >= 1.0 AND rating <= 10.0`
7. **`shortlists`** (`shortlist_id` **PK**, `franchise_id` **FK**, `list_name`, `is_seeded`, `created_at`)
   - *Keys & Constraints:* **FK** `franchise_id` -> `franchises(franchise_id)` (`ON DELETE CASCADE`); **UNIQUE** `(franchise_id, list_name)`
8. **`shortlist_players`** (`shortlist_id` **PK, FK**, `player_id` **PK, FK**, `added_at`)
   - *Keys:* Composite **PK** `(shortlist_id, player_id)`; **FK** `shortlist_id` -> `shortlists(shortlist_id)` (`ON DELETE CASCADE`); **FK** `player_id` -> `players(player_id)` (`ON DELETE CASCADE`)
9. **`season_history`** (`season` **PK**, `champion`, `runner_up`, `orange_cap`, `orange_cap_runs`, `purple_cap`, `purple_cap_wickets`, `matches`, `source`)
   - *Constraints:* `season >= 2008`, `matches > 0`

[INSERT SCREENSHOT: phpMyAdmin Designer view or Table Structure list of `iplscout_db` showing all 9 tables and foreign key relations]

---

## Section 5: Technical Documentation and Implementation

### 5.1 Three-Tier System Architecture & Module Interaction
IPLScout uses a clean three-tier request/response pipeline:
1. **Presentation Layer (`pages/*.html`, `css/*.css`, `js/*.js`):** Browser views capture user actions (filter changes, bid submissions, purchase completion, shortlist edits, scouting report submissions) and issue asynchronous `fetch()` requests through `js/data-loader.js` (`apiGet`, `apiPost`, `apiDelete`).
2. **Application / API Layer (`api/*.php`):** PHP scripts validate request methods and payloads, invoke `getDbConnection()` from `api/db.php`, bind user parameters safely with `mysqli` prepared statements (`prepare` / `bind_param`), execute relational queries or ACID transactions, and serialize typed JSON back to the frontend.
3. **Database Layer (`iplscout_db` on MySQL/MariaDB):** Enforces schema integrity (`PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `CHECK`) and executes indexed joins, groupings, and subqueries.

### 5.2 Database Connection Module (`api/db.php`)
All backend endpoints include `api/db.php`, which centralizes `mysqli` connection settings for XAMPP, sets `utf8mb4` encoding, enables strict SQL exception reporting, and formats JSON responses cleanly.

```php
<?php
/**
 * Central MySQLi database connection and JSON response helpers for IPLScout.
 */

declare(strict_types=1);

define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_NAME', 'iplscout_db');

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

function setJsonHeaders(): void
{
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    }
}

function sendJson($payload, int $statusCode = 200): void
{
    setJsonHeaders();
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function sendError(string $message, int $statusCode = 400): void
{
    sendJson(['error' => $message], $statusCode);
}

function getDbConnection(): mysqli
{
    try {
        $conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME);
        $conn->set_charset('utf8mb4');
        return $conn;
    } catch (mysqli_sql_exception $e) {
        sendError('Database connection failed: ' . $e->getMessage(), 500);
    }
}
```

**How `db.php` works:**  
- `mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT)` converts silent `mysqli` warnings into catchable `mysqli_sql_exception` objects so constraint errors or connection failures never leak raw HTML errors.  
- `$conn->set_charset('utf8mb4')` ensures Unicode player names and currency symbols (`₹`) transmit intact.  
- `sendJson()` and `sendError()` enforce consistent `application/json` HTTP responses consumed by `parseApiResponse()` in `js/data-loader.js`.

### 5.3 Key SQL Queries, Mechanics, and Expected Outputs

#### Query A: Multi-Table `INNER JOIN` — Live Auction Activity (`api/dashboard.php` & `api/auction.php`)
```sql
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
LIMIT 5;
```
- **How it works:** Joins `auction_bids` to `players` (`b.player_id = p.player_id`) and `franchises` (`b.franchise_id = f.franchise_id`) to resolve foreign keys into human-readable player names and team codes.
- **Result produced:** Returns the 5 most recent bids ordered chronologically (e.g., `BID008` Jasprit Bumrah — `MI` — `₹19,50,00,000` — `Accepted`), powering the Dashboard's *Recent auction activity* panel.

[INSERT SCREENSHOT: Output of Query 1 in phpMyAdmin and Dashboard "Recent auction activity" card]

#### Query B: `LEFT JOIN` with Dynamic Prepared Filters — Player Market (`api/players.php`)
```sql
SELECT
    p.*,
    cp.stat_id, cp.season, cp.matches, cp.runs,
    cp.strike_rate, cp.batting_avg, cp.wickets, cp.economy, cp.recent_form_index
FROM players p
LEFT JOIN current_performance cp ON p.player_id = cp.player_id
WHERE p.role = ? AND cp.wickets IS NOT NULL AND cp.wickets >= ?
ORDER BY COALESCE(cp.wickets, -1) DESC, p.base_price DESC
LIMIT ? OFFSET ?;
```
- **How it works:** Uses a `LEFT JOIN` so all 294 players remain queryable even if an individual player has no IPL 2008–2024 match appearance (`matches = 0`), while `api/players.php` dynamically constructs prepared `?` placeholders (`bind_param`) for up to 16 active filters and allow-listed `ORDER BY` clauses.
- **Result produced:** When filtering `role = 'Bowler'` and `wickets >= 100`, returns the top 5 qualifying bowlers led by Jasprit Bumrah (`168` wickets), Rashid Khan (`149`), Umesh Yadav (`144`), Trent Boult (`121`), and Kagiso Rabada (`120`).

[INSERT SCREENSHOT: Player Market page (`pages/players.html`) displaying filtered bowlers and phpMyAdmin Query 2 result]

#### Query C: `LEFT JOIN` + `GROUP BY` + `HAVING` — Franchise Spending Summary (`api/dashboard.php`, `api/franchises.php`, `api/analytics.php`)
```sql
SELECT
    f.franchise_id,
    f.short_name,
    f.primary_color,
    COALESCE(SUM(ct.final_price), 0) AS amount
FROM franchises f
LEFT JOIN completed_transfers ct ON f.franchise_id = ct.franchise_id
GROUP BY f.franchise_id, f.short_name, f.primary_color
HAVING amount > 0
ORDER BY amount DESC;
```
- **How it works:** Groups completed transfers by franchise (`GROUP BY`), sums `final_price` with `COALESCE(..., 0)` so franchises without deals remain valid in `api/franchises.php`, and applies `HAVING amount > 0` in analytics/dashboard views to rank active spenders.
- **Result produced:** On the seeded dataset, returns `MI` (`₹37,00,00,000`, 2 players), `GT` (`₹34,00,00,000`, 2 players), `KKR` (`₹16,00,00,000`, 1 player), and `RR` (`₹7,50,00,000`, 1 player).

[INSERT SCREENSHOT: Franchise Directory (`pages/franchises.html`) and phpMyAdmin Query 3 result]

#### Query D: Correlated Subquery — Identifying Completable Highest Bids (`api/auction.php`)
```sql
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
ORDER BY b.bid_date DESC, b.created_at DESC, b.bid_id DESC;
```
- **How it works:** Excludes players already sold (`ct.deal_id IS NULL`) and uses a correlated subquery (`WHERE b2.player_id = b.player_id`) to ensure only the current maximum bid for each player appears under *Complete a purchase*.
- **Result produced:** Returns the active leading bids ready for sale completion (`BID003` Nicholas Pooran — LSG — `₹18 Cr`, and `BID004` Jos Buttler — DC — `₹15 Cr`).

#### Query E: Transactional `UPDATE` + `INSERT` — Atomic Purchase Completion (`api/auction.php`)
```php
$conn->begin_transaction();

// 1. Deduct final price from franchise purse (guarded against negative balance)
$updPurse = $conn->prepare('UPDATE franchises SET purse_budget = purse_budget - ? WHERE franchise_id = ? AND purse_budget >= ?');
$updPurse->bind_param('dsd', $bidAmount, $bid['franchise_id'], $bidAmount);
$updPurse->execute();

// 2. Insert completed transfer record
$insDeal = $conn->prepare('INSERT INTO completed_transfers (deal_id, player_id, franchise_id, final_price, is_seeded) VALUES (?, ?, ?, ?, 0)');
$insDeal->bind_param('sssd', $dealId, $bid['player_id'], $bid['franchise_id'], $bidAmount);
$insDeal->execute();

// 3. Mark winning bid as Completed
$updBid = $conn->prepare("UPDATE auction_bids SET status = 'Completed' WHERE bid_id = ?");
$updBid->bind_param('s', $bidId);
$updBid->execute();

$conn->commit();
```
- **How it works:** Wraps the purse deduction, transfer creation, and bid status update inside a single ACID transaction with `SELECT ... FOR UPDATE` row locking. If any step fails or funds are insufficient, `$conn->rollback()` preserves consistency.
- **Result produced:** Persists the purchase permanently in MySQL; reloading `pages/auction.html`, `pages/franchises.html`, or `pages/dashboard.html` immediately reflects the updated purse and squad acquisition.

[INSERT SCREENSHOT: Auction Room (`pages/auction.html`) after placing and completing a bid, showing updated Remaining Purse and Auction History]

#### Query F: Non-Correlated Subquery & Rank Calculation (`api/analytics.php`)
```sql
SELECT
    p.player_id,
    p.name,
    (
        SELECT COUNT(*) + 1
        FROM current_performance cp2
        WHERE (cp2.matches > 0 OR cp2.wickets > 0)
          AND cp2.runs > cp.runs
    ) AS run_rank,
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
WHERE p.player_id = ?;
```
- **How it works:** Computes a player's exact run ranking (`COUNT(*) + 1` of players with strictly higher runs) and checks whether the player outperforms the global IPL run average via a scalar subquery.
- **Result produced:** For `PL003` (Virat Kohli, `8,014` runs), computes `run_rank = 1` and `above_avg_runs = 1`.

[INSERT SCREENSHOT: Analytics page (`pages/analytics.html?player=PL003`) showing donut charts, price bands, and Virat Kohli's insight banner]

#### Query G: M:N Junction Operations (`INSERT` & `DELETE`) — Scouting Shortlists (`api/scouting.php`)
```sql
-- Add a player to a shortlist (M:N junction insert)
INSERT INTO shortlist_players (shortlist_id, player_id) VALUES (?, ?);

-- Remove a player from a user-created shortlist (non-seeded check enforced in PHP)
DELETE FROM shortlist_players WHERE shortlist_id = ? AND player_id = ?;
```
- **How it works:** Maintains many-to-many membership between `shortlists` and `players` via the composite primary key `(shortlist_id, player_id)` and guards `is_seeded = 1` sample shortlists against deletion.
- **Result produced:** Adds or removes player chips in real time on `pages/scouting.html` and enables instant deep-linking to `pages/comparison.html?players=...`.

[INSERT SCREENSHOT: Scouting Workspace (`pages/scouting.html`) with a custom shortlist and newly added scouting report, plus Player Comparison (`pages/comparison.html`)]

[INSERT SCREENSHOT: phpMyAdmin results for `database/showcase_queries.sql` Queries 4, 5, 6, 7, 8, 9, and 10]

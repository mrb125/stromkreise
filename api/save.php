<?php
/**
 * Stromkreise Lab — Ergebnis speichern
 *
 * POST /api/save.php
 * Header: X-API-Key: <key>
 * Body (JSON): {
 *   studentCode,   // Schüler-Code (z.B. "WOLF42")
 *   dsId,          // Doppelstunde (1–12)
 *   track,         // "blackout" | "energy" | "medizin" | "solar" | "raum"
 *   score,         // Anzahl richtige Antworten
 *   maxScore,      // Gesamtanzahl Fragen
 *   percentage,    // 0–100
 *   selfRating,    // Selbsteinschätzung 1–5 (Smileys), optional
 *   completed      // boolean: DS als erledigt markiert?
 * }
 */
require_once __DIR__ . '/db.php';
setCORSHeaders();
// save.php ist bewusst öffentlich — Schüler speichern nur ihre eigenen Daten.
// Lese-Endpunkte (results.php, codes.php) sind durch API-Key geschützt.

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonOut(['error' => 'POST required'], 405);
}

$body = json_decode(file_get_contents('php://input'), true);
if (!$body) jsonOut(['error' => 'Invalid JSON'], 400);

$studentCode = mb_strtoupper(mb_substr(trim($body['studentCode'] ?? ''), 0, 50));
if (!$studentCode) jsonOut(['error' => 'studentCode fehlt'], 400);

$dsId = (int)($body['dsId'] ?? 0);
if (!$dsId || $dsId < 1 || $dsId > 12) jsonOut(['error' => 'dsId ungültig (1–12)'], 400);

$track = trim($body['track'] ?? '');
$validTracks = ['blackout', 'energy', 'medizin', 'solar', 'raum'];
if (!in_array($track, $validTracks)) $track = 'unbekannt';

$db = getDB();

// Schüler-Code validieren (verhindert Spam von Unbekannten)
try {
    $chk = $db->prepare("SELECT 1 FROM student_codes WHERE code = ? LIMIT 1");
    $chk->execute([$studentCode]);
    if (!$chk->fetch()) jsonOut(['error' => 'Unbekannter Code'], 403);
} catch (Exception $e) {
    // student_codes-Tabelle existiert noch nicht → GAST-Modus erlauben
}

// Tabelle anlegen falls noch nicht vorhanden
$db->exec("CREATE TABLE IF NOT EXISTS stromkreise_results (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    student_code VARCHAR(50)  NOT NULL,
    ds_id        TINYINT      NOT NULL,
    track        VARCHAR(20)  NOT NULL DEFAULT '',
    score        TINYINT      NOT NULL DEFAULT 0,
    max_score    TINYINT      NOT NULL DEFAULT 0,
    percentage   TINYINT      NOT NULL DEFAULT 0,
    self_rating  TINYINT      NULL,
    completed    TINYINT(1)   NOT NULL DEFAULT 0,
    created_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_student (student_code),
    INDEX idx_ds (ds_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

$db->prepare("
    INSERT INTO stromkreise_results
        (student_code, ds_id, track, score, max_score, percentage, self_rating, completed, created_at)
    VALUES
        (:student_code, :ds_id, :track, :score, :max_score, :percentage, :self_rating, :completed, NOW())
")->execute([
    ':student_code' => $studentCode,
    ':ds_id'        => $dsId,
    ':track'        => $track,
    ':score'        => max(0, (int)($body['score']      ?? 0)),
    ':max_score'    => max(0, (int)($body['maxScore']    ?? 0)),
    ':percentage'   => min(100, max(0, (int)($body['percentage'] ?? 0))),
    ':self_rating'  => isset($body['selfRating']) ? (int)$body['selfRating'] : null,
    ':completed'    => (bool)($body['completed'] ?? false) ? 1 : 0,
]);

jsonOut(['ok' => true, 'id' => (int)$db->lastInsertId()]);

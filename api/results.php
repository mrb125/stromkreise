<?php
/**
 * Stromkreise Lab — Ergebnisse abrufen (Lehrer-Dashboard)
 *
 * GET /api/results.php?key=<key>
 * Optional: ?student=CODE  oder  ?ds=5  oder  ?track=blackout
 *
 * Gibt zurück: Array von Schülern mit pro DS neuesten Ergebnissen
 */
require_once __DIR__ . '/db.php';
setCORSHeaders();
checkAPIKey();

$db = getDB();

// Tabelle anlegen falls nötig (falls save.php noch nicht aufgerufen wurde)
try {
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
} catch (Exception $e) {}

// ── Filter aufbauen ────────────────────────────────────────────
$where  = [];
$params = [];

if (!empty($_GET['student'])) {
    $where[]  = 'student_code = :student';
    $params[':student'] = mb_substr(mb_strtoupper(trim($_GET['student'])), 0, 50);
}
if (!empty($_GET['ds'])) {
    $where[]  = 'ds_id = :ds';
    $params[':ds'] = (int)$_GET['ds'];
}
if (!empty($_GET['track'])) {
    $where[]  = 'track = :track';
    $params[':track'] = mb_substr(trim($_GET['track']), 0, 20);
}

$sql = 'SELECT * FROM stromkreise_results';
if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
$sql .= ' ORDER BY created_at DESC LIMIT 5000';

$stmt = $db->prepare($sql);
$stmt->execute($params);
$rows = $stmt->fetchAll();

// ── Nach Schülern gruppieren ───────────────────────────────────
$students = [];

foreach ($rows as $row) {
    $code = $row['student_code'];
    if (!isset($students[$code])) {
        $students[$code] = [
            'code'         => $code,
            'track'        => $row['track'],
            'doppelstunden'=> [],        // dsId → neuestes Ergebnis
            'totalScore'   => 0,
            'completedCount'=> 0,
            'lastActivity' => $row['created_at'],
            'status'       => 'active',
        ];
    }
    $st  = &$students[$code];
    $did = (int)$row['ds_id'];

    // Neuestes Ergebnis je DS behalten
    if (!isset($st['doppelstunden'][$did])
        || $row['created_at'] > $st['doppelstunden'][$did]['lastAttempt']) {
        $st['doppelstunden'][$did] = [
            'dsId'         => $did,
            'track'        => $row['track'],
            'score'        => (int)$row['score'],
            'maxScore'     => (int)$row['max_score'],
            'percentage'   => (int)$row['percentage'],
            'selfRating'   => isset($row['self_rating']) ? (int)$row['self_rating'] : null,
            'completed'    => (bool)$row['completed'],
            'lastAttempt'  => $row['created_at'],
            'attemptCount' => ($st['doppelstunden'][$did]['attemptCount'] ?? 0) + 1,
        ];
    }

    $st['lastActivity'] = max($st['lastActivity'], $row['created_at']);
    if ($row['track']) $st['track'] = $row['track']; // letzten Track merken
}

// Summen berechnen
foreach ($students as &$st) {
    $st['totalScore']    = array_sum(array_column($st['doppelstunden'], 'percentage'));
    $st['completedCount']= count(array_filter($st['doppelstunden'], fn($d) => $d['completed']));
    $st['avgScore']      = count($st['doppelstunden'])
        ? round($st['totalScore'] / count($st['doppelstunden']))
        : 0;
    // Array statt Objekt für JSON
    $st['doppelstunden'] = array_values($st['doppelstunden']);
}
unset($st);

// ── Schüler aus student_codes einbeziehen (noch nie aktiv) ────
try {
    $codeRows = $db->query(
        "SELECT code, student_name, created_at FROM student_codes ORDER BY student_name"
    )->fetchAll();
    foreach ($codeRows as $cr) {
        $code = $cr['code'];
        if (!isset($students[$code])) {
            $students[$code] = [
                'code'          => $code,
                'name'          => $cr['student_name'] ?: $code,
                'track'         => null,
                'doppelstunden' => [],
                'totalScore'    => 0,
                'avgScore'      => 0,
                'completedCount'=> 0,
                'lastActivity'  => null,
                'status'        => 'never_active',
                'codeCreatedAt' => $cr['created_at'],
            ];
        } else {
            // Name aus student_codes eintragen falls vorhanden
            if ($cr['student_name']) $students[$code]['name'] = $cr['student_name'];
        }
    }
} catch (Exception $e) {
    // student_codes noch nicht angelegt — kein Problem
}

jsonOut(array_values($students));

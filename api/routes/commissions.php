<?php
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];
$id     = $path_parts[1] ?? null;
$sub    = $path_parts[2] ?? null;
$uid    = $path_parts[3] ?? null;
$CS     = ['admin', 'conseil_syndical'];

function commission_or_404($id): array {
    $stmt = db()->prepare('SELECT * FROM commissions WHERE id = ?');
    $stmt->execute([$id]);
    $c = $stmt->fetch();
    if (!$c) error_response('Commission introuvable', 404);
    return $c;
}

// GET /api/commissions — avec la liste des membres
if ($method === 'GET' && !$id) {
    $user = auth_required();
    require_role($user, $CS);
    $pdo  = db();
    $rows = $pdo->query('SELECT * FROM commissions ORDER BY nom')->fetchAll();
    $mem  = $pdo->query("
        SELECT uc.commission_id, u.id, u.nom, u.prenom, u.email, u.role
        FROM user_commissions uc JOIN users u ON u.id = uc.user_id
        ORDER BY u.nom, u.prenom")->fetchAll();
    $by = [];
    foreach ($mem as $m) { $cid = $m['commission_id']; unset($m['commission_id']); $by[$cid][] = $m; }
    foreach ($rows as &$r) $r['membres'] = $by[$r['id']] ?? [];
    unset($r);
    json_response($rows);
}

// GET /api/commissions/mes-commissions
if ($method === 'GET' && $id === 'mes-commissions') {
    $user = auth_required();
    $stmt = db()->prepare("
        SELECT c.* FROM commissions c
        JOIN user_commissions uc ON c.id = uc.commission_id
        WHERE uc.user_id = ?
    ");
    $stmt->execute([$user['id']]);
    json_response($stmt->fetchAll());
}

// GET /api/commissions/:id/membres
if ($method === 'GET' && $id && $sub === 'membres') {
    $user = auth_required();
    require_role($user, $CS);
    $stmt = db()->prepare("
        SELECT u.id, u.nom, u.prenom, u.email, u.role
        FROM users u JOIN user_commissions uc ON u.id = uc.user_id
        WHERE uc.commission_id = ?
    ");
    $stmt->execute([$id]);
    json_response($stmt->fetchAll());
}

// POST /api/commissions  { nom, description?, gere_travaux? }
if ($method === 'POST' && !$id) {
    $user = auth_required();
    require_role($user, ['admin']);
    $body = get_body();
    require_fields($body, ['nom']);
    $pdo  = db();
    $pdo->prepare('INSERT INTO commissions (nom, description, gere_travaux) VALUES (?, ?, ?)')
        ->execute([trim($body['nom']), $body['description'] ?? null, !empty($body['gere_travaux']) ? 1 : 0]);
    json_response(['id' => (int)$pdo->lastInsertId(), 'message' => 'Commission créée'], 201);
}

// PATCH /api/commissions/:id  { nom?, description?, gere_travaux? }
if ($method === 'PATCH' && $id && !$sub) {
    $user = auth_required();
    require_role($user, ['admin']);
    commission_or_404($id);
    $body = get_body();
    $set = []; $params = [];
    if (array_key_exists('nom', $body)) {
        if (!trim((string)$body['nom'])) error_response('Le nom est requis');
        $set[] = 'nom = ?'; $params[] = trim($body['nom']);
    }
    if (array_key_exists('description', $body))  { $set[] = 'description = ?';  $params[] = $body['description'] ?: null; }
    if (array_key_exists('gere_travaux', $body)) { $set[] = 'gere_travaux = ?'; $params[] = $body['gere_travaux'] ? 1 : 0; }
    if ($set) {
        $params[] = $id;
        db()->prepare('UPDATE commissions SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($params);
    }
    json_response(['message' => 'Commission mise à jour']);
}

// DELETE /api/commissions/:id
if ($method === 'DELETE' && $id && !$sub) {
    $user = auth_required();
    require_role($user, ['admin']);
    commission_or_404($id);
    $pdo = db();
    $used = $pdo->prepare('SELECT COUNT(*) FROM travaux WHERE commission_id = ?');
    $used->execute([$id]);
    if ((int)$used->fetchColumn() > 0) error_response('Des projets de travaux sont rattachés à cette commission : elle ne peut pas être supprimée', 409);
    $pdo->prepare('DELETE FROM user_commissions WHERE commission_id = ?')->execute([$id]);
    $pdo->prepare('DELETE FROM commissions WHERE id = ?')->execute([$id]);
    json_response(['message' => 'Commission supprimée']);
}

// POST /api/commissions/:id/membres  { user_id }
// Règle : seul un membre du conseil syndical (ou un admin) peut être inscrit dans une commission.
if ($method === 'POST' && $id && $sub === 'membres') {
    $user = auth_required();
    require_role($user, ['admin']);
    commission_or_404($id);
    $body = get_body();
    require_fields($body, ['user_id']);
    $stmt = db()->prepare('SELECT id, prenom, nom, role, statut FROM users WHERE id = ?');
    $stmt->execute([$body['user_id']]);
    $target = $stmt->fetch();
    if (!$target) error_response('Utilisateur introuvable', 404);
    if (!in_array($target['role'], $CS, true)) {
        error_response("{$target['prenom']} {$target['nom']} n'est pas membre du conseil syndical : donnez-lui d'abord ce rôle", 400);
    }
    if ($target['statut'] !== 'actif') error_response('Ce compte n\'est pas actif');
    $exists = db()->prepare('SELECT 1 FROM user_commissions WHERE user_id = ? AND commission_id = ?');
    $exists->execute([$target['id'], $id]);
    if (!$exists->fetchColumn()) {
        db()->prepare('INSERT INTO user_commissions (user_id, commission_id) VALUES (?, ?)')->execute([$target['id'], $id]);
    }
    json_response(['message' => 'Membre ajouté']);
}

// DELETE /api/commissions/:id/membres/:userId
if ($method === 'DELETE' && $id && $sub === 'membres' && $uid) {
    $user = auth_required();
    require_role($user, ['admin']);
    db()->prepare('DELETE FROM user_commissions WHERE commission_id = ? AND user_id = ?')->execute([$id, $uid]);
    json_response(['message' => 'Membre retiré']);
}

error_response('Route introuvable', 404);

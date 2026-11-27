<?php
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/mail.php';

$method = $_SERVER['REQUEST_METHOD'];
$sub    = $path_parts[1] ?? null; // 'users'
$id     = $path_parts[2] ?? null;
$action = $path_parts[3] ?? null; // 'valider', 'suspendre', 'role'

// GET /api/admin/users
if ($method === 'GET' && $sub === 'users' && !$id) {
    $user = auth_required();
    require_role($user, ['admin']);
    $pdo = db();
    $where = '1=1'; $params = [];
    if (!empty($_GET['statut'])) { $where .= ' AND statut = ?'; $params[] = $_GET['statut']; }
    $stmt = $pdo->prepare("
        SELECT id, nom, prenom, email, telephone, numero_appartement, role, statut, code_validation, created_at
        FROM users WHERE $where
        ORDER BY statut = 'en_attente' DESC, created_at DESC
    ");
    $stmt->execute($params);
    $users = $stmt->fetchAll();
    $coms = [];
    foreach ($pdo->query('SELECT uc.user_id, c.nom FROM user_commissions uc JOIN commissions c ON c.id = uc.commission_id ORDER BY c.nom') as $r) {
        $coms[$r['user_id']][] = $r['nom'];
    }
    foreach ($users as &$u) $u['commissions'] = $coms[$u['id']] ?? [];
    unset($u);
    json_response($users);
}

// PATCH /api/admin/users/:id/valider
if ($method === 'PATCH' && $sub === 'users' && $id && $action === 'valider') {
    $user = auth_required();
    require_role($user, ['admin']);
    $pdo = db();

    $stmt = $pdo->prepare('SELECT nom, prenom, email FROM users WHERE id = ?');
    $stmt->execute([$id]);
    $target = $stmt->fetch();

    $pdo->prepare("UPDATE users SET statut = 'actif', code_validation = NULL WHERE id = ?")->execute([$id]);

    if ($target) mail_compte_valide($target);

    json_response(['message' => 'Compte validé']);
}

// PATCH /api/admin/users/:id/suspendre
if ($method === 'PATCH' && $sub === 'users' && $id && $action === 'suspendre') {
    $user = auth_required();
    require_role($user, ['admin']);
    db()->prepare("UPDATE users SET statut = 'suspendu' WHERE id = ?")->execute([$id]);
    json_response(['message' => 'Compte suspendu']);
}

// PATCH /api/admin/users/:id/role
if ($method === 'PATCH' && $sub === 'users' && $id && $action === 'role') {
    $user = auth_required();
    require_role($user, ['admin']);
    $body = get_body();
    if (!in_array($body['role'] ?? '', ['admin', 'conseil_syndical', 'résident'])) {
        error_response('Rôle invalide');
    }
    $pdo = db();
    $pdo->prepare('UPDATE users SET role = ? WHERE id = ?')->execute([$body['role'], $id]);
    // Une commission ne compte que des membres du conseil syndical
    $retire = 0;
    if ($body['role'] === 'résident') {
        $del = $pdo->prepare('DELETE FROM user_commissions WHERE user_id = ?');
        $del->execute([$id]);
        $retire = $del->rowCount();
    }
    json_response(['message' => 'Rôle mis à jour' . ($retire ? " — retiré de $retire commission(s)" : ''), 'commissions_retirees' => $retire]);
}

// DELETE /api/admin/users/:id
if ($method === 'DELETE' && $sub === 'users' && $id) {
    $user = auth_required();
    require_role($user, ['admin']);
    if ((int)$id === (int)$user['id']) error_response('Impossible de supprimer votre propre compte');
    db()->prepare('DELETE FROM user_commissions WHERE user_id = ?')->execute([$id]);
    db()->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
    json_response(['message' => 'Utilisateur supprimé']);
}

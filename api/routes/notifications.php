<?php
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';

$method = $_SERVER['REQUEST_METHOD'];
$id     = $path_parts[1] ?? null;
$action = $path_parts[2] ?? null;
$user   = auth_required();
$pdo    = db();

// GET /api/notifications — 30 dernières + compteur non lues
if ($method === 'GET' && !$id) {
    $stmt = $pdo->prepare("
        SELECT n.*, t.titre AS travaux_titre
        FROM notifications n LEFT JOIN travaux t ON n.travaux_id = t.id
        WHERE n.user_id = ?
        ORDER BY n.created_at DESC, n.id DESC
        LIMIT 30
    ");
    $stmt->execute([$user['id']]);
    $count = $pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND lu = 0');
    $count->execute([$user['id']]);
    json_response(['non_lues' => (int)$count->fetchColumn(), 'items' => $stmt->fetchAll()]);
}

// PATCH /api/notifications/tout-lu
if ($method === 'PATCH' && $id === 'tout-lu') {
    $pdo->prepare('UPDATE notifications SET lu = 1 WHERE user_id = ? AND lu = 0')->execute([$user['id']]);
    json_response(['message' => 'Notifications marquées comme lues']);
}

// PATCH /api/notifications/:id/lu
if ($method === 'PATCH' && $id && $action === 'lu') {
    $pdo->prepare('UPDATE notifications SET lu = 1 WHERE id = ? AND user_id = ?')->execute([$id, $user['id']]);
    json_response(['message' => 'Notification lue']);
}

error_response('Route introuvable', 404);

<?php
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/mail.php';

$method = $_SERVER['REQUEST_METHOD'];
$id     = $path_parts[2] ?? null;
$action = $path_parts[3] ?? null;

// GET /api/annonces
if ($method === 'GET' && !$id) {
    $user = auth_required();
    $pdo  = db();
    if ($user['role'] === 'admin') {
        $rows = $pdo->query("
            SELECT a.*, u.nom AS auteur_nom
            FROM annonces a JOIN users u ON a.auteur_id = u.id
            ORDER BY a.created_at DESC
        ")->fetchAll();
    } else {
        $stmt = $pdo->prepare("
            SELECT a.*, u.nom AS auteur_nom
            FROM annonces a JOIN users u ON a.auteur_id = u.id
            WHERE a.statut = 'publiée' OR a.auteur_id = ?
            ORDER BY a.created_at DESC
        ");
        $stmt->execute([$user['id']]);
        $rows = $stmt->fetchAll();
    }
    json_response($rows);
}

// POST /api/annonces
if ($method === 'POST' && !$id) {
    $user = auth_required();
    $body = get_body();
    require_fields($body, ['titre', 'contenu']);

    $pdo  = db();
    $stmt = $pdo->prepare("
        INSERT INTO annonces (titre, contenu, categorie, auteur_id)
        VALUES (?, ?, ?, ?)
    ");
    $stmt->execute([$body['titre'], $body['contenu'], $body['categorie'] ?? 'vente', $user['id']]);
    json_response(['message' => 'Annonce soumise, en attente de validation'], 201);
}

// PATCH /api/annonces/:id/valider
if ($method === 'PATCH' && $id && $action === 'valider') {
    $user = auth_required();
    require_role($user, ['admin']);
    $body = get_body();
    if (!in_array($body['statut'] ?? '', ['publiée', 'rejetée'])) {
        error_response('Statut invalide');
    }

    $pdo  = db();
    $pdo->prepare('UPDATE annonces SET statut = ? WHERE id = ?')->execute([$body['statut'], $id]);

    // Notif si publiée
    if ($body['statut'] === 'publiée') {
        $annonce = $pdo->prepare("SELECT a.*, u.nom AS auteur_nom FROM annonces a JOIN users u ON a.auteur_id = u.id WHERE a.id = ?");
        $annonce->execute([$id]);
        $ann = $annonce->fetch();
        $abonnes = $pdo->query("SELECT email FROM users WHERE notif_annonces = 1 AND statut = 'actif'")->fetchAll();
        if ($abonnes && $ann) mail_nouvelle_annonce($ann, $abonnes);
    }

    json_response(['message' => 'Annonce ' . $body['statut']]);
}

// DELETE /api/annonces/:id
if ($method === 'DELETE' && $id) {
    $user = auth_required();
    $pdo  = db();
    $stmt = $pdo->prepare('SELECT auteur_id FROM annonces WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) error_response('Annonce introuvable', 404);
    if ($row['auteur_id'] !== $user['id'] && $user['role'] !== 'admin') {
        error_response('Accès interdit', 403);
    }
    $pdo->prepare('DELETE FROM annonces WHERE id = ?')->execute([$id]);
    json_response(['message' => 'Annonce supprimée']);
}

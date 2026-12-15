<?php
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/jwt.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/mail.php';
require_once __DIR__ . '/../helpers/travaux.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $path_parts[1] ?? '';

// POST /api/auth/inscription
if ($method === 'POST' && $action === 'inscription') {
    $body = get_body();
    require_fields($body, ['nom', 'prenom', 'email', 'password', 'numero_appartement']);

    if (!preg_match('/^\d{1,2}[AB]\d{1,3}$/i', $body['numero_appartement'])) {
        error_response('Format appartement invalide (ex: 9B6)');
    }

    $pdo = db();
    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ?');
    $stmt->execute([$body['email']]);
    if ($stmt->fetch()) error_response('Email déjà utilisé', 409);

    $hash = password_hash($body['password'], PASSWORD_BCRYPT);
    $code = str_pad(rand(1000, 9999), 4, '0', STR_PAD_LEFT);
    $appt = strtoupper($body['numero_appartement']);

    $stmt = $pdo->prepare("
        INSERT INTO users (nom, prenom, email, password_hash, telephone, numero_appartement, role, statut, code_validation)
        VALUES (?, ?, ?, ?, ?, ?, 'résident', 'en_attente', ?)
    ");
    $stmt->execute([$body['nom'], $body['prenom'], $body['email'], $hash,
        $body['telephone'] ?? null, $appt, $code]);

    mail_validation_code([
        'nom' => $body['nom'], 'prenom' => $body['prenom'],
        'email' => $body['email'], 'code_validation' => $code,
    ]);

    $admins = $pdo->prepare("SELECT email FROM users WHERE role = 'admin' AND statut = 'actif'");
    $admins->execute();
    $admins = $admins->fetchAll();
    if ($admins) {
        mail_nouvel_inscrit([
            'nom' => $body['nom'], 'prenom' => $body['prenom'],
            'email' => $body['email'], 'numero_appartement' => $appt,
        ], $admins);
    }

    json_response(['message' => "Inscription réussie. Consultez votre email pour obtenir votre code d'activation."], 201);
}

// POST /api/auth/login
if ($method === 'POST' && $action === 'login') {
    $body = get_body();
    require_fields($body, ['email', 'password']);

    $pdo = db();
    $stmt = $pdo->prepare('SELECT * FROM users WHERE email = ?');
    $stmt->execute([$body['email']]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($body['password'], $user['password_hash'])) {
        error_response('Identifiants incorrects', 401);
    }
    if ($user['statut'] === 'en_attente') error_response('Compte en attente de validation.', 403);
    if ($user['statut'] === 'suspendu')   error_response('Compte suspendu.', 403);

    $payload = [
        'id' => $user['id'], 'nom' => $user['nom'], 'prenom' => $user['prenom'],
        'email' => $user['email'], 'role' => $user['role'],
    ];
    $token = jwt_encode($payload);
    $payload['acces_travaux'] = is_membre_travaux($payload);
    json_response(['token' => $token, 'user' => $payload]);
}

// GET /api/auth/me
if ($method === 'GET' && $action === 'me') {
    $user = auth_required();
    $user['acces_travaux'] = is_membre_travaux($user);
    json_response($user);
}

// PATCH /api/auth/preferences
if ($method === 'PATCH' && $action === 'preferences') {
    $user = auth_required();
    $body = get_body();
    $pdo  = db();
    // Seuls les réglages envoyés sont modifiés.
    $set = []; $params = [];
    foreach (['notif_bulletins', 'notif_annonces', 'notif_travaux', 'notif_relecture'] as $k) {
        if (array_key_exists($k, $body)) { $set[] = "$k = ?"; $params[] = $body[$k] ? 1 : 0; }
    }
    if ($set) {
        $params[] = $user['id'];
        $pdo->prepare('UPDATE users SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($params);
    }
    json_response(['message' => 'Préférences mises à jour']);
}

// GET /api/auth/preferences
if ($method === 'GET' && $action === 'preferences') {
    $user = auth_required();
    $pdo  = db();
    $stmt = $pdo->prepare('SELECT notif_bulletins, notif_annonces, notif_travaux, notif_relecture FROM users WHERE id = ?');
    $stmt->execute([$user['id']]);
    json_response($stmt->fetch());
}

<?php
require_once __DIR__ . '/jwt.php';
require_once __DIR__ . '/response.php';

function auth_required(): array {
    $headers = getallheaders();
    $auth = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    if (!preg_match('/^Bearer\s+(.+)$/i', $auth, $m)) {
        error_response('Token manquant', 401);
    }
    $user = jwt_decode($m[1]);
    if (!$user) error_response('Session expirée, reconnectez-vous', 401);
    return $user;
}

function require_role(array $user, array $roles): void {
    if (!in_array($user['role'], $roles)) {
        error_response('Accès interdit', 403);
    }
}

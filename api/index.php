<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/helpers/response.php';

// ─── CORS ───
header('Access-Control-Allow-Origin: ' . FRONTEND_URL);
header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

// ─── Routing ───
$uri        = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri        = rtrim(preg_replace('#^/api#', '', $uri), '/');
$path_parts = explode('/', ltrim($uri, '/'));
$resource   = $path_parts[0] ?? '';

try {
    switch ($resource) {
        case 'auth':        require __DIR__ . '/routes/auth.php';        break;
        case 'bulletins':   require __DIR__ . '/routes/bulletins.php';   break;
        case 'annonces':    require __DIR__ . '/routes/annonces.php';    break;
        case 'travaux':     require __DIR__ . '/routes/travaux.php';     break;
        case 'commissions': require __DIR__ . '/routes/commissions.php'; break;
        case 'admin':       require __DIR__ . '/routes/admin.php';       break;
        case 'notifications': require __DIR__ . '/routes/notifications.php'; break;
        case 'contacts':      require __DIR__ . '/routes/contacts.php';      break;
        case 'health':      json_response(['status' => 'ok']);           break;
        case 'uploads':
            // Accès direct désactivé : devis, factures et photos sont servis par
            // des routes authentifiées (/api/travaux/:id/documents/:docId, /journal/photos/:photoId).
            error_response('Fichier introuvable', 404);
        default:            error_response('Route introuvable', 404);
    }
} catch (PDOException $e) {
    error_log('DB Error: ' . $e->getMessage());
    error_response('Erreur base de données', 500);
} catch (Throwable $e) {
    error_log('Error: ' . $e->getMessage());
    error_response('Erreur serveur', 500);
}

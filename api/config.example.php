<?php
// Modèle à copier en config.php, puis à remplir.
// config.php contient des secrets : il est exclu de Git (.gitignore).

define('DB_HOST', '');
define('DB_PORT', 3306);
define('DB_NAME', '');
define('DB_USER', '');
define('DB_PASS', '');

// Générer avec : php -r "echo bin2hex(random_bytes(32));"
define('JWT_SECRET', '');
define('JWT_EXPIRY', 7 * 24 * 3600); // 7 jours

define('MAIL_FROM', '');
define('MAIL_FROM_NAME', 'Les Tours Érard');
define('MAIL_HOST', '');
define('MAIL_PORT', 587);
define('MAIL_HOST_USER', '');
define('MAIL_HOST_PASSWORD', '');

define('UPLOADS_DIR', __DIR__ . '/uploads');
define('UPLOADS_URL', '/api/uploads'); // URL publique

define('FRONTEND_URL', 'https://tours-erard.costadoat.fr');

ini_set('display_errors', 0);
ini_set('display_startup_errors', 0);
error_reporting(E_ALL);

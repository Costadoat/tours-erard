<?php
/**
 * Logique métier du suivi des travaux :
 * étapes du workflow, droits d'accès, votants, historique et notifications.
 */
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/response.php';
require_once __DIR__ . '/mail.php';

// ─── Étapes du workflow (ordre chronologique) ──────────────────────────────
const TRAVAUX_ETAPES = [
    'projet'    => 'Projet',
    'devis'     => 'Collecte des devis',
    'vote'      => 'Vote de la commission',
    'valide'    => 'Devis retenu',
    'transmis'  => 'Transmis au gestionnaire',
    'planifie'  => 'Planifié',
    'en_cours'  => 'Travaux en cours',
    'reception' => 'Réception & factures',
    'termine'   => 'Clôturé',
];

function now_sql(): string { return date('Y-m-d H:i:s'); }

function etape_index(string $etape): int {
    $i = array_search($etape, array_keys(TRAVAUX_ETAPES), true);
    return $i === false ? 0 : $i;
}

function etape_label(string $etape): string {
    return TRAVAUX_ETAPES[$etape] ?? $etape;
}

/** Correspondance avec les anciennes colonnes `statut` / `terminé` (compatibilité). */
function etape_to_statut(string $etape): array {
    if ($etape === 'en_cours') return ['en_cours', 0];
    if ($etape === 'reception') return ['terminé', 0];
    if ($etape === 'termine')   return ['terminé', 1];
    return ['planifié', 0];
}

function is_cs(array $user): bool {
    return in_array($user['role'] ?? '', ['admin', 'conseil_syndical'], true);
}

function h(?string $s): string {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

function format_euros($montant): string {
    if ($montant === null || $montant === '') return '—';
    return number_format((float)$montant, 2, ',', ' ') . ' €';
}

function format_date_fr(?string $date): string {
    if (!$date) return '—';
    $ts = strtotime($date);
    return $ts ? date('d/m/Y', $ts) : $date;
}

// ─── Accès ─────────────────────────────────────────────────────────────────

function user_commission_ids(int $user_id): array {
    $stmt = db()->prepare('SELECT commission_id FROM user_commissions WHERE user_id = ?');
    $stmt->execute([$user_id]);
    return array_map('intval', array_column($stmt->fetchAll(), 'commission_id'));
}

function travaux_fetch(int $id): ?array {
    $stmt = db()->prepare("
        SELECT t.*, c.nom AS commission_nom, u.nom AS createur_nom, u.prenom AS createur_prenom
        FROM travaux t
        LEFT JOIN commissions c ON t.commission_id = c.id
        LEFT JOIN users u ON t.created_by = u.id
        WHERE t.id = ?
    ");
    $stmt->execute([$id]);
    return $stmt->fetch() ?: null;
}

/** Membre (actif, du conseil syndical) d'une commission qui gère les travaux ? */
function is_membre_travaux(array $user): bool {
    static $cache = [];
    $uid = (int)($user['id'] ?? 0);
    if (!isset($cache[$uid])) {
        $stmt = db()->prepare("
            SELECT 1 FROM user_commissions uc
            JOIN commissions c ON c.id = uc.commission_id AND c.gere_travaux = 1
            JOIN users u ON u.id = uc.user_id AND u.statut = 'actif' AND u.role IN ('admin', 'conseil_syndical')
            WHERE uc.user_id = ? LIMIT 1");
        $stmt->execute([$uid]);
        $cache[$uid] = (bool)$stmt->fetchColumn();
    }
    return $cache[$uid];
}

/** Réponse 403 si l'utilisateur n'est pas membre de la commission travaux. */
function require_membre_travaux(array $user): void {
    if (!is_membre_travaux($user)) error_response('Réservé aux membres de la commission travaux', 403);
}

/** Commission travaux par défaut (pour rattacher les nouveaux projets). */
function commission_travaux_id(): ?int {
    $id = db()->query('SELECT id FROM commissions WHERE gere_travaux = 1 ORDER BY id LIMIT 1')->fetchColumn();
    return $id ? (int)$id : null;
}

function travaux_can_access(array $user, array $t): bool {
    return is_membre_travaux($user);
}

/**
 * Charge un projet et vérifie l'accès.
 * 404 (et non 403) pour ne pas déconnecter l'utilisateur côté front et ne rien divulguer.
 */
function travaux_require(array $user, $id): array {
    $t = travaux_fetch((int)$id);
    if (!$t || !travaux_can_access($user, $t)) error_response('Projet de travaux introuvable', 404);
    return $t;
}

// ─── Votants & destinataires ──────────────────────────────────────────────

/** Votants : les membres de la commission travaux (membres actifs du conseil syndical). */
function travaux_votants(array $t): array {
    $stmt = db()->prepare("
        SELECT DISTINCT u.id, u.nom, u.prenom, u.email, u.notif_travaux
        FROM users u
        JOIN user_commissions uc ON u.id = uc.user_id
        JOIN commissions c ON c.id = uc.commission_id AND c.gere_travaux = 1
        WHERE u.statut = 'actif' AND u.role IN ('admin', 'conseil_syndical')
        ORDER BY u.nom, u.prenom
    ");
    $stmt->execute();
    return $stmt->fetchAll();
}

function travaux_is_votant(array $user, array $t): bool {
    return in_array((int)$user['id'], array_map('intval', array_column(travaux_votants($t), 'id')), true);
}

/** Personnes à notifier : votants + créateur du projet. */
function travaux_destinataires(array $t): array {
    $dest = [];
    foreach (travaux_votants($t) as $u) $dest[(int)$u['id']] = $u;
    if ($t['created_by'] && !isset($dest[(int)$t['created_by']])) {
        $stmt = db()->prepare("SELECT id, nom, prenom, email, notif_travaux FROM users WHERE id = ? AND statut = 'actif'");
        $stmt->execute([$t['created_by']]);
        if ($u = $stmt->fetch()) $dest[(int)$u['id']] = $u;
    }
    return array_values($dest);
}

// ─── Changement d'étape ───────────────────────────────────────────────────

function travaux_set_etape(int $id, string $etape): void {
    if (!isset(TRAVAUX_ETAPES[$etape])) error_response('Étape inconnue : ' . $etape);
    [$statut, $termine] = etape_to_statut($etape);
    db()->prepare('UPDATE travaux SET etape = ?, statut = ?, `terminé` = ? WHERE id = ?')
        ->execute([$etape, $statut, $termine, $id]);
}

// ─── Historique + notifications ───────────────────────────────────────────

/**
 * Enregistre un événement dans l'historique du projet, crée une notification
 * in-app pour chaque membre concerné (sauf l'auteur) et envoie un email à ceux
 * qui ont activé la préférence « travaux ».
 *
 * @param int[]|null $only_user_ids  restreint les destinataires (ex. relance des non-votants)
 */
function travaux_evenement(array $t, array $actor, string $type, string $message,
                           bool $notifier = true, ?array $only_user_ids = null, string $details_html = ''): void {
    $pdo = db();
    $pdo->prepare('INSERT INTO travaux_historique (travaux_id, user_id, type, message, created_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([$t['id'], $actor['id'] ?? null, $type, mb_substr($message, 0, 500), now_sql()]);

    if (!$notifier) return;

    $lien = '/travaux/' . $t['id'];
    $ins  = $pdo->prepare('INSERT INTO notifications (user_id, travaux_id, type, message, lien, lu, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)');
    $auteur = trim(($actor['prenom'] ?? '') . ' ' . ($actor['nom'] ?? ''));

    foreach (travaux_destinataires($t) as $u) {
        if ((int)$u['id'] === (int)($actor['id'] ?? 0)) continue;
        if ($only_user_ids !== null && !in_array((int)$u['id'], $only_user_ids, true)) continue;

        $ins->execute([$u['id'], $t['id'], $type, mb_substr($message, 0, 500), $lien, now_sql()]);
        if ((int)($u['notif_travaux'] ?? 1) === 1 && !empty($u['email'])) {
            mail_travaux_notification($u, $t, $message, $auteur, $details_html);
        }
    }
}

// ─── Fichiers ─────────────────────────────────────────────────────────────

function safe_extension(string $name): string {
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    return preg_match('/^[a-z0-9]{1,5}$/', $ext) ? $ext : 'bin';
}

function send_file_download(string $path, string $download_name, bool $inline = false): void {
    if (!is_file($path)) error_response('Fichier introuvable', 404);
    if (ob_get_level()) ob_end_clean();
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime  = finfo_file($finfo, $path);
    finfo_close($finfo);
    $ascii = preg_replace('/[^A-Za-z0-9._-]/', '_', $download_name);
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . filesize($path));
    header('Cache-Control: private, max-age=3600');
    header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment')
        . '; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($download_name));
    readfile($path);
    exit;
}

<?php
/**
 * Comptes rendus du conseil syndical & actualités.
 *  - visibilite = 'cs'        : brouillon, lisible uniquement par le conseil syndical
 *  - visibilite = 'residents' : publié, lisible par tous les utilisateurs connectés
 */
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/mail.php';

$method = $_SERVER['REQUEST_METHOD'];
$id     = $path_parts[1] ?? null;
$action = $path_parts[2] ?? null;
$CS     = ['admin', 'conseil_syndical'];
$CATEGORIES = ['CR_réunion', 'actualité', 'autre'];

$user  = auth_required();
$is_cs = in_array($user['role'], $CS, true);
$pdo   = db();

function bulletin_or_404(PDO $pdo, $id, bool $is_cs): array {
    $stmt = $pdo->prepare('SELECT * FROM bulletins WHERE id = ?');
    $stmt->execute([$id]);
    $b = $stmt->fetch();
    if (!$b || (!$is_cs && $b['visibilite'] !== 'residents')) error_response('Compte rendu introuvable', 404);
    return $b;
}

function bulletin_date($v): ?string {
    if ($v === null || $v === '') return null;
    $v = substr((string)$v, 0, 10);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) error_response('Date invalide');
    return $v;
}

/** Email aux abonnés + publication. */
function publier_bulletin(PDO $pdo, array $b): void {
    $pdo->prepare("UPDATE bulletins SET visibilite = 'residents', publie_at = ? WHERE id = ?")
        ->execute([date('Y-m-d H:i:s'), $b['id']]);
    $abonnes = $pdo->query("SELECT email FROM users WHERE notif_bulletins = 1 AND statut = 'actif'")->fetchAll();
    if ($abonnes) {
        mail_nouveau_bulletin([
            'titre'   => htmlspecialchars($b['titre'], ENT_QUOTES, 'UTF-8'),
            'contenu' => nl2br(htmlspecialchars(mb_strimwidth($b['contenu'], 0, 1200, '…'), ENT_QUOTES, 'UTF-8')),
        ], $abonnes);
    }
}

/** Prévient le conseil syndical qu'un brouillon est à relire (notification in-app). */
function notifier_cs_brouillon(PDO $pdo, array $auteur, int $bulletin_id, string $titre): void {
    $stmt = $pdo->prepare("SELECT id FROM users WHERE role IN ('admin', 'conseil_syndical') AND statut = 'actif' AND id <> ?");
    $stmt->execute([$auteur['id']]);
    $ins = $pdo->prepare('INSERT INTO notifications (user_id, travaux_id, type, message, lien, lu, created_at) VALUES (?, NULL, ?, ?, ?, 0, ?)');
    $nom = trim(($auteur['prenom'] ?? '') . ' ' . ($auteur['nom'] ?? ''));
    foreach ($stmt->fetchAll() as $u) {
        $ins->execute([$u['id'], 'cr_brouillon', mb_substr("Compte rendu à relire (privé CS) : $titre — par $nom", 0, 500), '/comptes-rendus#cr-' . $bulletin_id, date('Y-m-d H:i:s')]);
    }
}

// GET /api/bulletins — publiés pour tous ; brouillons en plus pour le CS
if ($method === 'GET' && !$id) {
    $sql = "SELECT b.*, u.nom AS auteur_nom, u.prenom AS auteur_prenom
            FROM bulletins b LEFT JOIN users u ON b.auteur_id = u.id";
    if (!$is_cs) $sql .= " WHERE b.visibilite = 'residents'";
    else $pdo->prepare("UPDATE notifications SET lu = 1 WHERE user_id = ? AND type = 'cr_brouillon' AND lu = 0")->execute([$user['id']]);
    $sql .= " ORDER BY (b.visibilite = 'cs') DESC, COALESCE(b.date_reunion, b.publie_at, b.created_at) DESC, b.id DESC";
    json_response($pdo->query($sql)->fetchAll());
}

// GET /api/bulletins/:id
if ($method === 'GET' && $id) {
    $b = bulletin_or_404($pdo, $id, $is_cs);
    json_response($b);
}

// POST /api/bulletins  { titre, contenu, categorie, date_reunion?, publier? }
if ($method === 'POST' && !$id) {
    require_role($user, $CS);
    $body = get_body();
    require_fields($body, ['titre', 'contenu']);
    $categorie = in_array($body['categorie'] ?? '', $CATEGORIES, true) ? $body['categorie'] : 'actualité';
    $publier   = !empty($body['publier']);

    $pdo->prepare("
        INSERT INTO bulletins (titre, contenu, categorie, auteur_id, visibilite, date_reunion, created_at)
        VALUES (?, ?, ?, ?, 'cs', ?, ?)
    ")->execute([trim($body['titre']), $body['contenu'], $categorie, $user['id'], bulletin_date($body['date_reunion'] ?? null), date('Y-m-d H:i:s')]);
    $bid = (int)$pdo->lastInsertId();
    $b   = bulletin_or_404($pdo, $bid, true);

    if ($publier) {
        publier_bulletin($pdo, $b);
        json_response(['id' => $bid, 'message' => 'Publié : visible par tous les résidents connectés'], 201);
    }
    notifier_cs_brouillon($pdo, $user, $bid, $b['titre']);
    json_response(['id' => $bid, 'message' => 'Enregistré en privé : visible uniquement par le conseil syndical'], 201);
}

// PATCH /api/bulletins/:id  { titre?, contenu?, categorie?, date_reunion? }
if ($method === 'PATCH' && $id && !$action) {
    require_role($user, $CS);
    bulletin_or_404($pdo, $id, true);
    $body = get_body();
    $set = []; $params = [];
    if (array_key_exists('titre', $body)) {
        if (!trim((string)$body['titre'])) error_response('Le titre est requis');
        $set[] = 'titre = ?'; $params[] = trim($body['titre']);
    }
    if (array_key_exists('contenu', $body)) {
        if (!trim((string)$body['contenu'])) error_response('Le contenu est requis');
        $set[] = 'contenu = ?'; $params[] = $body['contenu'];
    }
    if (array_key_exists('categorie', $body) && in_array($body['categorie'], $CATEGORIES, true)) { $set[] = 'categorie = ?'; $params[] = $body['categorie']; }
    if (array_key_exists('date_reunion', $body)) { $set[] = 'date_reunion = ?'; $params[] = bulletin_date($body['date_reunion']); }
    if ($set) {
        $set[] = 'updated_at = ?'; $params[] = date('Y-m-d H:i:s');
        $params[] = $id;
        $pdo->prepare('UPDATE bulletins SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($params);
    }
    json_response(['message' => 'Modifications enregistrées']);
}

// PATCH /api/bulletins/:id/publier — rend visible à tous les résidents connectés
if ($method === 'PATCH' && $id && $action === 'publier') {
    require_role($user, $CS);
    $b = bulletin_or_404($pdo, $id, true);
    if ($b['visibilite'] === 'residents') error_response('Déjà publié', 409);
    publier_bulletin($pdo, $b);
    json_response(['message' => 'Publié : visible par tous les résidents connectés']);
}

// PATCH /api/bulletins/:id/depublier — repasse en privé (conseil syndical)
if ($method === 'PATCH' && $id && $action === 'depublier') {
    require_role($user, $CS);
    $b = bulletin_or_404($pdo, $id, true);
    if ($b['visibilite'] === 'cs') error_response('Déjà privé', 409);
    $pdo->prepare("UPDATE bulletins SET visibilite = 'cs' WHERE id = ?")->execute([$id]);
    json_response(['message' => 'Repassé en privé : visible uniquement par le conseil syndical']);
}

// DELETE /api/bulletins/:id — admin, ou l'auteur tant que c'est un brouillon
if ($method === 'DELETE' && $id) {
    require_role($user, $CS);
    $b = bulletin_or_404($pdo, $id, true);
    $auteur_brouillon = $b['visibilite'] === 'cs' && (int)$b['auteur_id'] === (int)$user['id'];
    if ($user['role'] !== 'admin' && !$auteur_brouillon) error_response('Seul un administrateur peut supprimer un compte rendu publié', 403);
    $pdo->prepare('DELETE FROM bulletins WHERE id = ?')->execute([$id]);
    json_response(['message' => 'Supprimé']);
}

error_response('Route introuvable', 404);

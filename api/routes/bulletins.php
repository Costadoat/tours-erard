<?php
/**
 * Comptes rendus du conseil syndical & actualités.
 *  - visibilite = 'cs'        : brouillon, lisible uniquement par le conseil syndical
 *  - visibilite = 'residents' : publié, lisible par tous les utilisateurs connectés
 * L'auteur n'est communiqué qu'au conseil syndical.
 */
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/mail.php';
require_once __DIR__ . '/../helpers/cr.php';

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

function bulletin_salle($v): ?string {
    $v = trim((string)($v ?? ''));
    return $v === '' ? null : mb_substr($v, 0, 150);
}

/** Retire ce que les résidents ne doivent pas voir (l'auteur, le suivi de relecture). */
function bulletin_pour(array $b, bool $is_cs): array {
    if (!$is_cs) unset($b['auteur_id'], $b['auteur_nom'], $b['auteur_prenom'], $b['relecture_annoncee_at'],
                       $b['relecture_annoncee_par'], $b['relecture_nb_envois'], $b['relecture_par_nom'], $b['relecture_par_prenom']);
    return $b;
}

/** Email « compte rendu à relire » envoyé à chaque membre du conseil (un email par personne). */
function mail_relecture(array $dest, array $b, string $expediteur): bool {
    $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    $lien = FRONTEND_URL . '/comptes-rendus#cr-' . (int)$b['id'];
    $reunion = $b['date_reunion'] ? ' de la réunion du ' . cr_date_fr($b['date_reunion']) : '';
    $contenu = "<p>Bonjour <strong>{$e($dest['prenom'])}</strong>,</p>
        <p>Le compte rendu{$e($reunion)} est disponible sur le site, <strong>en version privée</strong>
           (visible seulement par le conseil syndical), pour relecture avant publication.</p>
        <p style='color:#888;font-size:0.85rem'>Envoyé par {$e($expediteur)}</p>";
    $html = function_exists('mail_travaux_layout')
        ? mail_travaux_layout($b['titre'], $contenu, 'Relire le compte rendu', $lien,
              "Vous recevez cet email en tant que membre du conseil syndical.")
        : "<div style='font-family:sans-serif;max-width:560px;margin:0 auto'><h2>{$e($b['titre'])}</h2>$contenu
           <p><a href='{$e($lien)}'>Relire le compte rendu</a></p></div>";
    return send_mail($dest['email'], 'À relire : ' . $b['titre'], $html);
}

/** Présents envoyés par le formulaire : { membres: [ids], externes: [ids] } (facultatif). */
function bulletin_presences_body(PDO $pdo, int $bid, array $body): void {
    if (!array_key_exists('membres', $body) && !array_key_exists('externes', $body)) return;
    $m = $body['membres'] ?? [];  $e = $body['externes'] ?? [];
    if (!is_array($m) || !is_array($e)) error_response('Liste des présents invalide');
    cr_enregistrer_presences($pdo, $bid, $m, $e);
}

/** Publication + simple notification par email (titre, date, lien — pas le contenu). */
function publier_bulletin(PDO $pdo, array $b): void {
    $pdo->prepare("UPDATE bulletins SET visibilite = 'residents', publie_at = ? WHERE id = ?")
        ->execute([date('Y-m-d H:i:s'), $b['id']]);
    $abonnes = $pdo->query("SELECT email FROM users WHERE notif_bulletins = 1 AND statut = 'actif'")->fetchAll();
    if ($abonnes) {
        $quoi = $b['categorie'] === 'CR_réunion'
            ? 'Un nouveau compte rendu' . ($b['date_reunion'] ? ' (réunion du ' . cr_date_fr($b['date_reunion'], false) . ')' : '')
            : 'Une nouvelle publication';
        mail_nouveau_bulletin([
            'titre'   => htmlspecialchars($b['titre'], ENT_QUOTES, 'UTF-8'),
            'contenu' => htmlspecialchars("$quoi est disponible sur le site de la résidence, dans l'espace résidents. Connectez-vous pour le consulter.", ENT_QUOTES, 'UTF-8'),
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

// GET /api/bulletins — publiés pour tous ; brouillons en plus pour le CS (avec les présents)
if ($method === 'GET' && !$id) {
    $sql = "SELECT b.*, u.nom AS auteur_nom, u.prenom AS auteur_prenom,
                   r.nom AS relecture_par_nom, r.prenom AS relecture_par_prenom
            FROM bulletins b LEFT JOIN users u ON b.auteur_id = u.id
            LEFT JOIN users r ON b.relecture_annoncee_par = r.id";
    if (!$is_cs) $sql .= " WHERE b.visibilite = 'residents'";
    else $pdo->prepare("UPDATE notifications SET lu = 1 WHERE user_id = ? AND type = 'cr_brouillon' AND lu = 0")->execute([$user['id']]);
    $sql .= " ORDER BY (b.visibilite = 'cs') DESC, COALESCE(b.date_reunion, b.publie_at, b.created_at) DESC, b.id DESC";
    $items = $pdo->query($sql)->fetchAll();
    $presences = cr_presences($pdo, array_map(fn($b) => (int)$b['id'], $items));
    json_response(array_map(fn($b) => bulletin_pour($b, $is_cs) + ['presents' => $presences[(int)$b['id']]], $items));
}

// GET /api/bulletins/:id/pdf — téléchargement (CS toujours ; résidents une fois publié)
if ($method === 'GET' && $id && $action === 'pdf') {
    $b = bulletin_or_404($pdo, $id, $is_cs);
    $interne = $b['visibilite'] === 'cs';
    $auteur = '';
    if ($interne && $is_cs) {
        $stmt = $pdo->prepare('SELECT prenom, nom FROM users WHERE id = ?');
        $stmt->execute([$b['auteur_id']]);
        $a = $stmt->fetch();
        if ($a) $auteur = cr_libelle_membre($a['prenom'], $a['nom']);
    }
    cr_envoyer_pdf($b, cr_presences($pdo, [(int)$b['id']])[(int)$b['id']], $interne, $auteur);
}

// GET /api/bulletins/:id
if ($method === 'GET' && $id && !$action) {
    $b = bulletin_or_404($pdo, $id, $is_cs);
    json_response(bulletin_pour($b, $is_cs) + ['presents' => cr_presences($pdo, [(int)$b['id']])[(int)$b['id']]]);
}

// POST /api/bulletins  { titre, contenu, categorie, date_reunion?, heure_reunion?, salle?, membres?, externes?, publier? }
if ($method === 'POST' && !$id) {
    require_role($user, $CS);
    $body = get_body();
    require_fields($body, ['titre', 'contenu']);
    $categorie = in_array($body['categorie'] ?? '', $CATEGORIES, true) ? $body['categorie'] : 'actualité';
    $publier   = !empty($body['publier']);

    $pdo->beginTransaction();
    $pdo->prepare("
        INSERT INTO bulletins (titre, contenu, categorie, auteur_id, visibilite, date_reunion, heure_reunion, salle, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'cs', ?, ?, ?, ?, NULL)
    ")->execute([trim($body['titre']), $body['contenu'], $categorie, $user['id'],
                 bulletin_date($body['date_reunion'] ?? null), cr_heure_valide($body['heure_reunion'] ?? null),
                 bulletin_salle($body['salle'] ?? null), date('Y-m-d H:i:s')]);
    $bid = (int)$pdo->lastInsertId();
    bulletin_presences_body($pdo, $bid, $body);
    $pdo->commit();
    $b = bulletin_or_404($pdo, $bid, true);

    if ($publier) {
        publier_bulletin($pdo, $b);
        json_response(['id' => $bid, 'message' => 'Publié : visible par tous les résidents connectés'], 201);
    }
    notifier_cs_brouillon($pdo, $user, $bid, $b['titre']);
    json_response(['id' => $bid, 'message' => 'Enregistré en privé : visible uniquement par le conseil syndical'], 201);
}

// PATCH /api/bulletins/:id  { titre?, contenu?, categorie?, date_reunion?, heure_reunion?, salle?, membres?, externes? }
// Seuls l'auteur et l'administrateur peuvent modifier un compte rendu.
if ($method === 'PATCH' && $id && !$action) {
    require_role($user, $CS);
    $avant = bulletin_or_404($pdo, $id, true);
    if ($user['role'] !== 'admin' && (int)$avant['auteur_id'] !== (int)$user['id']) {
        error_response("Seuls l'auteur et l'administrateur peuvent modifier ce compte rendu", 403);
    }
    $body = get_body();
    $set = []; $params = [];
    if (array_key_exists('titre', $body)) {
        if (!trim((string)$body['titre'])) error_response('Le titre est requis');
        $set['titre'] = trim($body['titre']);
    }
    if (array_key_exists('contenu', $body)) {
        if (!trim((string)$body['contenu'])) error_response('Le contenu est requis');
        $set['contenu'] = $body['contenu'];
    }
    if (array_key_exists('categorie', $body) && in_array($body['categorie'], $CATEGORIES, true)) $set['categorie'] = $body['categorie'];
    if (array_key_exists('date_reunion', $body))  $set['date_reunion']  = bulletin_date($body['date_reunion']);
    if (array_key_exists('heure_reunion', $body)) $set['heure_reunion'] = cr_heure_valide($body['heure_reunion']);
    if (array_key_exists('salle', $body))         $set['salle']         = bulletin_salle($body['salle']);

    // Ne garde que ce qui change vraiment, pour que « modifié le » reste juste.
    $norm = fn($k, $v) => $k === 'heure_reunion' && $v !== null ? substr($v, 0, 5) : $v;
    $set = array_filter($set, fn($v, $k) => $norm($k, $v) !== $norm($k, $avant[$k] ?? null), ARRAY_FILTER_USE_BOTH);

    $pdo->beginTransaction();
    if ($set) {
        $cols = array_map(fn($k) => "$k = ?", array_keys($set));
        $cols[] = 'updated_at = ?';
        $params = array_values($set);
        $params[] = date('Y-m-d H:i:s');
        $params[] = $id;
        $pdo->prepare('UPDATE bulletins SET ' . implode(', ', $cols) . ' WHERE id = ?')->execute($params);
    }
    bulletin_presences_body($pdo, (int)$id, $body);
    $pdo->commit();
    json_response(['message' => 'Modifications enregistrées']);
}

// POST /api/bulletins/:id/annoncer-relecture — email aux membres du conseil : « version privée à relire »
// (auteur ou administrateur, compte rendu encore privé ; peut être renvoyé)
if ($method === 'POST' && $id && $action === 'annoncer-relecture') {
    require_role($user, $CS);
    $b = bulletin_or_404($pdo, $id, true);
    if ($user['role'] !== 'admin' && (int)$b['auteur_id'] !== (int)$user['id']) {
        error_response("Seuls l'auteur et l'administrateur peuvent annoncer ce compte rendu", 403);
    }
    if ($b['visibilite'] !== 'cs') error_response('Ce compte rendu est déjà publié', 409);

    $stmt = $pdo->prepare("SELECT id, prenom, nom, email, notif_relecture FROM users
                           WHERE role IN ('admin', 'conseil_syndical') AND statut = 'actif' AND id <> ?");
    $stmt->execute([$user['id']]);
    $tous = $stmt->fetchAll();
    $membres = array_values(array_filter($tous, fn($m) => (int)$m['notif_relecture'] === 1));
    $desabonnes = count($tous) - count($membres);
    if (!$tous) error_response("Aucun autre membre actif du conseil syndical à prévenir", 409);
    if (!$membres) error_response("Tous les autres membres du conseil ont désactivé ces emails (réglage dans « Mon compte »)", 409);

    $expediteur = trim($user['prenom'] . ' ' . $user['nom']);
    $ok = 0; $echecs = [];
    foreach ($membres as $m) {
        if (mail_relecture($m, $b, $expediteur)) $ok++;
        else $echecs[] = trim($m['prenom'] . ' ' . $m['nom']);
    }
    if ($ok === 0) error_response("Aucun email n'a pu être envoyé : vérifiez la configuration d'envoi des emails du serveur", 502);

    $pdo->prepare('UPDATE bulletins SET relecture_annoncee_at = ?, relecture_annoncee_par = ?, relecture_nb_envois = relecture_nb_envois + 1 WHERE id = ?')
        ->execute([date('Y-m-d H:i:s'), $user['id'], $id]);
    $msg = "Annonce envoyée à $ok membre" . ($ok > 1 ? 's' : '') . ' du conseil syndical';
    if ($desabonnes) $msg .= " ($desabonnes ne reçoi" . ($desabonnes > 1 ? 'vent' : 't') . ' pas ces emails, ' . ($desabonnes > 1 ? 'à leur' : 'à sa') . ' demande)';
    if ($echecs) $msg .= ' — échec pour : ' . implode(', ', $echecs);
    json_response(['message' => $msg, 'envoyes' => $ok, 'echecs' => $echecs, 'desabonnes' => $desabonnes]);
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
// (la liste des présents est supprimée automatiquement par la base)
if ($method === 'DELETE' && $id) {
    require_role($user, $CS);
    $b = bulletin_or_404($pdo, $id, true);
    $auteur_brouillon = $b['visibilite'] === 'cs' && (int)$b['auteur_id'] === (int)$user['id'];
    if ($user['role'] !== 'admin' && !$auteur_brouillon) error_response('Seul un administrateur peut supprimer un compte rendu publié', 403);
    $pdo->prepare('DELETE FROM bulletins WHERE id = ?')->execute([$id]);
    json_response(['message' => 'Supprimé']);
}

error_response('Route introuvable', 404);

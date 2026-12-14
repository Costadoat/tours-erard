<?php
/**
 * Contacts extérieurs et organisations (réservé au conseil syndical).
 *   GET    /api/contacts/membres              membres actifs du conseil syndical (pour cocher les présents)
 *   GET    /api/contacts/organisations        POST /api/contacts/organisations
 *   PATCH  /api/contacts/organisations/:id    DELETE /api/contacts/organisations/:id
 *   GET    /api/contacts/externes             POST /api/contacts/externes
 *   PATCH  /api/contacts/externes/:id         DELETE /api/contacts/externes/:id
 * Aucun champ n'est obligatoire, mais une fiche ne peut pas être entièrement vide.
 */
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/cr.php';

$method  = $_SERVER['REQUEST_METHOD'];
$section = $path_parts[1] ?? null;
$id      = $path_parts[2] ?? null;

$user = auth_required();
require_role($user, ['admin', 'conseil_syndical']);
$pdo = db();

const ORG_TYPES = ['syndic', 'entreprise', 'architecte', 'bureau_etudes', 'administration', 'association', 'autre'];
const CIVILITES = ['M.', 'Mme'];

$CHAMPS = [
    'organisations'     => ['nom' => 200, 'type' => 30, 'adresse' => 255, 'code_postal' => 10, 'ville' => 120,
                            'email' => 190, 'telephone' => 30, 'site_web' => 255, 'notes' => null],
    'contacts_externes' => ['civilite' => 10, 'prenom' => 100, 'nom' => 100, 'fonction' => 150, 'organisation_id' => 'id',
                            'email' => 190, 'telephone' => 30, 'mobile' => 30, 'notes' => null],
];

/** Nettoie les champs reçus : espaces retirés, vide → NULL, longueurs bornées, quelques contrôles. */
function contact_champs(PDO $pdo, array $body, array $champs, bool $partiel): array {
    $out = [];
    foreach ($champs as $k => $max) {
        if (!array_key_exists($k, $body)) { if (!$partiel) $out[$k] = null; continue; }
        $v = $body[$k];
        if ($max === 'id') {
            $v = ($v === null || $v === '') ? null : (int)$v;
            if ($v !== null) {
                $s = $pdo->prepare('SELECT 1 FROM organisations WHERE id = ?'); $s->execute([$v]);
                if (!$s->fetchColumn()) error_response('Organisation introuvable', 400);
            }
            $out[$k] = $v; continue;
        }
        $v = trim((string)($v ?? ''));
        if ($v === '') { $out[$k] = null; continue; }
        if ($max !== null) $v = mb_substr($v, 0, $max);
        if ($k === 'email' && !filter_var($v, FILTER_VALIDATE_EMAIL)) error_response("L'adresse email n'est pas valide", 400);
        if ($k === 'type' && !in_array($v, ORG_TYPES, true)) $v = 'autre';
        if ($k === 'civilite' && !in_array($v, CIVILITES, true)) $v = null;
        if ($k === 'site_web' && !preg_match('#^https?://#i', $v)) $v = 'https://' . $v;
        $out[$k] = $v;
    }
    return $out;
}

/** Refuse une fiche entièrement vide (sinon elle apparaîtrait sans nom dans les présents). */
function contact_pas_vide(array $fiche, array $cles, string $msg): void {
    foreach ($cles as $k) if (($fiche[$k] ?? null) !== null && $fiche[$k] !== '') return;
    error_response($msg, 400);
}

function contact_or_404(PDO $pdo, string $table, $id): array {
    $s = $pdo->prepare("SELECT * FROM $table WHERE id = ?");
    $s->execute([$id]);
    $r = $s->fetch();
    if (!$r) error_response('Fiche introuvable', 404);
    return $r;
}

function contact_save(PDO $pdo, string $table, array $data, $id = null): int {
    if ($id === null) {
        $data['created_at'] = date('Y-m-d H:i:s');
        $cols = array_keys($data);
        $pdo->prepare("INSERT INTO $table (" . implode(', ', $cols) . ') VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ')')
            ->execute(array_values($data));
        return (int)$pdo->lastInsertId();
    }
    if ($data) {
        $data['updated_at'] = date('Y-m-d H:i:s');
        $params = array_values($data); $params[] = $id;
        $pdo->prepare("UPDATE $table SET " . implode(', ', array_map(fn($k) => "$k = ?", array_keys($data))) . ' WHERE id = ?')
            ->execute($params);
    }
    return (int)$id;
}

// GET /api/contacts/membres — membres actifs du conseil syndical
if ($method === 'GET' && $section === 'membres') {
    $rows = $pdo->query("SELECT id, prenom, nom FROM users WHERE role IN ('admin', 'conseil_syndical') AND statut = 'actif' ORDER BY nom, prenom")->fetchAll();
    json_response(array_map(fn($u) => ['id' => (int)$u['id'], 'prenom' => $u['prenom'], 'nom' => $u['nom'],
                                       'libelle' => cr_libelle_membre($u['prenom'], $u['nom'])], $rows));
}

/* ------------------------------------------------------------ Organisations */

if ($section === 'organisations') {
    if ($method === 'GET' && !$id) {
        json_response($pdo->query("
            SELECT o.*, (SELECT COUNT(*) FROM contacts_externes e WHERE e.organisation_id = o.id) AS nb_contacts
            FROM organisations o ORDER BY o.nom IS NULL, o.nom")->fetchAll());
    }
    if ($method === 'POST' && !$id) {
        $data = contact_champs($pdo, get_body(), $CHAMPS['organisations'], false);
        contact_pas_vide($data, array_keys($CHAMPS['organisations']), 'Remplissez au moins un champ');
        $nid = contact_save($pdo, 'organisations', $data);
        json_response(['id' => $nid, 'fiche' => contact_or_404($pdo, 'organisations', $nid), 'message' => 'Organisation créée'], 201);
    }
    if ($method === 'PATCH' && $id) {
        $avant = contact_or_404($pdo, 'organisations', $id);
        $data = contact_champs($pdo, get_body(), $CHAMPS['organisations'], true);
        contact_pas_vide(array_merge($avant, $data), array_keys($CHAMPS['organisations']), 'La fiche ne peut pas être entièrement vide');
        contact_save($pdo, 'organisations', $data, $id);
        json_response(['id' => (int)$id, 'fiche' => contact_or_404($pdo, 'organisations', $id), 'message' => 'Organisation mise à jour']);
    }
    if ($method === 'DELETE' && $id) {
        contact_or_404($pdo, 'organisations', $id);
        // Les personnes rattachées sont conservées, sans organisation (ON DELETE SET NULL).
        $pdo->prepare('DELETE FROM organisations WHERE id = ?')->execute([$id]);
        json_response(['message' => 'Organisation supprimée']);
    }
}

/* ------------------------------------------------------------ Personnes extérieures */

if ($section === 'externes') {
    $select = "SELECT e.*, o.nom AS organisation_nom,
                      (SELECT COUNT(*) FROM bulletin_presences p WHERE p.externe_id = e.id) AS nb_cr
               FROM contacts_externes e LEFT JOIN organisations o ON o.id = e.organisation_id";
    $une = function ($eid) use ($pdo, $select) {
        $s = $pdo->prepare("$select WHERE e.id = ?"); $s->execute([$eid]); return $s->fetch();
    };

    if ($method === 'GET' && !$id) {
        json_response($pdo->query("$select ORDER BY e.nom IS NULL, e.nom, e.prenom")->fetchAll());
    }
    if ($method === 'POST' && !$id) {
        $data = contact_champs($pdo, get_body(), $CHAMPS['contacts_externes'], false);
        contact_pas_vide($data, ['prenom', 'nom', 'fonction', 'organisation_id'], 'Indiquez au moins un nom, une fonction ou une organisation');
        $nid = contact_save($pdo, 'contacts_externes', $data);
        json_response(['id' => $nid, 'fiche' => $une($nid), 'message' => 'Fiche créée'], 201);
    }
    if ($method === 'PATCH' && $id) {
        $avant = contact_or_404($pdo, 'contacts_externes', $id);
        $data = contact_champs($pdo, get_body(), $CHAMPS['contacts_externes'], true);
        contact_pas_vide(array_merge($avant, $data), ['prenom', 'nom', 'fonction', 'organisation_id'], 'Indiquez au moins un nom, une fonction ou une organisation');
        contact_save($pdo, 'contacts_externes', $data, $id);
        json_response(['id' => (int)$id, 'fiche' => $une($id), 'message' => 'Fiche mise à jour']);
    }
    if ($method === 'DELETE' && $id) {
        contact_or_404($pdo, 'contacts_externes', $id);
        $s = $pdo->prepare('SELECT COUNT(*) FROM bulletin_presences WHERE externe_id = ?'); $s->execute([$id]);
        $n = (int)$s->fetchColumn();
        if ($n > 0) error_response("Cette personne figure dans $n compte" . ($n > 1 ? 's' : '') . ' rendu' . ($n > 1 ? 's' : '') . ' : elle ne peut pas être supprimée', 409);
        $pdo->prepare('DELETE FROM contacts_externes WHERE id = ?')->execute([$id]);
        json_response(['message' => 'Fiche supprimée']);
    }
}

error_response('Route introuvable', 404);

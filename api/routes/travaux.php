<?php
/**
 * Suivi des travaux — commission travaux
 *
 *  1. Projet            POST   /travaux
 *  2. Devis             POST   /travaux/:id/documents            (type=devis)
 *  3. Vote              POST   /travaux/:id/vote/ouvrir | /vote | /vote/cloturer | /vote/annuler | /vote/relancer
 *  4. Gestionnaire      POST   /travaux/:id/gestionnaire
 *  5. Date de début     POST   /travaux/:id/planning
 *  6. Suivi             GET/POST /travaux/:id/journal (+ photos, commentaires)
 *  7. Factures          POST   /travaux/:id/documents            (type=facture)
 *     Étapes manuelles  POST   /travaux/:id/etape                (démarrage, réception, clôture…)
 */
require_once __DIR__ . '/../helpers/db.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/travaux.php';

$method = $_SERVER['REQUEST_METHOD'];
$id     = $path_parts[1] ?? null;
$sub    = $path_parts[2] ?? null;
$p3     = $path_parts[3] ?? null;
$p4     = $path_parts[4] ?? null;
$p5     = $path_parts[5] ?? null;

if ($id !== null && !ctype_digit((string)$id)) error_response('Route introuvable', 404);

$user = auth_required();
require_membre_travaux($user);
$pdo  = db();

// ═════════════════════════════════════════════════════════════════════════
//  Fonctions locales
// ═════════════════════════════════════════════════════════════════════════

function nullable_amount($v): ?float {
    if ($v === null || $v === '') return null;
    $v = str_replace([' ', "\u{00A0}", '€'], '', (string)$v);
    $v = str_replace(',', '.', $v);
    if (!is_numeric($v)) error_response('Montant invalide');
    return round((float)$v, 2);
}

function nullable_date($v): ?string {
    if ($v === null || $v === '') return null;
    $v = substr((string)$v, 0, 10);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) error_response('Date invalide (attendu : AAAA-MM-JJ)');
    return $v;
}

function vote_ouvert(array $t): bool {
    return $t['etape'] === 'vote' && $t['vote_ouvert_at'] && !$t['vote_cloture_at'];
}

function devis_list(int $travaux_id): array {
    $stmt = db()->prepare("SELECT * FROM travaux_documents WHERE travaux_id = ? AND type = 'devis' ORDER BY montant_ttc IS NULL, montant_ttc, uploaded_at");
    $stmt->execute([$travaux_id]);
    return $stmt->fetchAll();
}

function devis_retenu(int $travaux_id): ?array {
    $stmt = db()->prepare("SELECT * FROM travaux_documents WHERE travaux_id = ? AND type = 'devis' AND devis_choisi = 1 LIMIT 1");
    $stmt->execute([$travaux_id]);
    return $stmt->fetch() ?: null;
}

function devis_label(array $d): string {
    $label = $d['entreprise'] ?: $d['nom_original'];
    if ($d['montant_ttc'] !== null) $label .= ' (' . format_euros($d['montant_ttc']) . ')';
    return $label;
}

/** Résultats du vote : ['par_document' => [docId => n], 'aucun' => n, 'votes' => [...]] */
function vote_resultats(int $travaux_id): array {
    $stmt = db()->prepare("
        SELECT v.*, u.nom, u.prenom FROM travaux_votes v
        LEFT JOIN users u ON v.user_id = u.id
        WHERE v.travaux_id = ? ORDER BY v.created_at
    ");
    $stmt->execute([$travaux_id]);
    $votes = $stmt->fetchAll();
    $par_doc = []; $aucun = 0;
    foreach ($votes as $v) {
        if ($v['document_id'] === null) $aucun++;
        else $par_doc[(int)$v['document_id']] = ($par_doc[(int)$v['document_id']] ?? 0) + 1;
    }
    return ['par_document' => $par_doc, 'aucun' => $aucun, 'votes' => $votes];
}

function delete_dir_files(string $dir): void {
    if (!is_dir($dir)) return;
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($it as $f) $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname());
    @rmdir($dir);
}

// ═════════════════════════════════════════════════════════════════════════
//  Projets
// ═════════════════════════════════════════════════════════════════════════

// GET /api/travaux — liste (filtrée selon les droits)
if ($method === 'GET' && !$id) {
    $where  = ['1=1'];
    $params = [$user['id']];

    if (!empty($_GET['q'])) {
        $where[]  = '(t.titre LIKE ? OR t.description LIKE ? OR t.localisation LIKE ?)';
        $q = '%' . $_GET['q'] . '%';
        array_push($params, $q, $q, $q);
    }
    if (!empty($_GET['etape']))         { $where[] = 't.etape = ?';         $params[] = $_GET['etape']; }
    if (!empty($_GET['statut']))        { $where[] = 't.statut = ?';        $params[] = $_GET['statut']; }
    if (!empty($_GET['commission_id'])) { $where[] = 't.commission_id = ?'; $params[] = $_GET['commission_id']; }
    if (isset($_GET['termine']) && $_GET['termine'] !== '') {
        $where[] = $_GET['termine'] === 'true' ? "t.etape = 'termine'" : "t.etape <> 'termine'";
    }

    $stmt = $pdo->prepare("
        SELECT t.*, c.nom AS commission_nom, u.nom AS createur_nom,
            (SELECT COUNT(*) FROM travaux_documents d WHERE d.travaux_id = t.id) AS nb_documents,
            (SELECT COUNT(*) FROM travaux_documents d WHERE d.travaux_id = t.id AND d.type = 'devis') AS nb_devis,
            (SELECT COUNT(*) FROM travaux_documents d WHERE d.travaux_id = t.id AND d.type = 'facture') AS nb_factures,
            (SELECT d.montant_ttc FROM travaux_documents d WHERE d.travaux_id = t.id AND d.devis_choisi = 1 LIMIT 1) AS montant_retenu,
            (SELECT d.entreprise FROM travaux_documents d WHERE d.travaux_id = t.id AND d.devis_choisi = 1 LIMIT 1) AS entreprise_retenue,
            (SELECT COUNT(*) FROM travaux_votes v WHERE v.travaux_id = t.id AND v.user_id = ?) AS mon_vote
        FROM travaux t
        LEFT JOIN commissions c ON t.commission_id = c.id
        LEFT JOIN users u ON t.created_by = u.id
        WHERE " . implode(' AND ', $where) . "
        ORDER BY (t.etape = 'termine'), t.created_at DESC
    ");
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // « À voter » : vote ouvert et l'utilisateur fait partie des votants
    $votants_cache = [];
    foreach ($rows as &$r) {
        $r['etape_label'] = etape_label($r['etape']);
        $r['a_voter'] = false;
        if (vote_ouvert($r) && !(int)$r['mon_vote']) {
            $key = (int)$r['commission_id'];
            $votants_cache[$key] ??= array_map('intval', array_column(travaux_votants($r), 'id'));
            $r['a_voter'] = in_array((int)$user['id'], $votants_cache[$key], true);
        }
    }
    unset($r);
    json_response($rows);
}

// GET /api/travaux/:id — détail complet
if ($method === 'GET' && $id && !$sub) {
    $t = travaux_require($user, $id);
    $t['etape_label'] = etape_label($t['etape']);

    $docs = $pdo->prepare('
        SELECT d.*, u.nom AS uploader_nom, u.prenom AS uploader_prenom
        FROM travaux_documents d LEFT JOIN users u ON d.uploaded_by = u.id
        WHERE d.travaux_id = ? ORDER BY d.uploaded_at DESC');
    $docs->execute([$id]);
    $t['documents'] = array_map(function ($d) { unset($d['chemin_fichier']); return $d; }, $docs->fetchAll());

    // Vote
    $votants  = travaux_votants($t);
    $res      = vote_resultats((int)$id);
    $votes_by = [];
    foreach ($res['votes'] as $v) $votes_by[(int)$v['user_id']] = $v;
    $ouvert   = vote_ouvert($t);
    $is_votant = in_array((int)$user['id'], array_map('intval', array_column($votants, 'id')), true);

    $t['vote'] = [
        'ouvert'      => $ouvert,
        'ouvert_at'   => $t['vote_ouvert_at'],
        'date_limite' => $t['vote_date_limite'],
        'cloture_at'  => $t['vote_cloture_at'],
        'nb_votants'  => count($votants),
        'nb_votes'    => count($res['votes']),
        'peut_voter'  => $ouvert && $is_votant,
        'mon_vote'    => isset($votes_by[(int)$user['id']])
            ? ['document_id' => $votes_by[(int)$user['id']]['document_id'], 'commentaire' => $votes_by[(int)$user['id']]['commentaire']]
            : null,
        // Vote à découvert : résultats et choix de chacun visibles en temps réel
        'resultats'   => ['par_document' => (object)$res['par_document'], 'aucun' => $res['aucun']],
        'votants'     => array_map(function ($u) use ($votes_by) {
            $v = $votes_by[(int)$u['id']] ?? null;
            return [
                'id' => (int)$u['id'], 'nom' => $u['nom'], 'prenom' => $u['prenom'],
                'a_vote'      => (bool)$v,
                'document_id' => $v ? $v['document_id'] : null,
                'commentaire' => $v ? $v['commentaire'] : null,
            ];
        }, $votants),
    ];

    $hist = $pdo->prepare('
        SELECT h.*, u.nom AS auteur_nom, u.prenom AS auteur_prenom
        FROM travaux_historique h LEFT JOIN users u ON h.user_id = u.id
        WHERE h.travaux_id = ? ORDER BY h.created_at DESC, h.id DESC');
    $hist->execute([$id]);
    $t['historique'] = $hist->fetchAll();

    $t['etapes'] = array_map(fn($k, $v) => ['code' => $k, 'label' => $v], array_keys(TRAVAUX_ETAPES), TRAVAUX_ETAPES);
    $t['gestionnaire_email_defaut'] = defined('GESTIONNAIRE_EMAIL') ? GESTIONNAIRE_EMAIL : '';
    $t['permissions'] = [
        'modifier'  => true, // l'accès au projet vaut droit de contribution
        'supprimer' => $user['role'] === 'admin',
        'votant'    => $is_votant,
    ];

    // Marque comme lues les notifications de ce projet
    $pdo->prepare('UPDATE notifications SET lu = 1 WHERE user_id = ? AND travaux_id = ? AND lu = 0')->execute([$user['id'], $id]);

    json_response($t);
}

// POST /api/travaux — 1. création d'un projet
if ($method === 'POST' && !$id) {
    $body = get_body();
    require_fields($body, ['titre']);
    $commission_id = commission_travaux_id();


    $stmt = $pdo->prepare("
        INSERT INTO travaux (titre, description, commission_id, localisation, priorite, budget_estime,
                             etape, statut, `terminé`, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'projet', 'planifié', 0, ?, ?)
    ");
    $stmt->execute([
        trim($body['titre']),
        $body['description'] ?? null,
        $commission_id,
        $body['localisation'] ?? null,
        in_array($body['priorite'] ?? '', ['basse', 'normale', 'haute', 'urgente'], true) ? $body['priorite'] : 'normale',
        nullable_amount($body['budget_estime'] ?? null),
        $user['id'],
        now_sql(),
    ]);
    $new_id = (int)$pdo->lastInsertId();
    $t = travaux_fetch($new_id);
    travaux_evenement($t, $user, 'creation', 'Nouveau projet de travaux : ' . $t['titre'],
        true, null, $t['description'] ? '<p style="color:#555;white-space:pre-wrap">' . h($t['description']) . '</p>' : '');
    json_response(['id' => $new_id, 'message' => 'Projet créé'], 201);
}

// PATCH /api/travaux/:id — modification des informations (mise à jour partielle)
if ($method === 'PATCH' && $id && !$sub) {
    $t    = travaux_require($user, $id);
    $body = get_body();

    $fields = [
        'titre'          => fn($v) => trim((string)$v) ?: error_response('Le titre est requis'),
        'description'    => fn($v) => $v === '' ? null : $v,
        'localisation'   => fn($v) => $v === '' ? null : $v,
        'priorite'       => fn($v) => in_array($v, ['basse', 'normale', 'haute', 'urgente'], true) ? $v : 'normale',
        'budget_estime'  => fn($v) => nullable_amount($v),
        'date_intervention' => fn($v) => nullable_date($v),
        'date_fin'       => fn($v) => nullable_date($v),
        'date_reception' => fn($v) => nullable_date($v),
    ];
    $set = []; $params = [];
    foreach ($fields as $col => $clean) {
        if (array_key_exists($col, $body)) { $set[] = "$col = ?"; $params[] = $clean($body[$col]); }
    }
    if ($set) {
        $params[] = $id;
        $pdo->prepare('UPDATE travaux SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($params);
        travaux_evenement($t, $user, 'modification', 'Informations du projet modifiées', false);
    }
    json_response(['message' => 'Projet mis à jour']);
}

// DELETE /api/travaux/:id — admin uniquement
if ($method === 'DELETE' && $id && !$sub) {
    require_role($user, ['admin']);
    travaux_require($user, $id);
    $entries = $pdo->prepare('SELECT id FROM chantier_journal WHERE travaux_id = ?');
    $entries->execute([$id]);
    $entry_ids = array_column($entries->fetchAll(), 'id');
    if ($entry_ids) {
        $in = implode(',', array_fill(0, count($entry_ids), '?'));
        $pdo->prepare("DELETE FROM chantier_journal_commentaires WHERE entree_id IN ($in)")->execute($entry_ids);
        $pdo->prepare("DELETE FROM chantier_journal_photos WHERE entree_id IN ($in)")->execute($entry_ids);
    }
    foreach (['chantier_journal', 'travaux_documents', 'travaux_votes', 'travaux_historique', 'notifications'] as $table) {
        $pdo->prepare("DELETE FROM $table WHERE travaux_id = ?")->execute([$id]);
    }
    $pdo->prepare('DELETE FROM travaux WHERE id = ?')->execute([$id]);
    delete_dir_files(UPLOADS_DIR . '/travaux/' . (int)$id);
    delete_dir_files(UPLOADS_DIR . '/journal/' . (int)$id);
    json_response(['message' => 'Projet supprimé']);
}

// ═════════════════════════════════════════════════════════════════════════
//  2 & 7. Documents : devis, factures, autres
// ═════════════════════════════════════════════════════════════════════════

// POST /api/travaux/:id/documents — upload (multipart)
if ($method === 'POST' && $id && $sub === 'documents' && !$p3) {
    $t = travaux_require($user, $id);

    if (empty($_FILES['fichier'])) error_response('Fichier requis');
    $file = $_FILES['fichier'];
    if ($file['error'] !== UPLOAD_ERR_OK) error_response('Erreur upload code : ' . $file['error']);
    if ($file['size'] > 20 * 1024 * 1024) error_response('Fichier trop lourd (max 20 Mo)');

    $allowed_mimes = [
        'application/pdf',
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime  = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);
    if (!in_array($mime, $allowed_mimes, true)) error_response('Type de fichier non autorisé : ' . $mime);

    $type = in_array($_POST['type'] ?? '', ['devis', 'facture', 'autre'], true) ? $_POST['type'] : 'autre';
    if ($type === 'devis' && vote_ouvert($t)) {
        error_response('Un vote est en cours : annulez-le avant d\'ajouter un nouveau devis', 409);
    }

    $dir = UPLOADS_DIR . '/travaux/' . (int)$id;
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $filename = uniqid('', true) . '-' . bin2hex(random_bytes(4)) . '.' . safe_extension($file['name']);
    $path     = $dir . '/' . $filename;
    if (!move_uploaded_file($file['tmp_name'], $path)) error_response('Impossible d\'enregistrer le fichier', 500);

    $entreprise = trim($_POST['entreprise'] ?? '') ?: null;
    $montant    = nullable_amount($_POST['montant_ttc'] ?? null);
    $stmt = $pdo->prepare("
        INSERT INTO travaux_documents (travaux_id, nom_original, nom_fichier, type, chemin_fichier, uploaded_by, uploaded_at,
                                       entreprise, montant_ttc, date_document, commentaire)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([$id, $file['name'], $filename, $type, $path, $user['id'], now_sql(),
        $entreprise, $montant, nullable_date($_POST['date_document'] ?? null), trim($_POST['commentaire'] ?? '') ?: null]);
    $doc_id = (int)$pdo->lastInsertId();

    $qui = $entreprise ?: $file['name'];
    if ($type === 'devis') {
        if ($t['etape'] === 'projet') travaux_set_etape((int)$id, 'devis');
        travaux_evenement($t, $user, 'devis', "Nouveau devis : $qui" . ($montant !== null ? ' — ' . format_euros($montant) : ''));
    } elseif ($type === 'facture') {
        travaux_evenement($t, $user, 'facture', "Facture reçue : $qui" . ($montant !== null ? ' — ' . format_euros($montant) : ''));
    } else {
        travaux_evenement($t, $user, 'document', 'Document ajouté : ' . $file['name']);
    }
    json_response(['id' => $doc_id, 'message' => 'Document ajouté'], 201);
}

// GET /api/travaux/:id/documents/:docId — téléchargement
if ($method === 'GET' && $id && $sub === 'documents' && $p3 && !$p4) {
    travaux_require($user, $id);
    $stmt = $pdo->prepare('SELECT * FROM travaux_documents WHERE id = ? AND travaux_id = ?');
    $stmt->execute([$p3, $id]);
    $doc = $stmt->fetch();
    if (!$doc) error_response('Document introuvable', 404);
    send_file_download($doc['chemin_fichier'], $doc['nom_original'], isset($_GET['inline']));
}

// PATCH /api/travaux/:id/documents/:docId — métadonnées (entreprise, montant, payée…)
if ($method === 'PATCH' && $id && $sub === 'documents' && $p3 && !$p4) {
    $t = travaux_require($user, $id);
    $stmt = $pdo->prepare('SELECT * FROM travaux_documents WHERE id = ? AND travaux_id = ?');
    $stmt->execute([$p3, $id]);
    $doc = $stmt->fetch();
    if (!$doc) error_response('Document introuvable', 404);
    $body = get_body();

    $set = []; $params = [];
    if (array_key_exists('entreprise', $body))    { $set[] = 'entreprise = ?';    $params[] = trim((string)$body['entreprise']) ?: null; }
    if (array_key_exists('montant_ttc', $body))   {
        if ($doc['type'] === 'devis' && vote_ouvert($t)) error_response('Impossible de modifier un devis pendant le vote', 409);
        $set[] = 'montant_ttc = ?';   $params[] = nullable_amount($body['montant_ttc']);
    }
    if (array_key_exists('date_document', $body)) { $set[] = 'date_document = ?'; $params[] = nullable_date($body['date_document']); }
    if (array_key_exists('commentaire', $body))   { $set[] = 'commentaire = ?';   $params[] = trim((string)$body['commentaire']) ?: null; }
    if (array_key_exists('facture_payee', $body)) { $set[] = 'facture_payee = ?'; $params[] = $body['facture_payee'] ? 1 : 0; }
    if ($set) {
        $params[] = $p3;
        $pdo->prepare('UPDATE travaux_documents SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($params);
        if (array_key_exists('facture_payee', $body) && $doc['type'] === 'facture' && (bool)$body['facture_payee'] !== (bool)$doc['facture_payee']) {
            travaux_evenement($t, $user, 'facture', 'Facture ' . ($doc['entreprise'] ?: $doc['nom_original'])
                . ($body['facture_payee'] ? ' marquée payée' : ' marquée non payée'), false);
        }
    }
    json_response(['message' => 'Document mis à jour']);
}

// PATCH /api/travaux/:id/documents/:docId/choisir — choix direct d'un devis (sans vote), bascule
if ($method === 'PATCH' && $id && $sub === 'documents' && $p3 && $p4 === 'choisir') {
    $t = travaux_require($user, $id);
    if (vote_ouvert($t)) error_response('Un vote est en cours : le devis sera désigné à sa clôture', 409);
    $stmt = $pdo->prepare("SELECT * FROM travaux_documents WHERE id = ? AND travaux_id = ? AND type = 'devis'");
    $stmt->execute([$p3, $id]);
    $doc = $stmt->fetch();
    if (!$doc) error_response('Devis introuvable', 404);

    $pdo->prepare('UPDATE travaux_documents SET devis_choisi = 0 WHERE travaux_id = ?')->execute([$id]);
    if (!$doc['devis_choisi']) {
        $pdo->prepare('UPDATE travaux_documents SET devis_choisi = 1 WHERE id = ?')->execute([$p3]);
        if (etape_index($t['etape']) < etape_index('valide')) travaux_set_etape((int)$id, 'valide');
        travaux_evenement($t, $user, 'devis_retenu', 'Devis retenu (sans vote) : ' . devis_label($doc));
    } else {
        if ($t['etape'] === 'valide') travaux_set_etape((int)$id, 'devis');
        travaux_evenement($t, $user, 'devis_retenu', 'Choix du devis annulé : ' . devis_label($doc));
    }
    json_response(['message' => 'Devis mis à jour']);
}

// DELETE /api/travaux/:id/documents/:docId
if ($method === 'DELETE' && $id && $sub === 'documents' && $p3) {
    $t = travaux_require($user, $id);
    $stmt = $pdo->prepare('SELECT * FROM travaux_documents WHERE id = ? AND travaux_id = ?');
    $stmt->execute([$p3, $id]);
    $doc = $stmt->fetch();
    if (!$doc) error_response('Document introuvable', 404);
    if ($doc['type'] === 'devis' && vote_ouvert($t)) error_response('Impossible de supprimer un devis pendant le vote', 409);
    if ($doc['devis_choisi'] && $t['envoye_gestionnaire_at']) {
        error_response('Ce devis a déjà été transmis au gestionnaire : il ne peut plus être supprimé', 409);
    }
    @unlink($doc['chemin_fichier']);
    $pdo->prepare('DELETE FROM travaux_documents WHERE id = ?')->execute([$p3]);
    $pdo->prepare('UPDATE travaux_votes SET document_id = NULL WHERE document_id = ?')->execute([$p3]);
    travaux_evenement($t, $user, 'document', 'Document supprimé : ' . $doc['nom_original'], false);
    json_response(['message' => 'Document supprimé']);
}

// ═════════════════════════════════════════════════════════════════════════
//  3. Vote de la commission
// ═════════════════════════════════════════════════════════════════════════

// POST /api/travaux/:id/vote/ouvrir  { date_limite?, message? }
if ($method === 'POST' && $id && $sub === 'vote' && $p3 === 'ouvrir') {
    $t = travaux_require($user, $id);
    if (vote_ouvert($t)) error_response('Le vote est déjà ouvert', 409);
    if (etape_index($t['etape']) > etape_index('valide')) error_response('Le devis a déjà été transmis : le vote n\'est plus possible', 409);
    $devis = devis_list((int)$id);
    if (!$devis) error_response('Ajoutez au moins un devis avant d\'ouvrir le vote');
    $body = get_body();
    $limite = nullable_date($body['date_limite'] ?? null);
    if ($limite && $limite < date('Y-m-d')) error_response('La date limite est déjà passée');

    $pdo->prepare('DELETE FROM travaux_votes WHERE travaux_id = ?')->execute([$id]);
    $pdo->prepare('UPDATE travaux_documents SET devis_choisi = 0 WHERE travaux_id = ?')->execute([$id]);
    $pdo->prepare('UPDATE travaux SET vote_ouvert_at = ?, vote_date_limite = ?, vote_cloture_at = NULL WHERE id = ?')
        ->execute([now_sql(), $limite, $id]);
    travaux_set_etape((int)$id, 'vote');

    $liste = '<ul style="color:#444">' . implode('', array_map(fn($d) => '<li>' . h(devis_label($d)) . '</li>', $devis)) . '</ul>';
    $msg   = trim($body['message'] ?? '');
    $details = $liste . ($msg ? '<p style="background:#f5f5f3;border-radius:8px;padding:0.75rem;white-space:pre-wrap">' . h($msg) . '</p>' : '');
    travaux_evenement($t, $user, 'vote_ouvert',
        'Vote ouvert sur ' . count($devis) . ' devis' . ($limite ? ' — réponse avant le ' . format_date_fr($limite) : ''),
        true, null, $details);
    json_response(['message' => 'Vote ouvert']);
}

// POST /api/travaux/:id/vote  { document_id | null (= aucun), commentaire? }
if ($method === 'POST' && $id && $sub === 'vote' && !$p3) {
    $t = travaux_require($user, $id);
    if (!vote_ouvert($t)) error_response('Aucun vote en cours', 409);
    if (!travaux_is_votant($user, $t)) error_response('Seuls les membres de la commission peuvent voter', 400);
    $body   = get_body();
    $doc_id = isset($body['document_id']) && $body['document_id'] !== '' && $body['document_id'] !== null ? (int)$body['document_id'] : null;
    if ($doc_id) {
        $chk = $pdo->prepare("SELECT id FROM travaux_documents WHERE id = ? AND travaux_id = ? AND type = 'devis'");
        $chk->execute([$doc_id, $id]);
        if (!$chk->fetch()) error_response('Devis invalide');
    }
    $commentaire = trim($body['commentaire'] ?? '') ?: null;

    $exist = $pdo->prepare('SELECT id FROM travaux_votes WHERE travaux_id = ? AND user_id = ?');
    $exist->execute([$id, $user['id']]);
    if ($row = $exist->fetch()) {
        $pdo->prepare('UPDATE travaux_votes SET document_id = ?, commentaire = ?, updated_at = ? WHERE id = ?')
            ->execute([$doc_id, $commentaire, now_sql(), $row['id']]);
        $libelle = 'aucun devis';
        if ($doc_id) { foreach (devis_list((int)$id) as $d) if ((int)$d['id'] === $doc_id) $libelle = devis_label($d); }
        travaux_evenement($t, $user, 'vote', "A modifié son vote : $libelle", false);
        json_response(['message' => 'Vote modifié']);
    }
    $pdo->prepare('INSERT INTO travaux_votes (travaux_id, user_id, document_id, commentaire, created_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([$id, $user['id'], $doc_id, $commentaire, now_sql()]);

    // Tout le monde a voté → on prévient l'initiateur pour qu'il clôture
    $nb_votants = count(travaux_votants($t));
    $nb_votes   = (int)$pdo->query('SELECT COUNT(*) FROM travaux_votes WHERE travaux_id = ' . (int)$id)->fetchColumn();
    $libelle = 'aucun devis';
    if ($doc_id) { foreach (devis_list((int)$id) as $d) if ((int)$d['id'] === $doc_id) $libelle = devis_label($d); }
    travaux_evenement($t, $user, 'vote', "A voté pour : $libelle ($nb_votes/$nb_votants)", false);
    if ($nb_votes >= $nb_votants) {
        travaux_evenement($t, ['id' => null], 'vote_complet', 'Tous les membres ont voté : le vote peut être clôturé');
    }
    json_response(['message' => 'Vote enregistré'], 201);
}

// POST /api/travaux/:id/vote/cloturer  { document_id? (départage en cas d'égalité) }
if ($method === 'POST' && $id && $sub === 'vote' && $p3 === 'cloturer') {
    $t = travaux_require($user, $id);
    if (!vote_ouvert($t)) error_response('Aucun vote en cours', 409);
    $res = vote_resultats((int)$id);
    if (!$res['votes']) error_response('Personne n\'a encore voté', 409);

    $devis = [];
    foreach (devis_list((int)$id) as $d) $devis[(int)$d['id']] = $d;
    $scores = [];
    foreach ($devis as $did => $d) $scores[$did] = $res['par_document'][$did] ?? 0;
    $max = $scores ? max($scores) : 0;

    $body = get_body();
    $nb_votants = count(travaux_votants($t));
    $recap = implode(', ', array_map(fn($did) => devis_label($devis[$did]) . ' : ' . $scores[$did], array_keys($scores)))
           . ($res['aucun'] ? ', aucun : ' . $res['aucun'] : '');
    $participation = count($res['votes']) . "/$nb_votants votants";

    // « Aucun devis » majoritaire (ou choisi pour départager) → retour à la collecte des devis
    $departage_aucun = ($body['document_id'] ?? null) === 'aucun' && $res['aucun'] === $max;
    if ($res['aucun'] > $max || $departage_aucun) {
        $pdo->prepare('UPDATE travaux SET vote_cloture_at = ? WHERE id = ?')->execute([now_sql(), $id]);
        travaux_set_etape((int)$id, 'devis');
        travaux_evenement($t, $user, 'vote_clos', "Vote clos : aucun devis retenu ($participation). De nouveaux devis sont à rechercher.",
            true, null, '<p style="color:#555">Détail : ' . h($recap) . '</p>');
        json_response(['message' => 'Vote clos : aucun devis retenu', 'gagnant' => null]);
    }

    $ex_aequo = array_keys(array_filter($scores, fn($s) => $s === $max));
    if (count($ex_aequo) > 1 || ($res['aucun'] === $max && $max > 0)) {
        $choix = isset($body['document_id']) ? (int)$body['document_id'] : null;
        if (!$choix || !in_array($choix, $ex_aequo, true)) {
            json_response([
                'error'    => 'Égalité : choisissez le devis à retenir pour départager',
                'egalite'  => true,
                'ex_aequo' => array_merge(
                    array_map(fn($did) => ['id' => $did, 'label' => devis_label($devis[$did]), 'votes' => $scores[$did]], $ex_aequo),
                    $res['aucun'] === $max ? [['id' => 'aucun', 'label' => 'Aucun devis', 'votes' => $res['aucun']]] : []
                ),
            ], 409);
        }
        $gagnant = $choix;
    } else {
        $gagnant = $ex_aequo[0];
    }

    $pdo->prepare('UPDATE travaux_documents SET devis_choisi = 0 WHERE travaux_id = ?')->execute([$id]);
    $pdo->prepare('UPDATE travaux_documents SET devis_choisi = 1 WHERE id = ?')->execute([$gagnant]);
    $pdo->prepare('UPDATE travaux SET vote_cloture_at = ? WHERE id = ?')->execute([now_sql(), $id]);
    travaux_set_etape((int)$id, 'valide');
    travaux_evenement($t, $user, 'vote_clos',
        'Vote clos — devis retenu : ' . devis_label($devis[$gagnant]) . " ({$scores[$gagnant]} voix, $participation)",
        true, null, '<p style="color:#555">Détail : ' . h($recap) . '</p>');
    json_response(['message' => 'Vote clos', 'gagnant' => $gagnant]);
}

// POST /api/travaux/:id/vote/annuler
if ($method === 'POST' && $id && $sub === 'vote' && $p3 === 'annuler') {
    $t = travaux_require($user, $id);
    if (!vote_ouvert($t)) error_response('Aucun vote en cours', 409);
    $pdo->prepare('DELETE FROM travaux_votes WHERE travaux_id = ?')->execute([$id]);
    $pdo->prepare('UPDATE travaux SET vote_ouvert_at = NULL, vote_date_limite = NULL, vote_cloture_at = NULL WHERE id = ?')->execute([$id]);
    travaux_set_etape((int)$id, 'devis');
    travaux_evenement($t, $user, 'vote_annule', 'Vote annulé (les votes exprimés sont effacés)');
    json_response(['message' => 'Vote annulé']);
}

// POST /api/travaux/:id/vote/relancer — rappel aux membres qui n'ont pas voté
if ($method === 'POST' && $id && $sub === 'vote' && $p3 === 'relancer') {
    $t = travaux_require($user, $id);
    if (!vote_ouvert($t)) error_response('Aucun vote en cours', 409);
    $deja = array_map('intval', array_column(vote_resultats((int)$id)['votes'], 'user_id'));
    $restants = array_values(array_diff(array_map('intval', array_column(travaux_votants($t), 'id')), $deja, [(int)$user['id']]));
    if (!$restants) error_response('Tous les autres membres ont déjà voté', 409);
    travaux_evenement($t, $user, 'vote_relance',
        'Rappel : votre vote est attendu' . ($t['vote_date_limite'] ? ' avant le ' . format_date_fr($t['vote_date_limite']) : ''),
        true, $restants);
    json_response(['message' => count($restants) . ' membre(s) relancé(s)']);
}

// ═════════════════════════════════════════════════════════════════════════
//  4. Transmission au gestionnaire
// ═════════════════════════════════════════════════════════════════════════

// POST /api/travaux/:id/gestionnaire/marquer  { email?, date_envoi? }
// Le devis a été envoyé par l'utilisateur avec sa propre messagerie : on coche « devis envoyé ».
if ($method === 'POST' && $id && $sub === 'gestionnaire' && $p3 === 'marquer') {
    $t = travaux_require($user, $id);
    $devis = devis_retenu((int)$id);
    if (!$devis) error_response('Aucun devis retenu');
    if (vote_ouvert($t)) error_response('Le vote est encore ouvert', 409);
    $body  = get_body();
    $email = trim($body['email'] ?? '') ?: ($t['gestionnaire_email'] ?: (defined('GESTIONNAIRE_EMAIL') ? GESTIONNAIRE_EMAIL : null));
    if ($email && !filter_var($email, FILTER_VALIDATE_EMAIL)) error_response('Adresse email du gestionnaire invalide');
    $date  = nullable_date($body['date_envoi'] ?? null) ?? date('Y-m-d');
    if ($date > date('Y-m-d')) error_response('La date d\'envoi ne peut pas être dans le futur');
    $quand = $date === date('Y-m-d') ? now_sql() : $date . ' 12:00:00';

    $pdo->prepare("UPDATE travaux SET gestionnaire_email = ?, envoye_gestionnaire_at = ?, envoye_gestionnaire_par = ?, envoye_gestionnaire_mode = 'manuel' WHERE id = ?")
        ->execute([$email, $quand, $user['id'], $id]);
    if (etape_index($t['etape']) < etape_index('transmis')) travaux_set_etape((int)$id, 'transmis');
    travaux_evenement($t, $user, 'gestionnaire',
        'Devis envoyé au gestionnaire le ' . format_date_fr($date) . ($email ? " ($email)" : '') . ' : ' . devis_label($devis));
    json_response(['message' => 'Devis marqué comme envoyé']);
}

// POST /api/travaux/:id/gestionnaire/annuler — décocher « devis envoyé » (erreur de saisie)
if ($method === 'POST' && $id && $sub === 'gestionnaire' && $p3 === 'annuler') {
    $t = travaux_require($user, $id);
    if (!$t['envoye_gestionnaire_at']) error_response('Le devis n\'est pas marqué comme envoyé', 409);
    if (etape_index($t['etape']) > etape_index('transmis')) error_response('Les travaux sont déjà planifiés : modifiez plutôt l\'étape', 409);
    $pdo->prepare('UPDATE travaux SET envoye_gestionnaire_at = NULL, envoye_gestionnaire_par = NULL, envoye_gestionnaire_mode = NULL WHERE id = ?')->execute([$id]);
    travaux_set_etape((int)$id, 'valide');
    travaux_evenement($t, $user, 'gestionnaire', 'Envoi au gestionnaire annulé (décoché)', false);
    json_response(['message' => 'Envoi annulé']);
}

// POST /api/travaux/:id/gestionnaire  { email?, message? } — envoi par le site
if ($method === 'POST' && $id && $sub === 'gestionnaire' && !$p3) {
    $t = travaux_require($user, $id);
    $devis = devis_retenu((int)$id);
    if (!$devis) error_response('Aucun devis retenu à transmettre');
    if (vote_ouvert($t)) error_response('Le vote est encore ouvert', 409);

    $body  = get_body();
    $email = trim($body['email'] ?? '') ?: ($t['gestionnaire_email'] ?: (defined('GESTIONNAIRE_EMAIL') ? GESTIONNAIRE_EMAIL : ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) error_response('Adresse email du gestionnaire invalide');

    $exp = $pdo->prepare('SELECT id, nom, prenom, email FROM users WHERE id = ?');
    $exp->execute([$user['id']]);
    $expediteur = $exp->fetch() ?: $user;

    if (!mail_gestionnaire_devis($email, $t, $devis, $expediteur, trim($body['message'] ?? ''))) {
        error_response('L\'email n\'a pas pu être envoyé. Réessayez ou contactez l\'administrateur.', 502);
    }
    $renvoi = (bool)$t['envoye_gestionnaire_at'];
    $pdo->prepare("UPDATE travaux SET gestionnaire_email = ?, envoye_gestionnaire_at = ?, envoye_gestionnaire_par = ?, envoye_gestionnaire_mode = 'site' WHERE id = ?")
        ->execute([$email, now_sql(), $user['id'], $id]);
    if (etape_index($t['etape']) < etape_index('transmis')) travaux_set_etape((int)$id, 'transmis');
    travaux_evenement($t, $user, 'gestionnaire',
        ($renvoi ? 'Devis renvoyé au gestionnaire' : 'Devis transmis au gestionnaire') . " ($email) : " . devis_label($devis));
    json_response(['message' => 'Devis transmis au gestionnaire']);
}

// ═════════════════════════════════════════════════════════════════════════
//  5. Planning
// ═════════════════════════════════════════════════════════════════════════

// POST /api/travaux/:id/planning  { date_intervention, date_fin? }
if ($method === 'POST' && $id && $sub === 'planning') {
    $t    = travaux_require($user, $id);
    $body = get_body();
    $debut = nullable_date($body['date_intervention'] ?? null);
    $fin   = nullable_date($body['date_fin'] ?? null);
    if (!$debut) error_response('La date de début est requise');
    if ($fin && $fin < $debut) error_response('La date de fin doit être postérieure à la date de début');

    $pdo->prepare('UPDATE travaux SET date_intervention = ?, date_fin = ? WHERE id = ?')->execute([$debut, $fin, $id]);
    $changement = $t['date_intervention'] && substr($t['date_intervention'], 0, 10) !== $debut;
    if (etape_index($t['etape']) < etape_index('planifie')) travaux_set_etape((int)$id, 'planifie');

    $periode = 'début le ' . format_date_fr($debut) . ($fin ? ', fin prévue le ' . format_date_fr($fin) : '');
    travaux_evenement($t, $user, 'planning', ($changement ? 'Dates des travaux modifiées : ' : 'Date des travaux fixée : ') . $periode);
    json_response(['message' => 'Planning enregistré']);
}

// POST /api/travaux/:id/etape  { etape, commentaire? } — démarrage, réception, clôture, retour arrière…
if ($method === 'POST' && $id && $sub === 'etape') {
    $t    = travaux_require($user, $id);
    $body = get_body();
    $etape = $body['etape'] ?? '';
    if (!isset(TRAVAUX_ETAPES[$etape])) error_response('Étape inconnue');
    if ($etape === $t['etape']) json_response(['message' => 'Inchangé']);
    if ($etape === 'vote' || vote_ouvert($t)) error_response('Utilisez les actions du vote pour ouvrir ou fermer un vote', 409);

    $update = [];
    if ($etape === 'en_cours' && !$t['date_intervention']) $update['date_intervention'] = date('Y-m-d');
    if ($etape === 'reception') $update['date_reception'] = nullable_date($body['date_reception'] ?? null) ?? date('Y-m-d');
    foreach ($update as $col => $val) $pdo->prepare("UPDATE travaux SET $col = ? WHERE id = ?")->execute([$val, $id]);
    travaux_set_etape((int)$id, $etape);

    $messages = [
        'en_cours'  => 'Les travaux ont démarré',
        'reception' => 'Travaux terminés — réception le ' . format_date_fr($update['date_reception'] ?? null) . ', en attente des factures',
        'termine'   => 'Dossier clôturé',
    ];
    $msg = $messages[$etape] ?? ('Étape changée : ' . etape_label($t['etape']) . ' → ' . etape_label($etape));
    $com = trim($body['commentaire'] ?? '');
    travaux_evenement($t, $user, 'etape', $msg . ($com ? " — $com" : ''));
    json_response(['message' => 'Étape mise à jour']);
}

// ═════════════════════════════════════════════════════════════════════════
//  6. Journal de chantier (photos + commentaires)
// ═════════════════════════════════════════════════════════════════════════

// GET /api/travaux/:id/journal
if ($method === 'GET' && $id && $sub === 'journal' && !$p3) {
    travaux_require($user, $id);
    $stmt = $pdo->prepare("
        SELECT j.*, u.nom AS auteur_nom, u.prenom AS auteur_prenom
        FROM chantier_journal j LEFT JOIN users u ON j.auteur_id = u.id
        WHERE j.travaux_id = ?
        ORDER BY j.date_entree DESC, j.created_at DESC
    ");
    $stmt->execute([$id]);
    $entries = $stmt->fetchAll();

    if ($entries) {
        $ids = array_column($entries, 'id');
        $in  = implode(',', array_fill(0, count($ids), '?'));

        $ph = $pdo->prepare("SELECT id, entree_id, nom_original FROM chantier_journal_photos WHERE entree_id IN ($in) ORDER BY uploaded_at ASC, id ASC");
        $ph->execute($ids);
        $photos = [];
        foreach ($ph->fetchAll() as $p) $photos[$p['entree_id']][] = $p;

        $co = $pdo->prepare("
            SELECT c.*, u.nom AS auteur_nom, u.prenom AS auteur_prenom
            FROM chantier_journal_commentaires c LEFT JOIN users u ON c.auteur_id = u.id
            WHERE c.entree_id IN ($in) ORDER BY c.created_at ASC, c.id ASC");
        $co->execute($ids);
        $coms = [];
        foreach ($co->fetchAll() as $c) $coms[$c['entree_id']][] = $c;

        foreach ($entries as &$e) {
            $e['photos']       = $photos[$e['id']] ?? [];
            $e['commentaires'] = $coms[$e['id']] ?? [];
        }
        unset($e);
    }
    json_response($entries);
}

// GET /api/travaux/:id/journal/photos/:photoId — photo (authentifiée)
if ($method === 'GET' && $id && $sub === 'journal' && $p3 === 'photos' && $p4) {
    travaux_require($user, $id);
    $stmt = $pdo->prepare('
        SELECT p.* FROM chantier_journal_photos p
        JOIN chantier_journal j ON p.entree_id = j.id
        WHERE p.id = ? AND j.travaux_id = ?');
    $stmt->execute([$p4, $id]);
    $photo = $stmt->fetch();
    if (!$photo) error_response('Photo introuvable', 404);
    send_file_download($photo['chemin_fichier'], $photo['nom_original'], true);
}

// POST /api/travaux/:id/journal — nouvelle entrée (multipart : contenu, date_entree, photos[])
if ($method === 'POST' && $id && $sub === 'journal' && !$p3) {
    $t = travaux_require($user, $id);
    $contenu     = trim($_POST['contenu'] ?? '');
    $date_entree = trim($_POST['date_entree'] ?? '') ?: date('Y-m-d');
    if ($contenu === '') error_response('Le contenu est requis');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date_entree)) error_response('Format de date invalide (attendu : AAAA-MM-JJ)');

    $pdo->prepare('INSERT INTO chantier_journal (travaux_id, auteur_id, date_entree, contenu, created_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([$id, $user['id'], $date_entree, $contenu, now_sql()]);
    $entry_id = (int)$pdo->lastInsertId();

    $nb_photos = 0;
    if (!empty($_FILES['photos']['name'][0])) {
        $allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        $dir = UPLOADS_DIR . '/journal/' . (int)$id . '/' . $entry_id;
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $files = $_FILES['photos'];
        $ins = $pdo->prepare('INSERT INTO chantier_journal_photos (entree_id, nom_original, nom_fichier, chemin_fichier, uploaded_at) VALUES (?, ?, ?, ?, ?)');
        for ($i = 0, $n = count($files['name']); $i < $n; $i++) {
            if ($files['error'][$i] !== UPLOAD_ERR_OK || $files['size'][$i] > 10 * 1024 * 1024) continue;
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mime  = finfo_file($finfo, $files['tmp_name'][$i]);
            finfo_close($finfo);
            if (!in_array($mime, $allowed, true)) continue;
            $filename = uniqid('', true) . '-' . bin2hex(random_bytes(4)) . '.' . safe_extension($files['name'][$i]);
            $path     = $dir . '/' . $filename;
            if (move_uploaded_file($files['tmp_name'][$i], $path)) {
                $ins->execute([$entry_id, $files['name'][$i], $filename, $path, now_sql()]);
                $nb_photos++;
            }
        }
    }

    // Une première observation sur un chantier planifié signifie qu'il a démarré
    if ($t['etape'] === 'planifie' && $t['date_intervention'] && $date_entree >= substr($t['date_intervention'], 0, 10)) {
        travaux_set_etape((int)$id, 'en_cours');
        travaux_evenement($t, $user, 'etape', 'Les travaux ont démarré', false);
    }
    $extrait = mb_strimwidth($contenu, 0, 120, '…');
    travaux_evenement($t, $user, 'journal',
        'Suivi de chantier : ' . $extrait . ($nb_photos ? " ($nb_photos photo" . ($nb_photos > 1 ? 's' : '') . ')' : ''),
        true, null, '<p style="white-space:pre-wrap;color:#444">' . h($contenu) . '</p>');
    json_response(['id' => $entry_id, 'message' => 'Entrée ajoutée', 'photos' => $nb_photos], 201);
}

// POST /api/travaux/:id/journal/:entryId/commentaires  { contenu }
if ($method === 'POST' && $id && $sub === 'journal' && $p3 && $p4 === 'commentaires') {
    $t = travaux_require($user, $id);
    $stmt = $pdo->prepare('SELECT * FROM chantier_journal WHERE id = ? AND travaux_id = ?');
    $stmt->execute([$p3, $id]);
    if (!$stmt->fetch()) error_response('Entrée introuvable', 404);
    $contenu = trim(get_body()['contenu'] ?? '');
    if ($contenu === '') error_response('Commentaire vide');
    $pdo->prepare('INSERT INTO chantier_journal_commentaires (entree_id, auteur_id, contenu, created_at) VALUES (?, ?, ?, ?)')
        ->execute([$p3, $user['id'], $contenu, now_sql()]);
    $com_id = (int)$pdo->lastInsertId();
    travaux_evenement($t, $user, 'commentaire', 'Nouveau commentaire : ' . mb_strimwidth($contenu, 0, 120, '…'));
    json_response(['id' => $com_id, 'message' => 'Commentaire ajouté'], 201);
}

// DELETE /api/travaux/:id/journal/:entryId/commentaires/:comId — auteur ou admin
if ($method === 'DELETE' && $id && $sub === 'journal' && $p3 && $p4 === 'commentaires' && $p5) {
    travaux_require($user, $id);
    $stmt = $pdo->prepare('SELECT * FROM chantier_journal_commentaires WHERE id = ? AND entree_id = ?');
    $stmt->execute([$p5, $p3]);
    $c = $stmt->fetch();
    if (!$c) error_response('Commentaire introuvable', 404);
    if ((int)$c['auteur_id'] !== (int)$user['id'] && $user['role'] !== 'admin') error_response('Seul l\'auteur peut supprimer ce commentaire');
    $pdo->prepare('DELETE FROM chantier_journal_commentaires WHERE id = ?')->execute([$p5]);
    json_response(['message' => 'Commentaire supprimé']);
}

// DELETE /api/travaux/:id/journal/:entryId — auteur ou admin
if ($method === 'DELETE' && $id && $sub === 'journal' && $p3 && !$p4) {
    travaux_require($user, $id);
    $stmt = $pdo->prepare('SELECT * FROM chantier_journal WHERE id = ? AND travaux_id = ?');
    $stmt->execute([$p3, $id]);
    $entry = $stmt->fetch();
    if (!$entry) error_response('Entrée introuvable', 404);
    if ((int)$entry['auteur_id'] !== (int)$user['id'] && !is_cs($user)) error_response('Seul l\'auteur peut supprimer cette entrée');

    $photos = $pdo->prepare('SELECT chemin_fichier FROM chantier_journal_photos WHERE entree_id = ?');
    $photos->execute([$p3]);
    foreach ($photos->fetchAll() as $p) @unlink($p['chemin_fichier']);
    $pdo->prepare('DELETE FROM chantier_journal_photos WHERE entree_id = ?')->execute([$p3]);
    $pdo->prepare('DELETE FROM chantier_journal_commentaires WHERE entree_id = ?')->execute([$p3]);
    $pdo->prepare('DELETE FROM chantier_journal WHERE id = ?')->execute([$p3]);
    @rmdir(UPLOADS_DIR . '/journal/' . (int)$id . '/' . (int)$p3);
    json_response(['message' => 'Entrée supprimée']);
}

error_response('Route travaux introuvable', 404);

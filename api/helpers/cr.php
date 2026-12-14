<?php
/**
 * Outils des comptes rendus : liste des présents, mise en forme du texte (sections « ## »),
 * dates en français et génération du PDF (dompdf).
 */

const CR_JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const CR_MOIS  = ['', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
                  'septembre', 'octobre', 'novembre', 'décembre'];

/** « Bernard » « Martin » → « B. Martin » ; « Jean-Pierre » → « J.-P. Martin ». */
function cr_libelle_membre(?string $prenom, ?string $nom): string {
    $prenom = trim((string)$prenom);
    $nom    = trim((string)$nom);
    $init = '';
    if ($prenom !== '') {
        $parts = preg_split('/([\s-]+)/u', $prenom, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY);
        foreach ($parts as $p) {
            if (preg_match('/^[\s-]+$/u', $p)) { $init .= str_contains($p, '-') ? '-' : ' '; continue; }
            $init .= mb_strtoupper(mb_substr($p, 0, 1)) . '.';
        }
    }
    return trim($init . ' ' . $nom);
}

/** « 2026-11-20 » → « jeudi 20 novembre 2026 ». */
function cr_date_fr(?string $date, bool $avec_jour = true): string {
    if (!$date) return '';
    $ts = strtotime(substr($date, 0, 10));
    if ($ts === false) return '';
    $j = (int)date('j', $ts);
    $txt = ($j === 1 ? '1er' : $j) . ' ' . CR_MOIS[(int)date('n', $ts)] . ' ' . date('Y', $ts);
    return $avec_jour ? CR_JOURS[(int)date('w', $ts)] . ' ' . $txt : $txt;
}

/** « 18:30:00 » → « 18 h 30 » ; « 09:00 » → « 9 h ». */
function cr_heure_fr(?string $heure): string {
    if (!$heure || !preg_match('/^(\d{1,2}):(\d{2})/', $heure, $m)) return '';
    return (int)$m[1] . ' h' . ($m[2] !== '00' ? ' ' . $m[2] : '');
}

/** Valide « HH:MM » (ou HH:MM:SS) ; renvoie null si vide. */
function cr_heure_valide($v): ?string {
    if ($v === null || $v === '') return null;
    if (!preg_match('/^([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/', (string)$v, $m)) error_response('Heure invalide');
    return sprintf('%02d:%02d:00', $m[1], $m[2]);
}

/**
 * Découpe le texte brut en blocs : une ligne qui commence par « ## » est un titre de section,
 * numéroté automatiquement. Le reste est groupé en paragraphes (lignes séparées par une ligne vide).
 * Même logique que src/utils/crTexte.js côté site.
 * @return array<int, array{type: string, numero?: int, titre?: string, lignes?: string[]}>
 */
function cr_blocs(string $texte): array {
    $blocs = []; $para = []; $n = 0;
    $flush = function () use (&$blocs, &$para) {
        if ($para) { $blocs[] = ['type' => 'paragraphe', 'lignes' => $para]; $para = []; }
    };
    foreach (preg_split('/\r\n|\r|\n/', $texte) as $ligne) {
        if (preg_match('/^\s*##(.*)$/u', $ligne, $m)) {
            $flush();
            $blocs[] = ['type' => 'section', 'numero' => ++$n, 'titre' => trim($m[1])];
        } elseif (trim($ligne) === '') {
            $flush();
        } else {
            $para[] = rtrim($ligne);
        }
    }
    $flush();
    return $blocs;
}

/** Version texte (sections numérotées) — utilisée si on a besoin du texte à plat. */
function cr_texte_numerote(string $texte): string {
    $out = [];
    foreach (cr_blocs($texte) as $b) {
        $out[] = $b['type'] === 'section' ? "{$b['numero']}. {$b['titre']}" : implode("\n", $b['lignes']);
    }
    return implode("\n\n", $out);
}

/** Nom affiché d'un extérieur : « M. Jean Dupont » (ou l'organisation seule si la fiche n'a pas de nom). */
function cr_nom_externe(array $e): string {
    $nom = trim(implode(' ', array_filter([$e['civilite'] ?? null, $e['prenom'] ?? null, $e['nom'] ?? null])));
    return $nom;
}

/**
 * Présents de plusieurs comptes rendus, indexés par bulletin_id.
 * Ne renvoie que des noms, fonctions et organisations (jamais de coordonnées) :
 * c'est ce que voient aussi les résidents.
 */
function cr_presences(PDO $pdo, array $bulletin_ids): array {
    $res = [];
    foreach ($bulletin_ids as $bid) $res[(int)$bid] = ['membres' => [], 'externes' => []];
    if (!$bulletin_ids) return $res;
    $in = implode(',', array_fill(0, count($bulletin_ids), '?'));

    $stmt = $pdo->prepare("
        SELECT p.bulletin_id, p.user_id, p.libelle, u.prenom, u.nom
        FROM bulletin_presences p LEFT JOIN users u ON u.id = p.user_id
        WHERE p.externe_id IS NULL AND p.bulletin_id IN ($in)");
    $stmt->execute(array_values($bulletin_ids));
    foreach ($stmt->fetchAll() as $r) {
        $lib = $r['nom'] !== null ? cr_libelle_membre($r['prenom'], $r['nom']) : $r['libelle'];
        $res[(int)$r['bulletin_id']]['membres'][] = ['user_id' => $r['user_id'] !== null ? (int)$r['user_id'] : null, 'libelle' => $lib, 'tri' => mb_strtolower((string)$r['nom'] ?: (string)$lib)];
    }

    $stmt = $pdo->prepare("
        SELECT p.bulletin_id, e.id, e.civilite, e.prenom, e.nom, e.fonction, o.nom AS organisation_nom
        FROM bulletin_presences p
        JOIN contacts_externes e ON e.id = p.externe_id
        LEFT JOIN organisations o ON o.id = e.organisation_id
        WHERE p.bulletin_id IN ($in)
        ORDER BY o.nom, e.nom, e.prenom");
    $stmt->execute(array_values($bulletin_ids));
    foreach ($stmt->fetchAll() as $r) {
        $res[(int)$r['bulletin_id']]['externes'][] = [
            'externe_id' => (int)$r['id'], 'nom_affiche' => cr_nom_externe($r),
            'fonction' => $r['fonction'], 'organisation_nom' => $r['organisation_nom'],
        ];
    }
    foreach ($res as &$p) {
        usort($p['membres'], fn($a, $b) => strcmp($a['tri'], $b['tri']));
        $p['membres'] = array_map(fn($m) => ['user_id' => $m['user_id'], 'libelle' => $m['libelle']], $p['membres']);
    }
    return $res;
}

/**
 * Remplace la liste des présents d'un compte rendu.
 * $membres : ids de comptes du conseil syndical ; $externes : ids de fiches extérieures.
 */
function cr_enregistrer_presences(PDO $pdo, int $bid, array $membres, array $externes): void {
    $membres  = array_values(array_unique(array_map('intval', $membres)));
    $externes = array_values(array_unique(array_map('intval', $externes)));

    $libelles = [];
    if ($membres) {
        $in = implode(',', array_fill(0, count($membres), '?'));
        $stmt = $pdo->prepare("SELECT id, prenom, nom, role FROM users WHERE id IN ($in)");
        $stmt->execute($membres);
        $trouves = [];
        foreach ($stmt->fetchAll() as $u) $trouves[(int)$u['id']] = $u;
        // Un membre déjà enregistré comme présent reste accepté même s'il a quitté le conseil depuis.
        $deja = $pdo->prepare('SELECT user_id FROM bulletin_presences WHERE bulletin_id = ? AND user_id IS NOT NULL');
        $deja->execute([$bid]);
        $deja = array_map('intval', $deja->fetchAll(PDO::FETCH_COLUMN));
        foreach ($membres as $uid) {
            $u = $trouves[$uid] ?? null;
            if (!$u) error_response('Membre introuvable', 400);
            if (!in_array($u['role'], ['admin', 'conseil_syndical'], true) && !in_array($uid, $deja, true)) {
                error_response("{$u['prenom']} {$u['nom']} n'est pas membre du conseil syndical", 400);
            }
            $libelles[$uid] = cr_libelle_membre($u['prenom'], $u['nom']);
        }
    }
    if ($externes) {
        $in = implode(',', array_fill(0, count($externes), '?'));
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM contacts_externes WHERE id IN ($in)");
        $stmt->execute($externes);
        if ((int)$stmt->fetchColumn() !== count($externes)) error_response('Contact extérieur introuvable', 400);
    }

    // Les lignes dont le compte a été supprimé (user_id NULL, nom gardé dans libelle) sont conservées.
    $pdo->prepare('DELETE FROM bulletin_presences WHERE bulletin_id = ? AND (user_id IS NOT NULL OR externe_id IS NOT NULL)')->execute([$bid]);
    $ins = $pdo->prepare('INSERT INTO bulletin_presences (bulletin_id, user_id, externe_id, libelle) VALUES (?, ?, ?, ?)');
    foreach ($membres as $uid)  $ins->execute([$bid, $uid, null, $libelles[$uid]]);
    foreach ($externes as $eid) $ins->execute([$bid, null, $eid, null]);
}

/* ------------------------------------------------------------------ PDF */

function cr_h(?string $s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

/** Construit le HTML du compte rendu pour dompdf. */
function cr_html_pdf(array $b, array $presents, bool $interne, string $auteur): string {
    $residence = defined('RESIDENCE_NOM') ? RESIDENCE_NOM : 'Résidence';
    $logo = '';
    $logo_path = defined('LOGO_PDF_PATH') ? LOGO_PDF_PATH : null;
    if ($logo_path && is_readable($logo_path)) {
        $mime = function_exists('mime_content_type') ? (mime_content_type($logo_path) ?: 'image/png') : 'image/png';
        $logo = '<img class="logo" src="data:' . $mime . ';base64,' . base64_encode(file_get_contents($logo_path)) . '">';
    }

    $est_cr = $b['categorie'] === 'CR_réunion';
    $infos = [];
    if ($b['date_reunion']) $infos[] = cr_h(mb_strtoupper(mb_substr(cr_date_fr($b['date_reunion']), 0, 1)) . mb_substr(cr_date_fr($b['date_reunion']), 1));
    if (!empty($b['heure_reunion'])) $infos[] = cr_h(cr_heure_fr($b['heure_reunion']));
    if (!empty($b['salle'])) $infos[] = cr_h($b['salle']);
    $infos_html = $infos ? '<p class="infos">' . implode(' &nbsp;·&nbsp; ', $infos) . '</p>' : '';

    $bandeau = $interne
        ? '<div class="interne">Document interne au conseil syndical — ne pas diffuser'
          . ($auteur ? '<br><span>Rédigé par ' . cr_h($auteur) . '</span>' : '') . '</div>'
        : '';

    $presents_html = '';
    if ($presents['membres'] || $presents['externes']) {
        $presents_html .= '<div class="presents"><h2>Présents</h2>';
        if ($presents['membres']) {
            $presents_html .= '<p class="groupe">Membres du conseil syndical</p><p class="liste">'
                . implode(', ', array_map(fn($m) => cr_h($m['libelle']), $presents['membres'])) . '</p>';
        }
        if ($presents['externes']) {
            $presents_html .= '<p class="groupe">Personnes extérieures</p><ul>';
            foreach ($presents['externes'] as $e) {
                $ligne = cr_h($e['nom_affiche']);
                if ($e['fonction']) $ligne .= ($ligne ? ', ' : '') . cr_h($e['fonction']);
                if ($e['organisation_nom']) $ligne .= ($ligne ? ' — ' : '') . '<em>' . cr_h($e['organisation_nom']) . '</em>';
                $presents_html .= '<li>' . $ligne . '</li>';
            }
            $presents_html .= '</ul>';
        }
        $presents_html .= '</div>';
    }

    $corps = '';
    foreach (cr_blocs($b['contenu']) as $bl) {
        $corps .= $bl['type'] === 'section'
            ? '<h3><span class="num">' . $bl['numero'] . '.</span> ' . cr_h($bl['titre']) . '</h3>'
            : '<p>' . implode('<br>', array_map('cr_h', $bl['lignes'])) . '</p>';
    }

    $sous_titre = $est_cr ? 'Conseil syndical' : '';

    return '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>
@page { margin: 22mm 20mm 20mm 20mm; }
body { font-family: "DejaVu Sans", sans-serif; font-size: 10.5pt; line-height: 1.45; color: #222; }
.entete { width: 100%; border-collapse: collapse; margin-bottom: 6mm; }
.entete td { vertical-align: middle; padding: 0; }
.logo { width: 24mm; height: 24mm; }
.residence { font-size: 14pt; font-weight: bold; letter-spacing: .5pt; text-transform: uppercase; }
.sous { font-size: 9.5pt; color: #666; margin-top: 1mm; }
h1 { font-size: 15pt; margin: 0 0 1.5mm; }
.infos { margin: 0 0 4mm; color: #444; }
.interne { border: 1.2pt solid #b3261e; color: #b3261e; padding: 2.5mm 3mm; margin: 0 0 5mm; font-weight: bold; font-size: 9.5pt; }
.interne span { font-weight: normal; color: #6b1a14; }
.presents { border-top: .8pt solid #999; border-bottom: .8pt solid #999; padding: 2mm 0 2.5mm; margin-bottom: 6mm; }
.presents h2 { font-size: 11pt; margin: 0 0 1.5mm; text-transform: uppercase; letter-spacing: .6pt; }
.groupe { margin: 1.5mm 0 .5mm; font-weight: bold; font-size: 9.5pt; color: #555; }
.liste { margin: 0; }
.presents ul { margin: 0; padding-left: 5mm; }
.presents li { margin: 0 0 .6mm; }
h3 { font-size: 11.5pt; margin: 6mm 0 2mm; padding-bottom: 1mm; border-bottom: .6pt solid #ccc; page-break-after: avoid; }
h3 .num { color: #555; }
p { margin: 0 0 3mm; }
</style></head><body>
<table class="entete"><tr>'
        . ($logo ? '<td style="width:28mm">' . $logo . '</td>' : '')
        . '<td><div class="residence">' . cr_h($residence) . '</div>'
        . ($sous_titre ? '<div class="sous">' . $sous_titre . '</div>' : '') . '</td></tr></table>'
        . $bandeau
        . '<h1>' . cr_h($b['titre']) . '</h1>' . $infos_html
        . $presents_html
        . $corps
        . '</body></html>';
}

/** Envoie le PDF au navigateur (téléchargement). */
function cr_envoyer_pdf(array $b, array $presents, bool $interne, string $auteur): void {
    $autoload = defined('VENDOR_AUTOLOAD') ? VENDOR_AUTOLOAD : __DIR__ . '/../vendor/autoload.php';
    if (!is_readable($autoload)) error_response("La génération de PDF n'est pas installée sur le serveur (dossier vendor manquant)", 500);
    require_once $autoload;

    $options = new \Dompdf\Options();
    $options->set('defaultFont', 'DejaVu Sans');
    $options->set('isRemoteEnabled', false);
    $options->set('tempDir', sys_get_temp_dir());
    $dompdf = new \Dompdf\Dompdf($options);
    $dompdf->loadHtml(cr_html_pdf($b, $presents, $interne, $auteur), 'UTF-8');
    $dompdf->setPaper('A4', 'portrait');
    $dompdf->render();

    // Pied de page : pagination (+ mention interne tant que c'est privé)
    $canvas = $dompdf->getCanvas();
    $font = $dompdf->getFontMetrics()->getFont('DejaVu Sans');
    $w = $canvas->get_width(); $h = $canvas->get_height();
    $canvas->page_text($w - 95, $h - 34, 'Page {PAGE_NUM}/{PAGE_COUNT}', $font, 8, [0.4, 0.4, 0.4]);
    if ($interne) $canvas->page_text(57, $h - 34, 'Document interne au conseil syndical', $font, 8, [0.7, 0.15, 0.12]);

    $base = $b['date_reunion'] ? 'CR-' . substr($b['date_reunion'], 0, 10) : 'CR-' . (int)$b['id'];
    $nom_fichier = $base . ($interne ? '-interne' : '') . '.pdf';
    $pdf = $dompdf->output();
    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="' . $nom_fichier . '"');
    header('Content-Length: ' . strlen($pdf));
    header('Cache-Control: private, no-store');
    echo $pdf;
    exit;
}

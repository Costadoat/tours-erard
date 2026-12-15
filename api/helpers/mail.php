<?php
require_once __DIR__ . '/../config.php';

function send_mail(string $to, string $subject, string $html): bool {
    $encoded_subject   = mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n");
    $encoded_from_name = mb_encode_mimeheader(MAIL_FROM_NAME, 'UTF-8', 'B', "\r\n");

    $headers  = "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/html; charset=UTF-8\r\n";
    $headers .= "From: " . $encoded_from_name . " <" . MAIL_FROM . ">\r\n";
    $headers .= "X-Mailer: PHP/" . phpversion();
    return mail($to, $encoded_subject, $html, $headers);
}

/** Échappe un texte saisi par un utilisateur avant de l'insérer dans un email HTML. */
function mail_e($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

function mail_validation_code(array $user): void {
    $email = $user['email'];
    $user = array_map('mail_e', $user);
    $html = "
    <div style='font-family:sans-serif;max-width:500px;margin:0 auto'>
        <h2 style='color:#111'>Bienvenue sur le site des Tours Érard !</h2>
        <p>Bonjour <strong>{$user['prenom']} {$user['nom']}</strong>,</p>
        <p>Votre demande d'inscription a bien été reçue.</p>
        <p>Pour activer votre compte, transmettez ce code au gardien :</p>
        <div style='background:#f5f5f3;border-radius:12px;padding:2rem;text-align:center;margin:1.5rem 0'>
            <span style='font-size:3rem;font-weight:700;letter-spacing:0.3em;color:#111'>{$user['code_validation']}</span>
        </div>
        <p style='color:#666;font-size:0.875rem'>Le gardien transmettra ce code à un administrateur qui validera votre compte.</p>
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · 11–15 rue Érard, 75012 Paris</p>
    </div>";
    send_mail($email, 'Tours Érard — Votre code d\'activation', $html);
}

function mail_nouvel_inscrit(array $user, array $admins): void {
    $user = array_map('mail_e', $user);
    $html = "
    <div style='font-family:sans-serif;max-width:500px;margin:0 auto'>
        <h2 style='color:#111'>Nouvelle inscription à valider</h2>
        <p><strong>{$user['prenom']} {$user['nom']}</strong> vient de créer un compte.</p>
        <table style='width:100%;border-collapse:collapse;margin:1.5rem 0'>
            <tr><td style='color:#666;padding:0.25rem 0'>Email</td><td>{$user['email']}</td></tr>
            <tr><td style='color:#666;padding:0.25rem 0'>Appartement</td><td>{$user['numero_appartement']}</td></tr>
        </table>
        <p style='margin-top:1.5rem'>
            <a href='" . FRONTEND_URL . "/admin/users' style='background:#111;color:#fff;padding:0.6rem 1.25rem;border-radius:8px;text-decoration:none'>
                Voir les demandes en attente
            </a>
        </p>
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · 11–15 rue Érard, 75012 Paris</p>
    </div>";
    foreach ($admins as $a) {
        send_mail($a['email'], 'Tours Érard — Nouvelle inscription à valider', $html);
    }
}

function mail_compte_valide(array $user): void {
    $email = $user['email'];
    $user = array_map('mail_e', $user);
    $html = "
    <div style='font-family:sans-serif;max-width:500px;margin:0 auto'>
        <h2 style='color:#111'>Votre compte est activé !</h2>
        <p>Bonjour <strong>{$user['prenom']} {$user['nom']}</strong>,</p>
        <p>Votre compte a été validé par un administrateur. Vous pouvez maintenant vous connecter.</p>
        <p style='margin-top:1.5rem'>
            <a href='" . FRONTEND_URL . "/login' style='background:#111;color:#fff;padding:0.6rem 1.25rem;border-radius:8px;text-decoration:none'>
                Me connecter
            </a>
        </p>
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · 11–15 rue Érard, 75012 Paris</p>
    </div>";
    send_mail($email, 'Tours Érard — Votre compte est activé', $html);
}

function mail_nouveau_bulletin(array $bulletin, array $abonnes): void {
    $html = "
    <div style='font-family:sans-serif;max-width:500px;margin:0 auto'>
        <h2 style='color:#111'>Nouvelle publication du conseil syndical</h2>
        <h3>{$bulletin['titre']}</h3>
        <p style='color:#555'>{$bulletin['contenu']}</p>
        <p style='margin-top:1.5rem'>
            <a href='" . FRONTEND_URL . "/comptes-rendus' style='background:#111;color:#fff;padding:0.6rem 1.25rem;border-radius:8px;text-decoration:none'>
                Lire le compte rendu
            </a>
        </p>
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · Vous recevez cet email car vous êtes abonné aux bulletins.<br>
        <a href='" . FRONTEND_URL . "/compte'>Gérer mes préférences</a></p>
    </div>";
    foreach ($abonnes as $a) {
        send_mail($a['email'], 'Tours Érard — Nouveau bulletin : ' . $bulletin['titre'], $html);
    }
}

function mail_nouvelle_annonce(array $annonce, array $abonnes): void {
    $html = "
    <div style='font-family:sans-serif;max-width:500px;margin:0 auto'>
        <h2 style='color:#111'>Nouvelle annonce publiée</h2>
        <h3>{$annonce['titre']}</h3>
        <p style='color:#555'>{$annonce['contenu']}</p>
        <p style='margin-top:1.5rem'>
            <a href='" . FRONTEND_URL . "/annonces' style='background:#111;color:#fff;padding:0.6rem 1.25rem;border-radius:8px;text-decoration:none'>
                Voir l'annonce
            </a>
        </p>
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · Vous recevez cet email car vous êtes abonné aux annonces.<br>
        <a href='" . FRONTEND_URL . "/compte'>Gérer mes préférences</a></p>
    </div>";
    foreach ($abonnes as $a) {
        send_mail($a['email'], 'Tours Érard — Nouvelle annonce : ' . $annonce['titre'], $html);
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  Travaux
// ═══════════════════════════════════════════════════════════════════════════

/** Envoi HTML avec pièces jointes (MIME multipart). $attachments = [['path' => ..., 'name' => ...], ...] */
function send_mail_attachments(string $to, string $subject, string $html, array $attachments = [], ?string $cc = null, ?string $reply_to = null): bool {
    $boundary          = 'b_' . bin2hex(random_bytes(12));
    $encoded_subject   = mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n");
    $encoded_from_name = mb_encode_mimeheader(MAIL_FROM_NAME, 'UTF-8', 'B', "\r\n");

    $headers  = "MIME-Version: 1.0\r\n";
    $headers .= "From: " . $encoded_from_name . " <" . MAIL_FROM . ">\r\n";
    if ($cc)       $headers .= "Cc: $cc\r\n";
    if ($reply_to) $headers .= "Reply-To: $reply_to\r\n";
    $headers .= "Content-Type: multipart/mixed; boundary=\"$boundary\"\r\n";
    $headers .= "X-Mailer: PHP/" . phpversion();

    $body  = "--$boundary\r\n";
    $body .= "Content-Type: text/html; charset=UTF-8\r\n";
    $body .= "Content-Transfer-Encoding: base64\r\n\r\n";
    $body .= chunk_split(base64_encode($html)) . "\r\n";

    foreach ($attachments as $a) {
        if (!is_file($a['path'])) continue;
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime  = finfo_file($finfo, $a['path']) ?: 'application/octet-stream';
        finfo_close($finfo);
        $name  = mb_encode_mimeheader($a['name'], 'UTF-8', 'B', "\r\n");
        $body .= "--$boundary\r\n";
        $body .= "Content-Type: $mime; name=\"$name\"\r\n";
        $body .= "Content-Transfer-Encoding: base64\r\n";
        $body .= "Content-Disposition: attachment; filename=\"$name\"\r\n\r\n";
        $body .= chunk_split(base64_encode(file_get_contents($a['path']))) . "\r\n";
    }
    $body .= "--$boundary--";

    return mail($to, $encoded_subject, $body, $headers);
}

function mail_travaux_layout(string $titre, string $contenu, string $lien_label, string $lien, string $footer = ''): string {
    $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    return "
    <div style='font-family:sans-serif;max-width:560px;margin:0 auto'>
        <h2 style='color:#111'>{$e($titre)}</h2>
        $contenu
        <p style='margin-top:1.5rem'>
            <a href='{$e($lien)}' style='background:#111;color:#fff;padding:0.6rem 1.25rem;border-radius:8px;text-decoration:none'>{$e($lien_label)}</a>
        </p>
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · 11–15 rue Érard, 75012 Paris" . ($footer ? "<br>$footer" : '') . "</p>
    </div>";
}

/** Notification d'activité sur un projet, envoyée aux membres de la commission. */
function mail_travaux_notification(array $dest, array $travaux, string $message, string $auteur, string $details_html = ''): void {
    $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    $contenu = "
        <p>Bonjour <strong>{$e($dest['prenom'])}</strong>,</p>
        <p style='font-size:1.05rem'>{$e($message)}</p>"
        . ($auteur ? "<p style='color:#888;font-size:0.85rem'>par {$e($auteur)}</p>" : '')
        . $details_html;
    $html = mail_travaux_layout(
        $travaux['titre'], $contenu, 'Voir le projet', FRONTEND_URL . '/travaux/' . $travaux['id'],
        "Vous recevez cet email car vous suivez les travaux de la commission.<br><a href='" . FRONTEND_URL . "/compte'>Gérer mes préférences</a>"
    );
    send_mail($dest['email'], 'Travaux — ' . $travaux['titre'] . ' : ' . mb_strimwidth($message, 0, 70, '…'), $html);
}

/** Transmission du devis retenu au gestionnaire / syndic. */
function mail_gestionnaire_devis(string $to, array $travaux, array $devis, array $expediteur, string $message = ''): bool {
    $e   = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    $eur = fn($m) => $m === null || $m === '' ? '—' : number_format((float)$m, 2, ',', ' ') . ' €';
    $exp = trim($expediteur['prenom'] . ' ' . $expediteur['nom']);
    $contenu = "
        <p>Bonjour,</p>
        <p>La commission travaux du conseil syndical des Tours Érard a retenu le devis ci-joint
           et vous remercie de bien vouloir procéder à la commande des travaux.</p>"
        . ($message ? "<div style='background:#f5f5f3;border-radius:8px;padding:1rem;margin:1rem 0;white-space:pre-wrap'>{$e($message)}</div>" : '') . "
        <table style='width:100%;border-collapse:collapse;margin:1.25rem 0;font-size:0.9rem'>
            <tr><td style='color:#666;padding:0.3rem 0;width:40%'>Projet</td><td><strong>{$e($travaux['titre'])}</strong></td></tr>"
        . ($travaux['localisation'] ? "<tr><td style='color:#666;padding:0.3rem 0'>Localisation</td><td>{$e($travaux['localisation'])}</td></tr>" : '') . "
            <tr><td style='color:#666;padding:0.3rem 0'>Entreprise</td><td>{$e($devis['entreprise'] ?: '—')}</td></tr>
            <tr><td style='color:#666;padding:0.3rem 0'>Montant TTC</td><td>{$eur($devis['montant_ttc'])}</td></tr>
            <tr><td style='color:#666;padding:0.3rem 0'>Fichier</td><td>{$e($devis['nom_original'])}</td></tr>
        </table>"
        . ($travaux['description'] ? "<p style='color:#555;white-space:pre-wrap'>{$e($travaux['description'])}</p>" : '') . "
        <p>Merci de nous indiquer la date de début d'intervention dès qu'elle sera connue.</p>
        <p>Cordialement,<br>{$e($exp)}<br>pour le conseil syndical</p>";
    $html = "
    <div style='font-family:sans-serif;max-width:560px;margin:0 auto'>
        <h2 style='color:#111'>Devis validé — {$e($travaux['titre'])}</h2>
        $contenu
        <hr style='border:none;border-top:1px solid #e5e5e5;margin:1.5rem 0'>
        <p style='color:#aaa;font-size:0.8rem'>Tours Érard · 11–15 rue Érard, 75012 Paris</p>
    </div>";
    return send_mail_attachments(
        $to,
        'Tours Érard — Devis validé : ' . $travaux['titre'],
        $html,
        [['path' => $devis['chemin_fichier'], 'name' => $devis['nom_original']]],
        $expediteur['email'] ?? null,
        $expediteur['email'] ?? null
    );
}

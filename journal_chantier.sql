-- Migration : Journal de chantier
-- À exécuter après avoir créé les tables travaux et users

CREATE TABLE IF NOT EXISTS chantier_journal (
    id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    travaux_id   INT UNSIGNED NOT NULL,
    auteur_id    INT UNSIGNED NOT NULL,
    date_entree  DATE NOT NULL,
    contenu      TEXT NOT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (travaux_id) REFERENCES travaux(id) ON DELETE CASCADE,
    FOREIGN KEY (auteur_id)  REFERENCES users(id)   ON DELETE CASCADE,
    INDEX idx_travaux_id (travaux_id),
    INDEX idx_date_entree (date_entree)
);

CREATE TABLE IF NOT EXISTS chantier_journal_photos (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    entree_id   INT UNSIGNED NOT NULL,
    nom_original VARCHAR(255) NOT NULL,
    nom_fichier  VARCHAR(255) NOT NULL,
    chemin_fichier VARCHAR(512) NOT NULL,
    uploaded_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (entree_id) REFERENCES chantier_journal(id) ON DELETE CASCADE,
    INDEX idx_entree_id (entree_id)
);

-- ============================================================================
-- Migration : workflow complet de suivi des travaux (commission travaux)
-- À exécuter UNE SEULE FOIS dans phpMyAdmin (OVH) sur la base existante.
-- Faites une sauvegarde (Exporter) avant.
-- ============================================================================

-- ─── 1. Projets de travaux ─────────────────────────────────────────────────
-- `etape` devient la source de vérité du workflow. Les colonnes historiques
-- `statut` et `terminé` sont conservées et tenues à jour automatiquement par l'API.
ALTER TABLE travaux
  ADD COLUMN etape                    VARCHAR(20)   NOT NULL DEFAULT 'projet',
  ADD COLUMN priorite                 VARCHAR(10)   NOT NULL DEFAULT 'normale',
  ADD COLUMN localisation             VARCHAR(255)  NULL,
  ADD COLUMN budget_estime            DECIMAL(12,2) NULL,
  ADD COLUMN vote_ouvert_at           DATETIME      NULL,
  ADD COLUMN vote_date_limite         DATE          NULL,
  ADD COLUMN vote_cloture_at          DATETIME      NULL,
  ADD COLUMN gestionnaire_email       VARCHAR(255)  NULL,
  ADD COLUMN envoye_gestionnaire_at   DATETIME      NULL,
  ADD COLUMN envoye_gestionnaire_par  INT           NULL,
  ADD COLUMN envoye_gestionnaire_mode VARCHAR(10)   NULL,  -- 'site' ou 'manuel' (messagerie perso)
  ADD COLUMN date_reception           DATE          NULL;

-- Reprise des projets existants
UPDATE travaux SET etape = 'en_cours' WHERE statut = 'en_cours';
UPDATE travaux SET etape = 'termine'  WHERE statut = 'terminé' OR `terminé` = 1;
UPDATE travaux SET etape = 'planifie' WHERE etape = 'projet' AND date_intervention IS NOT NULL;
UPDATE travaux t SET etape = 'valide'
  WHERE etape = 'projet'
    AND EXISTS (SELECT 1 FROM travaux_documents d WHERE d.travaux_id = t.id AND d.devis_choisi = 1);
UPDATE travaux t SET etape = 'devis'
  WHERE etape = 'projet'
    AND EXISTS (SELECT 1 FROM travaux_documents d WHERE d.travaux_id = t.id AND d.type = 'devis');

-- ─── 2. Documents : infos structurées sur devis / factures ────────────────
ALTER TABLE travaux_documents
  ADD COLUMN entreprise     VARCHAR(255)  NULL,
  ADD COLUMN montant_ttc    DECIMAL(12,2) NULL,
  ADD COLUMN date_document  DATE          NULL,
  ADD COLUMN commentaire    TEXT          NULL,
  ADD COLUMN facture_payee  TINYINT(1)    NOT NULL DEFAULT 0;

-- ─── 3. Votes de la commission ─────────────────────────────────────────────
-- document_id NULL = « aucun de ces devis »
CREATE TABLE IF NOT EXISTS travaux_votes (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  travaux_id   INT NOT NULL,
  user_id      INT NOT NULL,
  document_id  INT NULL,
  commentaire  TEXT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NULL,
  UNIQUE KEY uq_vote (travaux_id, user_id),
  KEY idx_vote_travaux (travaux_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── 4. Historique (fil d'activité de chaque projet) ──────────────────────
CREATE TABLE IF NOT EXISTS travaux_historique (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  travaux_id  INT NOT NULL,
  user_id     INT NULL,
  type        VARCHAR(40) NOT NULL,
  message     VARCHAR(500) NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hist_travaux (travaux_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── 5. Notifications in-app ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  travaux_id  INT NULL,
  type        VARCHAR(40) NOT NULL,
  message     VARCHAR(500) NOT NULL,
  lien        VARCHAR(255) NULL,
  lu          TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id, lu, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── 6. Commentaires sur les entrées du journal de chantier ───────────────
CREATE TABLE IF NOT EXISTS chantier_journal_commentaires (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  entree_id   INT NOT NULL,
  auteur_id   INT NOT NULL,
  contenu     TEXT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_com_entree (entree_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── 7. Préférence email « travaux » (activée par défaut) ─────────────────
ALTER TABLE users ADD COLUMN notif_travaux TINYINT(1) NOT NULL DEFAULT 1;

-- ─── 8. Commission travaux : seuls ses membres accèdent aux projets ───────
-- Cochez gere_travaux = 1 sur la (ou les) commission(s) qui suivent les travaux.
ALTER TABLE commissions ADD COLUMN gere_travaux TINYINT(1) NOT NULL DEFAULT 0;
UPDATE commissions SET gere_travaux = 1 WHERE nom LIKE '%travaux%';

-- Une commission ne peut compter que des membres du conseil syndical (ou admins) :
-- on retire les éventuels résidents déjà inscrits.
DELETE uc FROM user_commissions uc
  JOIN users u ON u.id = uc.user_id
  WHERE u.role NOT IN ('admin', 'conseil_syndical');

-- Les projets existants sont rattachés à la commission travaux
UPDATE travaux SET commission_id = (SELECT id FROM commissions WHERE gere_travaux = 1 ORDER BY id LIMIT 1)
  WHERE commission_id IS NULL;

-- ─── 9. Comptes rendus / bulletins : brouillon privé (CS) puis publication ─
-- visibilite = 'cs'        : lisible uniquement par le conseil syndical
-- visibilite = 'residents' : publié, lisible par tous les utilisateurs connectés
ALTER TABLE bulletins
  ADD COLUMN visibilite  VARCHAR(10) NOT NULL DEFAULT 'residents',
  ADD COLUMN date_reunion DATE NULL,
  ADD COLUMN publie_at   DATETIME NULL,
  ADD COLUMN updated_at  DATETIME NULL;
UPDATE bulletins SET publie_at = created_at WHERE publie_at IS NULL;

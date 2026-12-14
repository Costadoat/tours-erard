-- =====================================================================
-- Comptes rendus : présents, contacts extérieurs, heure et salle de réunion
-- MariaDB 10.5+ — peut être relancée sans risque (IF NOT EXISTS partout).
-- Faire une sauvegarde de la base avant de l'exécuter.
-- =====================================================================

-- 1. Organisations extérieures (syndic, entreprises, architectes…)
CREATE TABLE IF NOT EXISTS `organisations` (
  `id`          int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom`         varchar(200) DEFAULT NULL,
  `type`        varchar(30)  DEFAULT NULL,
  `adresse`     varchar(255) DEFAULT NULL,
  `code_postal` varchar(10)  DEFAULT NULL,
  `ville`       varchar(120) DEFAULT NULL,
  `email`       varchar(190) DEFAULT NULL,
  `telephone`   varchar(30)  DEFAULT NULL,
  `site_web`    varchar(255) DEFAULT NULL,
  `notes`       text         DEFAULT NULL,
  `created_at`  datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at`  datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_org_nom` (`nom`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Personnes extérieures (une fiche par personne, rattachée ou non à une organisation)
CREATE TABLE IF NOT EXISTS `contacts_externes` (
  `id`              int(10) unsigned NOT NULL AUTO_INCREMENT,
  `organisation_id` int(10) unsigned DEFAULT NULL,
  `civilite`        varchar(10)  DEFAULT NULL,
  `prenom`          varchar(100) DEFAULT NULL,
  `nom`             varchar(100) DEFAULT NULL,
  `fonction`        varchar(150) DEFAULT NULL,
  `email`           varchar(190) DEFAULT NULL,
  `telephone`       varchar(30)  DEFAULT NULL,
  `mobile`          varchar(30)  DEFAULT NULL,
  `notes`           text         DEFAULT NULL,
  `created_at`      datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at`      datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ce_nom` (`nom`),
  KEY `fk_ce_organisation` (`organisation_id`),
  CONSTRAINT `fk_ce_organisation` FOREIGN KEY (`organisation_id`) REFERENCES `organisations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Présents à une réunion : soit un membre du conseil (user_id), soit un extérieur (externe_id).
--    `libelle` garde « B. Martin » au moment de l'enregistrement : si le compte est supprimé
--    un jour, le nom reste dans les anciens comptes rendus.
CREATE TABLE IF NOT EXISTS `bulletin_presences` (
  `id`          int(10) unsigned NOT NULL AUTO_INCREMENT,
  `bulletin_id` int(10) unsigned NOT NULL,
  `user_id`     int(10) unsigned DEFAULT NULL,
  `externe_id`  int(10) unsigned DEFAULT NULL,
  `libelle`     varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bp_user`    (`bulletin_id`, `user_id`),
  UNIQUE KEY `uq_bp_externe` (`bulletin_id`, `externe_id`),
  KEY `fk_bp_user` (`user_id`),
  KEY `fk_bp_externe` (`externe_id`),
  CONSTRAINT `fk_bp_bulletin` FOREIGN KEY (`bulletin_id`) REFERENCES `bulletins` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bp_user`     FOREIGN KEY (`user_id`)     REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_bp_externe`  FOREIGN KEY (`externe_id`)  REFERENCES `contacts_externes` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Heure et salle de la réunion
ALTER TABLE `bulletins`
  ADD COLUMN IF NOT EXISTS `heure_reunion` time DEFAULT NULL AFTER `date_reunion`,
  ADD COLUMN IF NOT EXISTS `salle` varchar(150) DEFAULT NULL AFTER `heure_reunion`;

-- 5. « Modifié le » : la colonne se mettait à jour toute seule (même à la publication),
--    si bien que tous les comptes rendus affichaient « modifié le ». Désormais seule une
--    vraie modification du texte la renseigne (c'est l'API qui s'en charge).
ALTER TABLE `bulletins` MODIFY `updated_at` datetime DEFAULT NULL;

-- Efface les dates « modifié le » qui ne correspondent qu'à la création ou à la publication.
UPDATE `bulletins`
   SET `updated_at` = NULL
 WHERE `updated_at` IS NOT NULL
   AND (`updated_at` <= `created_at` + INTERVAL 5 SECOND
        OR (`publie_at` IS NOT NULL AND ABS(TIMESTAMPDIFF(SECOND, `updated_at`, `publie_at`)) <= 5));

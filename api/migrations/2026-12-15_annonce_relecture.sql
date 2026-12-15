-- Annonce de relecture d'un compte rendu privé aux membres du conseil syndical.
-- Peut être relancée sans risque.
ALTER TABLE `bulletins`
  ADD COLUMN IF NOT EXISTS `relecture_annoncee_at`  datetime DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `relecture_annoncee_par` int(10) unsigned DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `relecture_nb_envois`    smallint(5) unsigned NOT NULL DEFAULT 0;

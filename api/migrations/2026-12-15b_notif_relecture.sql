-- Préférence : recevoir (ou non) les emails « compte rendu à relire » (membres du conseil).
-- Activée par défaut. Peut être relancée sans risque.
ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `notif_relecture` tinyint(1) NOT NULL DEFAULT 1 AFTER `notif_travaux`;

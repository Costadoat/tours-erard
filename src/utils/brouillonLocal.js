/**
 * Brouillons des comptes rendus gardés sur l'appareil (localStorage du navigateur),
 * pour ne rien perdre quand on tape sans réseau. Aucune donnée n'est envoyée au serveur ici.
 *
 * Clé : « cr-brouillon:nouveau » pour un nouveau compte rendu, « cr-brouillon:<id> » pour une modification.
 */
const PREFIXE = 'cr-brouillon:';

const lire = (cle) => {
  try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; }
};

export const cleBrouillon = (id) => PREFIXE + (id ?? 'nouveau');

export function sauverBrouillon(id, form) {
  try {
    localStorage.setItem(cleBrouillon(id), JSON.stringify({ form, sauve_le: new Date().toISOString() }));
    return true;
  } catch { return false; } // stockage plein ou désactivé (navigation privée)
}

export const lireBrouillon = (id) => lire(cleBrouillon(id));

export function supprimerBrouillon(id) {
  try { localStorage.removeItem(cleBrouillon(id)); } catch { /* rien à faire */ }
}

/** Tous les brouillons présents sur l'appareil : [{ id: 'nouveau' | number, form, sauve_le }] */
export function listerBrouillons() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const cle = localStorage.key(i);
      if (!cle?.startsWith(PREFIXE)) continue;
      const b = lire(cle);
      if (!b?.form) continue;
      const brut = cle.slice(PREFIXE.length);
      out.push({ id: brut === 'nouveau' ? 'nouveau' : Number(brut), ...b });
    }
  } catch { /* stockage indisponible */ }
  return out;
}

/* Listes de membres / fiches extérieures gardées pour pouvoir cocher les présents hors réseau. */
const CLE_LISTES = 'cr-listes-presents';
export function sauverListes(listes) {
  try { localStorage.setItem(CLE_LISTES, JSON.stringify({ ...listes, sauve_le: new Date().toISOString() })); } catch { /* ignoré */ }
}
export const lireListes = () => lire(CLE_LISTES);

/** Vrai si l'erreur vient d'une absence de réseau (aucune réponse du serveur). */
export const sansReseau = (e) => !!e && !e.response;
export const MSG_SANS_RESEAU = 'Pas de connexion : rien n\'a été envoyé. Votre texte est conservé sur cet appareil, réessayez une fois connecté.';

/** « aujourd'hui à 17 h 49 » ou « le 10 décembre à 18 h 05 » */
export const heureCourteFr = (iso) => {
  const d = new Date(iso);
  const auj = new Date();
  const memeJour = d.toDateString() === auj.toDateString();
  const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
  return memeJour ? `aujourd'hui à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h}`;
};

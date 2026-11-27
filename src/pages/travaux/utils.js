export const ETAPES = [
  { code: 'projet',    label: 'Projet',        court: 'Projet' },
  { code: 'devis',     label: 'Collecte des devis', court: 'Devis' },
  { code: 'vote',      label: 'Vote de la commission', court: 'Vote' },
  { code: 'valide',    label: 'Devis retenu',  court: 'Retenu' },
  { code: 'transmis',  label: 'Transmis au gestionnaire', court: 'Gestionnaire' },
  { code: 'planifie',  label: 'Planifié',      court: 'Planifié' },
  { code: 'en_cours',  label: 'Travaux en cours', court: 'Chantier' },
  { code: 'reception', label: 'Réception & factures', court: 'Factures' },
  { code: 'termine',   label: 'Clôturé',       court: 'Clôturé' },
];

export const etapeIndex = (code) => Math.max(0, ETAPES.findIndex(e => e.code === code));
export const etapeLabel = (code) => ETAPES.find(e => e.code === code)?.label ?? code;

export const PRIORITES = {
  basse:   'Basse',
  normale: 'Normale',
  haute:   'Haute',
  urgente: 'Urgente',
};

export function formatDate(str, long = false) {
  if (!str) return '';
  const d = new Date(str.length === 10 ? str + 'T00:00:00' : str.replace(' ', 'T'));
  if (isNaN(d)) return str;
  return d.toLocaleDateString('fr-FR', long ? { day: 'numeric', month: 'long', year: 'numeric' } : undefined);
}

export function formatDateTime(str) {
  if (!str) return '';
  const d = new Date(str.replace(' ', 'T'));
  if (isNaN(d)) return str;
  return d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function formatEuros(v) {
  if (v === null || v === undefined || v === '') return '—';
  return Number(v).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

export function errMsg(e, fallback = 'Une erreur est survenue') {
  return e?.response?.data?.error || fallback;
}

export const today = () => new Date().toISOString().slice(0, 10);

export function nomComplet(o, prefix = '') {
  const p = o?.[prefix + 'prenom'] || '';
  const n = o?.[prefix + 'nom'] || '';
  return `${p} ${n}`.trim();
}

/** Téléchargement authentifié d'un document. */
export async function downloadDocument(api, travauxId, doc, inline = false) {
  // La fenêtre est ouverte avant l'appel réseau pour ne pas être bloquée par le navigateur
  const win = inline ? window.open('', '_blank') : null;
  let res;
  try {
    res = await api.get(`/travaux/${travauxId}/documents/${doc.id}${inline ? '?inline=1' : ''}`, { responseType: 'blob' });
  } catch (e) {
    win?.close();
    throw e;
  }
  const url = URL.createObjectURL(res.data);
  if (win) {
    win.location.href = url;
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.nom_original;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

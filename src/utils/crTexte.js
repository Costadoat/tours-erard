/**
 * Mise en forme du texte des comptes rendus (même logique que api/helpers/cr.php) :
 * une ligne qui commence par « ## » devient un titre de section, numéroté automatiquement.
 * Le reste est du texte brut, groupé en paragraphes séparés par une ligne vide.
 */
export function crBlocs(texte = '') {
  const blocs = [];
  let para = [];
  let n = 0;
  const flush = () => { if (para.length) { blocs.push({ type: 'paragraphe', lignes: para }); para = []; } };
  for (const ligne of texte.split(/\r\n|\r|\n/)) {
    const m = ligne.match(/^\s*##(.*)$/);
    if (m) { flush(); blocs.push({ type: 'section', numero: ++n, titre: m[1].trim() }); }
    else if (!ligne.trim()) flush();
    else para.push(ligne.replace(/\s+$/, ''));
  }
  flush();
  return blocs;
}

export const nbSections = (texte = '') => crBlocs(texte).filter(b => b.type === 'section').length;

/** « Bernard » « Martin » → « B. Martin » ; « Jean-Pierre » → « J.-P. Martin ». */
export function libelleMembre(prenom = '', nom = '') {
  const init = (prenom || '').trim().split(/([\s-]+)/).filter(Boolean)
    .map(p => /^[\s-]+$/.test(p) ? (p.includes('-') ? '-' : ' ') : p[0].toUpperCase() + '.').join('');
  return `${init} ${nom || ''}`.trim();
}

/** Nom affiché d'une fiche extérieure : « M. Jean Dupont ». */
export const nomExterne = (e) => [e.civilite, e.prenom, e.nom].filter(Boolean).join(' ');

/** « M. Jean Dupont, gestionnaire — Cabinet X » */
export function ligneExterne(e) {
  let s = e.nom_affiche ?? nomExterne(e);
  if (e.fonction) s += (s ? ', ' : '') + e.fonction;
  if (e.organisation_nom) s += (s ? ' — ' : '') + e.organisation_nom;
  return s || 'Fiche sans nom';
}

export const heureCourte = (h) => (h ? h.slice(0, 5) : '');
export const heureFr = (h) => {
  if (!h) return '';
  const [hh, mm] = h.split(':');
  return `${Number(hh)} h${mm && mm !== '00' ? ' ' + mm : ''}`;
};

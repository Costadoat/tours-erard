import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import { ChoixPresents } from '../components/FichesContacts';
import { crBlocs, heureCourte, heureFr, ligneExterne } from '../utils/crTexte';
import {
  heureCourteFr, listerBrouillons, MSG_SANS_RESEAU, sansReseau, sauverBrouillon, supprimerBrouillon,
} from '../utils/brouillonLocal';

const CATEGORIES = {
  CR_réunion: 'Compte rendu du CS',
  actualité: 'Actualité',
  autre: 'Autre',
};
const VIDE = { titre: '', contenu: '', categorie: 'CR_réunion', date_reunion: '', heure_reunion: '', salle: '', membres: [], externes: [] };

const dateFr = (s, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  s ? new Date(s.length === 10 ? s + 'T00:00:00' : s.replace(' ', 'T')).toLocaleDateString('fr-FR', opts) : '';
/** « le 15 décembre à 18 h 05 » */
const dateHeureFr = (s) => {
  if (!s) return '';
  const d = new Date(s.replace(' ', 'T'));
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')}`;
};
const dateLongue = (s) => dateFr(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Texte du compte rendu : les lignes « ## » deviennent des titres de section numérotés. */
function TexteCR({ texte }) {
  return crBlocs(texte).map((b, i) => b.type === 'section'
    ? <h3 key={i} className="cr-section-point"><span className="cr-section-num">{b.numero}.</span> {b.titre}</h3>
    : <p key={i}>{b.lignes.map((l, j) => <span key={j}>{j > 0 && <br />}{l}</span>)}</p>);
}

function Presents({ presents }) {
  if (!presents || (!presents.membres.length && !presents.externes.length)) return null;
  return (
    <div className="cr-presents">
      <span className="cr-presents-titre">Présents</span>
      {presents.membres.length > 0 && (
        <p><span className="cr-presents-groupe">Conseil syndical :</span> {presents.membres.map(m => m.libelle).join(', ')}</p>
      )}
      {presents.externes.length > 0 && (
        <p><span className="cr-presents-groupe">Extérieurs :</span> {presents.externes.map(ligneExterne).join(' ; ')}</p>
      )}
    </div>
  );
}

/**
 * Formulaire de rédaction / modification.
 * reference : version enregistrée sur le site (sert à savoir s'il y a des changements à garder).
 * initial   : ce qu'on affiche à l'ouverture (la référence, ou un brouillon repris).
 * Le formulaire est sauvegardé sur l'appareil pendant la frappe : rien n'est perdu sans réseau.
 */
function Formulaire({ brouillonId, reference, initial, brouillonRepris, anciensMembres, onSubmit, onDone, onCancel, enEdition }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sauveLe, setSauveLe] = useState(brouillonRepris || null);
  const [stockageKO, setStockageKO] = useState(false);
  const envoye = useRef(false);
  const dernier = useRef(form);
  dernier.current = form;
  const modifie = (f) => JSON.stringify(f) !== JSON.stringify(reference);

  // Sauvegarde sur l'appareil, une seconde après la dernière frappe.
  useEffect(() => {
    if (envoye.current) return;
    if (!modifie(form)) { supprimerBrouillon(brouillonId); setSauveLe(null); return; }
    const t = setTimeout(() => {
      if (envoye.current) return;
      const ok = sauverBrouillon(brouillonId, form);
      setStockageKO(!ok);
      if (ok) setSauveLe(new Date().toISOString());
    }, 1000);
    return () => clearTimeout(t);
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sauvegarde immédiate quand le téléphone passe à une autre appli, se verrouille ou ferme l'onglet.
  useEffect(() => {
    const flush = () => {
      if (!envoye.current && modifie(dernier.current)) sauverBrouillon(brouillonId, dernier.current);
    };
    const visibilite = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibilite);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibilite);
      flush(); // on quitte la page du site sans enregistrer : on garde le brouillon
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const zone = useRef(null);
  const curseur = useRef(null);
  const estCR = form.categorie === 'CR_réunion';

  // Replace le curseur juste après le « ## » inséré, une fois le texte mis à jour.
  useLayoutEffect(() => {
    if (curseur.current !== null && zone.current) {
      zone.current.selectionStart = zone.current.selectionEnd = curseur.current;
      curseur.current = null;
    }
  }, [form.contenu]);

  const submit = async (publier) => {
    if (!form.titre.trim() || !form.contenu.trim()) { setError('Le titre et le contenu sont requis'); return; }
    setBusy(true); setError('');
    const data = { ...form, publier };
    if (!estCR) { data.membres = []; data.externes = []; data.heure_reunion = ''; data.salle = ''; }
    let r;
    try { r = await onSubmit(data); }
    catch (e) {
      if (sansReseau(e)) { sauverBrouillon(brouillonId, form); setSauveLe(new Date().toISOString()); }
      setError(sansReseau(e) ? MSG_SANS_RESEAU : e?.response?.data?.error || 'Erreur');
      setBusy(false);
      return;
    }
    envoye.current = true;          // bien enregistré sur le site : le brouillon local n'est plus utile
    supprimerBrouillon(brouillonId);
    onDone(r);
  };

  const annuler = () => {
    if (modifie(form) && !confirm('Abandonner ce texte ? Le brouillon gardé sur cet appareil sera supprimé.')) return;
    envoye.current = true;
    supprimerBrouillon(brouillonId);
    onCancel();
  };

  /** Insère « ## » au début d'une nouvelle ligne, à l'endroit du curseur. */
  const nouveauPoint = () => {
    const ta = zone.current;
    const pos = ta ? ta.selectionStart : form.contenu.length;
    const avant = form.contenu.slice(0, pos);
    const prefixe = avant === '' ? '' : avant.endsWith('\n\n') ? '' : avant.endsWith('\n') ? '\n' : '\n\n';
    const ajout = `${prefixe}## `;
    curseur.current = pos + ajout.length;
    ta?.focus();
    setForm({ ...form, contenu: avant + ajout + form.contenu.slice(pos) });
  };

  return (
    <form className="form-card cr-form" onSubmit={e => { e.preventDefault(); submit(false); }}>
      <h2>{enEdition ? 'Modifier' : 'Nouveau compte rendu ou actualité'}</h2>
      {error && <p className="error">{error}</p>}
      <div className="form-grid">
        <div className="field">
          <label>Type</label>
          <select value={form.categorie} onChange={e => setForm({ ...form, categorie: e.target.value })}>
            {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {estCR && (
          <>
            <div className="field">
              <label>Date de la réunion</label>
              <input type="date" value={form.date_reunion || ''} onChange={e => setForm({ ...form, date_reunion: e.target.value })} />
            </div>
            <div className="field">
              <label>Heure</label>
              <input type="time" value={form.heure_reunion || ''} onChange={e => setForm({ ...form, heure_reunion: e.target.value })} />
            </div>
            <div className="field">
              <label>Salle</label>
              <input value={form.salle || ''} onChange={e => setForm({ ...form, salle: e.target.value })} placeholder="Ex. : loge, salle commune…" />
            </div>
          </>
        )}
      </div>
      <div className="field">
        <label>Titre</label>
        <input value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} placeholder="Ex. : Réunion du conseil syndical du 20 novembre" />
      </div>

      {estCR && <ChoixPresents value={{ membres: form.membres, externes: form.externes }} anciens={anciensMembres}
        onChange={v => setForm(f => ({ ...f, ...v }))} />}

      <div className="field">
        <div className="cr-contenu-label">
          <label htmlFor="cr-contenu">Contenu</label>
          <button type="button" className="btn-secondary btn-sm" onClick={nouveauPoint}>+ Nouveau point</button>
        </div>
        <textarea id="cr-contenu" ref={zone} rows={14} value={form.contenu} onChange={e => setForm({ ...form, contenu: e.target.value })}
          placeholder={'## Ravalement de la façade nord\nTrois devis ont été reçus…\n\n## Étanchéité de la toiture-terrasse\nLe chantier a démarré le 16 novembre.'} />
        <p className="action-hint">Une ligne qui commence par <code>##</code> devient le titre d'un nouveau point, numéroté automatiquement (1., 2., 3.…). Laissez une ligne vide entre deux paragraphes.</p>
      </div>
      <div className="inline-form-actions">
        {enEdition ? (
          <button type="submit" className="btn-primary" disabled={busy}>Enregistrer</button>
        ) : (
          <>
            <button type="submit" className="btn-primary" disabled={busy}>Enregistrer en privé (CS)</button>
            <button type="button" className="btn-secondary" disabled={busy}
              onClick={() => confirm('Publier directement ? Le texte sera visible par tous les résidents connectés, et les abonnés recevront un email les prévenant.') && submit(true)}>
              Publier tout de suite
            </button>
          </>
        )}
        <button type="button" className="link-btn" onClick={annuler}>Annuler</button>
      </div>
      {stockageKO
        ? <p className="brouillon-etat brouillon-etat--alerte">⚠ La sauvegarde sur cet appareil est impossible (navigation privée ?). Ne fermez pas la page avant d'avoir enregistré.</p>
        : sauveLe && <p className="brouillon-etat">✓ Brouillon sauvegardé sur cet appareil {heureCourteFr(sauveLe)} — il reste disponible même sans réseau.</p>}
      {!enEdition && <p className="action-hint">En privé, seuls les membres du conseil syndical le voient et peuvent le relire avant publication.</p>}
    </form>
  );
}

/** Télécharge le PDF (la requête passe par le client API pour envoyer le jeton de connexion). */
async function telechargerPdf(b) {
  try {
    const r = await api.get(`/bulletins/${b.id}/pdf`, { responseType: 'blob' });
    const nom = /filename="([^"]+)"/.exec(r.headers?.['content-disposition'] || '')?.[1] || `compte-rendu-${b.id}.pdf`;
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = url; a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) {
    let msg = 'Le PDF n\'a pas pu être généré';
    try { msg = JSON.parse(await e.response.data.text()).error || msg; } catch { /* réponse non JSON */ }
    alert(msg);
  }
}

export default function ComptesRendus() {
  const { user } = useAuth();
  const isCS = ['admin', 'conseil_syndical'].includes(user?.role);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [edit, setEdit] = useState(null);
  const [filtre, setFiltre] = useState('');
  const [msg, setMsg] = useState('');
  const [ouverts, setOuverts] = useState({});
  const [pdfEnCours, setPdfEnCours] = useState(null);
  const [locaux, setLocaux] = useState(() => (isCS ? listerBrouillons() : []));
  const [chargeOK, setChargeOK] = useState(false);
  const [horsLigne, setHorsLigne] = useState(false);

  const load = () => api.get('/bulletins')
    .then(r => { setItems(r.data); setChargeOK(true); setHorsLigne(false); })
    .catch(e => { if (sansReseau(e)) setHorsLigne(true); })
    .finally(() => setLoading(false));
  useEffect(() => { load(); }, []);
  const relireLocaux = () => setLocaux(isCS ? listerBrouillons() : []);
  const brouillonNouveau = locaux.find(x => x.id === 'nouveau');
  const brouillonDe = (id) => locaux.find(x => x.id === Number(id));
  // Modifications gardées pour un compte rendu qui n'existe plus sur le site
  const orphelins = chargeOK ? locaux.filter(x => x.id !== 'nouveau' && !items.some(b => Number(b.id) === x.id)) : [];
  const [repriseOrphelin, setRepriseOrphelinState] = useState(null);
  const setRepriseOrphelin = (o) => { setRepriseOrphelinState(o); if (o) setShowForm(true); };

  useEffect(() => {
    // Ouvre l'élément ciblé par un lien de notification (#cr-12)
    const m = window.location.hash.match(/^#cr-(\d+)$/);
    if (m && items.length) {
      setOuverts(o => ({ ...o, [m[1]]: true }));
      setTimeout(() => document.getElementById(`cr-${m[1]}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  }, [items.length]);

  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 5000); };
  const act = async (fn) => {
    try { const r = await fn(); flash(r.data.message); await load(); }
    catch (e) { alert(e?.response?.data?.error || 'Erreur'); }
  };
  const [annonceEnCours, setAnnonceEnCours] = useState(null);
  const annoncer = async (b) => {
    const question = b.relecture_annoncee_at
      ? `Un email a déjà été envoyé ${dateHeureFr(b.relecture_annoncee_at)}. Le renvoyer à tous les membres du conseil syndical ?`
      : 'Envoyer un email aux membres du conseil syndical pour leur annoncer que ce compte rendu est à relire ?';
    if (!confirm(question)) return;
    setAnnonceEnCours(b.id);
    await act(() => api.post(`/bulletins/${b.id}/annoncer-relecture`));
    setAnnonceEnCours(null);
  };
  const pdf = async (b) => { setPdfEnCours(b.id); await telechargerPdf(b); setPdfEnCours(null); };

  const brouillons = items.filter(b => b.visibilite === 'cs');
  const publies = items.filter(b => b.visibilite === 'residents' && (!filtre || b.categorie === filtre));

  const carte = (b) => {
    const prive = b.visibilite === 'cs';
    const long = b.contenu.length > 600;
    const ouvert = ouverts[b.id] || !long;
    const presents = b.presents || { membres: [], externes: [] };
    const local = brouillonDe(b.id);
    if (edit === b.id) {
      const reference = {
        titre: b.titre, contenu: b.contenu, categorie: b.categorie, date_reunion: b.date_reunion || '',
        heure_reunion: heureCourte(b.heure_reunion), salle: b.salle || '',
        membres: presents.membres.filter(m => m.user_id).map(m => Number(m.user_id)),
        externes: presents.externes.map(e => Number(e.externe_id)),
      };
      return (
        <Formulaire key={b.id} enEdition brouillonId={b.id} reference={reference}
          initial={local?.form || reference} brouillonRepris={local?.sauve_le}
          anciensMembres={presents.membres}
          onCancel={() => { setEdit(null); relireLocaux(); }}
          onSubmit={(f) => { const { publier, ...data } = f; return api.patch(`/bulletins/${b.id}`, data); }}
          onDone={(r) => { setEdit(null); relireLocaux(); flash(r.data.message); load(); }} />
      );
    }
    const peutModifier = user.role === 'admin' || Number(b.auteur_id) === Number(user.id);
    const reunion = [b.date_reunion && `Réunion du ${dateLongue(b.date_reunion)}`, b.heure_reunion && heureFr(b.heure_reunion), b.salle].filter(Boolean).join(' · ');
    const date = prive ? `rédigé le ${dateFr(b.created_at)}` : `publié le ${dateFr(b.publie_at || b.created_at)}`;
    return (
      <article key={b.id} id={`cr-${b.id}`} className={`cr-card ${prive ? 'cr-card--prive' : ''}`}>
        <div className="cr-card-head">
          <span className={`cat-badge cat-${b.categorie}`}>{CATEGORIES[b.categorie] || b.categorie}</span>
          {prive && <span className="cr-prive-badge">Privé · conseil syndical</span>}
          {local && <span className="cr-brouillon-local">Modifications non envoyées sur cet appareil</span>}
          {reunion && <span className="cr-date">{reunion}</span>}
        </div>
        <h2 className="cr-titre">{b.titre}</h2>
        <p className="card-meta">
          {isCS && b.auteur_nom ? `${b.auteur_prenom} ${b.auteur_nom} · ` : ''}{date}
          {b.updated_at && ` · modifié le ${dateFr(b.updated_at)}`}
        </p>
        <Presents presents={presents} />
        <div className={`cr-contenu cr-contenu--formate ${ouvert ? '' : 'cr-contenu--replie'}`}><TexteCR texte={b.contenu} /></div>
        {long && <button className="link-btn" onClick={() => setOuverts(o => ({ ...o, [b.id]: !ouvert }))}>{ouvert ? 'Réduire' : 'Lire la suite'}</button>}
        <div className="cr-actions">
          <button className="btn-secondary btn-sm" disabled={pdfEnCours === b.id} onClick={() => pdf(b)}>
            {pdfEnCours === b.id ? 'Préparation du PDF…' : 'Télécharger le PDF'}
          </button>
          {isCS && (
            <>
              {prive && peutModifier && (
                <button className={`btn-sm btn-annonce ${b.relecture_annoncee_at ? 'btn-annonce--fait' : ''}`}
                  disabled={annonceEnCours === b.id} onClick={() => annoncer(b)}
                  title={b.relecture_annoncee_at ? 'Renvoyer l\'email aux membres du conseil' : 'Prévenir par email les membres du conseil qu\'ils peuvent relire ce compte rendu'}>
                  {annonceEnCours === b.id ? 'Envoi en cours…' : b.relecture_annoncee_at ? (
                    <>
                      <span className="btn-annonce-ligne">✓ Relecture annoncée {dateHeureFr(b.relecture_annoncee_at)}</span>
                      <span className="btn-annonce-detail">
                        {b.relecture_par_nom ? `par ${b.relecture_par_prenom?.[0] ?? ''}. ${b.relecture_par_nom}` : ''}
                        {Number(b.relecture_nb_envois) > 1 ? ` · ${b.relecture_nb_envois} envois` : ''} · renvoyer
                      </span>
                    </>
                  ) : '✉ Annoncer la relecture au conseil'}
                </button>
              )}
              {prive ? (
                <button className="btn-primary btn-sm" onClick={() => confirm('Publier ce texte ? Il sera visible par tous les résidents connectés, et les abonnés recevront un email les prévenant.') && act(() => api.patch(`/bulletins/${b.id}/publier`))}>
                  Publier pour les résidents
                </button>
              ) : (
                <button className="btn-secondary btn-sm" onClick={() => confirm('Repasser ce texte en privé ? Les résidents ne le verront plus.') && act(() => api.patch(`/bulletins/${b.id}/depublier`))}>
                  Repasser en privé
                </button>
              )}
              {peutModifier && (
                <button className="btn-secondary btn-sm" onClick={() => setEdit(b.id)}>{local ? 'Reprendre la modification' : 'Modifier'}</button>
              )}
              {(user.role === 'admin' || (prive && Number(b.auteur_id) === Number(user.id))) && (
                <button className="link-btn link-btn--danger" onClick={() => confirm('Supprimer définitivement ?') && act(() => api.delete(`/bulletins/${b.id}`))}>Supprimer</button>
              )}
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Comptes rendus & actualités</h1>
          <p className="page-subtitle">Les réunions du conseil syndical et les nouvelles de la copropriété</p>
        </div>
        {isCS && !showForm && (
          <div className="page-header-actions">
            <Link to="/contacts-externes" className="btn-secondary">Contacts extérieurs</Link>
            <button className="btn-primary" onClick={() => setShowForm(true)}>+ Rédiger</button>
          </div>
        )}
      </div>

      {msg && <div className="alert-success">✓ {msg}</div>}
      {horsLigne && <div className="brouillon-bandeau"><p>Pas de connexion : la liste des comptes rendus n'a pas pu être chargée. Vous pouvez quand même rédiger, le texte est sauvegardé sur cet appareil.</p></div>}

      {isCS && !showForm && brouillonNouveau && (
        <div className="brouillon-bandeau">
          <p><strong>Compte rendu non envoyé</strong> gardé sur cet appareil{brouillonNouveau.form.titre ? ` : « ${brouillonNouveau.form.titre} »` : ''} (sauvegardé {heureCourteFr(brouillonNouveau.sauve_le)}).</p>
          <span className="brouillon-bandeau-actions">
            <button className="btn-primary btn-sm" onClick={() => setShowForm(true)}>Reprendre</button>
            <button className="link-btn link-btn--danger" onClick={() => { if (confirm('Supprimer définitivement ce brouillon ?')) { supprimerBrouillon('nouveau'); relireLocaux(); } }}>Supprimer</button>
          </span>
        </div>
      )}
      {isCS && !showForm && orphelins.map(o => (
        <div key={o.id} className="brouillon-bandeau">
          <p><strong>Modifications non envoyées</strong>{o.form.titre ? ` de « ${o.form.titre} »` : ''} : ce compte rendu n'existe plus sur le site.</p>
          <span className="brouillon-bandeau-actions">
            <button className="btn-primary btn-sm" onClick={() => setRepriseOrphelin(o)}>Reprendre comme nouveau</button>
            <button className="link-btn link-btn--danger" onClick={() => { if (confirm('Supprimer définitivement ce brouillon ?')) { supprimerBrouillon(o.id); relireLocaux(); } }}>Supprimer</button>
          </span>
        </div>
      ))}

      {showForm && (
        <Formulaire brouillonId="nouveau" reference={VIDE}
          initial={repriseOrphelin?.form || brouillonNouveau?.form || VIDE}
          brouillonRepris={repriseOrphelin?.sauve_le || brouillonNouveau?.sauve_le}
          onCancel={() => { setShowForm(false); setRepriseOrphelin(null); relireLocaux(); }}
          onSubmit={(f) => api.post('/bulletins', f)}
          onDone={(r) => {
            if (repriseOrphelin) supprimerBrouillon(repriseOrphelin.id);
            setShowForm(false); setRepriseOrphelin(null); relireLocaux(); flash(r.data.message); load();
          }} />
      )}

      {loading ? <p className="loading">Chargement…</p> : (
        <>
          {isCS && brouillons.length > 0 && (
            <section className="cr-section">
              <h2 className="cr-section-titre">À relire avant publication ({brouillons.length})</h2>
              <p className="cr-section-note">Visibles uniquement par le conseil syndical.</p>
              <div className="cards-list">{brouillons.map(carte)}</div>
            </section>
          )}

          <section className="cr-section">
            {isCS && brouillons.length > 0 && <h2 className="cr-section-titre">Publiés</h2>}
            <div className="filter-tabs">
              {[['', 'Tout'], ['CR_réunion', 'Comptes rendus du CS'], ['actualité', 'Actualités'], ['autre', 'Autres']].map(([k, v]) => (
                <button key={k} className={`filter-tab ${filtre === k ? 'filter-tab--active' : ''}`} onClick={() => setFiltre(k)}>{v}</button>
              ))}
            </div>
            {publies.length === 0
              ? <div className="empty-state"><p>Rien de publié dans cette rubrique pour le moment.</p></div>
              : <div className="cards-list">{publies.map(carte)}</div>}
          </section>
        </>
      )}
    </div>
  );
}

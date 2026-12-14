import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import { ChoixPresents } from '../components/FichesContacts';
import { crBlocs, heureCourte, heureFr, ligneExterne } from '../utils/crTexte';

const CATEGORIES = {
  CR_réunion: 'Compte rendu du CS',
  actualité: 'Actualité',
  autre: 'Autre',
};
const VIDE = { titre: '', contenu: '', categorie: 'CR_réunion', date_reunion: '', heure_reunion: '', salle: '', membres: [], externes: [] };

const dateFr = (s, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  s ? new Date(s.length === 10 ? s + 'T00:00:00' : s.replace(' ', 'T')).toLocaleDateString('fr-FR', opts) : '';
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

function Formulaire({ initial, anciensMembres, onSubmit, onCancel, enEdition }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    try { await onSubmit(data); }
    catch (e) { setError(e?.response?.data?.error || 'Erreur'); setBusy(false); }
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
        <button type="button" className="link-btn" onClick={onCancel}>Annuler</button>
      </div>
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

  const load = () => api.get('/bulletins').then(r => setItems(r.data)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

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
  const pdf = async (b) => { setPdfEnCours(b.id); await telechargerPdf(b); setPdfEnCours(null); };

  const brouillons = items.filter(b => b.visibilite === 'cs');
  const publies = items.filter(b => b.visibilite === 'residents' && (!filtre || b.categorie === filtre));

  const carte = (b) => {
    const prive = b.visibilite === 'cs';
    const long = b.contenu.length > 600;
    const ouvert = ouverts[b.id] || !long;
    const presents = b.presents || { membres: [], externes: [] };
    if (edit === b.id) {
      return (
        <Formulaire key={b.id} enEdition
          initial={{
            titre: b.titre, contenu: b.contenu, categorie: b.categorie, date_reunion: b.date_reunion || '',
            heure_reunion: heureCourte(b.heure_reunion), salle: b.salle || '',
            membres: presents.membres.filter(m => m.user_id).map(m => Number(m.user_id)),
            externes: presents.externes.map(e => Number(e.externe_id)),
          }}
          anciensMembres={presents.membres}
          onCancel={() => setEdit(null)}
          onSubmit={async (f) => { const { publier, ...data } = f; const r = await api.patch(`/bulletins/${b.id}`, data); setEdit(null); flash(r.data.message); load(); }} />
      );
    }
    const reunion = [b.date_reunion && `Réunion du ${dateLongue(b.date_reunion)}`, b.heure_reunion && heureFr(b.heure_reunion), b.salle].filter(Boolean).join(' · ');
    const date = prive ? `rédigé le ${dateFr(b.created_at)}` : `publié le ${dateFr(b.publie_at || b.created_at)}`;
    return (
      <article key={b.id} id={`cr-${b.id}`} className={`cr-card ${prive ? 'cr-card--prive' : ''}`}>
        <div className="cr-card-head">
          <span className={`cat-badge cat-${b.categorie}`}>{CATEGORIES[b.categorie] || b.categorie}</span>
          {prive && <span className="cr-prive-badge">Privé · conseil syndical</span>}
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
              {prive ? (
                <button className="btn-primary btn-sm" onClick={() => confirm('Publier ce texte ? Il sera visible par tous les résidents connectés, et les abonnés recevront un email les prévenant.') && act(() => api.patch(`/bulletins/${b.id}/publier`))}>
                  Publier pour les résidents
                </button>
              ) : (
                <button className="btn-secondary btn-sm" onClick={() => confirm('Repasser ce texte en privé ? Les résidents ne le verront plus.') && act(() => api.patch(`/bulletins/${b.id}/depublier`))}>
                  Repasser en privé
                </button>
              )}
              {(user.role === 'admin' || Number(b.auteur_id) === Number(user.id)) && (
                <button className="btn-secondary btn-sm" onClick={() => setEdit(b.id)}>Modifier</button>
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

      {showForm && (
        <Formulaire initial={VIDE} onCancel={() => setShowForm(false)}
          onSubmit={async (f) => { const r = await api.post('/bulletins', f); setShowForm(false); flash(r.data.message); load(); }} />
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

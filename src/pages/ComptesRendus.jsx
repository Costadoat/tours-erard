import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';

const CATEGORIES = {
  CR_réunion: 'Compte rendu du CS',
  actualité: 'Actualité',
  autre: 'Autre',
};
const VIDE = { titre: '', contenu: '', categorie: 'CR_réunion', date_reunion: '' };

const dateFr = (s, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  s ? new Date(s.length === 10 ? s + 'T00:00:00' : s.replace(' ', 'T')).toLocaleDateString('fr-FR', opts) : '';

function Formulaire({ initial, onSubmit, onCancel, enEdition }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (publier) => {
    if (!form.titre.trim() || !form.contenu.trim()) { setError('Le titre et le contenu sont requis'); return; }
    setBusy(true); setError('');
    try { await onSubmit({ ...form, publier }); }
    catch (e) { setError(e?.response?.data?.error || 'Erreur'); }
    finally { setBusy(false); }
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
        {form.categorie === 'CR_réunion' && (
          <div className="field">
            <label>Date de la réunion</label>
            <input type="date" value={form.date_reunion || ''} onChange={e => setForm({ ...form, date_reunion: e.target.value })} />
          </div>
        )}
      </div>
      <div className="field">
        <label>Titre</label>
        <input value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} placeholder="Ex. : Réunion du conseil syndical du 20 novembre" />
      </div>
      <div className="field">
        <label>Contenu</label>
        <textarea rows={12} value={form.contenu} onChange={e => setForm({ ...form, contenu: e.target.value })} placeholder="Présents, points abordés, décisions…" />
      </div>
      <div className="inline-form-actions">
        {enEdition ? (
          <button type="submit" className="btn-primary" disabled={busy}>Enregistrer</button>
        ) : (
          <>
            <button type="submit" className="btn-primary" disabled={busy}>Enregistrer en privé (CS)</button>
            <button type="button" className="btn-secondary" disabled={busy}
              onClick={() => confirm('Publier directement ? Le texte sera visible par tous les résidents connectés et envoyé par email aux abonnés.') && submit(true)}>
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

  const brouillons = items.filter(b => b.visibilite === 'cs');
  const publies = items.filter(b => b.visibilite === 'residents' && (!filtre || b.categorie === filtre));

  const carte = (b) => {
    const prive = b.visibilite === 'cs';
    const long = b.contenu.length > 600;
    const ouvert = ouverts[b.id] || !long;
    if (edit === b.id) {
      return (
        <Formulaire key={b.id} enEdition initial={{ titre: b.titre, contenu: b.contenu, categorie: b.categorie, date_reunion: b.date_reunion || '' }}
          onCancel={() => setEdit(null)}
          onSubmit={async (f) => { const { publier, ...data } = f; const r = await api.patch(`/bulletins/${b.id}`, data); setEdit(null); flash(r.data.message); load(); }} />
      );
    }
    return (
      <article key={b.id} id={`cr-${b.id}`} className={`cr-card ${prive ? 'cr-card--prive' : ''}`}>
        <div className="cr-card-head">
          <span className={`cat-badge cat-${b.categorie}`}>{CATEGORIES[b.categorie] || b.categorie}</span>
          {prive && <span className="cr-prive-badge">Privé · conseil syndical</span>}
          {b.date_reunion && <span className="cr-date">Réunion du {dateFr(b.date_reunion)}</span>}
        </div>
        <h2 className="cr-titre">{b.titre}</h2>
        <p className="card-meta">
          {b.auteur_prenom} {b.auteur_nom} · {prive ? `rédigé le ${dateFr(b.created_at)}` : `publié le ${dateFr(b.publie_at || b.created_at)}`}
          {b.updated_at && ` · modifié le ${dateFr(b.updated_at)}`}
        </p>
        <div className={`cr-contenu ${ouvert ? '' : 'cr-contenu--replie'}`}>{b.contenu}</div>
        {long && <button className="link-btn" onClick={() => setOuverts(o => ({ ...o, [b.id]: !ouvert }))}>{ouvert ? 'Réduire' : 'Lire la suite'}</button>}
        {isCS && (
          <div className="cr-actions">
            {prive ? (
              <button className="btn-primary btn-sm" onClick={() => confirm('Publier ce texte ? Il sera visible par tous les résidents connectés et envoyé par email aux abonnés.') && act(() => api.patch(`/bulletins/${b.id}/publier`))}>
                Publier pour les résidents
              </button>
            ) : (
              <button className="btn-secondary btn-sm" onClick={() => confirm('Repasser ce texte en privé ? Les résidents ne le verront plus.') && act(() => api.patch(`/bulletins/${b.id}/depublier`))}>
                Repasser en privé
              </button>
            )}
            <button className="btn-secondary btn-sm" onClick={() => setEdit(b.id)}>Modifier</button>
            {(user.role === 'admin' || (prive && Number(b.auteur_id) === Number(user.id))) && (
              <button className="link-btn link-btn--danger" onClick={() => confirm('Supprimer définitivement ?') && act(() => api.delete(`/bulletins/${b.id}`))}>Supprimer</button>
            )}
          </div>
        )}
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
        {isCS && !showForm && <button className="btn-primary" onClick={() => setShowForm(true)}>+ Rédiger</button>}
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

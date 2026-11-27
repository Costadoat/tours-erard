import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';

const CATEGORIE_LABELS = {
  actualité: 'Actualité',
  CR_réunion: 'CR de réunion',
  autre: 'Autre',
};

export default function Bulletins() {
  const { user } = useAuth();
  const [bulletins, setBulletins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ titre: '', contenu: '', categorie: 'actualité' });
  const [submitting, setSubmitting] = useState(false);
  const canPost = ['admin', 'conseil_syndical'].includes(user?.role);

  const fetchBulletins = () => {
    api.get('/bulletins').then(r => setBulletins(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { fetchBulletins(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/bulletins', form);
      setForm({ titre: '', contenu: '', categorie: 'actualité' });
      setShowForm(false);
      fetchBulletins();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Supprimer ce bulletin ?')) return;
    await api.delete(`/bulletins/${id}`);
    fetchBulletins();
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Bulletins d'information</h1>
          <p className="page-subtitle">Actualités et comptes-rendus de votre copropriété</p>
        </div>
        {canPost && (
          <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
            {showForm ? 'Annuler' : '+ Nouveau bulletin'}
          </button>
        )}
      </div>

      {showForm && (
        <form className="form-card" onSubmit={handleSubmit}>
          <h2>Nouveau bulletin</h2>
          <div className="field">
            <label>Titre</label>
            <input value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} required placeholder="Titre du bulletin" />
          </div>
          <div className="field">
            <label>Catégorie</label>
            <select value={form.categorie} onChange={e => setForm({ ...form, categorie: e.target.value })}>
              <option value="actualité">Actualité</option>
              <option value="CR_réunion">CR de réunion</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          <div className="field">
            <label>Contenu</label>
            <textarea rows={6} value={form.contenu} onChange={e => setForm({ ...form, contenu: e.target.value })} required placeholder="Rédigez votre bulletin…" />
          </div>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Publication…' : 'Publier'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="loading">Chargement…</p>
      ) : bulletins.length === 0 ? (
        <div className="empty-state">
          <p>Aucun bulletin publié pour le moment.</p>
        </div>
      ) : (
        <div className="cards-list">
          {bulletins.map(b => (
            <article key={b.id} className="bulletin-card">
              <div className="card-header">
                <span className={`cat-badge cat-${b.categorie}`}>{CATEGORIE_LABELS[b.categorie]}</span>
                {user?.role === 'admin' && (
                  <button className="btn-delete" onClick={() => handleDelete(b.id)}>Supprimer</button>
                )}
              </div>
              <h2 className="card-title">{b.titre}</h2>
              <p className="card-meta">Par {b.auteur_nom} · {new Date(b.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              <p className="card-content">{b.contenu}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

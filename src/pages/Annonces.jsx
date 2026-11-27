import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';

const CATEGORIE_LABELS = { vente: 'Vente', service: 'Service', autre: 'Autre' };
const STATUT_LABELS = { en_attente: 'En attente', publiée: 'Publiée', rejetée: 'Rejetée' };

export default function Annonces() {
  const { user } = useAuth();
  const [annonces, setAnnonces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ titre: '', contenu: '', categorie: 'vente' });
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');

  const fetchAnnonces = () => {
    api.get('/annonces').then(r => setAnnonces(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAnnonces(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/annonces', form);
      setForm({ titre: '', contenu: '', categorie: 'vente' });
      setShowForm(false);
      setSuccess('Annonce soumise — elle sera publiée après validation par un administrateur.');
      fetchAnnonces();
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Supprimer cette annonce ?')) return;
    await api.delete(`/annonces/${id}`);
    fetchAnnonces();
  };

  const published = annonces.filter(a => a.statut === 'publiée');
  const mine = annonces.filter(a => a.auteur_id === user?.id && a.statut !== 'publiée');

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Petites annonces</h1>
          <p className="page-subtitle">Entre voisins — ventes, services, divers</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Annuler' : '+ Déposer une annonce'}
        </button>
      </div>

      {success && <div className="alert-success">{success}</div>}

      {showForm && (
        <form className="form-card" onSubmit={handleSubmit}>
          <h2>Déposer une annonce</h2>
          <p className="form-note">Votre annonce sera vérifiée par un administrateur avant publication.</p>
          <div className="field">
            <label>Titre</label>
            <input value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} required placeholder="Ex: Vente vélo adulte, baby-sitting…" />
          </div>
          <div className="field">
            <label>Catégorie</label>
            <select value={form.categorie} onChange={e => setForm({ ...form, categorie: e.target.value })}>
              <option value="vente">Vente</option>
              <option value="service">Service</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          <div className="field">
            <label>Description</label>
            <textarea rows={4} value={form.contenu} onChange={e => setForm({ ...form, contenu: e.target.value })} required placeholder="Décrivez votre annonce, prix, contact…" />
          </div>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Envoi…' : 'Soumettre'}
          </button>
        </form>
      )}

      {mine.length > 0 && (
        <section className="annonces-section">
          <h2 className="section-title">Mes annonces en attente</h2>
          <div className="cards-grid">
            {mine.map(a => (
              <AnnonceCard key={a.id} annonce={a} user={user} onDelete={handleDelete} />
            ))}
          </div>
        </section>
      )}

      <section className="annonces-section">
        <h2 className="section-title">Annonces publiées</h2>
        {loading ? (
          <p className="loading">Chargement…</p>
        ) : published.length === 0 ? (
          <div className="empty-state"><p>Aucune annonce pour le moment. Soyez le premier !</p></div>
        ) : (
          <div className="cards-grid">
            {published.map(a => (
              <AnnonceCard key={a.id} annonce={a} user={user} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function AnnonceCard({ annonce: a, user, onDelete }) {
  const isOwner = a.auteur_id === user?.id;
  const isAdmin = user?.role === 'admin';

  return (
    <article className="annonce-card">
      <div className="card-header">
        <span className={`cat-badge cat-${a.categorie}`}>{CATEGORIE_LABELS[a.categorie]}</span>
        <span className={`statut-badge statut-${a.statut}`}>{STATUT_LABELS[a.statut]}</span>
      </div>
      <h3 className="card-title">{a.titre}</h3>
      <p className="card-meta">Par {a.auteur_nom} · {new Date(a.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</p>
      <p className="card-content">{a.contenu}</p>
      {(isOwner || isAdmin) && (
        <button className="btn-delete" onClick={() => onDelete(a.id)}>Supprimer</button>
      )}
    </article>
  );
}

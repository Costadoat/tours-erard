import { useEffect, useState } from 'react';
import api from '../../api/client';

export default function ValidationAnnonces() {
  const [annonces, setAnnonces] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAnnonces = () => {
    api.get('/annonces').then(r => {
      setAnnonces(r.data.filter(a => a.statut === 'en_attente'));
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAnnonces(); }, []);

  const handleDecision = async (id, statut) => {
    await api.patch(`/annonces/${id}/valider`, { statut });
    fetchAnnonces();
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Validation des annonces</h1>
          <p className="page-subtitle">
            {annonces.length === 0 ? 'Aucune annonce en attente' : `${annonces.length} annonce${annonces.length > 1 ? 's' : ''} à traiter`}
          </p>
        </div>
      </div>

      {loading ? (
        <p className="loading">Chargement…</p>
      ) : annonces.length === 0 ? (
        <div className="empty-state">
          <p>✅ Tout est à jour, aucune annonce en attente de validation.</p>
        </div>
      ) : (
        <div className="cards-list">
          {annonces.map(a => (
            <article key={a.id} className="validation-card">
              <div className="validation-meta">
                <span className={`cat-badge cat-${a.categorie}`}>{a.categorie}</span>
                <span className="card-meta">
                  Par <strong>{a.auteur_nom}</strong> · {new Date(a.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </div>
              <h2 className="card-title">{a.titre}</h2>
              <p className="card-content">{a.contenu}</p>
              <div className="validation-actions">
                <button className="btn-approve" onClick={() => handleDecision(a.id, 'publiée')}>
                  ✓ Publier
                </button>
                <button className="btn-reject" onClick={() => handleDecision(a.id, 'rejetée')}>
                  ✕ Rejeter
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

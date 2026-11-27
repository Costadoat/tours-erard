import { useEffect, useState } from 'react';
import api from '../api/client';

export default function Profil() {
  const [profil, setProfil] = useState(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    api.get('/profil').then(r => setProfil(r.data));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess('');
    try {
      await api.patch('/profil', {
        telephone: profil.telephone,
        notif_bulletins: profil.notif_bulletins,
        notif_annonces: profil.notif_annonces,
      });
      setSuccess('Préférences enregistrées !');
      setTimeout(() => setSuccess(''), 3000);
    } catch {
      alert('Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  if (!profil) return <div className="loading">Chargement…</div>;

  const ROLE_LABELS = { admin: 'Administrateur', conseil_syndical: 'Conseil syndical', résident: 'Résident' };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Mon profil</h1>
          <p className="page-subtitle">Informations et préférences de notification</p>
        </div>
      </div>

      <div className="profil-grid">
        {/* Infos */}
        <div className="detail-section">
          <h3>Informations personnelles</h3>
          <div className="detail-info">
            <div className="detail-row">
              <span className="detail-label">Nom</span>
              <span>{profil.prenom} {profil.nom}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Email</span>
              <span>{profil.email}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Appartement</span>
              <span>{profil.numero_appartement || '—'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Rôle</span>
              <span className={`role-badge role-${profil.role}`}>{ROLE_LABELS[profil.role]}</span>
            </div>
          </div>
        </div>

        {/* Préférences */}
        <div className="detail-section">
          <h3>Préférences de notification</h3>
          <p style={{ fontSize: '0.875rem', color: '#888', marginBottom: '1.5rem' }}>
            Recevez un email à chaque nouvelle publication.
          </p>
          <form onSubmit={handleSave}>
            <div className="field">
              <label>Téléphone</label>
              <input
                type="tel"
                value={profil.telephone || ''}
                onChange={e => setProfil({ ...profil, telephone: e.target.value })}
                placeholder="06 12 34 56 78"
              />
            </div>

            <div className="notif-toggles">
              <label className="notif-toggle">
                <div className="notif-toggle-info">
                  <span className="notif-toggle-title">📋 Bulletins d'information</span>
                  <span className="notif-toggle-desc">Email à chaque nouveau bulletin publié</span>
                </div>
                <input
                  type="checkbox"
                  checked={!!profil.notif_bulletins}
                  onChange={e => setProfil({ ...profil, notif_bulletins: e.target.checked })}
                />
                <span className="toggle-slider" />
              </label>

              <label className="notif-toggle">
                <div className="notif-toggle-info">
                  <span className="notif-toggle-title">📌 Petites annonces</span>
                  <span className="notif-toggle-desc">Email à chaque annonce validée</span>
                </div>
                <input
                  type="checkbox"
                  checked={!!profil.notif_annonces}
                  onChange={e => setProfil({ ...profil, notif_annonces: e.target.checked })}
                />
                <span className="toggle-slider" />
              </label>
            </div>

            {success && <div className="alert-success" style={{ marginTop: '1rem' }}>{success}</div>}

            <button type="submit" className="btn-primary" disabled={saving} style={{ marginTop: '1.25rem' }}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

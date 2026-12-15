import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';

export default function MonCompte() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState({ notif_bulletins: false, notif_annonces: false, notif_travaux: true, notif_relecture: true });
  const suitTravaux = !!user?.acces_travaux;
  const membreCS = ['admin', 'conseil_syndical'].includes(user?.role);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/auth/preferences').then(r => {
      setPrefs({
        notif_bulletins: !!Number(r.data.notif_bulletins),
        notif_annonces:  !!Number(r.data.notif_annonces),
        notif_travaux:   r.data.notif_travaux === undefined ? true : !!Number(r.data.notif_travaux),
        notif_relecture: r.data.notif_relecture === undefined ? true : !!Number(r.data.notif_relecture),
      });
    }).finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    await api.patch('/auth/preferences', prefs);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Mon compte</h1>
          <p className="page-subtitle">{user?.prenom} {user?.nom} · {user?.email}</p>
        </div>
      </div>

      <div className="compte-grid">
        {/* Infos */}
        <div className="detail-section">
          <h3>Mes informations</h3>
          <div className="detail-info">
            <div className="detail-row">
              <span className="detail-label">Prénom</span>
              <span>{user?.prenom}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Nom</span>
              <span>{user?.nom}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Email</span>
              <span>{user?.email}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Rôle</span>
              <span className={`role-badge role-${user?.role}`}>{user?.role}</span>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="detail-section">
          <h3>Notifications par email</h3>
          {loading ? <p className="loading">Chargement…</p> : (
            <>
              <p style={{ fontSize: '0.875rem', color: '#666', marginBottom: '1.25rem' }}>
                Recevez un email à chaque nouvelle publication.
              </p>
              <div className="notif-list">
                <label className="notif-toggle">
                  <div className="notif-info">
                    <span className="notif-title">📋 Bulletins d'information</span>
                    <span className="notif-desc">CR de réunions, actualités de la copropriété</span>
                  </div>
                  <div className={`toggle ${prefs.notif_bulletins ? 'toggle--on' : ''}`}
                    onClick={() => setPrefs({ ...prefs, notif_bulletins: !prefs.notif_bulletins })}>
                    <div className="toggle-thumb" />
                  </div>
                </label>

                <label className="notif-toggle">
                  <div className="notif-info">
                    <span className="notif-title">📌 Petites annonces</span>
                    <span className="notif-desc">Nouvelles annonces validées par les résidents</span>
                  </div>
                  <div className={`toggle ${prefs.notif_annonces ? 'toggle--on' : ''}`}
                    onClick={() => setPrefs({ ...prefs, notif_annonces: !prefs.notif_annonces })}>
                    <div className="toggle-thumb" />
                  </div>
                </label>

                {suitTravaux && (
                  <label className="notif-toggle">
                    <div className="notif-info">
                      <span className="notif-title">🏗️ Travaux de la commission</span>
                      <span className="notif-desc">Nouveaux devis, votes, transmission au gestionnaire, suivi de chantier, factures</span>
                    </div>
                    <div className={`toggle ${prefs.notif_travaux ? 'toggle--on' : ''}`}
                      onClick={() => setPrefs({ ...prefs, notif_travaux: !prefs.notif_travaux })}>
                      <div className="toggle-thumb" />
                    </div>
                  </label>
                )}

                {membreCS && (
                  <label className="notif-toggle">
                    <div className="notif-info">
                      <span className="notif-title">📝 Comptes rendus à relire</span>
                      <span className="notif-desc">Quand un compte rendu privé est prêt à être relu par le conseil syndical</span>
                    </div>
                    <div className={`toggle ${prefs.notif_relecture ? 'toggle--on' : ''}`}
                      onClick={() => setPrefs({ ...prefs, notif_relecture: !prefs.notif_relecture })}>
                      <div className="toggle-thumb" />
                    </div>
                  </label>
                )}
              </div>

              {saved && <div className="alert-success" style={{ marginTop: '1rem' }}>✓ Préférences enregistrées</div>}

              <button className="btn-primary" style={{ marginTop: '1.25rem' }} onClick={handleSave}>
                Enregistrer
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

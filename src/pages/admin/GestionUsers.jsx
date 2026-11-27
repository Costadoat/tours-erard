import { useEffect, useState } from 'react';
import api from '../../api/client';

const ROLE_LABELS = { admin: 'Admin', conseil_syndical: 'Conseil syndical', résident: 'Résident' };
const STATUT_LABELS = { en_attente: 'En attente', actif: 'Actif', suspendu: 'Suspendu' };
const STATUT_COLORS = { en_attente: 'statut-en_attente', actif: 'statut-publiée', suspendu: 'statut-rejetée' };

export default function GestionUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtre, setFiltre] = useState('');

  const fetchUsers = () => {
    const params = filtre ? `?statut=${filtre}` : '';
    api.get(`/admin/users${params}`)
      .then(r => {
        setUsers(Array.isArray(r.data) ? r.data : r.data.users ?? []);
      })
      .catch(() => setUsers([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchUsers(); }, [filtre]);

  const valider = async (id) => {
    await api.patch(`/admin/users/${id}/valider`);
    fetchUsers();
  };

  const suspendre = async (id) => {
    if (!confirm('Suspendre cet utilisateur ?')) return;
    await api.patch(`/admin/users/${id}/suspendre`);
    fetchUsers();
  };

  const changerRole = async (u, role) => {
    if (role === 'résident' && u.commissions?.length &&
        !confirm(`${u.prenom} ${u.nom} sera retiré(e) de : ${u.commissions.join(', ')}. Continuer ?`)) return;
    const r = await api.patch(`/admin/users/${u.id}/role`, { role });
    if (r.data.commissions_retirees) alert(r.data.message);
    fetchUsers();
  };

  const supprimer = async (id) => {
    if (!confirm('Supprimer définitivement cet utilisateur ?')) return;
    await api.delete(`/admin/users/${id}`);
    fetchUsers();
  };

  const enAttente = users.filter(u => u.statut === 'en_attente');

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Gestion des utilisateurs</h1>
          <p className="page-subtitle">
            {enAttente.length > 0
              ? `⚠️ ${enAttente.length} compte${enAttente.length > 1 ? 's' : ''} en attente de validation`
              : 'Tous les comptes sont à jour'}
          </p>
        </div>
        <select value={filtre} onChange={e => setFiltre(e.target.value)} style={{ border: '1.5px solid #e5e5e5', borderRadius: '8px', padding: '0.5rem 0.75rem', fontSize: '0.875rem' }}>
          <option value="">Tous</option>
          <option value="en_attente">En attente</option>
          <option value="actif">Actifs</option>
          <option value="suspendu">Suspendus</option>
        </select>
      </div>

      {loading ? (
        <p className="loading">Chargement…</p>
      ) : users.length === 0 ? (
        <div className="empty-state"><p>Aucun utilisateur trouvé.</p></div>
      ) : (
        <div className="users-list">
          {users.map(u => (
            <div key={u.id} className={`user-card ${u.statut === 'en_attente' ? 'user-card--pending' : ''}`}>
              <div className="user-card-header">
                <div className="user-info-main">
                  <span className="user-fullname">{u.prenom} {u.nom}</span>
                  <span className={`statut-badge ${STATUT_COLORS[u.statut]}`}>{STATUT_LABELS[u.statut]}</span>
                  {u.statut === 'en_attente' && u.code_validation && (
                    <span className="code-badge">Code : <strong>{u.code_validation}</strong></span>
                  )}
                </div>
                <div className="user-actions">
                  {u.statut === 'en_attente' && (
                    <button className="btn-approve" onClick={() => valider(u.id)}>✓ Valider</button>
                  )}
                  {u.statut === 'actif' && (
                    <button className="btn-reject" onClick={() => suspendre(u.id)}>Suspendre</button>
                  )}
                  {u.statut === 'suspendu' && (
                    <button className="btn-approve" onClick={() => valider(u.id)}>Réactiver</button>
                  )}
                  <button className="btn-delete" onClick={() => supprimer(u.id)}>Supprimer</button>
                </div>
              </div>

              <div className="user-details">
                <span>✉️ {u.email}</span>
                {u.telephone && <span>📞 {u.telephone}</span>}
                {u.numero_appartement && <span>🏠 Apt. {u.numero_appartement}</span>}
                <span>📅 Inscrit le {new Date(u.created_at).toLocaleDateString('fr-FR')}</span>
              </div>

              <div className="user-role-row">
                <label style={{ fontSize: '0.8rem', color: '#666' }}>Rôle :</label>
                <select
                  value={u.role}
                  onChange={e => changerRole(u, e.target.value)}
                  className="role-select"
                >
                  <option value="résident">Résident</option>
                  <option value="conseil_syndical">Conseil syndical</option>
                  <option value="admin">Admin</option>
                </select>
                {u.commissions?.length > 0 && (
                  <span className="user-commissions">Commissions : {u.commissions.join(', ')}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

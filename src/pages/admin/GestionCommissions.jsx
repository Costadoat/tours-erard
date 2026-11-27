import { useEffect, useState } from 'react';
import api from '../../api/client';

const CS = ['admin', 'conseil_syndical'];
const errMsg = (e) => e?.response?.data?.error || 'Erreur';

function Commission({ c, eligibles, reload, setMsg }) {
  const [ajout, setAjout] = useState('');
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ nom: c.nom, description: c.description || '' });

  const run = async (fn) => {
    try { const r = await fn(); setMsg(r.data.message); await reload(); }
    catch (e) { alert(errMsg(e)); }
  };
  const ids = c.membres.map(m => m.id);
  const candidats = eligibles.filter(u => !ids.includes(u.id));

  return (
    <article className="commission-card">
      <div className="commission-head">
        {edit ? (
          <div className="commission-edit">
            <input value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} />
            <input value={form.description} placeholder="Description" onChange={e => setForm({ ...form, description: e.target.value })} />
            <button className="btn-primary btn-sm" onClick={() => run(() => api.patch(`/commissions/${c.id}`, form)).then(() => setEdit(false))}>Enregistrer</button>
            <button className="link-btn" onClick={() => setEdit(false)}>Annuler</button>
          </div>
        ) : (
          <div>
            <h2>{c.nom}</h2>
            {c.description && <p className="commission-desc">{c.description}</p>}
          </div>
        )}
        {!edit && (
          <div className="commission-head-actions">
            <button className="link-btn" onClick={() => setEdit(true)}>Renommer</button>
            <button className="link-btn link-btn--danger"
              onClick={() => confirm(`Supprimer la commission « ${c.nom} » ?`) && run(() => api.delete(`/commissions/${c.id}`))}>Supprimer</button>
          </div>
        )}
      </div>

      <label className="checkbox-done commission-travaux">
        <input type="checkbox" checked={!!Number(c.gere_travaux)}
          onChange={e => run(() => api.patch(`/commissions/${c.id}`, { gere_travaux: e.target.checked }))} />
        Commission travaux : ses membres accèdent au suivi des projets de travaux et votent les devis
      </label>

      <ul className="commission-membres">
        {c.membres.length === 0 && <li className="commission-vide">Aucun membre.</li>}
        {c.membres.map(m => (
          <li key={m.id}>
            <span>{m.prenom} {m.nom}</span>
            <span className={`role-badge role-${m.role}`}>{m.role === 'admin' ? 'Admin' : 'CS'}</span>
            <button className="link-btn link-btn--danger link-btn--xs"
              onClick={() => confirm(`Retirer ${m.prenom} ${m.nom} de « ${c.nom} » ?`) && run(() => api.delete(`/commissions/${c.id}/membres/${m.id}`))}>retirer</button>
          </li>
        ))}
      </ul>

      <div className="commission-ajout">
        <select value={ajout} onChange={e => setAjout(e.target.value)} disabled={!candidats.length}>
          <option value="">{candidats.length ? 'Ajouter un membre du conseil syndical…' : 'Tous les membres du CS sont inscrits'}</option>
          {candidats.map(u => <option key={u.id} value={u.id}>{u.prenom} {u.nom}</option>)}
        </select>
        <button className="btn-primary btn-sm" disabled={!ajout}
          onClick={() => run(() => api.post(`/commissions/${c.id}/membres`, { user_id: Number(ajout) })).then(() => setAjout(''))}>Ajouter</button>
      </div>
    </article>
  );
}

export default function GestionCommissions() {
  const [commissions, setCommissions] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsgState] = useState('');
  const [nouvelle, setNouvelle] = useState({ nom: '', gere_travaux: false });

  const setMsg = (t) => { setMsgState(t); setTimeout(() => setMsgState(''), 4000); };
  const reload = async () => {
    const [c, u] = await Promise.all([api.get('/commissions'), api.get('/admin/users?statut=actif')]);
    setCommissions(c.data);
    setUsers(u.data);
    setLoading(false);
  };
  useEffect(() => { reload(); }, []);

  // Règle : seuls les membres du conseil syndical (ou admins) peuvent être inscrits
  const eligibles = users.filter(u => CS.includes(u.role));
  const travaux = commissions.filter(c => Number(c.gere_travaux));

  const creer = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post('/commissions', nouvelle);
      setNouvelle({ nom: '', gere_travaux: false });
      setMsg(r.data.message);
      reload();
    } catch (err) { alert(errMsg(err)); }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Commissions</h1>
          <p className="page-subtitle">Seuls les membres du conseil syndical peuvent être inscrits dans une commission.</p>
        </div>
      </div>

      {msg && <div className="alert-success">✓ {msg}</div>}
      {!loading && travaux.length === 0 && (
        <div className="alert-vote">Aucune commission n’est marquée « commission travaux » : personne n’a accès au suivi des travaux.</div>
      )}

      <form className="form-card commission-nouvelle" onSubmit={creer}>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Nouvelle commission</label>
          <input value={nouvelle.nom} required placeholder="Ex. : Commission espaces verts" onChange={e => setNouvelle({ ...nouvelle, nom: e.target.value })} />
        </div>
        <label className="checkbox-done">
          <input type="checkbox" checked={nouvelle.gere_travaux} onChange={e => setNouvelle({ ...nouvelle, gere_travaux: e.target.checked })} />
          Commission travaux
        </label>
        <button className="btn-primary">Créer</button>
      </form>

      {loading ? <p className="loading">Chargement…</p> : (
        <div className="commissions-list">
          {commissions.map(c => <Commission key={c.id} c={c} eligibles={eligibles} reload={reload} setMsg={setMsg} />)}
        </div>
      )}
      <p className="action-hint" style={{ marginTop: '1.5rem' }}>
        Pour inscrire un résident, donnez-lui d’abord le rôle « Conseil syndical » dans <a href="/admin/users">Utilisateurs</a>.
        Repasser quelqu’un en « Résident » le retire automatiquement de toutes ses commissions.
      </p>
    </div>
  );
}

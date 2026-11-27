import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import Stepper from './travaux/Stepper';
import { ETAPES, PRIORITES, errMsg, formatDate, formatEuros } from './travaux/utils';

const VIDE = { titre: '', description: '', localisation: '', priorite: 'normale', budget_estime: '' };

export default function Travaux() {
  const navigate = useNavigate();
  const [travaux, setTravaux] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState({ q: '', etape: '', termine: 'false' });
  const [form, setForm] = useState(VIDE);

  const fetchTravaux = async () => {
    const params = new URLSearchParams();
    Object.entries(search).forEach(([k, v]) => v && params.append(k, v));
    try {
      const res = await api.get(`/travaux?${params}`);
      setTravaux(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchTravaux, search.q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/travaux', form);
      navigate(`/travaux/${res.data.id}`);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const aVoter = travaux.filter(t => t.a_voter);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Travaux</h1>
          <p className="page-subtitle">Projets de la commission travaux : devis, votes, chantiers et factures</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Annuler' : '+ Nouveau projet'}
        </button>
      </div>

      {showForm && (
        <form className="form-card" onSubmit={handleSubmit}>
          <h2>Nouveau projet de travaux</h2>
          <p className="form-note">Les membres de la commission travaux seront notifiés. Vous pourrez ensuite ajouter les devis.</p>
          {error && <p className="error">{error}</p>}
          <div className="form-grid">
            <div className="field">
              <label>Titre *</label>
              <input value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} required placeholder="Ex : Rénovation ascenseur Tour A" />
            </div>
            <div className="field">
              <label>Localisation</label>
              <input value={form.localisation} onChange={e => setForm({ ...form, localisation: e.target.value })} placeholder="Tour A, parking, toiture…" />
            </div>
            <div className="field">
              <label>Priorité</label>
              <select value={form.priorite} onChange={e => setForm({ ...form, priorite: e.target.value })}>
                {Object.entries(PRIORITES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Budget estimé (€ TTC)</label>
              <input inputMode="decimal" value={form.budget_estime} onChange={e => setForm({ ...form, budget_estime: e.target.value })} placeholder="facultatif" />
            </div>
          </div>
          <div className="field">
            <label>Description du besoin</label>
            <textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Constat, contexte, résultat attendu…" />
          </div>
          <button type="submit" className="btn-primary">Créer le projet</button>
        </form>
      )}

      {aVoter.length > 0 && (
        <div className="alert-vote">
          🗳️ <strong>{aVoter.length} vote{aVoter.length > 1 ? 's' : ''} en attente de votre réponse :</strong>{' '}
          {aVoter.map((t, i) => (
            <span key={t.id}>{i > 0 && ', '}<button className="link-btn" onClick={() => navigate(`/travaux/${t.id}`)}>{t.titre}</button></span>
          ))}
        </div>
      )}

      <div className="search-bar">
        <input className="search-input" placeholder="🔍 Rechercher un projet…" value={search.q}
          onChange={e => setSearch({ ...search, q: e.target.value })} />
        <select value={search.etape} onChange={e => setSearch({ ...search, etape: e.target.value })}>
          <option value="">Toutes les étapes</option>
          {ETAPES.map(e => <option key={e.code} value={e.code}>{e.label}</option>)}
        </select>
        <select value={search.termine} onChange={e => setSearch({ ...search, termine: e.target.value })}>
          <option value="false">En cours</option>
          <option value="true">Clôturés</option>
          <option value="">Tous</option>
        </select>
      </div>

      {loading ? (
        <p className="loading">Chargement…</p>
      ) : travaux.length === 0 ? (
        <div className="empty-state"><p>Aucun projet trouvé.</p></div>
      ) : (
        <div className="travaux-list">
          {travaux.map(t => (
            <article key={t.id} className={`travaux-card ${t.etape === 'termine' ? 'travaux-card--done' : ''} ${t.a_voter ? 'travaux-card--vote' : ''}`}
              onClick={() => navigate(`/travaux/${t.id}`)} role="link" tabIndex={0}
              onKeyDown={e => e.key === 'Enter' && navigate(`/travaux/${t.id}`)}>
              <div className="travaux-card-header">
                <div className="travaux-badges">
                  <span className={`etape-badge etape-${t.etape}`}>{t.etape_label}</span>
                  {t.a_voter && <span className="tag tag--vote">À voter</span>}
                  {['haute', 'urgente'].includes(t.priorite) && <span className={`priorite priorite-${t.priorite}`}>{PRIORITES[t.priorite]}</span>}
                </div>
                <Stepper etape={t.etape} compact />
              </div>

              <h2 className="travaux-title">{t.titre}</h2>
              {t.description && <p className="travaux-desc">{t.description.length > 220 ? t.description.slice(0, 220) + '…' : t.description}</p>}

              <div className="travaux-meta">
                {t.localisation && <span>📍 {t.localisation}</span>}
                <span>📄 {t.nb_devis} devis</span>
                {t.montant_retenu !== null && <span>⭐ {t.entreprise_retenue || 'Devis retenu'} · {formatEuros(t.montant_retenu)}</span>}
                {t.montant_retenu === null && t.budget_estime !== null && <span>💶 Budget {formatEuros(t.budget_estime)}</span>}
                {t.etape === 'vote' && t.vote_date_limite && <span>⏳ Vote jusqu’au {formatDate(t.vote_date_limite)}</span>}
                {t.date_intervention && <span>📅 Début {formatDate(t.date_intervention)}</span>}
                {t.date_fin && <span>🏁 Fin {formatDate(t.date_fin)}</span>}
                {t.nb_factures > 0 && <span>🧾 {t.nb_factures} facture{t.nb_factures > 1 ? 's' : ''}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

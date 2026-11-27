import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import Stepper from './travaux/Stepper';
import ActionPanel from './travaux/ActionPanel';
import DevisSection from './travaux/DevisSection';
import FacturesSection from './travaux/FacturesSection';
import JournalChantier from './travaux/JournalChantier';
import Historique from './travaux/Historique';
import { ETAPES, PRIORITES, errMsg, etapeIndex, formatDate, formatEuros } from './travaux/utils';

export default function TravauxDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [openForm, setOpenForm] = useState(null); // 'devis' | 'journal' | 'factures'

  const reload = useCallback(async () => {
    try {
      const res = await api.get(`/travaux/${id}`);
      setT(res.data);
      window.dispatchEvent(new Event('notifications:refresh'));
    } catch (e) {
      if (e?.response?.status === 404) setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    setT(null); setNotFound(false);
    reload();
  }, [id, reload]);

  const startEdit = () => {
    setForm({
      titre: t.titre,
      description: t.description || '',
      localisation: t.localisation || '',
      priorite: t.priorite || 'normale',
      budget_estime: t.budget_estime ?? '',
      date_intervention: t.date_intervention?.slice(0, 10) || '',
      date_fin: t.date_fin?.slice(0, 10) || '',
      etape: t.etape,
    });
    setError('');
    setEditing(true);
  };

  const handleSave = async () => {
    setError('');
    try {
      const { etape, ...infos } = form;
      await api.patch(`/travaux/${id}`, infos);
      if (etape !== t.etape) await api.post(`/travaux/${id}/etape`, { etape, commentaire: 'correction manuelle' });
      setEditing(false);
      await reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const handleDelete = async () => {
    if (!confirm('Supprimer définitivement ce projet, ses devis, factures, votes et photos ?')) return;
    try { await api.delete(`/travaux/${id}`); navigate('/travaux'); }
    catch (e) { alert(errMsg(e)); }
  };

  const goTo = (section, open = false) => {
    if (open) setOpenForm(section);
    setTimeout(() => document.getElementById(`section-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  if (notFound) return (
    <div className="page">
      <button className="btn-back" onClick={() => navigate('/travaux')}>← Retour</button>
      <div className="empty-state"><p>Ce projet n'existe pas ou vous n'y avez pas accès.</p></div>
    </div>
  );
  if (!t) return <div className="loading">Chargement…</div>;

  const idx = etapeIndex(t.etape);
  const showFactures = idx >= etapeIndex('transmis') || t.documents.some(d => d.type === 'facture');

  return (
    <div className="page page--wide">
      <button className="btn-back" onClick={() => navigate('/travaux')}>← Retour aux travaux</button>

      <div className="page-header">
        <div style={{ flex: 1, minWidth: 0 }}>
          {editing ? (
            <input className="edit-title-input" value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} />
          ) : (
            <h1>{t.titre}</h1>
          )}
          <p className="page-subtitle">
            {t.commission_nom ? `${t.commission_nom} · ` : ''}Créé par {t.createur_prenom} {t.createur_nom} le {formatDate(t.created_at)}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          {editing ? (
            <>
              <button className="btn-primary" onClick={handleSave}>Enregistrer</button>
              <button className="btn-secondary" onClick={() => setEditing(false)}>Annuler</button>
            </>
          ) : (
            <>
              <button className="btn-secondary" onClick={startEdit}>Modifier</button>
              {t.permissions.supprimer && <button className="btn-reject" onClick={handleDelete}>Supprimer</button>}
            </>
          )}
        </div>
      </div>

      <Stepper etape={t.etape} />

      {!editing && <ActionPanel t={t} reload={reload} goTo={goTo} />}

      <div className="detail-grid">
        {/* ── Informations ── */}
        <section className="detail-section">
          <h3>Informations</h3>
          {error && <p className="error">{error}</p>}
          {editing ? (
            <div className="form-grid">
              <div className="field">
                <label>Priorité</label>
                <select value={form.priorite} onChange={e => setForm({ ...form, priorite: e.target.value })}>
                  {Object.entries(PRIORITES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Localisation</label>
                <input value={form.localisation} onChange={e => setForm({ ...form, localisation: e.target.value })} placeholder="Tour A, hall, toiture…" />
              </div>
              <div className="field">
                <label>Budget estimé (€ TTC)</label>
                <input inputMode="decimal" value={form.budget_estime} onChange={e => setForm({ ...form, budget_estime: e.target.value })} />
              </div>
              <div className="field">
                <label>Date de début</label>
                <input type="date" value={form.date_intervention} onChange={e => setForm({ ...form, date_intervention: e.target.value })} />
              </div>
              <div className="field">
                <label>Date de fin prévue</label>
                <input type="date" value={form.date_fin} onChange={e => setForm({ ...form, date_fin: e.target.value })} />
              </div>
              <div className="field" style={{ gridColumn: '1/-1' }}>
                <label>Description</label>
                <textarea rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="field" style={{ gridColumn: '1/-1' }}>
                <label>Étape (correction manuelle)</label>
                <select value={form.etape} disabled={t.etape === 'vote'} onChange={e => setForm({ ...form, etape: e.target.value })}>
                  {ETAPES.filter(e => e.code !== 'vote' || t.etape === 'vote').map(e => <option key={e.code} value={e.code}>{e.label}</option>)}
                </select>
                <span className="field-hint">À utiliser seulement pour corriger : les étapes avancent normalement d'elles-mêmes via les actions.</span>
              </div>
            </div>
          ) : (
            <div className="detail-info">
              <div className="detail-row">
                <span className="detail-label">Étape</span>
                <span className={`etape-badge etape-${t.etape}`}>{t.etape_label}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Priorité</span>
                <span className={`priorite priorite-${t.priorite}`}>{PRIORITES[t.priorite] || t.priorite}</span>
              </div>
              {t.localisation && (
                <div className="detail-row"><span className="detail-label">Lieu</span><span>{t.localisation}</span></div>
              )}
              {t.budget_estime !== null && (
                <div className="detail-row"><span className="detail-label">Budget</span><span>{formatEuros(t.budget_estime)}</span></div>
              )}
              {t.description && (
                <div className="detail-row detail-row--full">
                  <span className="detail-label">Description</span>
                  <p className="detail-desc">{t.description}</p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ── Calendrier ── */}
        <section className="detail-section">
          <h3>Calendrier</h3>
          <div className="detail-info">
            <div className="detail-row"><span className="detail-label">Vote</span>
              <span>{t.vote.ouvert ? `en cours${t.vote.date_limite ? ' jusqu’au ' + formatDate(t.vote.date_limite) : ''}` : t.vote.cloture_at ? `clos le ${formatDate(t.vote.cloture_at)}` : '—'}</span></div>
            <div className="detail-row"><span className="detail-label">Gestionnaire</span>
              <span>{t.envoye_gestionnaire_at ? `transmis le ${formatDate(t.envoye_gestionnaire_at)}` : '—'}</span></div>
            <div className="detail-row"><span className="detail-label">Début</span><span>{formatDate(t.date_intervention, true) || '—'}</span></div>
            <div className="detail-row"><span className="detail-label">Fin prévue</span><span>{formatDate(t.date_fin, true) || '—'}</span></div>
            <div className="detail-row"><span className="detail-label">Réception</span><span>{formatDate(t.date_reception, true) || '—'}</span></div>
          </div>
        </section>
      </div>

      <div className="detail-stack">
        <DevisSection key={`devis-${t.vote.ouvert_at}`} t={t} reload={reload}
          openForm={openForm === 'devis'} onFormClosed={() => setOpenForm(null)} />

        <JournalChantier travauxId={t.id} onChange={reload}
          openForm={openForm === 'journal'} onFormClosed={() => setOpenForm(null)} />

        {showFactures && (
          <FacturesSection t={t} reload={reload} type="facture"
            openForm={openForm === 'factures'} onFormClosed={() => setOpenForm(null)} />
        )}

        <div className="detail-grid">
          <FacturesSection t={t} reload={reload} type="autre" />
          <Historique items={t.historique} />
        </div>
      </div>
    </div>
  );
}

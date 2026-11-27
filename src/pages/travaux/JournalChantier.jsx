import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import AuthImage from '../../components/AuthImage';
import { errMsg, formatDate, formatDateTime, today } from './utils';

const CS = ['admin', 'conseil_syndical'];

function Commentaires({ travauxId, entry, onChange }) {
  const { user } = useAuth();
  const [texte, setTexte] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    if (!texte.trim()) return;
    setBusy(true);
    try {
      await api.post(`/travaux/${travauxId}/journal/${entry.id}/commentaires`, { contenu: texte });
      setTexte('');
      onChange();
    } catch (err) { alert(errMsg(err)); } finally { setBusy(false); }
  };

  const remove = async (c) => {
    if (!confirm('Supprimer ce commentaire ?')) return;
    try { await api.delete(`/travaux/${travauxId}/journal/${entry.id}/commentaires/${c.id}`); onChange(); }
    catch (err) { alert(errMsg(err)); }
  };

  const coms = entry.commentaires || [];
  return (
    <div className="journal-comments">
      {coms.map(c => (
        <div key={c.id} className="journal-comment">
          <strong>{c.auteur_prenom} {c.auteur_nom}</strong>
          <span className="doc-date"> · {formatDateTime(c.created_at)}</span>
          {(Number(c.auteur_id) === Number(user.id) || user.role === 'admin') && (
            <button className="link-btn link-btn--danger link-btn--xs" onClick={() => remove(c)}>supprimer</button>
          )}
          <p>{c.contenu}</p>
        </div>
      ))}
      {open ? (
        <form className="journal-comment-form" onSubmit={send}>
          <input autoFocus value={texte} onChange={e => setTexte(e.target.value)} placeholder="Votre commentaire…" />
          <button className="btn-primary btn-sm" disabled={busy || !texte.trim()}>Envoyer</button>
        </form>
      ) : (
        <button className="link-btn" onClick={() => setOpen(true)}>💬 Commenter</button>
      )}
    </div>
  );
}

export default function JournalChantier({ travauxId, openForm, onFormClosed, onChange }) {
  const { user } = useAuth();
  const [entries, setEntries]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lightbox, setLightbox]     = useState(null); // { photos, index }
  const [form, setForm]             = useState({ contenu: '', date_entree: today() });
  const [previewFiles, setPreviewFiles] = useState([]);

  useEffect(() => { if (openForm) setShowForm(true); }, [openForm]);

  const fetchEntries = async () => {
    try {
      const res = await api.get(`/travaux/${travauxId}/journal`);
      setEntries(res.data);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { fetchEntries(); }, [travauxId]);

  const refresh = () => { fetchEntries(); onChange?.(); };
  const photoSrc = (p) => `/travaux/${travauxId}/journal/photos/${p.id}`;

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    setPreviewFiles(prev => [...prev, ...files.map(f => ({ file: f, url: URL.createObjectURL(f) }))]);
    e.target.value = '';
  };
  const removePreview = (index) => setPreviewFiles(prev => {
    URL.revokeObjectURL(prev[index].url);
    return prev.filter((_, i) => i !== index);
  });
  const closeForm = () => { setShowForm(false); onFormClosed?.(); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.contenu.trim()) return;
    setSubmitting(true);
    const data = new FormData();
    data.append('contenu', form.contenu);
    data.append('date_entree', form.date_entree);
    previewFiles.forEach(({ file }) => data.append('photos[]', file));
    try {
      await api.post(`/travaux/${travauxId}/journal`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
      previewFiles.forEach(p => URL.revokeObjectURL(p.url));
      setForm({ contenu: '', date_entree: today() });
      setPreviewFiles([]);
      closeForm();
      refresh();
    } catch (err) {
      alert(errMsg(err, "Erreur lors de l'ajout de l'entrée"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (entryId) => {
    if (!confirm('Supprimer cette entrée du journal ?')) return;
    try { await api.delete(`/travaux/${travauxId}/journal/${entryId}`); refresh(); }
    catch (err) { alert(errMsg(err)); }
  };

  const closeLightbox = () => setLightbox(null);
  const prevPhoto = () => setLightbox(l => ({ ...l, index: (l.index - 1 + l.photos.length) % l.photos.length }));
  const nextPhoto = () => setLightbox(l => ({ ...l, index: (l.index + 1) % l.photos.length }));

  useEffect(() => {
    if (!lightbox) return;
    const handler = (e) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') prevPhoto();
      if (e.key === 'ArrowRight') nextPhoto();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [lightbox]);

  const nbPhotos = entries.reduce((s, e) => s + (e.photos?.length || 0), 0);

  return (
    <section className="detail-section journal-section" id="section-journal">
      <div className="journal-header">
        <h3>Suivi de chantier ({entries.length}{nbPhotos ? ` · ${nbPhotos} photo${nbPhotos > 1 ? 's' : ''}` : ''})</h3>
        <button className="btn-primary btn-sm" onClick={() => (showForm ? closeForm() : setShowForm(true))}>
          {showForm ? 'Annuler' : '+ Nouveau point de suivi'}
        </button>
      </div>

      {showForm && (
        <form className="journal-form" onSubmit={handleSubmit}>
          <div className="journal-form-row">
            <div className="field">
              <label>Date</label>
              <input type="date" value={form.date_entree} onChange={e => setForm({ ...form, date_entree: e.target.value })} required />
            </div>
          </div>
          <div className="field">
            <label>Observation *</label>
            <textarea rows={4} placeholder="Avancement, incidents, réserves, décisions prises sur place…"
              value={form.contenu} onChange={e => setForm({ ...form, contenu: e.target.value })} required />
          </div>
          <div className="field">
            <label>Photos</label>
            <label className="btn-upload btn-sm">
              📷 Ajouter des photos
              <input type="file" accept="image/*" multiple onChange={handleFileChange} style={{ display: 'none' }} />
            </label>
            {previewFiles.length > 0 && (
              <div className="journal-photo-previews">
                {previewFiles.map(({ url }, i) => (
                  <div key={url} className="journal-photo-thumb journal-photo-thumb--preview">
                    <img src={url} alt={`Aperçu ${i + 1}`} />
                    <button type="button" className="journal-photo-remove" onClick={() => removePreview(i)}>✕</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Enregistrement…' : 'Publier (la commission sera notifiée)'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="loading">Chargement du journal…</p>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          <p>Aucune entrée dans le journal.</p>
          <p style={{ fontSize: '0.85rem' }}>Documentez l'avancement avec des photos et des observations.</p>
        </div>
      ) : (
        <div className="journal-timeline">
          {entries.map((entry, i) => (
            <div key={entry.id} className={`journal-entry ${i === 0 ? 'journal-entry--first' : ''}`}>
              <div className="journal-entry-dot" />
              <div className="journal-entry-body">
                <div className="journal-entry-meta">
                  <span className="journal-entry-date">{formatDate(entry.date_entree, true)}</span>
                  <span className="journal-entry-author">par {entry.auteur_prenom} {entry.auteur_nom}</span>
                  {(Number(entry.auteur_id) === Number(user.id) || CS.includes(user.role)) && (
                    <button className="btn-delete btn-xs" onClick={() => handleDelete(entry.id)}>Supprimer</button>
                  )}
                </div>
                <p className="journal-entry-contenu">{entry.contenu}</p>
                {entry.photos?.length > 0 && (
                  <div className="journal-photo-grid">
                    {entry.photos.map((photo, pi) => (
                      <button key={photo.id} className="journal-photo-thumb" onClick={() => setLightbox({ photos: entry.photos, index: pi })} title={photo.nom_original}>
                        <AuthImage src={photoSrc(photo)} alt={photo.nom_original} loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
                <Commentaires travauxId={travauxId} entry={entry} onChange={fetchEntries} />
              </div>
            </div>
          ))}
        </div>
      )}

      {lightbox && (
        <div className="lightbox-overlay" onClick={closeLightbox}>
          <div className="lightbox-content" onClick={e => e.stopPropagation()}>
            <button className="lightbox-close" onClick={closeLightbox}>✕</button>
            <AuthImage src={photoSrc(lightbox.photos[lightbox.index])} alt={lightbox.photos[lightbox.index].nom_original} />
            {lightbox.photos.length > 1 && (
              <>
                <button className="lightbox-prev" onClick={prevPhoto}>‹</button>
                <button className="lightbox-next" onClick={nextPhoto}>›</button>
                <div className="lightbox-counter">{lightbox.index + 1} / {lightbox.photos.length}</div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

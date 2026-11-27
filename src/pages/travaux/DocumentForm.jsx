import { useRef, useState } from 'react';
import api from '../../api/client';
import { errMsg } from './utils';

const TITRES = { devis: 'Ajouter un devis', facture: 'Ajouter une facture', autre: 'Ajouter un document' };

/** Formulaire de dépôt d'un devis / d'une facture / d'un document avec ses informations. */
export default function DocumentForm({ travauxId, type, onDone, onCancel, entrepriseParDefaut = '' }) {
  const fileRef = useRef();
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({ entreprise: entrepriseParDefaut, montant_ttc: '', date_document: '', commentaire: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!file) { setError('Choisissez un fichier'); return; }
    setSending(true); setError('');
    const data = new FormData();
    data.append('fichier', file);
    data.append('type', type);
    Object.entries(form).forEach(([k, v]) => data.append(k, v));
    try {
      await api.post(`/travaux/${travauxId}/documents`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
      onDone?.();
    } catch (err) {
      setError(errMsg(err, "Erreur lors de l'envoi"));
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="inline-form" onSubmit={submit}>
      <h4>{TITRES[type]}</h4>
      {error && <p className="error">{error}</p>}
      <div className="form-grid">
        {type !== 'autre' && (
          <div className="field">
            <label>Entreprise</label>
            <input value={form.entreprise} onChange={e => setForm({ ...form, entreprise: e.target.value })} placeholder="Nom de l'entreprise" />
          </div>
        )}
        {type !== 'autre' && (
          <div className="field">
            <label>Montant TTC (€)</label>
            <input inputMode="decimal" value={form.montant_ttc} onChange={e => setForm({ ...form, montant_ttc: e.target.value })} placeholder="ex. 12 500,00" />
          </div>
        )}
        <div className="field">
          <label>Date du document</label>
          <input type="date" value={form.date_document} onChange={e => setForm({ ...form, date_document: e.target.value })} />
        </div>
        <div className="field">
          <label>Fichier *</label>
          <label className="btn-upload btn-upload--file">
            {file ? `📎 ${file.name}` : '📎 Choisir un fichier'}
            <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" onChange={e => setFile(e.target.files[0] || null)} style={{ display: 'none' }} />
          </label>
        </div>
      </div>
      <div className="field">
        <label>Commentaire</label>
        <textarea rows={2} value={form.commentaire} onChange={e => setForm({ ...form, commentaire: e.target.value })}
          placeholder={type === 'devis' ? 'Points forts, garanties, délais, réserves…' : 'Remarques…'} />
      </div>
      <div className="inline-form-actions">
        <button type="submit" className="btn-primary" disabled={sending}>{sending ? 'Envoi…' : 'Enregistrer'}</button>
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Annuler</button>}
      </div>
    </form>
  );
}

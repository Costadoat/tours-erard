import { useEffect, useState } from 'react';
import api from '../../api/client';
import DocumentForm from './DocumentForm';
import { downloadDocument, errMsg, formatDate, formatEuros } from './utils';

/** Factures (avec suivi du paiement et comparaison au devis) ou documents divers. */
export default function FacturesSection({ t, reload, type = 'facture', openForm, onFormClosed }) {
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (openForm) setShowForm(true); }, [openForm]);

  const docs    = t.documents.filter(d => d.type === type);
  const retenu  = t.documents.find(d => d.type === 'devis' && d.devis_choisi);
  const total   = docs.reduce((s, f) => s + Number(f.montant_ttc || 0), 0);
  const payees  = docs.filter(f => f.facture_payee).reduce((s, f) => s + Number(f.montant_ttc || 0), 0);
  const ecart   = retenu?.montant_ttc && docs.length ? total - Number(retenu.montant_ttc) : null;
  const isFact  = type === 'facture';

  const action = async (fn) => {
    setError('');
    try { await fn(); await reload(); } catch (e) { setError(errMsg(e)); }
  };

  const close = () => { setShowForm(false); onFormClosed?.(); };

  return (
    <section className="detail-section" id={`section-${isFact ? 'factures' : 'documents'}`}>
      <div className="section-header">
        <h3>{isFact ? 'Factures' : 'Autres documents'} ({docs.length})</h3>
        <button className="btn-primary btn-sm" onClick={() => (showForm ? close() : setShowForm(true))}>
          {showForm ? 'Annuler' : isFact ? '+ Ajouter une facture' : '+ Ajouter un document'}
        </button>
      </div>

      {showForm && (
        <DocumentForm travauxId={t.id} type={type} entrepriseParDefaut={isFact ? retenu?.entreprise || '' : ''}
          onDone={() => { close(); reload(); }} onCancel={close} />
      )}
      {error && <p className="error">{error}</p>}

      {isFact && docs.length > 0 && (
        <div className="bilan bilan--small">
          <div><span>Total facturé</span><strong>{formatEuros(total)}</strong></div>
          <div><span>Payé</span><strong>{formatEuros(payees)}</strong></div>
          {retenu?.montant_ttc && <div><span>Devis retenu</span><strong>{formatEuros(retenu.montant_ttc)}</strong></div>}
          {ecart !== null && <div className={ecart > 0 ? 'is-over' : 'is-under'}><span>Écart</span><strong>{ecart > 0 ? '+' : ''}{formatEuros(ecart)}</strong></div>}
        </div>
      )}

      {docs.length === 0 ? (
        <p className="empty-docs">{isFact ? 'Aucune facture reçue.' : 'Aucun document.'}</p>
      ) : (
        <div className="docs-list">
          {docs.map(d => (
            <div key={d.id} className={`doc-item ${isFact && d.facture_payee ? 'doc-item--paid' : ''}`}>
              <div className="doc-info">
                {isFact && <span className={`statut-badge ${d.facture_payee ? 'statut-termine' : 'statut-en-cours'}`}>{d.facture_payee ? 'Payée' : 'À payer'}</span>}
                <span className="doc-name">{d.entreprise ? `${d.entreprise} — ` : ''}{d.nom_original}</span>
                {d.montant_ttc !== null && <strong className="doc-montant">{formatEuros(d.montant_ttc)}</strong>}
                <span className="doc-date">{formatDate(d.date_document || d.uploaded_at)}</span>
              </div>
              {d.commentaire && <p className="devis-commentaire">{d.commentaire}</p>}
              <div className="doc-actions">
                <button className="btn-download" onClick={() => downloadDocument(api, t.id, d, true).catch(e => setError(errMsg(e)))}>Voir</button>
                <button className="btn-download" onClick={() => downloadDocument(api, t.id, d).catch(e => setError(errMsg(e)))}>Télécharger</button>
                {isFact && (
                  <label className="checkbox-done">
                    <input type="checkbox" checked={!!d.facture_payee}
                      onChange={e => action(() => api.patch(`/travaux/${t.id}/documents/${d.id}`, { facture_payee: e.target.checked }))} />
                    Payée
                  </label>
                )}
                <button className="btn-delete btn-xs" onClick={() => confirm('Supprimer ce document ?') && action(() => api.delete(`/travaux/${t.id}/documents/${d.id}`))}>Supprimer</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

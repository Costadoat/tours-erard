import { useEffect, useState } from 'react';
import api from '../../api/client';
import DocumentForm from './DocumentForm';
import { downloadDocument, errMsg, formatDate, formatEuros, etapeIndex } from './utils';

export default function DevisSection({ t, reload, openForm, onFormClosed }) {
  const [showForm, setShowForm] = useState(false);
  const [choix, setChoix] = useState(t.vote.mon_vote ? String(t.vote.mon_vote.document_id ?? 'aucun') : '');
  const [commentaire, setCommentaire] = useState(t.vote.mon_vote?.commentaire || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => { if (openForm) setShowForm(true); }, [openForm]);

  const devis = t.documents
    .filter(d => d.type === 'devis')
    .sort((a, b) => (a.montant_ttc ?? Infinity) - (b.montant_ttc ?? Infinity));
  const montants = devis.map(d => d.montant_ttc).filter(m => m !== null).map(Number);
  const moinsCher = montants.length ? Math.min(...montants) : null;

  const vote = t.vote;
  const resultats = vote.resultats;
  // Vote à découvert : résultats affichés dès le premier vote, pendant et après le scrutin
  const voteClos = !!resultats && vote.nb_votes > 0 && (vote.ouvert || !!vote.cloture_at);
  const maxVotes = resultats ? Math.max(1, ...Object.values(resultats.par_document), resultats.aucun) : 1;
  const verrouille = etapeIndex(t.etape) >= etapeIndex('transmis');

  const voter = async (e) => {
    e.preventDefault();
    if (!choix) { setError('Sélectionnez un devis (ou « aucun »)'); return; }
    setBusy(true); setError(''); setMsg('');
    try {
      const r = await api.post(`/travaux/${t.id}/vote`, { document_id: choix === 'aucun' ? null : Number(choix), commentaire });
      setMsg(r.data.message);
      await reload();
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  const action = async (fn) => {
    setError('');
    try { await fn(); await reload(); } catch (err) { setError(errMsg(err)); }
  };

  const votantsPour = (docId) => vote.votants.filter(v => v.a_vote && (docId === null ? v.document_id === null : v.document_id === docId));

  return (
    <section className="detail-section" id="section-devis">
      <div className="section-header">
        <h3>Devis ({devis.length})</h3>
        {!vote.ouvert && !verrouille && (
          <button className="btn-primary btn-sm" onClick={() => { setShowForm(!showForm); if (showForm) onFormClosed?.(); }}>
            {showForm ? 'Annuler' : '+ Ajouter un devis'}
          </button>
        )}
      </div>

      {showForm && (
        <DocumentForm travauxId={t.id} type="devis"
          onDone={() => { setShowForm(false); onFormClosed?.(); reload(); }}
          onCancel={() => { setShowForm(false); onFormClosed?.(); }} />
      )}

      {error && <p className="error">{error}</p>}

      {devis.length === 0 ? (
        <p className="empty-docs">Aucun devis pour l'instant.</p>
      ) : (
        <form onSubmit={voter}>
          {t.budget_estime && <p className="devis-budget">Budget estimé : <strong>{formatEuros(t.budget_estime)}</strong></p>}
          <div className="devis-list">
            {devis.map(d => {
              const ecart = moinsCher !== null && d.montant_ttc !== null ? Number(d.montant_ttc) - moinsCher : null;
              const nbVotes = resultats?.par_document?.[d.id] || 0;
              return (
                <div key={d.id} className={`devis-card ${d.devis_choisi ? 'devis-card--chosen' : ''} ${vote.ouvert && choix === String(d.id) ? 'devis-card--selected' : ''}`}>
                  {vote.peut_voter && (
                    <input type="radio" name="vote" className="devis-radio" value={d.id} checked={choix === String(d.id)} onChange={e => setChoix(e.target.value)} aria-label={`Voter pour ${d.entreprise || d.nom_original}`} />
                  )}
                  <div className="devis-main">
                    <div className="devis-head">
                      <span className="devis-entreprise">{d.entreprise || d.nom_original}</span>
                      {d.devis_choisi ? <span className="devis-choisi-badge">✓ Retenu</span> : null}
                      {ecart === 0 && devis.length > 1 && <span className="tag tag--green">Le moins cher</span>}
                    </div>
                    <div className="devis-meta">
                      <span className="devis-montant">{formatEuros(d.montant_ttc)} TTC</span>
                      {ecart > 0 && <span className="devis-ecart">+{formatEuros(ecart)} ({Math.round((ecart / moinsCher) * 100)} %)</span>}
                      {t.budget_estime && d.montant_ttc !== null && Number(d.montant_ttc) > Number(t.budget_estime) && <span className="tag tag--red">Au-dessus du budget</span>}
                      {d.date_document && <span>du {formatDate(d.date_document)}</span>}
                    </div>
                    {d.commentaire && <p className="devis-commentaire">{d.commentaire}</p>}

                    {voteClos && (
                      <div className="vote-result">
                        <div className="vote-result-bar"><span style={{ width: (nbVotes / maxVotes) * 100 + '%' }} /></div>
                        <span className="vote-result-count">{nbVotes} voix</span>
                        <span className="vote-result-names">{votantsPour(d.id).map(v => v.prenom).join(', ')}</span>
                      </div>
                    )}

                    <div className="doc-actions">
                      <button type="button" className="btn-download" onClick={() => downloadDocument(api, t.id, d, true).catch(e => setError(errMsg(e)))}>Voir</button>
                      <button type="button" className="btn-download" onClick={() => downloadDocument(api, t.id, d).catch(e => setError(errMsg(e)))}>Télécharger</button>
                      {!vote.ouvert && !verrouille && (
                        <button type="button" className={`btn-choisir ${d.devis_choisi ? 'btn-choisir--undo' : ''}`}
                          onClick={() => action(() => api.patch(`/travaux/${t.id}/documents/${d.id}/choisir`))}>
                          {d.devis_choisi ? 'Annuler le choix' : 'Retenir sans vote'}
                        </button>
                      )}
                      {!vote.ouvert && !verrouille && (
                        <button type="button" className="btn-delete btn-xs"
                          onClick={() => confirm('Supprimer ce devis ?') && action(() => api.delete(`/travaux/${t.id}/documents/${d.id}`))}>
                          Supprimer
                        </button>
                      )}
                    </div>
                    <span className="doc-date">Déposé par {d.uploader_prenom} {d.uploader_nom} le {formatDate(d.uploaded_at)}</span>
                  </div>
                </div>
              );
            })}

            {(vote.peut_voter || (voteClos && resultats.aucun > 0)) && (
              <div className={`devis-card devis-card--aucun ${vote.ouvert && choix === 'aucun' ? 'devis-card--selected' : ''}`}>
                {vote.peut_voter && <input type="radio" name="vote" className="devis-radio" value="aucun" checked={choix === 'aucun'} onChange={e => setChoix(e.target.value)} aria-label="Aucun de ces devis" />}
                <div className="devis-main">
                  <span className="devis-entreprise">Aucun de ces devis</span>
                  <span className="doc-date">Demander d'autres devis ou reporter le projet</span>
                  {voteClos && (
                    <div className="vote-result">
                      <div className="vote-result-bar vote-result-bar--grey"><span style={{ width: (resultats.aucun / maxVotes) * 100 + '%' }} /></div>
                      <span className="vote-result-count">{resultats.aucun} voix</span>
                      <span className="vote-result-names">{votantsPour(null).map(v => v.prenom).join(', ')}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {vote.peut_voter && (
            <div className="vote-box">
              <div className="field">
                <label>Commentaire (facultatif, visible par la commission)</label>
                <textarea rows={2} value={commentaire} onChange={e => setCommentaire(e.target.value)} placeholder="Pourquoi ce choix ?" />
              </div>
              {msg && <p className="action-info">✓ {msg}</p>}
              <button className="btn-primary" disabled={busy}>{vote.mon_vote ? 'Modifier mon vote' : '🗳️ Voter'}</button>
              <span className="action-hint"> Vote à découvert : chacun voit les choix des autres. Vous pouvez modifier votre vote jusqu'à la clôture.</span>
            </div>
          )}

          {voteClos && vote.votants.some(v => v.commentaire) && (
            <div className="vote-comments">
              <h4>Commentaires des votants</h4>
              {vote.votants.filter(v => v.commentaire).map(v => (
                <p key={v.id}><strong>{v.prenom} {v.nom} :</strong> {v.commentaire}</p>
              ))}
            </div>
          )}
        </form>
      )}
    </section>
  );
}

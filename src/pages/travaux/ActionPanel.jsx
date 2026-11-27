import { useState } from 'react';
import api from '../../api/client';
import { downloadDocument, errMsg, formatDate, formatEuros, today } from './utils';

const plusJours = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Carte « Prochaine étape » : ce qu'il y a à faire maintenant, selon l'étape du projet.
 */
export default function ActionPanel({ t, reload, goTo }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [egalite, setEgalite] = useState(null);
  const [voteForm, setVoteForm] = useState({ date_limite: plusJours(7), message: '' });
  const [gestForm, setGestForm] = useState({ email: t.gestionnaire_email || t.gestionnaire_email_defaut || '', message: '' });
  const [planning, setPlanning] = useState({ date_intervention: t.date_intervention?.slice(0, 10) || '', date_fin: t.date_fin?.slice(0, 10) || '' });
  const [showPlanning, setShowPlanning] = useState(false);
  const [showRenvoi, setShowRenvoi] = useState(false);
  const [dateReception, setDateReception] = useState(today());
  const [modeEnvoi, setModeEnvoi] = useState('messagerie'); // 'messagerie' | 'site'
  const [dateEnvoi, setDateEnvoi] = useState(today());
  const [envoiCoche, setEnvoiCoche] = useState(false);

  const devis   = t.documents.filter(d => d.type === 'devis');
  const factures = t.documents.filter(d => d.type === 'facture');
  const retenu  = devis.find(d => d.devis_choisi);
  const vote    = t.vote;

  const run = async (fn, okMsg = '') => {
    setBusy(true); setError(''); setInfo('');
    try {
      const res = await fn();
      if (okMsg || res?.data?.message) setInfo(okMsg || res.data.message);
      await reload();
      return res;
    } catch (e) {
      if (e?.response?.data?.egalite) setEgalite(e.response.data.ex_aequo);
      else setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const etape = (code, extra = {}) => run(() => api.post(`/travaux/${t.id}/etape`, { etape: code, ...extra }));

  const cloturer = (document_id) => run(async () => {
    const r = await api.post(`/travaux/${t.id}/vote/cloturer`, document_id ? { document_id } : {});
    setEgalite(null);
    return r;
  });

  const planningForm = (
    <form className="action-form" onSubmit={e => { e.preventDefault(); run(() => api.post(`/travaux/${t.id}/planning`, planning)).then(() => setShowPlanning(false)); }}>
      <div className="form-grid">
        <div className="field">
          <label>Date de début *</label>
          <input type="date" required value={planning.date_intervention} onChange={e => setPlanning({ ...planning, date_intervention: e.target.value })} />
        </div>
        <div className="field">
          <label>Date de fin prévue</label>
          <input type="date" value={planning.date_fin} min={planning.date_intervention} onChange={e => setPlanning({ ...planning, date_fin: e.target.value })} />
        </div>
      </div>
      <button className="btn-primary" disabled={busy}>Enregistrer les dates</button>
    </form>
  );

  const gestionnaireForm = (
    <form className="action-form" onSubmit={e => {
      e.preventDefault();
      if (!confirm(`Envoyer le devis « ${retenu?.entreprise || retenu?.nom_original} » à ${gestForm.email} ?`)) return;
      run(() => api.post(`/travaux/${t.id}/gestionnaire`, gestForm)).then(() => setShowRenvoi(false));
    }}>
      <div className="field">
        <label>Email du gestionnaire *</label>
        <input type="email" required value={gestForm.email} onChange={e => setGestForm({ ...gestForm, email: e.target.value })} />
      </div>
      <div className="field">
        <label>Message (facultatif)</label>
        <textarea rows={3} value={gestForm.message} onChange={e => setGestForm({ ...gestForm, message: e.target.value })}
          placeholder="Précisions pour le gestionnaire : contraintes d'accès, délais souhaités…" />
      </div>
      <p className="action-hint">Le devis est joint à l'email, vous êtes mis en copie et les membres de la commission sont prévenus.</p>
      <button className="btn-primary" disabled={busy}>📨 Envoyer au gestionnaire</button>
    </form>
  );

  const mailtoHref = () => {
    const sujet = `Tours Érard — Devis validé : ${t.titre}`;
    const corps = [
      'Bonjour,',
      '',
      `La commission travaux du conseil syndical des Tours Érard a retenu le devis ci-joint pour le projet « ${t.titre} »${t.localisation ? ` (${t.localisation})` : ''} et vous remercie de bien vouloir procéder à la commande des travaux.`,
      '',
      `Entreprise : ${retenu?.entreprise || '—'}`,
      `Montant TTC : ${formatEuros(retenu?.montant_ttc)}`,
      `Devis : ${retenu?.nom_original || ''}`,
      '',
      "Merci de nous indiquer la date de début d'intervention dès qu'elle sera connue.",
      '',
      'Cordialement,',
    ].join('\n');
    return `mailto:${encodeURIComponent(gestForm.email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
  };

  const messagerieForm = (
    <div className="action-form">
      <ol className="envoi-steps">
        <li>
          <button type="button" className="btn-secondary" onClick={() => downloadDocument(api, t.id, retenu).catch(e => setError(errMsg(e)))}>⬇️ Télécharger le devis</button>
        </li>
        <li>
          <div className="field" style={{ marginBottom: '0.5rem' }}>
            <label>Email du gestionnaire</label>
            <input type="email" value={gestForm.email} onChange={e => setGestForm({ ...gestForm, email: e.target.value })} />
          </div>
          <a className="btn-secondary" href={mailtoHref()}>✉️ Ouvrir ma messagerie (message pré-rempli)</a>
          <p className="action-hint">Pensez à joindre le devis téléchargé : une messagerie ne peut pas l'ajouter automatiquement.</p>
        </li>
        <li>
          <div className="action-form--row envoi-coche">
            <label className="checkbox-done">
              <input type="checkbox" checked={envoiCoche} onChange={e => setEnvoiCoche(e.target.checked)} />
              Devis envoyé au gestionnaire le
            </label>
            <input type="date" className="input-inline" max={today()} value={dateEnvoi} onChange={e => setDateEnvoi(e.target.value)} />
            <button type="button" className="btn-primary" disabled={busy || !envoiCoche}
              onClick={() => run(() => api.post(`/travaux/${t.id}/gestionnaire/marquer`, { email: gestForm.email, date_envoi: dateEnvoi }))}>
              Valider
            </button>
          </div>
          <p className="action-hint">La commission est prévenue et le projet passe à l'étape suivante.</p>
        </li>
      </ol>
    </div>
  );

  const choixEnvoi = (
    <>
      <div className="envoi-tabs">
        <button type="button" className={modeEnvoi === 'messagerie' ? 'is-active' : ''} onClick={() => setModeEnvoi('messagerie')}>Avec ma messagerie</button>
        <button type="button" className={modeEnvoi === 'site' ? 'is-active' : ''} onClick={() => setModeEnvoi('site')}>Envoyer depuis le site</button>
      </div>
      {modeEnvoi === 'messagerie' ? messagerieForm : gestionnaireForm}
    </>
  );

  let titre = '', contenu = null;

  switch (t.etape) {
    case 'projet':
    case 'devis':
      titre = devis.length ? 'Comparer les devis et lancer le vote' : 'Recueillir des devis';
      contenu = !devis.length ? (
        <>
          <p>Ajoutez les devis reçus des entreprises. Chaque membre de la commission sera prévenu.</p>
          <button className="btn-primary" onClick={() => goTo('devis', true)}>+ Ajouter un devis</button>
        </>
      ) : (
        <>
          <p>
            {devis.length} devis reçu{devis.length > 1 ? 's' : ''}.
            {devis.length < 3 && <span className="action-warning"> Il est d'usage de mettre en concurrence au moins 3 entreprises.</span>}
          </p>
          <form className="action-form" onSubmit={e => { e.preventDefault(); run(() => api.post(`/travaux/${t.id}/vote/ouvrir`, voteForm)); }}>
            <div className="form-grid">
              <div className="field">
                <label>Date limite de vote</label>
                <input type="date" min={today()} value={voteForm.date_limite} onChange={e => setVoteForm({ ...voteForm, date_limite: e.target.value })} />
              </div>
              <div className="field">
                <label>Votants</label>
                <input disabled value={`${vote.nb_votants} membre${vote.nb_votants > 1 ? 's' : ''} de la commission travaux`} />
              </div>
            </div>
            <div className="field">
              <label>Message aux membres (facultatif)</label>
              <textarea rows={2} value={voteForm.message} onChange={e => setVoteForm({ ...voteForm, message: e.target.value })} placeholder="Contexte, recommandation…" />
            </div>
            <div className="inline-form-actions">
              <button className="btn-primary" disabled={busy}>🗳️ Ouvrir le vote</button>
              <button type="button" className="btn-secondary" onClick={() => goTo('devis', true)}>+ Ajouter un devis</button>
            </div>
          </form>
          <p className="action-hint">Décision déjà prise ? Vous pouvez aussi retenir directement un devis dans la liste ci-dessous.</p>
        </>
      );
      break;

    case 'vote': {
      const pct = vote.nb_votants ? Math.round((vote.nb_votes / vote.nb_votants) * 100) : 0;
      const depasse = vote.date_limite && vote.date_limite < today();
      titre = 'Vote en cours';
      contenu = (
        <>
          <div className="participation">
            <div className="participation-bar"><span style={{ width: pct + '%' }} /></div>
            <span>{vote.nb_votes}/{vote.nb_votants} ont voté</span>
          </div>
          {vote.date_limite && (
            <p className={depasse ? 'action-warning' : ''}>
              {depasse ? '⚠️ Date limite dépassée depuis le ' : 'Date limite : '}{formatDate(vote.date_limite, true)}
            </p>
          )}
          <ul className="votants-chips">
            {vote.votants.map(v => (
              <li key={v.id} className={v.a_vote ? 'is-voted' : ''}>
                {v.a_vote ? '✓' : '…'} {v.prenom} {v.nom}
                {v.a_vote && <em> → {v.document_id ? (devis.find(d => d.id === v.document_id)?.entreprise || 'devis') : 'aucun'}</em>}
              </li>
            ))}
          </ul>
          {vote.peut_voter && !vote.mon_vote && (
            <p className="action-cta">👉 Vous n'avez pas encore voté. <button className="link-btn" onClick={() => goTo('devis')}>Voter maintenant</button></p>
          )}
          {egalite ? (
            <div className="egalite-box">
              <p><strong>Égalité.</strong> Choisissez l'option retenue pour départager :</p>
              <div className="inline-form-actions">
                {egalite.map(o => (
                  <button key={o.id} className="btn-secondary" disabled={busy} onClick={() => cloturer(o.id)}>
                    {o.label} ({o.votes} voix)
                  </button>
                ))}
                <button className="link-btn" onClick={() => setEgalite(null)}>Annuler</button>
              </div>
            </div>
          ) : (
            <div className="inline-form-actions">
              <button className="btn-primary" disabled={busy || !vote.nb_votes}
                onClick={() => (vote.nb_votes >= vote.nb_votants || confirm('Tous les membres n\'ont pas voté. Clôturer quand même ?')) && cloturer()}>
                Clôturer le vote
              </button>
              {vote.nb_votes < vote.nb_votants && (
                <button className="btn-secondary" disabled={busy} onClick={() => run(() => api.post(`/travaux/${t.id}/vote/relancer`))}>🔔 Relancer les non-votants</button>
              )}
              <button className="link-btn link-btn--danger" disabled={busy}
                onClick={() => confirm('Annuler le vote ? Les votes exprimés seront effacés.') && run(() => api.post(`/travaux/${t.id}/vote/annuler`))}>
                Annuler le vote
              </button>
            </div>
          )}
        </>
      );
      break;
    }

    case 'valide':
      titre = 'Transmettre le devis retenu au gestionnaire';
      contenu = (
        <>
          <p>Devis retenu : <strong>{retenu?.entreprise || retenu?.nom_original}</strong> — {formatEuros(retenu?.montant_ttc)}</p>
          {choixEnvoi}
        </>
      );
      break;

    case 'transmis':
      titre = 'Fixer la date de début des travaux';
      contenu = (
        <>
          <p>
            ✓ Devis envoyé au gestionnaire{t.gestionnaire_email ? ` (${t.gestionnaire_email})` : ''} le {formatDate(t.envoye_gestionnaire_at, true)}
            {t.envoye_gestionnaire_mode === 'manuel' ? ' depuis une messagerie personnelle' : t.envoye_gestionnaire_mode === 'site' ? ' depuis le site' : ''}.
            Renseignez les dates dès que l'entreprise les communique.
          </p>
          {planningForm}
          <div className="inline-form-actions">
            <button className="link-btn" onClick={() => setShowRenvoi(!showRenvoi)}>Renvoyer au gestionnaire</button>
            <button className="link-btn link-btn--danger" disabled={busy}
              onClick={() => confirm('Décocher « devis envoyé » ? Le projet reviendra à l\'étape « Devis retenu ».') && run(() => api.post(`/travaux/${t.id}/gestionnaire/annuler`))}>
              Décocher « devis envoyé »
            </button>
          </div>
          {showRenvoi && choixEnvoi}
        </>
      );
      break;

    case 'planifie':
      titre = 'Travaux planifiés';
      contenu = (
        <>
          <p>Début le <strong>{formatDate(t.date_intervention, true)}</strong>
            {t.date_fin && <> — fin prévue le <strong>{formatDate(t.date_fin, true)}</strong></>}.</p>
          <p className="action-hint">Le projet passera automatiquement « en cours » au premier point de suivi ajouté à partir de cette date.</p>
          <div className="inline-form-actions">
            <button className="btn-primary" disabled={busy} onClick={() => etape('en_cours')}>Les travaux ont démarré</button>
            <button className="btn-secondary" onClick={() => setShowPlanning(!showPlanning)}>Modifier les dates</button>
          </div>
          {showPlanning && planningForm}
        </>
      );
      break;

    case 'en_cours':
      titre = 'Suivre le chantier';
      contenu = (
        <>
          <p>Ajoutez régulièrement photos et observations dans le journal : la commission est prévenue à chaque ajout.</p>
          <div className="inline-form-actions">
            <button className="btn-primary" onClick={() => goTo('journal', true)}>📷 Nouveau point de suivi</button>
          </div>
          <div className="action-form action-form--row">
            <div className="field">
              <label>Date de réception des travaux</label>
              <input type="date" value={dateReception} onChange={e => setDateReception(e.target.value)} />
            </div>
            <button className="btn-secondary" disabled={busy}
              onClick={() => confirm('Déclarer les travaux terminés ?') && etape('reception', { date_reception: dateReception })}>
              ✓ Travaux terminés
            </button>
          </div>
        </>
      );
      break;

    case 'reception': {
      const total = factures.reduce((s, f) => s + Number(f.montant_ttc || 0), 0);
      const impayees = factures.filter(f => !f.facture_payee).length;
      titre = 'Réception des factures';
      contenu = (
        <>
          <p>
            {factures.length
              ? <>{factures.length} facture{factures.length > 1 ? 's' : ''} — {formatEuros(total)} facturé{retenu?.montant_ttc ? <> sur {formatEuros(retenu.montant_ttc)} au devis</> : null}{impayees ? ` · ${impayees} non payée${impayees > 1 ? 's' : ''}` : ''}</>
              : 'Aucune facture reçue pour le moment.'}
          </p>
          <div className="inline-form-actions">
            <button className="btn-primary" onClick={() => goTo('factures', true)}>+ Ajouter une facture</button>
            <button className="btn-secondary" disabled={busy}
              onClick={() => {
                const warn = !factures.length ? 'Aucune facture n\'a été déposée. ' : impayees ? `${impayees} facture(s) non marquée(s) payée(s). ` : '';
                if (confirm(warn + 'Clôturer définitivement le dossier ?')) etape('termine');
              }}>
              Clôturer le dossier
            </button>
          </div>
        </>
      );
      break;
    }

    case 'termine': {
      const total = factures.reduce((s, f) => s + Number(f.montant_ttc || 0), 0);
      const ecart = retenu?.montant_ttc ? total - Number(retenu.montant_ttc) : null;
      titre = 'Dossier clôturé';
      contenu = (
        <>
          <div className="bilan">
            <div><span>Budget estimé</span><strong>{formatEuros(t.budget_estime)}</strong></div>
            <div><span>Devis retenu</span><strong>{formatEuros(retenu?.montant_ttc)}</strong></div>
            <div><span>Total facturé</span><strong>{formatEuros(total)}</strong></div>
            {ecart !== null && <div className={ecart > 0 ? 'is-over' : 'is-under'}><span>Écart / devis</span><strong>{ecart > 0 ? '+' : ''}{formatEuros(ecart)}</strong></div>}
          </div>
          <button className="link-btn" disabled={busy} onClick={() => confirm('Rouvrir le dossier ?') && etape('reception')}>Rouvrir le dossier</button>
        </>
      );
      break;
    }
    default:
      return null;
  }

  return (
    <section className={`action-panel action-panel--${t.etape}`}>
      <div className="action-panel-eyebrow">Prochaine étape</div>
      <h2>{titre}</h2>
      {error && <p className="error">{error}</p>}
      {info && <p className="action-info">✓ {info}</p>}
      {contenu}
    </section>
  );
}

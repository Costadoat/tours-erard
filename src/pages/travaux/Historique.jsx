import { useState } from 'react';
import { formatDateTime } from './utils';

const ICONES = {
  creation: '🆕', devis: '📄', vote_ouvert: '🗳️', vote: '✋', vote_complet: '✅', vote_clos: '🏁', vote_annule: '↩️',
  vote_relance: '🔔', devis_retenu: '⭐', gestionnaire: '📨', planning: '📅', etape: '➡️', journal: '📷',
  commentaire: '💬', facture: '🧾', document: '📎', modification: '✏️',
};

export default function Historique({ items }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 8);
  return (
    <section className="detail-section">
      <h3>Historique ({items.length})</h3>
      {items.length === 0 ? <p className="empty-docs">Aucun événement.</p> : (
        <ul className="historique">
          {shown.map(h => (
            <li key={h.id}>
              <span className="historique-icone">{ICONES[h.type] || '•'}</span>
              <div>
                <p>{h.message}</p>
                <span className="doc-date">{formatDateTime(h.created_at)}{h.auteur_nom ? ` · ${h.auteur_prenom || ''} ${h.auteur_nom}` : ''}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > 8 && <button className="link-btn" onClick={() => setAll(!all)}>{all ? 'Réduire' : `Tout afficher (${items.length})`}</button>}
    </section>
  );
}

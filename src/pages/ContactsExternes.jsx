import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { FicheExterne, FicheOrganisation, Modale, ORG_TYPES } from '../components/FichesContacts';
import { nomExterne } from '../utils/crTexte';


const erreur = (e) => e?.response?.data?.error || 'Erreur';
const parNom = (a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr');

function Coordonnees({ f }) {
  const items = [
    f.email && <a key="e" href={`mailto:${f.email}`}>{f.email}</a>,
    f.telephone && <a key="t" href={`tel:${f.telephone.replace(/\s/g, '')}`}>{f.telephone}</a>,
    f.mobile && <a key="m" href={`tel:${f.mobile.replace(/\s/g, '')}`}>{f.mobile} (mobile)</a>,
    f.site_web && <a key="w" href={f.site_web} target="_blank" rel="noreferrer">{f.site_web.replace(/^https?:\/\//, '')}</a>,
  ].filter(Boolean);
  return items.length ? <p className="contact-coord">{items.reduce((acc, x, i) => i ? [...acc, ' · ', x] : [x], [])}</p> : null;
}

export default function ContactsExternes() {
  const [externes, setExternes] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [vue, setVue] = useState('personnes');
  const [q, setQ] = useState('');
  const [modale, setModale] = useState(null); // { type: 'externe'|'organisation', fiche }
  const [msg, setMsg] = useState('');

  const load = () => Promise.all([api.get('/contacts/externes'), api.get('/contacts/organisations')])
    .then(([e, o]) => { setExternes(e.data); setOrganisations(o.data); })
    .catch(e => alert(erreur(e)))
    .finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 5000); };
  const enregistre = (message) => { setModale(null); flash(message); load(); };
  const supprimer = async (url, question) => {
    if (!confirm(question)) return;
    try { const r = await api.delete(url); flash(r.data.message); load(); }
    catch (e) { alert(erreur(e)); }
  };

  const filtre = q.trim().toLowerCase();
  const correspond = (...vals) => !filtre || vals.filter(Boolean).join(' ').toLowerCase().includes(filtre);
  const personnes = externes.filter(e => correspond(e.prenom, e.nom, e.fonction, e.organisation_nom, e.email));
  const orgs = organisations.filter(o => correspond(o.nom, o.ville, ORG_TYPES[o.type], o.email));

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Contacts extérieurs</h1>
          <p className="page-subtitle">Les personnes et organisations qui assistent aux réunions du conseil syndical. Visible uniquement par le conseil.</p>
        </div>
        <div className="page-header-actions">
          <Link to="/comptes-rendus" className="btn-secondary">← Comptes rendus</Link>
          <button className="btn-primary" onClick={() => setModale({ type: vue === 'personnes' ? 'externe' : 'organisation', fiche: null })}>
            + {vue === 'personnes' ? 'Nouvelle personne' : 'Nouvelle organisation'}
          </button>
        </div>
      </div>

      {msg && <div className="alert-success">✓ {msg}</div>}

      <div className="contacts-barre">
        <div className="filter-tabs">
          <button className={`filter-tab ${vue === 'personnes' ? 'filter-tab--active' : ''}`} onClick={() => setVue('personnes')}>Personnes ({externes.length})</button>
          <button className={`filter-tab ${vue === 'organisations' ? 'filter-tab--active' : ''}`} onClick={() => setVue('organisations')}>Organisations ({organisations.length})</button>
        </div>
        <input className="contacts-recherche" value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher…" />
      </div>

      {loading ? <p className="loading">Chargement…</p> : vue === 'personnes' ? (
        personnes.length === 0
          ? <div className="empty-state"><p>{externes.length ? 'Aucune fiche ne correspond.' : 'Aucune personne pour le moment. Les fiches créées depuis un compte rendu apparaissent aussi ici.'}</p></div>
          : <div className="contacts-liste">
              {personnes.map(e => (
                <article key={e.id} className="contact-carte">
                  <div className="contact-principal">
                    <h3>{nomExterne(e) || <span className="muted">Sans nom</span>}</h3>
                    <p className="contact-fonction">{[e.fonction, e.organisation_nom].filter(Boolean).join(' — ')}</p>
                    <Coordonnees f={e} />
                    {e.notes && <p className="contact-notes">{e.notes}</p>}
                  </div>
                  <div className="contact-actions">
                    {Number(e.nb_cr) > 0 && <span className="contact-badge">{e.nb_cr} CR</span>}
                    <button className="btn-secondary btn-sm" onClick={() => setModale({ type: 'externe', fiche: e })}>Modifier</button>
                    {Number(e.nb_cr) === 0 && (
                      <button className="link-btn link-btn--danger" onClick={() => supprimer(`/contacts/externes/${e.id}`, `Supprimer la fiche de ${nomExterne(e) || 'cette personne'} ?`)}>Supprimer</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
      ) : (
        orgs.length === 0
          ? <div className="empty-state"><p>{organisations.length ? 'Aucune organisation ne correspond.' : 'Aucune organisation pour le moment.'}</p></div>
          : <div className="contacts-liste">
              {orgs.map(o => {
                const membres = externes.filter(e => Number(e.organisation_id) === Number(o.id)).sort(parNom);
                return (
                  <article key={o.id} className="contact-carte">
                    <div className="contact-principal">
                      <h3>{o.nom || <span className="muted">Sans nom</span>} {o.type && <span className="contact-type">{ORG_TYPES[o.type] || o.type}</span>}</h3>
                      {(o.adresse || o.ville) && <p className="contact-fonction">{[o.adresse, [o.code_postal, o.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</p>}
                      <Coordonnees f={o} />
                      {membres.length > 0 && <p className="contact-membres">Contacts : {membres.map(m => nomExterne(m) || m.fonction).join(', ')}</p>}
                      {o.notes && <p className="contact-notes">{o.notes}</p>}
                    </div>
                    <div className="contact-actions">
                      <button className="btn-secondary btn-sm" onClick={() => setModale({ type: 'organisation', fiche: o })}>Modifier</button>
                      <button className="link-btn link-btn--danger" onClick={() => supprimer(`/contacts/organisations/${o.id}`,
                        `Supprimer l'organisation ${o.nom || ''} ?` + (membres.length ? `\n\nSes ${membres.length} contact(s) seront conservés, sans organisation.` : ''))}>Supprimer</button>
                    </div>
                  </article>
                );
              })}
            </div>
      )}

      {modale?.type === 'externe' && (
        <Modale titre={modale.fiche ? 'Modifier la fiche' : 'Nouvelle personne extérieure'} onClose={() => setModale(null)} large>
          <FicheExterne fiche={modale.fiche} organisations={[...organisations].sort(parNom)}
            onOrganisationCreee={o => setOrganisations(os => [...os, o])}
            onSaved={(_, m) => enregistre(m)} onCancel={() => setModale(null)} />
        </Modale>
      )}
      {modale?.type === 'organisation' && (
        <Modale titre={modale.fiche ? "Modifier l'organisation" : 'Nouvelle organisation'} onClose={() => setModale(null)} large>
          <FicheOrganisation fiche={modale.fiche} onSaved={(_, m) => enregistre(m)} onCancel={() => setModale(null)} />
        </Modale>
      )}
    </div>
  );
}

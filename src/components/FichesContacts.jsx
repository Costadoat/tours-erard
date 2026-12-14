import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../api/client';
import { ligneExterne, nomExterne } from '../utils/crTexte';
import { heureCourteFr, lireListes, sansReseau, sauverListes } from '../utils/brouillonLocal';
import '../styles/contacts.css';

export const ORG_TYPES = {
  syndic: 'Syndic',
  entreprise: 'Entreprise',
  architecte: 'Architecte',
  bureau_etudes: "Bureau d'études",
  administration: 'Mairie / administration',
  association: 'Association',
  autre: 'Autre',
};

const ORG_VIDE = { nom: '', type: '', adresse: '', code_postal: '', ville: '', email: '', telephone: '', site_web: '', notes: '' };
const EXT_VIDE = { civilite: '', prenom: '', nom: '', fonction: '', organisation_id: '', email: '', telephone: '', mobile: '', notes: '' };

const depuis = (vide, fiche) => Object.fromEntries(Object.keys(vide).map(k => [k, fiche?.[k] ?? '']));
const erreur = (e) => sansReseau(e)
  ? 'Pas de connexion : la fiche n\'a pas été enregistrée. Notez le nom dans le texte et créez la fiche une fois connecté.'
  : e?.response?.data?.error || 'Erreur';

export function Modale({ titre, onClose, children, large }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    document.body.classList.add('modale-ouverte');
    return () => { window.removeEventListener('keydown', esc); document.body.classList.remove('modale-ouverte'); };
  }, [onClose]);
  // Rendue hors du formulaire du compte rendu (un formulaire ne peut pas en contenir un autre).
  return createPortal(
    <div className="modale-fond" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`modale ${large ? 'modale--large' : ''}`} role="dialog" aria-modal="true" aria-label={titre}>
        <div className="modale-tete">
          <h2>{titre}</h2>
          <button type="button" className="modale-fermer" onClick={onClose} aria-label="Fermer">×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

const Champ = ({ label, children, large }) => (
  <div className={`field ${large ? 'field--large' : ''}`}><label>{label}</label>{children}</div>
);

/** Champs d'une organisation (réutilisés dans la fiche personne pour « nouvelle organisation »). */
function ChampsOrganisation({ org, setOrg }) {
  const set = (k) => (e) => setOrg({ ...org, [k]: e.target.value });
  return (
    <div className="fiche-grille">
      <Champ label="Nom de l'organisation" large><input value={org.nom} onChange={set('nom')} placeholder="Ex. : Cabinet Syndic & Co" /></Champ>
      <Champ label="Type">
        <select value={org.type} onChange={set('type')}>
          <option value="">—</option>
          {Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Champ>
      <Champ label="Téléphone"><input value={org.telephone} onChange={set('telephone')} /></Champ>
      <Champ label="Adresse" large><input value={org.adresse} onChange={set('adresse')} /></Champ>
      <Champ label="Code postal"><input value={org.code_postal} onChange={set('code_postal')} /></Champ>
      <Champ label="Ville"><input value={org.ville} onChange={set('ville')} /></Champ>
      <Champ label="Email"><input type="email" value={org.email} onChange={set('email')} /></Champ>
      <Champ label="Site web"><input value={org.site_web} onChange={set('site_web')} placeholder="www.exemple.fr" /></Champ>
      <Champ label="Notes" large><textarea rows={2} value={org.notes} onChange={set('notes')} /></Champ>
    </div>
  );
}

/** Fiche organisation : création (fiche absente) ou modification. */
export function FicheOrganisation({ fiche, onSaved, onCancel }) {
  const [org, setOrg] = useState(depuis(ORG_VIDE, fiche));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); e.stopPropagation(); setBusy(true); setError('');
    try {
      const r = fiche ? await api.patch(`/contacts/organisations/${fiche.id}`, org) : await api.post('/contacts/organisations', org);
      onSaved(r.data.fiche, r.data.message);
    } catch (e) { setError(erreur(e)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="fiche-form">
      {error && <p className="error">{error}</p>}
      <ChampsOrganisation org={org} setOrg={setOrg} />
      <p className="action-hint">Aucun champ n'est obligatoire.</p>
      <div className="inline-form-actions">
        <button type="submit" className="btn-primary" disabled={busy}>Enregistrer</button>
        <button type="button" className="link-btn" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}

/** Fiche personne extérieure, avec choix ou création de son organisation. */
export function FicheExterne({ fiche, organisations, onSaved, onCancel, onOrganisationCreee }) {
  const [p, setP] = useState(depuis(EXT_VIDE, fiche));
  const [nouvelleOrg, setNouvelleOrg] = useState(false);
  const [org, setOrg] = useState(ORG_VIDE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); e.stopPropagation(); setBusy(true); setError('');
    try {
      const data = { ...p };
      if (nouvelleOrg) {
        if (!Object.values(org).some(v => v.trim())) throw { response: { data: { error: "Remplissez au moins le nom de la nouvelle organisation, ou choisissez « Aucune »" } } };
        const r = await api.post('/contacts/organisations', org);
        onOrganisationCreee?.(r.data.fiche);
        data.organisation_id = r.data.id;
        setNouvelleOrg(false); setP(x => ({ ...x, organisation_id: String(r.data.id) }));
      }
      const r = fiche ? await api.patch(`/contacts/externes/${fiche.id}`, data) : await api.post('/contacts/externes', data);
      onSaved(r.data.fiche, r.data.message);
    } catch (e) { setError(erreur(e)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="fiche-form">
      {error && <p className="error">{error}</p>}
      <h3 className="fiche-sous-titre">La personne</h3>
      <div className="fiche-grille">
        <Champ label="Civilité">
          <select value={p.civilite} onChange={set('civilite')}>
            <option value="">—</option><option value="M.">M.</option><option value="Mme">Mme</option>
          </select>
        </Champ>
        <Champ label="Prénom"><input value={p.prenom} onChange={set('prenom')} /></Champ>
        <Champ label="Nom"><input value={p.nom} onChange={set('nom')} /></Champ>
        <Champ label="Fonction" large><input value={p.fonction} onChange={set('fonction')} placeholder="Ex. : gestionnaire de copropriété, architecte…" /></Champ>
        <Champ label="Email"><input type="email" value={p.email} onChange={set('email')} /></Champ>
        <Champ label="Téléphone"><input value={p.telephone} onChange={set('telephone')} /></Champ>
        <Champ label="Mobile"><input value={p.mobile} onChange={set('mobile')} /></Champ>
        <Champ label="Notes" large><textarea rows={2} value={p.notes} onChange={set('notes')} /></Champ>
      </div>

      <h3 className="fiche-sous-titre">Son organisation</h3>
      <div className="field">
        <select value={nouvelleOrg ? '__nouvelle' : p.organisation_id ?? ''}
          onChange={e => { if (e.target.value === '__nouvelle') setNouvelleOrg(true); else { setNouvelleOrg(false); setP({ ...p, organisation_id: e.target.value }); } }}>
          <option value="">Aucune</option>
          {organisations.map(o => <option key={o.id} value={o.id}>{o.nom || `Organisation n° ${o.id}`}{o.ville ? ` (${o.ville})` : ''}</option>)}
          <option value="__nouvelle">+ Nouvelle organisation…</option>
        </select>
      </div>
      {nouvelleOrg && <div className="fiche-encart"><ChampsOrganisation org={org} setOrg={setOrg} /></div>}

      <p className="action-hint">Aucun champ n'est obligatoire, mais il faut au moins un nom, une fonction ou une organisation pour que la personne apparaisse dans la liste des présents.</p>
      <div className="inline-form-actions">
        <button type="submit" className="btn-primary" disabled={busy}>Enregistrer la fiche</button>
        <button type="button" className="link-btn" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}

/**
 * Choix des présents d'une réunion.
 * value = { membres: [ids], externes: [ids] }
 * anciens = membres déjà enregistrés qui ne sont plus au conseil (affichés pour ne pas les perdre).
 */
export function ChoixPresents({ value, onChange, anciens = [] }) {
  const [membres, setMembres] = useState([]);
  const [externes, setExternes] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [recherche, setRecherche] = useState('');
  const [modale, setModale] = useState(null); // { fiche } ou { fiche: null } pour une création
  const [error, setError] = useState('');
  const [charge, setCharge] = useState(false);
  const [horsLigne, setHorsLigne] = useState(null); // date des listes gardées sur l'appareil

  useEffect(() => {
    Promise.all([api.get('/contacts/membres'), api.get('/contacts/externes'), api.get('/contacts/organisations')])
      .then(([m, e, o]) => {
        setMembres(m.data); setExternes(e.data); setOrganisations(o.data); setCharge(true);
        // Garde les listes sur l'appareil, sans les coordonnées, pour cocher les présents hors réseau.
        sauverListes({
          membres: m.data,
          externes: e.data.map(({ id, civilite, prenom, nom, fonction, organisation_id, organisation_nom }) => ({ id, civilite, prenom, nom, fonction, organisation_id, organisation_nom })),
          organisations: o.data.map(({ id, nom, ville }) => ({ id, nom, ville })),
        });
      })
      .catch(e => {
        const gardees = sansReseau(e) && lireListes();
        if (gardees) {
          setMembres(gardees.membres || []); setExternes(gardees.externes || []); setOrganisations(gardees.organisations || []);
          setCharge(true); setHorsLigne(gardees.sauve_le);
        } else {
          setError(sansReseau(e) ? 'Pas de connexion : la liste des membres et des fiches n\'a pas pu être chargée. Vous pouvez noter les présents dans le texte.' : erreur(e));
        }
      });
  }, []);

  const listeMembres = useMemo(() => {
    if (!charge) return [];
    const ids = new Set(membres.map(m => m.id));
    return [...membres, ...anciens.filter(a => a.user_id && !ids.has(a.user_id)).map(a => ({ id: a.user_id, libelle: a.libelle, ancien: true }))];
  }, [charge, membres, anciens]);

  const toggleMembre = (id) => onChange({
    ...value, membres: value.membres.includes(id) ? value.membres.filter(x => x !== id) : [...value.membres, id],
  });
  const tousMembres = () => onChange({ ...value, membres: listeMembres.filter(m => !m.ancien).map(m => m.id) });
  const retirerExterne = (id) => onChange({ ...value, externes: value.externes.filter(x => x !== id) });
  const ajouterExterne = (id) => { if (!value.externes.includes(id)) onChange({ ...value, externes: [...value.externes, id] }); setRecherche(''); };

  const choisis = value.externes.map(id => externes.find(e => Number(e.id) === id)).filter(Boolean);
  const q = recherche.trim().toLowerCase();
  const suggestions = q
    ? externes.filter(e => !value.externes.includes(Number(e.id)) && ligneExterne(e).toLowerCase().includes(q)).slice(0, 8)
    : [];

  const ficheEnregistree = (fiche) => {
    setExternes(xs => {
      const autres = xs.filter(x => Number(x.id) !== Number(fiche.id));
      return [...autres, fiche].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr'));
    });
    if (!modale.fiche) ajouterExterne(Number(fiche.id));
    setModale(null);
  };

  return (
    <fieldset className="presents-choix">
      <legend>Présents</legend>
      {error && <p className="error">{error}</p>}
      {horsLigne && <p className="presents-hors-ligne">Hors connexion : listes enregistrées sur cet appareil {heureCourteFr(horsLigne)}.</p>}

      <div className="presents-bloc">
        <div className="presents-bloc-tete">
          <span>Membres du conseil syndical</span>
          {listeMembres.length > 0 && (
            <span className="presents-raccourcis">
              <button type="button" className="link-btn" onClick={tousMembres}>Tous</button>
              <button type="button" className="link-btn" onClick={() => onChange({ ...value, membres: [] })}>Aucun</button>
            </span>
          )}
        </div>
        <div className="presents-membres">
          {listeMembres.map(m => (
            <label key={m.id} className={`chip-check ${value.membres.includes(m.id) ? 'chip-check--on' : ''}`}>
              <input type="checkbox" checked={value.membres.includes(m.id)} onChange={() => toggleMembre(m.id)} />
              {m.libelle}{m.ancien && <small> (ancien membre)</small>}
            </label>
          ))}
          {!charge && !error && <span className="muted">Chargement…</span>}
          {charge && listeMembres.length === 0 && <span className="muted">Aucun membre actif du conseil syndical.</span>}
        </div>
      </div>

      <div className="presents-bloc">
        <div className="presents-bloc-tete"><span>Personnes extérieures</span></div>
        {choisis.length > 0 && (
          <ul className="presents-externes">
            {choisis.map(e => (
              <li key={e.id}>
                <span>{ligneExterne(e)}</span>
                <span className="presents-externe-actions">
                  <button type="button" className="link-btn" onClick={() => setModale({ fiche: e })}>Fiche</button>
                  <button type="button" className="link-btn link-btn--danger" onClick={() => retirerExterne(Number(e.id))} aria-label={`Retirer ${nomExterne(e)}`}>Retirer</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="presents-ajout">
          <div className="presents-recherche">
            <input value={recherche} onChange={e => setRecherche(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (suggestions.length === 1) ajouterExterne(Number(suggestions[0].id)); } }}
              placeholder={externes.length ? 'Rechercher une fiche existante (nom, fonction, organisation)…' : 'Aucune fiche pour le moment'}
              disabled={!externes.length} />
            {suggestions.length > 0 && (
              <ul className="presents-suggestions">
                {suggestions.map(e => <li key={e.id}><button type="button" onClick={() => ajouterExterne(Number(e.id))}>{ligneExterne(e)}</button></li>)}
              </ul>
            )}
            {q && suggestions.length === 0 && <p className="muted presents-rien">Aucune fiche ne correspond.</p>}
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setModale({ fiche: null })}>+ Nouvelle fiche</button>
        </div>
      </div>

      {modale && (
        <Modale titre={modale.fiche ? 'Fiche du contact extérieur' : 'Nouveau contact extérieur'} onClose={() => setModale(null)} large>
          <FicheExterne fiche={modale.fiche} organisations={organisations}
            onOrganisationCreee={o => setOrganisations(os => [...os, o].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr')))}
            onSaved={ficheEnregistree} onCancel={() => setModale(null)} />
        </Modale>
      )}
    </fieldset>
  );
}

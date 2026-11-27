import { useState } from 'react';
import { Link } from 'react-router-dom';
import imgHall from '../../assets/photos/hall.jpg';
import Footer from '../../components/Footer';
import PageHeader from './PageHeader';
import '../../styles/public.css';

export default function NouvelArrivant() {
  const [details, setDetails] = useState(false);

  return (
    <div className="pub">
      <PageHeader
        titre="Nouvel arrivant"
        intro="Bienvenue aux Tours Érard. Voici les premières démarches, puis les règles à connaître pour bien vivre ensemble."
        img={imgHall}
        alt="Le hall d’entrée et ses boîtes aux lettres en bois"
      />

      <article className="pub-article">
        <section>
          <h2 className="titre-section">Vos premières démarches</h2>
          <ol className="etapes">
            <li>
              <h3>Passez voir les gardiens</h3>
              <p>
                Ils vous remettent vos badges, la plaque de votre boîte aux lettres et, si besoin, les clés du local
                à vélos. Accueil de 7 h 30 à 12 h 30 et de 15 h 30 à 19 h 30 en semaine, et le samedi matin.
              </p>
            </li>
            <li>
              <h3>Créez votre compte sur ce site</h3>
              <p>
                Inscrivez-vous avec votre numéro d’appartement. Vous recevez par email un code à quatre chiffres :
                donnez-le aux gardiens, qui le transmettent à un administrateur pour activer votre compte.
              </p>
              <Link className="pub-btn pub-btn--encre" to="/inscription">Créer mon compte</Link>
            </li>
            <li>
              <h3>Lisez le livret d’accueil</h3>
              <p>Il rassemble les informations pratiques de la résidence.</p>
              <a className="pub-btn pub-btn--contour-encre" href="/Livret_accueil.pdf">Télécharger le livret (PDF)</a>
            </li>
            <li>
              <h3>Avant tous travaux, vérifiez les règles</h3>
              <p>Certaines spécifications techniques s’imposent dans les tours : elles sont résumées ci-dessous.</p>
            </li>
          </ol>
        </section>

        <section className="regles">
          <h2 className="titre-section">Les règles à connaître</h2>
          <p className="regles-intro">
            La résidence est une copropriété régie par la loi du 10 juillet 1965 et par son règlement de copropriété.
            Ce résumé ne remplace pas les textes officiels, disponibles auprès du syndic.
          </p>

          <div className="regle">
            <h3>Travaux dans votre logement</h3>
            <p>
              Vous êtes libre d’effectuer à l’intérieur de votre logement les travaux de votre choix : peinture,
              parquet, électricité aux normes. En revanche, toute modification des <strong>parties communes</strong> ou
              de l’aspect extérieur de l’immeuble (façades, fenêtres, balcons, terrasses, conduits) nécessite
              l’autorisation préalable de l’assemblée générale. L’immeuble étant labellisé, ces changements
              visibles de l’extérieur font aussi l’objet d’une information des autorités
              (<Link to="/immeuble">en savoir plus</Link>).
            </p>
            <button type="button" className="regle-toggle" onClick={() => setDetails(d => !d)} aria-expanded={details}>
              {details ? 'Masquer les spécifications techniques' : 'Voir les spécifications techniques'}
            </button>
            {details && (
              <ul className="regle-details">
                <li><strong>Fenêtres</strong> : vitrage clair, profils de 40 mm de large (± 5 mm), teinte extérieure RAL 7011.</li>
                <li><strong>Plomberie, WC</strong> : cuvette modèle Aspirambo de Porcher, pour éviter fuites et détériorations.</li>
                <li><strong>Électricité</strong> : installation conforme à la norme NF C 15-100, par un électricien qualifié Qualifelec.</li>
                <li><strong>Chauffage par le sol</strong> : aucun percement des plafonds ni des sols, au risque de toucher le réseau collectif.</li>
              </ul>
            )}
          </div>

          <div className="regle regle--interdit">
            <h3>Ce qui est interdit</h3>
            <p>
              Percer ou tarauder les portes palières coupe-feu ; percer plafonds ou sols ; installer une parabole
              ou un climatiseur sans autorisation ; raccorder une hotte à la ventilation collective ; faire des
              barbecues sur les balcons.
            </p>
          </div>

          <div className="regle">
            <h3>Balcons, terrasses et loggias</h3>
            <p>
              Pas de jardinières suspendues à l’extérieur des garde-corps, et pensez à déboucher régulièrement
              les goulottes d’évacuation. Aux 3<sup>e</sup>, 7<sup>e</sup>, 11<sup>e</sup>, 15<sup>e</sup> et
              19<sup>e</sup> étages, certaines terrasses sont un cheminement d’évacuation incendie entre les
              bâtiments : le passage doit rester libre.
            </p>
          </div>

          <div className="regle">
            <h3>Vie quotidienne</h3>
            <p>
              Accès, déchets, parties communes, bruit : tout est sur la page{' '}
              <Link to="/vie-residence">Vie de la résidence</Link>.
            </p>
          </div>
        </section>
      </article>

      <Footer />
    </div>
  );
}

import { Link } from 'react-router-dom';
import imgJardin from '../../assets/photos/jardin.jpg';
import Footer from '../../components/Footer';
import PageHeader from './PageHeader';
import { useAuth } from '../../contexts/AuthContext';
import '../../styles/public.css';

export default function VieResidence() {
  const { user } = useAuth();
  return (
    <div className="pub">
      <PageHeader
        titre="Vie de la résidence"
        intro="Ce qui fait tourner la copropriété au quotidien, et qui contacter pour quoi."
        img={imgJardin}
        alt="Le jardin de la résidence au pied des tours"
      />

      <article className="pub-article">
        <section className="bloc bloc--texte-seul">
          <div className="bloc-texte">
            <h2>Les gardiens</h2>
            <p>
              Les gardiens assurent l’accueil de <strong>7 h 30 à 12 h 30 et de 15 h 30 à 19 h 30</strong> en semaine,
              et le samedi matin. C’est à eux que l’on s’adresse pour les badges, les plaques de boîtes aux lettres
              et les clés du local à vélos.
            </p>
            <p>
              Ils transmettent aussi le code d’activation de votre compte sur ce site à un administrateur
              (voir <Link to="/nouvel-arrivant">Nouvel arrivant</Link>).
            </p>
          </div>
          <dl className="fiche fiche--verticale">
            <div><dt>Semaine</dt><dd>7 h 30 – 12 h 30, 15 h 30 – 19 h 30</dd></div>
            <div><dt>Samedi</dt><dd>Matinée</dd></div>
          </dl>
        </section>

        <section className="liste-themes">
          <div className="theme">
            <h3>Accès et sécurité</h3>
            <p>
              Les digicodes sont actifs le soir, la nuit, le week-end, en août et les jours fériés.
              Le parking est accessible par badge, côté rue Rondelet.
            </p>
            <p>
              Les tours sont classées immeuble de grande hauteur : portes palières coupe-feu, cheminements
              d’évacuation et équipements de sécurité ne doivent jamais être modifiés ni encombrés.
            </p>
          </div>
          <div className="theme">
            <h3>Parties communes</h3>
            <p>
              Rien ne doit être entreposé dans les vestibules, ni poussette ni vélo : un local à vélos est
              disponible, les clés sont chez les gardiens.
            </p>
          </div>
          <div className="theme">
            <h3>Déchets</h3>
            <p>
              Le tri sélectif est obligatoire et les cartons doivent être compactés. Le vide-ordures ne reçoit
              ni bouteilles ni mégots.
            </p>
          </div>
          <div className="theme">
            <h3>Voisinage</h3>
            <p>
              Bruit raisonnable et mobilier feutré. Les travaux bruyants sont limités à 8 h – 18 h en semaine,
              jamais le week-end ni les jours fériés. Prévenez vos voisins si vous recevez, et veillez à ce que
              vos animaux ne les gênent pas.
            </p>
          </div>
        </section>

        <section className="bloc bloc--texte-seul">
          <div className="bloc-texte">
            <h2>Le conseil syndical et ses commissions</h2>
            <p>
              Élu par l’assemblée générale parmi les copropriétaires, le conseil syndical assiste et contrôle
              le syndic dans la gestion de l’immeuble. Il prépare les décisions soumises à l’assemblée générale
              et suit leur exécution.
            </p>
            <p>
              Ses membres se répartissent le travail en commissions. La commission travaux, par exemple,
              rassemble les devis, les compare, vote pour celui à retenir et suit les chantiers jusqu’à la
              réception des factures.
            </p>
            <p>
              Les comptes rendus des réunions du conseil syndical sont publiés dans l’espace résidents,
              accessible à tous les résidents inscrits sur ce site.
            </p>
          </div>
          <div className="encart-acces">
            <h3>Espace résidents</h3>
            <ul>
              <li>Comptes rendus du conseil syndical</li>
              <li>Actualités de la copropriété</li>
              <li>Petites annonces entre résidents</li>
            </ul>
            {user
              ? <Link className="pub-btn pub-btn--encre" to="/comptes-rendus">Lire les comptes rendus</Link>
              : <Link className="pub-btn pub-btn--encre" to="/login">Me connecter</Link>}
          </div>
        </section>
      </article>

      <Footer />
    </div>
  );
}

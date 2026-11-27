import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import video from '../assets/residence.mp4';
import imgFacades from '../assets/photos/facades-ciel.jpg';
import imgJardin from '../assets/photos/jardin.jpg';
import imgPassage from '../assets/photos/passage.jpg';
import imgHall from '../assets/photos/hall.jpg';
import Footer from '../components/Footer';
import '../styles/public.css';

const PORTES = [
  {
    to: '/immeuble', img: imgFacades, alt: 'Les volumes en porte-à-faux des tours, vus d’en bas',
    titre: 'L’immeuble',
    texte: 'Trois tours de béton disposées en diagonale, des façades en pleins et en vides, des halls à mosaïque : l’histoire d’un ensemble distingué par le ministère de la Culture.',
  },
  {
    to: '/vie-residence', img: imgJardin, alt: 'Le jardin au pied des tours',
    titre: 'Vie de la résidence',
    texte: 'Les gardiens, l’accès, les déchets, le conseil syndical et ses commissions : comment fonctionne la copropriété au quotidien.',
  },
  {
    to: '/quartier', img: imgPassage, alt: 'Passage sous les tours vers la rue',
    titre: 'Le quartier',
    texte: 'Entre le marché d’Aligre et la gare de Lyon, une rue qui s’appelait autrefois la Petite rue de Reuilly.',
  },
  {
    to: '/nouvel-arrivant', img: imgHall, alt: 'Le hall d’entrée, ses boîtes aux lettres en bois',
    titre: 'Nouvel arrivant',
    texte: 'Les premières démarches, le livret d’accueil et les règles à connaître avant de lancer des travaux.',
  },
];

export default function Home() {
  const { user } = useAuth();

  return (
    <div className="pub">
      <header className="hero-erard">
        <video className="hero-erard-video" autoPlay loop muted playsInline aria-hidden="true">
          <source src={video} type="video/mp4" />
        </video>
        <div className="hero-erard-voile" />
        <div className="hero-erard-contenu">
          <h1 className="hero-erard-titre">
            <span className="hero-erard-ligne">Tours</span>
            <span className="hero-erard-ligne hero-erard-ligne--decalee">Érard</span>
          </h1>
          <p className="hero-erard-texte">
            Trois tours de vingt étages au 11–15 rue Érard, Paris 12<sup>e</sup>, construites de 1962 à 1969
            par Roger Anger, Mario Heymann et Pierre Puccinelli.
          </p>
          <div className="hero-erard-actions">
            <Link className="pub-btn pub-btn--clair" to="/immeuble">Découvrir l’immeuble</Link>
            <Link className="pub-btn pub-btn--contour" to={user ? '/comptes-rendus' : '/login'}>
              {user ? 'Mon espace résident' : 'Espace résidents'}
            </Link>
          </div>
        </div>
      </header>

      <section className="pub-intro">
        <p className="pub-chapeau">
          Une copropriété de logements, et une pièce d’architecture : les Tours Érard portent depuis 2008
          le label « Architecture contemporaine remarquable ». Ce site réunit ce qu’il faut savoir pour y vivre,
          et un espace réservé aux copropriétaires et résidents.
        </p>
        <dl className="fiche">
          <div><dt>Architectes</dt><dd>Roger Anger, Mario Heymann, Pierre Puccinelli</dd></div>
          <div><dt>Construction</dt><dd>1962 – 1969</dd></div>
          <div><dt>Hauteur</dt><dd>3 tours de 20 étages</dd></div>
          <div><dt>Label</dt><dd>Architecture contemporaine remarquable</dd></div>
        </dl>
      </section>

      <section className="portes" aria-label="Rubriques">
        {PORTES.map((p, i) => (
          <Link key={p.to} to={p.to} className={`porte ${i % 2 ? 'porte--droite' : ''}`}>
            <img className="porte-img" src={p.img} alt={p.alt} loading="lazy" />
            <div className="porte-texte">
              <h2>{p.titre}</h2>
              <p>{p.texte}</p>
              <span className="porte-lien">Lire la rubrique</span>
            </div>
          </Link>
        ))}
      </section>

      {!user && (
        <section className="bandeau-residents">
          <div>
            <h2>Vous habitez les tours ?</h2>
            <p>Créez votre compte pour lire les comptes rendus du conseil syndical, les actualités de la copropriété et les petites annonces.</p>
          </div>
          <div className="bandeau-actions">
            <Link className="pub-btn pub-btn--clair" to="/inscription">Créer mon compte</Link>
            <Link className="pub-btn pub-btn--contour" to="/login">Me connecter</Link>
          </div>
        </section>
      )}

      <Footer />
    </div>
  );
}

import imgPassage from '../../assets/photos/passage.jpg';
import Footer from '../../components/Footer';
import PageHeader from './PageHeader';
import '../../styles/public.css';

const ADRESSES = [
  { titre: 'Transports', texte: 'Métro Reuilly-Diderot (lignes 1 et 8) et Faidherbe-Chaligny à quelques minutes à pied. Bus 29, 46 et 57.' },
  { titre: 'Commerces', texte: 'Le marché d’Aligre, des boulangeries, des boucheries et un bureau de poste à proximité.' },
  { titre: 'Espaces verts', texte: 'Le square Saint-Éloi et les jardins du quartier de Reuilly.' },
  { titre: 'Santé', texte: 'L’hôpital Saint-Antoine (AP-HP) tout proche, et de nombreux médecins généralistes et spécialistes.' },
  { titre: 'Écoles', texte: 'École maternelle d’Artagnan, école élémentaire de Reuilly et collège Guy-Flavien à moins de 200 m.' },
  { titre: 'Vélo', texte: 'Station Vélib’ Reuilly-Diderot, pistes cyclables et itinéraires piétons.' },
];

export default function Quartier() {
  return (
    <div className="pub">
      <PageHeader
        titre="Le quartier"
        intro="Entre le marché d’Aligre et la gare de Lyon, un coin du 12e arrondissement chargé d’histoire."
        img={imgPassage}
        alt="Le passage sous les tours, vers la rue"
      />

      <article className="pub-article">
        <section className="bloc">
          <div className="bloc-texte">
            <h2>La rue Érard</h2>
            <p>
              Elle s’est d’abord appelée <em>Petite rue de Reuilly</em>, puis <em>Vieille rue des Mousquetaires</em>,
              avant de prendre le nom de rue Érard le 24 août 1864.
            </p>
            <p>
              Elle abritait autrefois le manoir de Reuilly, longtemps réputé avoir été une résidence du roi Dagobert,
              avant de devenir la propriété des Templiers au XIII<sup>e</sup> siècle.
            </p>
          </div>
          <figure className="bloc-figure bloc-carte">
            <iframe
              title="Plan du quartier autour du 13 rue Érard"
              src="https://www.openstreetmap.org/export/embed.html?bbox=2.3790%2C48.8430%2C2.3910%2C48.8490&layer=mapnik&marker=48.8461%2C2.3851"
              loading="lazy"
            />
            <figcaption>
              11–15 rue Érard · <a href="https://www.openstreetmap.org/?mlat=48.8461&mlon=2.3851#map=17/48.8461/2.3851" target="_blank" rel="noreferrer">Ouvrir la carte</a>
            </figcaption>
          </figure>
        </section>

        <section className="liste-themes liste-themes--3">
          {ADRESSES.map(a => (
            <div key={a.titre} className="theme">
              <h3>{a.titre}</h3>
              <p>{a.texte}</p>
            </div>
          ))}
        </section>
      </article>

      <Footer />
    </div>
  );
}

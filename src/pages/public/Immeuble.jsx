import imgFacades from '../../assets/photos/facades-ciel.jpg';
import imgPasserelle from '../../assets/photos/passerelle.jpg';
import imgRythme from '../../assets/photos/facade-rythme.jpg';
import imgMosaique from '../../assets/photos/mosaique.jpg';
import imgHall from '../../assets/photos/hall.jpg';
import Footer from '../../components/Footer';
import PageHeader from './PageHeader';
import '../../styles/public.css';

export default function Immeuble() {
  return (
    <div className="pub">
      <PageHeader
        titre="L’immeuble"
        intro="Trois tours de béton, vingt étages, et une idée : que chaque logement d’un grand ensemble garde un visage à lui."
        img={imgFacades}
        alt="Les volumes des tours en porte-à-faux sur le ciel"
      />

      <article className="pub-article">
        <section className="bloc">
          <div className="bloc-texte">
            <h2>Trois tours en diagonale</h2>
            <p>
              Construit de 1962 à 1969, l’ensemble se compose de trois tours disposées en diagonale par rapport
              à la rue Érard. Elles ne sont pas isolées : les excroissances des appartements d’angle les relient
              l’une à l’autre, en laissant passer le ciel entre les volumes.
            </p>
            <p>
              L’orientation en biais dégage les vues. Depuis les étages, le regard porte vers la tour Eiffel
              et La Défense au sud-ouest, vers la Bibliothèque nationale de France au sud-est.
            </p>
          </div>
          <figure className="bloc-figure bloc-figure--decalee">
            <img src={imgPasserelle} alt="Les tours reliées par les appartements d’angle, au-dessus des arbres" loading="lazy" />
            <figcaption>Les appartements d’angle forment des passerelles habitées entre les tours.</figcaption>
          </figure>
        </section>

        <section className="bloc bloc--inverse">
          <div className="bloc-texte">
            <h2>Des maisons empilées</h2>
            <p>
              Pour échapper à la monotonie du logement collectif, les architectes ont travaillé la façade en pleins
              et en vides : loggias, balcons et volumes avancés se décalent d’un étage à l’autre. Chaque appartement
              se lit depuis la rue comme une maison posée sur la précédente.
            </p>
            <p>
              Cette « expression plastique des volumes » en béton, selon la description du ministère de la Culture,
              est la signature des architectes, qu’on retrouve sur leurs autres immeubles parisiens.
            </p>
          </div>
          <figure className="bloc-figure">
            <img src={imgRythme} alt="Le rythme des loggias et des balcons sur la façade" loading="lazy" />
            <figcaption>Loggias et balcons changent de position d’un niveau à l’autre.</figcaption>
          </figure>
        </section>

        <section className="bloc">
          <div className="bloc-texte">
            <h2>Les halls</h2>
            <p>
              L’exigence ne s’arrête pas aux façades. Les halls d’entrée ont des sols en granit, des boiseries,
              et chaque tour possède sa propre mosaïque, un motif géométrique qui joue sur les tons de la pierre.
              Les paliers ont reçu le même soin.
            </p>
          </div>
          <div className="bloc-duo">
            <figure className="bloc-figure">
              <img src={imgMosaique} alt="Mosaïque géométrique du hall, motifs en losanges concentriques" loading="lazy" />
              <figcaption>Une mosaïque propre à chaque tour.</figcaption>
            </figure>
            <figure className="bloc-figure bloc-figure--basse">
              <img src={imgHall} alt="Hall d’entrée avec boîtes aux lettres en bois" loading="lazy" />
              <figcaption>Boiseries et granit dans les halls.</figcaption>
            </figure>
          </div>
        </section>

        <section className="bloc bloc--texte-seul">
          <div className="bloc-texte">
            <h2>Les architectes</h2>
            <p>
              <strong>Roger Anger</strong> (1923–2008), diplômé des Beaux-Arts de Paris en 1947, dirige une agence
              où <strong>Pierre Puccinelli</strong> est son principal collaborateur.{' '}
              <strong>Mario Heymann</strong> (1929–2007), né à Berlin, la rejoint et en devient chef de projet en 1962, puis l’associé d’Anger en 1965.
            </p>
            <p>
              L’agence construit à Paris d’autres immeubles de la même veine, rue des Pyrénées ou rue de Lourmel.
              Roger Anger est aussi connu comme l’architecte de la ville d’Auroville, en Inde.
            </p>
          </div>
          <dl className="fiche fiche--verticale">
            <div><dt>Adresse</dt><dd>11–15 rue Érard, Paris 12<sup>e</sup></dd></div>
            <div><dt>Construction</dt><dd>1962 – 1969</dd></div>
            <div><dt>Structure</dt><dd>Béton, 3 tours de 20 étages</dd></div>
            <div><dt>Classement</dt><dd>Immeuble de grande hauteur (IGH)</dd></div>
            <div><dt>Chauffage</dt><dd>Par le sol, raccordé au chauffage urbain</dd></div>
            <div><dt>Label</dt><dd>2008, Architecture contemporaine remarquable</dd></div>
          </dl>
        </section>

        <section className="encart-label">
          <h2>Un immeuble labellisé : ce que cela implique</h2>
          <p>
            En 2008, la Direction régionale des affaires culturelles d’Île-de-France a distingué une quarantaine
            d’ensembles de logements construits entre 1945 et 1975, dont les Tours Érard, sous le label
            « Patrimoine du XX<sup>e</sup> siècle ». Depuis la loi du 7 juillet 2016, ce label est devenu
            « Architecture contemporaine remarquable ».
          </p>
          <p>
            Le label engage le propriétaire à informer les autorités avant de réaliser des travaux sur le bien
            (formulaire cerfa n° 15863), et les services de la DRAC peuvent accompagner la démarche.
            Pour la copropriété, cela concerne surtout ce qui se voit de l’extérieur : façades, fenêtres,
            garde-corps, loggias. Avant tout changement de ce type, renseignez-vous auprès du syndic.
          </p>
          <p className="encart-source">
            Sources : base Mérimée et ministère de la Culture.
          </p>
        </section>
      </article>

      <Footer />
    </div>
  );
}

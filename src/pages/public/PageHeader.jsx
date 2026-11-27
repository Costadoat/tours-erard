/** En-tête des pages publiques : grande photo + titre en porte-à-faux. */
export default function PageHeader({ titre, intro, img, alt }) {
  return (
    <header className="pub-entete">
      <img className="pub-entete-img" src={img} alt={alt} />
      <div className="pub-entete-texte">
        <h1>{titre}</h1>
        {intro && <p>{intro}</p>}
      </div>
    </header>
  );
}

import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="pub-footer">
      <div className="pub-footer-adresse">
        <strong>Tours Érard</strong>
        <span>11–15 rue Érard, 75012 Paris</span>
      </div>
      <nav className="pub-footer-liens" aria-label="Pied de page">
        <Link to="/immeuble">L’immeuble</Link>
        <Link to="/vie-residence">Vie de la résidence</Link>
        <Link to="/quartier">Le quartier</Link>
        <Link to="/nouvel-arrivant">Nouvel arrivant</Link>
        <Link to="/login">Espace résidents</Link>
      </nav>
      <p className="pub-footer-note">Photographies et vidéo : la résidence. © {new Date().getFullYear()} Copropriété des Tours Érard</p>
    </footer>
  );
}

import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useEffect, useRef, useState } from 'react';
import NotificationBell from './NotificationBell';

const ROLE_LABELS = { admin: 'Admin', conseil_syndical: 'Conseil syndical', résident: 'Résident' };

const PUBLIC_LINKS = [
  { to: '/immeuble', label: "L'immeuble" },
  { to: '/vie-residence', label: 'Vie de la résidence' },
  { to: '/quartier', label: 'Le quartier' },
  { to: '/nouvel-arrivant', label: 'Nouvel arrivant' },
];

/** Menu déroulant (clic) ; sur mobile il s'affiche déplié dans le menu burger. */
function Dropdown({ label, items, active, onNavigate }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className={`nav-dropdown ${open ? 'nav-dropdown--open' : ''}`} ref={ref}>
      <button className={`nav-link nav-dropdown-btn ${active ? 'active' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        {label} <span aria-hidden="true">▾</span>
      </button>
      <div className="nav-dropdown-menu">
        {items.map(i => (
          <Link key={i.to} to={i.to} className="nav-dropdown-item" onClick={() => { setOpen(false); onNavigate(); }}>{i.label}</Link>
        ))}
      </div>
    </div>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isHome = location.pathname === '/';

  useEffect(() => {
    if (!isHome) { setScrolled(true); return; }
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const isActive = (path) => location.pathname.startsWith(path);
  const handleLogout = () => { logout(); navigate('/'); };
  const close = () => setMenuOpen(false);

  const residents = user ? [
    { to: '/comptes-rendus', label: 'Comptes rendus & actualités' },
    { to: '/annonces', label: 'Petites annonces' },
    ...(user.acces_travaux ? [{ to: '/travaux', label: 'Travaux (commission)' }] : []),
    { to: '/compte', label: 'Mon compte' },
  ] : [];
  const admin = user?.role === 'admin' ? [
    { to: '/admin/users', label: 'Utilisateurs' },
    { to: '/admin/commissions', label: 'Commissions' },
    { to: '/admin/validation', label: 'Validation des annonces' },
  ] : [];

  return (
    <nav className={`navbar ${scrolled || menuOpen ? 'navbar--scrolled' : 'navbar--transparent'}`}>
      <Link to="/" className="navbar-brand" onClick={close}>Tours Érard</Link>
      <button className="navbar-burger" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu" aria-expanded={menuOpen}>
        <span /><span /><span />
      </button>
      <div className={`navbar-menu ${menuOpen ? 'navbar-menu--open' : ''}`}>
        <div className="navbar-public">
          {PUBLIC_LINKS.map(l => (
            <Link key={l.to} to={l.to} className={isActive(l.to) ? 'nav-link active' : 'nav-link'} onClick={close}>{l.label}</Link>
          ))}
        </div>
        <div className="navbar-right">
          {user ? (
            <>
              <Dropdown label="Espace résidents" items={residents} onNavigate={close}
                active={residents.some(r => isActive(r.to))} />
              {admin.length > 0 && <Dropdown label="Admin" items={admin} onNavigate={close} active={isActive('/admin')} />}
              <NotificationBell />
              <span className={`role-badge role-${user.role}`} title={`${user.prenom} ${user.nom}`}>{ROLE_LABELS[user.role]}</span>
              <button className="btn-logout" onClick={handleLogout}>Déconnexion</button>
            </>
          ) : (
            <Link to="/login" className="btn-nav-login" onClick={close}>Espace résidents</Link>
          )}
        </div>
      </div>
    </nav>
  );
}

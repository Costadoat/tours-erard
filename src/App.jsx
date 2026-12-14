import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Inscription from './pages/Inscription';
import Home from './pages/Home';
import Immeuble from './pages/public/Immeuble';
import VieResidence from './pages/public/VieResidence';
import Quartier from './pages/public/Quartier';
import NouvelArrivant from './pages/public/NouvelArrivant';
import ComptesRendus from './pages/ComptesRendus';
import Annonces from './pages/Annonces';
import Travaux from './pages/Travaux';
import TravauxDetail from './pages/TravauxDetail';
import MonCompte from './pages/MonCompte';
import ValidationAnnonces from './pages/admin/ValidationAnnonces';
import GestionUsers from './pages/admin/GestionUsers';
import GestionCommissions from './pages/admin/GestionCommissions';
import ContactsExternes from './pages/ContactsExternes';
import './index.css';



function PrivateRoute({ children, roles, check }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Chargement…</div>;
  if (!user) return <Navigate to="/login" />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" />;
  if (check && !check(user)) return <Navigate to="/" />;
  return children;
}

// Accès aux travaux : membres de la commission travaux uniquement (vérifié aussi côté API)
const membreTravaux = (user) => !!user.acces_travaux;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { if (!window.location.hash) window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <Navbar />
        <Routes>
          {/* Partie publique */}
          <Route path="/" element={<Home />} />
          <Route path="/immeuble" element={<Immeuble />} />
          <Route path="/vie-residence" element={<VieResidence />} />
          <Route path="/quartier" element={<Quartier />} />
          <Route path="/nouvel-arrivant" element={<NouvelArrivant />} />
          <Route path="/login" element={<Login />} />
          <Route path="/inscription" element={<Inscription />} />

          {/* Espace résidents */}
          <Route path="/comptes-rendus" element={<PrivateRoute><ComptesRendus /></PrivateRoute>} />
          <Route path="/bulletins" element={<Navigate to="/comptes-rendus" />} />
          <Route path="/annonces" element={<PrivateRoute><Annonces /></PrivateRoute>} />
          <Route path="/compte" element={<PrivateRoute><MonCompte /></PrivateRoute>} />
          <Route path="/travaux" element={<PrivateRoute check={membreTravaux}><Travaux /></PrivateRoute>} />
          <Route path="/travaux/:id" element={<PrivateRoute check={membreTravaux}><TravauxDetail /></PrivateRoute>} />

          {/* Administration */}
          <Route path="/admin/validation" element={<PrivateRoute roles={['admin']}><ValidationAnnonces /></PrivateRoute>} />
          <Route path="/admin/users" element={<PrivateRoute roles={['admin']}><GestionUsers /></PrivateRoute>} />
          <Route path="/admin/commissions" element={<PrivateRoute roles={['admin']}><GestionCommissions /></PrivateRoute>} />
	  <Route path="/contacts-externes" element={<PrivateRoute roles={['admin', 'conseil_syndical']}><ContactsExternes /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';

export default function Inscription() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    nom: '', prenom: '', email: '', password: '', confirm: '',
    telephone: '', numero_appartement: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('Les mots de passe ne correspondent pas.');
    if (form.password.length < 6) return setError('Le mot de passe doit faire au moins 6 caractères.');
    setLoading(true);
    try {
      await api.post('/auth/inscription', {
        nom: form.nom, prenom: form.prenom, email: form.email,
        password: form.password, telephone: form.telephone,
        numero_appartement: form.numero_appartement,
      });
      setSuccess(true);
    } catch (err) {
      setError(err.response?.data?.error || "Erreur lors de l'inscription");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-logo">✅</div>
          <h1>Inscription envoyée !</h1>
          <p className="login-subtitle">Un email avec votre code a été envoyé à <strong>{form.email}</strong></p>
          <div className="success-instructions">
            <div className="step"><span className="step-num">1</span><p>Consultez votre email et notez votre <strong>code à 4 chiffres</strong>.</p></div>
            <div className="step"><span className="step-num">2</span><p>Transmettez ce code au <strong>gardien de l'immeuble</strong>.</p></div>
            <div className="step"><span className="step-num">3</span><p>Une fois validé, vous pourrez vous <strong>connecter</strong>.</p></div>
          </div>
          <button className="btn-primary" style={{ width: '100%', marginTop: '1.5rem' }} onClick={() => navigate('/login')}>
            Retour à la connexion
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <div className="login-card login-card--wide">
        <div className="login-logo">🏢</div>
        <h1>Créer un compte</h1>
        <p className="login-subtitle">Résidence des Tours Érard · 75012 Paris</p>
        <form onSubmit={handleSubmit}>
          <div className="form-grid-2">
            <div className="field">
              <label>Prénom *</label>
              <input value={form.prenom} onChange={set('prenom')} required placeholder="Jean" />
            </div>
            <div className="field">
              <label>Nom *</label>
              <input value={form.nom} onChange={set('nom')} required placeholder="Dupont" />
            </div>
            <div className="field form-grid-2--full">
              <label>Email *</label>
              <input type="email" value={form.email} onChange={set('email')} required placeholder="jean.dupont@email.fr" />
            </div>
            <div className="field">
              <label>Mot de passe *</label>
              <input type="password" value={form.password} onChange={set('password')} required placeholder="••••••••" />
            </div>
            <div className="field">
              <label>Confirmer *</label>
              <input type="password" value={form.confirm} onChange={set('confirm')} required placeholder="••••••••" />
            </div>
            <div className="field">
              <label>N° appartement * <span className="field-hint">(ex: 9B6)</span></label>
              <input value={form.numero_appartement} onChange={set('numero_appartement')} required placeholder="9B6" maxLength={5} />
            </div>
            <div className="field">
              <label>Téléphone <span className="field-hint">(facultatif)</span></label>
              <input type="tel" value={form.telephone} onChange={set('telephone')} placeholder="06 12 34 56 78" />
            </div>
          </div>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%', marginTop: '0.5rem' }}>
            {loading ? 'Inscription…' : 'Créer mon compte'}
          </button>
        </form>
        <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.875rem', color: '#888' }}>
          Déjà un compte ? <Link to="/login" style={{ color: '#111', fontWeight: 500 }}>Se connecter</Link>
        </p>
      </div>
    </div>
  );
}

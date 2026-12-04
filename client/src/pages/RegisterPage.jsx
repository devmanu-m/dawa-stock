import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function RegisterPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(null); // null while checking
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest('/auth/status')
      .then((status) => setOpen(status.registrationOpen))
      .catch((err) => {
        setOpen(false);
        setError(err.message);
      });
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!name.trim() || !email.trim()) {
      setError('Please enter your name and email.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    const credentials = { email: email.trim(), password };
    try {
      await apiRequest('/auth/register', {
        method: 'POST',
        body: { name: name.trim(), ...credentials },
      });
      // Register returns the new user, not a token, so log in straight away
      const data = await apiRequest('/auth/login', { method: 'POST', body: credentials });
      login(data.access_token);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  if (open === null) return <p className="state-message">Checking...</p>;

  if (!open) {
    return (
      <div className="card form-card">
        <h1>Registration is closed</h1>
        <p>This pharmacy already has an account.</p>
        {error && <p className="notice error">{error}</p>}
        <Link to="/login">Go to the login page</Link>
      </div>
    );
  }

  return (
    <form className="card form-card" onSubmit={handleSubmit} noValidate>
      <h1>Create the pharmacy account</h1>
      <p className="muted">Only the first account can be created.</p>

      <div className="field">
        <label htmlFor="reg-name">Name</label>
        <input id="reg-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="reg-email">Email</label>
        <input id="reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="reg-password">Password (at least 8 characters)</label>
        <input
          id="reg-password"
          type="password"
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Creating...' : 'Create account'}
      </button>
    </form>
  );
}
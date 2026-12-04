import { useState } from 'react';

import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user, workspaces } = await login(email, password);

      // Where to go after login
      if (user.isSuperAdmin) navigate('/platform/workspaces');
      else if (workspaces.length === 1) navigate(`/w/${workspaces[0].slug}/dashboard`);
      else navigate('/workspaces');
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach server');
    } finally {
      setLoading(false);
    }
  }

    return (
    <AuthLayout>
      <form className="login-card" onSubmit={handleSubmit}>
        <h2>Welcome back</h2>
        <p className="muted">Sign in to your account to continue</p>

        {error && <div className="error">{error}</div>}

        <label>Email</label>
        <input type="email" placeholder="you@company.com" value={email}
          onChange={(e) => setEmail(e.target.value)} required />

        <div className="label-row">
          <label>Password</label>
          <Link to="/forgot-password" className="link small-link">Forgot password?</Link>
        </div>
        
        <PasswordInput
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
          

        <button type="submit" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
   );
}
import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Mail, Lock, Loader2, ShieldCheck } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { applyTheme, resetTheme } from '../utils/theme';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

export default function Login() {
  const { slug } = useParams();            // /login/zomato → "zomato", /login → undefined
  const { login, logout } = useAuth();
  const navigate = useNavigate();

  const [company, setCompany] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Company link: load the company's look and paint this page with it
  useEffect(() => {
    if (!slug) return undefined;
    api.get(`/public/workspaces/${slug}`)
      .then((res) => {
        setCompany(res.data.workspace);
        applyTheme(res.data.workspace.theme);
      })
      .catch(() => setNotFound(true));
    return () => resetTheme();
  }, [slug]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user, workspaces } = await login(email, password);

      
      if (user.isSuperAdmin) return navigate('/platform/dashboard');
            // A customer (no staff role in any company) goes to the customer portal
      if (workspaces.length === 0) return navigate(slug ? `/portal/${slug}` : '/portal');


      // Logged in from a company link: this person must belong to that company
      if (slug) {
        if (!workspaces.some((w) => w.slug === slug)) {
          logout();
          setError(`This account does not have access to ${company?.name || 'this company'}`);
          return undefined;
        }
        return navigate(`/w/${slug}/dashboard`);
      }

      if (workspaces.length === 1) navigate(`/w/${workspaces[0].slug}/dashboard`);
      else navigate('/workspaces');
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach server');
    } finally {
      setLoading(false);
    }
    return undefined;
  }

  // Wrong company link
  if (notFound) {
    return (
      <AuthLayout>
        <div className="login-card">
          <h2>Company not found</h2>
          <p className="muted">This login link is not valid, or the company is currently suspended.</p>
          <Link to="/login" className="link">Go to the main login</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout company={company}>
      <form className="login-card" onSubmit={handleSubmit}>
        <h2>Welcome back</h2>
        <p className="muted">{company ? `Sign in to ${company.name}` : 'Sign in to your account to continue'}</p>

        {error && <div className="error">{error}</div>}

        <label>Email</label>
        <div className="input-icon">
          <Mail size={18} className="lead" />
          <input type="email" placeholder="you@company.com" value={email}
            onChange={(e) => setEmail(e.target.value)} required />
        </div>

        <div className="label-row">
          <label>Password</label>
          <Link to="/forgot-password" className="link small-link">Forgot password?</Link>
        </div>
        <div className="input-icon">
          <Lock size={18} className="lead" />
          <PasswordInput
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? <><Loader2 size={18} className="spin" /> Signing in...</> : 'Sign in'}
        </button>

        <p className="auth-secure"><ShieldCheck size={14} /> Secure sign in · Your data is protected</p>
      </form>
    </AuthLayout>
  );
}
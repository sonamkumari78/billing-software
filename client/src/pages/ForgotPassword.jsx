import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MailCheck, CheckCircle2 } from 'lucide-react';
import api from '../api/axios';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

export default function ForgotPassword() {
  const [step, setStep] = useState(1); // 1 = email, 2 = OTP + new password, 3 = done
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Step 1: ask the server to email an OTP
  async function sendOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMessage(res.data.message);
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach server');
    } finally {
      setLoading(false);
    }
  }

  // Step 2: send OTP + new password to the server
  async function resetPassword(e) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', { email, otp, newPassword });
      setMessage(res.data.message);
      setStep(3);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach server');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="login-card">
        {/* ---------- STEP 1: enter email ---------- */}
        {step === 1 && (
          <form onSubmit={sendOtp} className="login-card">
            <h2>Forgot password?</h2>
            <p className="muted">Enter your registered email. We will send you a 6-digit OTP.</p>

            {error && <div className="error">{error}</div>}

            <label>Email</label>
            <input
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <button type="submit" disabled={loading}>
              {loading ? 'Sending...' : 'Send OTP'}
            </button>
          </form>
        )}

        {/* ---------- STEP 2: enter OTP + new password ---------- */}
        {step === 2 && (
          <form onSubmit={resetPassword} className="login-card">
            <MailCheck size={40} color="#4f46e5" />
            <h2>Check your email</h2>
            <p className="muted">
              We sent a 6-digit OTP to <b>{email}</b>. It is valid for 10 minutes.
            </p>

            {error && <div className="error">{error}</div>}

            <label>OTP</label>
            <input
              placeholder="Enter 6-digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              maxLength={6}
              required
            />

            <label>New password</label>
            <PasswordInput
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
            />

            <label>Confirm new password</label>
            <PasswordInput
              placeholder="Type the password again"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={8}
              required
            />

            <button type="submit" disabled={loading}>
              {loading ? 'Saving...' : 'Reset password'}
            </button>
            <button type="button" className="secondary" onClick={sendOtp} disabled={loading}>
              Resend OTP
            </button>
          </form>
        )}

        {/* ---------- STEP 3: done ---------- */}
        {step === 3 && (
          <div className="login-card">
            <CheckCircle2 size={40} color="#16a34a" />
            <h2>Password changed</h2>
            <div className="success">{message}</div>
            <Link to="/login">
              <button style={{ width: '100%', marginTop: 12 }}>Go to login</button>
            </Link>
          </div>
        )}

        {/* Back link (not needed on the last step) */}
        {step !== 3 && (
          <Link to="/login" className="link small-link" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 16 }}>
            <ArrowLeft size={16} /> Back to login
          </Link>
        )}
      </div>
    </AuthLayout>
  );
}
import { Receipt, FileText, ShieldCheck, BarChart3 } from 'lucide-react';

// Split screen: brand panel on the left, the form (children) on the right.
// If `company` is given, the panel shows that company's name and logo.
export default function AuthLayout({ children, company }) {
  const name = company?.name || 'Billing Software';
  const logo = company?.theme?.logoUrl;

  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="auth-circle c1" />
        <div className="auth-circle c2" />

        <div className="logo">
          {logo ? (
            <img src={logo} alt="" className="auth-logo-img" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          ) : (
            <div className="logo-mark">{company ? name.charAt(0).toUpperCase() : <Receipt size={20} />}</div>
          )}
          {name}
        </div>

        <div className="auth-hero">
          <h1>{company ? `Welcome to ${name}` : 'Billing made simple for every business.'}</h1>
          <p>Create GST invoices, track payments and keep every branch and every team member in one place.</p>
          <ul>
            <li><FileText size={18} /> GST-ready invoices in seconds</li>
            <li><BarChart3 size={18} /> Live sales and payment reports</li>
            <li><ShieldCheck size={18} /> Role-based access for your team</li>
          </ul>
        </div>

        <p className="auth-foot">© 2026 {name} · Powered by Billing Software</p>
      </div>

      <div className="auth-form-side">{children}</div>
    </div>
  );
}
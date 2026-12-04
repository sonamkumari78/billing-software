import { Receipt, Building2, FileText, ShieldCheck } from 'lucide-react';

// Split screen: brand panel on the left, the form (children) on the right
export default function AuthLayout({ children }) {
  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="logo">
          <div className="logo-mark"><Receipt size={20} /></div>
          Billing Software
        </div>

        <div>
          <h1>Billing made simple for every business.</h1>
          <p>Create GST invoices, track payments and manage all your businesses from one place.</p>
          <ul>
            <li><Building2 size={18} /> Multiple businesses, one login</li>
            <li><FileText size={18} /> GST-ready invoices and quotations</li>
            <li><ShieldCheck size={18} /> Role-based access for your team</li>
          </ul>
        </div>

        <p className="auth-foot">© 2026 Billing Software</p>
      </div>

      <div className="auth-form-side">{children}</div>
    </div>
  );
}
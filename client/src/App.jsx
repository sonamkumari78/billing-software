import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import ShopLayout from './components/ShopLayout';
import Login from './pages/Login';
import WorkspacePicker from './pages/WorkspacePicker';
import Dashboard from './pages/Dashboard';
import ComingSoon from './pages/ComingSoon';
import Roles from './pages/shop/Roles';
import Workspaces from './pages/platform/Workspaces';
import CreateWorkspace from './pages/platform/CreateWorkspace';
import Users from './pages/shop/Users';
import ForgotPassword from './pages/ForgotPassword';
import Settings from './pages/shop/Settings';
import Customers from './pages/shop/Customers';
import CustomerView from './pages/shop/CustomerView';
import Items from './pages/shop/Items';
import Invoices from './pages/shop/Invoices';
import InvoiceForm from './pages/shop/InvoiceForm';
import InvoiceView from './pages/shop/InvoiceView';
import Quotations from './pages/shop/Quotations';
import QuotationForm from './pages/shop/QuotationForm';
import QuotationView from './pages/shop/QuotationView';
import CreditNotes from './pages/shop/CreditNotes';
import CreditNoteForm from './pages/shop/CreditNoteForm';
import CreditNoteView from './pages/shop/CreditNoteView';
import Payments from './pages/shop/Payments';
import Branches from './pages/shop/Branches';
import Reports from './pages/shop/Reports';
import PlatformLayout from './components/PlatformLayout';
import PlatformDashboard from './pages/platform/PlatformDashboard';
import PortalHome from './pages/portal/PortalHome';
import PortalCompany from './pages/portal/PortalCompany';
import PortalInvoice from './pages/portal/PortalInvoice';


export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/login/:slug" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      {/* Super Admin pages */}
      <Route path="/platform" element={<ProtectedRoute superAdminOnly><PlatformLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<PlatformDashboard />} />
        <Route path="workspaces" element={<Workspaces />} />
        <Route path="workspaces/new" element={<CreateWorkspace />} />
      </Route>

      {/* Choose a business */}
      <Route path="/workspaces" element={<ProtectedRoute><WorkspacePicker /></ProtectedRoute>} />

      {/* Inside a shop: sidebar layout + pages */}
      <Route path="/w/:slug" element={<ProtectedRoute><ShopLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="roles" element={<Roles />} />
        <Route path="*" element={<ComingSoon />} />
        <Route path="users" element={<Users />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:id" element={<CustomerView />} />
        <Route path="settings" element={<Settings />} />
        <Route path="items" element={<Items />} />
        <Route path="quotations" element={<Quotations />} />
        <Route path="quotations/new" element={<QuotationForm />} />
        <Route path="quotations/:id" element={<QuotationView />} />
        <Route path="quotations/:id/edit" element={<QuotationForm />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="invoices/new" element={<InvoiceForm />} />
        <Route path="invoices/:id" element={<InvoiceView />} />
        <Route path="invoices/:id/edit" element={<InvoiceForm />} />
        <Route path="invoices/:id/credit-note" element={<CreditNoteForm />} />
        <Route path="credit-notes" element={<CreditNotes />} />
        <Route path="credit-notes/:id" element={<CreditNoteView />} />
        <Route path="payments" element={<Payments />} />
        <Route path="branches" element={<Branches />} />
        <Route path="reports" element={<Reports />} />
      </Route>

      {/* Customer portal */}
      <Route path="/portal" element={<ProtectedRoute><PortalHome /></ProtectedRoute>} />
      <Route path="/portal/:slug" element={<ProtectedRoute><PortalCompany /></ProtectedRoute>} />
      <Route path="/portal/:slug/invoices/:id" element={<ProtectedRoute><PortalInvoice /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
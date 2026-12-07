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
import Items from './pages/shop/Items';
import Invoices from './pages/shop/Invoices';
import InvoiceForm from './pages/shop/InvoiceForm';
import InvoiceView from './pages/shop/InvoiceView';
import Payments from './pages/shop/Payments';
import Branches from './pages/shop/Branches';


export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/login/:slug" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      {/* Super Admin pages */}
      <Route path="/platform/workspaces" element={<ProtectedRoute superAdminOnly><Workspaces /></ProtectedRoute>} />
      <Route path="/platform/workspaces/new" element={<ProtectedRoute superAdminOnly><CreateWorkspace /></ProtectedRoute>} />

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
        <Route path="settings" element={<Settings />} />
        <Route path="items" element={<Items />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="invoices/new" element={<InvoiceForm />} />
        <Route path="invoices/:id" element={<InvoiceView />} />
        <Route path="invoices/:id/edit" element={<InvoiceForm />} />
        <Route path="payments" element={<Payments />} />
        <Route path="branches" element={<Branches />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
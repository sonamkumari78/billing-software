import { useEffect, useState } from 'react';
import { NavLink, Outlet, useParams, useNavigate, useLocation, Link, Navigate } from 'react-router-dom';

import {
  LayoutDashboard, Users, Package, FileText, Wallet,ClipboardList,FileMinus,
  BarChart3, UserCog, KeyRound, Settings, LogOut, ArrowLeftRight, ShieldX, Store,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { ShopContext } from '../context/ShopContext';
import { applyTheme, resetTheme } from '../utils/theme';
import ChangePasswordModal from './ChangePasswordModal';

// Sidebar menu: each item is shown only if the role can "view" its area
const MENU = [
  { to: 'dashboard', label: 'Dashboard', area: 'dashboard', icon: LayoutDashboard },
  { to: 'customers', label: 'Customers', area: 'customers', icon: Users },
  { to: 'items',     label: 'Items',     area: 'items',     icon: Package },
  { to: 'quotations', label: 'Quotations', area: 'invoices', icon: ClipboardList },
  { to: 'invoices',  label: 'Invoices',  area: 'invoices',  icon: FileText },
  { to: 'credit-notes', label: 'Credit notes', area: 'invoices', icon: FileMinus },
  { to: 'payments',  label: 'Payments',  area: 'payments',  icon: Wallet },
  { to: 'branches',  label: 'Branches',  area: 'settings',  icon: Store },
  { to: 'reports',   label: 'Reports',   area: 'reports',   icon: BarChart3 },
  { to: 'users',     label: 'Users',     area: 'users',     icon: UserCog },
  { to: 'roles',     label: 'Roles',     area: 'roles',     icon: KeyRound },
  { to: 'settings',  label: 'Settings',  area: 'settings',  icon: Settings },
];

export default function ShopLayout() {
  const { slug } = useParams();
  const { user, workspaces, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation(); // tells us the current URL

  const [shop, setShop] = useState(null); // { workspace, role }
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false); // "Change password" popup

  // Branches: the list, the branch I am locked to (staff), and the branch chosen in the switcher
  const [branches, setBranches] = useState([]);
  const [lockedBranchId, setLockedBranchId] = useState(null);
  const [branchId, setBranchIdState] = useState(''); // '' = all branches
  const [branchReady, setBranchReady] = useState(false);

  // Load "who am I in this shop" every time the shop changes
  useEffect(() => {
    setShop(null);
    setError('');
    api.get(`/w/${slug}/me`)
      .then((res) => setShop(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Cannot open this workspace'));
  }, [slug]);

  // Load the branches of this shop
  useEffect(() => {
    setBranchReady(false);
    setBranches([]);
    setLockedBranchId(null);
    api.get(`/w/${slug}/branches/active`)
      .then((res) => {
        const { branches: list, lockedBranchId: locked } = res.data.data;
        setBranches(list);
        setLockedBranchId(locked);

        const saved = localStorage.getItem(`branch-${slug}`) || '';
        if (locked) setBranchIdState(String(locked));
        else setBranchIdState(list.some((b) => String(b.id) === saved) ? saved : '');
      })
      .catch(() => {})
      .finally(() => setBranchReady(true));
  }, [slug]);

  // Load the branches again (after a branch is added, edited or deleted).
  // No "Loading..." screen here, so the page you are on stays as it is.
  async function reloadBranches() {
    try {
      const res = await api.get(`/w/${slug}/branches/active`);
      const { branches: list, lockedBranchId: locked } = res.data.data;
      setBranches(list);
      setLockedBranchId(locked);
      // keep the chosen branch if it still exists, otherwise go back to "All branches"
      setBranchIdState((current) => {
        if (locked) return String(locked);
        return list.some((b) => String(b.id) === String(current)) ? current : '';
      });
    } catch (err) {
      // if it fails the old list stays
    }
  }

  function setBranchId(value) {
    setBranchIdState(value);
    localStorage.setItem(`branch-${slug}`, value);
  }

  // Paint the whole app in this shop's look (colors, font, corners)
  const themeKey = JSON.stringify(shop?.workspace?.theme || null);
  useEffect(() => {
    if (themeKey !== 'null') applyTheme(JSON.parse(themeKey));
    return () => resetTheme(); // leaving the shop → default look again
  }, [themeKey]);

  // can('customers', 'create') → true / false
  function can(area, action = 'view') {
    const role = shop?.role;
    if (!role) return false;
    if (role.isAdmin) return true;
    let perms = role.permissions || {};
    if (typeof perms === 'string') perms = JSON.parse(perms);
    return Array.isArray(perms[area]) && perms[area].includes(action);
  }

  function handleLogout() {
    logout();
    navigate(`/login/${slug}`);
  }

  // Could not open the shop (suspended / not a member / wrong link)
  if (error) {
    return (
      <div className="center-page">
        <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <h3>Cannot open this business</h3>
          <div className="error" style={{ margin: '12px 0' }}>{error}</div>
          <Link to="/workspaces" className="link">← Back to my businesses</Link>
        </div>
      </div>
    );
  }

  // Still loading
  if (!shop || !branchReady) {
    return (
      <div className="center-page">
        <p className="muted">Loading...</p>
      </div>
    );
  }

  // ----- Page guard -----
  // URL "/w/derma/roles" → split → ['', 'w', 'derma', 'roles'] → page = 'roles'
  const allowedMenu = MENU.filter((m) => can(m.area, 'view'));
  const page = location.pathname.split('/')[3];
  const pageItem = MENU.find((m) => m.to === page);
  const blocked = pageItem && !can(pageItem.area, 'view');

  let content = <Outlet />; // normal case: show the page
  if (blocked && page === 'dashboard' && allowedMenu.length > 0) {
    // No dashboard access → go to the first page this role CAN see
    content = <Navigate to={`/w/${slug}/${allowedMenu[0].to}`} replace />;
  } else if (blocked) {
    content = (
      <div className="card" style={{ maxWidth: 480 }}>
        <ShieldX size={40} color="#dc2626" />
        <h3 style={{ marginTop: 12 }}>Access denied</h3>
        <p className="muted">
          You don't have permission to open this page. Ask your admin to give your role access.
        </p>
      </div>
    );
  }

  return (
    <ShopContext.Provider
      value={{
        workspace: shop.workspace,
        role: shop.role,
        can,
        reload: () => setShop({ ...shop }),
        branches,
        branchId,
        setBranchId,
        lockedBranchId,
        reloadBranches,
      }}
    >
      <div className="shop-layout">
        {/* ---------- LEFT SIDEBAR ---------- */}
        <aside className="sidebar">
          <div className="sidebar-head">
            {shop.workspace.theme?.logoUrl ? (
              <img
                src={shop.workspace.theme.logoUrl}
                alt=""
                className="logo-img"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="logo-mark">{shop.workspace.name.charAt(0).toUpperCase()}</div>
            )}
            <h3>{shop.workspace.name}</h3>
          </div>

          {/* Branch switcher */}
          {branches.length > 0 && (
            <div className="branch-box">
              <div className="nav-section" style={{ padding: 0 }}>Branch</div>
              {lockedBranchId ? (
                <div className="branch-locked"><Store size={14} /> {branches[0]?.name}</div>
              ) : (
                <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                  <option value="">All branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                  ))}
                </select>
              )}
            </div>
          )}

          <nav>
            <div className="nav-section">Menu</div>
            {allowedMenu.map((m) => (
              <NavLink key={m.to} to={`/w/${slug}/${m.to}`} className="nav-item">
                <m.icon size={18} /> {m.label}
              </NavLink>
            ))}
          </nav>

          <div className="sidebar-foot">
            {workspaces.length > 1 && (
              <Link to="/workspaces" className="link">
                <ArrowLeftRight size={16} /> Switch business
              </Link>
            )}

            <div className="user-box">
              <div className="avatar">{user?.name?.charAt(0).toUpperCase()}</div>
              <div>
                <div className="name">{user?.name}</div>
                <div className="role">{shop.role.name}</div>
              </div>
            </div>

            <button className="secondary" onClick={() => setShowPassword(true)} style={{ marginBottom: 8 }}>
              <KeyRound size={16} /> Change password
            </button>
            <button className="secondary" onClick={handleLogout}>
              <LogOut size={16} /> Logout
            </button>
          </div>
        </aside>

        {/* ---------- RIGHT SIDE: the selected page (or Access denied) ---------- */}
        <main className="shop-main">{content}</main>
      </div>

      {showPassword && <ChangePasswordModal onClose={() => setShowPassword(false)} />}
    </ShopContext.Provider>
  );
}
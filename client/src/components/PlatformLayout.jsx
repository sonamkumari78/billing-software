import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Building2, PlusCircle, LogOut, ReceiptText, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initMode } from '../utils/mode';

const GROUPS = [
  {
    title: 'Overview',
    items: [{ to: '/platform/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Companies',
    items: [
      { to: '/platform/workspaces', label: 'Workspaces', icon: Building2 },
      { to: '/platform/workspaces/new', label: 'Create workspace', icon: PlusCircle },
    ],
  },
];

export default function PlatformLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // The Super Admin area has its own light/dark choice (dark is the default)
  const [mode, setMode] = useState(localStorage.getItem('platform-mode') || 'dark');

  useEffect(() => {
    document.documentElement.dataset.mode = mode;
    localStorage.setItem('platform-mode', mode);
  }, [mode]);

  // Leaving this area → back to the normal mode of the app
  useEffect(() => () => initMode(), []);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="shop-layout platform">
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="logo-mark"><ReceiptText size={20} /></div>
          <h3>Billing Software</h3>
        </div>

        <nav>
          {GROUPS.map((g) => (
            <div key={g.title} className="nav-group">
              <div className="nav-section">{g.title}</div>
              {g.items.map((m) => (
                <NavLink key={m.to} to={m.to} end className="nav-item">
                  <m.icon size={18} /> {m.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="user-box">
            <div className="avatar">{user?.name?.charAt(0).toUpperCase()}</div>
            <div>
              <div className="name">{user?.name}</div>
              <div className="role">Super Admin</div>
            </div>
          </div>
          <button className="secondary" onClick={handleLogout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      <main className="shop-main">
        <div className="plat-top">
          <button
            className="icon-pill"
            title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
          >
            {mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
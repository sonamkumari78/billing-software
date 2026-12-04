import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';

// Make sure permissions is always an object
function toObject(p) {
  if (!p) return {};
  return typeof p === 'string' ? JSON.parse(p) : p;
}

export default function Roles() {
  const { workspace, can } = useShop();
  const base = `/w/${workspace.slug}/roles`;

  const [roles, setRoles] = useState([]);
  const [meta, setMeta] = useState({ areas: [], actions: [] });
  const [selected, setSelected] = useState(null);   // role object, or 'new'
  const [form, setForm] = useState({ name: '', permissions: {} });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load(selectId) {
    const [metaRes, rolesRes] = await Promise.all([api.get(`${base}/meta`), api.get(base)]);
    setMeta(metaRes.data.data);
    const list = rolesRes.data.data.map((r) => ({ ...r, permissions: toObject(r.permissions) }));
    setRoles(list);

    // Select a role after loading (first one by default)
    const pick = list.find((r) => r.id === selectId) || list[0];
    if (pick) selectRole(pick);
  }

  useEffect(() => {
    load().catch((err) => setError(err.response?.data?.message || 'Failed to load roles'));
  }, []);

  function selectRole(role) {
    setSelected(role);
    setForm({ name: role.name, permissions: JSON.parse(JSON.stringify(role.permissions)) });
    setMessage('');
    setError('');
  }

  function newRole() {
    setSelected('new');
    setForm({ name: '', permissions: {} });
    setMessage('');
    setError('');
  }

  // Tick / untick one box
  function toggle(area, action) {
    const current = form.permissions[area] || [];
    const updated = current.includes(action)
      ? current.filter((a) => a !== action)
      : [...current, action];
    setForm({ ...form, permissions: { ...form.permissions, [area]: updated } });
  }

  function isChecked(area, action) {
    if (selected?.isAdmin) return true; // Admin has everything
    return (form.permissions[area] || []).includes(action);
  }

  async function save() {
    setMessage('');
    setError('');
    try {
      if (selected === 'new') {
        const res = await api.post(base, form);
        setMessage('Role created ✅');
        await load(res.data.data.id);
      } else {
        await api.put(`${base}/${selected.id}`, form);
        setMessage('Role saved ✅');
        await load(selected.id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save');
    }
  }

  async function remove() {
    if (!window.confirm(`Delete role "${selected.name}"?`)) return;
    setError('');
    try {
      await api.delete(`${base}/${selected.id}`);
      setMessage('Role deleted');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete');
    }
  }

  const isAdminRole = selected && selected !== 'new' && selected.isAdmin;
  const canSave = selected === 'new' ? can('roles', 'create') : can('roles', 'edit');

  return (
    <div>
      <div className="topbar">
        <h2>Roles & Permissions</h2>
        {can('roles', 'create') && <button onClick={newRole}>+ New role</button>}
      </div>

      <div className="roles-layout">
        {/* Left: list of roles */}
        <div className="card role-list">
          {roles.map((r) => (
            <div
              key={r.id}
              className={`role-item ${selected !== 'new' && selected?.id === r.id ? 'active' : ''}`}
              onClick={() => selectRole(r)}
            >
              {r.name} {r.isAdmin && <span className="badge active">full access</span>}
            </div>
          ))}
          {selected === 'new' && <div className="role-item active">New role…</div>}
        </div>

        {/* Right: name + permission grid */}
        {selected && (
          <div className="card role-editor">
            {message && <div className="success">{message}</div>}
            {error && <div className="error">{error}</div>}

            <label>Role name</label>
            <input
              value={form.name}
              disabled={isAdminRole}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Billing Staff"
            />

            {isAdminRole && <p className="muted small-text">The Admin role always has full access and cannot be changed.</p>}

            <table className="perm-table">
              <thead>
                <tr>
                  <th>Area</th>
                  {meta.actions.map((a) => <th key={a}>{a}</th>)}
                </tr>
              </thead>
              <tbody>
                {meta.areas.map((area) => (
                  <tr key={area}>
                    <td className="cap">{area}</td>
                    {meta.actions.map((action) => (
                      <td key={action} className="center">
                        <input
                          type="checkbox"
                          checked={isChecked(area, action)}
                          disabled={isAdminRole}
                          onChange={() => toggle(area, action)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {!isAdminRole && (
              <div className="actions">
                {canSave && <button onClick={save}>Save</button>}
                {selected !== 'new' && can('roles', 'delete') && (
                  <button className="danger" onClick={remove}>Delete</button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
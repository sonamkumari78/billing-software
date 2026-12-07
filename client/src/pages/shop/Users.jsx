import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';

const EMPTY = { name: '', email: '', password: '', roleId: '', branchId: '' };

export default function Users() {
  const { workspace, can, branches } = useShop();
  const base = `/w/${workspace.slug}`;

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const [u, r] = await Promise.all([api.get(`${base}/users`), api.get(`${base}/roles`)]);
    setUsers(u.data.data);
    setRoles(r.data.data);
  }

  useEffect(() => {
    load().catch((err) => setError(err.response?.data?.message || 'Failed to load users'));
  }, []);

  // Run an API call, show the message, reload the list
  async function run(fn, okText) {
    setMessage('');
    setError('');
    try {
      await fn();
      setMessage(okText);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    }
  }

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function addUser(e) {
    e.preventDefault();
    await run(() => api.post(`${base}/users`, form), 'User added ✅');
    setForm(EMPTY);
    setShowForm(false);
  }

  function changeRole(u, roleId) {
    run(() => api.put(`${base}/users/${u.memberId}`, { roleId }), `Role changed for ${u.name} ✅`);
  }

  function changeBranch(u, branchId) {
    run(() => api.put(`${base}/users/${u.memberId}`, { branchId }), `Branch changed for ${u.name} ✅`);
  }

  function toggleStatus(u) {
    const status = u.status === 'active' ? 'inactive' : 'active';
    run(() => api.put(`${base}/users/${u.memberId}`, { status }), `${u.name} is now ${status}`);
  }

  function removeUser(u) {
    if (!window.confirm(`Remove ${u.name} from ${workspace.name}?`)) return;
    run(() => api.delete(`${base}/users/${u.memberId}`), `${u.name} removed`);
  }

  const hasBranches = branches.length > 0;
  const chosenRole = roles.find((r) => String(r.id) === String(form.roleId));

  return (
    <div>
      <div className="topbar">
        <h2>Users</h2>
        {can('users', 'create') && (
          <button onClick={() => setShowForm(!showForm)}>{showForm ? 'Close' : '+ Add user'}</button>
        )}
      </div>

      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      {/* Add user form */}
      {showForm && (
        <form className="card form-card" onSubmit={addUser} style={{ marginBottom: 16 }}>
          <label>Name *</label>
          <input name="name" value={form.name} onChange={handleChange} required />

          <label>Email *</label>
          <input type="email" name="email" value={form.email} onChange={handleChange} required />

          <label>Password (min 8, for new accounts)</label>
          <input type="password" name="password" value={form.password} onChange={handleChange} />
          <p className="muted small-text">Leave empty if this email already has an account.</p>

          <label>Role *</label>
          <select name="roleId" value={form.roleId} onChange={handleChange} required>
            <option value="">-- choose role --</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>

          {hasBranches && !chosenRole?.isAdmin && (
            <>
              <label>Branch</label>
              <select name="branchId" value={form.branchId} onChange={handleChange}>
                <option value="">All branches</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
              <p className="muted small-text">The user will only see this branch's invoices and numbers.</p>
            </>
          )}

          <button type="submit">Add user</button>
        </form>
      )}

      {/* Users table */}
      <table>
        <thead>
          <tr>
            <th>Name</th><th>Email</th><th>Role</th>
            {hasBranches && <th>Branch</th>}
            <th>Status</th><th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.memberId}>
              <td>{u.name} {u.isMe && <span className="muted">(you)</span>}</td>
              <td>{u.email}</td>
              <td>
                {can('users', 'edit') && !u.isMe ? (
                  <select value={u.roleId} onChange={(e) => changeRole(u, e.target.value)}>
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                ) : (
                  u.roleName
                )}
              </td>
              {hasBranches && (
                <td>
                  {can('users', 'edit') && !u.isMe && !u.isAdmin ? (
                    <select value={u.branchId || ''} onChange={(e) => changeBranch(u, e.target.value)}>
                      <option value="">All branches</option>
                      {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                    </select>
                  ) : (
                    u.branchName
                  )}
                </td>
              )}
              <td><span className={`badge ${u.status === 'active' ? 'active' : 'suspended'}`}>{u.status}</span></td>
              <td>
                {!u.isMe && (
                  <div className="actions">
                    {can('users', 'edit') && (
                      <button className="small secondary" onClick={() => toggleStatus(u)}>
                        {u.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                    {can('users', 'delete') && (
                      <button className="small danger" onClick={() => removeUser(u)}>Remove</button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
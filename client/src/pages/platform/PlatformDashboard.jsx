import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, FileText, TrendingUp, Percent, Plus } from 'lucide-react';
import api from '../../api/axios';
import { inr } from '../../utils/format';

// 1,25,000 → "1.3L", 4,500 → "4.5k"
function compact(n) {
  if (n >= 10000000) return `${+(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `${+(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

// Round the top of the chart up to a clean number (1, 2, 5, 10 ...)
function niceMax(v) {
  if (v <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

// A smooth curve through the points (the chart line)
const W = 1000;
const H = 260;
function smoothPath(points) {
  if (points.length < 2) return '';
  const clamp = (y) => Math.min(H, Math.max(0, y));
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = clamp(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = clamp(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

// Company picture: its logo, or its first letter on its brand color
function Avatar({ name, color, logo }) {
  return (
    <div className="co-avatar" style={{ background: color || '#0d9488' }}>
      {logo ? (
        <img src={logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}

export default function PlatformDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [range, setRange] = useState(7); // 7 months or 12 months
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    api.get('/platform/stats')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Cannot load dashboard'));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!data) return <p className="muted">Loading...</p>;

  // ----- chart numbers -----
  const rows = data.monthly.slice(-range);
  const n = rows.length;
  const max = niceMax(Math.max(0, ...rows.map((m) => m.total)));
  const hasSales = rows.some((m) => m.total > 0);
  const points = rows.map((m, i) => ({ x: ((i + 0.5) / n) * W, y: H - (m.total / max) * H }));
  const line = smoothPath(points);
  const area = `${line} L ${points[n - 1].x} ${H} L ${points[0].x} ${H} Z`;

  const top = data.top;
  const topMax = Math.max(...top.map((t) => t.total), 1);

  return (
    <div>
      {/* ===== Title + buttons ===== */}
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>Sales, companies and recent activity · {data.users} users across all companies</p>
        </div>
        <div className="page-actions">
          <button className="secondary" onClick={() => navigate('/platform/workspaces')}>
            <Building2 size={16} /> Companies
          </button>
          <button onClick={() => navigate('/platform/workspaces/new')}>
            <Plus size={16} /> Create workspace
          </button>
        </div>
      </div>

      {/* ===== 4 numbers in one strip ===== */}
      <div className="kpi-strip">
        <div className="kpi">
          <div className="kpi-label"><span className="chip"><TrendingUp size={14} /></span> Sales this month</div>
          <div className="kpi-value">{inr(data.salesMonth)}</div>
          <div className="kpi-sub">
            {data.salesChange !== null && (
              <span className={`delta ${data.salesChange >= 0 ? 'up' : 'down'}`}>
                {data.salesChange >= 0 ? '▲' : '▼'} {Math.abs(data.salesChange)}%
              </span>
            )}
            {data.salesChange !== null ? 'vs last month' : `All time ${inr(data.salesAll)}`}
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-label"><span className="chip"><FileText size={14} /></span> Invoices issued</div>
          <div className="kpi-value">{data.invoicesMonth}</div>
          <div className="kpi-sub">this month · {data.invoices} all time</div>
        </div>

        <div className="kpi">
          <div className="kpi-label"><span className="chip"><Building2 size={14} /></span> Companies</div>
          <div className="kpi-value">{data.workspaces.total}</div>
          <div className="kpi-sub">{data.workspaces.active} active · {data.workspaces.suspended} suspended</div>
        </div>

        <div className="kpi">
          <div className="kpi-label"><span className="chip"><Percent size={14} /></span> Collection rate</div>
          <div className="kpi-value">{data.collectionRate === null ? '-' : `${data.collectionRate}%`}</div>
          <div className="kpi-sub">{inr(data.paidAll)} of {inr(data.salesAll)} collected</div>
        </div>
      </div>

      {/* ===== Chart ===== */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h3>Sales by month</h3>
            <p>Issued invoices of all companies together</p>
          </div>
          <div className="seg">
            <button className={range === 7 ? 'on' : ''} onClick={() => setRange(7)}>7 months</button>
            <button className={range === 12 ? 'on' : ''} onClick={() => setRange(12)}>1 year</button>
          </div>
        </div>

        <div className="panel-body">
          {!hasSales ? (
            <p className="empty">No sales in this period</p>
          ) : showTable ? (
            <table>
              <thead>
                <tr><th>Month</th><th className="right">Invoices</th><th className="right">Sales</th></tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.title}>
                    <td>{m.title}</td>
                    <td className="right">{m.invoices}</td>
                    <td className="right">{inr(m.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <>
              <div className="combo">
                <div className="combo-grid">
                  <span><b>{compact(max)}</b></span>
                  <span><b>{compact(max / 2)}</b></span>
                  <span><b>0</b></span>
                </div>

                <div className="combo-cols">
                  {rows.map((m, i) => {
                    const pct = (m.total / max) * 100;
                    return (
                      <div key={m.title} className={`combo-col ${i === n - 1 ? 'last' : ''}`}>
                        <div className="combo-tip" style={{ bottom: `calc(${Math.min(pct, 78)}% + 16px)` }}>
                          {m.title}
                          <b>{inr(m.total)}</b>
                          {m.invoices} invoice(s)
                        </div>
                        <div className="combo-bar" style={{ height: `${pct}%` }} />
                        <div className="combo-pt" style={{ bottom: `${pct}%` }} />
                      </div>
                    );
                  })}
                </div>

                <svg className="combo-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="comboFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" className="combo-stop-a" />
                      <stop offset="100%" className="combo-stop-b" />
                    </linearGradient>
                  </defs>
                  <path d={area} fill="url(#comboFill)" />
                  <path d={line} className="combo-line" />
                </svg>
              </div>
              <div className="combo-x">
                {rows.map((m) => <span key={m.title}>{m.label}</span>)}
              </div>
            </>
          )}
        </div>

        <div className="panel-foot">
          <span className="legend-dot">Sales per month</span>
          <button className="link-btn" onClick={() => setShowTable(!showTable)}>
            {showTable ? 'View as chart' : 'View as table'}
          </button>
        </div>
      </div>

      {/* ===== Two lists ===== */}
      <div className="cols-2">
        <div className="panel">
          <div className="panel-head">
            <div><h3>Newest companies</h3><p>Last 5 created</p></div>
          </div>
          {data.recent.length === 0 ? (
            <p className="empty">No companies yet</p>
          ) : (
            <table>
              <thead>
                <tr><th>Company</th><th>Users</th><th>Status</th><th>Created</th></tr>
              </thead>
              <tbody>
                {data.recent.map((w) => (
                  <tr key={w.id} className="clickable-row" onClick={() => navigate('/platform/workspaces')}>
                    <td>
                      <div className="co-cell">
                        <Avatar name={w.name} color={w.brandColor} logo={w.logoUrl} />
                        <div>
                          <div className="co-name">{w.name}</div>
                          <div className="co-sub">/{w.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td>{w.memberCount}</td>
                    <td><span className={`badge dot-badge ${w.status}`}>{w.status}</span></td>
                    <td>{new Date(w.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <div className="panel-head">
            <div><h3>Top companies by sales</h3><p>All time</p></div>
          </div>
          {top.length === 0 ? (
            <p className="empty">No invoices issued yet</p>
          ) : (
            <table>
              <thead>
                <tr><th>Company</th><th className="right">Invoices</th><th className="right">Total sales</th></tr>
              </thead>
              <tbody>
                {top.map((t) => (
                  <tr key={t.workspaceId}>
                    <td>
                      <div className="co-cell">
                        <Avatar name={t.name} color={t.brandColor} logo={t.logoUrl} />
                        <div style={{ flex: 1 }}>
                          <div className="co-name">{t.name}</div>
                          <div className="share"><i style={{ width: `${(t.total / topMax) * 100}%` }} /></div>
                        </div>
                      </div>
                    </td>
                    <td className="right">{t.invoices}</td>
                    <td className="right"><b>{inr(t.total)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
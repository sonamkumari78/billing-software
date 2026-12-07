import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Printer, Pencil, Send, Trash2, Download, Check, X, FileText } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr, formatDate, amountInWords } from '../../utils/format';
import { downloadElementAsPdf } from '../../utils/pdf';

export default function QuotationView() {
  const { slug, id } = useParams();
  const navigate = useNavigate();
  const { can } = useShop();

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const sheetRef = useRef(null);

  async function load() {
    try {
      const res = await api.get(`/w/${slug}/quotations/${id}`);
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load quotation');
    }
  }

  useEffect(() => { load(); }, [slug, id]);

  async function setStatus(status) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await api.post(`/w/${slug}/quotations/${id}/status`, { status });
      setMessage(res.data.message);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function convert() {
    if (!window.confirm('Convert this quotation to an invoice? A draft invoice will be created.')) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post(`/w/${slug}/quotations/${id}/convert`);
      navigate(`/w/${slug}/invoices/${res.data.invoiceId}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot convert');
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this quotation?')) return;
    setBusy(true);
    try {
      await api.delete(`/w/${slug}/quotations/${id}`);
      navigate(`/w/${slug}/quotations`);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot delete');
      setBusy(false);
    }
  }

  if (!data) return <p className="muted">{error || 'Loading...'}</p>;

  const { quotation: q, branch, template, business: biz, placeOfSupplyName } = data;
  const tpl = template || {};
  const layout = tpl.layout || 'classic';
  const showHsn = tpl.showHsn !== false;
  const open = ['draft', 'sent'].includes(q.status);
  const bizAddress = [biz?.address, biz?.city, biz?.stateName, biz?.pincode].filter(Boolean).join(', ');
  const branchAddress = branch ? [branch.address, branch.city, branch.stateName].filter(Boolean).join(', ') : '';

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      await downloadElementAsPdf(sheetRef.current, `${q.number}.pdf`);
    } catch (err) {
      setError('Could not create the PDF. Use Print instead.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div>
      <div className="topbar no-print">
        <Link to={`/w/${slug}/quotations`} className="link back-link"><ArrowLeft size={16} /> Back to quotations</Link>
        <div>
          {open && can('invoices', 'edit') && (
            <button className="secondary" onClick={() => navigate(`/w/${slug}/quotations/${id}/edit`)}><Pencil size={16} /> Edit</button>
          )}
          {q.status === 'draft' && can('invoices', 'edit') && (
            <button className="secondary" disabled={busy} onClick={() => setStatus('sent')}><Send size={16} /> Mark as sent</button>
          )}
          {open && can('invoices', 'edit') && (
            <>
              <button className="secondary" disabled={busy} onClick={() => setStatus('accepted')}><Check size={16} /> Accepted</button>
              <button className="secondary" disabled={busy} onClick={() => setStatus('rejected')}><X size={16} /> Rejected</button>
            </>
          )}
          {['draft', 'sent', 'accepted'].includes(q.status) && can('invoices', 'create') && (
            <button disabled={busy} onClick={convert}><FileText size={16} /> Convert to invoice</button>
          )}
          {q.status !== 'converted' && can('invoices', 'delete') && (
            <button className="danger" disabled={busy} onClick={remove}><Trash2 size={16} /> Delete</button>
          )}
          <button disabled={pdfBusy} onClick={downloadPdf}>
            <Download size={16} /> {pdfBusy ? 'Preparing...' : 'Download PDF'}
          </button>
          <button className="secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
        </div>
      </div>

      {error && <div className="error no-print" style={{ marginBottom: 16 }}>{error}</div>}
      {message && <div className="success no-print" style={{ marginBottom: 16 }}>{message}</div>}
      {q.status === 'converted' && q.invoiceId && (
        <div className="success no-print" style={{ marginBottom: 16 }}>
          This quotation was converted to an invoice.{' '}
          <Link to={`/w/${slug}/invoices/${q.invoiceId}`} className="link">View the invoice</Link>
        </div>
      )}

      <div ref={sheetRef} className={`invoice-sheet tpl-${layout}`}>
        {tpl.headerImage && <img src={tpl.headerImage} alt="" className="inv-banner" />}

        <div className="inv-head">
          <div>
            <h2 className="inv-biz">{biz?.legalName}</h2>
            {tpl.headerNote && <div className="small-text">{tpl.headerNote}</div>}
            {bizAddress && <div className="muted">{bizAddress}</div>}
            {biz?.gstin && <div><b>GSTIN:</b> {biz.gstin}</div>}
            {(biz?.phone || biz?.email) && (
              <div className="muted small-text">{[biz.phone, biz.email].filter(Boolean).join(' · ')}</div>
            )}
            {branch && (
              <div style={{ marginTop: 8 }}>
                <b>Branch:</b> {branch.name} ({branch.code})
                {branchAddress && <div className="muted small-text">{branchAddress}</div>}
                {branch.phone && <div className="muted small-text">{branch.phone}</div>}
              </div>
            )}
          </div>
          <div className="inv-title">
            <h1>QUOTATION</h1>
            <div><b>Quotation #:</b> {q.number}</div>
            <div><b>Date:</b> {formatDate(q.quotationDate)}</div>
            {q.validUntil && <div><b>Valid until:</b> {formatDate(q.validUntil)}</div>}
            <span className={`badge ${q.status} no-print`} style={{ marginTop: 8 }}>{q.status}</span>
          </div>
        </div>

        <div className="inv-parties">
          <div>
            <div className="inv-label">Quotation for</div>
            <b>{q.customerName}</b>
            {q.customerAddress && <div>{q.customerAddress}</div>}
            {q.customerGstin && <div>GSTIN: {q.customerGstin}</div>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="inv-label">Place of supply</div>
            <div>{q.placeOfSupply} - {placeOfSupplyName}</div>
            <div className="muted small-text">{q.isInterState ? 'Inter-state supply (IGST)' : 'Intra-state supply (CGST + SGST)'}</div>
          </div>
        </div>

        <table className="inv-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              {showHsn && <th>HSN/SAC</th>}
              <th className="right">Qty</th>
              <th className="right">Rate</th>
              <th className="right">Taxable</th>
              {q.isInterState ? (
                <th className="right">IGST</th>
              ) : (
                <>
                  <th className="right">CGST</th>
                  <th className="right">SGST</th>
                </>
              )}
              <th className="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {q.lines.map((l, i) => (
              <tr key={l.id}>
                <td>{i + 1}</td>
                <td>{l.description}</td>
                {showHsn && <td>{l.hsnCode || '-'}</td>}
                <td className="right">{Number(l.quantity)} {l.unit}</td>
                <td className="right">{inr(l.rate)}</td>
                <td className="right">{inr(l.taxableAmount)}</td>
                {q.isInterState ? (
                  <td className="right">{inr(l.igst)}<div className="muted small-text">{Number(l.taxRate)}%</div></td>
                ) : (
                  <>
                    <td className="right">{inr(l.cgst)}<div className="muted small-text">{Number(l.taxRate) / 2}%</div></td>
                    <td className="right">{inr(l.sgst)}<div className="muted small-text">{Number(l.taxRate) / 2}%</div></td>
                  </>
                )}
                <td className="right"><b>{inr(l.lineTotal)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="inv-foot">
          <div className="inv-words">
            <div className="inv-label">Amount in words</div>
            <b>{amountInWords(q.grandTotal)}</b>
            {q.notes && (
              <>
                <div className="inv-label" style={{ marginTop: 16 }}>Notes</div>
                <div style={{ whiteSpace: 'pre-line' }}>{q.notes}</div>
              </>
            )}
            {biz?.invoiceTerms && (
              <>
                <div className="inv-label" style={{ marginTop: 16 }}>Terms &amp; conditions</div>
                <div className="small-text" style={{ whiteSpace: 'pre-line' }}>{biz.invoiceTerms}</div>
              </>
            )}
          </div>

          <div className="inv-totals">
            <div className="totals-row"><span>Taxable amount</span><span>{inr(q.subtotal)}</span></div>
            {q.isInterState ? (
              <div className="totals-row"><span>IGST</span><span>{inr(q.igstTotal)}</span></div>
            ) : (
              <>
                <div className="totals-row"><span>CGST</span><span>{inr(q.cgstTotal)}</span></div>
                <div className="totals-row"><span>SGST</span><span>{inr(q.sgstTotal)}</span></div>
              </>
            )}
            <div className="totals-row"><span>Round off</span><span>{inr(q.roundOff)}</span></div>
            <div className="totals-row grand"><span>Total</span><span>{inr(q.grandTotal)}</span></div>
          </div>
        </div>

        <div className="inv-sign">
          <div>For <b>{biz?.legalName}</b></div>
          {tpl.signatureImage && <img src={tpl.signatureImage} alt="" className="inv-sign-img" />}
          <div className="sign-line">{tpl.signatureLabel || 'Authorised signatory'}</div>
        </div>

        {tpl.footerNote && <div className="inv-footnote">{tpl.footerNote}</div>}
        {tpl.footerImage && <img src={tpl.footerImage} alt="" className="inv-banner" style={{ marginTop: 16 }} />}
      </div>
    </div>
  );
}
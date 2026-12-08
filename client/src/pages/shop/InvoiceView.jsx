import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Printer, Pencil, Send, Ban, Trash2, Wallet, Download, FileMinus, Mail } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import PaymentModal from '../../components/PaymentModal';
import { inr, formatDate, invoiceStatus, amountInWords, modeLabel } from '../../utils/format';
import { downloadElementAsPdf } from '../../utils/pdf';

const CONFIRM = {
  issue: 'Issue this invoice? It will get a number and can no longer be edited.',
  delete: 'Delete this draft?',
};

export default function InvoiceView() {
  const { slug, id } = useParams();
  const navigate = useNavigate();
  const { can } = useShop();

  const [data, setData] = useState(null); // { invoice, payments, creditNotes, branch, template, business, placeOfSupplyName }
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const sheetRef = useRef(null);

  async function load() {
    try {
      const res = await api.get(`/w/${slug}/invoices/${id}`);
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load invoice');
    }
  }

  useEffect(() => { load(); }, [slug, id]);

  async function action(kind) {
    // Cancelling needs a reason (it is saved in the audit log)
    let reason = '';
    if (kind === 'cancel') {
      const typed = window.prompt('Why are you cancelling this invoice? (required, this cannot be undone)');
      if (typed === null) return; // pressed Cancel
      reason = typed.trim();
      if (reason.length < 3) {
        setMessage('');
        setError('Please write the reason for cancelling (at least 3 letters).');
        return;
      }
    } else if (!window.confirm(CONFIRM[kind])) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (kind === 'delete') {
        await api.delete(`/w/${slug}/invoices/${id}`);
        navigate(`/w/${slug}/invoices`);
        return;
      }
      const res = await api.post(`/w/${slug}/invoices/${id}/${kind}`, kind === 'cancel' ? { reason } : {}); // issue or cancel
      setMessage(res.data.message);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  // Email the invoice to the customer (the customer's email is used)
  async function emailInvoice() {
    const to = window.prompt("Send this invoice to which email?\nLeave it empty to use the customer's own email.", '');
    if (to === null) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await api.post(`/w/${slug}/invoices/${id}/email`, { to: to.trim() });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send the email');
    } finally {
      setBusy(false);
    }
  }

  async function deletePayment(p) {
    if (!window.confirm(`Delete payment ${p.number} of ${inr(p.amount)}?`)) return;
    setError('');
    setMessage('');
    try {
      const res = await api.delete(`/w/${slug}/payments/${p.id}`);
      setMessage(res.data.message);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot delete payment');
    }
  }

  function onPaymentSaved(msg) {
    setShowPay(false);
    setError('');
    setMessage(`${msg} ✅`);
    load();
  }

  if (!data) return <p className="muted">{error || 'Loading...'}</p>;

  const { invoice: inv, payments = [], creditNotes = [], branch, template, business: biz, placeOfSupplyName } = data;
  const tpl = template || {};
  const layout = tpl.layout || 'classic';
  const showHsn = tpl.showHsn !== false;
  const status = invoiceStatus(inv);
  const paid = Number(inv.amountPaid);
  const credit = creditNotes.reduce((sum, c) => sum + Number(c.grandTotal), 0);
  const net = Number(inv.grandTotal) - credit;
  const balance = net - paid;   // negative = money to give back to the customer
  const bizAddress = [biz?.address, biz?.city, biz?.stateName, biz?.pincode].filter(Boolean).join(', ');
  const branchAddress = branch ? [branch.address, branch.city, branch.stateName].filter(Boolean).join(', ') : '';
  const canPay = ['issued', 'partially_paid'].includes(inv.status) && can('payments', 'create') && balance > 0.005;
  const canCredit = ['issued', 'partially_paid', 'paid'].includes(inv.status) && can('invoices', 'create') && credit < Number(inv.grandTotal);

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      await downloadElementAsPdf(sheetRef.current, `${inv.number || 'draft-invoice'}.pdf`);
    } catch (err) {
      setError('Could not create the PDF. Use Print instead.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div>
      {/* Buttons — hidden when printing */}
      <div className="topbar no-print">
        <Link to={`/w/${slug}/invoices`} className="link back-link"><ArrowLeft size={16} /> Back to invoices</Link>
        <div>
          {inv.status === 'draft' && can('invoices', 'edit') && (
            <button className="secondary" onClick={() => navigate(`/w/${slug}/invoices/${id}/edit`)}><Pencil size={16} /> Edit</button>
          )}
          {inv.status === 'draft' && can('invoices', 'create') && (
            <button disabled={busy} onClick={() => action('issue')}><Send size={16} /> Issue</button>
          )}
          {inv.status === 'draft' && can('invoices', 'delete') && (
            <button className="danger" disabled={busy} onClick={() => action('delete')}><Trash2 size={16} /> Delete</button>
          )}
          {inv.status === 'issued' && paid === 0 && credit === 0 && can('invoices', 'delete') && (
            <button className="secondary" disabled={busy} onClick={() => action('cancel')}><Ban size={16} /> Cancel invoice</button>
          )}
          {canPay && (
            <button onClick={() => setShowPay(true)}><Wallet size={16} /> Record payment</button>
          )}
          {canCredit && (
            <button className="secondary" onClick={() => navigate(`/w/${slug}/invoices/${id}/credit-note`)}>
              <FileMinus size={16} /> Credit note
            </button>
          )}
          <button disabled={pdfBusy} onClick={downloadPdf}>
            <Download size={16} /> {pdfBusy ? 'Preparing...' : 'Download PDF'}
          </button>
          {['issued', 'partially_paid', 'paid'].includes(inv.status) && (
            <button className="secondary" disabled={busy} onClick={emailInvoice}><Mail size={16} /> Email</button>
          )}
          <button className="secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
        </div>
      </div>

      {error && <div className="error no-print" style={{ marginBottom: 16 }}>{error}</div>}
      {message && <div className="success no-print" style={{ marginBottom: 16 }}>{message}</div>}
      {inv.status === 'cancelled' && data.cancelReason && (
        <div className="error no-print" style={{ marginBottom: 16 }}><b>Cancelled.</b> Reason: {data.cancelReason}</div>
      )}

      {/* ===== The invoice paper (look comes from the company's template) ===== */}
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

            {/* Branch that issued this invoice */}
            {branch && (
              <div style={{ marginTop: 8 }}>
                <b>Branch:</b> {branch.name} ({branch.code})
                {branchAddress && <div className="muted small-text">{branchAddress}</div>}
                {branch.phone && <div className="muted small-text">{branch.phone}</div>}
                {branch.gstin && <div><b>Branch GSTIN:</b> {branch.gstin}</div>}
              </div>
            )}
          </div>
          <div className="inv-title">
            <h1>{inv.status === 'draft' ? 'DRAFT' : 'TAX INVOICE'}</h1>
            <div><b>Invoice #:</b> {inv.number || '—'}</div>
            <div><b>Date:</b> {formatDate(inv.invoiceDate)}</div>
            {inv.dueDate && <div><b>Due date:</b> {formatDate(inv.dueDate)}</div>}
            <span className={`badge ${status.key} no-print`} style={{ marginTop: 8 }}>{status.label}</span>
          </div>
        </div>

        <div className="inv-parties">
          <div>
            <div className="inv-label">Bill to</div>
            <b>{inv.customerName}</b>
            {inv.customerAddress && <div>{inv.customerAddress}</div>}
            {inv.customerGstin && <div>GSTIN: {inv.customerGstin}</div>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="inv-label">Place of supply</div>
            <div>{inv.placeOfSupply} - {placeOfSupplyName}</div>
            <div className="muted small-text">{inv.isInterState ? 'Inter-state supply (IGST)' : 'Intra-state supply (CGST + SGST)'}</div>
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
              {inv.isInterState ? (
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
            {inv.lines.map((l, i) => (
              <tr key={l.id}>
                <td>{i + 1}</td>
                <td>{l.description}</td>
                {showHsn && <td>{l.hsnCode || '-'}</td>}
                <td className="right">{Number(l.quantity)} {l.unit}</td>
                <td className="right">{inr(l.rate)}{Number(l.discountPercent) > 0 && <div className="muted small-text">{Number(l.discountPercent)}% off</div>}</td>
                <td className="right">{inr(l.taxableAmount)}</td>
                {inv.isInterState ? (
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
            <b>{amountInWords(inv.grandTotal)}</b>
            {inv.notes && (
              <>
                <div className="inv-label" style={{ marginTop: 16 }}>Notes</div>
                <div style={{ whiteSpace: 'pre-line' }}>{inv.notes}</div>
              </>
            )}
            {tpl.bankDetails && (
              <>
                <div className="inv-label" style={{ marginTop: 16 }}>Bank details</div>
                <div className="small-text" style={{ whiteSpace: 'pre-line' }}>{tpl.bankDetails}</div>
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
            <div className="totals-row"><span>Taxable amount</span><span>{inr(inv.subtotal)}</span></div>
            {inv.isInterState ? (
              <div className="totals-row"><span>IGST</span><span>{inr(inv.igstTotal)}</span></div>
            ) : (
              <>
                <div className="totals-row"><span>CGST</span><span>{inr(inv.cgstTotal)}</span></div>
                <div className="totals-row"><span>SGST</span><span>{inr(inv.sgstTotal)}</span></div>
              </>
            )}
            <div className="totals-row"><span>Round off</span><span>{inr(inv.roundOff)}</span></div>
            <div className="totals-row grand"><span>Total</span><span>{inr(inv.grandTotal)}</span></div>
            {credit > 0 && (
              <>
                <div className="totals-row"><span>Credit notes</span><span>-{inr(credit)}</span></div>
                <div className="totals-row"><span>Net amount</span><span>{inr(net)}</span></div>
              </>
            )}
            {(paid > 0 || credit > 0) && (
              <>
                {paid > 0 && <div className="totals-row"><span>Paid</span><span>{inr(paid)}</span></div>}
                {balance >= 0 ? (
                  <div className="totals-row"><b>Balance due</b><b>{inr(balance)}</b></div>
                ) : (
                  <div className="totals-row"><b>Refund due to customer</b><b>{inr(-balance)}</b></div>
                )}
              </>
            )}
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

      {/* ===== Payments received (not printed) ===== */}
      {inv.status !== 'draft' && (
        <div className="card no-print" style={{ marginTop: 20, maxWidth: 960 }}>
          <h3>Payments received</h3>
          {payments.length === 0 ? (
            <p className="muted">No payments yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Date</th>
                  <th>Mode</th>
                  <th>Reference</th>
                  <th className="right">Amount</th>
                  {can('payments', 'delete') && <th></th>}
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.number}</b></td>
                    <td>{formatDate(p.paymentDate)}</td>
                    <td>{modeLabel(p.mode)}</td>
                    <td>{p.reference || '-'}</td>
                    <td className="right">{inr(p.amount)}</td>
                    {can('payments', 'delete') && (
                      <td>
                        <button className="small danger" onClick={() => deletePayment(p)} title="Delete payment">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ===== Credit notes (not printed) ===== */}
      {creditNotes.length > 0 && (
        <div className="card no-print" style={{ marginTop: 20, maxWidth: 960 }}>
          <h3>Credit notes</h3>
          <table>
            <thead>
              <tr>
                <th>Credit note #</th>
                <th>Date</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {creditNotes.map((c) => (
                <tr key={c.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/credit-notes/${c.id}`)}>
                  <td><b>{c.number}</b></td>
                  <td>{formatDate(c.noteDate)}</td>
                  <td className="right">{inr(c.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showPay && (
        <PaymentModal slug={slug} invoice={inv} credit={credit} onClose={() => setShowPay(false)} onSaved={onPaymentSaved} />
      )}
    </div>
  );
}
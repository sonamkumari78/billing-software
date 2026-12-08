import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Printer, Download } from 'lucide-react';
import api from '../../api/axios';
import { applyTheme, resetTheme } from '../../utils/theme';
import { inr, formatDate, invoiceStatus, amountInWords, modeLabel } from '../../utils/format';
import { downloadElementAsPdf } from '../../utils/pdf';

export default function PortalInvoice() {
  const { slug, id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const sheetRef = useRef(null);

  useEffect(() => {
    api.get(`/portal/${slug}/invoices/${id}`)
      .then((res) => {
        setData(res.data.data);
        applyTheme(res.data.workspace.theme);
      })
      .catch((err) => setError(err.response?.data?.message || 'Cannot load invoice'));
    return () => resetTheme();
  }, [slug, id]);

  if (!data) return <div className="portal-wrap"><p className="muted">{error || 'Loading...'}</p></div>;

  const { invoice: inv, payments = [], branch, template, business: biz, placeOfSupplyName } = data;
  const tpl = template || {};
  const layout = tpl.layout || 'classic';
  const showHsn = tpl.showHsn !== false;
  const status = invoiceStatus(inv);
  const paid = Number(inv.amountPaid);
  const balance = Number(inv.grandTotal) - paid;
  const bizAddress = [biz?.address, biz?.city, biz?.stateName, biz?.pincode].filter(Boolean).join(', ');
  const branchAddress = branch ? [branch.address, branch.city, branch.stateName].filter(Boolean).join(', ') : '';

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      await downloadElementAsPdf(sheetRef.current, `${inv.number || 'invoice'}.pdf`);
    } catch (err) {
      setError('Could not create the PDF. Use Print instead.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="portal-wrap">
      <div className="topbar no-print">
        <Link to={`/portal/${slug}`} className="link back-link"><ArrowLeft size={16} /> Back to my invoices</Link>
        <div>
          <button disabled={pdfBusy} onClick={downloadPdf}>
            <Download size={16} /> {pdfBusy ? 'Preparing...' : 'Download PDF'}
          </button>
          <button className="secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
        </div>
      </div>

      {error && <div className="error no-print" style={{ marginBottom: 16 }}>{error}</div>}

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
            <h1>TAX INVOICE</h1>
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
            {paid > 0 && (
              <>
                <div className="totals-row"><span>Paid</span><span>{inr(paid)}</span></div>
                <div className="totals-row"><b>Balance due</b><b>{inr(balance)}</b></div>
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

      {payments.length > 0 && (
        <div className="card no-print" style={{ marginTop: 20, maxWidth: 960 }}>
          <h3>Payments received</h3>
          <table>
            <thead>
              <tr>
                <th>Receipt #</th>
                <th>Date</th>
                <th>Mode</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.number}</b></td>
                  <td>{formatDate(p.paymentDate)}</td>
                  <td>{modeLabel(p.mode)}</td>
                  <td className="right">{inr(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
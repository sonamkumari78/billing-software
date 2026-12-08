const { Invoice, InvoiceItem, Customer, BusinessProfile, CreditNote } = require('../models');
const { sendMail } = require('../services/mailer');
const { logAudit } = require('../utils/audit');
const { clean } = require('../utils/validate');

// Stops text from breaking the email HTML
function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function money(n) {
  return `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ---------- POST /w/:slug/invoices/:id/email   body: { to? } ----------
// Sends the invoice details to the customer's email (or to the address typed in "to").
async function emailInvoice(req, res) {
  const where = { id: req.params.id, workspaceId: req.workspace.id };
  if (req.member.branchId) where.branchId = req.member.branchId;

  const invoice = await Invoice.findOne({
    where,
    include: [{ model: InvoiceItem, as: 'lines' }],
    order: [[{ model: InvoiceItem, as: 'lines' }, 'id', 'ASC']],
  });
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
  if (invoice.status === 'draft') {
    return res.status(400).json({ success: false, message: 'Issue the invoice first. A draft cannot be emailed.' });
  }
  if (invoice.status === 'cancelled') {
    return res.status(400).json({ success: false, message: 'A cancelled invoice cannot be emailed.' });
  }

  // Where to send it
  const customer = await Customer.findOne({ where: { id: invoice.customerId, workspaceId: req.workspace.id } });
  const to = clean((req.body || {}).to) || (customer ? customer.email : '');
  if (!to || !/^\S+@\S+\.\S+$/.test(to)) {
    return res.status(400).json({ success: false, message: 'This customer has no valid email. Add an email to the customer first.' });
  }

  const profile = await BusinessProfile.findOne({ where: { workspaceId: req.workspace.id } });
  const business = (profile && profile.legalName) || req.workspace.name;

  // Balance = total - credit notes - paid
  const notes = await CreditNote.findAll({ where: { invoiceId: invoice.id }, attributes: ['grandTotal'], raw: true });
  const credit = notes.reduce((s, n) => s + Number(n.grandTotal), 0);
  const balance = Math.max(0, Number(invoice.grandTotal) - credit - Number(invoice.amountPaid));

  const rows = invoice.lines.map((l) => `
    <tr>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb">${esc(l.description)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right">${esc(Number(l.quantity))} ${esc(l.unit || '')}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right">${money(l.rate)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right">${money(l.lineTotal)}</td>
    </tr>`).join('');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#111827">
      <h2 style="margin-bottom:4px">${esc(business)}</h2>
      <p style="margin-top:0;color:#6b7280">Invoice ${esc(invoice.number)}</p>
      <p>Hello ${esc(invoice.customerName)},<br/>Here are the details of your invoice.</p>
      <p><b>Date:</b> ${esc(invoice.invoiceDate)}${invoice.dueDate ? ` &nbsp; <b>Due date:</b> ${esc(invoice.dueDate)}` : ''}</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        <thead><tr style="background:#f3f4f6">
          <th style="padding:6px 8px;text-align:left">Item</th>
          <th style="padding:6px 8px;text-align:right">Qty</th>
          <th style="padding:6px 8px;text-align:right">Rate</th>
          <th style="padding:6px 8px;text-align:right">Amount</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="text-align:right;margin-bottom:2px">GST: <b>${money(invoice.taxTotal)}</b></p>
      <p style="text-align:right;margin:2px 0;font-size:18px">Total: <b>${money(invoice.grandTotal)}</b></p>
      <p style="text-align:right;margin:2px 0">Balance due: <b>${money(balance)}</b></p>
      ${invoice.notes ? `<p style="color:#6b7280">${esc(invoice.notes)}</p>` : ''}
      <p style="color:#6b7280;font-size:12px">Thank you for your business.</p>
    </div>`;

  const text = `${business} - Invoice ${invoice.number}\nDate: ${invoice.invoiceDate}\nTotal: ${money(invoice.grandTotal)}\nBalance due: ${money(balance)}`;

  try {
    await sendMail({ to, subject: `Invoice ${invoice.number} from ${business}`, text, html });
  } catch (err) {
    console.error('Invoice email failed:', err.message);
    return res.status(500).json({ success: false, message: 'Could not send the email. Please try again later.' });
  }

  await logAudit(req, 'invoice.emailed', 'invoice', invoice.id, invoice.number, `Sent to ${to}`);
  res.json({ success: true, message: `Invoice ${invoice.number} was emailed to ${to}` });
}

module.exports = { emailInvoice };

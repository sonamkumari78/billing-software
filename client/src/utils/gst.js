export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// Same calculation as the server (server is the final judge)
export function calculateInvoice(lines, isInterState) {
  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const result = lines.map((line) => {
    // Discount % is taken off the price before GST is added
    const discount = Math.min(100, Math.max(0, Number(line.discountPercent) || 0));
    const gross = line.quantity * line.rate;
    const taxableAmount = round2(gross - (gross * discount) / 100);
    const tax = round2((taxableAmount * line.taxRate) / 100);
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if (isInterState) {
      igst = tax;
    } else {
      cgst = round2(tax / 2);
      sgst = round2(tax - cgst);
    }
    subtotal += taxableAmount;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;
    return { ...line, taxableAmount, cgst, sgst, igst, lineTotal: round2(taxableAmount + tax) };
  });

  subtotal = round2(subtotal);
  cgstTotal = round2(cgstTotal);
  sgstTotal = round2(sgstTotal);
  igstTotal = round2(igstTotal);
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
  const exact = round2(subtotal + taxTotal);
  const grandTotal = Math.round(exact);
  const roundOff = round2(grandTotal - exact);

  return { lines: result, totals: { subtotal, cgstTotal, sgstTotal, igstTotal, taxTotal, roundOff, grandTotal } };
}
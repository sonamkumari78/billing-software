// Downloads a table as a .csv file (opens in Excel / Google Sheets).
//   downloadCsv('sales.csv', ['Name', 'Amount'], [['Ravi', 100], ['Purvi', 250]])
function cell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  // Wrap in quotes when the text has a comma, a quote or a new line
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadCsv(filename, headers, rows) {
  const lines = [headers, ...rows].map((row) => row.map(cell).join(','));
  // The BOM at the start makes Excel read ₹ and other letters correctly
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';

// Takes a picture of the invoice paper and saves it as an A4 PDF (more pages if it is long)
export async function downloadElementAsPdf(element, filename) {
  const canvas = await html2canvas(element, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
  const image = canvas.toDataURL('image/jpeg', 0.95);

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;

  const imgWidth = pageWidth - margin * 2;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  const usable = pageHeight - margin * 2;

  // First page
  pdf.addImage(image, 'JPEG', margin, margin, imgWidth, imgHeight);

  // Long invoice: same picture, moved up on each new page
  let shown = usable;
  while (shown < imgHeight) {
    pdf.addPage();
    pdf.addImage(image, 'JPEG', margin, margin - shown, imgWidth, imgHeight);
    shown += usable;
  }

  pdf.save(filename);
}
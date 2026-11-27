import { jsPDF } from 'jspdf';
import type { BillingDocument } from '../types/pionyx';
import { BILLING_DOC_LABELS } from './billing';

function formatPiAscii(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })} Pi`;
}

/**
 * Generates and downloads an automatic, uniquely numbered PDF Bill / Invoice / Receipt
 * strictly formatted in Pi with itemized labour, material, tax, 2% seller fee, and verification proof.
 */
export function downloadBillingDocumentPdf(docRecord: BillingDocument): void {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // Brand Header Band
  pdf.setFillColor(18, 12, 34);
  pdf.rect(0, 0, pageWidth, 38, 'F');

  // Pi-Gold Accent Strip
  pdf.setFillColor(232, 177, 67);
  pdf.rect(0, 38, pageWidth, 1.5, 'F');

  // Brand Title
  pdf.setTextColor(246, 202, 101);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text('PIONYX', margin, 17);

  pdf.setTextColor(229, 224, 245);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text('Smart Pioneer Exchange  |  Official Pi Network Marketplace', margin, 24);
  pdf.text('Currency: Pi (Testnet Dev Environment)  |  No Hidden Fees', margin, 30);

  // Document Type Badge (Right side)
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  const labelText = BILLING_DOC_LABELS[docRecord.type].toUpperCase();
  pdf.text(labelText, pageWidth - margin, 17, { align: 'right' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(246, 202, 101);
  pdf.text(`Doc No: ${docRecord.documentNumber}`, pageWidth - margin, 24, { align: 'right' });
  pdf.setTextColor(210, 202, 230);
  pdf.text(`Order ID: ${docRecord.orderId}`, pageWidth - margin, 30, { align: 'right' });

  let y = 48;

  // Test Data Watermark Banner if Demo
  if (docRecord.isDemo) {
    pdf.setFillColor(254, 243, 199);
    pdf.setDrawColor(217, 119, 6);
    pdf.roundedRect(margin, y, contentWidth, 10, 2, 2, 'FD');
    pdf.setTextColor(146, 64, 14);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.text(
      'TEST DATA SAMPLE / PI TESTNET PREVIEW — NOT A LIVE COMMERCIAL TAX RECEIPT',
      pageWidth / 2,
      y + 6.3,
      { align: 'center' }
    );
    y += 15;
  }

  // Metadata Two-Column Box
  pdf.setFillColor(248, 247, 252);
  pdf.setDrawColor(224, 218, 240);
  pdf.roundedRect(margin, y, contentWidth, 30, 2, 2, 'FD');

  pdf.setTextColor(88, 76, 120);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text('BUYER (NEED)', margin + 4, y + 7);
  pdf.text('SELLER (OFFER)', margin + contentWidth / 2 + 4, y + 7);

  pdf.setTextColor(24, 18, 43);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text(`@${docRecord.buyerUsername}`, margin + 4, y + 14);
  pdf.text(`@${docRecord.sellerUsername}`, margin + contentWidth / 2 + 4, y + 14);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(82, 74, 105);
  pdf.text(`Issued: ${new Date(docRecord.issuedAt).toUTCString()}`, margin + 4, y + 22);
  pdf.text(`Category: ${docRecord.category.slice(0, 48)}`, margin + contentWidth / 2 + 4, y + 22);
  pdf.text(`Payment Status: ${docRecord.paymentStatus}`, margin + 4, y + 27);
  pdf.text(`Completion: ${docRecord.completionStatus}`, margin + contentWidth / 2 + 4, y + 27);

  y += 38;

  // Itemized Table Header
  pdf.setFillColor(30, 21, 56);
  pdf.rect(margin, y, contentWidth, 9, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text('ITEM / SERVICE DESCRIPTION', margin + 4, y + 6);
  pdf.text('QTY', margin + 112, y + 6, { align: 'right' });
  pdf.text('AMOUNT (Pi)', pageWidth - margin - 4, y + 6, { align: 'right' });
  y += 9;

  // Main Item Row
  pdf.setDrawColor(225, 220, 238);
  const titleLines = pdf.splitTextToSize(docRecord.title, 95) as string[];
  const rowHeight = Math.max(12, titleLines.length * 5 + 6);
  pdf.rect(margin, y, contentWidth, rowHeight, 'S');
  pdf.setTextColor(24, 18, 43);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text(titleLines, margin + 4, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`${docRecord.quantity} ${docRecord.unit}`, margin + 112, y + 6, { align: 'right' });
  pdf.text(formatPiAscii(docRecord.subtotal), pageWidth - margin - 4, y + 6, { align: 'right' });
  y += rowHeight;

  // Optional Labour / Material Breakdown Rows
  const addSubRow = (label: string, amountText: string, muted = false) => {
    pdf.setDrawColor(235, 232, 245);
    pdf.rect(margin, y, contentWidth, 8, 'S');
    pdf.setFont('helvetica', muted ? 'normal' : 'bold');
    pdf.setFontSize(8.8);
    pdf.setTextColor(muted ? 90 : 24, muted ? 84 : 18, muted ? 115 : 43);
    pdf.text(label, margin + 4, y + 5.5);
    pdf.text(amountText, pageWidth - margin - 4, y + 5.5, { align: 'right' });
    y += 8;
  };

  if (docRecord.labourTotal > 0) {
    addSubRow('  - Labour / Skilled Work Component', formatPiAscii(docRecord.labourTotal), true);
  }
  if (docRecord.materialTotal > 0) {
    addSubRow('  - Materials & Supplies Component', formatPiAscii(docRecord.materialTotal), true);
  }
  if (docRecord.taxAmount > 0) {
    addSubRow(`Applicable Tax (${docRecord.taxRate}%)`, formatPiAscii(docRecord.taxAmount), true);
  }

  // Gross Total Band
  pdf.setFillColor(243, 238, 255);
  pdf.setDrawColor(124, 58, 237);
  pdf.rect(margin, y, contentWidth, 10, 'FD');
  pdf.setTextColor(68, 28, 152);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('GROSS AGREED TOTAL (BUYER PAYS 0% FEE)', margin + 4, y + 6.8);
  pdf.text(formatPiAscii(docRecord.grossTotal), pageWidth - margin - 4, y + 6.8, {
    align: 'right',
  });
  y += 10;

  addSubRow('Verified Paid Amount', formatPiAscii(docRecord.paidAmount), true);
  addSubRow('Remaining Balance Due', formatPiAscii(docRecord.balanceDue), true);

  y += 8;

  // Transparent 2% Seller Service Fee Settlement Box
  pdf.setFillColor(250, 249, 253);
  pdf.setDrawColor(214, 206, 235);
  pdf.roundedRect(margin, y, contentWidth, 26, 2, 2, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(24, 18, 43);
  pdf.text('SELLER SETTLEMENT & 2% SERVICE FEE SUMMARY (ZERO HIDDEN FEES)', margin + 4, y + 7);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.8);
  pdf.setTextColor(75, 68, 98);
  pdf.text(
    `Seller 2% Service Fee (charged ONLY on confirmed completed transactions):`,
    margin + 4,
    y + 14
  );
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(180, 110, 10);
  pdf.text(
    docRecord.sellerFeeAmount > 0 ? `-${formatPiAscii(docRecord.sellerFeeAmount)}` : '0.00 Pi (Pending / Exempt)',
    pageWidth - margin - 4,
    y + 14,
    { align: 'right' }
  );

  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(16, 122, 87);
  pdf.text('Seller Net Payout:', margin + 4, y + 21);
  pdf.text(formatPiAscii(docRecord.sellerNetAmount), pageWidth - margin - 4, y + 21, {
    align: 'right',
  });

  y += 33;

  // Blockchain & Verification Notes
  if (docRecord.paymentReference || docRecord.reasonNote) {
    pdf.setTextColor(40, 34, 60);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.text('VERIFICATION & AUDIT NOTES', margin, y);
    y += 5;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.2);
    pdf.setTextColor(80, 74, 100);
    if (docRecord.paymentReference) {
      pdf.text(`Official Pi Payment / TxID Reference: ${docRecord.paymentReference}`, margin, y);
      y += 5;
    }
    if (docRecord.reasonNote) {
      const noteLines = pdf.splitTextToSize(`Note: ${docRecord.reasonNote}`, contentWidth) as string[];
      pdf.text(noteLines, margin, y);
      y += noteLines.length * 4.5 + 3;
    }
  }

  // Footer Legal Protection Notice
  const footerY = Math.max(y + 10, 268);
  pdf.setDrawColor(220, 215, 235);
  pdf.line(margin, footerY - 4, pageWidth - margin, footerY - 4);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(110, 104, 130);
  pdf.text(
    'PIONYX operates as an independent marketplace connecting buyers and sellers in Pi. Users are responsible for listing accuracy, product/service quality, licenses, and applicable taxes.',
    margin,
    footerY,
    { maxWidth: contentWidth }
  );
  pdf.text(
    'Security Notice: PIONYX never accepts screenshots as payment proof and never collects Pi Wallet passphrases or private keys.',
    margin,
    footerY + 8,
    { maxWidth: contentWidth }
  );

  pdf.save(`${docRecord.documentNumber}.pdf`);
}

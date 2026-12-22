import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import { downloadBlobSmart } from "../../utils/mobileDownload";

/**
 * Exports any HRM tabular report to Excel (.xlsx) or PDF (.pdf) using downloadBlobSmart,
 * ensuring downloads work on Desktop, Published Links, AND Android APK WebViews.
 */
export async function exportHrmEnterpriseExcel(params: {
  filePrefix: string;
  sheetName: string;
  rows: Record<string, any>[];
}) {
  const safeRows = params.rows.length ? params.rows : [{ Status: "No records found" }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, params.sheetName.slice(0, 31) || "HRM_Report");
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([out], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const date = new Date().toISOString().slice(0, 10);
  const filename = `OVID_HRM_${params.filePrefix.replace(/[^a-zA-Z0-9_-]/g, "_")}_${date}.xlsx`;
  return downloadBlobSmart(blob, filename);
}

export async function exportHrmEnterprisePdf(params: {
  filePrefix: string;
  title: string;
  subtitle?: string;
  columns: { key: string; label: string }[];
  rows: Record<string, any>[];
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const usableWidth = pageWidth - margin * 2;
  const colWidth = params.columns.length > 0 ? usableWidth / params.columns.length : usableWidth;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("OVID Real Estate ERP — " + sanitizePdfAscii(params.title), margin, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    sanitizePdfAscii(
      params.subtitle || `Generated: ${new Date().toISOString().slice(0, 19).replace("T", " ")} UTC`
    ),
    margin,
    58
  );

  let y = 82;
  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y - 12, usableWidth, 20, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    params.columns.forEach((col, i) => {
      doc.text(sanitizePdfAscii(col.label).slice(0, 26), margin + i * colWidth + 4, y + 1);
    });
    doc.setTextColor(15, 23, 42);
    y += 18;
  };

  drawHeader();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);

  const dataRows = params.rows.length ? params.rows : [];
  if (dataRows.length === 0) {
    doc.text("No matching records found.", margin + 4, y + 4);
  } else {
    for (const row of dataRows.slice(0, 500)) {
      if (y > pageHeight - 40) {
        doc.addPage();
        y = 44;
        drawHeader();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
      }
      params.columns.forEach((col, i) => {
        const val = row[col.key] == null ? "" : String(row[col.key]);
        doc.text(sanitizePdfAscii(val).slice(0, 28), margin + i * colWidth + 4, y + 2);
      });
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 7, margin + usableWidth, y + 7);
      y += 16;
    }
  }

  const blob = doc.output("blob");
  const date = new Date().toISOString().slice(0, 10);
  const filename = `OVID_HRM_${params.filePrefix.replace(/[^a-zA-Z0-9_-]/g, "_")}_${date}.pdf`;
  return downloadBlobSmart(blob, filename);
}

/**
 * Generates and downloads an official printable Experience Letter PDF via downloadBlobSmart.
 */
export async function exportExperienceLetterPdf(params: {
  letterNo: string;
  employeeId: string;
  employeeName: string;
  position: string;
  department: string;
  joinedDate: string;
  lastWorkingDate: string;
  exitType: string;
  issuedBy: string;
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const margin = 56;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("OVID REAL ESTATE PLC", margin, 74);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Human Resource Management Department — Addis Ababa, Ethiopia", margin, 92);
  doc.setDrawColor(185, 28, 28);
  doc.setLineWidth(2);
  doc.line(margin, 106, pageWidth - margin, 106);

  doc.setFontSize(10);
  doc.text(`Ref No: ${sanitizePdfAscii(params.letterNo)}`, margin, 134);
  doc.text(`Date: ${new Date().toISOString().slice(0, 10)}`, pageWidth - margin - 120, 134);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("TO WHOM IT MAY CONCERN", pageWidth / 2, 180, { align: "center" });
  doc.setFontSize(11);
  doc.text("CERTIFICATE OF EMPLOYMENT & EXPERIENCE", pageWidth / 2, 200, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const bodyLines = doc.splitTextToSize(
    sanitizePdfAscii(
      `This is to certify that ${params.employeeName} (Employee ID: ${params.employeeId}) was employed at OVID Real Estate PLC in the ${params.department} department, serving in the capacity of ${params.position}, from ${params.joinedDate} to ${params.lastWorkingDate}.`
    ),
    pageWidth - margin * 2
  );
  doc.text(bodyLines, margin, 240);

  const bodyLines2 = doc.splitTextToSize(
    sanitizePdfAscii(
      `During this tenure, the employee's separation was processed under "${params.exitType}" after completion of clearance procedures. We wish them continued success in their future endeavors.`
    ),
    pageWidth - margin * 2
  );
  doc.text(bodyLines2, margin, 310);

  doc.text("Sincerely,", margin, 400);
  doc.setFont("helvetica", "bold");
  doc.text(sanitizePdfAscii(params.issuedBy), margin, 444);
  doc.setFont("helvetica", "normal");
  doc.text("Authorized HR Management Signature & Stamp", margin, 460);

  const blob = doc.output("blob");
  const filename = `OVID_Experience_Letter_${params.employeeId.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  return downloadBlobSmart(blob, filename);
}

function sanitizePdfAscii(text: string): string {
  return String(text || "").replace(/[^\x20-\x7E]/g, " ");
}

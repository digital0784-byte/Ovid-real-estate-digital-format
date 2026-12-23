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

/**
 * Generates and downloads an official printable Site Transfer Letter PDF via downloadBlobSmart.
 */
export async function exportTransferLetterPdf(params: {
  transferNo: string;
  employeeId: string;
  employeeName: string;
  fromLocationType?: string;
  toLocationType?: string;
  fromProject: string;
  toProject: string;
  fromDepartment: string;
  toDepartment: string;
  fromPosition: string;
  toPosition: string;
  effectiveDate: string;
  reason: string;
  approvedBy: string;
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
  doc.text(`Ref No: ${sanitizePdfAscii(params.transferNo)}`, margin, 134);
  doc.text(`Effective Date: ${sanitizePdfAscii(params.effectiveDate)}`, pageWidth - margin - 160, 134);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("EMPLOYEE SITE TRANSFER ORDER", pageWidth / 2, 180, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const intro = doc.splitTextToSize(
    sanitizePdfAscii(
      `This is to officially notify that ${params.employeeName} (Employee ID: ${params.employeeId}) is hereby transferred effective ${params.effectiveDate}, in accordance with operational requirements of OVID Real Estate PLC.`
    ),
    pageWidth - margin * 2
  );
  doc.text(intro, margin, 224);

  doc.setFillColor(248, 250, 252);
  doc.rect(margin, 272, pageWidth - margin * 2, 120, "F");
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, 272, pageWidth - margin * 2, 120, "S");

  const line = (label: string, value: string, y: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(sanitizePdfAscii(label), margin + 14, y);
    doc.setFont("helvetica", "normal");
    doc.text(sanitizePdfAscii(value), margin + 165, y);
  };
  line("From Site / Location:", `${params.fromProject}${params.fromLocationType ? ` (${params.fromLocationType})` : ""}`, 296);
  line("To Site / Location:", `${params.toProject}${params.toLocationType ? ` (${params.toLocationType})` : ""}`, 320);
  line("Department Change:", `${params.fromDepartment}  ->  ${params.toDepartment}`, 344);
  line("Position / Trade:", `${params.fromPosition}  ->  ${params.toPosition}`, 368);

  const reasonLines = doc.splitTextToSize(
    sanitizePdfAscii(`Reason / Justification: ${params.reason || "Operational deployment rebalance"}`),
    pageWidth - margin * 2
  );
  doc.setFontSize(10);
  doc.text(reasonLines, margin, 424);

  doc.text("Sincerely,", margin, 500);
  doc.setFont("helvetica", "bold");
  doc.text(sanitizePdfAscii(params.approvedBy), margin, 544);
  doc.setFont("helvetica", "normal");
  doc.text("Authorized HR Management Signature & Stamp", margin, 560);

  const blob = doc.output("blob");
  const filename = `OVID_Transfer_Letter_${params.transferNo.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  return downloadBlobSmart(blob, filename);
}

/**
 * Generates and downloads an official printable Promotion Letter PDF via downloadBlobSmart.
 */
export async function exportPromotionLetterPdf(params: {
  refNo: string;
  employeeId: string;
  employeeName: string;
  previousPosition: string;
  newPosition: string;
  previousDepartment: string;
  newDepartment: string;
  previousSalary?: number;
  newSalary?: number;
  effectiveDate: string;
  notes?: string;
  approvedBy: string;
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
  doc.text(`Ref No: ${sanitizePdfAscii(params.refNo)}`, margin, 134);
  doc.text(`Effective Date: ${sanitizePdfAscii(params.effectiveDate)}`, pageWidth - margin - 160, 134);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("LETTER OF PROMOTION", pageWidth / 2, 180, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const intro = doc.splitTextToSize(
    sanitizePdfAscii(
      `Dear ${params.employeeName} (Employee ID: ${params.employeeId}), we are pleased to formally inform you that management has approved your promotion effective ${params.effectiveDate}, in recognition of your dedication, performance, and contribution to OVID Real Estate PLC.`
    ),
    pageWidth - margin * 2
  );
  doc.text(intro, margin, 224);

  doc.setFillColor(248, 250, 252);
  doc.rect(margin, 284, pageWidth - margin * 2, 120, "F");
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, 284, pageWidth - margin * 2, 120, "S");

  const line = (label: string, value: string, y: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(sanitizePdfAscii(label), margin + 14, y);
    doc.setFont("helvetica", "normal");
    doc.text(sanitizePdfAscii(value), margin + 165, y);
  };
  line("Previous Position:", params.previousPosition || "—", 308);
  line("New Position:", params.newPosition || "—", 332);
  line("Department:", `${params.previousDepartment}  ->  ${params.newDepartment}`, 356);
  const salaryText =
    params.newSalary != null
      ? `${Number(params.previousSalary || 0).toLocaleString()} ETB  ->  ${Number(params.newSalary).toLocaleString()} ETB`
      : "Unchanged / As per payroll structure";
  line("Basic Monthly Salary:", salaryText, 380);

  if (params.notes) {
    const noteLines = doc.splitTextToSize(sanitizePdfAscii(`Remarks: ${params.notes}`), pageWidth - margin * 2);
    doc.setFontSize(10);
    doc.text(noteLines, margin, 434);
  }

  doc.text("Congratulations and best wishes for continued success.", margin, 488);
  doc.text("Sincerely,", margin, 520);
  doc.setFont("helvetica", "bold");
  doc.text(sanitizePdfAscii(params.approvedBy), margin, 564);
  doc.setFont("helvetica", "normal");
  doc.text("Authorized HR Management Signature & Stamp", margin, 580);

  const blob = doc.output("blob");
  const filename = `OVID_Promotion_Letter_${params.employeeId.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  return downloadBlobSmart(blob, filename);
}

function sanitizePdfAscii(text: string): string {
  return String(text || "").replace(/[^\x20-\x7E]/g, " ");
}

import React, { useEffect, useMemo, useState } from "react";
import { Printer, X, QrCode, FileText, Building2, Download } from "lucide-react";
import type { AluminumFormworkPanel } from "../types";
import type { PendingPanelScanItem } from "../services/panelScanRegistrationService";
import {
  buildPanelExportRows,
  buildPanelExportSummary,
  formatIsoDate,
  generateQrDataUrlMap,
  loadCompanyDisplayName,
  PANEL_EXPORT_HEADERS,
  saveCompanyDisplayName,
} from "../services/panelExportService";
import { downloadPanelPdfSmart } from "../services/panelPdfExport";
import {
  openExportReadyModal,
  shareFileToDevice,
  type SmartDownloadResult,
} from "../utils/mobileDownload";

export interface PanelPrintReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  panels: AluminumFormworkPanel[];
  pendingMap?: Map<string, PendingPanelScanItem>;
  companyName?: string;
  projectName?: string;
  title?: string;
  filterSummary?: string;
  isAmharic?: boolean;
  defaultIncludeQrLabels?: boolean;
}

export const PanelPrintReportModal: React.FC<PanelPrintReportModalProps> = ({
  isOpen,
  onClose,
  panels,
  pendingMap,
  companyName: companyNameProp,
  projectName,
  title,
  filterSummary,
  isAmharic = false,
  defaultIncludeQrLabels = false,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [includeQrPage, setIncludeQrPage] = useState(defaultIncludeQrLabels);
  const [companyHeader, setCompanyHeader] = useState<string>(
    () => (companyNameProp || loadCompanyDisplayName() || "").trim()
  );
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<{
    type: "success" | "error";
    message: string;
    result?: SmartDownloadResult;
  } | null>(null);

  useEffect(() => {
    if (companyNameProp && companyNameProp.trim()) {
      setCompanyHeader(companyNameProp.trim());
    }
  }, [companyNameProp]);

  const rows = useMemo(() => buildPanelExportRows(panels, pendingMap), [panels, pendingMap]);
  const summary = useMemo(() => buildPanelExportSummary(panels), [panels]);

  useEffect(() => {
    let active = true;
    if (!isOpen || !includeQrPage || panels.length === 0) return;
    setIsGeneratingQr(true);
    const serials = panels.map((p) => String(p.serialNumber || p.id || "").trim()).filter(Boolean);
    generateQrDataUrlMap(serials, 140)
      .then((map) => {
        if (active) setQrMap(map);
      })
      .finally(() => {
        if (active) setIsGeneratingQr(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, includeQrPage, panels]);

  if (!isOpen) return null;

  const reportTitle = title || t("Formwork Panel Register Report", "የፎርምወርክ ፓነል መዝገብ ሪፖርት");
  const todayStr = formatIsoDate(new Date());

  const handleCompanyChange = (val: string) => {
    setCompanyHeader(val);
    saveCompanyDisplayName(val);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    setPdfFeedback(null);
    try {
      const result = await downloadPanelPdfSmart(panels, {
        companyName: companyHeader,
        projectName,
        title: reportTitle,
        filterSummary: filterSummary || t("All records", "ሁሉም መዝገቦች"),
        pendingMap,
        includeQrLabels: includeQrPage,
        qrMap,
      });
      setPdfFeedback({
        type: "success",
        result,
        message:
          result.method === "server" || result.method === "bridge"
            ? t(
                `PDF ready: ${result.filename} — saving to Downloads / File Manager.`,
                `PDF ተዘጋጅቷል: ${result.filename} — ወደ File Manager / Downloads በመውረድ ላይ ነው።`
              )
            : t(
                `PDF ready: ${result.filename} — tap 'Save Options' if download did not start.`,
                `PDF ተዘጋጅቷል: ${result.filename} — ማውረድ ካልጀመረ 'ማውረጃ አማራጮች' የሚለውን ይጫኑ።`
              ),
      });
    } catch (err: any) {
      setPdfFeedback({
        type: "error",
        message: String(
          err?.message ||
            t(
              "Could not create PDF file. Please try again.",
              "የPDF ፋይል መፍጠር አልተቻለም። እባክዎ እንደገና ይሞክሩ።"
            )
        ),
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] bg-slate-950/80 backdrop-blur-sm flex items-start justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block print-report-root">
      <div className="bg-white rounded-2xl max-w-[1200px] w-full shadow-2xl border border-slate-200 my-auto max-h-[94vh] flex flex-col print:max-w-none print:max-h-none print:shadow-none print:border-0 print:rounded-none print:block ethiopic-font">
        {/* Controls Header (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl print:hidden">
          <div className="flex items-center gap-2.5">
            <FileText className="text-rose-600 shrink-0" size={20} />
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {t("PDF Report Preview (A4 Landscape)", "የPDF ሪፖርት ቅድመ እይታ (A4 Landscape)")}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t(
                  "Tap 'Download PDF' to save directly to your phone's File Manager (Downloads). Supports Amharic text.",
                  "ቀጥታ በስልክዎ File Manager (Downloads) ውስጥ ለማስቀመጥ 'PDF አውርድ' የሚለውን ይጫኑ። አማርኛ ፊደላትን በትክክል ይይዛል።"
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Building2 size={13} className="text-slate-500" />
              <input
                type="text"
                value={companyHeader}
                onChange={(e) => handleCompanyChange(e.target.value)}
                placeholder={t("Company header (from settings)", "የድርጅት ስም (ከቅንብር)")}
                className="text-xs text-slate-900 outline-none w-44"
              />
            </label>

            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <input
                type="checkbox"
                checked={includeQrPage}
                onChange={(e) => setIncludeQrPage(e.target.checked)}
                className="rounded border-slate-300"
              />
              <QrCode size={13} className="text-slate-600" />
              <span>{t("Include QR labels page", "የQR መለያ ገጽ አካትት")}</span>
            </label>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingQr || isDownloadingPdf || panels.length === 0}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={14} />
              <span>
                {isDownloadingPdf
                  ? t("Creating PDF...", "PDF በመፍጠር ላይ...")
                  : t("Download PDF (.pdf)", "PDF አውርድ (.pdf)")}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={isGeneratingQr || isDownloadingPdf || panels.length === 0}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} />
              <span>
                {isGeneratingQr
                  ? t("Preparing QR...", "QR በማዘጋጀት ላይ...")
                  : t("Print", "አትም")}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 cursor-pointer"
              aria-label={t("Close", "ዝጋ")}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {pdfFeedback && (
          <div
            className={`px-4 sm:px-6 py-2.5 text-xs font-semibold border-b flex flex-wrap items-center justify-between gap-2 print:hidden ${
              pdfFeedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <span className="break-all">{pdfFeedback.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {pdfFeedback.result?.downloadUrl && (
                <a
                  href={pdfFeedback.result.downloadUrl}
                  download={pdfFeedback.result.filename}
                  rel="noopener"
                  className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold"
                >
                  {t("Download Again", "እንደገና አውርድ")}
                </a>
              )}
              {pdfFeedback.result?.canShare && pdfFeedback.result?.blob && (
                <button
                  type="button"
                  onClick={() =>
                    void shareFileToDevice(pdfFeedback.result!.blob, pdfFeedback.result!.filename)
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  {t("Save / Share", "አስቀምጥ / አጋራ")}
                </button>
              )}
              {pdfFeedback.result && (
                <button
                  type="button"
                  onClick={() => openExportReadyModal(pdfFeedback.result!)}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-[11px] font-bold cursor-pointer"
                >
                  {t("Save Options", "ማውረጃ አማራጮች")}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Printable Document Content */}
        <div className="p-6 overflow-auto space-y-5 print:p-0 print:overflow-visible print-a4-landscape">
          {/* Company Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div>
              {companyHeader && (
                <div className="text-xs font-black uppercase tracking-[0.14em] text-slate-600">
                  {companyHeader}
                </div>
              )}
              <h1 className="text-xl font-black text-slate-950 mt-0.5">{reportTitle}</h1>
              <div className="text-[11px] text-slate-600 mt-1">
                <span className="font-bold">{t("Filters:", "ማጣሪያዎች:")}</span>{" "}
                {filterSummary || t("All records", "ሁሉም መዝገቦች")}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-700 space-y-0.5">
              <div>
                <span className="font-bold">{t("Date:", "ቀን:")}</span> {todayStr}
              </div>
              <div>
                <span className="font-bold">{t("Total Panels:", "ጠቅላላ ፓነሎች:")}</span>{" "}
                <span className="font-mono font-black text-slate-950">{summary.total}</span>
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 gap-3 text-[10px]">
            <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 print:bg-white">
              <div className="font-black uppercase text-slate-600 mb-1">
                {t("By Type", "በአይነት")}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                {summary.byType.length > 0 ? (
                  summary.byType.map((entry) => (
                    <span key={entry.name} className="text-slate-800">
                      {entry.name}: <strong className="font-mono">{entry.count}</strong>
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 print:bg-white">
              <div className="font-black uppercase text-slate-600 mb-1">
                {t("By Status", "በሁኔታ")}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                {summary.byStatus.length > 0 ? (
                  summary.byStatus.map((entry) => (
                    <span key={entry.name} className="text-slate-800">
                      {entry.name}: <strong className="font-mono">{entry.count}</strong>
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 print:bg-white">
              <div className="font-black uppercase text-slate-600 mb-1">
                {t("By Site", "በሳይት")}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                {summary.bySite.length > 0 ? (
                  summary.bySite.map((entry) => (
                    <span key={entry.name} className="text-slate-800">
                      {entry.name}: <strong className="font-mono">{entry.count}</strong>
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
            </div>
          </div>

          {/* Main Report Table with Repeating Header */}
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-[9px] leading-tight print-table-repeating">
              <thead>
                <tr className="bg-slate-900 text-white">
                  {PANEL_EXPORT_HEADERS.map((header) => (
                    <th
                      key={header}
                      className="border border-slate-700 px-1.5 py-1.5 text-left font-bold whitespace-nowrap"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={PANEL_EXPORT_HEADERS.length}
                      className="border border-slate-300 px-3 py-8 text-center text-slate-500"
                    >
                      {t("No panels in this report selection.", "በዚህ ሪፖርት ምርጫ ውስጥ ምንም ፓነሎች የሉም።")}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr
                      key={`${row["Panel ID"]}-${idx}`}
                      className={idx % 2 === 1 ? "bg-slate-50 print:bg-slate-50/70" : "bg-white"}
                    >
                      {PANEL_EXPORT_HEADERS.map((header) => (
                        <td
                          key={header}
                          className="border border-slate-300 px-1.5 py-1 text-slate-800 align-top break-words"
                        >
                          {String(row[header] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-200 print-page-footer">
            <span>
              {companyHeader ? `${companyHeader} — ` : ""}
              {reportTitle}
            </span>
            <span>
              {t("Printed", "የታተመበት")}: {todayStr} · {t("Records", "መዝገቦች")}: {rows.length}
            </span>
          </div>

          {/* Optional QR Labels Page */}
          {includeQrPage && panels.length > 0 && (
            <div className="print-page-break-before pt-6 space-y-4">
              <div className="border-b-2 border-slate-900 pb-2 flex items-center justify-between">
                <div>
                  {companyHeader && (
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      {companyHeader}
                    </div>
                  )}
                  <h2 className="text-base font-black text-slate-950">
                    {t("Panel QR Labels Sheet", "የፓነል QR መለያዎች ገጽ")}
                  </h2>
                </div>
                <span className="text-xs font-mono font-bold text-slate-600">
                  {panels.length} {t("labels", "መለያዎች")}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 print:grid-cols-4 gap-2.5">
                {panels.map((panel) => {
                  const serial = String(panel.serialNumber || panel.id || "").trim();
                  const imgSrc = qrMap[serial];
                  return (
                    <div
                      key={`qr-${panel.id}-${serial}`}
                      className="border border-slate-400 rounded-lg p-2 flex items-center gap-2 break-inside-avoid bg-white"
                    >
                      <div className="shrink-0 w-16 h-16 border border-slate-200 rounded flex items-center justify-center bg-white">
                        {imgSrc ? (
                          <img src={imgSrc} alt={`QR ${serial}`} className="w-14 h-14 object-contain" />
                        ) : (
                          <span className="text-[8px] text-slate-400">QR</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-[9px] leading-snug text-slate-800">
                        <div className="font-mono font-black text-[10px] truncate">{serial}</div>
                        <div className="font-bold truncate">{panel.panelName || panel.type}</div>
                        <div className="text-slate-600 truncate">
                          {panel.type} · {panel.size}
                        </div>
                        <div className="text-[8px] text-slate-500 truncate">
                          {[panel.location, panel.building, panel.zone].filter(Boolean).join(" / ")}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

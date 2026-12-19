import React, { useEffect, useMemo, useState } from "react";
import { Printer, X, QrCode } from "lucide-react";
import { AluminumFormworkPanel } from "../types";
import { generateQrDataUrlMap } from "../services/panelExportService";

export interface PrintableQrLabelItem {
  id: string;
  code: string;
  title: string;
  subtitle?: string;
  meta?: string;
  qrValue: string;
}

export interface BatchQrLabelsModalProps {
  isOpen: boolean;
  onClose: () => void;
  panels?: AluminumFormworkPanel[];
  items?: PrintableQrLabelItem[];
  heading?: string;
  description?: string;
  isAmharic?: boolean;
}

export const BatchQrLabelsModal: React.FC<BatchQrLabelsModalProps> = ({
  isOpen,
  onClose,
  panels = [],
  items,
  heading,
  description,
  isAmharic = false,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);

  const labelItems = useMemo<PrintableQrLabelItem[]>(() => {
    if (items && items.length > 0) return items;
    return panels.map((panel) => {
      const serial = String(panel.serialNumber || panel.id || "").trim();
      return {
        id: panel.id,
        code: serial,
        title: panel.panelName || String(panel.type || ""),
        subtitle: `${panel.type || ""} ${panel.size ? `• ${panel.size}` : ""}`.trim(),
        meta: `${panel.location || ""}${panel.building || panel.zone ? ` (${[panel.building, panel.zone].filter(Boolean).join(" - ")})` : ""}`.trim(),
        qrValue: serial,
      };
    });
  }, [items, panels]);

  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [isPreparing, setIsPreparing] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isOpen || labelItems.length === 0) return;
    setIsPreparing(true);
    generateQrDataUrlMap(
      labelItems.map((it) => it.qrValue),
      160
    )
      .then((map) => {
        if (active) setQrMap(map);
      })
      .finally(() => {
        if (active) setIsPreparing(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, labelItems]);

  if (!isOpen || labelItems.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[10000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block print-report-root">
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-auto max-h-[92vh] overflow-y-auto print:max-w-none print:max-h-none print:shadow-none print:border-0 print:p-2 print:overflow-visible ethiopic-font">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
          <div className="flex items-center space-x-2">
            <QrCode className="text-red-600" size={20} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {heading ||
                  t(
                    `A4 Printable QR Labels (${labelItems.length})`,
                    `ለA4 ህትመት ዝግጁ የሆኑ የQR መለያዎች (${labelItems.length})`
                  )}
              </h3>
              <p className="text-[11px] text-slate-500">
                {description ||
                  t(
                    "One QR label per registered item (encoded with serial / item code).",
                    "ለእያንዳንዱ የተመዘገበ እቃ አንድ የQR መለያ (በሲሪያል / ኮድ የተዘጋጀ)።"
                  )}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              disabled={isPreparing}
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <Printer size={14} />
              <span>
                {isPreparing
                  ? t("Preparing...", "በማዘጋጀት ላይ...")
                  : t("Print A4 Sheet", "በA4 አትም")}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1 cursor-pointer"
            >
              <X size={14} />
              <span>{t("Close", "ዝጋ")}</span>
            </button>
          </div>
        </div>

        {/* A4 Grid: 3 columns x N rows */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3 gap-3 print:gap-2">
          {labelItems.map((item) => {
            const qrSrc = qrMap[item.qrValue];
            return (
              <div
                key={`${item.id}-${item.code}`}
                className="border border-slate-300 rounded-xl p-3 bg-white flex items-center space-x-3 break-inside-avoid print:rounded-md"
              >
                <div className="shrink-0 w-20 h-20 p-1 bg-white border border-slate-200 rounded flex items-center justify-center">
                  {qrSrc ? (
                    <img
                      src={qrSrc}
                      alt={`QR ${item.code}`}
                      className="w-[72px] h-[72px] object-contain"
                    />
                  ) : (
                    <span className="text-[9px] text-slate-400">QR</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5 text-[10px] text-slate-700">
                  <div className="font-mono font-bold text-xs text-slate-950 truncate">
                    {item.code}
                  </div>
                  {item.title && (
                    <div className="font-bold text-slate-900 truncate">{item.title}</div>
                  )}
                  <div className="font-mono text-[10px] text-slate-500 truncate">
                    ID: {item.id}
                  </div>
                  {item.subtitle && (
                    <div className="font-semibold text-slate-800 truncate">{item.subtitle}</div>
                  )}
                  {item.meta && (
                    <div className="text-[9px] text-slate-500 truncate">{item.meta}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};


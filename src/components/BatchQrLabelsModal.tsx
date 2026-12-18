import React from "react";
import { Printer, X, QrCode } from "lucide-react";
import { AluminumFormworkPanel } from "../types";
import { QrCodeView } from "./QrCodeView";

export interface BatchQrLabelsModalProps {
  isOpen: boolean;
  onClose: () => void;
  panels: AluminumFormworkPanel[];
  isAmharic?: boolean;
}

export const BatchQrLabelsModal: React.FC<BatchQrLabelsModalProps> = ({
  isOpen,
  onClose,
  panels,
  isAmharic = false,
}) => {
  if (!isOpen || panels.length === 0) return null;

  const t = (en: string, am: string) => (isAmharic ? am : en);

  return (
    <div className="fixed inset-0 z-[10000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block">
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-auto max-h-[92vh] overflow-y-auto print:max-w-none print:max-h-none print:shadow-none print:border-0 print:p-2 print:overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
          <div className="flex items-center space-x-2">
            <QrCode className="text-red-600" size={20} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t(
                  `A4 Printable QR Labels (${panels.length} Panels)`,
                  `ለA4 ህትመት ዝግጁ የሆኑ የQR መለያዎች (${panels.length} ፓነሎች)`
                )}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t(
                  "One QR label per registered panel (encoded with panel serial number).",
                  "ለእያንዳንዱ የተመዘገበ ፓነል አንድ የQR መለያ (በሲሪያል ቁጥሩ የተዘጋጀ)።"
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <Printer size={14} />
              <span>{t("Print A4 Sheet", "በA4 አትም")}</span>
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
          {panels.map((panel) => (
            <div
              key={`${panel.id}-${panel.serialNumber}`}
              className="border border-slate-300 rounded-xl p-3 bg-white flex items-center space-x-3 break-inside-avoid print:rounded-md"
            >
              <div className="shrink-0 p-1 bg-white border border-slate-200 rounded">
                <QrCodeView
                  value={panel.serialNumber}
                  size={76}
                  alt={`QR ${panel.serialNumber}`}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5 text-[10px] text-slate-700">
                <div className="font-mono font-bold text-xs text-slate-950 truncate">
                  {panel.serialNumber}
                </div>
                {panel.panelName && (
                  <div className="font-bold text-slate-900 truncate">
                    {panel.panelName}
                  </div>
                )}
                <div className="font-mono text-[10px] text-slate-500 truncate">
                  ID: {panel.id}
                </div>
                <div className="font-semibold text-slate-800 truncate">
                  {panel.type} • {panel.size}
                </div>
                <div className="text-[9px] text-slate-500 truncate">
                  {panel.location} ({panel.building ? `${panel.building} - ` : ""}{panel.zone})
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import type { AluminumFormworkPanel } from "../types";
import {
  buildPanelExportRows,
  buildPanelExportSummary,
  buildPanelRegisterFilename,
  formatIsoDate,
  generateQrDataUrlMap,
  PANEL_EXPORT_HEADERS,
  type PanelExportOptions,
} from "./panelExportService";
import { downloadBlobSmart, type SmartDownloadResult } from "../utils/mobileDownload";

export interface PanelPdfExportOptions extends PanelExportOptions {
  title?: string;
  includeQrLabels?: boolean;
  qrMap?: Record<string, string>;
}

const FONT_STACK =
  '"Noto Sans Ethiopic", "Abyssinica SIL", "Nyala", "Inter", system-ui, -apple-system, sans-serif';

// A4 Landscape canvas dimensions (~192 DPI for sharp text and compact mobile PDF size)
const PAGE_W = 2246;
const PAGE_H = 1588;
const MARGIN_X = 56;
const MARGIN_TOP = 52;
const MARGIN_BOTTOM = 56;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 2134px

// Percentage widths summing to exactly 100.0% across PANEL_EXPORT_HEADERS (19 columns)
export const PDF_COLUMN_WEIGHTS: Record<(typeof PANEL_EXPORT_HEADERS)[number], number> = {
  "No.": 2.2,
  "Panel ID": 5.2,
  Serial: 7.2,
  "Panel name/code": 9.5,
  Type: 4.6,
  Size: 5.4,
  Category: 4.2,
  Manufacturer: 5.8,
  "Project/Site": 6.8,
  Building: 4.4,
  Floor: 2.8,
  Zone: 5.2,
  Status: 4.6,
  "Casting cycles": 3.6,
  "Remaining life %": 3.6,
  "Registered by": 5.6,
  "Registered at": 6.8,
  "Sync status": 3.7,
  "QR value": 8.8,
};

export function getPdfColumnWidths(totalWidth: number = CONTENT_W): number[] {
  const raw = PANEL_EXPORT_HEADERS.map((h) => (PDF_COLUMN_WEIGHTS[h] / 100) * totalWidth);
  const rounded = raw.map((w) => Math.floor(w));
  const remainder = Math.round(totalWidth - rounded.reduce((s, n) => s + n, 0));
  if (rounded.length > 0) {
    rounded[rounded.length - 1] += remainder;
  }
  return rounded;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number = 3
): string[] {
  const cleaned = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [""];

  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  const pushWrappedToken = (token: string) => {
    let chunk = "";
    for (const ch of token) {
      const test = chunk + ch;
      if (ctx.measureText(test).width > maxWidth && chunk.length > 0) {
        lines.push(chunk);
        chunk = ch;
        if (lines.length >= maxLines) return;
      } else {
        chunk = test;
      }
    }
    current = chunk;
  };

  for (const word of words) {
    if (lines.length >= maxLines) break;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      pushWrappedToken(word);
    } else {
      lines.push(current);
      current = "";
      if (lines.length >= maxLines) break;
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        pushWrappedToken(word);
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }

  // Ellipsize last line if text was truncated
  if (lines.length === maxLines) {
    const joined = lines.join(" ").replace(/\s+/g, " ").trim();
    if (joined.length < cleaned.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }

  return lines;
}

function createPageCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize PDF canvas renderer.");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.textBaseline = "top";
  return [canvas, ctx];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPageHeader(
  ctx: CanvasRenderingContext2D,
  opts: {
    company: string;
    title: string;
    filters: string;
    dateStr: string;
    totalCount: number;
    compact?: boolean;
  }
): number {
  let y = MARGIN_TOP;

  if (opts.compact) {
    ctx.fillStyle = "#475569";
    ctx.font = `700 18px ${FONT_STACK}`;
    const label = opts.company ? `${opts.company} — ${opts.title}` : opts.title;
    ctx.fillText(label, MARGIN_X, y);

    ctx.textAlign = "right";
    ctx.fillText(`${opts.dateStr}  |  Total: ${opts.totalCount}`, PAGE_W - MARGIN_X, y);
    ctx.textAlign = "left";

    y += 30;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y);
    ctx.lineTo(PAGE_W - MARGIN_X, y);
    ctx.stroke();
    return y + 18;
  }

  if (opts.company) {
    ctx.fillStyle = "#475569";
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.fillText(opts.company.toUpperCase(), MARGIN_X, y);
    y += 26;
  }

  ctx.fillStyle = "#0f172a";
  ctx.font = `900 34px ${FONT_STACK}`;
  ctx.fillText(opts.title, MARGIN_X, y);

  ctx.textAlign = "right";
  ctx.fillStyle = "#334155";
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(`Date: ${opts.dateStr}`, PAGE_W - MARGIN_X, MARGIN_TOP + 6);
  ctx.fillStyle = "#0f172a";
  ctx.font = `900 22px ${FONT_STACK}`;
  ctx.fillText(`Total Panels: ${opts.totalCount}`, PAGE_W - MARGIN_X, MARGIN_TOP + 36);
  ctx.textAlign = "left";

  y += 46;
  ctx.fillStyle = "#475569";
  ctx.font = `500 17px ${FONT_STACK}`;
  const filterLine = wrapTextLines(ctx, `Filters: ${opts.filters}`, CONTENT_W - 260, 1)[0];
  ctx.fillText(filterLine, MARGIN_X, y);
  y += 28;

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y);
  ctx.lineTo(PAGE_W - MARGIN_X, y);
  ctx.stroke();

  return y + 18;
}

function drawSummaryStrip(
  ctx: CanvasRenderingContext2D,
  y: number,
  summary: ReturnType<typeof buildPanelExportSummary>
): number {
  const gap = 16;
  const boxW = (CONTENT_W - gap * 2) / 3;
  const sections = [
    { label: "BY TYPE", items: summary.byType },
    { label: "BY STATUS", items: summary.byStatus },
    { label: "BY SITE", items: summary.bySite },
  ];

  ctx.font = `600 15px ${FONT_STACK}`;
  const boxLines = sections.map((sec) => {
    const text =
      sec.items.length > 0
        ? sec.items.map((item) => `${item.name}: ${item.count}`).join("   ·   ")
        : "—";
    return wrapTextLines(ctx, text, boxW - 28, 3);
  });

  const maxLines = Math.max(1, ...boxLines.map((l) => l.length));
  const boxH = 44 + maxLines * 22;

  sections.forEach((sec, idx) => {
    const bx = MARGIN_X + idx * (boxW + gap);
    drawRoundedRect(ctx, bx, y, boxW, boxH, 10);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#475569";
    ctx.font = `800 14px ${FONT_STACK}`;
    ctx.fillText(sec.label, bx + 14, y + 12);

    ctx.fillStyle = "#0f172a";
    ctx.font = `600 15px ${FONT_STACK}`;
    boxLines[idx].forEach((line, lineIdx) => {
      ctx.fillText(line, bx + 14, y + 34 + lineIdx * 22);
    });
  });

  return y + boxH + 18;
}

function drawTableHeader(
  ctx: CanvasRenderingContext2D,
  y: number,
  colWidths: number[]
): number {
  const headerH = 52;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(MARGIN_X, y, CONTENT_W, headerH);

  ctx.font = `700 13.5px ${FONT_STACK}`;
  let x = MARGIN_X;
  PANEL_EXPORT_HEADERS.forEach((header, idx) => {
    const w = colWidths[idx];
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, headerH);

    ctx.fillStyle = "#ffffff";
    const lines = wrapTextLines(ctx, header, w - 10, 2);
    const startY = lines.length === 1 ? y + 18 : y + 10;
    lines.forEach((line, li) => {
      ctx.fillText(line, x + 5, startY + li * 17);
    });
    x += w;
  });

  return y + headerH;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  pageIndex: number,
  totalPages: number,
  opts: { company: string; title: string; dateStr: string; recordCount: number }
) {
  const footerY = PAGE_H - MARGIN_BOTTOM + 14;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, footerY - 10);
  ctx.lineTo(PAGE_W - MARGIN_X, footerY - 10);
  ctx.stroke();

  ctx.fillStyle = "#64748b";
  ctx.font = `600 15px ${FONT_STACK}`;
  const leftText = `${opts.company ? `${opts.company} — ` : ""}${opts.title}`;
  ctx.fillText(leftText, MARGIN_X, footerY);

  ctx.textAlign = "right";
  ctx.fillText(
    `Exported: ${opts.dateStr}  ·  Records: ${opts.recordCount}  ·  Page ${pageIndex + 1} / ${totalPages}`,
    PAGE_W - MARGIN_X,
    footerY
  );
  ctx.textAlign = "left";
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderQrPages(
  panels: AluminumFormworkPanel[],
  opts: {
    company: string;
    dateStr: string;
    qrMap?: Record<string, string>;
  }
): Promise<Array<[HTMLCanvasElement, CanvasRenderingContext2D]>> {
  const serials = panels.map((p) => String(p.serialNumber || p.id || "").trim()).filter(Boolean);
  const qrMap = opts.qrMap && Object.keys(opts.qrMap).length > 0 ? opts.qrMap : await generateQrDataUrlMap(serials, 180);

  const cols = 4;
  const rowsPerPage = 6;
  const perPage = cols * rowsPerPage;
  const gapX = 18;
  const gapY = 18;
  const cardW = Math.floor((CONTENT_W - gapX * (cols - 1)) / cols);
  const headerBottom = MARGIN_TOP + 68;
  const usableH = PAGE_H - MARGIN_BOTTOM - headerBottom - 16;
  const cardH = Math.floor((usableH - gapY * (rowsPerPage - 1)) / rowsPerPage);

  const pages: Array<[HTMLCanvasElement, CanvasRenderingContext2D]> = [];
  for (let start = 0; start < panels.length; start += perPage) {
    const slice = panels.slice(start, start + perPage);
    const [canvas, ctx] = createPageCanvas();
    drawPageHeader(ctx, {
      company: opts.company,
      title: `Panel QR Labels Sheet (${panels.length})`,
      filters: "QR value = Serial Number",
      dateStr: opts.dateStr,
      totalCount: panels.length,
      compact: true,
    });

    const loadedImgs = await Promise.all(
      slice.map((p) => {
        const serial = String(p.serialNumber || p.id || "").trim();
        return loadImage(qrMap[serial] || "");
      })
    );

    slice.forEach((panel, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = MARGIN_X + c * (cardW + gapX);
      const y = headerBottom + r * (cardH + gapY);

      drawRoundedRect(ctx, x, y, cardW, cardH, 10);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.stroke();

      const qrSize = Math.min(cardH - 24, 134);
      const qrX = x + 12;
      const qrY = y + Math.floor((cardH - qrSize) / 2);

      const img = loadedImgs[idx];
      if (img) {
        ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
      } else {
        ctx.strokeStyle = "#cbd5e1";
        ctx.strokeRect(qrX, qrY, qrSize, qrSize);
      }

      const textX = qrX + qrSize + 14;
      const textW = cardW - (qrSize + 38);
      const serial = String(panel.serialNumber || panel.id || "").trim();

      ctx.fillStyle = "#0f172a";
      ctx.font = `800 18px "JetBrains Mono", monospace`;
      ctx.fillText(wrapTextLines(ctx, serial, textW, 1)[0], textX, y + 20);

      ctx.font = `700 15px ${FONT_STACK}`;
      const nameLines = wrapTextLines(ctx, panel.panelName || String(panel.type || ""), textW, 2);
      nameLines.forEach((line, li) => {
        ctx.fillText(line, textX, y + 48 + li * 20);
      });

      ctx.fillStyle = "#334155";
      ctx.font = `600 14px ${FONT_STACK}`;
      const typeLine = [panel.type, panel.size].filter(Boolean).join(" · ");
      ctx.fillText(wrapTextLines(ctx, typeLine, textW, 1)[0], textX, y + 94);

      ctx.fillStyle = "#64748b";
      ctx.font = `500 13px ${FONT_STACK}`;
      const locLine = [panel.location, panel.building, panel.zone].filter(Boolean).join(" / ");
      ctx.fillText(wrapTextLines(ctx, locLine, textW, 2).join(" "), textX, y + 118);
    });

    pages.push([canvas, ctx]);
  }

  return pages;
}

export async function buildPanelPdfBlob(
  panels: AluminumFormworkPanel[],
  options: PanelPdfExportOptions = {}
): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  if (typeof document !== "undefined" && (document as any).fonts?.ready) {
    try {
      await Promise.race([
        (document as any).fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Proceed even if font readiness promise rejects
    }
  }

  const rows = buildPanelExportRows(panels, options.pendingMap);
  const summary = buildPanelExportSummary(panels);
  const dateStr = formatIsoDate(options.date || new Date());
  const title = options.title || "Formwork Panel Register Report";
  const company = String(options.companyName || "").trim();
  const filters = options.filterSummary || "All records";
  const filename = buildPanelRegisterFilename(options.projectName, options.date, "pdf");

  const colWidths = getPdfColumnWidths(CONTENT_W);
  const cellFont = `500 13.5px ${FONT_STACK}`;
  const lineH = 18;
  const padY = 8;
  const minRowH = 34;
  const maxContentY = PAGE_H - MARGIN_BOTTOM - 8;

  const pages: Array<[HTMLCanvasElement, CanvasRenderingContext2D]> = [];

  let [canvas, ctx] = createPageCanvas();
  let y = drawPageHeader(ctx, {
    company,
    title,
    filters,
    dateStr,
    totalCount: summary.total,
    compact: false,
  });
  y = drawSummaryStrip(ctx, y, summary);
  y = drawTableHeader(ctx, y, colWidths);

  if (rows.length === 0) {
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.strokeRect(MARGIN_X, y, CONTENT_W, 84);
    ctx.fillStyle = "#64748b";
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.fillText("No panels in this report selection.", PAGE_W / 2, y + 32);
    ctx.textAlign = "left";
    pages.push([canvas, ctx]);
  } else {
    rows.forEach((row, rowIdx) => {
      ctx.font = cellFont;
      const wrappedCells = PANEL_EXPORT_HEADERS.map((header, colIdx) =>
        wrapTextLines(ctx, String(row[header] ?? ""), colWidths[colIdx] - 10, 3)
      );
      const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
      const rowH = Math.max(minRowH, maxLines * lineH + padY * 2);

      if (y + rowH > maxContentY) {
        pages.push([canvas, ctx]);
        [canvas, ctx] = createPageCanvas();
        y = drawPageHeader(ctx, {
          company,
          title,
          filters,
          dateStr,
          totalCount: summary.total,
          compact: true,
        });
        y = drawTableHeader(ctx, y, colWidths);
      }

      if (rowIdx % 2 === 1) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(MARGIN_X, y, CONTENT_W, rowH);
      }

      let x = MARGIN_X;
      PANEL_EXPORT_HEADERS.forEach((_, colIdx) => {
        const w = colWidths[colIdx];
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, rowH);

        ctx.fillStyle = "#0f172a";
        ctx.font = cellFont;
        const lines = wrappedCells[colIdx];
        lines.forEach((line, li) => {
          ctx.fillText(line, x + 5, y + padY + li * lineH);
        });
        x += w;
      });

      y += rowH;
    });
    pages.push([canvas, ctx]);
  }

  if (options.includeQrLabels && panels.length > 0) {
    const qrPages = await renderQrPages(panels, { company, dateStr, qrMap: options.qrMap });
    pages.push(...qrPages);
  }

  const totalPages = pages.length;
  pages.forEach(([, pageCtx], idx) => {
    drawFooter(pageCtx, idx, totalPages, {
      company,
      title,
      dateStr,
      recordCount: rows.length,
    });
  });

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  pages.forEach(([pageCanvas], idx) => {
    if (idx > 0) doc.addPage("a4", "landscape");
    const imgData = pageCanvas.toDataURL("image/jpeg", 0.92);
    doc.addImage(imgData, "JPEG", 0, 0, 297, 210, undefined, "FAST");
  });

  const blob = doc.output("blob");
  return { blob, filename, pageCount: totalPages };
}

export async function downloadPanelPdfSmart(
  panels: AluminumFormworkPanel[],
  options: PanelPdfExportOptions = {}
): Promise<SmartDownloadResult> {
  const { blob, filename } = await buildPanelPdfBlob(panels, options);
  return downloadBlobSmart(blob, filename);
}

export async function downloadPanelPdf(
  panels: AluminumFormworkPanel[],
  options: PanelPdfExportOptions = {}
): Promise<string> {
  const result = await downloadPanelPdfSmart(panels, options);
  return result.filename;
}

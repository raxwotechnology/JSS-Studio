import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import brandLogoUrl from '../images/logo.jpg';
import { choosePaper } from '../store/paperDialogStore';
import { getPaper } from './paperSizes';
import { SYSTEM_CONTACT } from './systemContact';

// JSS Studio Brand Palette for reports
const BRAND = {
    navyHex: 'FF0F2744',      // Deep Navy
    navyRgb: [15, 39, 68],
    blueHex: 'FF1E3A8A',      // System Primary Blue-900
    blueRgb: [30, 58, 138],
    orangeHex: 'FFEA6A12',    // Accent Orange
    orangeRgb: [234, 106, 18],
    softBgHex: 'FFF4F7FB',    // Soft Navy-tinted alternate row
    softBgRgb: [244, 247, 251],
    borderHex: 'FFDCE4EE',
    borderRgb: [220, 228, 238],
    mutedRgb: [100, 116, 139],
    textRgb: [15, 23, 42],
};

const logoCache = new Map();

/**
 * Loads a logo and trims excessive white margins via offscreen canvas
 * so it sits crisply inside the PDF header badge.
 */
const loadLogo = (src) => {
    if (logoCache.has(src)) return logoCache.get(src);
    const promise = new Promise((resolve) => {
        try {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const w = img.naturalWidth || img.width;
                    const h = img.naturalHeight || img.height;
                    const srcCanvas = document.createElement('canvas');
                    srcCanvas.width = w;
                    srcCanvas.height = h;
                    const sctx = srcCanvas.getContext('2d');
                    sctx.fillStyle = '#FFFFFF';
                    sctx.fillRect(0, 0, w, h);
                    sctx.drawImage(img, 0, 0);

                    const { data } = sctx.getImageData(0, 0, w, h);
                    let minX = w, minY = h, maxX = 0, maxY = 0;
                    for (let y = 0; y < h; y += 1) {
                        for (let x = 0; x < w; x += 1) {
                            const idx = (y * w + x) * 4;
                            const r = data[idx];
                            const g = data[idx + 1];
                            const b = data[idx + 2];
                            if (r < 245 || g < 245 || b < 245) {
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }

                    if (maxX <= minX || maxY <= minY) {
                        resolve({ dataUrl: srcCanvas.toDataURL('image/jpeg', 0.92), aspect: w / h });
                        return;
                    }

                    const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.06);
                    const sx = Math.max(0, minX - pad);
                    const sy = Math.max(0, minY - pad);
                    const sw = Math.min(w - sx, maxX - minX + pad * 2);
                    const sh = Math.min(h - sy, maxY - minY + pad * 2);

                    const outCanvas = document.createElement('canvas');
                    outCanvas.width = sw;
                    outCanvas.height = sh;
                    const octx = outCanvas.getContext('2d');
                    octx.fillStyle = '#FFFFFF';
                    octx.fillRect(0, 0, sw, sh);
                    octx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

                    resolve({ dataUrl: outCanvas.toDataURL('image/jpeg', 0.94), aspect: sw / sh });
                } catch {
                    resolve(null);
                }
            };
            img.onerror = () => resolve(null);
            img.src = src;
        } catch {
            resolve(null);
        }
    });
    logoCache.set(src, promise);
    return promise;
};

const sanitizeSheetName = (name) =>
    String(name || 'Report')
        .replace(/[\\/*?:[\]]/g, '')
        .slice(0, 31) || 'Report';

const THIN_BORDER = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const KPI_BORDER = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_BORDER = {
    top: { style: 'thin', color: { argb: BRAND.navyHex } },
    left: { style: 'thin', color: { argb: 'FF234167' } },
    bottom: { style: 'medium', color: { argb: BRAND.orangeHex } },
    right: { style: 'thin', color: { argb: 'FF234167' } },
};

const isNumericHeader = (h) =>
    /\(lkr\)|price|cost|value|amount|balance|total|reserved|available/i.test(String(h || ''));

const isCenterHeader = (h) =>
    /^status$|^code$|profit|\(%\)|^sku$/i.test(String(h || '').trim());

const parseNumericValue = (val) => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
        const cleaned = val.trim().replace(/,/g, '');
        if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
            const num = Number(cleaned);
            if (Number.isFinite(num)) return num;
        }
    }
    return null;
};

const formatPdfCell = (header, raw) => {
    const num = isNumericHeader(header) ? parseNumericValue(raw) : null;
    return num === null
        ? String(raw ?? '')
        : num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const triggerDownload = (buffer, filename) => {
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Export structured report data to a cleanly styled multi-sheet .xlsx workbook
 * Opens directly on the main data table with borders, colors, auto-filter, and frozen headers.
 */
export const exportReportToExcel = async ({
    title = 'Report',
    subtitle = '',
    filename = 'report',
    companyName = 'JSS Studio',
    summary = [],
    sheets = [],
}) => {
    const wb = new ExcelJS.Workbook();
    wb.creator = companyName;
    wb.created = new Date();

    const generatedText = `Generated: ${new Date().toLocaleString('en-LK')}`;
    const fullSubtitle = [title, subtitle, generatedText].filter(Boolean).join('   •   ');

    // ── Main Data Sheets FIRST (so Excel opens directly on the table) ──
    sheets.forEach((sheet, sheetIdx) => {
        const headers = sheet.headers || [];
        const rows = sheet.rows || [];
        const colCount = Math.max(1, headers.length);
        const wsName = sanitizeSheetName(sheet.name || `Sheet${sheetIdx + 1}`);
        const ws = wb.addWorksheet(wsName, {
            pageSetup: {
                orientation: 'landscape',
                paperSize: 9, // A4
                fitToPage: true,
                fitToWidth: 1,
                fitToHeight: 0,
                margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
            },
        });

        // Row 1: Company Banner
        const titleRow = ws.addRow([companyName.toUpperCase()]);
        titleRow.height = 30;
        ws.mergeCells(1, 1, 1, colCount);
        const titleCell = ws.getCell(1, 1);
        titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.navyHex } };
        titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        // Row 2: Report Subtitle Bar (Brand Orange accent)
        const subRow = ws.addRow([fullSubtitle]);
        subRow.height = 22;
        ws.mergeCells(2, 1, 2, colCount);
        const subCell = ws.getCell(2, 1);
        subCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
        subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.orangeHex } };
        subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        // Row 3: Spacer
        const sp1 = ws.addRow([]);
        sp1.height = 8;

        // Rows 4–5: KPI Summary Cards (on first sheet when summary is provided)
        if (sheetIdx === 0 && summary.length > 0) {
            const kpis = summary.slice(0, Math.min(summary.length, colCount));
            const labelRowIdx = ws.rowCount + 1;
            const valueRowIdx = labelRowIdx + 1;
            const labelRow = ws.addRow(new Array(colCount).fill(''));
            const valueRow = ws.addRow(new Array(colCount).fill(''));
            labelRow.height = 18;
            valueRow.height = 24;

            const baseSpan = Math.floor(colCount / kpis.length);
            let remainder = colCount % kpis.length;
            let startCol = 1;

            kpis.forEach((kpi) => {
                const span = baseSpan + (remainder > 0 ? 1 : 0);
                if (remainder > 0) remainder -= 1;
                const endCol = Math.min(colCount, startCol + span - 1);

                if (endCol > startCol) {
                    ws.mergeCells(labelRowIdx, startCol, labelRowIdx, endCol);
                    ws.mergeCells(valueRowIdx, startCol, valueRowIdx, endCol);
                }

                for (let c = startCol; c <= endCol; c += 1) {
                    const lc = ws.getCell(labelRowIdx, c);
                    lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
                    lc.border = KPI_BORDER;
                    const vc = ws.getCell(valueRowIdx, c);
                    vc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
                    vc.border = KPI_BORDER;
                }

                const lCell = ws.getCell(labelRowIdx, startCol);
                lCell.value = String(kpi.label || '').toUpperCase();
                lCell.font = { name: 'Calibri', size: 8, bold: true, color: { argb: 'FF64748B' } };
                lCell.alignment = { vertical: 'middle', horizontal: 'center' };

                const vCell = ws.getCell(valueRowIdx, startCol);
                const numericVal = parseNumericValue(kpi.value);
                vCell.value = numericVal !== null ? numericVal : String(kpi.value ?? '—');
                vCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
                vCell.alignment = { vertical: 'middle', horizontal: 'center' };

                startCol = endCol + 1;
            });

            const sp2 = ws.addRow([]);
            sp2.height = 10;
        }

        // Table Header Row
        const headerRowNumber = ws.rowCount + 1;
        const headerRow = ws.addRow(headers);
        headerRow.height = 28;
        headers.forEach((h, cIdx) => {
            const cell = headerRow.getCell(cIdx + 1);
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.navyHex } };
            cell.border = HEADER_BORDER;
            cell.alignment = {
                vertical: 'middle',
                horizontal: isNumericHeader(h)
                    ? 'right'
                    : isCenterHeader(h)
                    ? 'center'
                    : 'left',
                wrapText: true,
            };
        });

        // Data Rows
        rows.forEach((rowData, rIdx) => {
            const isAlt = rIdx % 2 === 1;
            const bgColor = isAlt ? BRAND.softBgHex : 'FFFFFFFF';
            const processed = headers.map((h, cIdx) => {
                const raw = rowData[cIdx];
                if (isNumericHeader(h)) {
                    const num = parseNumericValue(raw);
                    if (num !== null) return num;
                }
                return raw ?? '';
            });

            const dataRow = ws.addRow(processed);
            dataRow.height = 22;

            headers.forEach((h, cIdx) => {
                const cell = dataRow.getCell(cIdx + 1);
                const val = processed[cIdx];
                const isStatusCol = /^status$/i.test(String(h || '').trim());
                const isProfitCol = /profit/i.test(String(h || ''));
                const isNum = typeof val === 'number';

                let fontColor = 'FF1E293B';
                let bold = false;

                if (isStatusCol) {
                    const sv = String(val).toLowerCase();
                    if (['active', 'in stock', 'paid', 'cleared'].includes(sv)) {
                        fontColor = 'FF15803D';
                        bold = true;
                    } else if (['inactive', 'discontinued', 'out of stock', 'critical', 'overdue', 'cancelled'].includes(sv)) {
                        fontColor = 'FFB91C1C';
                        bold = true;
                    } else if (['draft', 'low', 'pending'].includes(sv)) {
                        fontColor = 'FFB45309';
                        bold = true;
                    }
                } else if (isProfitCol) {
                    const pv = parseFloat(String(val));
                    if (!Number.isNaN(pv)) {
                        fontColor = pv > 0 ? 'FF15803D' : pv < 0 ? 'FFB91C1C' : 'FF475569';
                        bold = true;
                    }
                }

                cell.font = { name: 'Calibri', size: 9.5, bold, color: { argb: fontColor } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = THIN_BORDER;
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: isNum || isNumericHeader(h)
                        ? 'right'
                        : isCenterHeader(h)
                        ? 'center'
                        : 'left',
                    wrapText: false,
                };
                if (isNum) {
                    cell.numFmt = '#,##0.00';
                }
            });
        });

        // Footer Row (Record Count)
        const lastDataRowNumber = ws.rowCount;
        const footerRow = ws.addRow(new Array(colCount).fill(''));
        footerRow.height = 22;
        ws.mergeCells(footerRow.number, 1, footerRow.number, colCount);
        for (let c = 1; c <= colCount; c += 1) {
            const fc = footerRow.getCell(c);
            fc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            fc.border = {
                top: { style: 'thin', color: { argb: BRAND.orangeHex } },
                left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            };
        }
        const footerCell = footerRow.getCell(1);
        footerCell.value = `Total Records: ${rows.length}   •   ${SYSTEM_CONTACT}`;
        footerCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF334155' } };
        footerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        // AutoFilter & Frozen Header
        if (headers.length > 0 && rows.length > 0) {
            ws.autoFilter = {
                from: { row: headerRowNumber, column: 1 },
                to: { row: lastDataRowNumber, column: colCount },
            };
        }
        ws.views = [{ state: 'frozen', ySplit: headerRowNumber, showGridLines: true }];

        // Auto-fit column widths generously so nothing clips
        headers.forEach((h, cIdx) => {
            const headerLen = String(h || '').length;
            const maxDataLen = rows.reduce((m, r) => {
                const raw = r[cIdx];
                const str = raw === null || raw === undefined ? '' : String(raw);
                return Math.max(m, str.length);
            }, 0);
            ws.getColumn(cIdx + 1).width = Math.min(44, Math.max(13, headerLen + 5, maxDataLen + 4));
        });
    });

    // ── Styled Summary Tab (appended LAST so Excel opens on the data table) ──
    if (summary.length > 0) {
        const wsSummary = wb.addWorksheet('Summary', {
            views: [{ showGridLines: true }],
        });

        const sTitleRow = wsSummary.addRow([companyName.toUpperCase()]);
        sTitleRow.height = 30;
        wsSummary.mergeCells(1, 1, 1, 2);
        const sTitleCell = wsSummary.getCell(1, 1);
        sTitleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
        sTitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.navyHex } };
        sTitleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        const sSubRow = wsSummary.addRow([fullSubtitle]);
        sSubRow.height = 22;
        wsSummary.mergeCells(2, 1, 2, 2);
        const sSubCell = wsSummary.getCell(2, 1);
        sSubCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
        sSubCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.orangeHex } };
        sSubCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        wsSummary.addRow([]).height = 10;

        const shRow = wsSummary.addRow(['Metric', 'Value']);
        shRow.height = 25;
        [1, 2].forEach((col) => {
            const c = shRow.getCell(col);
            c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.navyHex } };
            c.border = HEADER_BORDER;
            c.alignment = { vertical: 'middle', horizontal: col === 2 ? 'right' : 'left', indent: col === 1 ? 1 : 0 };
        });

        summary.forEach((s, idx) => {
            const r = wsSummary.addRow([s.label, s.value ?? '—']);
            r.height = 22;
            const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
            [1, 2].forEach((col) => {
                const c = r.getCell(col);
                c.font = { name: 'Calibri', size: 10, bold: col === 2, color: { argb: 'FF0F172A' } };
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
                c.border = THIN_BORDER;
                c.alignment = { vertical: 'middle', horizontal: col === 2 ? 'right' : 'left', indent: col === 1 ? 1 : 0 };
            });
        });

        wsSummary.getColumn(1).width = 36;
        wsSummary.getColumn(2).width = 30;
    }

    const buffer = await wb.xlsx.writeBuffer();
    triggerDownload(buffer, `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

/**
 * Export structured report data to a clean, brand-matched PDF template
 * featuring the JSS Studio logo and navy/orange color palette.
 *
 * Asks for the paper size unless `page` ({ paper, orientation }) is given.
 * Resolves to true when the file is saved, false if the user cancels.
 */
export const exportReportToPdf = async ({
    title = 'Business Report',
    subtitle = '',
    filename = 'report',
    company = {},
    summary = [],
    sections = [],
    orientation = 'portrait',
    page,
}) => {
    const chosen = page || await choosePaper({ title: 'Download PDF', confirmLabel: 'Download PDF', orientation });
    if (!chosen) return false;

    // The logo from Settings, or the built-in one if none is set or it cannot be loaded
    const logo = (company.logo && await loadLogo(company.logo)) || await loadLogo(brandLogoUrl);
    const doc = new jsPDF({
        orientation: chosen.orientation,
        unit: 'mm',
        format: [getPaper(chosen.paper).width, getPaper(chosen.paper).height],
    });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    // The layout is drawn for A4; k resizes it for other papers. The limits keep small
    // paper readable and let wide tables use some of the extra room on large paper.
    const k = Math.min(1.25, Math.max(0.72, pageWidth / (chosen.orientation === 'landscape' ? 297 : 210)));
    const margin = 14 * k;

    // Writes one line of text, shrinking it if it is wider than maxWidth
    const fitText = (text, x, y, size, maxWidth, options) => {
        doc.setFontSize(size);
        const width = doc.getTextWidth(text);
        if (width > maxWidth) doc.setFontSize(Math.max(size * 0.6, (size * maxWidth) / width));
        const line = doc.getTextWidth(text) > maxWidth ? `${doc.splitTextToSize(text, maxWidth - 3 * k)[0]}...` : text;
        doc.text(line, x, y, options);
    };

    // ── Brand Header Banner (Deep Navy + Orange Accent) ──
    const bannerH = 36 * k;
    doc.setFillColor(...BRAND.navyRgb);
    doc.rect(0, 0, pageWidth, bannerH, 'F');
    doc.setFillColor(...BRAND.orangeRgb);
    doc.rect(0, bannerH, pageWidth, 2 * k, 'F');

    let textStartX = margin;

    if (logo?.dataUrl) {
        const boxH = 24 * k;
        const boxY = 6 * k;
        const innerPad = 1.8 * k;
        const maxW = 30 * k - innerPad * 2;
        const maxH = boxH - innerPad * 2;
        let imgW = maxW;
        let imgH = imgW / (logo.aspect || 1.25);
        if (imgH > maxH) {
            imgH = maxH;
            imgW = imgH * (logo.aspect || 1.25);
        }
        // White frame that follows the shape of the logo
        const boxW = imgW + innerPad * 2;
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(margin, boxY, boxW, boxH, 2.2 * k, 2.2 * k, 'F');
        const imgX = margin + (boxW - imgW) / 2;
        const imgY = boxY + (boxH - imgH) / 2;
        doc.addImage(logo.dataUrl, 'JPEG', imgX, imgY, imgW, imgH);
        textStartX = margin + boxW + 5 * k;
    }

    const headerWidth = pageWidth - margin - textStartX;

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    fitText((company.name || 'JSS Studio').toUpperCase(), textStartX, 13.5 * k, 14.5 * k, headerWidth);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    const contactLine = [company.address, company.phone ? `Tel: ${company.phone}` : '', company.email]
        .filter(Boolean)
        .join('  |  ');
    if (contactLine) {
        fitText(contactLine, textStartX, 19 * k, 8.2 * k, headerWidth);
    }

    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.2);
    doc.setGState?.(new doc.GState({ opacity: 0.18 }));
    doc.line(textStartX, 22.5 * k, pageWidth - margin, 22.5 * k);
    doc.setGState?.(new doc.GState({ opacity: 1 }));

    // Title on the left with the subtitle on the right, or under it when both do not fit
    const rightText = subtitle || `Generated: ${new Date().toLocaleDateString('en-LK')}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2 * k);
    const rightWidth = doc.getTextWidth(rightText);
    doc.setFontSize(11 * k);
    const oneLine = doc.getTextWidth(title) + rightWidth + 4 * k <= headerWidth;

    doc.setTextColor(255, 255, 255);
    fitText(title, textStartX, (oneLine ? 29 : 27.5) * k, 11 * k, headerWidth);
    doc.setTextColor(253, 186, 116); // Soft orange tint on dark navy
    if (oneLine) {
        fitText(rightText, pageWidth - margin, 29 * k, 8.2 * k, headerWidth, { align: 'right' });
    } else {
        fitText(rightText, textStartX, 32.5 * k, 8.2 * k, headerWidth);
    }

    let cursorY = bannerH + 9 * k;

    // ── Executive KPI Summary Boxes ──
    if (summary.length > 0) {
        const cols = Math.min(4, summary.length);
        const gap = 3.5 * k;
        const boxW = (pageWidth - margin * 2 - gap * (cols - 1)) / cols;
        const boxH = 17 * k;

        summary.slice(0, 4).forEach((kpi, i) => {
            const x = margin + i * (boxW + gap);
            const accent = i % 2 === 0 ? BRAND.navyRgb : BRAND.orangeRgb;

            doc.setFillColor(...BRAND.softBgRgb);
            doc.setDrawColor(...BRAND.borderRgb);
            doc.setLineWidth(0.25);
            doc.roundedRect(x, cursorY, boxW, boxH, 1.8 * k, 1.8 * k, 'FD');

            // Top accent bar
            doc.setFillColor(...accent);
            doc.rect(x, cursorY, boxW, 1.2 * k, 'F');

            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...BRAND.mutedRgb);
            fitText(String(kpi.label || '').toUpperCase(), x + 3.2 * k, cursorY + 6.5 * k, 6.8 * k, boxW - 6.4 * k);

            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...BRAND.navyRgb);
            fitText(String(kpi.value ?? '—'), x + 3.2 * k, cursorY + 13.5 * k, 10.5 * k, boxW - 6.4 * k);
        });
        cursorY += boxH + 7.5 * k;
    }

    // ── Table Sections ──
    sections.forEach((sec) => {
        if (cursorY > pageHeight - 30 * k) {
            doc.addPage();
            cursorY = 18 * k;
        }
        if (sec.title) {
            doc.setFillColor(...BRAND.orangeRgb);
            doc.rect(margin, cursorY - 3.6 * k, 1.5 * k, 4.6 * k, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5 * k);
            doc.setTextColor(...BRAND.navyRgb);
            doc.text(sec.title, margin + 3.2 * k, cursorY);
            cursorY += 3.5 * k;
        }

        const headers = sec.headers || [];
        const dynamicColumnStyles = { ...(sec.columnStyles || {}) };
        headers.forEach((h, idx) => {
            if (!dynamicColumnStyles[idx]) {
                if (isNumericHeader(h)) {
                    dynamicColumnStyles[idx] = { halign: 'right' };
                } else if (isCenterHeader(h)) {
                    dynamicColumnStyles[idx] = { halign: 'center' };
                }
            }
        });

        // Tables with many columns get smaller text, so numbers and words are not split over two lines
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8 * k);
        const neededWidth = headers.reduce((sum, h, idx) => {
            const words = [h, ...(sec.rows || []).map((r) => formatPdfCell(h, r[idx]))].flatMap((t) => String(t).split(/\s+/));
            // Very long words (such as emails) may still wrap
            const longest = Math.min(30 * k, Math.max(...words.map((w) => doc.getTextWidth(w))));
            return sum + longest + 5.4 * k;
        }, 0);
        const t = k * Math.min(1, Math.max(0.5, (pageWidth - margin * 2) / neededWidth));

        autoTable(doc, {
            startY: cursorY,
            head: [headers],
            body: sec.rows || [],
            margin: { left: margin, right: margin, top: margin, bottom: 15 * k },
            rowPageBreak: 'avoid',
            styles: {
                fontSize: 8 * t,
                cellPadding: 2.6 * t,
                textColor: BRAND.textRgb,
                lineColor: BRAND.borderRgb,
                lineWidth: 0.12,
                valign: 'middle',
            },
            headStyles: {
                fillColor: BRAND.navyRgb,
                textColor: [255, 255, 255],
                fontStyle: 'bold',
                fontSize: 8 * t,
                lineColor: BRAND.orangeRgb,
                lineWidth: { bottom: 0.5 },
            },
            alternateRowStyles: {
                fillColor: BRAND.softBgRgb,
            },
            columnStyles: dynamicColumnStyles,
            didParseCell: (data) => {
                // columnStyles only reach body cells, so line the headings up with their columns
                if (data.section === 'head') {
                    data.cell.styles.halign = dynamicColumnStyles[data.column.index]?.halign || 'left';
                    return;
                }
                if (data.section !== 'body') return;
                const header = String(headers[data.column.index] || '').trim();
                const val = String(data.cell.raw ?? '').toLowerCase();
                if (isNumericHeader(header)) {
                    data.cell.text = [formatPdfCell(header, data.cell.raw)];
                }
                if (/^status$/i.test(header)) {
                    if (['active', 'in stock', 'paid', 'cleared'].includes(val)) {
                        data.cell.styles.textColor = [21, 128, 61];
                        data.cell.styles.fontStyle = 'bold';
                    } else if (['inactive', 'discontinued', 'out of stock', 'critical', 'overdue', 'cancelled'].includes(val)) {
                        data.cell.styles.textColor = [185, 28, 28];
                        data.cell.styles.fontStyle = 'bold';
                    } else if (['draft', 'low', 'pending'].includes(val)) {
                        data.cell.styles.textColor = [180, 83, 9];
                        data.cell.styles.fontStyle = 'bold';
                    }
                } else if (/profit/i.test(header)) {
                    const num = parseFloat(val);
                    if (!Number.isNaN(num)) {
                        data.cell.styles.textColor = num > 0 ? [21, 128, 61] : num < 0 ? [185, 28, 28] : BRAND.mutedRgb;
                        data.cell.styles.fontStyle = 'bold';
                    }
                }
            },
        });

        cursorY = doc.lastAutoTable.finalY + 8 * k;
    });

    // ── Branded Page Footer ──
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p += 1) {
        doc.setPage(p);
        doc.setDrawColor(...BRAND.borderRgb);
        doc.setLineWidth(0.25);
        doc.line(margin, pageHeight - 11.5 * k, pageWidth - margin, pageHeight - 11.5 * k);

        const compLabel = company.name || 'JSS Studio';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5 * k);
        doc.setTextColor(...BRAND.navyRgb);
        doc.text(compLabel, margin, pageHeight - 7 * k);
        const compLabelW = doc.getTextWidth(compLabel);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...BRAND.mutedRgb);
        doc.text(
            `•  Generated ${new Date().toLocaleString('en-LK')}`,
            margin + compLabelW + 2.5 * k,
            pageHeight - 7 * k
        );
        doc.text(`${SYSTEM_CONTACT}  •  Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7 * k, { align: 'right' });
    }

    doc.save(`${filename}_${new Date().toISOString().slice(0, 10)}.pdf`);
    return true;
};

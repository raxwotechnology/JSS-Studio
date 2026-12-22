import ExcelJS from 'exceljs';

const BRAND_NAVY = 'FF0F2744';
const BRAND_ORANGE = 'FFEA6A12';
const SOFT_BG = 'FFF4F7FB';

const THIN_BORDER = {
    top: { style: 'thin', color: { argb: 'FFDCE4EE' } },
    left: { style: 'thin', color: { argb: 'FFDCE4EE' } },
    bottom: { style: 'thin', color: { argb: 'FFDCE4EE' } },
    right: { style: 'thin', color: { argb: 'FFDCE4EE' } },
};

const HEADER_BORDER = {
    top: { style: 'thin', color: { argb: BRAND_NAVY } },
    left: { style: 'thin', color: { argb: 'FF234167' } },
    bottom: { style: 'medium', color: { argb: BRAND_ORANGE } },
    right: { style: 'thin', color: { argb: 'FF234167' } },
};

const TEMPLATE_HEADERS = [
    'Product Name *',
    'Category *',
    'Brand',
    'Supplier',
    'Unit *',
    'Purchase Price (LKR)',
    'Sell Price (LKR) *',
    'Call Price (LKR)',
    'SKU',
    'Barcode',
    'Status',
];

const SAMPLE_NAME = 'e.g. Steel Hammer 16oz';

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
 * Generates and downloads a branded Excel template for importing products,
 * complete with Excel dropdown lists referencing existing Categories, Brands, Suppliers & Units.
 */
export const downloadProductImportTemplate = async ({
    categories = [],
    brands = [],
    suppliers = [],
    uoms = [],
    companyName = 'New Gunasinghe Hardware',
} = {}) => {
    const wb = new ExcelJS.Workbook();
    wb.creator = companyName;
    wb.created = new Date();

    const ws = wb.addWorksheet('Products Import', {
        views: [{ state: 'frozen', ySplit: 3, showGridLines: true }],
        pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    const colCount = TEMPLATE_HEADERS.length;

    // Row 1: Title Banner
    const r1 = ws.addRow([`${companyName.toUpperCase()} — PRODUCT IMPORT TEMPLATE`]);
    r1.height = 30;
    ws.mergeCells(1, 1, 1, colCount);
    const c1 = ws.getCell(1, 1);
    c1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_NAVY } };
    c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    // Row 2: Instructions Banner
    const r2 = ws.addRow([
        'Fill products from Row 5 downwards (Row 4 is a sample — replace or delete it). Required: Product Name, Category, Unit, Sell Price. New Categories/Brands are auto-created.',
    ]);
    r2.height = 22;
    ws.mergeCells(2, 1, 2, colCount);
    const c2 = ws.getCell(2, 1);
    c2.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_ORANGE } };
    c2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    // Row 3: Column Headers
    const headerRow = ws.addRow(TEMPLATE_HEADERS);
    headerRow.height = 28;
    TEMPLATE_HEADERS.forEach((h, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_NAVY } };
        cell.border = HEADER_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    // Row 4: Sample Row (ignored automatically during import if left untouched)
    const sampleCat = categories[0]?.name || 'General';
    const sampleBrand = brands[0]?.name || '';
    const sampleSup = suppliers[0]?.displayName || '';
    const sampleUnit = uoms[0]?.symbol || 'pcs';
    const sampleRow = ws.addRow([
        SAMPLE_NAME,
        sampleCat,
        sampleBrand,
        sampleSup,
        sampleUnit,
        1000,
        1250,
        1300,
        'HAM-16',
        '',
        'active',
    ]);
    sampleRow.height = 22;
    for (let c = 1; c <= colCount; c += 1) {
        const cell = sampleRow.getCell(c);
        cell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF64748B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: [6, 7, 8].includes(c) ? 'right' : 'left' };
        if ([6, 7, 8].includes(c)) cell.numFmt = '#,##0.00';
    }

    // Format blank entry rows (5–104) with crisp light borders so it looks like a ready-to-fill table
    for (let r = 5; r <= 104; r += 1) {
        const row = ws.getRow(r);
        row.height = 21;
        const bg = r % 2 === 0 ? SOFT_BG : 'FFFFFFFF';
        for (let c = 1; c <= colCount; c += 1) {
            const cell = row.getCell(c);
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
            cell.border = THIN_BORDER;
            cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
            cell.alignment = { vertical: 'middle', horizontal: [6, 7, 8].includes(c) ? 'right' : 'left' };
            if ([6, 7, 8].includes(c)) cell.numFmt = '#,##0.00';
        }
    }

    // Column Widths
    const widths = [28, 20, 18, 22, 12, 20, 18, 17, 15, 17, 14];
    widths.forEach((w, i) => {
        ws.getColumn(i + 1).width = w;
    });

    // Reference Lists Sheet for Excel Dropdowns
    const wsRef = wb.addWorksheet('Reference Lists');
    const refHeaders = ['Categories', 'Brands', 'Suppliers', 'Units', 'Statuses'];
    const refHeaderRow = wsRef.addRow(refHeaders);
    refHeaderRow.height = 24;
    refHeaders.forEach((_, i) => {
        const cell = refHeaderRow.getCell(i + 1);
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_NAVY } };
        cell.border = HEADER_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    const catNames = [...new Set(categories.map((c) => c.name).filter(Boolean))];
    const brandNames = [...new Set(brands.map((b) => b.name).filter(Boolean))];
    const supNames = [...new Set(suppliers.map((s) => s.displayName).filter(Boolean))];
    const unitNames = [...new Set(uoms.map((u) => u.symbol).filter(Boolean))];
    const statusNames = ['active', 'inactive', 'draft', 'discontinued'];

    const maxLen = Math.max(catNames.length, brandNames.length, supNames.length, unitNames.length, statusNames.length);
    for (let i = 0; i < maxLen; i += 1) {
        const rr = wsRef.addRow([
            catNames[i] || '',
            brandNames[i] || '',
            supNames[i] || '',
            unitNames[i] || '',
            statusNames[i] || '',
        ]);
        rr.height = 20;
        for (let c = 1; c <= 5; c += 1) {
            rr.getCell(c).border = THIN_BORDER;
        }
    }
    [24, 22, 26, 14, 16].forEach((w, i) => {
        wsRef.getColumn(i + 1).width = w;
    });

    // Attach Excel dropdown data validations (rows 4–200)
    const addListValidation = (colIdx, refColLetter, count) => {
        if (count <= 0) return;
        const formula = `'Reference Lists'!$${refColLetter}$2:$${refColLetter}$${count + 1}`;
        for (let r = 4; r <= 200; r += 1) {
            ws.getCell(r, colIdx).dataValidation = {
                type: 'list',
                allowBlank: true,
                formulae: [formula],
            };
        }
    };
    addListValidation(2, 'A', catNames.length);
    addListValidation(3, 'B', brandNames.length);
    addListValidation(4, 'C', supNames.length);
    addListValidation(5, 'D', unitNames.length);
    for (let r = 4; r <= 200; r += 1) {
        ws.getCell(r, 11).dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: ['"active,inactive,draft,discontinued"'],
        };
    }

    const buffer = await wb.xlsx.writeBuffer();
    triggerDownload(buffer, `product-import-template.xlsx`);
};

const getCellString = (val) => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'object') {
        if (val.text !== undefined) return String(val.text).trim();
        if (val.result !== undefined) return String(val.result).trim();
        if (Array.isArray(val.richText)) {
            return val.richText.map((t) => t.text || '').join('').trim();
        }
    }
    return String(val).trim();
};

const normalizeHeader = (h) =>
    String(h || '')
        .toLowerCase()
        .replace(/[*()]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

const mapHeaderKey = (norm) => {
    if (/^product name|^name$/.test(norm)) return 'name';
    if (/^category/.test(norm)) return 'categoryName';
    if (/^brand/.test(norm)) return 'brandName';
    if (/^supplier/.test(norm)) return 'supplierName';
    if (/^unit|uom/.test(norm)) return 'unitOfMeasure';
    if (/purchase price|buying price|^cost/.test(norm)) return 'purchasePrice';
    if (/sell price|selling price|base price|^price/.test(norm)) return 'basePrice';
    if (/call price/.test(norm)) return 'callPrice';
    if (/^sku/.test(norm)) return 'sku';
    if (/barcode/.test(norm)) return 'barcode';
    if (/^status/.test(norm)) return 'status';
    return null;
};

/**
 * Parses an uploaded .xlsx file filled from the Product Import Template.
 */
export const parseProductImportExcel = async (file) => {
    const arrayBuffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    const ws = wb.getWorksheet('Products Import') || wb.worksheets[0];
    if (!ws) throw new Error('Excel file has no sheets');

    // Locate the header row (scans first 10 rows)
    let headerRowNum = -1;
    let colMap = {};
    for (let r = 1; r <= Math.min(10, ws.rowCount); r += 1) {
        const row = ws.getRow(r);
        const found = {};
        row.eachCell({ includeEmpty: false }, (cell, colNum) => {
            const key = mapHeaderKey(normalizeHeader(getCellString(cell.value)));
            if (key) found[key] = colNum;
        });
        if (found.name) {
            headerRowNum = r;
            colMap = found;
            break;
        }
    }

    if (headerRowNum === -1) {
        throw new Error('Could not find "Product Name" column. Please use the provided Excel template.');
    }

    const parsed = [];
    for (let r = headerRowNum + 1; r <= ws.rowCount; r += 1) {
        const row = ws.getRow(r);
        const name = colMap.name ? getCellString(row.getCell(colMap.name).value) : '';
        const categoryName = colMap.categoryName ? getCellString(row.getCell(colMap.categoryName).value) : '';
        const brandName = colMap.brandName ? getCellString(row.getCell(colMap.brandName).value) : '';
        const supplierName = colMap.supplierName ? getCellString(row.getCell(colMap.supplierName).value) : '';
        const unitOfMeasure = colMap.unitOfMeasure ? getCellString(row.getCell(colMap.unitOfMeasure).value) : '';
        const rawPurchase = colMap.purchasePrice ? getCellString(row.getCell(colMap.purchasePrice).value).replace(/,/g, '') : '';
        const rawSell = colMap.basePrice ? getCellString(row.getCell(colMap.basePrice).value).replace(/,/g, '') : '';
        const rawCall = colMap.callPrice ? getCellString(row.getCell(colMap.callPrice).value).replace(/,/g, '') : '';
        const sku = colMap.sku ? getCellString(row.getCell(colMap.sku).value) : '';
        const barcode = colMap.barcode ? getCellString(row.getCell(colMap.barcode).value) : '';
        const statusRaw = colMap.status ? getCellString(row.getCell(colMap.status).value).toLowerCase() : '';

        // Skip completely empty rows
        if (!name && !categoryName && !rawSell && !sku) continue;
        // Skip untouched sample row
        if (name.toLowerCase() === SAMPLE_NAME.toLowerCase()) continue;

        const purchasePrice = rawPurchase === '' ? 0 : Number(rawPurchase);
        const basePrice = rawSell === '' ? NaN : Number(rawSell);
        const callPrice = rawCall === '' ? 0 : Number(rawCall);
        const status = ['active', 'inactive', 'draft', 'discontinued'].includes(statusRaw) ? statusRaw : 'active';

        parsed.push({
            _rowKey: `row-${r}`,
            rowNumber: r,
            name,
            categoryName,
            brandName,
            supplierName,
            unitOfMeasure: unitOfMeasure || 'pcs',
            purchasePrice: Number.isNaN(purchasePrice) ? 0 : Math.max(0, purchasePrice),
            basePrice: Number.isNaN(basePrice) ? '' : Math.max(0, basePrice),
            callPrice: Number.isNaN(callPrice) ? 0 : Math.max(0, callPrice),
            sku,
            barcode,
            status,
        });
    }

    return parsed;
};

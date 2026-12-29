// Paper sizes offered when printing or downloading a PDF. Sizes are in millimetres, portrait.
export const SHEET_PAPERS = [
    { value: 'A4', label: 'A4', width: 210, height: 297 },
    { value: 'A3', label: 'A3', width: 297, height: 420 },
    { value: 'A5', label: 'A5', width: 148, height: 210 },
    { value: 'Letter', label: 'Letter', width: 215.9, height: 279.4 },
    { value: 'Legal', label: 'Legal', width: 215.9, height: 355.6 },
];

// Receipt rolls have no fixed height: the page is made as long as the receipt.
// `margin` keeps the content inside the printable width of the print head.
export const ROLL_PAPERS = [
    { value: '80mm', label: '80mm roll', width: 80, margin: 4 },
    { value: '58mm', label: '58mm roll', width: 58, margin: 5 },
];

const ALL_PAPERS = [...SHEET_PAPERS, ...ROLL_PAPERS];

export const getPaper = (value) => ALL_PAPERS.find((p) => p.value === value) || SHEET_PAPERS[0];

export const isRoll = (paper) => !paper.height;

// 'report' = generated PDF, 'document' = printed page (invoice, payslip), 'receipt' = POS bill
export const papersFor = (kind) => (kind === 'receipt' ? [...ROLL_PAPERS, ...SHEET_PAPERS] : SHEET_PAPERS);

const storageKey = (kind) => `paperSize:${kind}`;

export const rememberPaper = (kind, value) => {
    try {
        localStorage.setItem(storageKey(kind), value);
    } catch {
        // Storage can be blocked; the choice is then just not remembered
    }
};

/**
 * Paper to preselect: the last one used on this computer, then the default from
 * Settings, then A4 (or an 80mm roll for receipts).
 */
export const defaultPaper = (kind, companyDefault) => {
    const allowed = papersFor(kind).map((p) => p.value);
    let last = null;
    try {
        last = localStorage.getItem(storageKey(kind));
    } catch {
        // Ignore blocked storage
    }
    if (allowed.includes(last)) return last;
    // 'A4' is what Settings holds when nobody has chosen, so it must not move receipts off the roll
    const companyFits = allowed.includes(companyDefault) && !(kind === 'receipt' && companyDefault === 'A4');
    return companyFits ? companyDefault : allowed[0];
};

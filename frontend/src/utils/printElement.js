import { choosePaper } from '../store/paperDialogStore';
import { getPaper, isRoll } from './paperSizes';

const ROOT_ID = 'print-root';
const SHEET_MARGIN = 10; // mm
const RECEIPT_WIDTH = 72; // mm, content width of an 80mm roll

const removePrintRoot = () => {
    document.getElementById(ROOT_ID)?.remove();
    document.body.classList.remove('printing');
};

/**
 * Prints one element on the given paper. A copy is placed directly under <body> and
 * everything else is hidden, so the sidebar and scroll areas cannot shift or cut it.
 *
 * kind 'document' fills the page width; 'receipt' keeps its narrow shape, centred on sheets.
 */
export const printElement = async (element, { kind = 'document', paper: paperValue, orientation = 'portrait' }) => {
    if (!element) return;
    removePrintRoot();

    const paper = getPaper(paperValue);
    const roll = isRoll(paper);
    // Text size follows the paper: A4 is the reference for sheets, 80mm for rolls
    let zoom = paper.width / 210;
    if (roll) zoom = paper.width === 80 ? 1 : 0.8;
    else if (kind === 'receipt') zoom *= 1.4;

    const root = document.createElement('div');
    root.id = ROOT_ID;
    root.className = kind === 'receipt' ? 'print-receipt' : 'print-document';
    root.style.zoom = zoom;

    const style = document.createElement('style');
    root.append(style, element.cloneNode(true));

    if (roll) root.style.width = `${(paper.width - paper.margin * 2) / zoom}mm`;
    else if (kind === 'receipt') root.style.width = `${RECEIPT_WIDTH}mm`;

    document.body.append(root);
    await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));

    if (roll) {
        // "80mm auto" is not valid CSS and browsers fall back to Letter, so set the real length
        const heightMm = Math.ceil((root.getBoundingClientRect().height * 25.4) / 96) + paper.margin * 2 + 2;
        style.textContent = `@page { size: ${paper.width}mm ${Math.max(heightMm, paper.width)}mm; margin: ${paper.margin}mm; }`;
    } else {
        const [w, h] = orientation === 'landscape' ? [paper.height, paper.width] : [paper.width, paper.height];
        style.textContent = `@page { size: ${w}mm ${h}mm; margin: ${SHEET_MARGIN}mm; }`;
    }

    document.body.classList.add('printing');
    window.addEventListener('afterprint', removePrintRoot, { once: true });
    window.print();
};

/** Asks for the paper size, then prints. */
export const choosePaperAndPrint = async (element, { kind = 'document', title }) => {
    const page = await choosePaper({ kind, title, confirmLabel: 'Print / Save PDF' });
    if (page) await printElement(element, { kind, ...page });
};

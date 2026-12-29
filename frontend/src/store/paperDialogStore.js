import { create } from 'zustand';

export const usePaperDialogStore = create(() => ({ request: null }));

/**
 * Asks the user for a paper size.
 * Resolves to { paper, orientation }, or null if they cancel.
 */
export const choosePaper = ({ kind = 'report', title, confirmLabel, orientation = 'portrait' }) =>
    new Promise((resolve) => {
        usePaperDialogStore.getState().request?.finish(null);
        const finish = (result) => {
            usePaperDialogStore.setState({ request: null });
            resolve(result);
        };
        usePaperDialogStore.setState({ request: { id: Date.now(), kind, title, confirmLabel, orientation, finish } });
    });

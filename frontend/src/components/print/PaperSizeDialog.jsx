import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import Button from '../ui/Button';
import { usePaperDialogStore } from '../../store/paperDialogStore';
import { defaultPaper, getPaper, isRoll, papersFor, rememberPaper } from '../../utils/paperSizes';

const optionClass = (selected) =>
    `border rounded-lg text-center cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-primary-500 ${
        selected
            ? 'border-primary-600 bg-primary-50 text-primary-700'
            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
    }`;

function Dialog({ request }) {
    const queryClient = useQueryClient();
    const { kind, title, confirmLabel, finish } = request;
    const [paper, setPaper] = useState(() =>
        defaultPaper(kind, queryClient.getQueryData(['company-settings'])?.data?.formatting?.paperSize)
    );
    const [orientation, setOrientation] = useState(request.orientation);
    const roll = isRoll(getPaper(paper));

    useEffect(() => {
        // Runs before other Escape handlers, so a window underneath this one stays open
        const handleEsc = (e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            finish(null);
        };
        window.addEventListener('keydown', handleEsc, true);
        return () => window.removeEventListener('keydown', handleEsc, true);
    }, [finish]);

    const handleSubmit = (e) => {
        e.preventDefault();
        rememberPaper(kind, paper);
        finish({ paper, orientation: roll ? 'portrait' : orientation });
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50"
            onClick={() => finish(null)}
        >
            <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="paper-dialog-title"
                className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[92vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSubmit}
            >
                <h2 id="paper-dialog-title" className="px-6 py-4 border-b border-gray-200 text-lg font-semibold text-gray-900">
                    {title}
                </h2>

                <div className="p-6 space-y-5">
                    <fieldset>
                        <legend className="text-sm font-medium text-gray-700 mb-2">Paper size</legend>
                        <div className="grid grid-cols-3 gap-2">
                            {papersFor(kind).map((p) => (
                                <label key={p.value} className={`${optionClass(paper === p.value)} px-2 py-2.5`}>
                                    <input
                                        type="radio"
                                        name="paper"
                                        className="sr-only"
                                        checked={paper === p.value}
                                        onChange={() => setPaper(p.value)}
                                        autoFocus={paper === p.value}
                                    />
                                    <span className="block text-sm font-semibold">{p.label}</span>
                                    <span className="block text-xs text-gray-500">
                                        {isRoll(p) ? 'Receipt printer' : `${Math.round(p.width)} × ${Math.round(p.height)} mm`}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    {!roll && (
                        <fieldset>
                            <legend className="text-sm font-medium text-gray-700 mb-2">Orientation</legend>
                            <div className="grid grid-cols-2 gap-2">
                                {['portrait', 'landscape'].map((o) => (
                                    <label key={o} className={`${optionClass(orientation === o)} py-2 text-sm font-medium capitalize`}>
                                        <input
                                            type="radio"
                                            name="orientation"
                                            className="sr-only"
                                            checked={orientation === o}
                                            onChange={() => setOrientation(o)}
                                        />
                                        {o}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    )}

                    <p className="text-xs text-gray-500">
                        The content is resized to fit the page.
                        {kind !== 'report' && ' In the print window, keep the same paper size, or choose "Save as PDF" to download.'}
                    </p>
                </div>

                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => finish(null)}>Cancel</Button>
                    <Button type="submit">{confirmLabel}</Button>
                </div>
            </form>
        </div>,
        document.body
    );
}

export default function PaperSizeDialog() {
    const request = usePaperDialogStore((s) => s.request);
    return request ? <Dialog key={request.id} request={request} /> : null;
}

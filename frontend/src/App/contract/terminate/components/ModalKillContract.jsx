import { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';
import NameSelect from '../../../settings/Name/components/NameSelect';

export default function ModalKillContract({ isOpen, onClose, onConfirm, customerName, contractNumber, error }) {
    const [killedBy, setKilledBy] = useState('');
    const [comment, setComment] = useState('');
    const [validationError, setValidationError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            setKilledBy('');
            setComment('');
            setValidationError('');
        } else if (isRendered) {
            setIsClosing(true);
            const timer = window.setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 180);
            return () => window.clearTimeout(timer);
        }
    }, [isOpen, isRendered]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !isSaving) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isSaving, onClose]);

    if (!isRendered) return null;

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!killedBy.trim() || !comment.trim()) {
            setValidationError('Please select Kill Contract By and enter a comment.');
            return;
        }

        setIsSaving(true);
        setValidationError('');
        try {
            await onConfirm({ killedBy: killedBy.trim(), comment: comment.trim() });
        } finally {
            setIsSaving(false);
        }
    };

    const handleClose = () => {
        if (!isSaving) onClose();
    };

    return (
        <div
            className={`fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}
            onClick={handleClose}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="kill-contract-title"
                className={`w-full max-w-lg overflow-visible rounded-2xl border border-gray-100 bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div>
                        <h2 id="kill-contract-title" className="text-base font-bold text-gray-800">Kill Contract</h2>
                        <p className="mt-1 text-xs text-gray-500">{customerName || 'Contract'} · {contractNumber || '—'}</p>
                    </div>
                    <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-50" aria-label="Close">
                        <MdClose className="text-xl" />
                    </button>
                </header>

                <form onSubmit={handleSubmit}>
                    <div className="space-y-4 p-6">
                        <p className="text-sm text-gray-700">This will move the contract to Kill Contract history and release its contract number for reuse.</p>
                        {(validationError || error) && (
                            <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-600">
                                {validationError || error}
                            </p>
                        )}
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-gray-700">Kill Contract By</span>
                            <NameSelect
                                value={killedBy}
                                onChange={setKilledBy}
                                disabled={isSaving}
                                placeholder="Select Kill Contract By"
                            />
                        </label>
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-gray-700">Comment</span>
                            <textarea
                                value={comment}
                                onChange={(event) => setComment(event.target.value)}
                                rows={3}
                                disabled={isSaving}
                                placeholder="Enter the reason for killing this contract"
                                className="w-full resize-y rounded-md border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                            />
                        </label>
                    </div>
                    <footer className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-6 py-3.5">
                        <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                            Cancel
                        </button>
                        <button type="submit" disabled={isSaving} className="rounded-md bg-red-700 px-5 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50">
                            {isSaving ? 'Killing…' : 'Kill Contract'}
                        </button>
                    </footer>
                </form>
            </section>
        </div>
    );
}

import { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';

const ACTION_LABELS = {
    reject: { title: 'Reject', verb: 'reject' },
    failed: { title: 'Mark as Failed', verb: 'mark as failed' },
    cancel: { title: 'Cancel', verb: 'cancel' },
};

export default function ModalConfirmApprovalAction({ isOpen, onClose, onConfirm, actionType, customerName }) {
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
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
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isRendered) return null;

    const actionLabel = ACTION_LABELS[actionType] || { title: 'Continue', verb: 'continue' };

    return (
        <div
            className={`fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}
            onClick={onClose}
        >
            <div
                className={`w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div>
                        <h2 className="text-base font-bold text-gray-800">Confirm {actionLabel.title}</h2>
                        <p className="mt-1 text-xs text-gray-500">{customerName || 'Contract'}</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Close">
                        <MdClose className="text-xl" />
                    </button>
                </div>
                <div className="p-6">
                    <p className="text-sm text-gray-700">
                        Are you sure you want to {actionLabel.verb} this contract? You will be asked to enter the required reason next.
                    </p>
                </div>
                <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-6 py-3.5">
                    <button type="button" onClick={onClose} className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100">
                        Cancel
                    </button>
                    <button type="button" onClick={onConfirm} className="rounded-md bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700">
                        Continue
                    </button>
                </div>
            </div>
        </div>
    );
}

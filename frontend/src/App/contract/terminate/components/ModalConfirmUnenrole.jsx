import { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';

export default function ModalConfirmUnenrole({
    isOpen,
    onClose,
    onConfirm,
    customerName,
    error,
    title = 'Terminate Contract',
    message = 'Unenrole this device and move the contract to the Unenrole Device list?',
    confirmText = 'Unenrole',
}) {
    const [isSaving, setIsSaving] = useState(false);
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
            if (event.key === 'Escape' && !isSaving) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isSaving, onClose]);

    if (!isRendered) return null;

    const handleConfirm = async () => {
        setIsSaving(true);
        try {
            await onConfirm();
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
            <div
                className={`w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div>
                        <h2 className="text-base font-bold text-gray-800">{title}</h2>
                        <p className="mt-1 text-xs text-gray-500">{customerName || 'Contract'}</p>
                    </div>
                    <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-50" aria-label="Close">
                        <MdClose className="text-xl" />
                    </button>
                </div>
                <div className="space-y-4 p-6">
                    <p className="text-sm text-gray-700">{message}</p>
                    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
                </div>
                <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-6 py-3.5">
                    <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="button" onClick={handleConfirm} disabled={isSaving} className="rounded-md bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                        {isSaving ? 'Saving…' : confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}

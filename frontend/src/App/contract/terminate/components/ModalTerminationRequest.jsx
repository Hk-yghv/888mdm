import { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';
import NameSelect from '../../../settings/Name/components/NameSelect';

const getTodayDate = () => {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(2, '0')}-${today.getFullYear()}`;
};

export default function ModalTerminationRequest({ isOpen, onClose, onConfirm, customerName, error }) {
    const [date, setDate] = useState(getTodayDate());
    const [officerName, setOfficerName] = useState('');
    const [description, setDescription] = useState('');
    const [validationError, setValidationError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            setDate(getTodayDate());
            setOfficerName('');
            setDescription('');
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
        if (!date.trim() || !officerName.trim() || !description.trim()) {
            setValidationError('Please enter the date, Terminate By, and description.');
            return;
        }

        setIsSaving(true);
        setValidationError('');
        try {
            await onConfirm({ date, officerName: officerName.trim(), description: description.trim() });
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
                className={`w-full max-w-lg overflow-visible rounded-2xl border border-gray-100 bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div>
                        <h2 className="text-base font-bold text-gray-800">Request Termination</h2>
                        <p className="mt-1 text-xs text-gray-500">{customerName || 'Contract'}</p>
                    </div>
                    <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50" aria-label="Close">
                        <MdClose className="text-xl" />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="space-y-4 p-6">
                        {(validationError || error) && (
                            <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-600">
                                {validationError || error}
                            </p>
                        )}
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-gray-700">Terminate Date</span>
                            <CustomDatePicker value={date} onChange={(value) => setDate(value)} />
                        </label>
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-gray-700">Terminate By</span>
                            <NameSelect
                                value={officerName}
                                onChange={setOfficerName}
                                disabled={isSaving}
                                placeholder="Select the name of the person requesting termination"
                            />
                        </label>
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-gray-700">Description Terminate</span>
                            <textarea
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                rows={3}
                                placeholder="Enter the termination description"
                                className="w-full resize-y rounded-md border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                            />
                        </label>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-6 py-3.5">
                        <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                            Cancel
                        </button>
                        <button type="submit" disabled={isSaving} className="rounded-md bg-blue-950 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                            {isSaving ? 'Submitting…' : 'Submit'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

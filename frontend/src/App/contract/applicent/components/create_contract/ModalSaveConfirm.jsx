import React, { useState, useEffect } from 'react';
import { MdClose } from 'react-icons/md';
import { FaSave, FaUserCheck, FaUserEdit } from 'react-icons/fa';
import NameSelect from '../../../../settings/Name/components/NameSelect';

const ModalSaveConfirm = ({ isOpen, onClose, onConfirm, customerName, initialCreateBy = '' }) => {
    const [createBy, setCreateBy] = useState(initialCreateBy);
    const [error, setError] = useState('');

    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            setCreateBy(initialCreateBy);
            setError('');
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 180);
            return () => clearTimeout(timer);
        }
    }, [isOpen, isRendered, initialCreateBy]);

    // Handle Escape key to close
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isRendered) return null;

    // Filter to allow ONLY letters (English & Khmer) and spaces
    const filterLettersOnly = (text) => {
        return text.replace(/[^a-zA-Z\u1780-\u17FF\s]/g, '');
    };

    const handleCreateByChange = (e) => {
        const lettersOnly = filterLettersOnly(e.target.value);
        setCreateBy(lettersOnly);
        if (error) setError('');
    };

    const handleSaveClick = async (e) => {
        if (e) e.preventDefault();
        if (!createBy.trim()) {
            setError('សូមបញ្ចូលឈ្មោះអ្នកបង្កើត (Create By)');
            return;
        }

        const saved = await onConfirm(createBy.trim());
        if (saved !== false) onClose();
    };

    const displayName = customerName && customerName.trim() !== ''
        ? customerName.trim()
        : 'អតិថិជននេះ (Unspecified Customer)';

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'
                }`}
            onClick={onClose}
        >
            {/* Modal Card */}
            <div
                className={`bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-100 overflow-hidden select-none ${isClosing ? 'animate-modal-out' : 'animate-modal'
                    }`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                        <div>
                            <h2 className="font-bold text-base text-gray-800 leading-tight">Confirm Save</h2>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 cursor-pointer transition"
                        title="Close"
                    >
                        <MdClose className="text-xl" />
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSaveClick}>
                    <div className="p-6 space-y-4 font-khmer">
                        <p className="text-sm text-gray-600 leading-relaxed">
                            តើអ្នកពិតជាចង់រក្សាទុកព័ត៌មានកុងត្រារបស់អតិថិជននេះមែនដែរឬទេ?
                        </p>

                        {/* Customer Name Display Card */}
                        <div className="p-3.5 flex items-center gap-3">

                            <div className="min-w-0 flex-1">
                                <span className="block text-[10px] font-semibold text-blue-800 uppercase tracking-wider">
                                    Customer Name
                                </span>
                                <span className="font-bold text-sm text-blue-950 truncate block">
                                    {displayName}
                                </span>
                            </div>
                        </div>

                        {error && (
                            <div className="p-2.5 rounded-[5px] bg-red-50 border border-red-200 text-red-600 text-xs font-khmer">
                                {error}
                            </div>
                        )}

                        {/* Input: Create By */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                    <span>Create By</span>
                                </label>
                            </div>
                            <NameSelect
                                value={createBy}
                                onChange={setCreateBy}
                                className="w-full"
                                autoFocus
                            />
                        </div>

                    </div>

                    {/* Footer Buttons */}
                    <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 bg-gray-50/70 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-[5px] border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold shadow-2xs transition duration-200 cursor-pointer active:scale-95"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex items-center gap-1.5 px-5 py-2 rounded-[5px] bg-blue-950 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm transition duration-200 cursor-pointer active:scale-95"
                        >
                            <FaSave className="text-xs" />
                            <span>Save</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ModalSaveConfirm;

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function ModalEditContractSys({ contract, onClose, onSave }) {
    const [contractSys, setContractSys] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        setContractSys(contract?.contractSys || contract?.disbursement?.contractSys || '');
        setError('');
    }, [contract]);

    const submit = async (event) => {
        event.preventDefault();
        if (saving || !contract) return;
        setSaving(true);
        setError('');
        try {
            await onSave(contract._id, contractSys.trim());
            onClose();
        } catch (requestError) {
            setError(requestError.message || 'Could not save Contract Sys.');
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
            <form
                onSubmit={submit}
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-contract-sys-title"
                className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl"
            >
                <h2 id="edit-contract-sys-title" className="text-lg font-bold text-gray-800">Contract Sys</h2>
                <p className="mt-1 text-sm text-gray-600">
                    {contract?.data?.nameEn || contract?.data?.nameKh || 'Customer'} · {contract?.contractNumber || 'Contract'}
                </p>
                <label className="mt-4 block text-sm font-medium text-gray-700">
                    Contract Sys
                    <input
                        type="text"
                        value={contractSys}
                        onChange={(event) => setContractSys(event.target.value)}
                        maxLength={100}
                        autoFocus
                        className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                </label>
                {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                        {saving ? 'Saving…' : 'Save'}
                    </button>
                </div>
            </form>
        </div>,
        document.body,
    );
}

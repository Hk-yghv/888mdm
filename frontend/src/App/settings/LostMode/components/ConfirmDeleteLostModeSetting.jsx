const ConfirmDeleteLostModeSetting = ({ target, deleting, onCancel, onConfirm }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true">
        <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-gray-800">Confirm Delete</h2>
            <p className="mt-2 text-sm text-gray-600">Delete <strong>{target.type === 'lost' ? target.item.code : target.type === 'bot' ? target.item.botSettingId : target.item.name}</strong>?</p>
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={deleting} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50">Cancel</button>
                <button type="button" onClick={onConfirm} disabled={deleting} className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete'}</button>
            </div>
        </div>
    </div>
);

export default ConfirmDeleteLostModeSetting;

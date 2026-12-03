const ConfirmDeleteSetting = ({ activeTab, setting, deleting, onCancel, onConfirm }) => (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-delete-setting-title">
        <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
            <h2 id="confirm-delete-setting-title" className="text-lg font-bold text-gray-800">បញ្ជាក់ការលុប {activeTab}</h2>
            <p className="mt-2 text-sm text-gray-600">តើអ្នកប្រាកដថាចង់លុប <strong>{setting.name || setting.settingId}</strong> មែនទេ?</p>
            <p className="mt-1 text-xs text-gray-500">ទិន្នន័យដែលត្រូវបានប្រើដោយការកំណត់ផ្សេង អាចមិនអនុញ្ញាតឱ្យលុបបានទេ។</p>
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={deleting} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                <button type="button" onClick={onConfirm} disabled={deleting} className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete'}</button>
            </div>
        </div>
    </div>
);

export default ConfirmDeleteSetting;

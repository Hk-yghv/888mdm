const ConfirmDeleteOrganization = ({ organization, deleting, onCancel, onConfirm }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true">
        <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-gray-800">Delete Organizational Chart Role</h2>
            <p className="mt-3 text-sm text-gray-600">
                Delete <strong>{organization.position}</strong> — {organization.teamMemberId?.name || 'Unknown member'}?
            </p>
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={deleting} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                <button type="button" onClick={onConfirm} disabled={deleting} className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete'}</button>
            </div>
        </div>
    </div>
);

export default ConfirmDeleteOrganization;

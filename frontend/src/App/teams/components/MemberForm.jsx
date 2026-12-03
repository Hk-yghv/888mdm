import { FaSave, FaTimes } from 'react-icons/fa';
import CustomSelect from '../../contract/applicent/components/create_contract/CustomSelect';

const MemberForm = ({ brands, editing, form, formError, saving, canSave, onClose, onFieldChange, onBrandChange, onSubmit }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true">
        <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[5px] bg-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                <h2 className="text-lg font-bold text-gray-800">{editing ? 'Edit' : 'Create'} Team Member</h2>
                <button type="button" onClick={onClose} disabled={saving} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close"><FaTimes /></button>
            </header>
            <form onSubmit={onSubmit} className="min-h-0 overflow-y-auto p-5">
                {formError && <p className="mb-4 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{formError}</p>}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID</label>
                        <input value={editing?.memberId || 'បង្កើតដោយស្វ័យប្រវត្តិ'} readOnly className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500" />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Brand <span className="text-red-500">*</span></label>
                        <CustomSelect
                            value={form.brandId}
                            onChange={onBrandChange}
                            options={brands.map((brand) => ({ value: brand._id, label: brand.name }))}
                            placeholder="-- Select Brand --"
                            disabled={!brands.length}
                        />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Name <span className="text-red-500">*</span></label>
                        <input value={form.name} onChange={onFieldChange('name')} maxLength="120" required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Position <span className="text-red-500">*</span></label>
                        <input value={form.position} onChange={onFieldChange('position')} maxLength="120" required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Phone Number <span className="text-red-500">*</span></label>
                        <input value={form.phoneNumber} onChange={onFieldChange('phoneNumber')} maxLength="50" required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Username <span className="text-red-500">*</span></label>
                        <input value={form.username} onChange={onFieldChange('username')} maxLength="100" required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                    </div>
                    <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Description</label>
                        <textarea value={form.description} onChange={onFieldChange('description')} maxLength="1000" rows="4" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                    </div>
                </div>
                <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 pt-4">
                    <button type="button" onClick={onClose} disabled={saving} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                    {canSave && <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><FaSave /> {saving ? 'Saving…' : 'Save'}</button>}
                </div>
            </form>
        </div>
    </div>
);

export default MemberForm;

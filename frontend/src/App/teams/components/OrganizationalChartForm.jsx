import { useRef, useState } from 'react';
import { FaSave, FaTimes } from 'react-icons/fa';
import CustomSelect from '../../contract/applicent/components/create_contract/CustomSelect';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const OrganizationalChartForm = ({
    members,
    organizations,
    editing,
    form,
    formError,
    saving,
    canSave,
    onClose,
    onMemberChange,
    onParentChange,
    onFieldChange,
    onImageChange,
    onSubmit,
}) => {
    const [readingImage, setReadingImage] = useState(false);
    const readingImageRef = useRef(false);
    const memberOptions = members.map((member) => ({
        value: member._id,
        label: `${member.name}${member.position ? ` — ${member.position}` : ''}`,
    }));
    const parentOptions = organizations
        .filter((organization) => organization._id !== editing?._id)
        .map((organization) => ({
            value: organization._id,
            label: `${organization.teamMemberId?.name || 'Unknown'} — ${organization.position}`,
        }));

    const processImageFile = async (file) => {
        if (!file) return;
        if (readingImageRef.current) return;
        if (!IMAGE_TYPES.includes(file.type)) {
            onImageChange('', 'Choose a JPEG, PNG, WebP, or GIF image.');
            return;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            onImageChange('', 'Image must be 5 MB or smaller.');
            return;
        }

        readingImageRef.current = true;
        setReadingImage(true);
        try {
            const imageData = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => typeof reader.result === 'string'
                    ? resolve(reader.result)
                    : reject(new Error('Could not read the selected image'));
                reader.onerror = () => reject(new Error('Could not read the selected image'));
                reader.readAsDataURL(file);
            });
            onImageChange(imageData, '');
        } catch (error) {
            onImageChange('', error.message || 'Could not read the selected image.');
        } finally {
            readingImageRef.current = false;
            setReadingImage(false);
        }
    };

    const handleImageChange = (event) => {
        const input = event.currentTarget;
        void processImageFile(input.files?.[0]).finally(() => {
            input.value = '';
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true">
            <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[5px] bg-white shadow-2xl">
                <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                    <h2 className="text-lg font-bold text-gray-800">{editing ? 'Edit' : 'Create'} Organizational Chart Role</h2>
                    <button type="button" onClick={onClose} disabled={saving} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close"><FaTimes /></button>
                </header>
                <form onSubmit={onSubmit} className="min-h-0 overflow-y-auto p-5">
                    {formError && <p className="mb-4 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{formError}</p>}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Team Member <span className="text-red-500">*</span></label>
                            <CustomSelect
                                value={form.teamMemberId}
                                onChange={onMemberChange}
                                options={memberOptions}
                                placeholder="-- Select Team Member --"
                                disabled={!members.length}
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Position / Role <span className="text-red-500">*</span></label>
                            <input value={form.position} onChange={onFieldChange('position')} maxLength="120" required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Reports To</label>
                            <CustomSelect
                                value={form.parentId}
                                onChange={onParentChange}
                                options={parentOptions}
                                placeholder="-- Top Level --"
                            />
                            <p className="mt-1 text-xs text-gray-500">For a position with two people, create each person separately and assign the same Reports To value.</p>
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Employee Photo</label>
                            <div className="flex items-center gap-4 rounded-[5px] border border-gray-200 bg-gray-50 p-3">
                                {form.imageData
                                    ? <img src={form.imageData} alt="Employee preview" className="h-20 w-20 rounded object-cover" />
                                    : <div className="flex h-20 w-20 items-center justify-center rounded bg-slate-200 text-xs text-slate-500">No Photo</div>}
                                <div>
                                    <input type="file" accept={IMAGE_TYPES.join(',')} onChange={handleImageChange} disabled={saving || readingImage} className="block text-xs text-gray-600" />
                                    <p className="mt-1 text-xs text-gray-500">JPEG, PNG, WebP, or GIF; maximum 5 MB.</p>
                                    {form.imageData && <button type="button" onClick={() => onImageChange('', '')} className="mt-2 text-xs font-semibold text-rose-600 hover:text-rose-800">Remove photo</button>}
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 pt-4">
                        <button type="button" onClick={onClose} disabled={saving || readingImage} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                        {canSave && <button type="submit" disabled={saving || readingImage} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><FaSave /> {saving ? 'Saving…' : 'Save'}</button>}
                    </div>
                </form>
            </div>
        </div>
    );
};

export default OrganizationalChartForm;

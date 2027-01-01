import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaBuilding, FaSave } from 'react-icons/fa';
import Route from '../../../../routes/Routes.json';
import { createBrand, getBrand, listBrands, updateBrand } from '../../../../services/brands';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';

const EMPTY_FORM = { code: '', name: '', description: '', dailyPenaltyAmount: '1', orderNum: '' };

const CreateBrand = () => {
    const navigate = useNavigate();
    const { brandId } = useParams();
    const isEditing = Boolean(brandId);
    const canPerform = usePageActionPermissions(isEditing ? Route.settings.editBrand : Route.settings.createBrand);
    const [form, setForm] = useState(EMPTY_FORM);
    const [existingId, setExistingId] = useState('');
    const [loading, setLoading] = useState(isEditing);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!brandId) {
            let current = true;
            listBrands({ order: 'desc' })
                .then((rows) => {
                    if (current) {
                        const nextOrderNum = rows.reduce((highest, brand) => Math.max(highest, Number(brand.orderNum) || 0), 0) + 1;
                        setForm((value) => ({ ...value, orderNum: nextOrderNum }));
                    }
                })
                .catch((requestError) => {
                    if (current) setError(requestError.message || 'Could not load the next Order num');
                });
            return () => { current = false; };
        }
        let current = true;
        getBrand(brandId)
            .then((brand) => {
                if (!current) return;
                setForm({
                    code: brand.code || '',
                    name: brand.name || '',
                    description: brand.description || '',
                    dailyPenaltyAmount: String(brand.dailyPenaltyAmount ?? 1),
                    orderNum: brand.orderNum || '',
                });
                setExistingId(brand.brandId || '');
            })
            .catch((requestError) => {
                if (current) setError(requestError.message || 'Could not load Brand');
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => { current = false; };
    }, [brandId]);

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setError('');
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        setError('');
        if (!form.code.trim() || !form.name.trim()) {
            setError('សូមបញ្ចូល Code និង Brand។');
            return;
        }
        if (!Number.isFinite(Number(form.dailyPenaltyAmount)) || Number(form.dailyPenaltyAmount) < 0) {
            setError('សូមបញ្ចូលចំនួនពិន័យក្នុងមួយថ្ងៃឱ្យត្រឹមត្រូវ។');
            return;
        }
        setConfirming(true);
    };

    const handleConfirm = async () => {
        setSaving(true);
        setError('');
        try {
            const saved = isEditing
                ? await updateBrand(brandId, form)
                : await createBrand(form);
            navigate(Route.settings.brandSubbrand, {
                replace: true,
                state: { message: `${isEditing ? 'បានកែប្រែ' : 'បានបង្កើត'} Brand ${saved.brandId} ដោយជោគជ័យ។` },
            });
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចរក្សាទុក Brand បានទេ។');
            setConfirming(false);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[5px] p-6 shadow-sm">
                <header className="flex shrink-0 items-center gap-3 border-b border-gray-200 pb-4 select-none">
                    <button
                        type="button"
                        onClick={() => navigate(Route.settings.brandSubbrand)}
                        className="cursor-pointer rounded-[5px] border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
                        aria-label="Back"
                    >
                        <FaArrowLeft className="text-sm" />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold leading-tight text-gray-800">{isEditing ? 'Edit Brand' : 'Create Brand'}</h1>
                    </div>
                </header>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 overflow-y-auto py-5 pb-8 pr-1">
                        {error && <p className="mb-5 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
                        <section className="space-y-5 animate-in fade-in duration-150">
                            <div className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-2">
                                <FaBuilding className="text-sm text-blue-600" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">Brand Information</h2>
                            </div>

                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID Brand</label>
                                    <input
                                        value={existingId || (isEditing ? 'Loading…' : 'បង្កើតដោយស្វ័យប្រវត្តិ')}
                                        readOnly
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Code <span className="text-red-500">*</span></label>
                                    <input
                                        value={form.code}
                                        onChange={updateField('code')}
                                        maxLength="50"
                                        required
                                        placeholder="ឧ. MDM"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm uppercase text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</label>
                                    <input type="number" min="1" step="1" value={form.orderNum} onChange={updateField('orderNum')} readOnly={!isEditing} required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Brand <span className="text-red-500">*</span></label>
                                    <input
                                        value={form.name}
                                        onChange={updateField('name')}
                                        maxLength="120"
                                        required
                                        placeholder="បញ្ចូលឈ្មោះ Brand"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Daily Late Penalty ($/day) <span className="text-red-500">*</span></label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={form.dailyPenaltyAmount}
                                        onChange={updateField('dailyPenaltyAmount')}
                                        required
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-gray-700">Description</label>
                                <textarea
                                    value={form.description}
                                    onChange={updateField('description')}
                                    maxLength="1000"
                                    rows="4"
                                    placeholder="បញ្ចូលពិពណ៌នា"
                                    className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                />
                            </div>
                        </section>
                    </div>

                    <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-gray-200 bg-white pt-4 select-none">
                        <button
                            type="button"
                            onClick={() => navigate(Route.settings.brandSubbrand)}
                            className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-gray-300 bg-gray-100 px-5 py-2 text-xs font-medium text-gray-800 transition hover:bg-gray-200"
                        >
                            Cancel
                        </button>
                        {canPerform(isEditing ? 'edit' : 'create') && (
                            <button
                                type="submit"
                                disabled={loading || saving}
                                className="flex cursor-pointer items-center gap-1.5 rounded-[5px] bg-blue-950 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <FaSave className="text-xs" />
                                {isEditing ? 'Save Changes' : 'Create'}
                            </button>
                        )}
                    </footer>
                </form>
            </div>

            {confirming && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-brand-title">
                    <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
                        <h2 id="confirm-brand-title" className="text-lg font-bold text-gray-800">បញ្ជាក់ {isEditing ? 'ការកែប្រែ' : 'ការបង្កើត Brand'}</h2>
                        <p className="mt-2 text-sm text-gray-600">Code: <strong>{form.code.toUpperCase()}</strong> · Brand: <strong>{form.name}</strong></p>
                        <p className="mt-2 text-sm text-gray-600">Late penalty: <strong>${Number(form.dailyPenaltyAmount || 0).toFixed(2)} / day</strong></p>
                        <p className="mt-2 text-xs text-gray-500">{isEditing ? 'ID Brand ដើមនឹងត្រូវបានរក្សាទុក។' : 'ID Brand នឹងត្រូវបានបង្កើតដោយស្វ័យប្រវត្តិនៅពេលបញ្ជាក់។'}</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setConfirming(false)} disabled={saving} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                            {canPerform(isEditing ? 'edit' : 'create') && <button type="button" onClick={handleConfirm} disabled={saving} className="rounded-[5px] bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">{saving ? 'Saving…' : 'Confirm'}</button>}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CreateBrand;

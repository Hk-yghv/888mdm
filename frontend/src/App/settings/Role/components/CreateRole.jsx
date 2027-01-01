import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaBuilding, FaSave } from 'react-icons/fa';
import Route from '../../../../routes/Routes.json';
import { createRole, getRole, listRoles, updateRole } from '../../../../services/roles';
import { listBrands } from '../../../../services/brands';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { filterCurrentBrandRecords, getCurrentBrandId } from '../../../../utils/currentBrand';

const EMPTY_FORM = {
    brandId: '',
    orderNum: '',
    code: '',
    name: '',
    userLimit: '',
    description: '',
};

const CreateRole = () => {
    const navigate = useNavigate();
    const { roleId } = useParams();
    const isEditing = Boolean(roleId);
    const canPerform = usePageActionPermissions(isEditing ? Route.settings.editRole : Route.settings.createRole);
    const currentBrandId = getCurrentBrandId();
    const [form, setForm] = useState(EMPTY_FORM);
    const [brands, setBrands] = useState([]);
    const [roles, setRoles] = useState([]);
    const [existingId, setExistingId] = useState('');
    const [loadingBrands, setLoadingBrands] = useState(true);
    const [loadingRole, setLoadingRole] = useState(isEditing);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [brandError, setBrandError] = useState('');
    const [roleLoadError, setRoleLoadError] = useState('');
    const [error, setError] = useState('');

    const loadBrands = useCallback(async () => {
        setLoadingBrands(true);
        setBrandError('');
        try {
            const [brandRows, roleRows] = await Promise.all([
                listBrands(),
                listRoles({ order: 'desc' }),
            ]);
            setBrands(brandRows);
            setRoles(roleRows);
        } catch (requestError) {
            setBrandError(requestError.message || 'Could not load Brands');
        } finally {
            setLoadingBrands(false);
        }
    }, []);

    useEffect(() => {
        loadBrands();
    }, [loadBrands]);

    useEffect(() => {
        if (!roleId) return undefined;
        let current = true;
        setLoadingRole(true);
        setRoleLoadError('');
        getRole(roleId)
            .then((role) => {
                if (!current) return;
                setExistingId(role.roleId || '');
                setForm({
                    brandId: role.brandId?._id || role.brandId || '',
                    orderNum: role.orderNum || '',
                    code: role.code || '',
                    name: role.name || '',
                    userLimit: String(role.userLimit ?? ''),
                    description: role.description || '',
                });
            })
            .catch((requestError) => {
                if (current) {
                    setRoleLoadError(requestError.message || 'Could not load Role');
                }
            })
            .finally(() => {
                if (current) setLoadingRole(false);
            });
        return () => { current = false; };
    }, [roleId]);

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setError('');
    };

    const updateValue = (field, value) => {
        setForm((current) => ({
            ...current,
            [field]: value,
            ...(field === 'brandId' && !isEditing ? {
                orderNum: roles
                    .filter((role) => String(role.brandId?._id || role.brandId || '') === String(value))
                    .reduce((highest, role) => Math.max(highest, Number(role.orderNum) || 0), 0) + 1,
            } : {}),
        }));
        setError('');
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        if (!form.brandId || !form.code.trim() || !form.name.trim() || form.userLimit === '') {
            setError('សូមបំពេញ Brand, Code, Role និងចំនួន User ដែលអាចបង្កើតបាន។');
            return;
        }
        const userLimit = Number(form.userLimit);
        if (!Number.isSafeInteger(userLimit) || userLimit < 0) {
            setError('ចំនួន User ត្រូវតែជាចំនួនគត់ចាប់ពី 0 ឡើងទៅ។');
            return;
        }
        setError('');
        setConfirming(true);
    };

    const handleConfirm = async () => {
        setSaving(true);
        setError('');
        try {
            const values = { ...form, userLimit: Number(form.userLimit) };
            const saved = isEditing
                ? await updateRole(roleId, values)
                : await createRole(values);
            navigate(Route.settings.role, {
                replace: true,
                state: { message: `${isEditing ? 'បានកែប្រែ' : 'បានបង្កើត'} Role ${saved.roleId} ដោយជោគជ័យ។` },
            });
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចរក្សាទុក Role បានទេ។');
            setConfirming(false);
        } finally {
            setSaving(false);
        }
    };

    const selectedBrand = brands.find((brand) => brand._id === form.brandId);

    return (
        <div className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[5px] p-6 shadow-sm">
                <header className="flex shrink-0 items-center gap-3 border-b border-gray-200 pb-4 select-none">
                    <button
                        type="button"
                        onClick={() => navigate(Route.settings.role)}
                        className="cursor-pointer rounded-[5px] border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
                        aria-label="Back"
                    >
                        <FaArrowLeft className="text-sm" />
                    </button>
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">{isEditing ? 'Edit Role' : 'Create Role'}</h1>
                </header>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 overflow-y-auto py-5 pb-8 pr-1">
                        {error && <p className="mb-5 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
                        {roleLoadError && <p className="mb-5 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{roleLoadError}</p>}
                        {brandError && (
                            <div className="mb-5 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                                <span>{brandError}</span>
                                <button type="button" onClick={loadBrands} className="shrink-0 font-semibold underline">Try again</button>
                            </div>
                        )}
                        <section className="space-y-5 animate-in fade-in duration-150">
                            <div className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-2">
                                <FaBuilding className="text-sm text-blue-600" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">Role Information</h2>
                            </div>

                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID Role</label>
                                    <input
                                        value={existingId || (loadingRole ? 'Loading…' : 'បង្កើតដោយស្វ័យប្រវត្តិ')}
                                        readOnly
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Brand <span className="text-red-500">*</span></label>
                                    <CustomSelect
                                        value={form.brandId}
                                        onChange={(value) => updateValue('brandId', value)}
                                        options={filterCurrentBrandRecords(brands, currentBrandId)
                                            .map((brand) => ({ value: brand._id, label: brand.name }))}
                                        placeholder="-- ជ្រើសរើស Brand --"
                                        disabled={loadingBrands || Boolean(brandError) || !brands.length}
                                    />
                                    {!loadingBrands && !brandError && !brands.length && (
                                        <span className="mt-1 block text-xs text-amber-700">សូមបង្កើត Brand មុន។</span>
                                    )}
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</label>
                                    <input type="number" min="1" step="1" value={form.orderNum} onChange={updateField('orderNum')} readOnly={!isEditing} required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Code <span className="text-red-500">*</span></label>
                                    <input
                                        value={form.code}
                                        onChange={updateField('code')}
                                        maxLength="50"
                                        required
                                        placeholder="ឧ. ADMIN"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm uppercase text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Role <span className="text-red-500">*</span></label>
                                    <input
                                        value={form.name}
                                        onChange={updateField('name')}
                                        maxLength="120"
                                        required
                                        placeholder="បញ្ចូលឈ្មោះ Role"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Users Allowed <span className="text-red-500">*</span></label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={form.userLimit}
                                        onChange={updateField('userLimit')}
                                        required
                                        placeholder="បញ្ចូលចំនួន User"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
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
                            onClick={() => navigate(Route.settings.role)}
                            className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-gray-300 bg-gray-100 px-5 py-2 text-xs font-medium text-gray-800 transition hover:bg-gray-200"
                        >
                            Cancel
                        </button>
                        {canPerform(isEditing ? 'edit' : 'create') && <button
                            type="submit"
                            disabled={loadingBrands || loadingRole || Boolean(brandError) || Boolean(roleLoadError) || !brands.length || saving}
                            className="flex cursor-pointer items-center gap-1.5 rounded-[5px] bg-blue-950 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <FaSave className="text-xs" />
                            {isEditing ? 'Save Changes' : 'Create'}
                        </button>}
                    </footer>
                </form>
            </div>

            {confirming && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-role-title">
                    <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
                        <h2 id="confirm-role-title" className="text-lg font-bold text-gray-800">បញ្ជាក់ {isEditing ? 'ការកែប្រែ Role' : 'ការបង្កើត Role'}</h2>
                        <p className="mt-2 text-sm text-gray-600">Brand: <strong>{selectedBrand?.name}</strong> · Code: <strong>{form.code.toUpperCase()}</strong></p>
                        <p className="mt-2 text-sm text-gray-600">Role: <strong>{form.name}</strong> · Users Allowed: <strong>{form.userLimit}</strong></p>
                        <p className="mt-2 text-xs text-gray-500">{isEditing ? 'ID Role ដើមនឹងត្រូវបានរក្សាទុក។' : 'ID Role នឹងត្រូវបានបង្កើតដោយស្វ័យប្រវត្តិនៅពេលបញ្ជាក់។'}</p>
                        {error && <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p>}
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

export default CreateRole;
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaBuilding, FaFileContract, FaSave, FaAddressCard } from 'react-icons/fa';
import Route from '../../../../routes/Routes.json';
import { createSubBrand, getSubBrand, listBrands, listSubBrands, updateSubBrand } from '../../../../services/brands';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { filterCurrentBrandRecords, getCurrentBrandId } from '../../../../utils/currentBrand';

const EMPTY_FORM = {
    code: '',
    name: '',
    brandId: '',
    orderNum: '',
    phoneNumber: '',
    telegramNumber: '',
    telegramUsername: '',
    email: '',
    address: '',
    description: '',
    contractPrefix: '',
    contractDigits: '8',
    orReceiptPrefix: '',
    orReceiptDigits: '8',
    dvReceiptPrefix: '',
    dvReceiptDigits: '8',
};

const NUMBER_FIELDS = [
    { prefix: 'contractPrefix', digits: 'contractDigits', title: 'Contract', placeholder: 'LC-B01' },
    { prefix: 'orReceiptPrefix', digits: 'orReceiptDigits', title: 'OR.Receipt', placeholder: 'B06.SUC.OR', usesCurrentYear: true },
    { prefix: 'dvReceiptPrefix', digits: 'dvReceiptDigits', title: 'DV.Receipt', placeholder: 'B06.SUC.DV', usesCurrentYear: true },
];

const getCurrentCambodiaYearSuffix = () => new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
}).format(new Date()).slice(-2);

const CreateSubbrand = () => {
    const navigate = useNavigate();
    const { subBrandId } = useParams();
    const isEditing = Boolean(subBrandId);
    const canPerform = usePageActionPermissions(isEditing ? Route.settings.editSubBrand : Route.settings.createSubBrand);
    const currentBrandId = getCurrentBrandId();
    const [form, setForm] = useState(EMPTY_FORM);
    const [brands, setBrands] = useState([]);
    const [subBrands, setSubBrands] = useState([]);
    const [existingId, setExistingId] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [error, setError] = useState('');
    const selectedBrand = brands.find((brand) => brand._id === form.brandId);

    useEffect(() => {
        let current = true;
        Promise.all([
            listBrands(),
            listSubBrands('', true, { order: 'desc' }),
            subBrandId ? getSubBrand(subBrandId) : Promise.resolve(null),
        ])
            .then(([brandRows, subBrandRows, subBrand]) => {
                if (!current) return;
                setBrands(brandRows);
                setSubBrands(subBrandRows);
                if (subBrand) {
                    setExistingId(subBrand.subBrandId || '');
                    setForm({
                        code: subBrand.code || '',
                        name: subBrand.name || '',
                        brandId: subBrand.brandId?._id || subBrand.brandId || '',
                        orderNum: subBrand.orderNum || '',
                        phoneNumber: subBrand.phoneNumber || '',
                        telegramNumber: subBrand.telegramNumber || '',
                        telegramUsername: subBrand.telegramUsername || '',
                        email: subBrand.email || '',
                        address: subBrand.address || '',
                        description: subBrand.description || '',
                        contractPrefix: subBrand.contractPrefix || '',
                        contractDigits: String(subBrand.contractDigits || 8),
                        orReceiptPrefix: subBrand.orReceiptPrefix || '',
                        orReceiptDigits: String(subBrand.orReceiptDigits || 8),
                        dvReceiptPrefix: subBrand.dvReceiptPrefix || '',
                        dvReceiptDigits: String(subBrand.dvReceiptDigits || 8),
                    });
                }
            })
            .catch((requestError) => {
                if (current) setError(requestError.message || 'Could not load Brand settings');
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => { current = false; };
    }, [subBrandId]);

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setError('');
    };

    const updateValue = (field, value) => {
        setForm((current) => ({
            ...current,
            [field]: value,
            ...(field === 'brandId' && !isEditing ? {
                orderNum: subBrands
                    .filter((subBrand) => String(subBrand.brandId?._id || subBrand.brandId || '') === String(value))
                    .reduce((highest, subBrand) => Math.max(highest, Number(subBrand.orderNum) || 0), 0) + 1,
            } : {}),
        }));
        setError('');
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        if (!form.brandId || !form.code.trim() || !form.name.trim()) {
            setError('សូមជ្រើសរើស Brand និងបញ្ចូល Code និងឈ្មោះ Subbrand។');
            return;
        }
        const missingNumberConfig = NUMBER_FIELDS.some(({ prefix, digits }) => (
            !form[prefix].trim() || !Number.isInteger(Number(form[digits])) || Number(form[digits]) < 1 || Number(form[digits]) > 15
        ));
        if (missingNumberConfig) {
            setError('សូមបញ្ចូល Prefix និងចំនួនខ្ទង់លេខត្រឹមត្រូវសម្រាប់លេខទាំង 3 ប្រភេទ។');
            return;
        }
        setError('');
        setConfirming(true);
    };

    const handleConfirm = async () => {
        setSaving(true);
        setError('');
        try {
            const values = {
                ...form,
                contractDigits: Number(form.contractDigits),
                orReceiptDigits: Number(form.orReceiptDigits),
                dvReceiptDigits: Number(form.dvReceiptDigits),
            };
            const saved = isEditing
                ? await updateSubBrand(subBrandId, values)
                : await createSubBrand(values);
            navigate(Route.settings.brandSubbrand, {
                replace: true,
                state: { message: `${isEditing ? 'បានកែប្រែ' : 'បានបង្កើត'} Subbrand ${saved.subBrandId} ដោយជោគជ័យ។` },
            });
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចរក្សាទុក Subbrand បានទេ។');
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
                        <h1 className="text-2xl font-bold leading-tight text-gray-800">{isEditing ? 'Edit Subbrand' : 'Create Subbrand'}</h1>
                    </div>
                </header>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-7 overflow-y-auto py-5 pb-8 pr-1">
                        {error && <p className="rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}

                        <section className="space-y-5 animate-in fade-in duration-150">
                            <div className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-2">
                                <FaBuilding className="text-sm text-blue-600" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">Subbrand Information</h2>
                            </div>

                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID Subbrand</label>
                                    <input
                                        value={existingId || (isEditing ? 'Loading…' : 'បង្កើតដោយស្វ័យប្រវត្តិ')}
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
                                            .map((brand) => ({ value: brand._id, label: `${brand.name} (${brand.code})` }))}
                                        placeholder="-- ជ្រើសរើស Brand --"
                                        disabled={loading || !brands.length}
                                    />
                                    {selectedBrand && (
                                        <p className="mt-1 text-xs text-gray-500">
                                            Late penalty: <strong>${Number(selectedBrand.dailyPenaltyAmount ?? 1).toFixed(2)} / day</strong>
                                            {' '}· follows the selected Brand automatically
                                        </p>
                                    )}
                                    {!loading && !brands.length && <span className="mt-1 block text-xs text-amber-700">សូមបង្កើត Brand មុន។</span>}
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
                                        placeholder="ឧ. B01"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm uppercase text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Name Subbrand <span className="text-red-500">*</span></label>
                                    <input
                                        value={form.name}
                                        onChange={updateField('name')}
                                        maxLength="120"
                                        required
                                        placeholder="បញ្ចូលឈ្មោះ Subbrand"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                            </div>
                        </section>

                        <section className="space-y-5 animate-in fade-in duration-150">
                            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
                                <FaAddressCard className="text-sm text-blue-600" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">Contact & Address</h2>
                            </div>
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Phone Number</label>
                                    <input
                                        type="tel"
                                        inputMode="tel"
                                        value={form.phoneNumber}
                                        onChange={updateField('phoneNumber')}
                                        maxLength="30"
                                        placeholder="បញ្ចូលលេខទូរស័ព្ទ"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Telegram Number</label>
                                    <input
                                        type="tel"
                                        inputMode="tel"
                                        value={form.telegramNumber}
                                        onChange={updateField('telegramNumber')}
                                        maxLength="30"
                                        placeholder="បញ្ចូលលេខ Telegram"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Telegram Username</label>
                                    <input
                                        value={form.telegramUsername}
                                        onChange={updateField('telegramUsername')}
                                        maxLength="100"
                                        placeholder="@username"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Email</label>
                                    <input
                                        type="email"
                                        value={form.email}
                                        onChange={updateField('email')}
                                        maxLength="254"
                                        placeholder="name@example.com"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div className="md:col-span-2 lg:col-span-3">
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Address</label>
                                    <textarea
                                        value={form.address}
                                        onChange={updateField('address')}
                                        maxLength="500"
                                        rows="2"
                                        placeholder="បញ្ចូលអាសយដ្ឋាន"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div className="md:col-span-2 lg:col-span-3">
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Description</label>
                                    <textarea
                                        value={form.description}
                                        onChange={updateField('description')}
                                        maxLength="1000"
                                        rows="3"
                                        placeholder="បញ្ចូលការពិពណ៌នា Subbrand"
                                        className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                            </div>
                        </section>

                        <section className="space-y-5 animate-in fade-in duration-150">
                            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
                                <FaFileContract className="text-sm text-blue-600" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">Number Formats</h2>
                            </div>
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                                {NUMBER_FIELDS.map(({ prefix, digits, title, placeholder, usesCurrentYear }) => (
                                    <section key={prefix} className="space-y-4 rounded-[5px] border border-gray-200 bg-white p-4">
                                        <h3 className="border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wider text-gray-700">{title}</h3>
                                        <div>
                                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                                                {title} Prefix
                                                {usesCurrentYear && <span className="font-normal text-gray-500"> (ឆ្នាំបច្ចុប្បន្នបន្ថែមស្វ័យប្រវត្តិ)</span>}
                                            </label>
                                            <input
                                                value={form[prefix]}
                                                onChange={updateField(prefix)}
                                                maxLength="50"
                                                required
                                                placeholder={placeholder}
                                                className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 font-mono text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">ចំនួនខ្ទង់លេខ</label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="15"
                                                step="1"
                                                value={form[digits]}
                                                onChange={updateField(digits)}
                                                required
                                                className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                            />
                                        </div>
                                    </section>
                                ))}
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
                                disabled={loading || saving || !brands.length}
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
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-subbrand-title">
                    <div className="w-full max-w-lg rounded-[5px] bg-white p-5 shadow-2xl">
                        <h2 id="confirm-subbrand-title" className="text-lg font-bold text-gray-800">បញ្ជាក់ {isEditing ? 'ការកែប្រែ' : 'ការបង្កើត Subbrand'}</h2>
                        <p className="mt-2 text-sm text-gray-600">{brands.find((brand) => brand._id === form.brandId)?.name} · {form.name} ({form.code.toUpperCase()})</p>
                        {selectedBrand && <p className="mt-1 text-sm text-gray-600">Late penalty: <strong>${Number(selectedBrand.dailyPenaltyAmount ?? 1).toFixed(2)} / day</strong></p>}
                        <div className="mt-3 space-y-1 text-xs font-mono text-gray-600">
                            {NUMBER_FIELDS.map(({ prefix, digits, title, usesCurrentYear }) => (
                                <p key={prefix}>
                                    {title}: {form[prefix].trim()}{usesCurrentYear ? getCurrentCambodiaYearSuffix() : ''}-{String(13).padStart(Number(form[digits]) || 1, '0')}
                                </p>
                            ))}
                        </div>
                        <p className="mt-2 text-xs text-gray-500">{isEditing ? 'ID Subbrand ដើមនឹងត្រូវបានរក្សាទុក។' : 'ID Subbrand នឹងត្រូវបានបង្កើតដោយស្វ័យប្រវត្តិនៅពេលបញ្ជាក់។'}</p>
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

export default CreateSubbrand;

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaEdit, FaSearch, FaTimes, FaTrash } from 'react-icons/fa';
import {
    activateLostMode,
    confirmLostMode,
    deactivateLostMode,
    deleteLostModeHistory,
    listLostModeDevices,
    listLostModeSettings,
    rejectLostMode,
    updateLostModeHistory,
} from '../../../services/lostModes';
import HorizontalTabPanel from '../../components/HorizontalTabPanel';
import { SubpageAccessDenied, useSubpageTabs } from '../../../utils/pageTabPermissions';
import PaginationFooter from '../../components/PaginationFooter';
import CustomDatePicker from '../../contract/applicent/components/create_contract/CustomDatePicker';
import CustomTimePicker from '../../contract/approve/components/CustomTimePicker';
import formatContractNumber from '../../contract/utils/formatContractNumber';
import ContractNumberLink from '../../contract/components/ContractNumberLink';
import NameSelect from '../../settings/Name/components/NameSelect';

const DEFAULT_PAGE_SIZE = 10;
const ACTION_STATUSES = new Set(['activated', 'pending_redeem']);
const TAB_ORDER = ['action', 'lost', 'rejected', 'unlost'];

const currentDate = () => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
};

const currentTime = () => {
    const now = new Date();
    const period = now.getHours() >= 12 ? 'PM' : 'AM';
    const hour = String(now.getHours() % 12 || 12).padStart(2, '0');
    return `${hour}:${String(now.getMinutes()).padStart(2, '0')} ${period}`;
};

const isLost = (value) => ['LostMode', 'Lost Mode'].includes(value);

const getCustomerName = (nameEn, nameKh) => [nameEn, nameKh].filter(Boolean).join(' / ') || '—';
const getDescriptionPreview = (description, data) => String(description || '').replace(
    /\{(name_km|name_en)\}/gi,
    (_placeholder, key) => String(data[key.toLowerCase() === 'name_km' ? 'nameKh' : 'nameEn'] || ''),
);
const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const LostMode = () => {
    const { activeTab, setActiveTab, visibleTabs, canReadTab, canPerform, isSuperAdmin } = useSubpageTabs(
        '/device_customer/lost_mode/list',
        TAB_ORDER,
        'action',
    );
    const [contracts, setContracts] = useState([]);
    const [settings, setSettings] = useState([]);
    const requestIdRef = useRef(0);
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [actionTotalCount, setActionTotalCount] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_PAGE_SIZE);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [selectedContract, setSelectedContract] = useState(null);
    const [actionMode, setActionMode] = useState('');
    const [form, setForm] = useState({ performedBy: '', date: currentDate(), time: currentTime(), reason: '' });
    const [formError, setFormError] = useState('');
    const [editingRecord, setEditingRecord] = useState(null);
    const [recordForm, setRecordForm] = useState(null);
    const [recordSaving, setRecordSaving] = useState(false);
    const [recordError, setRecordError] = useState('');

    const refresh = useCallback(async () => {
        const requestId = requestIdRef.current + 1;
        requestIdRef.current = requestId;
        setLoading(true);
        setError('');
        try {
            const result = await listLostModeDevices(activeTab === 'action'
                ? { page: currentPage, limit: itemsPerPage, search: appliedSearch }
                : {});
            if (requestId !== requestIdRef.current) return;
            const deviceRows = result.contracts;
            setContracts(deviceRows);
            setActionTotalCount(result.totalCount ?? deviceRows.length);
        } catch (requestError) {
            if (requestId !== requestIdRef.current) return;
            setError(requestError.message || 'Could not load Lost Mode devices');
        } finally {
            if (requestId === requestIdRef.current) setLoading(false);
        }
    }, [activeTab, appliedSearch, currentPage, itemsPerPage]);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => setCurrentPage(1), [activeTab, itemsPerPage, search]);
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setAppliedSearch(search.trim());
            setCurrentPage(1);
        }, 300);
        return () => window.clearTimeout(timeout);
    }, [search]);
    useEffect(() => {
        listLostModeSettings()
            .then(setSettings)
            .catch((requestError) => setError(requestError.message || 'Could not load Lost Mode settings'));
    }, []);

    const eligibleDevices = useMemo(() => contracts.filter((contract) => {
        const data = contract.data || {};
        return ACTION_STATUSES.has(contract.status) && Boolean(data.deviceModel || data.serialNumber);
    }), [contracts]);

    const lostModeRecords = useMemo(() => contracts.flatMap((contract) => (
        (contract.lostModeHistory || []).map((record, index) => ({
            ...record,
            contractId: contract._id,
            historyKind: 'lost',
            historyIndex: index,
            key: `${contract._id}-lost-${record._id || record.createdAt || index}`,
        }))
    )).sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0)), [contracts]);

    const rejectedModeRecords = useMemo(() => contracts.flatMap((contract) => (
        (contract.rejectedLostModeHistory || []).map((record, index) => ({
            ...record,
            contractId: contract._id,
            historyKind: 'rejected',
            historyIndex: index,
            key: `${contract._id}-rejected-${record._id || record.createdAt || index}`,
        }))
    )).sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0)), [contracts]);

    const unlostModeRecords = useMemo(() => contracts.flatMap((contract) => (
        (contract.unlostModeHistory || []).map((record, index) => ({
            ...record,
            contractId: contract._id,
            historyKind: 'unlost',
            historyIndex: index,
            key: `${contract._id}-unlost-${record._id || record.createdAt || index}`,
        }))
    )).sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0)), [contracts]);

    const rows = activeTab === 'action'
        ? eligibleDevices
        : activeTab === 'lost'
            ? lostModeRecords
            : activeTab === 'rejected'
                ? rejectedModeRecords
                : unlostModeRecords;

    const filteredRows = useMemo(() => {
        if (activeTab === 'action') return rows;
        const query = search.trim().toLocaleLowerCase();
        if (!query) return rows;
        return rows.filter((item) => {
            const data = item.data || {};
            const values = activeTab === 'action'
                ? [
                    item.contractNumber,
                    data.customerId,
                    data.nameEn,
                    data.nameKh,
                    data.brand,
                    data.subBrand,
                    data.deviceModel,
                    data.serialNumber,
                    data.lostMode,
                ]
                : [
                    item.contractNumber,
                    item.customerId,
                    item.customerNameEn,
                    item.customerNameKh,
                    item.model,
                    item.serialNumber,
                    item.performedBy,
                    item.reason,
                    item.description,
                    item.phoneNumber,
                ];
            return values.some((value) => String(value ?? '').toLocaleLowerCase().includes(query));
        });
    }, [activeTab, rows, search]);

    const totalCount = activeTab === 'action' ? actionTotalCount : filteredRows.length;
    const pageCount = Math.max(1, Math.ceil(totalCount / itemsPerPage));
    const pageRows = activeTab === 'action'
        ? filteredRows
        : filteredRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const getSettingsForContract = (contract) => settings.filter((setting) => {
        const code = String(setting.code || '').toUpperCase();
        if (!code.startsWith('LMS_')) return false;
        const configBrandId = String(setting.brandId?._id || setting.brandId || '');
        const contractBrandId = String(contract.data?.brandId || '');
        if (configBrandId && contractBrandId) return configBrandId === contractBrandId;
        return String(setting.brandId?.name || '').trim().toLocaleLowerCase()
            === String(contract.data?.brand || '').trim().toLocaleLowerCase();
    });

    const openAction = (contract, mode) => {
        setSelectedContract(contract);
        setActionMode(mode);
        setForm({
            performedBy: mode === 'confirmLost' ? contract.pendingLostMode?.performedBy || '' : '',
            date: mode === 'confirmLost' ? contract.pendingLostMode?.date || currentDate() : currentDate(),
            time: mode === 'confirmLost' ? contract.pendingLostMode?.time || currentTime() : currentTime(),
            reason: mode === 'confirmLost' ? contract.pendingLostMode?.reason || '' : '',
        });
        setFormError('');
    };

    const openRejectAction = () => {
        setActionMode('rejectLost');
        setForm({
            performedBy: '',
            date: currentDate(),
            time: currentTime(),
            reason: '',
        });
        setFormError('');
    };

    const openRecordEditor = (item, kind) => {
        setEditingRecord({
            contractId: item.contractId,
            kind,
            index: item.historyIndex,
        });
        setRecordForm({
            performedBy: item.performedBy || '',
            date: item.date || '',
            time: item.time || '',
            reason: item.reason || '',
            lateDays: item.lateDays === undefined ? '' : String(item.lateDays),
            principalAmount: item.principalAmount === undefined ? '' : String(item.principalAmount),
            interestAmount: item.interestAmount === undefined ? '' : String(item.interestAmount),
        });
        setRecordError('');
    };

    const closeRecordEditor = () => {
        if (recordSaving) return;
        setEditingRecord(null);
        setRecordForm(null);
        setRecordError('');
    };

    const saveRecordEdit = async (event) => {
        event.preventDefault();
        if (!editingRecord || !recordForm) return;
        setRecordSaving(true);
        setRecordError('');
        try {
            const values = {
                performedBy: recordForm.performedBy.trim(),
                date: recordForm.date,
                time: recordForm.time,
                reason: recordForm.reason,
            };
            for (const field of ['lateDays', 'principalAmount', 'interestAmount']) {
                if (recordForm[field] !== '') values[field] = Number(recordForm[field]);
            }
            await updateLostModeHistory(
                editingRecord.contractId,
                editingRecord.kind,
                editingRecord.index,
                values,
            );
            setEditingRecord(null);
            setRecordForm(null);
            await refresh();
        } catch (requestError) {
            setRecordError(requestError.message || 'Could not update this history record.');
        } finally {
            setRecordSaving(false);
        }
    };

    const removeHistoryRecord = async (item, kind) => {
        if (!window.confirm('Delete this Lost Mode history record? This does not change the device status.')) return;
        setError('');
        try {
            await deleteLostModeHistory(item.contractId, kind, item.historyIndex);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete this history record.');
        }
    };

    const closeAction = () => {
        if (saving) return;
        setSelectedContract(null);
        setActionMode('');
        setFormError('');
    };

    const confirmAction = async (event) => {
        event.preventDefault();
        if (!selectedContract) return;
        if (['confirmLost', 'rejectLost', 'unlost'].includes(actionMode) && (!form.performedBy.trim() || !form.date || !form.time)) {
            setFormError('សូមបំពេញឈ្មោះអ្នកធ្វើសកម្មភាព ថ្ងៃខែឆ្នាំ និងម៉ោង។');
            return;
        }

        setSaving(true);
        setFormError('');
        setError('');
        try {
            const details = {
                performedBy: form.performedBy.trim(),
                date: form.date,
                time: form.time,
                reason: form.reason.trim(),
            };
            let alertWarnings = [];
            if (actionMode === 'lost') {
                if (!selectedSetting) {
                    throw new Error('No LMS Lost Mode configuration is available for this Brand.');
                }
                const result = await activateLostMode(selectedContract._id, {
                    lostModeSettingId: selectedSetting._id,
                });
                alertWarnings = Array.isArray(result.alertWarnings) ? result.alertWarnings : [];
            } else if (actionMode === 'confirmLost') {
                await confirmLostMode(selectedContract._id, details);
            } else if (actionMode === 'rejectLost') {
                await rejectLostMode(selectedContract._id, details);
            } else {
                await deactivateLostMode(selectedContract._id, details);
            }
            setMessage(actionMode === 'lost'
                ? alertWarnings.length
                    ? `បានផ្ញើ Description ហើយស្ថានភាព Pending ប៉ុន្តែ Telegram Alert មានបញ្ហា៖ ${alertWarnings.join('; ')}`
                    : 'បានផ្ញើ Description ហើយស្ថានភាពបានប្តូរទៅ Pending។'
                : actionMode === 'confirmLost'
                    ? 'បានបញ្ជាក់ LostMode ដោយជោគជ័យ។'
                    : actionMode === 'rejectLost'
                        ? 'បាន Reject LostMode ដោយជោគជ័យ។'
                        : 'បានបញ្ជាក់ UnlostMode ដោយជោគជ័យ។');
            setSelectedContract(null);
            setActionMode('');
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'មិនអាចរក្សាទុកសកម្មភាពនេះបានទេ។');
        } finally {
            setSaving(false);
        }
    };

    const tabButtonClass = (tab) => `flex shrink-0 items-center gap-2 rounded-t-[5px] border-b-2 px-4 py-2.5 text-xs font-semibold tracking-wide transition ${activeTab === tab
        ? 'border-blue-950 bg-white text-blue-950'
        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
        }`;

    const matchingSettings = selectedContract && actionMode === 'lost'
        ? getSettingsForContract(selectedContract)
        : [];
    const selectedSetting = matchingSettings[0];
    const selectedData = selectedContract?.data || {};

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold leading-tight text-gray-800">Device Lost Mode</h1>
                    </div>
                    <label className="flex min-w-0 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 sm:w-72">
                        <FaSearch className="shrink-0 text-gray-400" />
                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search device or customer..." className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
                    </label>
                </header>

                {message && <div className="mt-3 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
                {error && <div className="mt-3 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert"><span>{error}</span><button type="button" onClick={refresh} className="font-semibold underline">Try again</button></div>}

                <nav aria-label="Lost Mode device lists" className="mt-4 flex shrink-0 gap-2 overflow-x-auto border-b border-gray-200">
                    <button hidden={!canReadTab('action')} type="button" onClick={() => setActiveTab('action')} className={tabButtonClass('action')}>Action</button>
                    <button hidden={!canReadTab('lost')} type="button" onClick={() => setActiveTab('lost')} className={tabButtonClass('lost')}>LostMode Phone</button>
                    <button hidden={!canReadTab('rejected')} type="button" onClick={() => setActiveTab('rejected')} className={tabButtonClass('rejected')}>Reject LostDevice</button>
                    <button hidden={!canReadTab('unlost')} type="button" onClick={() => setActiveTab('unlost')} className={tabButtonClass('unlost')}>UnlostMode Phone</button>
                </nav>

                <HorizontalTabPanel
                    as="section"
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm"
                >
                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                            {activeTab === 'action' ? (
                                <tr>
                                    <th className="px-2 py-3 text-center">No</th><th className="px-2 py-3">Contract</th><th className="px-2 py-3">Customer Name (EN / KM)</th><th className="px-2 py-3">Brand</th><th className="px-2 py-3">Subbrand</th><th className="px-2 py-3">Model</th><th className="px-2 py-3">Serial</th><th className="px-2 py-3 text-center">Device LostMode Status</th><th className="px-2 py-3 text-center">Action</th>
                                </tr>
                            ) : activeTab === 'lost' ? (
                                <tr>
                                    <th className="px-2 py-3 text-center">No</th><th className="px-2 py-3">LostMode At</th><th className="px-2 py-3">LostMode By</th><th className="px-2 py-3">Customer Name (EN / KM)</th><th className="px-2 py-3">Model</th><th className="px-2 py-3">Description</th><th className="px-2 py-3">Phone Number</th><th className="px-2 py-3">Reason</th><th className="px-2 py-3">Days Late</th><th className="px-2 py-3">Principal</th><th className="px-2 py-3">Interest</th>{isSuperAdmin && <th className="px-2 py-3 text-center">Actions</th>}
                                </tr>
                            ) : activeTab === 'rejected' ? (
                                <tr>
                                    <th className="px-2 py-3 text-center">No</th><th className="px-2 py-3">Rejected At</th><th className="px-2 py-3">Rejected By</th><th className="px-2 py-3">Customer Name (EN / KM)</th><th className="px-2 py-3">Contract</th><th className="px-2 py-3">Model</th><th className="px-2 py-3">Serial</th><th className="px-2 py-3">Reason</th><th className="px-2 py-3">Days Late</th><th className="px-2 py-3">Principal</th><th className="px-2 py-3">Interest</th>{isSuperAdmin && <th className="px-2 py-3 text-center">Actions</th>}
                                </tr>
                            ) : (
                                <tr>
                                    <th className="px-2 py-3 text-center">No</th><th className="px-2 py-3">UnlostMode At</th><th className="px-2 py-3">UnlostMode By</th><th className="px-2 py-3">Customer Name (EN / KM)</th><th className="px-2 py-3">Contract</th><th className="px-2 py-3">Model</th><th className="px-2 py-3">Serial</th><th className="px-2 py-3">Reason</th><th className="px-2 py-3">Days Late</th><th className="px-2 py-3">Principal</th><th className="px-2 py-3">Interest</th>{isSuperAdmin && <th className="px-2 py-3 text-center">Actions</th>}
                                </tr>
                            )}
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan={activeTab === 'action' ? 9 : isSuperAdmin ? 12 : 11} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                            {!loading && error && <tr><td colSpan={activeTab === 'action' ? 9 : isSuperAdmin ? 12 : 11} className="p-6 text-center text-gray-500">Could not load Lost Mode records.</td></tr>}
                            {!loading && !error && !pageRows.length && <tr><td colSpan={activeTab === 'action' ? 9 : isSuperAdmin ? 12 : 11} className="p-6 text-center text-gray-500">No records found</td></tr>}
                            {!loading && !error && pageRows.map((item, index) => {
                                if (activeTab === 'action') {
                                    const data = item.data || {};
                                    const lost = isLost(data.lostMode);
                                    const pending = data.lostMode === 'Pending';
                                    const nextMode = lost ? 'unlost' : pending ? 'confirmLost' : 'lost';
                                    return (
                                        <tr key={item._id} className="hover:bg-gray-50">
                                            <td className="px-2 py-2 text-center">{totalCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                            <td className="px-2 py-2"><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                            <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                            <td className="px-2 py-2">{data.brand || '—'}</td>
                                            <td className="px-2 py-2">{data.subBrand || '—'}</td>
                                            <td className="px-2 py-2">{data.deviceModel || '—'}</td>
                                            <td className="px-2 py-2">{data.serialNumber || '—'}</td>
                                            <td className="px-2 py-2 text-center"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${lost ? 'bg-rose-100 text-rose-800' : pending ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{lost ? 'LostMode' : pending ? 'Pending' : 'UnlostMode'}</span></td>
                                            <td className="px-2 py-2 text-center">
                                                {canPerform(lost ? 'block' : 'activate') && (
                                                    <button type="button" onClick={() => openAction(item, nextMode)} className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold text-white ${lost ? 'bg-emerald-700 hover:bg-emerald-800' : pending ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-700 hover:bg-rose-800'}`}>
                                                        {lost ? 'UnlostMode' : pending ? 'Pending' : 'LostMode'}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                }
                                const isLostRecord = activeTab === 'lost';
                                const name = getCustomerName(item.customerNameEn, item.customerNameKh);
                                return (
                                    <tr key={item.key} className="hover:bg-gray-50">
                                        <td className="px-2 py-2 text-center">{totalCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                        <td className="px-2 py-2">{item.date || '—'}{item.time ? ` ${item.time}` : ''}</td>
                                        <td className="px-2 py-2">{item.performedBy || '—'}</td>
                                        <td className="px-2 py-2">{name}</td>
                                        {isLostRecord ? (
                                            <>
                                                <td className="px-2 py-2">{item.model || '—'}</td>
                                                <td className="max-w-sm truncate px-2 py-2" title={item.description}>{item.description || '—'}</td>
                                                <td className="px-2 py-2">{item.phoneNumber || '—'}</td>
                                            </>
                                        ) : (
                                            <>
                                                <td className="px-2 py-2"><ContractNumberLink contractId={item.contractId} contractNumber={item.contractNumber} /></td>
                                                <td className="px-2 py-2">{item.model || '—'}</td>
                                                <td className="px-2 py-2">{item.serialNumber || '—'}</td>
                                            </>
                                        )}
                                        <td className="max-w-xs truncate px-2 py-2" title={item.reason}>{item.reason || '—'}</td>
                                        <td className="px-2 py-2 text-center">{item.lateDays ?? '—'}</td>
                                        <td className="px-2 py-2 text-right">{item.principalAmount === undefined ? '—' : formatMoney(item.principalAmount)}</td>
                                        <td className="px-2 py-2 text-right">{item.interestAmount === undefined ? '—' : formatMoney(item.interestAmount)}</td>
                                        {isSuperAdmin && (
                                            <td className="px-2 py-2 text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <button type="button" onClick={() => openRecordEditor(item, item.historyKind || (isLostRecord ? 'lost' : 'unlost'))} title="Edit history record" className="rounded border border-blue-200 bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100"><FaEdit /></button>
                                                    <button type="button" onClick={() => removeHistoryRecord(item, item.historyKind || (isLostRecord ? 'lost' : 'unlost'))} title="Delete history record" className="rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"><FaTrash /></button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </HorizontalTabPanel>

                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label="Total:"
                    onItemsPerPageChange={setItemsPerPage}
                    onPageChange={setCurrentPage}
                    totalCount={totalCount}
                />
            </div>

            {selectedContract && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="presentation" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) closeAction();
                }}>
                    <div className={`flex max-h-[92vh] w-full ${actionMode === 'lost' ? 'max-w-md' : 'max-w-2xl'} flex-col rounded-[5px] bg-white shadow-2xl`} role="dialog" aria-modal="true" aria-labelledby="lost-mode-confirm-title">
                        <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="lost-mode-confirm-title" className="text-lg font-bold text-gray-800">
                                    {actionMode === 'lost' ? 'Send Description' : actionMode === 'rejectLost' ? 'Reject LostMode' : `Confirm ${actionMode === 'confirmLost' ? 'LostMode' : 'UnlostMode'}`}
                                </h2>
                                <p className="mt-1 text-xs text-gray-500">
                                    {actionMode === 'lost'
                                        ? 'Send the configured Description to Telegram now?'
                                        : actionMode === 'confirmLost'
                                            ? 'Confirm LostMode after the Description has been sent.'
                                            : actionMode === 'rejectLost'
                                                ? 'Reject this Pending LostMode request and return the device to UnlostMode?'
                                                : 'តើអ្នកប្រាកដថាចង់ដោះ UnlostMode មែនទេ?'}
                                </p>
                            </div>
                            <button type="button" onClick={closeAction} disabled={saving} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close"><FaTimes /></button>
                        </header>
                        <form onSubmit={confirmAction} className="min-h-0 overflow-y-auto p-5">
                            {formError && <p className="mb-4 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{formError}</p>}
                            {actionMode !== 'lost' && <section className="rounded-[5px] border border-gray-200 bg-gray-50 p-4">
                                <h3 className="mb-3 text-sm font-bold text-gray-800">Device Information</h3>
                                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                                    <p><span className="text-gray-500">Contract: </span><strong>{formatContractNumber(selectedContract.contractNumber)}</strong></p>
                                    <p><span className="text-gray-500">Customer ID: </span><strong>{selectedData.customerId || '—'}</strong></p>
                                    <p><span className="text-gray-500">Customer: </span><strong>{getCustomerName(selectedData.nameEn, selectedData.nameKh)}</strong></p>
                                    <p><span className="text-gray-500">Brand: </span><strong>{selectedData.brand || '—'}</strong></p>
                                    <p><span className="text-gray-500">Subbrand: </span><strong>{selectedData.subBrand || '—'}</strong></p>
                                    <p><span className="text-gray-500">Model: </span><strong>{selectedData.deviceModel || '—'}</strong></p>
                                    <p><span className="text-gray-500">Serial: </span><strong>{selectedData.serialNumber || '—'}</strong></p>
                                    <p><span className="text-gray-500">IMEI: </span><strong>{selectedData.imei || '—'}</strong></p>
                                    <p><span className="text-gray-500">Current Status: </span><strong>{isLost(selectedData.lostMode) ? 'LostMode' : selectedData.lostMode === 'Pending' ? 'Pending' : 'UnlostMode'}</strong></p>
                                </div>
                            </section>}

                            {['confirmLost', 'rejectLost'].includes(actionMode) && (
                                <section className="mt-4 rounded-[5px] border border-amber-200 bg-amber-50 p-4 text-sm">
                                    <p><strong>Customer ID to send:</strong> {selectedData.customerId || '—'}</p>
                                    <p className="mt-2"><strong>Description:</strong> {selectedContract.pendingLostMode?.description || '—'}</p>
                                    <p className="mt-2"><strong>Sent by:</strong> {selectedContract.pendingLostMode?.performedBy || '—'} · {selectedContract.pendingLostMode?.date || '—'} {selectedContract.pendingLostMode?.time || ''}</p>
                                </section>
                            )}

                            {actionMode === 'lost' && (
                                <div className="mt-4 rounded-[5px] border border-gray-200 bg-gray-50 p-4 text-sm">
                                    {selectedSetting ? (
                                        <>
                                            <p className="font-semibold text-gray-800">{selectedSetting.code}</p>
                                            <p className="mt-2 text-gray-700">{getDescriptionPreview(selectedSetting.description, selectedData)}</p>
                                            <p className="mt-2 text-xs text-gray-500">
                                                Customer ID: {selectedData.customerId || '—'} · Phone: {selectedSetting.phoneNumber || '—'}
                                            </p>
                                        </>
                                    ) : (
                                        <p className="text-amber-800">No LMS Lost Mode configuration is available for this Brand.</p>
                                    )}
                                </div>
                            )}

                            {['confirmLost', 'rejectLost', 'unlost'].includes(actionMode) && (
                                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">{actionMode === 'confirmLost' ? 'LostMode By' : actionMode === 'rejectLost' ? 'Rejected By' : 'UnlostMode By'} <span className="text-red-500">*</span></label>
                                        <NameSelect value={form.performedBy} onChange={(value) => setForm((current) => ({ ...current, performedBy: value }))} placeholder="ជ្រើសរើសអ្នកធ្វើសកម្មភាព" />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Date <span className="text-red-500">*</span></label>
                                        <CustomDatePicker value={form.date} onChange={(value) => setForm((current) => ({ ...current, date: value }))} />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Time <span className="text-red-500">*</span></label>
                                        <CustomTimePicker value={form.time} onChange={(value) => setForm((current) => ({ ...current, time: value }))} />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="mb-1.5 block text-xs font-semibold text-gray-700">Reason</label>
                                        <textarea
                                            value={form.reason}
                                            onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
                                            maxLength={1000}
                                            rows={3}
                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 pt-4">
                                <button type="button" onClick={closeAction} disabled={saving} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                                {actionMode === 'confirmLost' && canPerform('block') && (
                                    <button type="button" onClick={openRejectAction} disabled={saving} className="rounded-[5px] bg-rose-700 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">Reject</button>
                                )}
                                {actionMode === 'rejectLost' && (
                                    <button type="button" onClick={() => openAction(selectedContract, 'confirmLost')} disabled={saving} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Back</button>
                                )}
                                {canPerform(actionMode === 'lost' ? 'activate' : 'block') && (
                                    <button type="submit" disabled={saving || (actionMode === 'lost' && !selectedSetting)} className={`rounded-[5px] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${actionMode === 'lost' || actionMode === 'rejectLost' ? 'bg-rose-700 hover:bg-rose-800' : 'bg-emerald-700 hover:bg-emerald-800'}`}>
                                        {saving ? 'Saving…' : actionMode === 'lost' ? 'Send Description' : actionMode === 'rejectLost' ? 'Reject LostMode' : `Confirm ${actionMode === 'confirmLost' ? 'LostMode' : 'UnlostMode'}`}
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {editingRecord && recordForm && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/50 p-4">
                    <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[5px] bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="edit-lost-history-title">
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <h2 id="edit-lost-history-title" className="text-lg font-bold text-gray-800">Edit Lost Mode History</h2>
                            <button type="button" onClick={closeRecordEditor} disabled={recordSaving} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close"><FaTimes /></button>
                        </header>
                        <form onSubmit={saveRecordEdit} className="space-y-4 p-5">
                            {recordError && <p className="rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{recordError}</p>}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Performed By</label>
                                    <NameSelect value={recordForm.performedBy} onChange={(value) => setRecordForm((current) => ({ ...current, performedBy: value }))} placeholder="ជ្រើសរើសអ្នកធ្វើសកម្មភាព" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Date</label>
                                    <CustomDatePicker value={recordForm.date} onChange={(value) => setRecordForm((current) => ({ ...current, date: value }))} />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Time</label>
                                    <CustomTimePicker value={recordForm.time} onChange={(value) => setRecordForm((current) => ({ ...current, time: value }))} />
                                </div>
                                <label className="sm:col-span-2">
                                    <span className="mb-1.5 block text-xs font-semibold text-gray-700">Reason</span>
                                    <textarea
                                        value={recordForm.reason}
                                        onChange={(event) => setRecordForm((current) => ({ ...current, reason: event.target.value }))}
                                        maxLength={1000}
                                        rows={3}
                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                                    />
                                </label>
                                <label>
                                    <span className="mb-1.5 block text-xs font-semibold text-gray-700">Days Late</span>
                                    <input type="number" min="0" step="1" value={recordForm.lateDays} onChange={(event) => setRecordForm((current) => ({ ...current, lateDays: event.target.value }))} className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                </label>
                                <label>
                                    <span className="mb-1.5 block text-xs font-semibold text-gray-700">Principal</span>
                                    <input type="number" min="0" step="0.01" value={recordForm.principalAmount} onChange={(event) => setRecordForm((current) => ({ ...current, principalAmount: event.target.value }))} className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                </label>
                                <label>
                                    <span className="mb-1.5 block text-xs font-semibold text-gray-700">Interest</span>
                                    <input type="number" min="0" step="0.01" value={recordForm.interestAmount} onChange={(event) => setRecordForm((current) => ({ ...current, interestAmount: event.target.value }))} className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                </label>
                            </div>
                            <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
                                <button type="button" onClick={closeRecordEditor} disabled={recordSaving} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                                <button type="submit" disabled={recordSaving} className="rounded-[5px] bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">{recordSaving ? 'Saving…' : 'Save Changes'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </main>
    );
};

export default LostMode;

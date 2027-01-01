import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaEdit, FaPlus, FaSearch, FaTag, FaTags, FaTrash } from 'react-icons/fa';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import Route from '../../../routes/Routes.json';
import { deleteBrand, deleteSubBrand, listBrands, listSubBrands } from '../../../services/brands';
import HorizontalTabPanel from '../../components/HorizontalTabPanel';
import { SubpageAccessDenied, useSubpageTabs } from '../../../utils/pageTabPermissions';
import { getCurrentBrandId, isCurrentBrandRecord } from '../../../utils/currentBrand';

const TABS = [
    { id: 'brands', label: 'Brand', icon: FaTags },
    { id: 'subbrands', label: 'Subbrand', icon: FaTag },
];

const BrandSubbrand = ({ isSuperAdmin = false }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { activeTab, setActiveTab, visibleTabs, canPerform } = useSubpageTabs(
        Route.settings.brandSubbrand,
        TABS,
        'brands',
    );
    const canReadBrands = visibleTabs.some((tab) => tab.id === 'brands');
    const canReadSubbrands = visibleTabs.some((tab) => tab.id === 'subbrands');
    const currentBrandId = getCurrentBrandId();
    const [brands, setBrands] = useState([]);
    const [subBrands, setSubBrands] = useState([]);
    const [search, setSearch] = useState('');
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);
    const [isItemsDropdownOpen, setIsItemsDropdownOpen] = useState(false);
    const [isItemsRendered, setIsItemsRendered] = useState(false);
    const [isItemsClosing, setIsItemsClosing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState('');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState(location.state?.message || '');
    const itemsDropdownRef = useRef(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [brandRows, subBrandRows] = await Promise.all([
                listBrands({ includeAccountCounts: true, includeAllBrands: canReadBrands, order: 'desc' }),
                listSubBrands('', true, { includeAccountCounts: true, includeAllBrands: canReadSubbrands, order: 'desc' }),
            ]);
            setBrands(brandRows);
            setSubBrands(subBrandRows);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Brand and Subbrand records');
        } finally {
            setLoading(false);
        }
    }, [canReadBrands, canReadSubbrands]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    useEffect(() => setCurrentPage(1), [activeTab, itemsPerPage, search]);

    useEffect(() => {
        if (isItemsDropdownOpen) {
            setIsItemsRendered(true);
            setIsItemsClosing(false);
        } else if (isItemsRendered) {
            setIsItemsClosing(true);
            const timer = window.setTimeout(() => {
                setIsItemsRendered(false);
                setIsItemsClosing(false);
            }, 150);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [isItemsDropdownOpen, isItemsRendered]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (itemsDropdownRef.current && !itemsDropdownRef.current.contains(event.target)) {
                setIsItemsDropdownOpen(false);
            }
        };
        if (isItemsDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isItemsDropdownOpen]);

    const filteredBrands = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return brands.filter((brand) => !query || [brand.brandId, brand.code, brand.name, brand.description, brand.dailyPenaltyAmount]
            .some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    }, [brands, search]);

    const filteredSubBrands = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return subBrands.filter((subBrand) => !query || [
            subBrand.subBrandId,
            subBrand.code,
            subBrand.name,
            subBrand.brandId?.name,
            subBrand.brandId?.dailyPenaltyAmount,
            subBrand.contractPrefix,
            subBrand.orReceiptPrefix,
            subBrand.dvReceiptPrefix,
        ].some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    }, [search, subBrands]);

    const subBrandCounts = useMemo(() => {
        const counts = new Map();
        subBrands.forEach((subBrand) => {
            const brandId = String(subBrand.brandId?._id || subBrand.brandId || '');
            if (brandId) counts.set(brandId, (counts.get(brandId) || 0) + 1);
        });
        return counts;
    }, [subBrands]);

    const handleDelete = async () => {
        if (!deleteTarget) return;
        const { item, isBrand } = deleteTarget;
        setDeletingId(item._id);
        setError('');
        setMessage('');
        try {
            if (isBrand) {
                await deleteBrand(item._id);
                setBrands((current) => current.filter((row) => row._id !== item._id));
            } else {
                await deleteSubBrand(item._id);
                setSubBrands((current) => current.filter((row) => row._id !== item._id));
            }
            setMessage('បានលុបទិន្នន័យដោយជោគជ័យ។');
            setDeleteTarget(null);
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចលុបទិន្នន័យបានទេ។');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    const editBrand = (id) => navigate(Route.settings.editBrand.replace(':brandId', encodeURIComponent(id)));
    const editSubBrand = (id) => navigate(Route.settings.editSubBrand.replace(':subBrandId', encodeURIComponent(id)));

    const activeRows = activeTab === 'brands' ? filteredBrands : filteredSubBrands;
    const activeLabel = activeTab === 'brands' ? 'Brands' : 'Subbrands';

    if (!activeTab) return <SubpageAccessDenied />;
    const pageCount = Math.max(1, Math.ceil(activeRows.length / itemsPerPage));
    const pageRows = activeRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const firstItem = activeRows.length ? (currentPage - 1) * itemsPerPage + 1 : 0;
    const lastItem = Math.min(currentPage * itemsPerPage, activeRows.length);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Brand / Subbrand</h1>
                    <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                        <form
                            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 sm:w-64 sm:flex-none"
                            onSubmit={(event) => event.preventDefault()}
                        >
                            <FaSearch className="shrink-0 text-gray-400" />
                            <input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder={`Search ${activeTab === 'brands' ? 'brand' : 'subbrand'}...`}
                                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
                            />
                        </form>
                        {canPerform('create') && (activeTab !== 'brands' || isSuperAdmin) && (
                            <button
                                type="button"
                                onClick={() => navigate(activeTab === 'brands' ? Route.settings.createBrand : Route.settings.createSubBrand)}
                                className="flex shrink-0 items-center justify-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                            >
                                <FaPlus /> Create {activeTab === 'brands' ? 'Brand' : 'Subbrand'}
                            </button>
                        )}
                    </div>
                </header>

                {message && (
                    <div className="mt-3 shrink-0 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</div>
                )}
                {error && (
                    <div className="mt-3 flex shrink-0 items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                        <span>{error}</span>
                        <button type="button" onClick={refresh} className="shrink-0 font-semibold underline">Try again</button>
                    </div>
                )}

                <div className="mt-4 flex shrink-0 items-center gap-2 border-b border-gray-200 select-none" role="tablist" aria-label="Brand configuration">
                    {visibleTabs.map((tab) => {
                        const Icon = tab.icon;
                        const count = tab.id === 'brands' ? brands.length : subBrands.length;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => { setActiveTab(tab.id); setSearch(''); setMessage(''); }}
                                className={`flex cursor-pointer items-center gap-2 rounded-t-[5px] border-b-2 px-5 py-2.5 text-xs font-semibold tracking-wide transition ${isActive
                                    ? 'border-blue-950 bg-white text-blue-950'
                                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                                    }`}
                            >
                                <Icon className={`text-base ${isActive ? 'text-blue-950' : 'text-gray-400'}`} />
                                <span className="text-[11pt]">{tab.label}</span>

                            </button>
                        );
                    })}
                </div>

                <HorizontalTabPanel
                    as="section"
                    activeKey={activeTab}
                    tabOrder={visibleTabs.map((tab) => tab.id)}
                    className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm"
                >
                    {activeTab === 'brands' ? (
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                <tr>
                                    <th className="px-3 py-3">ID Brand</th>
                                    <th className="px-3 py-3">Order num</th>
                                    <th className="px-3 py-3">Code</th>
                                    <th className="px-3 py-3">Brand</th>
                                    <th className="px-3 py-3 text-center">Subbrands</th>
                                    <th className="px-3 py-3 text-center">Accounts</th>
                                    <th className="px-3 py-3 text-center">Late Penalty / Day</th>
                                    <th className="px-3 py-3">Description</th>
                                    <th className="px-3 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                {loading && <tr><td colSpan="9" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                                {!loading && pageRows.map((brand) => (
                                    <tr key={brand._id} className="hover:bg-gray-100">
                                        <td className="px-3 py-2 font-mono">{brand.brandId}</td>
                                        <td className="px-3 py-2">{brand.orderNum ?? '—'}</td>
                                        <td className="px-3 py-2">{brand.code}</td>
                                        <td className="px-3 py-2 font-semibold">{brand.name}</td>
                                        <td className="px-3 py-2 text-center">{subBrandCounts.get(String(brand._id)) || 0}</td>
                                        <td className="px-3 py-2 text-center">{brand.accountCount ?? '—'}</td>
                                        <td className="px-3 py-2 text-center">${Number(brand.dailyPenaltyAmount ?? 1).toFixed(2)}</td>
                                        <td className="max-w-sm truncate px-3 py-2" title={brand.description}>{brand.description || '—'}</td>
                                        <td className="px-3 py-2">
                                            <div className="flex justify-end gap-2">
                                                {canPerform('edit') && (isSuperAdmin || isCurrentBrandRecord(brand, currentBrandId)) && <button type="button" onClick={() => editBrand(brand._id)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${brand.name}`}><FaEdit /></button>}
                                                {canPerform('delete') && (isSuperAdmin || isCurrentBrandRecord(brand, currentBrandId)) && <button type="button" onClick={() => setDeleteTarget({ item: brand, isBrand: true })} disabled={Boolean(deletingId)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50" aria-label={`Delete ${brand.name}`}><FaTrash /></button>}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {!loading && !filteredBrands.length && <tr><td colSpan="9" className="p-6 text-center text-gray-500">មិនមាន Brand ទេ</td></tr>}
                            </tbody>
                        </table>
                    ) : (
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                <tr>
                                    <th className="px-3 py-3">ID Subbrand</th>
                                    <th className="px-3 py-3">Order num</th>
                                    <th className="px-3 py-3">Code</th>
                                    <th className="px-3 py-3">Subbrand</th>
                                    <th className="px-3 py-3">ID Brand</th>
                                    <th className="px-3 py-3">Brand</th>
                                    <th className="px-3 py-3 text-center">Accounts</th>
                                    <th className="px-3 py-3">Late Penalty / Day</th>
                                    <th className="px-3 py-3">Phone Number</th>
                                    <th className="px-3 py-3">Telegram Number</th>
                                    <th className="px-3 py-3">Telegram Username</th>
                                    <th className="px-3 py-3">Email</th>
                                    <th className="px-3 py-3">Contract Prefix</th>
                                    <th className="px-3 py-3">Contract Digits</th>
                                    <th className="px-3 py-3">OR.Receipt Prefix</th>
                                    <th className="px-3 py-3">OR.Receipt Digits</th>
                                    <th className="px-3 py-3">DV.Receipt Prefix</th>
                                    <th className="px-3 py-3">DV.Receipt Digits</th>
                                    <th className="px-3 py-3">Address</th>
                                    <th className="px-3 py-3">Description</th>
                                    <th className="px-3 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                {loading && <tr><td colSpan="21" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                                {!loading && pageRows.map((subBrand) => (
                                    <tr key={subBrand._id} className="hover:bg-gray-100">
                                        <td className="px-3 py-2 font-mono">{subBrand.subBrandId}</td>
                                        <td className="px-3 py-2">{subBrand.orderNum ?? '—'}</td>
                                        <td className="px-3 py-2">{subBrand.code}</td>
                                        <td className="px-3 py-2 font-semibold">{subBrand.name}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.brandId?.brandId || '—'}</td>
                                        <td className="px-3 py-2">{subBrand.brandId?.name || '—'}</td>
                                        <td className="px-3 py-2 text-center">{subBrand.accountCount ?? '—'}</td>
                                        <td className="px-3 py-2">{subBrand.brandId ? `$${Number(subBrand.brandId.dailyPenaltyAmount ?? 1).toFixed(2)}` : '—'}</td>
                                        <td className="px-3 py-2">{subBrand.phoneNumber || '—'}</td>
                                        <td className="px-3 py-2">{subBrand.telegramNumber || '—'}</td>
                                        <td className="px-3 py-2">{subBrand.telegramUsername || '—'}</td>
                                        <td className="px-3 py-2">{subBrand.email || '—'}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.contractPrefix || '—'}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.contractDigits ?? '—'}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.orReceiptPrefix || '—'}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.orReceiptDigits ?? '—'}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.dvReceiptPrefix || '—'}</td>
                                        <td className="px-3 py-2 font-mono">{subBrand.dvReceiptDigits ?? '—'}</td>
                                        <td className="whitespace-nowrap px-3 py-2" title={subBrand.address}>{subBrand.address || '—'}</td>
                                        <td className="max-w-xs truncate px-3 py-2" title={subBrand.description}>{subBrand.description || '—'}</td>
                                        <td className="px-3 py-2">
                                            <div className="flex justify-end gap-2">
                                                {canPerform('edit') && isCurrentBrandRecord(subBrand, currentBrandId) && <button type="button" onClick={() => editSubBrand(subBrand._id)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${subBrand.name}`}><FaEdit /></button>}
                                                {canPerform('delete') && isCurrentBrandRecord(subBrand, currentBrandId) && <button type="button" onClick={() => setDeleteTarget({ item: subBrand, isBrand: false })} disabled={Boolean(deletingId)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50" aria-label={`Delete ${subBrand.name}`}><FaTrash /></button>}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {!loading && !filteredSubBrands.length && <tr><td colSpan="21" className="p-6 text-center text-gray-500">មិនមាន Subbrand ទេ</td></tr>}
                            </tbody>
                        </table>
                    )}
                </HorizontalTabPanel>

                <footer className="mt-4 flex shrink-0 items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500 select-none">
                    <p>Total {activeLabel}: <span className="ml-2">{activeRows.length}</span></p>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <p>Items per page:</p>
                            <div className="relative inline-block" ref={itemsDropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => setIsItemsDropdownOpen((open) => !open)}
                                    aria-expanded={isItemsDropdownOpen}
                                    className="flex min-w-15 cursor-pointer select-none items-center justify-between gap-1 border-b border-b-gray-500 pb-0.5 text-xs font-semibold text-gray-700 transition hover:border-b-blue-600 hover:text-blue-600"
                                >
                                    <span>{itemsPerPage}</span>
                                    <MdKeyboardArrowDown className={`text-base text-gray-500 transition-transform duration-200 ${isItemsDropdownOpen ? 'rotate-180' : 'rotate-0'}`} />
                                </button>
                                {isItemsRendered && (
                                    <div className={`absolute bottom-full left-1/2 z-50 mb-1 w-16 -translate-x-1/2 select-none rounded-lg border border-gray-200 bg-white py-1 shadow-lg ${isItemsClosing ? 'animate-dropdown-up-out' : 'animate-dropdown-up'}`}>
                                        {[10, 25, 50, 100, 500].map((size) => (
                                            <button
                                                key={size}
                                                type="button"
                                                onClick={() => {
                                                    setItemsPerPage(size);
                                                    setIsItemsDropdownOpen(false);
                                                }}
                                                className={`w-full cursor-pointer py-1.5 text-center text-xs font-medium transition ${itemsPerPage === size
                                                    ? 'bg-blue-600 font-bold text-white'
                                                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                                                    }`}
                                            >
                                                {size}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                        <p>{firstItem} - {lastItem} of {activeRows.length}</p>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                disabled={currentPage <= 1}
                                onClick={() => setCurrentPage((page) => page - 1)}
                                className="cursor-pointer rounded-full p-1 text-2xl transition duration-300 hover:bg-gray-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Previous page"
                            >
                                <MdKeyboardArrowLeft />
                            </button>
                            <button
                                type="button"
                                disabled={currentPage >= pageCount}
                                onClick={() => setCurrentPage((page) => page + 1)}
                                className="cursor-pointer rounded-full p-1 text-2xl transition duration-300 hover:bg-gray-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Next page"
                            >
                                <MdKeyboardArrowRight />
                            </button>
                        </div>
                    </div>
                </footer>
            </div>
            {deleteTarget && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-delete-title"
                >
                    <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
                        <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                                <FaTrash />
                            </span>
                            <div>
                                <h2 id="confirm-delete-title" className="text-lg font-bold text-gray-800">
                                    បញ្ជាក់ការលុប {deleteTarget.isBrand ? 'Brand' : 'Subbrand'}
                                </h2>
                                <p className="mt-2 text-sm text-gray-600">
                                    តើអ្នកប្រាកដថាចង់លុប <strong>{deleteTarget.item.name}</strong> មែនទេ?
                                </p>
                                <p className="mt-1 text-xs text-gray-500">សកម្មភាពនេះមិនអាចត្រឡប់ក្រោយបានទេ។</p>
                            </div>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(null)}
                                disabled={Boolean(deletingId)}
                                className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                            >
                                បោះបង់
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={Boolean(deletingId)}
                                className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {deletingId ? 'កំពុងលុប…' : 'លុប'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
};

export default BrandSubbrand;

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    FaBuilding,
    FaCheck,
    FaCodeBranch,
    FaFileExcel,
    FaFolderOpen,
    FaMoon,
    FaShieldAlt,
    FaSignOutAlt,
    FaSun,
    FaSyncAlt,
    FaUserCircle,
} from 'react-icons/fa';
import { FaAnglesLeft, FaAnglesRight } from 'react-icons/fa6';
import './Header.css';
import Route from '../../routes/Routes.json';
import { listContracts } from '../../services/contracts';
import { getLocationSyncStatus, startLocationSync } from '../../services/locations';
import { isActivatedReportContract, summarizeActivatedContracts } from '../Report/activatedReportUtils';
import { summarizeInstallmentReport } from '../Report/installmentReportUtils';
import {
    exportAllVisibleTablePages,
    getRouteExportRoot,
    getTableExportHandler,
    getVisibleModalTableRoot,
    getVisibleTables,
} from '../../utils/excelExport';

function getId(value) {
    return String(value?._id || value || '');
}

function formatMoney(value) {
    return `$${Number(value || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

const Header = ({
    session,
    selectedBrandId,
    selectedSubBrandId,
    onBrandChange,
    onSubBrandChange,
    onLogout,
    isSidebarOpen,
    onToggleSidebar,
    isVisible = true,
}) => {
    const location = useLocation();
    const navigate = useNavigate();
    const headerRef = useRef(null);
    const logoutCloseTimer = useRef(null);
    const [openMenu, setOpenMenu] = useState('');
    const [isDarkMode, setIsDarkMode] = useState(() => document.documentElement.dataset.theme === 'dark');
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const [logoutConfirmClosing, setLogoutConfirmClosing] = useState(false);
    const [addressSyncStatus, setAddressSyncStatus] = useState(null);
    const [hasExportableTable, setHasExportableTable] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const [financialTotals, setFinancialTotals] = useState({
        requested: 0,
        received: 0,
        payable: 0,
        loading: true,
        error: '',
    });
    const brands = session?.brands || [];
    const brand = brands.find((item) => getId(item) === selectedBrandId) || session?.brand;
    const subBrands = (session?.subBrands || []).filter((item) => (
        !session?.account?.isSuperAdmin || getId(item.brandId) === selectedBrandId
    ));
    const brandOptions = brands.map((item) => ({
        value: getId(item),
        label: item.name,
    }));
    const subBrandOptions = subBrands.length
        ? [
            { value: 'all', label: 'All' },
            ...subBrands.map((subBrand) => ({
                value: getId(subBrand),
                label: subBrand.name,
            })),
        ]
        : [];
    const selectedSubBrand = subBrands.find((item) => getId(item) === selectedSubBrandId);
    const selectedSubBrandLabel = selectedSubBrandId === 'all'
        ? 'All'
        : selectedSubBrand?.name || 'Select Subbrand';

    const toggleColorTheme = () => {
        const nextTheme = isDarkMode ? 'light' : 'dark';
        setIsDarkMode(nextTheme === 'dark');
        document.documentElement.dataset.theme = nextTheme;
        localStorage.setItem('color-theme', nextTheme);
    };

    useEffect(() => {
        if (isVisible) return;
        setOpenMenu('');
        setShowLogoutConfirm(false);
        setLogoutConfirmClosing(false);
    }, [isVisible]);

    useEffect(() => {
        let isCurrent = true;
        setFinancialTotals((current) => ({ ...current, loading: true, error: '' }));
        listContracts('all', { includeAllSubBrands: true })
            .then((contracts) => {
                const activatedContracts = contracts.filter(isActivatedReportContract);
                const requested = summarizeActivatedContracts(activatedContracts).totalLoanAmount;
                const totals = summarizeInstallmentReport(activatedContracts)
                    .reduce((result, group) => ({
                        received: result.received + group.principalInterestLateNonCompliancePaid,
                        payable: result.payable + group.principalInterestLateNonComplianceTotal,
                    }), { received: 0, payable: 0 });
                if (isCurrent) {
                    setFinancialTotals({ requested, ...totals, loading: false, error: '' });
                }
            })
            .catch((error) => {
                if (isCurrent) {
                    setFinancialTotals((current) => ({
                        ...current,
                        loading: false,
                        error: error.message || 'Could not load financial totals',
                    }));
                }
            });
        return () => {
            isCurrent = false;
        };
    }, [session?.account?._id, selectedBrandId]);

    useEffect(() => {
        setExportError('');
        const updateTableAvailability = () => {
            const hasTable = getVisibleTables(getRouteExportRoot()).length > 0;
            setHasExportableTable((current) => current === hasTable ? current : hasTable);
        };
        const observer = new MutationObserver(updateTableAvailability);
        observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['class', 'hidden', 'style'],
            childList: true,
            subtree: true,
        });
        updateTableAvailability();
        return () => observer.disconnect();
    }, [location.key, location.pathname, location.search]);

    const exportCurrentTable = async () => {
        setIsExporting(true);
        setExportError('');
        try {
            const root = getRouteExportRoot();
            const modalTableRoot = getVisibleModalTableRoot(root);
            if (modalTableRoot) {
                await exportAllVisibleTablePages(modalTableRoot, { pathname: location.pathname });
                return;
            }
            const footer = [...(root?.querySelectorAll('[data-excel-export-handler]') || [])]
                .find((element) => element.getClientRects().length > 0);
            if (footer) {
                const exportHandler = getTableExportHandler(footer);
                if (!exportHandler) throw new Error('The table export is still getting ready. Please try again.');
                await exportHandler();
            } else {
                await exportAllVisibleTablePages(root, { pathname: location.pathname });
            }
        } catch (error) {
            setExportError(error.message || 'Could not export this table.');
        } finally {
            setIsExporting(false);
        }
    };

    useEffect(() => {
        if (!openMenu) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!headerRef.current?.contains(event.target)) setOpenMenu('');
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setOpenMenu('');
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [openMenu]);

    const closeLogoutConfirm = useCallback((afterClose) => {
        if (logoutCloseTimer.current) return;
        setLogoutConfirmClosing(true);
        const closingDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 180;
        logoutCloseTimer.current = window.setTimeout(() => {
            logoutCloseTimer.current = null;
            setShowLogoutConfirm(false);
            setLogoutConfirmClosing(false);
            afterClose?.();
        }, closingDuration);
    }, []);

    useEffect(() => () => {
        if (logoutCloseTimer.current) window.clearTimeout(logoutCloseTimer.current);
    }, []);

    useEffect(() => {
        if (!showLogoutConfirm) return undefined;
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') closeLogoutConfirm();
        };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [closeLogoutConfirm, showLogoutConfirm]);

    useEffect(() => {
        if (openMenu !== 'addressSync' || !addressSyncStatus?.running) return undefined;
        let isCurrent = true;
        const pollStatus = async () => {
            try {
                const status = await getLocationSyncStatus();
                if (isCurrent) setAddressSyncStatus(status);
            } catch (error) {
                if (isCurrent) {
                    setAddressSyncStatus((current) => ({
                        ...current,
                        running: false,
                        phase: 'error',
                        error: error.message || 'Could not load address sync status',
                    }));
                }
            }
        };
        pollStatus();
        const timer = window.setInterval(pollStatus, 700);
        return () => {
            isCurrent = false;
            window.clearInterval(timer);
        };
    }, [addressSyncStatus?.running, openMenu]);

    useEffect(() => {
        if (openMenu !== 'addressSync'
            || addressSyncStatus?.phase !== 'complete'
            || addressSyncStatus.added > 0
            || addressSyncStatus.updated > 0) return undefined;
        const timer = window.setTimeout(() => setOpenMenu(''), 1400);
        return () => window.clearTimeout(timer);
    }, [addressSyncStatus, openMenu]);

    const toggleMenu = (menu) => {
        setOpenMenu((current) => current === menu ? '' : menu);
    };

    const runAddressSync = async () => {
        setAddressSyncStatus({
            running: true,
            phase: 'starting',
            progress: 0,
            scanned: 0,
            total: 0,
            added: 0,
            updated: 0,
            unchanged: 0,
            error: '',
        });
        try {
            setAddressSyncStatus(await startLocationSync());
        } catch (error) {
            setAddressSyncStatus({
                running: false,
                phase: 'error',
                progress: 0,
                error: error.message || 'Could not start address sync',
            });
        }
    };

    const toggleAddressSync = () => {
        if (openMenu === 'addressSync') {
            setOpenMenu('');
            return;
        }
        setOpenMenu('addressSync');
        if (!addressSyncStatus?.running) runAddressSync();
    };

    const syncPhaseLabel = {
        starting: 'Preparing to scan Firebase locations…',
        fetching: 'Loading locations from Firebase…',
        comparing: 'Scanning for new or changed locations…',
        syncing: 'Saving location updates to the database…',
        complete: 'Location scan complete',
        error: 'Location scan failed',
    }[addressSyncStatus?.phase] || 'Ready to scan locations';

    const requestLogout = () => {
        setOpenMenu('');
        setLogoutConfirmClosing(false);
        setShowLogoutConfirm(true);
    };

    return (
        <header ref={headerRef} className="app-header flex h-[52px] w-full items-center justify-between gap-3 px-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                    type="button"
                    onClick={onToggleSidebar}
                    aria-label={isSidebarOpen ? 'Collapse navigation menu' : 'Expand navigation menu'}
                    aria-expanded={isSidebarOpen}
                    aria-controls="primary-navigation"
                    title={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
                    className="header-action shrink-0"
                >
                    <span className={`inline-flex transition-transform duration-300 ${isSidebarOpen ? 'rotate-0' : 'rotate-180'}`}>
                        {isSidebarOpen ? <FaAnglesLeft /> : <FaAnglesRight />}
                    </span>
                </button>
                <Link to="" className="header-brand flex shrink-0 items-center gap-2">
                    <span className="header-brand-mark" aria-hidden="true">
                        <FaShieldAlt className="text-xs" />
                    </span>
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-white">SYSTEM</h3>
                        {brand?.name && (
                            <span className="max-w-32 truncate rounded-full border border-white/25 bg-white/12 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-sky-100">
                                {brand.name}
                            </span>
                        )}
                    </div>
                </Link>
                <div
                    role="group"
                    aria-label="All contract financial totals"
                    className="header-financial-totals flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pl-1"
                >
                    {financialTotals.loading ? (
                        <div className="flex items-center gap-1.5">
                            {['Requested', 'Received', 'Payable'].map((label) => (
                                <div key={label} className="header-metric-pill animate-pulse opacity-75">
                                    <span className="text-[8px] font-semibold uppercase tracking-wide text-white/75">{label}</span>
                                    <span className="mt-0.5 h-3 w-12 rounded bg-white/25" />
                                </div>
                            ))}
                        </div>
                    ) : financialTotals.error ? (
                        <span role="alert" title={financialTotals.error} className="shrink-0 text-[10px] font-medium text-white">
                            Totals unavailable
                        </span>
                    ) : [
                        {
                            label: 'Requested',
                            value: financialTotals.requested,
                            dotClass: 'bg-sky-300',
                            title: 'Total loan requested, including redeemed contracts',
                        },
                        {
                            label: 'Received',
                            value: financialTotals.received,
                            dotClass: 'bg-emerald-300',
                            title: 'Total received, including late and non-compliance penalties',
                        },
                        {
                            label: 'Payable',
                            value: financialTotals.payable,
                            dotClass: 'bg-amber-300',
                            title: 'Total payable by schedule, including penalties',
                        },
                    ].map((item) => (
                        <div
                            key={item.label}
                            title={item.title}
                            className="header-metric-pill"
                        >
                            <span className="flex items-center gap-1 text-[8px] font-semibold uppercase tracking-wide text-blue-100/85">
                                <span className={`h-1.5 w-1.5 rounded-full ${item.dotClass}`} aria-hidden="true" />
                                {item.label}
                            </span>
                            <span className="text-[10.5px] font-bold tabular-nums">{formatMoney(item.value)}</span>
                        </div>
                    ))}
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
                {hasExportableTable && (
                    <div className="relative">
                        <button
                            type="button"
                            onClick={exportCurrentTable}
                            disabled={isExporting}
                            aria-label="Export table to Excel"
                            title={exportError || 'Export table to Excel (.xlsx)'}
                            className="header-action disabled:cursor-wait disabled:opacity-60"
                        >
                            <FaFileExcel className={isExporting ? 'animate-pulse' : ''} />
                        </button>
                        {exportError && (
                            <p role="alert" className="absolute right-0 top-full z-[1000] mt-2 w-72 rounded-lg border border-red-200 bg-white p-3 text-xs text-red-700 shadow-lg">
                                {exportError}
                            </p>
                        )}
                    </div>
                )}
                <button
                    type="button"
                    onClick={() => {
                        const from = `${location.pathname}${location.search}`;
                        navigate(`${Route.workspace}?from=${encodeURIComponent(from)}`);
                    }}
                    aria-label="Open workspace"
                    title="Workspace"
                    className="header-action"
                >
                    <FaFolderOpen />
                </button>
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => toggleMenu('brand')}
                        disabled={!session?.account?.isSuperAdmin || brands.length < 2}
                        aria-label={`Brand: ${brand?.name || 'None'}`}
                        aria-expanded={openMenu === 'brand'}
                        title={brand?.name || 'Brand'}
                        className={`header-action ${openMenu === 'brand' ? 'is-open' : ''}`}
                    >
                        <FaBuilding />
                    </button>
                    {openMenu === 'brand' && (
                        <div className="header-popover absolute right-0 top-full z-[1000] mt-2 min-w-52 p-1.5">
                            <p className="header-popover-label">Select Brand</p>
                            {brandOptions.map((option) => {
                                const selected = option.value === selectedBrandId;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => {
                                            onBrandChange(option.value);
                                            setOpenMenu('');
                                        }}
                                        className={`header-option ${selected ? 'is-selected' : ''}`}
                                    >
                                        <span className="truncate">{option.label}</span>
                                        {selected && <FaCheck className="shrink-0 text-[11px] text-blue-600" aria-hidden="true" />}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
                {subBrands.length > 0 && (
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => toggleMenu('subbrand')}
                            aria-label={`Subbrand: ${selectedSubBrandLabel}`}
                            aria-expanded={openMenu === 'subbrand'}
                            title={selectedSubBrandLabel}
                            className={`header-action ${openMenu === 'subbrand' ? 'is-open' : ''}`}
                        >
                            <FaCodeBranch />
                        </button>
                        {openMenu === 'subbrand' && (
                            <div className="header-popover absolute right-0 top-full z-[1000] mt-2 min-w-52 p-1.5">
                                <p className="header-popover-label">Select Subbrand</p>
                                {subBrandOptions.map((option) => {
                                    const selected = option.value === selectedSubBrandId;
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            onClick={() => {
                                                onSubBrandChange(option.value);
                                                setOpenMenu('');
                                            }}
                                            className={`header-option ${selected ? 'is-selected' : ''}`}
                                        >
                                            <span className="truncate">{option.label}</span>
                                            {selected && <FaCheck className="shrink-0 text-[11px] text-blue-600" aria-hidden="true" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
                {session?.account?.isSuperAdmin && (
                    <div className="relative">
                        <button
                            type="button"
                            onClick={toggleAddressSync}
                            aria-label="Scan Firebase locations"
                            aria-expanded={openMenu === 'addressSync'}
                            title="Scan Firebase locations"
                            className={`header-action ${openMenu === 'addressSync' ? 'is-open' : ''}`}
                        >
                            <FaSyncAlt className={addressSyncStatus?.running ? 'animate-spin' : ''} />
                        </button>
                        {openMenu === 'addressSync' && (
                            <div
                                role="status"
                                className="header-popover absolute right-0 top-full z-[1000] mt-2 w-80 p-4"
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <h2 className="text-sm font-semibold text-gray-800">Firebase Location Sync</h2>
                                    <span className="text-xs font-bold text-blue-700">
                                        {addressSyncStatus?.progress || 0}%
                                    </span>
                                </div>
                                <p className="mt-2 text-xs text-gray-600">{syncPhaseLabel}</p>
                                <div
                                    className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200"
                                    role="progressbar"
                                    aria-label="Location scan progress"
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={addressSyncStatus?.progress || 0}
                                >
                                    <div
                                        className="h-full rounded-full bg-blue-700 transition-all duration-300"
                                        style={{ width: `${addressSyncStatus?.progress || 0}%` }}
                                    />
                                </div>
                                {addressSyncStatus?.running && (
                                    <p className="mt-2 text-[11px] text-gray-500">
                                        Scanned {addressSyncStatus.scanned || 0} of {addressSyncStatus.total || 0} locations
                                    </p>
                                )}
                                {addressSyncStatus?.phase === 'complete' && (
                                    <p className="mt-2 text-xs text-gray-700">
                                        {addressSyncStatus.added || addressSyncStatus.updated
                                            ? `Collected ${addressSyncStatus.added} new and updated ${addressSyncStatus.updated} locations.`
                                            : 'No new or changed location data was found.'}
                                    </p>
                                )}
                                {addressSyncStatus?.error && (
                                    <p role="alert" className="mt-2 text-xs text-red-600">{addressSyncStatus.error}</p>
                                )}
                                {addressSyncStatus?.phase !== 'complete' && !addressSyncStatus?.running
                                    && addressSyncStatus?.phase !== 'error' && (
                                        <p className="mt-2 text-xs text-gray-500">The scan will begin now.</p>
                                    )}
                                {!addressSyncStatus?.running && (
                                    <div className="mt-3 flex justify-end gap-2">
                                        {addressSyncStatus?.phase === 'complete'
                                            && (addressSyncStatus.added > 0 || addressSyncStatus.updated > 0)
                                            && (
                                                <button type="button" onClick={runAddressSync} className="header-option">
                                                    Scan again
                                                </button>
                                            )}
                                        <button type="button" onClick={() => setOpenMenu('')} className="header-option">
                                            Close
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
                <button
                    type="button"
                    onClick={toggleColorTheme}
                    aria-label={`Switch to ${isDarkMode ? 'light' : 'dark'} mode`}
                    aria-pressed={isDarkMode}
                    title={`Switch to ${isDarkMode ? 'light' : 'dark'} mode`}
                    className="header-action"
                >
                    {isDarkMode ? <FaSun /> : <FaMoon />}
                </button>
                <div className="relative">
                    {!session?.account?.isSuperAdmin ? (
                        <>
                            <button
                                type="button"
                                onClick={() => toggleMenu('profile')}
                                aria-label="Account Profile menu"
                                aria-expanded={openMenu === 'profile'}
                                title={session?.account?.name || 'Account Profile'}
                                className={`header-action ${session?.account?.profileImage ? 'header-action-avatar' : ''} ${openMenu === 'profile' ? 'is-open' : ''}`}
                            >
                                {session?.account?.profileImage ? (
                                    <img
                                        src={session.account.profileImage}
                                        alt={session?.account?.name || 'Profile'}
                                        className="header-action-avatar-img"
                                    />
                                ) : (
                                    <FaUserCircle />
                                )}
                            </button>
                            {openMenu === 'profile' && (
                                <div className="header-popover absolute right-0 top-full z-[1000] mt-2 min-w-52 p-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigate(Route.profile);
                                            setOpenMenu('');
                                        }}
                                        className="header-profile-summary w-full rounded-[10px] text-left transition hover:bg-blue-50"
                                        title="Open Profile"
                                    >
                                        <p className="truncate text-sm font-semibold text-gray-800">{session?.account?.name}</p>
                                        <p className="truncate text-xs text-gray-500">{session?.account?.username}</p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={requestLogout}
                                        className="header-option is-danger"
                                    >
                                        Sign out
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={requestLogout}
                            aria-label="Sign out"
                            title="Sign out"
                            className="header-action"
                        >
                            <FaSignOutAlt />
                        </button>
                    )}
                </div>
            </div>
            {showLogoutConfirm && createPortal(
                <div
                    className={`logout-confirm-backdrop${logoutConfirmClosing ? ' is-closing' : ''}`}
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="logout-confirm-title"
                    aria-describedby="logout-confirm-description"
                    onClick={() => closeLogoutConfirm()}
                >
                    <div
                        className={`logout-confirm-card${logoutConfirmClosing ? ' is-closing' : ''}`}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="logout-confirm-icon">
                            <FaSignOutAlt aria-hidden="true" />
                        </div>
                        <h2 id="logout-confirm-title">Sign out?</h2>
                        <p id="logout-confirm-description">Are you sure you want to sign out of your account?</p>
                        <div className="logout-confirm-actions">
                            <button
                                type="button"
                                autoFocus
                                onClick={() => closeLogoutConfirm()}
                                className="logout-confirm-cancel"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => closeLogoutConfirm(onLogout)}
                                className="logout-confirm-submit"
                            >
                                Sign out
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </header>
    );
};

export default Header;

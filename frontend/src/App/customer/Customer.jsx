import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaEye } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import { useSearchParams } from 'react-router-dom';
import { getCustomerDetails } from '../../services/contracts';
import formatDateTime from '../contract/utils/formatDateTime';
import { normalizeRelativePhones } from '../../utils/relativePhones';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { normalizeHistoryServiceEntries } from '../contract/applicent/page/applicantFormUtils';
import { getInstallmentRows } from '../installment/installment/installmentRows';
import { getAutoWaive, getNonComplianceTotal, getSystemFeeTotal } from '../installment/installment/repaymentScheduleUtils';
import ReceiptLink from '../installment/Recipt/components/ReceiptLink';
import CustomerPortalQrModal from './CustomerPortalQrModal';

const TABS = [
    { id: 'personal', label: 'Customer Info' },
    { id: 'address', label: 'Address' },
    { id: 'device', label: 'Device History' },
    { id: 'contracts', label: 'Contracts' },
    { id: 'registration', label: 'Registration / Approve' },
    { id: 'payments', label: 'Payment Accounting' },
];
const ADDRESS_TYPES = [
    { prefix: 'birth', label: 'Birth Address' },
    { prefix: 'permanent', label: 'Permanent Address' },
    { prefix: 'current', label: 'Current Address' },
];
const ADDRESS_FIELDS = [
    { suffix: 'Province', label: 'Province' },
    { suffix: 'District', label: 'District' },
    { suffix: 'Commune', label: 'Commune' },
    { suffix: 'Village', label: 'Village' },
    { suffix: 'Street', label: 'Street' },
    { suffix: 'House', label: 'House' },
];

function displayValue(value) {
    if (value === undefined || value === null || value === '') return '—';
    if (Array.isArray(value)) return value.filter(Boolean).join(', ') || '—';
    return String(value);
}

function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function formatBirthDate(value) {
    if (!value) return '—';
    const raw = String(value).trim();
    const dayFirst = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (dayFirst) return raw;

    const yearFirst = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (yearFirst) return `${yearFirst[3]}-${yearFirst[2]}-${yearFirst[1]}`;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return raw;
    return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
}

function formatAmount(value) {
    if (value === undefined || value === null || value === '') return '—';
    const amount = Number(value);
    return Number.isFinite(amount) ? `$ ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
}

function formatInstallmentAmount(value) {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
}

function formatStatus(value) {
    return displayValue(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getHistoryServices(value) {
    return normalizeHistoryServiceEntries(value).filter((entry) => (
        [entry.name, entry.status, entry.description].some((field) => String(field || '').trim())
    ));
}

function DetailField({ label, value }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-slate-800">{displayValue(value)}</dd>
        </div>
    );
}

function CustomerAddressTable({ data }) {
    return (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-[1050px] w-full text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                    <tr>
                        <th className="px-4 py-3">Address Type</th>
                        {ADDRESS_FIELDS.map(({ suffix, label }) => (
                            <th key={suffix} className="px-4 py-3">{label}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {ADDRESS_TYPES.map(({ prefix, label }) => (
                        <tr key={prefix} className="hover:bg-slate-50">
                            <th scope="row" className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700">{label}</th>
                            {ADDRESS_FIELDS.map(({ suffix }) => (
                                <td key={suffix} className="whitespace-nowrap px-4 py-3 text-slate-700">
                                    {displayValue(data[`${prefix}${suffix}`])}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function SectionTitle({ children }) {
    return <h2 className="mb-4 text-lg font-bold text-slate-800">{children}</h2>;
}

function getInstallmentStatus(item, latestPayment, paidOffMonth) {
    if (paidOffMonth !== undefined && item.installment > paidOffMonth) return '';
    if (latestPayment?.kind === 'payoff' && ['Paid', 'Paid off'].includes(latestPayment.status)) {
        return 'Paid off';
    }
    if (item.dueStatus === 'Overdue') {
        return `Overdue ${item.lateDays} ${item.lateDays === 1 ? 'day' : 'days'}`;
    }
    if (item.dueStatus === 'Due Today') return 'Due Today';
    if (item.dueStatus === 'Upcoming' && Number.isFinite(item.daysFromDue) && item.daysFromDue > 0) {
        return `Due in ${item.daysFromDue} ${item.daysFromDue === 1 ? 'day' : 'days'}`;
    }
    return item.dueStatus;
}

function InstallmentStatus({ value }) {
    const color = value === 'Paid' || value === 'Paid off'
        ? 'bg-green-500'
        : value.startsWith('Overdue')
            ? 'bg-red-500'
            : value === 'Pending Paid' || value === 'Due Today'
                ? 'bg-amber-500'
                : 'bg-blue-600';

    return (
        <span className={`block w-fit rounded-full px-2 py-1 text-[10px] font-bold text-white ${color}`}>
            {value}
        </span>
    );
}

function RelativePhonesTable({ value }) {
    const relatives = normalizeRelativePhones(value).filter((relative) => (
        relative.name || relative.phone || relative.relationship
    ));

    return (
        <div className="mt-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-800">Relative Phone(s)</h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-[600px] w-full text-left text-sm">
                    <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                        <tr>
                            <th className="px-4 py-3">Relative Name</th>
                            <th className="px-4 py-3">Relationship</th>
                            <th className="px-4 py-3">Phone Number</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {relatives.map((relative, index) => (
                            <tr key={`${relative.phone}-${index}`} className="hover:bg-slate-50">
                                <td className="px-4 py-3">{displayValue(relative.name)}</td>
                                <td className="px-4 py-3">{displayValue(relative.relationship)}</td>
                                <td className="px-4 py-3">{displayValue(relative.phone)}</td>
                            </tr>
                        ))}
                        {!relatives.length && (
                            <tr><td colSpan={3} className="px-4 py-5 text-center text-slate-500">No relative contacts recorded.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function formatActionDate(action) {
    if (!action) return '—';
    return formatDateTime(action.date, action.time);
}

function HistoryServiceModal({ contractNumber, entries, onClose }) {
    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4"
            role="presentation"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="customer-history-service-title"
                className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            >
                <div className="mb-4 flex items-start justify-between gap-4">
                    <div>
                        <h2 id="customer-history-service-title" className="text-lg font-bold text-slate-900">History Service</h2>
                        <p className="mt-1 text-sm text-slate-500">Contract {displayValue(contractNumber)}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close History Service"
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                    >
                        <MdClose className="text-xl" />
                    </button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="min-w-[560px] w-full text-left text-sm">
                        <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                            <tr>
                                <th className="px-4 py-3">History Service Name</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3">Description</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {entries.map((entry, index) => (
                                <tr key={`${entry.settingId || entry.name}-${index}`}>
                                    <td className="px-4 py-3">{displayValue(entry.name)}</td>
                                    <td className="px-4 py-3">{displayValue(entry.status)}</td>
                                    <td className="px-4 py-3">{displayValue(entry.description)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}

function PaymentHistory({ contracts }) {
    const events = useMemo(() => contracts.flatMap((contract) => {
        const data = contract.data || {};
        const entries = [];
        if (contract.disbursement) {
            const disbursement = contract.disbursement;
            entries.push({
                key: `${contract._id}-disbursement`,
                contract,
                date: disbursement.date || disbursement.recordedAt,
                time: disbursement.time,
                type: 'Disbursement',
                installment: '—',
                status: contract.accountingStatus || 'Disbursed',
                amount: disbursement.amount,
                receipt: disbursement.dvReceipt,
                paidBy: disbursement.officerName,
                paymentMethod: disbursement.paymentMethod2,
                fromAccount: disbursement.fromAccount,
                toAccount: disbursement.toAccount,
            });
        }

        (contract.paymentSchedule?.rows || []).forEach((row, index) => {
            (row.payments || []).forEach((payment, paymentIndex) => {
                entries.push({
                    key: `${contract._id}-${row.month || index + 1}-${payment.paymentId || payment.orReceipt || paymentIndex}`,
                    contract,
                    date: payment.date || payment.recordedAt,
                    time: payment.time,
                    type: payment.kind || payment.paymentType || (payment.penaltyAmount ? 'Penalty' : 'Installment'),
                    installment: row.month || index + 1,
                    status: payment.status || payment.paymentStatus,
                    amount: payment.paymentAmount ?? payment.amount,
                    receipt: payment.orReceipt || payment.reference,
                    paidBy: payment.submittedBy,
                    paymentMethod: payment.paymentMethod,
                    fromAccount: payment.fromAccount,
                    toAccount: payment.toAccount,
                    verifiedBy: payment.checkedBy || payment.rejectedBy,
                    verifiedDate: payment.checkedDate || payment.rejectedAt,
                    verifiedTime: payment.checkedTime,
                });
            });
        });

        return entries.map((entry) => ({ ...entry, customerName: data.nameEn || data.nameKh }));
    }).sort((left, right) => new Date(right.date || 0).getTime() - new Date(left.date || 0).getTime()), [contracts]);

    if (!events.length) {
        return <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">No payment records are available for this customer.</p>;
    }

    return (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-[1500px] w-full text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                    <tr>
                        <th className="px-3 py-3">Payment Date & Time</th>
                        <th className="px-3 py-3">Contract</th>
                        <th className="px-3 py-3">Type</th>
                        <th className="px-3 py-3">Month</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Amount</th>
                        <th className="px-3 py-3">Paid By</th>
                        <th className="px-3 py-3">Payment Method</th>
                        <th className="px-3 py-3">From Account</th>
                        <th className="px-3 py-3">To Account</th>
                        <th className="px-3 py-3">Verified By</th>
                        <th className="px-3 py-3">Verified Date & Time</th>
                        <th className="px-3 py-3">Receipt</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {events.map((event) => (
                        <tr key={event.key} className="hover:bg-slate-50">
                            <td className="whitespace-nowrap px-3 py-3">{formatDateTime(event.date, event.time)}</td>
                            <td className="px-3 py-3">{displayValue(event.contract.contractNumber)}</td>
                            <td className="px-3 py-3">{formatStatus(event.type)}</td>
                            <td className="px-3 py-3">{event.installment}</td>
                            <td className="px-3 py-3">{formatStatus(event.status)}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right">{formatAmount(event.amount)}</td>
                            <td className="px-3 py-3">{displayValue(event.paidBy)}</td>
                            <td className="px-3 py-3">{displayValue(event.paymentMethod)}</td>
                            <td className="px-3 py-3">{displayValue(event.fromAccount)}</td>
                            <td className="px-3 py-3">{displayValue(event.toAccount)}</td>
                            <td className="px-3 py-3">{displayValue(event.verifiedBy)}</td>
                            <td className="whitespace-nowrap px-3 py-3">
                                {event.verifiedDate
                                    ? formatDateTime(event.verifiedDate, event.verifiedTime)
                                    : '—'}
                            </td>
                            <td className="px-3 py-3">{displayValue(event.receipt)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function Customer() {
    const canPerform = usePageActionPermissions(Route.customer);
    const [searchParams] = useSearchParams();
    const customerId = (searchParams.get('customerId') || '').trim();
    const [customer, setCustomer] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState('personal');
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);
    const [historyServiceModal, setHistoryServiceModal] = useState(null);
    const closeHistoryServiceModal = useCallback(() => setHistoryServiceModal(null), []);

    useEffect(() => {
        if (!customerId) {
            setCustomer(null);
            setError('');
            setLoading(false);
            setHistoryServiceModal(null);
            setActiveTab('personal');
            return undefined;
        }

        let isCurrent = true;
        setLoading(true);
        setError('');
        setCustomer(null);
        setHistoryServiceModal(null);
        setActiveTab('personal');

        getCustomerDetails(customerId)
            .then((result) => {
                if (!isCurrent) return;
                setCustomer(result);
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message || 'Unable to load customer details.');
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });

        return () => {
            isCurrent = false;
        };
    }, [customerId]);

    const contracts = customer?.contracts || [];
    const latestContract = contracts[contracts.length - 1];
    const latestData = latestContract?.data || {};
    const paymentScheduleRows = useMemo(() => getInstallmentRows(contracts), [contracts]);
    const paidOffMonthByContract = useMemo(() => {
        const monthsByContract = new Map();
        paymentScheduleRows.forEach((item) => {
            const contractId = String(item.contract._id);
            const payments = Array.isArray(item.row.payments) ? item.row.payments : [];
            payments
                .filter((payment) => payment.kind === 'payoff' && ['Paid', 'Paid off'].includes(payment.status))
                .forEach((payment) => {
                    const allocations = Array.isArray(payment.allocations) && payment.allocations.length
                        ? payment.allocations
                        : [{ month: item.installment }];
                    allocations.forEach((allocation) => {
                        const month = Number(allocation.month);
                        if (!Number.isFinite(month)) return;
                        const currentMonth = monthsByContract.get(contractId);
                        monthsByContract.set(
                            contractId,
                            currentMonth === undefined ? month : Math.min(currentMonth, month),
                        );
                    });
                });
        });
        return monthsByContract;
    }, [paymentScheduleRows]);

    return (
        <main className="mx-auto w-full max-w-[1500px] p-4 md:p-6">
            <header className="mb-6">
                <p className="text-sm font-semibold uppercase tracking-wider text-violet-700">Customer Profile</p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">Customer Details</h1>
            </header>

            {!customerId ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
                    <h2 className="text-lg font-semibold text-slate-800">Choose a customer to view their details</h2>
                    <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
                        Open any contract, payment, or report table and select the underlined Customer ID to load that customer's profile and history.
                    </p>
                </div>
            ) : loading ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">Loading customer details...</div>
            ) : error ? (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
            ) : customer ? (
                <div className="space-y-5">
                    <section className="flex flex-col justify-between gap-4 rounded-xl bg-gradient-to-r from-violet-950 to-indigo-900 p-5 text-white shadow-sm sm:flex-row sm:items-center">
                        <div>
                            <p className="text-sm text-violet-200">Customer</p>
                            <h2 className="mt-1 text-xl font-bold">{latestData.nameEn || latestData.nameKh || 'Customer profile'}</h2>
                            {latestData.nameEn && latestData.nameKh && <p className="mt-1 text-sm text-violet-100">{latestData.nameKh}</p>}
                        </div>
                        <div className="rounded-lg bg-white/10 px-4 py-3">
                            <p className="mb-1 text-xs uppercase tracking-wide text-violet-200">Customer ID</p>
                            {canPerform('portal_qr') ? (
                                <button
                                    type="button"
                                    onClick={() => setIsQrModalOpen(true)}
                                    className="font-semibold text-white underline decoration-1 underline-offset-2 hover:text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                                    aria-label={`Show or manage portal QR for Customer ${customerId}`}
                                >
                                    {customerId}
                                </button>
                            ) : (
                                <span className="font-semibold text-white">{customerId}</span>
                            )}
                        </div>
                    </section>

                    <nav aria-label="Customer details sections" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                        {TABS.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                aria-current={activeTab === tab.id ? 'page' : undefined}
                                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                                    activeTab === tab.id
                                        ? 'bg-violet-950 text-white shadow-sm'
                                        : 'bg-white text-slate-600 hover:bg-violet-50 hover:text-violet-900'
                                }`}
                            >
                                {tab.label}
                                {tab.id === 'contracts' && <span className="ml-2 rounded-full bg-white/20 px-2 py-0.5 text-xs">{contracts.length}</span>}
                            </button>
                        ))}
                    </nav>

                    <section className="min-h-64 rounded-xl border border-slate-200 bg-slate-50 p-4 md:p-6">
                        {activeTab === 'personal' && (
                            <>
                                <SectionTitle>Customer Information</SectionTitle>
                                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                    <DetailField label="English name" value={latestData.nameEn} />
                                    <DetailField label="Khmer name" value={latestData.nameKh} />
                                    <DetailField label="Gender" value={latestData.gender} />
                                    <DetailField label="Date of birth" value={formatBirthDate(latestData.dob)} />
                                    <DetailField label="Phone number(s)" value={latestData.phones} />
                                    <DetailField label="ID type" value={latestData.idType} />
                                    <DetailField label="ID number" value={latestData.idNumber} />
                                    <DetailField label="Brand" value={latestData.brand} />
                                    <DetailField label="Subbrand" value={latestData.subBrand} />
                                </dl>
                                <RelativePhonesTable
                                    value={latestData.relativePhones}
                                />
                            </>
                        )}

                        {activeTab === 'address' && (
                            <>
                                <SectionTitle>Address Information</SectionTitle>
                                <CustomerAddressTable data={latestData} />
                            </>
                        )}

                        {activeTab === 'device' && (
                            <>
                                <SectionTitle>Device History</SectionTitle>
                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                    <table className="min-w-[1600px] w-full text-left text-sm">
                                        <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                                            <tr>
                                                <th className="px-3 py-3">Contract</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3">Product Type</th>
                                                <th className="px-3 py-3">Product</th>
                                                <th className="px-3 py-3">Device Model</th>
                                                <th className="px-3 py-3">Color</th>
                                                <th className="px-3 py-3">Model Number</th>
                                                <th className="px-3 py-3">Capacity</th>
                                                <th className="px-3 py-3">Serial Number</th>
                                                <th className="px-3 py-3">IMEI</th>
                                                <th className="px-3 py-3 text-right">Market Price</th>
                                                <th className="px-3 py-3 text-right">Hot Sale</th>
                                                <th className="px-3 py-3 text-center">History Service</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {contracts.map((contract) => {
                                                const data = contract.data || {};
                                                const historyServices = getHistoryServices(data.historyService);
                                                return (
                                                    <tr key={contract._id} className="hover:bg-slate-50">
                                                        <td className="whitespace-nowrap px-3 py-3">{displayValue(contract.contractNumber)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3">{formatStatus(contract.status)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.productType)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.product)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.deviceModel)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.color)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.modelNumber)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.capacity)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3">{displayValue(data.serialNumber)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3">{displayValue(data.imei)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3 text-right">{formatAmount(data.marketPrice)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3 text-right">{formatAmount(data.hotSale)}</td>
                                                        <td className="px-3 py-3 text-center">
                                                            {historyServices.length > 0 ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setHistoryServiceModal({
                                                                        contractNumber: contract.contractNumber,
                                                                        entries: historyServices,
                                                                    })}
                                                                    className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                                                                    aria-label={`View History Service for contract ${displayValue(contract.contractNumber)}`}
                                                                >
                                                                    <FaEye aria-hidden="true" />
                                                                    View
                                                                </button>
                                                            ) : '—'}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}

                        {activeTab === 'contracts' && (
                            <>
                                <SectionTitle>All Contracts</SectionTitle>
                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                    <table className="min-w-[1500px] w-full text-left text-sm">
                                        <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                                            <tr>
                                                <th className="px-3 py-3">Contract</th>
                                                <th className="px-3 py-3">Registration Date</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3">Customer</th>
                                                <th className="px-3 py-3">Brand / Subbrand</th>
                                                <th className="px-3 py-3">Product</th>
                                                <th className="px-3 py-3">Term</th>
                                                <th className="px-3 py-3">Frequency</th>
                                                <th className="px-3 py-3 text-right">Principal</th>
                                                <th className="px-3 py-3 text-right">Interest Rate</th>
                                                <th className="px-3 py-3">Created By</th>
                                            </tr>
                                        </thead>
                                        {contracts.map((contract) => {
                                            const data = contract.data || {};
                                            return (
                                                <tbody key={contract._id} className="divide-y divide-slate-100">
                                                    <tr className="hover:bg-slate-50">
                                                        <td className="whitespace-nowrap px-3 py-3">{displayValue(contract.contractNumber)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3">{formatDate(contract.registrationDate?.date || contract.registrationDate || contract.createdAt)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3">{formatStatus(contract.status)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.nameEn || data.nameKh)}</td>
                                                        <td className="px-3 py-3">{displayValue([data.brand, data.subBrand].filter(Boolean).join(' / '))}</td>
                                                        <td className="px-3 py-3">{displayValue(data.product)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.term)}</td>
                                                        <td className="px-3 py-3">{displayValue(data.frequency)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3 text-right">{formatAmount(data.principal ?? data.pawnPrice)}</td>
                                                        <td className="whitespace-nowrap px-3 py-3 text-right">{data.interestRate ? `${displayValue(data.interestRate)}%` : '—'}</td>
                                                        <td className="px-3 py-3">{displayValue(contract.createBy)}</td>
                                                    </tr>
                                                </tbody>
                                            );
                                        })}
                                    </table>
                                </div>
                                {paymentScheduleRows.length > 0 && (
                                    <div className="mt-5">
                                        <h3 className="mb-3 font-semibold text-slate-800">Repayment Schedules</h3>
                                        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                            <table className="min-w-[1900px] w-full whitespace-nowrap text-left text-xs">
                                                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                                    <tr>
                                                        <th className="px-2 py-2">Contract</th>
                                                        <th className="px-2 py-2">Period</th>
                                                        <th className="px-2 py-2">Due Date</th>
                                                        <th className="px-2 py-2 text-right">Principal Due</th>
                                                        <th className="px-2 py-2 text-right">Interest Due</th>
                                                        <th className="px-2 py-2 text-center">Days Late</th>
                                                        <th className="px-2 py-2 text-right">Late Penalty</th>
                                                        <th className="px-2 py-2 text-right">Waive</th>
                                                        <th className="px-2 py-2 text-right">System Fee</th>
                                                        <th className="px-2 py-2 text-right">Non-Compliance</th>
                                                        <th className="px-2 py-2 text-right">Total Due</th>
                                                        <th className="px-2 py-2 text-right">Customer Paid</th>
                                                        <th className="px-2 py-2">Payment Date</th>
                                                        <th className="px-2 py-2">Payment Remark</th>
                                                        <th className="px-2 py-2">OR.Receipt</th>
                                                        <th className="px-2 py-2">Submit By</th>
                                                        <th className="px-2 py-2">Reviewer</th>
                                                        <th className="px-2 py-2">Check Date</th>
                                                        <th className="px-2 py-2 text-center">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                                    {paymentScheduleRows.map((item) => {
                                                        const { contract, row } = item;
                                                        const latestPayment = Array.isArray(row.payments)
                                                            ? row.payments
                                                                .filter((payment) => payment.status !== 'Rejected' && payment.kind !== 'penalty')
                                                                .pop()
                                                            : null;
                                                        const autoWaive = getAutoWaive(
                                                            latestPayment,
                                                            item.dailyPenaltyAmount,
                                                            row.dueDate,
                                                        );
                                                        const systemFee = getSystemFeeTotal(row);
                                                        const nonCompliance = getNonComplianceTotal(row);
                                                        const status = getInstallmentStatus(
                                                            item,
                                                            latestPayment,
                                                            paidOffMonthByContract.get(String(contract._id)),
                                                        );

                                                        return (
                                                            <tr key={item.id} className="hover:bg-gray-50">
                                                                <td className="px-2 py-2">{displayValue(contract.contractNumber)}</td>
                                                                <td className="px-2 py-2">{item.installment}</td>
                                                                <td className="px-2 py-2">{formatDateTime(row.dueDate)}</td>
                                                                <td className="px-2 py-2 text-right">{formatInstallmentAmount(item.principal)}</td>
                                                                <td className="px-2 py-2 text-right">{formatInstallmentAmount(item.interest)}</td>
                                                                <td className="px-2 py-2 text-center">{item.lateDays}</td>
                                                                <td className="px-2 py-2 text-right">{formatInstallmentAmount(item.penalty)}</td>
                                                                <td className="px-2 py-2 text-right">
                                                                    {autoWaive?.days > 0
                                                                        ? `${autoWaive.days} day${autoWaive.days === 1 ? '' : 's'} / ${formatInstallmentAmount(autoWaive.amount)}`
                                                                        : '—'}
                                                                </td>
                                                                <td className="px-2 py-2 text-right">{systemFee > 0 ? formatInstallmentAmount(systemFee) : '—'}</td>
                                                                <td className="px-2 py-2 text-right">{nonCompliance > 0 ? formatInstallmentAmount(nonCompliance) : '—'}</td>
                                                                <td className="px-2 py-2 text-right">{formatInstallmentAmount(item.totalDue)}</td>
                                                                <td className="px-2 py-2 text-right">{formatInstallmentAmount(item.customerPaid)}</td>
                                                                <td className="px-2 py-2">{latestPayment?.date ? formatDateTime(latestPayment.date, latestPayment.time) : '—'}</td>
                                                                <td className="max-w-40 truncate px-2 py-2" title={latestPayment?.remark || ''}>{latestPayment?.remark || '—'}</td>
                                                                <td className="px-2 py-2">
                                                                    <ReceiptLink type="or" contractId={contract._id} receipt={latestPayment?.orReceipt} />
                                                                </td>
                                                                <td className="px-2 py-2">{latestPayment?.submittedBy || '—'}</td>
                                                                <td className="px-2 py-2">{latestPayment?.checkedBy || '—'}</td>
                                                                <td className="px-2 py-2">{formatDateTime(latestPayment?.checkedDate || latestPayment?.checkedAt, latestPayment?.checkedTime)}</td>
                                                                <td className="px-2 py-2 text-center">
                                                                    {status && <InstallmentStatus value={status} />}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {activeTab === 'payments' && (
                            <>
                                <SectionTitle>Payment History</SectionTitle>
                                <PaymentHistory contracts={contracts} />
                            </>
                        )}

                        {activeTab === 'registration' && (
                            <>
                                <SectionTitle>Registration / Approval History</SectionTitle>
                                <div className="space-y-4">
                                    {contracts.map((contract, index) => {
                                        const registration = contract.registrationDate;
                                        const registrationDate = registration && typeof registration === 'object' && !(registration instanceof Date)
                                            ? registration.date
                                            : registration;
                                        const registrationTime = registration && typeof registration === 'object' && !(registration instanceof Date)
                                            ? registration.time
                                            : '';
                                        const approval = contract.approval || {};
                                        const enrollment = contract.enrollment || {};

                                        return (
                                            <article key={contract._id} className="rounded-lg border border-slate-200 bg-white p-4 md:p-5">
                                                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                                    <div>
                                                        <h3 className="font-bold text-slate-800">
                                                            Contract {index + 1} - {displayValue(contract.contractNumber)}
                                                        </h3>
                                                        <p className="mt-1 text-xs text-slate-500">
                                                            Current status: {formatStatus(contract.status)}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="grid gap-4 xl:grid-cols-3">
                                                    <section className="rounded-lg bg-slate-50 p-4">
                                                        <h4 className="mb-3 font-semibold text-slate-800">Registration</h4>
                                                        <dl className="grid gap-2">
                                                            <DetailField label="Data created" value={formatDate(contract.createdAt)} />
                                                            <DetailField label="Created by" value={contract.createBy} />
                                                            <DetailField label="Registration requested" value={formatDateTime(registrationDate, registrationTime)} />
                                                            <DetailField label="Registered by" value={contract.registrations} />
                                                            <DetailField label="Signed by" value={contract.executedBy} />
                                                        </dl>
                                                    </section>
                                                    <section className="rounded-lg bg-slate-50 p-4">
                                                        <h4 className="mb-3 font-semibold text-slate-800">Approval</h4>
                                                        <dl className="grid gap-2">
                                                            <DetailField label="Result" value={approval.action ? formatStatus(approval.action) : contract.ceoStatus} />
                                                            <DetailField label="Approved / reviewed by" value={approval.officerName} />
                                                            <DetailField label="Approval date & time" value={formatActionDate(approval)} />
                                                            <DetailField label="Comment" value={approval.comment} />
                                                        </dl>
                                                    </section>
                                                    <section className="rounded-lg bg-slate-50 p-4">
                                                        <h4 className="mb-3 font-semibold text-slate-800">Device Enrolment</h4>
                                                        <dl className="grid gap-2">
                                                            <DetailField label="Device status" value={contract.deviceStatus} />
                                                            <DetailField label="Enroled by" value={contract.enroleBy || enrollment.officerName} />
                                                            <DetailField label="Enrolment date & time" value={formatActionDate(enrollment)} />
                                                            <DetailField label="IMEI" value={enrollment.imei || contract.data?.imei} />
                                                            <DetailField label="Comment" value={enrollment.comment} />
                                                        </dl>
                                                    </section>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            ) : null}
            {isQrModalOpen && canPerform('portal_qr') && (
                <CustomerPortalQrModal customerId={customerId} onClose={() => setIsQrModalOpen(false)} />
            )}
            {historyServiceModal && (
                <HistoryServiceModal
                    contractNumber={historyServiceModal.contractNumber}
                    entries={historyServiceModal.entries}
                    onClose={closeHistoryServiceModal}
                />
            )}
        </main>
    );
}

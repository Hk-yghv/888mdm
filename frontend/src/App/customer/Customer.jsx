import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getCustomerDetails } from '../../services/contracts';
import formatDateTime from '../contract/utils/formatDateTime';
import { normalizeRelativePhones } from '../../utils/relativePhones';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import CustomerPortalQrModal from './CustomerPortalQrModal';

const TABS = [
    { id: 'personal', label: 'Customer Info' },
    { id: 'address', label: 'Address' },
    { id: 'device', label: 'Device History' },
    { id: 'contracts', label: 'Contracts' },
    { id: 'registration', label: 'Registration / Approve' },
    { id: 'payments', label: 'Payment Accounting' },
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
    const amount = Number(value);
    return Number.isFinite(amount) ? `$ ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
}

function formatStatus(value) {
    return displayValue(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function joinAddress(data, prefix) {
    return [
        data[`${prefix}House`],
        data[`${prefix}Street`],
        data[`${prefix}Village`],
        data[`${prefix}Commune`],
        data[`${prefix}District`],
        data[`${prefix}Province`],
    ].filter(Boolean).join(', ') || '—';
}

function DetailField({ label, value }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-slate-800">{displayValue(value)}</dd>
        </div>
    );
}

function SectionTitle({ children }) {
    return <h2 className="mb-4 text-lg font-bold text-slate-800">{children}</h2>;
}

function RelativePhonesTable({ value, customerName }) {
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
                            <th className="px-4 py-3">Customer Name</th>
                            <th className="px-4 py-3">Relationship</th>
                            <th className="px-4 py-3">Phone Number</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {relatives.map((relative, index) => (
                            <tr key={`${relative.phone}-${index}`} className="hover:bg-slate-50">
                                <td className="px-4 py-3">{displayValue(customerName)}</td>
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
    const [selectedContractId, setSelectedContractId] = useState('');
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);

    useEffect(() => {
        if (!customerId) {
            setCustomer(null);
            setError('');
            setLoading(false);
            setSelectedContractId('');
            setActiveTab('personal');
            return undefined;
        }

        let isCurrent = true;
        setLoading(true);
        setError('');
        setCustomer(null);
        setSelectedContractId('');
        setActiveTab('personal');

        getCustomerDetails(customerId)
            .then((result) => {
                if (!isCurrent) return;
                setCustomer(result);
                setSelectedContractId(String(result.contracts[result.contracts.length - 1]._id));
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
    const selectedContract = contracts.find((contract) => String(contract._id) === selectedContractId);
    const selectedData = selectedContract?.data || {};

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
                                    customerName={[latestData.nameEn, latestData.nameKh].filter(Boolean).join(' - ')}
                                />
                            </>
                        )}

                        {activeTab === 'address' && (
                            <>
                                <SectionTitle>Address Information</SectionTitle>
                                <div className="grid gap-4 lg:grid-cols-2">
                                    <article className="rounded-lg border border-slate-200 bg-white p-4">
                                        <h3 className="mb-3 font-semibold text-slate-800">Current address</h3>
                                        <p className="text-sm leading-6 text-slate-700">{joinAddress(latestData, 'current')}</p>
                                    </article>
                                    <article className="rounded-lg border border-slate-200 bg-white p-4">
                                        <h3 className="mb-3 font-semibold text-slate-800">Permanent address</h3>
                                        <p className="text-sm leading-6 text-slate-700">{joinAddress(latestData, 'permanent')}</p>
                                    </article>
                                    <article className="rounded-lg border border-slate-200 bg-white p-4">
                                        <h3 className="mb-3 font-semibold text-slate-800">Birth address</h3>
                                        <p className="text-sm leading-6 text-slate-700">{joinAddress(latestData, 'birth')}</p>
                                    </article>
                                </div>
                            </>
                        )}

                        {activeTab === 'device' && (
                            <>
                                <SectionTitle>Device History</SectionTitle>
                                <div className="grid gap-4 lg:grid-cols-2">
                                    {contracts.map((contract, index) => {
                                        const data = contract.data || {};
                                        return (
                                            <article key={contract._id} className="rounded-lg border border-slate-200 bg-white p-4">
                                                <div className="mb-3 flex items-center justify-between gap-3">
                                                    <h3 className="font-semibold text-slate-800">Contract {index + 1}</h3>
                                                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{formatStatus(contract.status)}</span>
                                                </div>
                                                <dl className="grid gap-2 sm:grid-cols-2">
                                                    <DetailField label="Contract number" value={contract.contractNumber} />
                                                    <DetailField label="Product" value={data.product} />
                                                    <DetailField label="Device model" value={data.deviceModel} />
                                                    <DetailField label="Color" value={data.color} />
                                                    <DetailField label="Model / capacity" value={[data.modelNumber, data.capacity].filter(Boolean).join(' / ')} />
                                                    <DetailField label="Serial number" value={data.serialNumber} />
                                                    <DetailField label="IMEI" value={data.imei} />
                                                </dl>
                                            </article>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {activeTab === 'contracts' && (
                            <>
                                <SectionTitle>All Contracts</SectionTitle>
                                <div className="grid gap-4 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.8fr)]">
                                    <div className="space-y-2">
                                        {contracts.map((contract, index) => (
                                            <button
                                                key={contract._id}
                                                type="button"
                                                onClick={() => setSelectedContractId(String(contract._id))}
                                                className={`w-full rounded-lg border p-4 text-left transition-colors ${
                                                    String(contract._id) === selectedContractId
                                                        ? 'border-violet-800 bg-violet-50 ring-1 ring-violet-800'
                                                        : 'border-slate-200 bg-white hover:border-violet-300'
                                                }`}
                                            >
                                                <span className="flex items-center justify-between gap-3">
                                                    <span className="font-semibold text-slate-800">Contract {index + 1}</span>
                                                    <span className="text-xs text-slate-500">{formatStatus(contract.status)}</span>
                                                </span>
                                                <span className="mt-1 block text-sm text-slate-600">{displayValue(contract.contractNumber)}</span>
                                                <span className="mt-1 block text-xs text-slate-500">{formatDate(contract.registrationDate || contract.createdAt)}</span>
                                            </button>
                                        ))}
                                    </div>

                                    {selectedContract ? (
                                        <article className="rounded-lg border border-slate-200 bg-white p-4 md:p-5">
                                            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <h3 className="text-lg font-bold text-slate-800">{displayValue(selectedContract.contractNumber)}</h3>
                                                    <p className="mt-1 text-sm text-slate-500">
                                                        {formatDate(selectedContract.registrationDate || selectedContract.createdAt)}
                                                    </p>
                                                </div>
                                                <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-900">{formatStatus(selectedContract.status)}</span>
                                            </div>
                                            <dl className="grid gap-3 sm:grid-cols-2">
                                                <DetailField label="Customer" value={selectedData.nameEn || selectedData.nameKh} />
                                                <DetailField label="Brand / Subbrand" value={[selectedData.brand, selectedData.subBrand].filter(Boolean).join(' / ')} />
                                                <DetailField label="Product" value={selectedData.product} />
                                                <DetailField label="Term" value={selectedData.term} />
                                                <DetailField label="Frequency" value={selectedData.frequency} />
                                                <DetailField label="Principal" value={formatAmount(selectedData.principal ?? selectedData.pawnPrice)} />
                                                <DetailField label="Interest rate" value={selectedData.interestRate ? `${selectedData.interestRate}%` : '—'} />
                                                <DetailField label="Created by" value={selectedContract.createBy} />
                                            </dl>
                                            {Array.isArray(selectedContract.paymentSchedule?.rows) && selectedContract.paymentSchedule.rows.length > 0 && (
                                                <div className="mt-6">
                                                    <h4 className="mb-3 font-semibold text-slate-800">Repayment schedule</h4>
                                                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                                                        <table className="min-w-[620px] w-full text-left text-sm">
                                                            <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                                                                <tr>
                                                                    <th className="px-3 py-2">Month</th>
                                                                    <th className="px-3 py-2">Due date</th>
                                                                    <th className="px-3 py-2 text-right">Principal</th>
                                                                    <th className="px-3 py-2 text-right">Interest</th>
                                                                    <th className="px-3 py-2 text-right">Total</th>
                                                                    <th className="px-3 py-2">Status</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100">
                                                                {selectedContract.paymentSchedule.rows.map((row, index) => (
                                                                    <tr key={`${row.month || index + 1}`}>
                                                                        <td className="px-3 py-2">{row.month || index + 1}</td>
                                                                        <td className="px-3 py-2">{formatDate(row.dueDate)}</td>
                                                                        <td className="px-3 py-2 text-right">{formatAmount(row.principal)}</td>
                                                                        <td className="px-3 py-2 text-right">{formatAmount(row.interest)}</td>
                                                                        <td className="px-3 py-2 text-right">{formatAmount(row.total ?? row.amount)}</td>
                                                                        <td className="px-3 py-2">{formatStatus(row.status || (row.paidDate ? 'Paid' : 'Pending'))}</td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            )}
                                        </article>
                                    ) : (
                                        <p className="rounded-lg bg-white p-5 text-sm text-slate-600">Select a contract to view its details.</p>
                                    )}
                                </div>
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
        </main>
    );
}

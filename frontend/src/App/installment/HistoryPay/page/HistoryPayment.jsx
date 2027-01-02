import { useEffect, useMemo, useRef, useState } from 'react';
import { FaSyncAlt, FaTrashAlt } from 'react-icons/fa';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import useContractList from '../../../contract/hooks/useContractList';
import ContractNumberLink from '../../../contract/components/ContractNumberLink';
import formatDateTime from '../../../contract/utils/formatDateTime';
import ReceiptLink from '../../Recipt/components/ReceiptLink';
import { getReceiptDetails } from '../../Recipt/utils/receiptDetails';
import PaginationFooter from '../../../components/PaginationFooter';
import CustomerIdLink from '../../../customer/CustomerIdLink';
import DateFilterDropdown from '../../../components/DateFilterDropdown';
import OrganizationPhotoViewer from '../../../teams/components/OrganizationPhotoViewer';
import {
    deleteHistoryPaymentImage,
    getHistoryPaymentImageUrl,
    updateHistoryPaymentImage,
} from '../../../../services/contracts';

const parseFilterDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime())
            ? null
            : new Date(value.getFullYear(), value.getMonth(), value.getDate());
    }

    const text = String(value).trim();
    const dayFirstMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    const isoDateMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let date;

    if (dayFirstMatch) {
        date = new Date(Number(dayFirstMatch[3]), Number(dayFirstMatch[2]) - 1, Number(dayFirstMatch[1]));
    } else if (isoDateMatch) {
        date = new Date(Number(isoDateMatch[1]), Number(isoDateMatch[2]) - 1, Number(isoDateMatch[3]));
    } else {
        date = new Date(text);
    }

    return Number.isNaN(date.getTime())
        ? null
        : new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

const isWithinDateRange = (value, range) => {
    if (!range.start && !range.end) return true;
    const date = parseFilterDate(value);
    if (!date) return false;

    const start = range.start
        ? new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate())
        : null;
    const end = range.end
        ? new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate())
        : null;

    return (!start || date >= start) && (!end || date <= end);
};

const getCurrentMonthDateRange = (now = new Date()) => ({
    start: new Date(now.getFullYear(), now.getMonth(), 1),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
});

const formatMoney = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const toAmount = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : 0;
};

const getHistoryImage = (source) => (
    source?.historyImage
    || source?.image
    || (typeof source?.imageUrl === 'string' ? { url: source.imageUrl } : null)
);

const readImageAsBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
});

const formatStatus = (status) => {
    const paid = status === 'Paid' || status === 'Paid off';
    return (
        <>
            {status || '—'}
        </>
        // <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${paid ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
        //     {status || '—'}
        // </span>
    );
};

const HistoryPayment = () => {
    const { activeTab, setActiveTab, visibleTabs } = useSubpageTabs(
        '/installment/history_payment/histroy_list',
        ['payment', 'received'],
        'payment',
    );
    const { contracts, loading, error, refresh } = useContractList('all');
    const [paymentPage, setPaymentPage] = useState(1);
    const [receivedPage, setReceivedPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const initialDateRange = useMemo(getCurrentMonthDateRange, []);
    const [dateRange, setDateRange] = useState(initialDateRange);
    const [imagePreview, setImagePreview] = useState(null);
    const [imageUploading, setImageUploading] = useState(false);
    const [imageError, setImageError] = useState('');
    const imageInputRef = useRef(null);
    const uploadTargetRef = useRef(null);

    const handleDateFilter = (range) => {
        setDateRange(range);
        setPaymentPage(1);
        setReceivedPage(1);
    };

    const openImagePicker = (target) => {
        uploadTargetRef.current = target;
        setImageError('');
        imageInputRef.current?.click();
    };

    const handleImageUpload = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        const target = uploadTargetRef.current;
        if (!target) return;
        if (!file.type?.startsWith('image/')) {
            setImageError('Please select an image file.');
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            setImageError('Image size must be 10 MB or less.');
            return;
        }

        setImageUploading(true);
        setImageError('');
        try {
            const data = await readImageAsBase64(file);
            const result = await updateHistoryPaymentImage(target.contractId, {
                target: target.target,
                rowIndex: target.rowIndex,
                paymentIndex: target.paymentIndex,
                image: {
                    data,
                    mimeType: file.type,
                    name: file.name,
                },
            });
            await refresh();
            if (result.cleanupWarning) setImageError(result.cleanupWarning);
        } catch (uploadError) {
            setImageError(uploadError.message || 'Could not upload image.');
        } finally {
            setImageUploading(false);
            uploadTargetRef.current = null;
        }
    };

    const openHistoryImage = (contractId, historyImage) => {
        const imageId = historyImage?.id || historyImage?.publicId;
        if (!imageId) return;
        setImageError('');
        setImagePreview({
            imageData: getHistoryPaymentImageUrl(contractId, imageId),
            name: historyImage.name || 'Payment image',
        });
    };

    const closeHistoryImage = () => {
        setImagePreview(null);
    };

    const removeHistoryImage = async (contractId, target) => {
        if (!window.confirm('Delete this payment image?')) return;
        setImageUploading(true);
        setImageError('');
        try {
            await deleteHistoryPaymentImage(contractId, target);
            await refresh();
        } catch (deleteError) {
            setImageError(deleteError.message || 'Could not delete history image.');
            await refresh();
        } finally {
            setImageUploading(false);
        }
    };

    const payments = useMemo(() => contracts
        .filter((contract) => contract.disbursement)
        .filter((contract) => isWithinDateRange(
            contract.disbursement.date || contract.disbursement.recordedAt,
            dateRange,
        ))
        .sort((left, right) => (
            new Date(right.disbursement.recordedAt || right.disbursement.date || 0).getTime()
            - new Date(left.disbursement.recordedAt || left.disbursement.date || 0).getTime()
        )), [contracts, dateRange]);

    const receivedPayments = useMemo(() => contracts.flatMap((contract) => {
        const schedule = contract.paymentSchedule;
        if (!schedule?.finalizedAt || !Array.isArray(schedule.rows)) return [];

        return schedule.rows.flatMap((row, rowIndex) => (row.payments || [])
            .map((payment, paymentIndex) => ({ payment, paymentIndex }))
            .filter(({ payment }) => payment.status !== 'Rejected')
            .filter(({ payment }) => isWithinDateRange(payment.date || payment.recordedAt, dateRange))
            .map(({ payment, paymentIndex }) => ({
                contract,
                payment,
                installment: row.month || rowIndex + 1,
                rowIndex,
                paymentIndex,
            })));
    }).sort((left, right) => (
        new Date(right.payment.recordedAt || right.payment.date || 0).getTime()
        - new Date(left.payment.recordedAt || left.payment.date || 0).getTime()
    )), [contracts, dateRange]);

    const paymentPageCount = Math.max(1, Math.ceil(payments.length / itemsPerPage));
    const receivedPageCount = Math.max(1, Math.ceil(receivedPayments.length / itemsPerPage));
    const pagePayments = payments.slice((paymentPage - 1) * itemsPerPage, paymentPage * itemsPerPage);
    const pageReceivedPayments = receivedPayments.slice((receivedPage - 1) * itemsPerPage, receivedPage * itemsPerPage);
    const paymentTotal = useMemo(
        () => pagePayments.reduce((total, contract) => total + toAmount(contract.disbursement.amount), 0),
        [pagePayments],
    );
    const receivedTotals = useMemo(() => pageReceivedPayments.reduce((totals, item) => {
        const row = item.contract.paymentSchedule?.rows?.find((scheduleRow, rowIndex) => (
            Number(scheduleRow.month || rowIndex + 1) === Number(item.installment)
        ));
        const amounts = getReceiptDetails({ contract: item.contract, row, payment: item.payment }).amounts;
        totals.amount += toAmount(item.payment.paymentAmount);
        totals.principal += toAmount(amounts.principal);
        totals.interest += toAmount(amounts.interest);
        totals.penalty += toAmount(amounts.penalty);
        return totals;
    }, { amount: 0, principal: 0, interest: 0, penalty: 0 }), [pageReceivedPayments]);

    useEffect(() => {
        setPaymentPage((page) => Math.min(page, paymentPageCount));
    }, [paymentPageCount]);

    useEffect(() => {
        setReceivedPage((page) => Math.min(page, receivedPageCount));
    }, [receivedPageCount]);

    const tabs = [
        { id: 'payment', label: 'Payment', count: payments.length },
        { id: 'received', label: 'Payment Received', count: receivedPayments.length },
    ];

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="flex-1 min-w-0 h-[calc(100vh-52px)] overflow-hidden bg-gray-50 p-6">
            <div className="flex h-full min-h-0 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold leading-tight text-gray-800">History Payment</h1>
                    </div>
                    <DateFilterDropdown initialRange={initialDateRange} onFilter={handleDateFilter} />
                </header>
                <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                />
                {(imageUploading || imageError) && (
                    <div className={`mt-3 shrink-0 rounded-md px-3 py-2 text-xs font-medium ${imageError ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}>
                        {imageError || 'Uploading image to server storage...'}
                    </div>
                )}

                <nav aria-label="Payment history tabs" className="mt-5 flex shrink-0 gap-2 border-b border-gray-200">
                    {tabs.filter((tab) => visibleTabs.includes(tab.id)).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            aria-current={activeTab === tab.id ? 'page' : undefined}
                            className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold transition ${activeTab === tab.id
                                ? 'border-blue-900 text-blue-950'
                                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>

                <HorizontalTabPanel
                    as="section"
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm"
                >
                    {loading ? (
                        <p className="p-6 text-center text-sm text-gray-500">Loading payment history...</p>
                    ) : error ? (
                        <p role="alert" className="p-6 text-center text-sm text-red-600">{error}</p>
                    ) : activeTab === 'payment' ? (
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                <tr>
                                    <th className="px-3 py-2 text-center">No</th>
                                    <th className="px-3 py-2 text-center">Payment Date</th>
                                    <th className="px-3 py-2 text-center">Contract</th>
                                    <th className="px-3 py-2 text-center">ID.Customer</th>
                                    <th className="px-3 py-2">Customer Name</th>
                                    <th className="px-3 py-2 text-right">Amount</th>
                                    <th className="px-3 py-2">DV.Receipt</th>
                                    <th className="px-3 py-2">Paid By</th>
                                    <th className="px-3 py-2">Payment Method</th>
                                    <th className="px-3 py-2">From Account</th>
                                    <th className="px-3 py-2">To Account</th>
                                    <th className="px-3 py-2">Referent</th>
                                    <th className="px-3 py-2 text-center">Image</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                {payments.length === 0 ? (
                                    <tr><td colSpan={13} className="p-6 text-center text-gray-500">No payments found</td></tr>
                                ) : pagePayments.map((contract, index) => {
                                    const disbursement = contract.disbursement;
                                    const data = contract.data || {};
                                    const historyImage = getHistoryImage(disbursement);
                                    return (
                                        <tr key={contract._id} className="hover:bg-gray-50">
                                            <td className="px-3 py-2 text-center">{payments.length - ((paymentPage - 1) * itemsPerPage + index)}</td>
                                            <td className="px-3 py-2 text-center">{formatDateTime(disbursement.date || disbursement.recordedAt, disbursement.time)}</td>
                                            <td className="px-3 py-2 text-center"><ContractNumberLink contractId={contract._id} contractNumber={contract.contractNumber} /></td>
                                            <td className="px-3 py-2 text-center"><CustomerIdLink customerId={data.customerId} /></td>
                                            <td className="px-3 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                            <td className="px-3 py-2 text-center">$ {disbursement.amount || '—'}</td>
                                            <td className="px-3 py-2"><ReceiptLink type="dv" contractId={contract._id} receipt={disbursement.dvReceipt} /></td>
                                            <td className="px-3 py-2">{disbursement.officerName || '—'}</td>
                                            <td className="px-3 py-2">{disbursement.paymentMethod2 || contract.paymentMethod2 || '—'}</td>
                                            <td className="px-3 py-2">{disbursement.fromAccount || '—'}</td>
                                            <td className="px-3 py-2">{disbursement.toAccount || '—'}</td>
                                            <td className="px-3 py-2">{disbursement.referent || '—'}</td>
                                            <td className="px-3 py-2 text-center">
                                                {historyImage?.id || historyImage?.publicId ? (
                                                    <span className="flex items-center justify-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => openHistoryImage(contract._id, historyImage)}
                                                            className="cursor-pointer font-medium text-blue-600 underline hover:text-blue-800"
                                                        >
                                                            View Image
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={imageUploading}
                                                            onClick={() => openImagePicker({ contractId: contract._id, target: 'disbursement' })}
                                                            aria-label="Replace payment image"
                                                            title="Replace image"
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-amber-700 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            <FaSyncAlt aria-hidden="true" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={imageUploading}
                                                            onClick={() => removeHistoryImage(contract._id, { target: 'disbursement' })}
                                                            aria-label="Delete payment image"
                                                            title="Delete image"
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            <FaTrashAlt aria-hidden="true" />
                                                        </button>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={imageUploading}
                                                        onClick={() => openImagePicker({ contractId: contract._id, target: 'disbursement' })}
                                                        className="cursor-pointer rounded border border-blue-200 px-2 py-1 text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        Add Image
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                                <tr>
                                    <td colSpan={5} className="px-3 py-2">Total</td>
                                    <td className="px-3 py-2 text-right">{formatMoney(paymentTotal)}</td>
                                    <td colSpan={7}></td>
                                </tr>
                            </tfoot>
                        </table>
                    ) : (
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                <tr>
                                    <th className="px-3 py-2 text-center">No</th>
                                    <th className="px-3 py-2 text-center">Received Date</th>
                                    <th className="px-3 py-2 text-center">Status</th>
                                    <th className="px-3 py-2 text-center">Contract</th>
                                    <th className="px-3 py-2 text-center">ID.Customer</th>
                                    <th className="px-3 py-2">Customer Name</th>
                                    <th className="px-3 py-2">Payment Type</th>
                                    <th className="px-3 py-2 text-right">Amount Received</th>
                                    <th className="px-3 py-2 text-right">Principal</th>
                                    <th className="px-3 py-2 text-right">Interest</th>
                                    <th className="px-3 py-2 text-right">Late Penalty</th>
                                    <th className="px-3 py-2">OR.Receipt</th>
                                    <th className="px-3 py-2">Payment Method</th>
                                    <th className="px-3 py-2">Received By</th>
                                    <th className="px-3 py-2">From Account</th>
                                    <th className="px-3 py-2">To Account</th>
                                    <th className="px-3 py-2">Reference</th>
                                    <th className="px-3 py-2">Comment</th>
                                    <th className="px-3 py-2 text-center">Image</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                {receivedPayments.length === 0 ? (
                                    <tr><td colSpan={19} className="p-6 text-center text-gray-500">No payments received</td></tr>
                                ) : pageReceivedPayments.map(({ contract, payment, installment, rowIndex, paymentIndex }, index) => {
                                    const data = contract.data || {};
                                    const row = contract.paymentSchedule?.rows?.find((scheduleRow, rowIndex) => (
                                        Number(scheduleRow.month || rowIndex + 1) === Number(installment)
                                    ));
                                    const amounts = getReceiptDetails({ contract, row, payment }).amounts;
                                    const historyImage = getHistoryImage(payment);
                                    let paymentType = payment.paymentType;
                                    if (!paymentType) {
                                        if (payment.kind === 'penalty') {
                                            const allPenalties = (contract?.paymentSchedule?.rows || []).flatMap((r) => (
                                                (r.payments || []).filter((p) => p.kind === 'penalty')
                                            )).sort((a, b) => new Date(a.recordedAt || a.date || 0) - new Date(b.recordedAt || b.date || 0));
                                            const idx = allPenalties.findIndex((p) => (
                                                (p.paymentId && p.paymentId === payment.paymentId) ||
                                                (p.orReceipt && p.orReceipt === payment.orReceipt) ||
                                                p === payment
                                            ));
                                            paymentType = `Non-Compliance-${idx >= 0 ? idx + 1 : 1}`;
                                        } else if (payment.kind === 'payoff') {
                                            paymentType = 'Full Payoff';
                                        } else {
                                            paymentType = `Installment ${installment}`;
                                        }
                                    }
                                    const displayStatus = payment.status === 'Paid' && payment.kind === 'payoff'
                                        ? 'Paid off'
                                        : payment.status;
                                    return (
                                        <tr key={`${contract._id}-${payment.orReceipt || payment.recordedAt || index}`} className="hover:bg-gray-50">
                                            <td className="px-3 py-2 text-center">{receivedPayments.length - ((receivedPage - 1) * itemsPerPage + index)}</td>
                                            <td className="px-3 py-2 text-center">{formatDateTime(payment.date || payment.recordedAt, payment.time)}</td>
                                            <td className="px-3 py-2 text-center">{formatStatus(displayStatus)}</td>
                                            <td className="px-3 py-2 text-center"><ContractNumberLink contractId={contract._id} contractNumber={contract.contractNumber} /></td>
                                            <td className="px-3 py-2 text-center"><CustomerIdLink customerId={data.customerId} /></td>
                                            <td className="px-3 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                            <td className="px-3 py-2">{paymentType}</td>
                                            <td className="px-3 py-2 text-center">{formatMoney(payment.paymentAmount)}</td>
                                            <td className="px-3 py-2 text-right">{formatMoney(amounts.principal)}</td>
                                            <td className="px-3 py-2 text-right">{formatMoney(amounts.interest)}</td>
                                            <td className="px-3 py-2 text-right">{formatMoney(amounts.penalty)}</td>
                                            <td className="px-3 py-2"><ReceiptLink type="or" contractId={contract._id} receipt={payment.orReceipt} /></td>
                                            <td className="px-3 py-2">{getReceiptDetails({ contract, payment }).paymentMethod || '—'}</td>
                                            <td className="px-3 py-2">{payment.checkedBy || '—'}</td>
                                            <td className="px-3 py-2">{payment.fromAccount || '—'}</td>
                                            <td className="px-3 py-2">{payment.toAccount || '—'}</td>
                                            <td className="px-3 py-2">{payment.reference && payment.reference !== payment.comment ? payment.reference : '—'}</td>
                                            <td className="px-3 py-2">{payment.comment || '—'}</td>
                                            <td className="px-3 py-2 text-center">
                                                {historyImage?.id || historyImage?.publicId ? (
                                                    <span className="flex items-center justify-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => openHistoryImage(contract._id, historyImage)}
                                                            className="cursor-pointer font-medium text-blue-600 underline hover:text-blue-800"
                                                        >
                                                            View Image
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={imageUploading}
                                                            onClick={() => openImagePicker({
                                                                contractId: contract._id,
                                                                target: 'received',
                                                                rowIndex,
                                                                paymentIndex,
                                                            })}
                                                            aria-label="Replace payment image"
                                                            title="Replace image"
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-amber-700 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            <FaSyncAlt aria-hidden="true" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={imageUploading}
                                                            onClick={() => removeHistoryImage(contract._id, {
                                                                target: 'received',
                                                                rowIndex,
                                                                paymentIndex,
                                                            })}
                                                            aria-label="Delete payment image"
                                                            title="Delete image"
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            <FaTrashAlt aria-hidden="true" />
                                                        </button>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={imageUploading}
                                                        onClick={() => openImagePicker({
                                                            contractId: contract._id,
                                                            target: 'received',
                                                            rowIndex,
                                                            paymentIndex,
                                                        })}
                                                        className="cursor-pointer rounded border border-blue-200 px-2 py-1 text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        Add Image
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                                <tr>
                                    <td colSpan={7} className="px-3 py-2">Total</td>
                                    <td className="px-3 py-2 text-right">{formatMoney(receivedTotals.amount)}</td>
                                    <td className="px-3 py-2 text-right">{formatMoney(receivedTotals.principal)}</td>
                                    <td className="px-3 py-2 text-right">{formatMoney(receivedTotals.interest)}</td>
                                    <td className="px-3 py-2 text-right">{formatMoney(receivedTotals.penalty)}</td>
                                    <td colSpan={8}></td>
                                </tr>
                            </tfoot>
                        </table>
                    )}
                </HorizontalTabPanel>
                {!loading && !error && activeTab === 'payment' && (
                    <PaginationFooter
                        currentPage={paymentPage}
                        itemsPerPage={itemsPerPage}
                        label="Total Payments:"
                        totalCount={payments.length}
                        className="mt-4 flex shrink-0 select-none items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500"
                        onItemsPerPageChange={(size) => {
                            setItemsPerPage(size);
                            setPaymentPage(1);
                            setReceivedPage(1);
                        }}
                        onPageChange={setPaymentPage}
                    />
                )}
                {!loading && !error && activeTab === 'received' && (
                    <PaginationFooter
                        currentPage={receivedPage}
                        itemsPerPage={itemsPerPage}
                        label="Total Received:"
                        totalCount={receivedPayments.length}
                        className="mt-4 flex shrink-0 select-none items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500"
                        onItemsPerPageChange={(size) => {
                            setItemsPerPage(size);
                            setPaymentPage(1);
                            setReceivedPage(1);
                        }}
                        onPageChange={setReceivedPage}
                    />
                )}
                {imagePreview && (
                    <OrganizationPhotoViewer
                        preview={imagePreview}
                        onClose={closeHistoryImage}
                        referrerPolicy="origin"
                        onImageError={() => {
                            closeHistoryImage();
                            setImageError('Could not load the image through the authorized API.');
                        }}
                    />
                )}
            </div>
        </main>
    );
};

export default HistoryPayment;

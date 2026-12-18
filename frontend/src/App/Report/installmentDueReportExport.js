import formatContractNumber from '../contract/utils/formatContractNumber.js';
import formatDateTime from '../contract/utils/formatDateTime.js';
import { exportTableModelsToExcel } from '../../utils/excelExport.js';

const BASE_COLUMNS = [
    'No',
    'Loan Date',
    'Customer Name',
    'Contract',
    'Brand',
    'SubBrand',
    'Installment',
    'Due Date',
    'Due Status',
    'Total Due',
];

const PAYMENT_DETAIL_COLUMNS = [
    'Paid Date',
    'Customer Paid',
    'Waive',
];

const REMAINING_COLUMNS = [
    'Principal Due',
    'Interest Due',
    'Days Late',
    'Penalty',
    'Comment',
];

const getLatestComment = (contract) => {
    const comments = Array.isArray(contract.comments) ? contract.comments : [];
    const latest = comments
        .map((comment, index) => ({ comment, index }))
        .sort((left, right) => (
            (new Date(right.comment.createdAt || 0).getTime() || 0)
            - (new Date(left.comment.createdAt || 0).getTime() || 0)
            || left.index - right.index
        ))[0]?.comment;
    return String(latest?.text || latest?.comment || contract.data?.commentStatus || '').trim();
};

const getDueStatus = (item) => (item.dueStatus === 'Overdue'
    ? `Overdue ${item.lateDays} ${item.lateDays === 1 ? 'day' : 'days'}`
    : item.dueStatus === 'Upcoming'
        ? `Due in ${item.daysFromDue} ${item.daysFromDue === 1 ? 'day' : 'days'}`
    : item.dueStatus);

const formatWaive = (item) => (item.waiveDays > 0
    ? `${item.waiveDays} day${item.waiveDays === 1 ? '' : 's'} / $${Number(item.waiveAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—');

export function buildInstallmentDueReportTableModel(rows, title, { includePaymentDetails = false } = {}) {
    const columns = [
        ...BASE_COLUMNS.slice(0, 8),
        ...(includePaymentDetails ? [PAYMENT_DETAIL_COLUMNS[0]] : []),
        ...BASE_COLUMNS.slice(8, 10),
        ...(includePaymentDetails ? [PAYMENT_DETAIL_COLUMNS[1]] : []),
        ...REMAINING_COLUMNS.slice(0, 4),
        ...(includePaymentDetails ? [PAYMENT_DETAIL_COLUMNS[2]] : []),
        REMAINING_COLUMNS[4],
    ];
    return {
        name: title,
        columns,
        rows: rows.map((item, index) => {
            const { contract } = item;
            const data = contract.data || {};
            const reportRow = [
                index + 1,
                formatDateTime(contract.disbursement?.date) || '—',
                `${data.nameEn || '—'} - ${data.nameKh || '—'}`,
                formatContractNumber(contract.contractNumber),
                data.brand || '—',
                data.subBrand || '—',
                `${item.installment} / ${contract.paymentSchedule.termMonths || contract.paymentSchedule.rows.length}`,
                formatDateTime(item.row.dueDate) || '—',
            ];
            if (includePaymentDetails) {
                reportRow.push(formatDateTime(item.paidDate, item.paidTime) || '—');
            }
            reportRow.push(getDueStatus(item), item.totalDue);
            if (includePaymentDetails) reportRow.push(item.customerPaid || 0);
            reportRow.push(item.principal, item.interest, item.lateDays, item.penalty);
            if (includePaymentDetails) reportRow.push(formatWaive(item));
            reportRow.push((includePaymentDetails ? item.comment : getLatestComment(contract)) || '—');
            return reportRow;
        }),
    };
}

export async function exportInstallmentDueReportToExcel(rows, title, options) {
    const model = buildInstallmentDueReportTableModel(rows, title, options);
    await exportTableModelsToExcel([model]);
}

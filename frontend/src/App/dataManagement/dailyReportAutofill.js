import {
    filterLostUnlostRows,
    getLostUnlostRows,
    summarizeLostUnlostRows,
} from '../Report/lostUnlostReportUtils.js';
import {
    filterPaidRedeemRenewRows,
    getPaidRedeemRenewRows,
    summarizePaidRedeemRenewRows,
} from '../Report/paidRedeemRenewReportUtils.js';

export function getReportMonthToDateRange(date) {
    const match = String(date || '').match(/^(\d{4})-(\d{2})-\d{2}$/);
    if (!match) throw new Error('A valid Report Date is required');
    return {
        fromDate: `${match[1]}-${match[2]}-01`,
        toDate: date,
    };
}

export function getDailyReportAutofill(type, date, contracts) {
    if (type === 'redeem') {
        const rows = filterPaidRedeemRenewRows(getPaidRedeemRenewRows(contracts), {
            fromDate: date,
            toDate: date,
        });
        const totals = summarizePaidRedeemRenewRows(rows);
        return {
            payoffCustomerCount: totals.payoffCount,
            payoffPrincipalAmount: totals.payoffPrincipal,
            principalPaymentCustomerCount: totals.installmentCount,
            principalPaymentAmount: totals.installmentPrincipal,
        };
    }

    if (type === 'lostUnlost') {
        const rows = filterLostUnlostRows(getLostUnlostRows(contracts), {
            fromDate: date,
            toDate: date,
        });
        const totals = summarizeLostUnlostRows(rows);
        return {
            lostCustomerCount: totals.lostCount,
            unlostCustomerCount: totals.unlostCount,
        };
    }

    return {};
}

const KHMER_MONTHS = [
    'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
    'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ',
];

function formatKhmerDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return '—';
    const [, year, month, day] = match;
    return `${Number(day)}-${KHMER_MONTHS[Number(month) - 1]}-${year}`;
}

function formatCount(value) {
    return Number(value || 0).toLocaleString('en-US');
}

function formatMoney(value) {
    return `$${Number(value || 0).toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

export function buildLostUnlostDailyReportText(entry, dailyRows, period, periodTotals) {
    const namesFor = (type) => dailyRows
        .filter((row) => row.eventType === type)
        .map((row) => ` - ${row.customerName}`);

    return [
        'Lost&Unlost Report (MDM):',
        formatKhmerDate(entry.date),
        '',
        '**សរុបភ្ញៀវត្រូវ Lost Device (ចាក់សោរទូរស័ព្ទ)',
        ...namesFor('lost'),
        `***សរុប ${formatCount(entry.lostCustomerCount)}នាក់`,
        '',
        '**សរុបភ្ញៀវត្រូវ Unlost Device (ដោះការចាក់សោរទូរស័ព្ទ)',
        ...namesFor('unlost'),
        `***សរុប ${formatCount(entry.unlostCustomerCount)}នាក់`,
        `Total Lost Device (${period})= ${formatCount(periodTotals.lostCount)}នាក់`,
        `សរុបទឹកប្រាក់ (${period})= ${formatMoney(periodTotals.lostAmount)}`,
        `Total Unlost Device (${period})= ${formatCount(periodTotals.unlostCount)}នាក់`,
        `សរុបទឹកប្រាក់ (${period})= ${formatMoney(periodTotals.unlostAmount)}`,
    ].join('\n');
}

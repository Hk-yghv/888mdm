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
import { getLocalDateKey, isActivatedReportContract } from '../Report/activatedReportUtils.js';

export function getReportMonthToDateRange(date) {
    const match = String(date || '').match(/^(\d{4})-(\d{2})-\d{2}$/);
    if (!match) throw new Error('A valid Report Date is required');
    return {
        fromDate: `${match[1]}-${match[2]}-01`,
        toDate: date,
    };
}

export function getDailyReportAutofill(type, date, contracts) {
    if (type === 'stock') {
        const cycleByCustomer = new Map();
        const history = [...contracts]
            .filter((contract) => ['activated', 'pending_redeem', 'pending_unenrole', 'redeemed'].includes(contract.status))
            .sort((left, right) => (
                String(left.createdAt || '').localeCompare(String(right.createdAt || ''))
                || String(left._id || '').localeCompare(String(right._id || ''))
            ));
        const totals = {
            renewalCustomerCount: 0,
            renewalAmount: 0,
            newCustomerCount: 0,
            newAmount: 0,
        };

        for (const contract of history) {
            const data = contract.data || {};
            const brand = String(data.brand || '').trim().toLowerCase();
            const customerId = String(data.customerId || '').trim().toLowerCase();
            let cycle = 1;
            if (brand && customerId) {
                const key = `${brand}\0${customerId}`;
                cycle = (cycleByCustomer.get(key) || 0) + 1;
                cycleByCustomer.set(key, cycle);
            }

            if (
                !isActivatedReportContract(contract)
                || getLocalDateKey(contract.paymentSchedule.finalizedAt) !== date
            ) continue;

            const rawAmount = data.pawnPrice
                ?? data.loanAmount
                ?? contract.paymentSchedule.totalPrincipal
                ?? contract.paymentSchedule.amount;
            const amount = Number(String(rawAmount ?? '').replace(/[$,\s]/g, ''));
            const loanAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
            if (cycle > 1) {
                totals.renewalCustomerCount += 1;
                totals.renewalAmount += loanAmount;
            } else {
                totals.newCustomerCount += 1;
                totals.newAmount += loanAmount;
            }
        }

        totals.renewalAmount = Math.round((totals.renewalAmount + Number.EPSILON) * 100) / 100;
        totals.newAmount = Math.round((totals.newAmount + Number.EPSILON) * 100) / 100;
        return totals;
    }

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
            lostAmount: totals.lostAmount,
            unlostCustomerCount: totals.unlostCount,
            unlostAmount: totals.unlostAmount,
        };
    }

    return {};
}

export function getLostUnlostReportPeriodAmounts(entries, contracts) {
    return (Array.isArray(entries) ? entries : []).reduce((periodTotals, entry) => {
        const autoFilled = getDailyReportAutofill('lostUnlost', entry.date, contracts);
        const lostAmount = entry.lostAmount ?? autoFilled.lostAmount;
        const unlostAmount = entry.unlostAmount ?? autoFilled.unlostAmount;
        periodTotals.lostAmount += Number.isFinite(Number(lostAmount)) ? Number(lostAmount) : 0;
        periodTotals.unlostAmount += Number.isFinite(Number(unlostAmount)) ? Number(unlostAmount) : 0;
        return periodTotals;
    }, { lostAmount: 0, unlostAmount: 0 });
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

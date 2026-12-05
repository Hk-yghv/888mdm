const SUCCESSFUL_PAYMENT_STATUSES = new Set(['paid', 'paid off', 'payoff', 'settled']);

const formatDateKey = (year, month, day) => {
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const toCalendarDateKey = (value) => {
    if (!value) return '';
    if (value instanceof Date) {
        return Number.isNaN(value.getTime())
            ? ''
            : `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }

    const text = String(value).trim();
    const dayFirst = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s|$)/);
    if (dayFirst) return formatDateKey(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));

    const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) return formatDateKey(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]));

    const date = new Date(text);
    return Number.isNaN(date.getTime())
        ? ''
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const groupPaidCustomersByDate = (contracts, startDate, endDate) => {
    const grouped = new Map();

    contracts.forEach((contract) => {
        const data = contract.data || {};
        const customerKey = String(
            data.customerId
            || contract.customerId
            || contract._id
            || contract.contractNumber
            || `${data.nameEn || ''}-${data.nameKh || ''}`,
        );
        const customer = {
            id: customerKey,
            nameEn: data.nameEn || contract.customerNameEn || data.nameKh || contract.customerNameKh || 'មិនមានឈ្មោះ',
            nameKh: data.nameKh || contract.customerNameKh || '',
        };
        const rows = Array.isArray(contract.paymentSchedule?.rows) ? contract.paymentSchedule.rows : [];

        rows.forEach((row) => {
            (row.payments || []).forEach((payment) => {
                const status = String(payment.status || '').trim().toLowerCase();
                if (!SUCCESSFUL_PAYMENT_STATUSES.has(status)) return;

                const date = toCalendarDateKey(payment.checkedDate || payment.checkedAt || payment.date || payment.recordedAt);
                if (!date || date < startDate || date > endDate) return;

                const customers = grouped.get(date) || new Map();
                if (!customers.has(customerKey)) customers.set(customerKey, customer);
                grouped.set(date, customers);
            });
        });
    });

    return new Map(Array.from(grouped, ([date, customers]) => [date, [...customers.values()]]));
};

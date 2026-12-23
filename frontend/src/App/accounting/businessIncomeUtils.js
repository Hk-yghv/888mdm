export const INCOME_BREAKDOWN_FIELDS = [
    { key: 'principal', label: 'ប្រាក់ដើម' },
    { key: 'interest', label: 'ការប្រាក់' },
    { key: 'latePenalty', label: 'ពិន័យយឺត' },
    { key: 'nonCompliancePenalty', label: 'ពិន័យធ្វើខុសលក្ខណ្ឌ' },
    { key: 'systemFee', label: 'System Fee' },
];

function roundCurrency(value, currency) {
    return currency === 'KHR'
        ? value
        : Math.round((value + Number.EPSILON) * 100) / 100;
}

export function createEmptyIncomeBreakdown() {
    return {
        principal: '',
        interest: '',
        latePenalty: '',
        nonCompliancePenalty: '',
        systemFee: '',
        otherItems: [],
    };
}

export function hydrateIncomeBreakdown(entry) {
    if (!entry) return createEmptyIncomeBreakdown();

    const hasStructuredFields = INCOME_BREAKDOWN_FIELDS.some(({ key }) => Number(entry[key] || 0) > 0)
        || (Array.isArray(entry.otherItems) && entry.otherItems.length > 0);

    const otherItems = Array.isArray(entry.otherItems) && entry.otherItems.length > 0
        ? entry.otherItems.map((item) => ({
            name: String(item?.name || ''),
            amount: item?.amount != null ? String(item.amount) : '',
        }))
        : (!hasStructuredFields && Number(entry.amount || 0) > 0
            ? [{ name: 'ចំណូលចាស់', amount: String(entry.amount) }]
            : []);

    return {
        principal: Number(entry.principal || 0) > 0 ? String(entry.principal) : '',
        interest: Number(entry.interest || 0) > 0 ? String(entry.interest) : '',
        latePenalty: Number(entry.latePenalty || 0) > 0 ? String(entry.latePenalty) : '',
        nonCompliancePenalty: Number(entry.nonCompliancePenalty || 0) > 0 ? String(entry.nonCompliancePenalty) : '',
        systemFee: Number(entry.systemFee || 0) > 0 ? String(entry.systemFee) : '',
        otherItems,
    };
}

export function computeIncomeOtherTotal(otherItems = [], currency = 'USD') {
    let total = 0;
    for (const item of otherItems) {
        const amount = Number(item?.amount);
        if (Number.isFinite(amount) && amount > 0) total += amount;
    }
    return roundCurrency(total, currency);
}

export function computeIncomeBreakdownTotal(form = {}) {
    const currency = form.currency === 'KHR' ? 'KHR' : 'USD';
    let total = 0;
    for (const { key } of INCOME_BREAKDOWN_FIELDS) {
        const amount = Number(form[key]);
        if (Number.isFinite(amount) && amount > 0) total += amount;
    }
    total += computeIncomeOtherTotal(form.otherItems, currency);
    return roundCurrency(total, currency);
}

export function validateIncomeForm(form) {
    const currency = form.currency === 'KHR' ? 'KHR' : 'USD';
    const breakdownPayload = {};

    for (const { key, label } of INCOME_BREAKDOWN_FIELDS) {
        const raw = String(form[key] ?? '').trim();
        if (!raw) {
            breakdownPayload[key] = 0;
            continue;
        }
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0) {
            return { error: `ទឹកប្រាក់ "${label}" មិនត្រឹមត្រូវទេ។` };
        }
        if (currency === 'KHR' && !Number.isSafeInteger(value)) {
            return { error: `"${label}" សម្រាប់ប្រាក់រៀលត្រូវបញ្ចូលជាចំនួនគត់។` };
        }
        breakdownPayload[key] = roundCurrency(value, currency);
    }

    const otherItems = [];
    for (const row of form.otherItems || []) {
        const name = String(row?.name || '').trim();
        const rawAmount = String(row?.amount ?? '').trim();
        if (!name && !rawAmount) continue;
        if (!name) {
            return { error: 'សូមបញ្ចូលឈ្មោះសម្រាប់ចំណូលផ្សេងៗ។' };
        }
        const amount = Number(rawAmount);
        if (!Number.isFinite(amount) || amount <= 0) {
            return { error: `សូមបញ្ចូលទឹកប្រាក់ត្រឹមត្រូវសម្រាប់ "${name}"។` };
        }
        if (currency === 'KHR' && !Number.isSafeInteger(amount)) {
            return { error: `ទឹកប្រាក់ "${name}" សម្រាប់ប្រាក់រៀលត្រូវបញ្ចូលជាចំនួនគត់។` };
        }
        otherItems.push({ name, amount: roundCurrency(amount, currency) });
    }

    const total = computeIncomeBreakdownTotal({
        ...breakdownPayload,
        otherItems,
        currency,
    });
    if (!Number.isFinite(total) || total <= 0) {
        return { error: 'សូមបញ្ចូលទឹកប្រាក់យ៉ាងតិចមួយប្រភេទឱ្យបានច្រើនជាង 0។' };
    }

    return {
        error: '',
        values: {
            ...breakdownPayload,
            otherItems,
            amount: total,
        },
    };
}

export function getEntryOtherRows(entry) {
    if (Array.isArray(entry?.otherItems) && entry.otherItems.length > 0) {
        return entry.otherItems;
    }
    return [{ name: '', amount: null }];
}

export function summarizeBusinessEntries(entries = []) {
    const emptyTotals = () => ({ USD: 0, KHR: 0 });
    const totals = {
        amount: emptyTotals(),
        principal: emptyTotals(),
        interest: emptyTotals(),
        latePenalty: emptyTotals(),
        nonCompliancePenalty: emptyTotals(),
        systemFee: emptyTotals(),
        other: emptyTotals(),
    };
    const seenCurrencies = new Set();

    for (const entry of entries) {
        const currency = entry?.currency === 'KHR' ? 'KHR' : 'USD';
        seenCurrencies.add(currency);

        const addValue = (bucket, rawValue) => {
            const num = Number(rawValue || 0);
            if (Number.isFinite(num) && num > 0) {
                bucket[currency] = roundCurrency(bucket[currency] + num, currency);
            }
        };

        addValue(totals.amount, entry?.amount);
        for (const { key } of INCOME_BREAKDOWN_FIELDS) {
            addValue(totals[key], entry?.[key]);
        }
        if (Array.isArray(entry?.otherItems)) {
            for (const other of entry.otherItems) {
                addValue(totals.other, other?.amount);
            }
        }
    }

    const activeCurrencies = ['USD', 'KHR'].filter((currency) => seenCurrencies.has(currency));
    return { totals, activeCurrencies };
}

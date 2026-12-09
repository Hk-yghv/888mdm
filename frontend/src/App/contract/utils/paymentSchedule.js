export const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export const parseScheduleAmount = (value) => {
    const parsed = Number(String(value ?? '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : NaN;
};

export const parseScheduleRate = (value) => {
    const text = String(value ?? '').replace('%', '').trim();
    if (!text) return NaN;
    const parsed = Number(text);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : NaN;
};

export const parseTermMonths = (value) => {
    const match = String(value ?? '').match(/\d+/);
    return match ? Number(match[0]) : 0;
};

export const parseTermPeriods = parseTermMonths;

export const parseDateInput = (value) => {
    const text = String(value ?? '').trim();
    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dayFirstMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    const match = isoMatch || dayFirstMatch;
    if (!match) return null;

    const [year, month, day] = isoMatch
        ? [Number(match[1]), Number(match[2]), Number(match[3])]
        : [Number(match[3]), Number(match[2]), Number(match[1])];
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return { year, month, day };
};

export const formatDateInput = ({ year, month, day }) => (
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
);

export const getDueDates = (firstDueDate, periods, frequencyCode = 'Month') => {
    const first = parseDateInput(firstDueDate);
    if (!first || !Number.isInteger(periods) || periods < 1 || periods > 600) return [];
    const unit = String(frequencyCode || 'Month').toLowerCase();
    if (!['day', 'week', 'month', 'year'].includes(unit)) return [];
    const isEndOfMonth = first.day === new Date(first.year, first.month, 0).getDate();

    return Array.from({ length: periods }, (_, index) => {
        if (unit === 'day' || unit === 'week') {
            const dayOffset = index * (unit === 'week' ? 7 : 1);
            const date = new Date(first.year, first.month - 1, first.day + dayOffset);
            return formatDateInput({
                year: date.getFullYear(),
                month: date.getMonth() + 1,
                day: date.getDate(),
            });
        }

        const monthOffset = unit === 'year' ? index * 12 : index;
        const monthIndex = first.month - 1 + monthOffset;
        const year = first.year + Math.floor(monthIndex / 12);
        const month = (monthIndex % 12) + 1;
        const lastDay = new Date(year, month, 0).getDate();
        return formatDateInput({ year, month, day: isEndOfMonth ? lastDay : Math.min(first.day, lastDay) });
    });
};

export const getMonthlyDueDates = (firstDueDate, months) => getDueDates(firstDueDate, months, 'Month');

export const getSuggestedFirstDueDate = (paymentDate, frequencyCode = 'Month') => {
    const date = parseDateInput(paymentDate);
    if (!date) return '';
    return getDueDates(formatDateInput(date), 2, frequencyCode)[1] || '';
};

export const createPaymentScheduleRows = ({
    amount,
    months,
    periods = months,
    frequencyCode = 'Month',
    interestRate,
    principalInstallmentRate,
    firstDueDate,
}) => {
    if (!Number.isFinite(amount) || amount <= 0
        || !Number.isInteger(periods) || periods < 1 || periods > 600
        || !Number.isFinite(interestRate) || interestRate < 0
        || !Number.isFinite(principalInstallmentRate) || principalInstallmentRate < 0) {
        return [];
    }

    const dueDates = getDueDates(firstDueDate, periods, frequencyCode);
    if (dueDates.length !== periods) return [];

    const basePrincipal = roundMoney(amount / periods);
    const perPeriodInterest = roundMoney(amount * (interestRate + principalInstallmentRate) / 100);
    let principalAssigned = 0;

    return dueDates.map((dueDate, index) => {
        const principal = index === periods - 1
            ? roundMoney(amount - principalAssigned)
            : basePrincipal;
        principalAssigned = roundMoney(principalAssigned + principal);
        return {
            dueDate,
            principal,
            interest: perPeriodInterest,
            penaltyDays: 0,
            customerPaid: 0,
        };
    });
};

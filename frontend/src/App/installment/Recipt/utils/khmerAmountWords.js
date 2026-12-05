const DIGITS = ['សូន្យ', 'មួយ', 'ពីរ', 'បី', 'បួន', 'ប្រាំ', 'ប្រាំមួយ', 'ប្រាំពីរ', 'ប្រាំបី', 'ប្រាំបួន'];
const TENS = ['', 'ដប់', 'ម្ភៃ', 'សាមសិប', 'សែសិប', 'ហាសិប', 'ហុកសិប', 'ចិតសិប', 'ប៉ែតសិប', 'កៅសិប'];

function underThousand(value) {
    const parts = [];
    const hundreds = Math.floor(value / 100);
    const remainder = value % 100;
    if (hundreds) parts.push(`${DIGITS[hundreds]}រយ`);
    if (remainder >= 10) {
        const tens = Math.floor(remainder / 10);
        const units = remainder % 10;
        parts.push(`${TENS[tens]}${units ? DIGITS[units] : ''}`);
    } else if (remainder) {
        parts.push(DIGITS[remainder]);
    }
    return parts.join('');
}

function integerToKhmerWords(value) {
    if (!value) return DIGITS[0];
    const scales = ['', 'ពាន់', 'លាន', 'ពាន់លាន', 'ទ្រីលាន'];
    const groups = [];
    let remaining = value;
    while (remaining > 0) {
        groups.push(remaining % 1000);
        remaining = Math.floor(remaining / 1000);
    }
    return groups
        .map((group, index) => group ? `${underThousand(group)}${scales[index] || ''}` : '')
        .reverse()
        .join('');
}

export default function khmerAmountWords(value) {
    const amount = Number(typeof value === 'string' ? value.replace(/[$,\s]/g, '') : value);
    if (!Number.isFinite(amount) || amount < 0) return '—';
    const totalCents = Math.round((amount + Number.EPSILON) * 100);
    const dollars = Math.floor(totalCents / 100);
    const cents = totalCents % 100;
    const dollarText = `${integerToKhmerWords(dollars)}ដុល្លារ`;
    return cents
        ? `${dollarText} និង${integerToKhmerWords(cents)}សេន`
        : `${dollarText}គត់`;
}

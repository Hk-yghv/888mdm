export function formatImei(value) {
    const digits = String(value ?? '').replace(/\D/g, '').slice(0, 15);
    return [
        digits.slice(0, 2),
        digits.slice(2, 8),
        digits.slice(8, 14),
        digits.slice(14, 15),
    ].filter(Boolean).join(' ');
}

export function isValidImei(value) {
    return /^\d{2} \d{6} \d{6} \d$/.test(String(value ?? ''));
}

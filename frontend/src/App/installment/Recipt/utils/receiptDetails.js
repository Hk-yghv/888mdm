import formatContractNumber from '../../../contract/utils/formatContractNumber.js';

export function getReceiptAmounts(receipt) {
    const { row = {}, payment = {} } = receipt || {};
    const isPenalty = payment.kind === 'penalty';
    const principal = isPenalty ? 0 : Number(row.principal) || 0;
    const interest = isPenalty ? 0 : Number(row.interest) || 0;
    const penalty = Number(payment.penaltyAmount) || (isPenalty ? Number(payment.paymentAmount) || 0 : 0);
    const other = Number(payment.otherAmount ?? payment.other) || 0;
    return { principal, interest, penalty, other, total: Number(payment.paymentAmount) || 0 };
}

export function getReceiptDetails(receipt) {
    const { contract = {}, payment = {} } = receipt || {};
    const data = contract.data || {};
    const amounts = getReceiptAmounts(receipt);
    const savedMethod = payment.paymentMethod || payment.payBy || payment.method || '';
    const accountMethod = payment.fromAccount || payment.toAccount || '';
    const paymentMethod = String(savedMethod || accountMethod).trim();
    const methodKey = paymentMethod.toLowerCase().replace(/[\s_-]/g, '');
    const comment = typeof payment.comment === 'string' ? payment.comment.trim() : '';
    const isNonCompliance = payment.kind === 'penalty'
        || /^non-compliance(?:-|$)/i.test(String(payment.paymentType || ''));
    const isErasedPhone = /\berase phone\b/i.test(comment);
    const isPaidOff = payment.status === 'Paid off'
        || (payment.status === 'Paid' && payment.kind === 'payoff');

    return {
        amounts,
        customerName: data.nameKh || '—',
        contractNumber: formatContractNumber(contract.contractNumber),
        product: data.product || '—',
        receiptNumber: payment.orReceipt || '—',
        date: payment.date || payment.recordedAt,
        time: payment.time,
        paymentMethod,
        isCash: methodKey.includes('cash') || methodKey.includes('សាច់ប្រាក់'),
        isTT: methodKey === 'tt' || methodKey === 'transfer',
        isBank: Boolean(paymentMethod)
            && !methodKey.includes('cash')
            && !methodKey.includes('សាច់ប្រាក់')
            && methodKey !== 'tt'
            && methodKey !== 'transfer',
        penaltyReason: isNonCompliance
            ? 'Non-Compliance'
            : amounts.penalty > 0 ? 'Late payment penalty' : '',
        isErasedPhone,
        otherReason: comment && !isErasedPhone ? comment : '',
        isPaid: payment.status === 'Paid' && payment.kind !== 'payoff'
            && payment.kind !== 'penalty' && !isNonCompliance,
        isPaidOff,
    };
}

import { getDateDayNumber } from '../installment/installment/repaymentScheduleUtils.js';

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const getCambodiaDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};

const getCommentText = (comment) => String(comment?.text || comment?.comment || '').trim();

const getCommentDateKey = (value) => {
    const text = String(value || '').trim();
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
    return match ? `${match[1]}-${match[2]}-${match[3]}` : '';
};

const getRemainingPrincipal = (schedule) => {
    const rows = Array.isArray(schedule?.rows) ? schedule.rows : [];
    return roundMoney(rows.reduce((total, row) => {
        const principal = Number(row.principal) || 0;
        const customerPaid = Number(row.customerPaid) || 0;
        return total + Math.max(0, principal - customerPaid);
    }, 0));
};

const getNextDueRow = (schedule, today) => {
    const rows = Array.isArray(schedule?.rows) ? schedule.rows : [];
    const sortedRows = rows
        .map((row, index) => ({ row, index }))
        .sort((left, right) => (
            Number(left.row.month || left.index + 1) - Number(right.row.month || right.index + 1)
        ));
    const nextUnpaid = sortedRows.find(({ row }) => {
        const principal = Number(row.principal) || 0;
        const interest = Number(row.interest) || 0;
        const customerPaid = Number(row.customerPaid) || 0;
        return principal + interest - customerPaid > 0.005;
    });
    const selected = nextUnpaid || sortedRows.at(-1);
    if (!selected) return null;

    const dueDay = getDateDayNumber(selected.row.dueDate);
    return {
        dueDate: selected.row.dueDate,
        lateDays: dueDay === null ? 0 : Math.max(0, today - dueDay),
    };
};

export const getCustomerCommentRows = (contracts, today = getCambodiaDate()) => {
    const todayDay = getDateDayNumber(today);
    return (Array.isArray(contracts) ? contracts : []).flatMap((contract) => {
        const comments = Array.isArray(contract.comments) ? contract.comments : [];
        const dueDetails = getNextDueRow(contract.paymentSchedule, todayDay);
        const remainingPrincipal = getRemainingPrincipal(contract.paymentSchedule);
        const data = contract.data || {};
        const customerName = data.nameEn || data.nameKh || '—';
        return comments.map((comment, index) => ({
            id: `${contract._id}-${comment.commentId || comment.createdAt || index}`,
            contract,
            comment,
            commentDate: comment.createdAt || '',
            commentText: getCommentText(comment),
            customerName,
            contractNumber: contract.contractNumber,
            dueDate: dueDetails?.dueDate || '',
            lateDays: dueDetails?.lateDays || 0,
            remainingPrincipal,
        }));
    });
};

export const filterCustomerCommentRows = (rows, { fromDate = '', toDate = '' } = {}) => (
    (Array.isArray(rows) ? rows : []).filter((row) => {
        const commentDate = getCommentDateKey(row.commentDate);
        return (!fromDate || commentDate >= fromDate) && (!toDate || commentDate <= toDate);
    })
);

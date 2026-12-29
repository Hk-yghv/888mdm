const LEADING_KHMER_DATE_PREFIX_PATTERN = /^ថ្ងៃទី\d{1,2}\s+ខែ\d{1,2}\s+ឆ្នាំ\s*\d{4}\s*\|\s*/;
const LEGACY_TRAILING_KHMER_DATE_PATTERN = /\s+(ថ្ងៃទី\d{1,2}\s+ខែ\d{1,2}\s+ឆ្នាំ\s*\d{4})$/;
const KHMER_DATE_PATTERN = /ថ្ងៃទី(\d{1,2})\s+ខែ(\d{1,2})\s+ឆ្នាំ\s*(\d{4})/;

export function getCambodiaTodayIso(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
}

export function getCambodiaTodayDisplay(now = new Date()) {
    const [year, month, day] = getCambodiaTodayIso(now).split('-');
    return `${day}-${month}-${year}`;
}

export function getCambodiaTomorrowDisplay(now = new Date()) {
    const [day, month, year] = getCambodiaTodayDisplay(now).split('-').map(Number);
    const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
    return `${String(tomorrow.getUTCDate()).padStart(2, '0')}-${String(tomorrow.getUTCMonth() + 1).padStart(2, '0')}-${tomorrow.getUTCFullYear()}`;
}

export function formatKhmerDateLabel(ddmmyyyy) {
    if (!ddmmyyyy) return '';
    const [day, month, year] = String(ddmmyyyy).split('-');
    if (!day || !month || !year) return '';
    return `ថ្ងៃទី${Number(day)} ខែ${Number(month)} ឆ្នាំ ${year}`;
}

export function stripLeadingKhmerDatePrefix(text) {
    return String(text || '').replace(LEADING_KHMER_DATE_PREFIX_PATTERN, '').trim();
}

export function formatCommentWithCurrentDate(text, todayDisplay = getCambodiaTodayDisplay()) {
    const body = stripLeadingKhmerDatePrefix(text);
    const dateLabel = formatKhmerDateLabel(todayDisplay);
    if (!dateLabel || !body) return body;
    return `${dateLabel} | ${body}`;
}

export function isCommentCreatedToday(comment, todayIso = getCambodiaTodayIso()) {
    if (!comment?.createdAt) return false;
    const createdDate = new Date(comment.createdAt);
    if (!Number.isFinite(createdDate.getTime())) return false;
    return getCambodiaTodayIso(createdDate) === todayIso;
}

export function getOrderedComments(contract) {
    return (Array.isArray(contract?.comments) ? contract.comments : [])
        .map((comment, index) => ({ comment, index }))
        .sort((left, right) => {
            const leftTime = new Date(left.comment?.createdAt || 0).getTime() || 0;
            const rightTime = new Date(right.comment?.createdAt || 0).getTime() || 0;
            return rightTime - leftTime || left.index - right.index;
        });
}

export function getExpirationIsoDate(comment) {
    const storedDate = String(comment?.expirationDate || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(storedDate)) return storedDate;
    if (comment?.expirationType === 'untilNext') return '';
    const legacySource = String(comment?.expiration || '');
    const match = legacySource.match(KHMER_DATE_PATTERN);
    if (match) {
        return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
    }
    if (!comment?.expirationType) {
        const textMatch = String(comment?.text || comment?.comment || '').match(LEGACY_TRAILING_KHMER_DATE_PATTERN);
        const parsed = textMatch?.[1]?.match(KHMER_DATE_PATTERN);
        if (parsed) {
            return `${parsed[3]}-${parsed[2].padStart(2, '0')}-${parsed[1].padStart(2, '0')}`;
        }
    }
    return '';
}

export function formatCommentExpiration(comment) {
    if (comment?.expiredAt) return 'Expired';
    const expirationDate = getExpirationIsoDate(comment);
    if (expirationDate) {
        const [, year, month, day] = expirationDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return `ថ្ងៃទី${Number(day)} ខែ${Number(month)} ឆ្នាំ ${year}`;
    }
    return comment?.expiration
        || (comment?.expirationType === 'untilNext' ? 'Until the next comment is created' : '—');
}

export function isCommentExpired(comment, todayIso = getCambodiaTodayIso()) {
    if (!comment) return true;
    if (comment.expiredAt) return true;
    if (comment.expirationType === 'untilNext') return false;
    const expirationDate = getExpirationIsoDate(comment);
    return Boolean(expirationDate && todayIso > expirationDate);
}

export function getCommentDisplayContent(comment) {
    const text = String(comment?.text || comment?.comment || '');
    const expirationMatch = text.match(LEGACY_TRAILING_KHMER_DATE_PATTERN);
    const isLegacyExpirationSuffix = Boolean(
        expirationMatch
        && !comment?.expirationType
        && !comment?.expirationDate
        && (!comment?.expiration || comment.expiration === expirationMatch[1]),
    );
    const hasLeadingDate = LEADING_KHMER_DATE_PREFIX_PATTERN.test(text);
    const fixedDateSuffix = expirationMatch
        && (isLegacyExpirationSuffix || comment?.expirationType)
        ? expirationMatch[1]
        : '';
    const rawEditableText = fixedDateSuffix ? text.slice(0, expirationMatch.index).trim() : text;
    return {
        text: isLegacyExpirationSuffix ? text.slice(0, expirationMatch.index).trim() : text,
        editText: hasLeadingDate ? stripLeadingKhmerDatePrefix(rawEditableText) : rawEditableText,
        expirationSuffix: fixedDateSuffix,
        expiration: formatCommentExpiration(comment) || expirationMatch?.[1] || '—',
    };
}

export function getLatestActiveComment(contract, todayIso = getCambodiaTodayIso()) {
    const newest = getOrderedComments(contract)[0] || null;
    return newest && !isCommentExpired(newest.comment, todayIso) ? newest : null;
}

export function getContractCommentSummary(contract, todayIso = getCambodiaTodayIso()) {
    const activeEntry = getLatestActiveComment(contract, todayIso);
    if (activeEntry) {
        const content = getCommentDisplayContent(activeEntry.comment);
        return {
            hasActiveComment: true,
            activeEntry,
            commentText: content.text || '',
            contactVia: String(activeEntry.comment?.contactVia || '').trim(),
        };
    }
    const hasAnyComments = Array.isArray(contract?.comments) && contract.comments.length > 0;
    const legacyComment = hasAnyComments ? '' : String(contract?.data?.commentStatus || '').trim();
    return {
        hasActiveComment: Boolean(legacyComment),
        activeEntry: null,
        commentText: legacyComment,
        contactVia: '',
    };
}

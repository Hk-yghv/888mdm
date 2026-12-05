const normalizeDate = (value) => {
    const text = String(value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
    const date = new Date(`${text}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text ? '' : text;
};

export const groupTeamDayOffsByDate = (dayOffs, startDate, endDate) => {
    const grouped = new Map();
    const visibleStart = normalizeDate(startDate);
    const visibleEnd = normalizeDate(endDate);
    if (!visibleStart || !visibleEnd || visibleStart > visibleEnd) return grouped;

    dayOffs.forEach((dayOff) => {
        const fromDate = normalizeDate(dayOff.fromDate);
        const toDate = normalizeDate(dayOff.toDate || dayOff.fromDate);
        if (!fromDate || !toDate || fromDate > toDate) return;

        const rangeStart = fromDate < visibleStart ? visibleStart : fromDate;
        const rangeEnd = toDate > visibleEnd ? visibleEnd : toDate;
        if (rangeStart > rangeEnd) return;

        const member = dayOff.teamMemberId;
        const memberId = String(member?._id || member || dayOff._id || dayOff.dayOffId || dayOff.memberName || '');
        const memberInfo = {
            id: memberId,
            name: dayOff.memberName || member?.name || 'Unknown team member',
            reason: dayOff.reason || '',
        };
        const date = new Date(`${rangeStart}T00:00:00.000Z`);
        const lastDate = new Date(`${rangeEnd}T00:00:00.000Z`);

        while (date <= lastDate) {
            const dateKey = date.toISOString().slice(0, 10);
            const members = grouped.get(dateKey) || new Map();
            if (!members.has(memberId)) members.set(memberId, memberInfo);
            grouped.set(dateKey, members);
            date.setUTCDate(date.getUTCDate() + 1);
        }
    });

    return new Map(Array.from(grouped, ([date, members]) => [date, [...members.values()]]));
};

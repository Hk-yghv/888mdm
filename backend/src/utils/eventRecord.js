function validationError(message) {
    const error = new Error(message);
    error.status = 400;
    return error;
}

export function isValidEventRecordDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseEventRecordPayload(body = {}) {
    if (!isValidEventRecordDate(body.date)) {
        throw validationError('A valid Event Date is required');
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) throw validationError('Event Title is required');
    if (title.length > 2000) throw validationError('Event Title must be 2000 characters or fewer');
    return { date: body.date, title };
}

function isValidTime(value) {
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
    return true;
}

export function parseEventDetailPayload(body = {}) {
    const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
    const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
    if (!isValidTime(startTime)) throw validationError('A valid Start Time is required');
    if (endTime && (!isValidTime(endTime) || endTime < startTime)) {
        throw validationError('End Time must be a valid time on or after Start Time');
    }

    const values = { startTime, endTime };
    [
        ['title', 'Event Title'],
        ['process', 'Event Process'],
        ['completion', 'Event Completion'],
    ].forEach(([field, label]) => {
        const value = typeof body[field] === 'string' ? body[field].trim() : '';
        if (!value) throw validationError(`${label} is required`);
        if (value.length > 2000) throw validationError(`${label} must be 2000 characters or fewer`);
        values[field] = value;
    });
    return values;
}

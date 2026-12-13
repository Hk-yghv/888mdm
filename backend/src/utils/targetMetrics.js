function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function nextDateKey(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function getTargetPeriodKey(dateKey, period) {
  if (period === 'day') return dateKey;
  if (period === 'month') return dateKey.slice(0, 7);
  if (period === 'year') return dateKey.slice(0, 4);
  throw new Error('Unsupported Target period');
}

export function calculateTargetPeriods(target, dailyMetrics, asOfDate) {
  if (!isValidDateKey(target.startDate) || !isValidDateKey(asOfDate)) {
    throw new Error('Target dates must use YYYY-MM-DD format');
  }
  if (target.expiredDate && !isValidDateKey(target.expiredDate)) {
    throw new Error('Target expired date must use YYYY-MM-DD format');
  }
  if (!['money', 'device', 'customer'].includes(target.metric)) {
    throw new Error('Unsupported Target metric');
  }
  if (!['day', 'month', 'year'].includes(target.period)) {
    throw new Error('Unsupported Target period');
  }

  const endDate = target.expiredDate && target.expiredDate < asOfDate
    ? target.expiredDate
    : asOfDate;
  if (endDate < target.startDate) return [];

  const periods = new Map();
  for (let dateKey = target.startDate; dateKey <= endDate; dateKey = nextDateKey(dateKey)) {
    const periodKey = getTargetPeriodKey(dateKey, target.period);
    if (!periods.has(periodKey)) {
      periods.set(periodKey, { amountCents: 0, devices: 0, customers: new Set() });
    }

    const periodMetrics = periods.get(periodKey);
    const daily = dailyMetrics[dateKey] || {};
    periodMetrics.amountCents += Math.round((Number(daily.amount) || 0) * 100);
    periodMetrics.devices += Number(daily.devices) || 0;
    (daily.customers || []).filter(Boolean).forEach((customerId) => {
      periodMetrics.customers.add(String(customerId));
    });
  }

  return [...periods.entries()].map(([period, values]) => {
    const actual = target.metric === 'money'
      ? values.amountCents / 100
      : target.metric === 'device'
        ? values.devices
        : values.customers.size;
    return {
      period,
      actual,
      goal: Number(target.goal),
      completed: target.metric === 'money'
        ? values.amountCents >= Math.round(Number(target.goal) * 100)
        : actual >= Number(target.goal),
    };
  });
}

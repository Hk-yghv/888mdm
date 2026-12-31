export function getCambodiaDayBounds(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const dateParts = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  const start = new Date(Date.UTC(
    Number(dateParts.year),
    Number(dateParts.month) - 1,
    Number(dateParts.day),
  ) - (7 * 60 * 60 * 1000));
  return { start, end: new Date(start.getTime() + (24 * 60 * 60 * 1000)) };
}

export function buildContractMenuCountFilter({
  stageFilter,
  pageKey,
  fallbackPath = 'updatedAt',
  start,
  end,
}) {
  const enteredAtPath = `pageEnteredAt.${pageKey}`;
  const dateRange = { $gte: start, $lt: end };
  return {
    $and: [
      stageFilter,
      {
        $or: [
          { [enteredAtPath]: dateRange },
          {
            $and: [
              { [enteredAtPath]: { $exists: false } },
              { [fallbackPath]: dateRange },
            ],
          },
        ],
      },
    ],
  };
}

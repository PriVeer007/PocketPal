const timestamp = (record) => {
  const value = Date.parse(record.occurredAt);
  return Number.isFinite(value) ? value : 0;
};

export function sortActivityRecords(records, order = 'newest') {
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) => {
      if (order === 'highest' || order === 'lowest') {
        const amountDifference = Math.abs(a.record.amountMinor) - Math.abs(b.record.amountMinor);
        if (amountDifference !== 0) return order === 'highest' ? -amountDifference : amountDifference;
      } else {
        const dateDifference = timestamp(a.record) - timestamp(b.record);
        if (dateDifference !== 0) return order === 'newest' ? -dateDifference : dateDifference;
      }

      const dateDifference = timestamp(a.record) - timestamp(b.record);
      if (dateDifference !== 0) return -dateDifference;
      return a.index - b.index;
    })
    .map(({ record }) => record);
}

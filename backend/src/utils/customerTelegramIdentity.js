export function getSavedCustomerTelegramIdentity(contracts) {
  const contract = (Array.isArray(contracts) ? contracts : []).find((item) => {
    const data = item?.data;
    return (
      typeof data?.telegramUid === 'string'
      && Boolean(data.telegramUid.trim())
      && typeof data.telegramPhone === 'string'
      && Boolean(data.telegramPhone.trim())
    );
  });
  if (!contract) return null;

  return {
    telegramUid: contract.data.telegramUid.trim(),
    telegramPhone: contract.data.telegramPhone.trim(),
  };
}

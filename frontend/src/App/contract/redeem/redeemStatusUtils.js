export function getRedeemStatus(contract) {
    if (contract?.status === 'pending_redeem') return 'Pending';
    if (contract?.redemption?.type === 'Renew') return 'Renew';
    return 'Redeem';
}

export default function StatusBadge({ value }) {
  let color = 'bg-purple-500 hover:bg-purple-600';
  if (['Approved', 'CEO Approved', 'Redeem', 'Renew', 'Redeemed', 'Paid', 'Scheduled'].includes(value)) color = 'bg-green-500 hover:bg-green-600';
  else if (['Activated', 'Enroled'].includes(value)) color = 'bg-blue-600 hover:bg-blue-700';
  else if (['Pending', 'Pending Redeem', 'Pending Unenrole', 'Pending Approve', 'Pending Enrole', 'Pending Disburse', 'Pending Payment', 'Pending Schedule', 'Pending Terminate'].includes(value)) color = 'bg-yellow-500 hover:bg-yellow-600';
  else if (['Rejected', 'Failed', 'Cancelled', 'Terminate', 'Terminated'].includes(value)) color = 'bg-red-500 hover:bg-red-600';

  return (
    <span className={`mx-auto block w-fit min-w-24 rounded-2xl px-3 py-1.5 text-[10pt] font-bold text-white ${color}`}>
      {value || '—'}
    </span>
  );
}

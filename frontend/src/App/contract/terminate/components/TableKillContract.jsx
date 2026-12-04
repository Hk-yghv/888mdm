import useContractList from '../../hooks/useContractList';
import StatusBadge from '../../components/StatusBadge';
import ContractNumberLink from '../../components/ContractNumberLink';
import formatDateTime from '../../utils/formatDateTime';

export default function TableKillContract({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) {
    const { contracts, totalCount, loading, error } = useContractList('killed_contract', onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;

    return (
        <table className="min-w-full text-left text-xs whitespace-nowrap">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr className="select-none uppercase tracking-wider">
                    <th className="px-2 py-2 text-center">No</th>
                    <th className="px-2 py-2 text-center">Status</th>
                    <th className="px-2 py-2 text-center">Contract</th>
                    <th className="px-2 py-2">Customer Name</th>
                    <th className="px-2 py-2">Kill Contract By</th>
                    <th className="px-2 py-2 text-center">Kill Date</th>
                    <th className="px-2 py-2">Comment</th>
                    <th className="px-2 py-2 text-center">Product</th>
                    <th className="px-2 py-2">Model</th>
                    <th className="px-2 py-2">Serial Number</th>
                    <th className="px-2 py-2 text-center">IMEI</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {loading && <tr><td colSpan={11} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                {!loading && error && <tr><td colSpan={11} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                {!loading && !error && contracts.length === 0 && <tr><td colSpan={11} className="p-6 text-center text-gray-500">No killed contracts found</td></tr>}
                {!loading && !error && pageContracts.map((item, index) => {
                    const data = item.data || {};
                    const killContract = item.killContract || {};
                    return (
                        <tr key={item._id} className="hover:bg-gray-50">
                            <td className="px-2 py-2 text-center">{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                            <td className="px-2 py-2 text-center"><StatusBadge value="Killed" /></td>
                            <td className="px-2 py-2 text-center">
                                <ContractNumberLink
                                    contractId={item._id}
                                    contractNumber={killContract.originalContractNumber || item.contractNumber}
                                />
                            </td>
                            <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                            <td className="px-2 py-2">{killContract.killedBy || '—'}</td>
                            <td className="px-2 py-2 text-center">{killContract.killedAt ? formatDateTime(killContract.killedAt) : '—'}</td>
                            <td className="max-w-80 whitespace-normal px-2 py-2">{killContract.comment || '—'}</td>
                            <td className="px-2 py-2 text-center">{data.product || '—'}</td>
                            <td className="px-2 py-2">{data.deviceModel || '—'}</td>
                            <td className="px-2 py-2">{data.serialNumber || '—'}</td>
                            <td className="px-2 py-2 text-center">{data.imei || '—'}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

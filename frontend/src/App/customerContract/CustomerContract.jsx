import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FaEdit, FaEye, FaFileContract, FaPlus, FaTrashAlt } from 'react-icons/fa';
import Route from '../../routes/Routes.json';
import {
  deleteCustomerContractDocument,
  listCustomerContractDocuments,
} from '../../services/customerContractDocuments';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';

const formatMoney = (value) => Number(value || 0).toLocaleString('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
};

export default function CustomerContract() {
  const canPerform = usePageActionPermissions(Route.customerContract.list);
  const location = useLocation();
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);

  const loadContracts = useCallback((signal) => {
    setLoading(true);
    setError('');
    listCustomerContractDocuments({ signal })
      .then(setContracts)
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') {
          setError(loadError.message || 'Could not load Customer Contracts');
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
  }, [reloadVersion]);

  useEffect(() => {
    const controller = new AbortController();
    loadContracts(controller.signal);
    return () => controller.abort();
  }, [loadContracts]);

  const deleteContract = async (contract) => {
    if (!window.confirm(`Delete the Customer Contract for ${contract.customerNameKh}? This cannot be undone.`)) {
      return;
    }

    setDeletingId(contract._id);
    setActionError('');
    try {
      await deleteCustomerContractDocument(contract._id);
      setContracts((current) => current.filter((item) => item._id !== contract._id));
    } catch (deleteFailure) {
      setActionError(deleteFailure.message || 'Could not delete this Customer Contract');
    } finally {
      setDeletingId('');
    }
  };

  return (
    <main className="min-w-0 flex-1 p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FaFileContract className="text-2xl text-blue-700" />
          <div>
            <h1 className="text-xl font-bold text-gray-900">Customer Contract</h1>
            <p className="text-sm text-gray-500">Saved purchase and rental agreements</p>
          </div>
        </div>
        {canPerform('create') && (
          <Link
            to={Route.customerContract.create}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <FaPlus /> Create
          </Link>
        )}
      </div>

      {location.state?.success && (
        <p className="mb-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">
          {location.state.success}
        </p>
      )}
      {actionError && (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {actionError}
        </p>
      )}
      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          <span>{error}</span>
          <button type="button" className="font-semibold underline" onClick={() => setReloadVersion((version) => version + 1)}>
            Retry
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-600">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Contract date</th>
              <th className="px-4 py-3">Phone / model</th>
              <th className="px-4 py-3 text-right">Amount (USD)</th>
              <th className="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan="5" className="px-4 py-10 text-center text-gray-500">Loading Customer Contracts…</td></tr>
            ) : contracts.length === 0 ? (
              <tr><td colSpan="5" className="px-4 py-10 text-center text-gray-500">No Customer Contracts have been saved.</td></tr>
            ) : contracts.map((contract) => (
              <tr key={contract._id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-800">{contract.customerNameKh}</td>
                <td className="px-4 py-3 text-gray-600">{formatDate(contract.signedDate)}</td>
                <td className="px-4 py-3 text-gray-600">{[contract.phoneBrand, contract.deviceModel].filter(Boolean).join(' · ')}</td>
                <td className="px-4 py-3 text-right tabular-nums text-gray-800">${formatMoney(contract.amount)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Link
                      to={Route.customerContract.view.replace(':contractId', encodeURIComponent(contract._id))}
                      className="inline-flex items-center gap-2 rounded-md border border-blue-200 px-3 py-1.5 font-medium text-blue-700 hover:bg-blue-50"
                    >
                      <FaEye /> View Contract
                    </Link>
                    {canPerform('edit') && (
                      <Link
                        to={Route.customerContract.edit.replace(':contractId', encodeURIComponent(contract._id))}
                        className="inline-flex items-center gap-2 rounded-md border border-amber-200 px-3 py-1.5 font-medium text-amber-700 hover:bg-amber-50"
                      >
                        <FaEdit /> Edit
                      </Link>
                    )}
                    {canPerform('delete') && (
                      <button
                        type="button"
                        disabled={Boolean(deletingId)}
                        onClick={() => deleteContract(contract)}
                        className="inline-flex items-center gap-2 rounded-md border border-red-200 px-3 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:cursor-wait disabled:opacity-60"
                      >
                        <FaTrashAlt /> {deletingId === contract._id ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

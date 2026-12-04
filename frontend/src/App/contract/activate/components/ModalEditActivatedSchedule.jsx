import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdClose } from 'react-icons/md';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const isLockedRow = (row) => Number(row.customerPaid) > 0
    || (Array.isArray(row.payments) && row.payments.some((payment) => payment?.status !== 'Rejected'));

const toDraftRows = (rows = []) => rows.map((row, index) => ({
    month: Number(row.month) || index + 1,
    dueDate: row.dueDate || '',
    principal: String(row.principal ?? ''),
    interest: String(row.interest ?? ''),
    locked: isLockedRow(row),
}));

export default function ModalEditActivatedSchedule({ contract, onClose, onSave }) {
    const [rows, setRows] = useState([]);
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const originalRows = useMemo(() => toDraftRows(contract?.paymentSchedule?.rows), [contract]);

    useEffect(() => {
        setRows(originalRows);
        setError('');
        setIsSaving(false);
    }, [originalRows]);

    const amount = Number(contract?.paymentSchedule?.amount ?? contract?.disbursement?.amount) || 0;
    const principalTotal = roundMoney(rows.reduce((total, row) => total + (Number(row.principal) || 0), 0));
    const interestTotal = roundMoney(rows.reduce((total, row) => total + (Number(row.interest) || 0), 0));
    const hasChanges = JSON.stringify(rows) !== JSON.stringify(originalRows);

    const updateRow = (index, field, value) => {
        setRows((current) => current.map((row, rowIndex) => (
            rowIndex === index ? { ...row, [field]: value } : row
        )));
        setError('');
    };

    const save = async (event) => {
        event.preventDefault();
        if (principalTotal !== roundMoney(amount)) {
            setError('Total principal must remain equal to the original loan amount.');
            return;
        }
        setIsSaving(true);
        setError('');
        try {
            await onSave(rows.map(({ month, dueDate, principal, interest }) => ({
                month,
                dueDate,
                principal,
                interest,
            })));
        } catch (saveError) {
            setError(saveError.message || 'Could not save the payment schedule.');
            setIsSaving(false);
        }
    };

    if (!contract) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isSaving) onClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-activated-schedule-title"
                className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg bg-white shadow-xl"
            >
                <header className="flex items-start justify-between border-b border-gray-200 px-5 py-4">
                    <div>
                        <h2 id="edit-activated-schedule-title" className="text-lg font-bold text-gray-800">
                            Edit Payment Schedule
                        </h2>
                        <p className="mt-1 text-xs text-gray-500">
                            Paid or pending periods are protected. Total principal must stay at ${amount.toFixed(2)}.
                        </p>
                    </div>
                    <button type="button" onClick={onClose} disabled={isSaving} aria-label="Close" className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                        <MdClose size={20} />
                    </button>
                </header>

                <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 overflow-auto p-4">
                        {error && <p role="alert" className="mb-3 rounded border border-rose-200 bg-rose-50 p-2 text-sm text-rose-700">{error}</p>}
                        <table className="min-w-full text-left text-xs">
                            <thead className="sticky top-0 bg-slate-50 text-slate-700">
                                <tr>
                                    <th className="whitespace-nowrap px-3 py-2">Period</th>
                                    <th className="whitespace-nowrap px-3 py-2">Due Date</th>
                                    <th className="whitespace-nowrap px-3 py-2 text-right">Principal</th>
                                    <th className="whitespace-nowrap px-3 py-2 text-right">Interest</th>
                                    <th className="whitespace-nowrap px-3 py-2 text-center">Editability</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {rows.map((row, index) => (
                                    <tr key={row.month}>
                                        <td className="px-3 py-2 font-semibold">{row.month}</td>
                                        <td className="min-w-48 px-3 py-2">
                                            <CustomDatePicker
                                                ariaLabel={`Period ${row.month} due date`}
                                                value={row.dueDate}
                                                valueFormat="iso"
                                                placeholder="DD-MM-YYYY"
                                                onChange={(value) => updateRow(index, 'dueDate', value)}
                                                disabled={row.locked || isSaving}
                                            />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <input
                                                aria-label={`Period ${row.month} principal`}
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={row.principal}
                                                onChange={(event) => updateRow(index, 'principal', event.target.value)}
                                                disabled={row.locked || isSaving}
                                                className="w-32 rounded border border-gray-200 px-2 py-1.5 text-right disabled:bg-gray-100"
                                            />
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <input
                                                aria-label={`Period ${row.month} interest`}
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={row.interest}
                                                onChange={(event) => updateRow(index, 'interest', event.target.value)}
                                                disabled={row.locked || isSaving}
                                                className="w-32 rounded border border-gray-200 px-2 py-1.5 text-right disabled:bg-gray-100"
                                            />
                                        </td>
                                        <td className="px-3 py-2 text-center">
                                            <span className={`rounded px-2 py-1 text-[11px] ${row.locked ? 'bg-gray-100 text-gray-500' : 'bg-emerald-50 text-emerald-700'}`}>
                                                {row.locked ? 'Protected' : 'Unpaid'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="border-t border-gray-200 bg-slate-50 font-semibold">
                                <tr>
                                    <td colSpan="2" className="px-3 py-2 text-right">Totals</td>
                                    <td className="px-3 py-2 text-right">${principalTotal.toFixed(2)}</td>
                                    <td className="px-3 py-2 text-right">${interestTotal.toFixed(2)}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <footer className="flex justify-end gap-2 border-t border-gray-200 px-5 py-4">
                        <button type="button" onClick={onClose} disabled={isSaving} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                            Cancel
                        </button>
                        <button type="submit" disabled={isSaving || !hasChanges || principalTotal !== roundMoney(amount)} className="rounded bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                            {isSaving ? 'Saving…' : 'Save Schedule'}
                        </button>
                    </footer>
                </form>
            </section>
        </div>,
        document.body,
    );
}

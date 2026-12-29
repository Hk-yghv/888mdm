import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { applyContractAction } from '../../../../services/contracts';
import { listProductSettings } from '../../../../services/productSettings';
import useContractList from '../../hooks/useContractList';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect';
import {
    formatCommentWithCurrentDate,
    getCambodiaTodayDisplay,
    getCambodiaTodayIso,
    getCommentDisplayContent,
    getOrderedComments,
    isCommentCreatedToday,
    isCommentExpired,
    stripLeadingKhmerDatePrefix,
} from '../commentDateUtils';

const formatStatus = (status) => String(status || '—')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatCommentDate = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function TableComment({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) {
    const { contracts, totalCount, loading, error, refresh } = useContractList('comments', onCountChange, false, query);
    const [contactSettings, setContactSettings] = useState([]);
    const [editing, setEditing] = useState(null);
    const [editText, setEditText] = useState('');
    const [editContactVia, setEditContactVia] = useState('');
    const [editDateInserted, setEditDateInserted] = useState(false);
    const [editExpiration, setEditExpiration] = useState('');
    const [editError, setEditError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isExpiring, setIsExpiring] = useState(false);
    const [actionError, setActionError] = useState('');
    const [historyContract, setHistoryContract] = useState(null);
    const [today, setToday] = useState(getCambodiaTodayIso);

    useEffect(() => {
        let isCurrent = true;
        listProductSettings('Contact')
            .then((settings) => {
                if (isCurrent) setContactSettings(settings);
            })
            .catch(() => {});
        return () => { isCurrent = false; };
    }, []);

    useEffect(() => {
        const timer = window.setInterval(() => {
            const currentDate = getCambodiaTodayIso();
            setToday((previousDate) => (previousDate === currentDate ? previousDate : currentDate));
        }, 60000);
        return () => window.clearInterval(timer);
    }, []);

    const contactOptions = useMemo(() => {
        const options = contactSettings
            .filter((setting) => setting.name)
            .map((setting) => ({ value: setting.name, label: setting.name }));
        if (editContactVia && !options.some((option) => option.value === editContactVia)) {
            options.unshift({ value: editContactVia, label: editContactVia });
        }
        return options;
    }, [contactSettings, editContactVia]);

    const rows = contracts
        .map((contract) => {
            const newest = getOrderedComments(contract)[0] || null;
            return {
                contract,
                newest,
                latest: newest && !isCommentExpired(newest.comment, today) ? newest : null,
            };
        })
        .sort((left, right) => {
            const leftTime = new Date(left.newest?.comment.createdAt || 0).getTime() || 0;
            const rightTime = new Date(right.newest?.comment.createdAt || 0).getTime() || 0;
            return rightTime - leftTime;
        });
    const pageRows = query ? rows : rows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : rows.length;

    const openEdit = (contract, latest) => {
        const content = getCommentDisplayContent(latest.comment);
        setEditing({ contract, comment: latest.comment, index: latest.index });
        setEditText(content.editText);
        setEditContactVia(String(latest.comment.contactVia || '').trim());
        setEditDateInserted(false);
        setEditExpiration(content.expiration);
        setEditError('');
    };

    const saveEdit = async (event) => {
        event.preventDefault();
        if (!editing || !stripLeadingKhmerDatePrefix(editText) || isSaving) {
            setEditError('Please enter a comment.');
            return;
        }
        if (!editDateInserted) {
            setEditText(formatCommentWithCurrentDate(editText, getCambodiaTodayDisplay()));
            setEditDateInserted(true);
            setEditError('');
            return;
        }

        setIsSaving(true);
        setEditError('');
        try {
            await applyContractAction(editing.contract._id, {
                action: 'editComment',
                comment: editText.trim(),
                contactVia: editContactVia.trim(),
                commentIndex: editing.index,
                commentId: editing.comment.commentId || '',
                originalText: editing.comment.text || editing.comment.comment || '',
                createdAt: editing.comment.createdAt || '',
            });
            await refresh();
            setEditing(null);
        } catch (requestError) {
            setEditError(requestError.message || 'Could not update comment');
        } finally {
            setIsSaving(false);
        }
    };

    const expireComment = async (contract, latest) => {
        if (!latest || isExpiring) return;
        setIsExpiring(true);
        setActionError('');
        try {
            await applyContractAction(contract._id, {
                action: 'expireComment',
                commentIndex: latest.index,
                commentId: latest.comment.commentId || '',
                originalText: latest.comment.text || latest.comment.comment || '',
                createdAt: latest.comment.createdAt || '',
            });
            await refresh();
        } catch (requestError) {
            setActionError(requestError.message || 'Could not expire comment');
        } finally {
            setIsExpiring(false);
        }
    };

    const history = historyContract ? getOrderedComments(historyContract) : [];

    return (
        <>
            {actionError && <p role='alert' className='mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700'>{actionError}</p>}
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Status</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2'>Create By</th>
                        <th className='py-2 px-2'>Comment By</th>
                        <th className='py-2 px-2'>Contact</th>
                        <th className='py-2 px-2'>Comment</th>
                        <th className='py-2 px-2 text-center'>Expire</th>
                        <th className='py-2 px-2 text-center'>Comment Date</th>
                        <th className='py-2 px-2 text-center'>Action</th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={11} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={11} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && rows.length === 0 && <tr><td colSpan={11} className='p-6 text-center text-gray-500'>No comments found</td></tr>}
                    {!loading && !error && pageRows.map(({ contract, latest }, index) => {
                        const comment = latest?.comment;
                        const content = comment ? getCommentDisplayContent(comment) : null;
                        const isTodayComment = isCommentCreatedToday(comment, today);
                        return (
                            <tr
                                key={contract._id}
                                className={isTodayComment ? 'comment-row-today' : 'hover:bg-gray-100'}
                            >
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={formatStatus(contract.status)} /></td>
                                <td className='py-2 px-2 text-center'><ContractNumberLink contractId={contract._id} contractNumber={contract.contractNumber} /></td>
                                <td className='py-2 px-2'>{contract.data?.nameEn || contract.data?.nameKh || '—'}</td>
                                <td className='py-2 px-2'>{contract.createBy || '—'}</td>
                                <td className='py-2 px-2'>{comment?.createdBy || comment?.officerName || '—'}</td>
                                <td className='py-2 px-2'>{comment?.contactVia || '—'}</td>
                                <td className='py-2 px-2'>{content?.text || '—'}</td>
                                <td className='py-2 px-2 text-center'>{content?.expiration || '—'}</td>
                                <td className='py-2 px-2 text-center'>{formatCommentDate(comment?.createdAt)}</td>
                                <td className='py-2 px-2 text-center'>
                                    <ContractActionsMenu
                                        contract={contract}
                                        stage='comments'
                                        commentCanEdit={Boolean(latest)}
                                        onAction={(selectedContract, action) => {
                                            if (action === 'editComment' && latest) openEdit(selectedContract, latest);
                                            if (action === 'expireComment' && latest) expireComment(selectedContract, latest);
                                            if (action === 'showHistory') setHistoryContract(selectedContract);
                                        }}
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            {editing && (
                createPortal(<div className='fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4'>
                    <form onSubmit={saveEdit} role='dialog' aria-modal='true' aria-labelledby='edit-comment-title' className='w-full max-w-lg rounded-lg bg-white p-5 shadow-xl'>
                        <h2 id='edit-comment-title' className='text-lg font-bold text-gray-800'>Edit Comment</h2>
                        <p className='mt-1 text-sm text-gray-600'>
                            {editing.contract.data?.nameEn || editing.contract.data?.nameKh || 'Customer'} · Contract {formatContractNumber(editing.contract.contractNumber)}
                        </p>
                        <label className='mt-4 block text-sm font-medium text-gray-700'>
                            Contact var
                            <CustomSelect
                                value={editContactVia}
                                onChange={setEditContactVia}
                                options={[
                                    { value: '', label: '-- Select Contact var --' },
                                    ...contactOptions,
                                ]}
                                ariaLabel='Contact var'
                                placeholder='-- Select Contact var --'
                                disabled={isSaving}
                                className='mt-1'
                            />
                        </label>
                        <label className='mt-4 block text-sm font-medium text-gray-700'>
                            Comment
                            <textarea value={editText} onChange={(event) => setEditText(event.target.value)} rows={4} disabled={isSaving} className='mt-1 w-full resize-y rounded border border-gray-300 px-3 py-2' />
                        </label>
                        <p className='mt-2 text-xs text-gray-500'>Expire: {editExpiration || '—'} (cannot be edited)</p>
                        {editError && <p role='alert' className='mt-3 text-sm text-red-600'>{editError}</p>}
                        <div className='mt-5 flex justify-end gap-2'>
                            <button type='button' onClick={() => setEditing(null)} disabled={isSaving} className='rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50'>
                                Cancel
                            </button>
                            <button type='submit' disabled={isSaving} className='rounded bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50'>
                                {isSaving ? 'Saving…' : !editDateInserted ? 'Set Date' : 'Save Comment'}
                            </button>
                        </div>
                    </form>
                </div>, document.body)
            )}

            {historyContract && (
                createPortal(<div className='fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4' onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setHistoryContract(null);
                }}>
                    <section role='dialog' aria-modal='true' aria-labelledby='comment-history-title' className='flex max-h-[85vh] w-full max-w-4xl flex-col rounded-lg bg-white shadow-xl'>
                        <header className='flex items-center justify-between border-b border-gray-200 px-5 py-4'>
                            <div>
                                <h2 id='comment-history-title' className='text-lg font-bold text-gray-800'>Comment History</h2>
                                <p className='mt-1 text-sm text-gray-600'>
                                    {historyContract.data?.nameEn || historyContract.data?.nameKh || 'Customer'} · Contract {formatContractNumber(historyContract.contractNumber)} · {history.length} comments
                                </p>
                            </div>
                            <button type='button' onClick={() => setHistoryContract(null)} className='rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50'>
                                Close
                            </button>
                        </header>
                        <div className='overflow-auto p-5'>
                            <table className='min-w-full whitespace-nowrap text-left text-xs'>
                                <thead className='sticky top-0 bg-slate-50 text-slate-700'>
                                    <tr>
                                        <th className='px-3 py-2 text-center'>No</th>
                                        <th className='px-3 py-2'>Contact</th>
                                        <th className='px-3 py-2'>Comment</th>
                                        <th className='px-3 py-2'>Comment By</th>
                                        <th className='px-3 py-2'>Comment Date</th>
                                        <th className='px-3 py-2'>Expire</th>
                                        <th className='px-3 py-2'>Status</th>
                                    </tr>
                                </thead>
                                <tbody className='divide-y divide-gray-100'>
                                    {history.map(({ comment }, index) => {
                                        const content = getCommentDisplayContent(comment);
                                        const status = isCommentExpired(comment, today)
                                            ? 'Expired'
                                            : index === 0 ? 'Current' : 'History';
                                        return (
                                            <tr key={comment.commentId || `${comment.createdAt}-${index}`}>
                                                <td className='px-3 py-2 text-center'>{history.length - index}</td>
                                                <td className='px-3 py-2'>{comment.contactVia || '—'}</td>
                                                <td className='max-w-xl whitespace-pre-wrap px-3 py-2'>{content.text || '—'}</td>
                                                <td className='px-3 py-2'>{comment.createdBy || comment.officerName || '—'}</td>
                                                <td className='px-3 py-2'>{formatCommentDate(comment.createdAt)}</td>
                                                <td className='px-3 py-2'>{content.expiration}</td>
                                                <td className='px-3 py-2'>{status}</td>
                                            </tr>
                                        );
                                    })}
                                    {!history.length && <tr><td colSpan={7} className='px-3 py-6 text-center text-gray-500'>No comment history found</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>, document.body)
            )}
        </>
    );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaPlus, FaSearch } from 'react-icons/fa';
import PaginationFooter from '../../../components/PaginationFooter';
import {
    createMailConfig,
    deleteMailConfig,
    getMailConfig,
    getMailConfigSecrets,
    listMailConfigs,
    updateMailConfig,
} from '../../../../services/mailConfigs';
import Route from '../../../../routes/Routes.json';
import { SubpageAccessDenied, usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import MailConfigDevicesModal from '../components/MailConfigDevicesModal';
import MailConfigEditHistoryModal from '../components/MailConfigEditHistoryModal';
import MailConfigForm from '../components/MailConfigForm';
import MailConfigTable from '../components/MailConfigTable';

const CONFIG_TYPES = ['Mail', 'iCloud', 'Apple ID', 'Apple Business'];

export default function MailConfig() {
    const canPerform = usePageActionPermissions(Route.settings.mailConfig);
    const [activeType, setActiveType] = useState(CONFIG_TYPES[0]);
    const [configs, setConfigs] = useState([]);
    const [search, setSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const [formError, setFormError] = useState('');
    const [message, setMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [formConfig, setFormConfig] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [historyTarget, setHistoryTarget] = useState(null);
    const [editHistoryTarget, setEditHistoryTarget] = useState(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            setConfigs(await listMailConfigs(activeType, { order: 'desc' }));
        } catch (requestError) {
            setError(requestError.message || 'Could not load Mail Config.');
        } finally {
            setLoading(false);
        }
    }, [activeType]);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => setCurrentPage(1), [activeType, itemsPerPage, search]);

    const filteredConfigs = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        if (!query) return configs;
        return configs.filter((config) => [
            config.configId,
            config.name,
            config.account,
            config.phoneNumbers?.join(' '),
            config.description,
            config.createBy,
            config.status,
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)));
    }, [configs, search]);

    const pageCount = Math.max(1, Math.ceil(filteredConfigs.length / itemsPerPage));
    const pageRows = filteredConfigs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const nextOrderNum = configs.reduce((highest, config) => Math.max(highest, Number(config.orderNum) || 0), 0) + 1;

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const openCreate = () => {
        setFormConfig(null);
        setFormError('');
        setFormOpen(true);
    };

    const openEdit = async (config) => {
        setError('');
        setFormError('');
        try {
            const details = await getMailConfig(config._id);
            const secrets = canPerform('view_secrets')
                ? await getMailConfigSecrets(config._id)
                : {};
            setFormConfig({ ...details, ...secrets });
            setFormOpen(true);
        } catch (requestError) {
            setError(requestError.message || 'Could not load this Mail Config.');
        }
    };

    const saveConfig = async (values) => {
        setSaving(true);
        setFormError('');
        try {
            const saved = formConfig
                ? await updateMailConfig(formConfig._id, values)
                : await createMailConfig({ ...values, type: activeType });
            setFormOpen(false);
            setMessage(`${formConfig ? 'Updated' : 'Created'} Mail Config ${saved.configId}.`);
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not save Mail Config.');
        } finally {
            setSaving(false);
        }
    };

    const deleteConfig = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        setError('');
        setMessage('');
        try {
            await deleteMailConfig(deleteTarget._id);
            setMessage(`Deleted Mail Config ${deleteTarget.configId}.`);
            setDeleteTarget(null);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete Mail Config.');
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    };

    if (!canPerform('read')) return <SubpageAccessDenied />;

    const firstItem = filteredConfigs.length ? (currentPage - 1) * itemsPerPage + 1 : 0;
    const lastItem = Math.min(currentPage * itemsPerPage, filteredConfigs.length);

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Mail Config</h1>
                <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                    <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 sm:w-64 sm:flex-none">
                        <FaSearch className="shrink-0 text-gray-400" />
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search Mail Config…"
                            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                        />
                    </label>
                    {canPerform('create') && (
                        <button
                            type="button"
                            onClick={openCreate}
                            className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
                        ><FaPlus /> Create {activeType}</button>
                    )}
                </div>
            </header>

            {message && <div className="mt-3 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
            {error && (
                <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                    <span>{error}</span>
                    <button type="button" onClick={refresh} className="font-semibold underline">Try again</button>
                </div>
            )}

            <nav aria-label="Mail Config types" className="mt-4 flex shrink-0 gap-2 overflow-x-auto border-b border-gray-200">
                {CONFIG_TYPES.map((type) => (
                    <button
                        key={type}
                        type="button"
                        onClick={() => {
                            setActiveType(type);
                            setSearch('');
                            setMessage('');
                            setError('');
                        }}
                        className={`flex shrink-0 items-center gap-2 rounded-t-[5px] border-b-2 px-4 py-2.5 text-sm font-semibold transition ${activeType === type
                            ? 'border-blue-950 bg-white text-blue-950'
                            : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
                    >{type}</button>
                ))}
            </nav>

            <MailConfigTable
                type={activeType}
                rows={pageRows}
                loading={loading}
                error=""
                canEdit={canPerform('edit')}
                canDelete={canPerform('delete')}
                canViewHistory={canPerform('history')}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                onHistory={setHistoryTarget}
                onEditHistory={setEditHistoryTarget}
            />
            <PaginationFooter
                currentPage={currentPage}
                itemsPerPage={itemsPerPage}
                label="Total:"
                onItemsPerPageChange={setItemsPerPage}
                onPageChange={setCurrentPage}
                totalCount={filteredConfigs.length}
                className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-3 text-sm text-gray-500 select-none"
            />

            {formOpen && (
                <MailConfigForm
                    type={activeType}
                    config={formConfig}
                    nextOrderNum={nextOrderNum}
                    saving={saving}
                    error={formError}
                    onClose={() => setFormOpen(false)}
                    onSubmit={saveConfig}
                />
            )}
            {deleteTarget && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
                    <section role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
                        <h2 className="text-lg font-bold text-gray-800">Delete Mail Config?</h2>
                        <p className="mt-2 text-sm text-gray-600">
                            Delete {deleteTarget.configId} ({deleteTarget.name})? This cannot be undone.
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="rounded border border-gray-300 px-4 py-2 text-sm">Cancel</button>
                            <button type="button" onClick={deleteConfig} disabled={deleting} className="rounded bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete'}</button>
                        </div>
                    </section>
                </div>
            )}
            {historyTarget && <MailConfigDevicesModal config={historyTarget} onClose={() => setHistoryTarget(null)} />}
            {editHistoryTarget && <MailConfigEditHistoryModal config={editHistoryTarget} onClose={() => setEditHistoryTarget(null)} />}
        </main>
    );
}

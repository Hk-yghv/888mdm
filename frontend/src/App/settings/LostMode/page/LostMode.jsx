import { useCallback, useEffect, useMemo, useState } from 'react';
import { listBrands } from '../../../../services/brands';
import {
    createTelegramBot,
    createLostModeBotSetting,
    createLostModeSetting,
    deleteTelegramBot,
    deleteLostModeBotSetting,
    deleteLostModeSetting,
    listTelegramBots,
    listLostModeBotSettings,
    listLostModeSettings,
    setLostModeBotSettingActive,
    updateTelegramBot,
    updateLostModeBotSetting,
    updateLostModeSetting,
} from '../../../../services/lostModes';
import PaginationFooter from '../../../components/PaginationFooter';
import ConfirmDeleteLostModeSetting from '../components/ConfirmDeleteLostModeSetting';
import LostModeSettingForm from '../components/LostModeSettingForm';
import LostModeSettingsHeader from '../components/LostModeSettingsHeader';
import LostModeSettingsTable from '../components/LostModeSettingsTable';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import { filterCurrentBrandRecords, getCurrentBrandId, isCurrentBrandRecord } from '../../../../utils/currentBrand';

const EMPTY_LOST_MODE = {
    code: '',
    orderNum: '',
    brandId: '',
    description: '',
    phoneNumber: '',
    daysBeforeDue: 3,
    daysAfterDue: 7,
    daysBeforeDayOff: 1,
    sendOnDayOffStart: true,
};
const EMPTY_BOT_SEND = { orderNum: '', lostModeSettingId: '', telegramId: '', topicId: '', sendTime: '08:00' };
const EMPTY_TELEGRAM_BOT = { orderNum: '', brandId: '', name: '', username: '', token: '', description: '' };
const DEFAULT_PAGE_SIZE = 10;

const getCodeAlertType = (code = '') => {
    const normalized = code.trim().toUpperCase();
    if (normalized.startsWith('WF_')) return 'WF';
    if (normalized.startsWith('INS_')) return 'INS';
    if (normalized.startsWith('DFF_')) return 'DFF';
    return 'LMS';
};

const LostMode = () => {
    const { activeTab, setActiveTab, visibleTabs, canPerform } = useSubpageTabs(
        '/settings/lost_mode/list',
        ['lost', 'bot', 'telegram'],
        'lost',
    );
    const canReadLostTab = visibleTabs.some((tab) => tab.id === 'lost');
    const canReadBotTab = visibleTabs.some((tab) => tab.id === 'bot');
    const canReadTelegramTab = visibleTabs.some((tab) => tab.id === 'telegram');
    const currentBrandId = getCurrentBrandId();
    const [lostModes, setLostModes] = useState([]);
    const [botSettings, setBotSettings] = useState([]);
    const [telegramBots, setTelegramBots] = useState([]);
    const [brands, setBrands] = useState([]);
    const [search, setSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_PAGE_SIZE);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState('');
    const [updatingBotStatusId, setUpdatingBotStatusId] = useState('');
    const [error, setError] = useState('');
    const [botStatusError, setBotStatusError] = useState('');
    const [message, setMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [formError, setFormError] = useState('');
    const [form, setForm] = useState(EMPTY_LOST_MODE);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        setBotStatusError('');
        try {
            const [lostModeRows, botRows, telegramBotRows, brandRows] = await Promise.all([
                listLostModeSettings(canReadLostTab, { order: 'desc' }),
                listLostModeBotSettings(canReadBotTab, { order: 'desc' }),
                listTelegramBots(canReadTelegramTab, { order: 'desc' }),
                listBrands(),
            ]);
            setLostModes(lostModeRows);
            setBotSettings(botRows);
            setTelegramBots(telegramBotRows);
            setBrands(brandRows);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Code Alert/Send settings');
        } finally {
            setLoading(false);
        }
    }, [canReadLostTab, canReadBotTab, canReadTelegramTab]);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => setCurrentPage(1), [activeTab, itemsPerPage, search]);

    const rows = activeTab === 'lost' ? lostModes : activeTab === 'bot' ? botSettings : telegramBots;
    const filteredRows = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return rows.filter((item) => {
            const values = activeTab === 'lost'
                ? [item.lostModeId, item.code, item.brandId?.name, item.description, item.phoneNumber]
                : activeTab === 'bot' ? [
                    item.botSettingId,
                    item.lostModeSettingId?.code,
                    item.botId?.name,
                    item.botId?.username,
                    item.brandId?.name || item.lostModeSettingId?.brandId?.name,
                    item.telegramId,
                    item.topicId,
                    item.sendTime,
                ] : [
                    item.telegramBotId,
                    item.name,
                    item.username,
                    item.brandId?.name,
                    item.description,
                ];
            return !query || values.some((value) => String(value ?? '').toLocaleLowerCase().includes(query));
        });
    }, [activeTab, rows, search]);

    const pageCount = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
    const pageRows = filteredRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const currentBrandModes = filterCurrentBrandRecords(lostModes, currentBrandId);
    const currentBrandBots = filterCurrentBrandRecords(telegramBots, currentBrandId);
    const currentBrands = filterCurrentBrandRecords(brands, currentBrandId);
    const getNextOrderNum = (tab, brandId) => {
        const sourceRows = tab === 'lost' ? lostModes : tab === 'bot' ? botSettings : telegramBots;
        return sourceRows
            .filter((item) => String(item.brandId?._id || item.brandId || item.lostModeSettingId?.brandId?._id || '') === String(brandId || ''))
            .reduce((highest, item) => Math.max(highest, Number(item.orderNum) || 0), 0) + 1;
    };

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const openCreate = () => {
        setEditing(null);
        const newForm = activeTab === 'lost'
            ? { ...EMPTY_LOST_MODE, brandId: currentBrandId }
            : activeTab === 'bot'
                ? EMPTY_BOT_SEND
                : { ...EMPTY_TELEGRAM_BOT, brandId: currentBrandId };
        newForm.orderNum = getNextOrderNum(activeTab, currentBrandId);
        setForm(newForm);
        setFormError('');
        setError('');
        setFormOpen(true);
    };

    const openEdit = (item) => {
        setEditing(item);
        setForm(activeTab === 'lost'
            ? {
                code: item.code || '',
                orderNum: item.orderNum || '',
                brandId: item.brandId?._id || item.brandId || '',
                description: item.description || '',
                phoneNumber: item.phoneNumber || '',
                daysBeforeDue: item.daysBeforeDue ?? 3,
                daysAfterDue: item.daysAfterDue ?? 7,
                daysBeforeDayOff: item.daysBeforeDayOff ?? 1,
                sendOnDayOffStart: item.sendOnDayOffStart !== false,
            }
            : activeTab === 'bot' ? {
                orderNum: item.orderNum || '',
                lostModeSettingId: item.lostModeSettingId?._id || '',
                botId: item.botId?._id || '',
                telegramId: item.telegramId || '',
                topicId: item.topicId || '',
                sendTime: getCodeAlertType(item.lostModeSettingId?.code || '') === 'WF'
                    ? 'Now'
                    : item.sendTime || '08:00',
            } : {
                orderNum: item.orderNum || '',
                brandId: item.brandId?._id || '',
                name: item.name || '',
                username: item.username || '',
                token: '',
                tokenConfigured: item.tokenConfigured,
                description: item.description || '',
            });
        setFormError('');
        setError('');
        setFormOpen(true);
    };

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setFormError('');
    };

    const updateFormValue = (field, value) => {
        setForm((current) => ({
            ...current,
            [field]: value,
            ...(field === 'brandId' && !editing && activeTab !== 'bot'
                ? { orderNum: getNextOrderNum(activeTab, value) }
                : {}),
        }));
        setFormError('');
    };

    const saveSetting = async (event) => {
        event.preventDefault();
        setSaving(true);
        setFormError('');
        try {
            if (activeTab === 'lost') {
                const alertType = getCodeAlertType(form.code);
                if (!form.code.trim() || !form.brandId || !form.description.trim() || (alertType === 'LMS' && !form.phoneNumber.trim())) {
                    setFormError('សូមបំពេញ Code, Brand, Description និង Phone Number សម្រាប់ LMS_។');
                    return;
                }
                if (editing) await updateLostModeSetting(editing._id, form);
                else await createLostModeSetting(form);
            } else if (activeTab === 'bot') {
                if (!form.lostModeSettingId || !form.botId || !form.telegramId.trim()) {
                    setFormError('សូមជ្រើសរើស Code Alert/Send Code, Telegram Bot និងបំពេញ Telegram ID។');
                    return;
                }
                if (editing) await updateLostModeBotSetting(editing._id, form);
                else await createLostModeBotSetting(form);
            } else {
                if (!form.brandId || !form.name.trim() || !form.username.trim() || (!editing && !form.token.trim())) {
                    setFormError('សូមបំពេញ Brand, Name, Username និង Token សម្រាប់ Bot ថ្មី។');
                    return;
                }
                if (editing) await updateTelegramBot(editing._id, form);
                else await createTelegramBot(form);
            }
            setFormOpen(false);
            setMessage(activeTab === 'lost'
                ? 'បានរក្សាទុក Code Alert/Send ដោយជោគជ័យ។'
                : activeTab === 'bot' ? 'បានរក្សាទុក Bot Send ដោយជោគជ័យ។' : 'បានរក្សាទុក Telegram Bot ដោយជោគជ័យ។');
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'មិនអាចរក្សាទុកការកំណត់បានទេ។');
        } finally {
            setSaving(false);
        }
    };

    const openDelete = (item) => setDeleteTarget({ type: activeTab, item });

    const toggleBotStatus = async (item) => {
        const nextIsActive = item.isActive === false;
        setUpdatingBotStatusId(item._id);
        setBotStatusError('');
        setMessage('');
        try {
            const updatedSetting = await setLostModeBotSettingActive(item._id, nextIsActive);
            setBotSettings((current) => current.map((setting) => (
                setting._id === updatedSetting._id ? updatedSetting : setting
            )));
            setMessage(`Bot Send ${item.botSettingId} ${nextIsActive ? 'បានបើក' : 'បានបិទ'}។`);
        } catch (requestError) {
            setBotStatusError(requestError.message || 'មិនអាចប្តូរស្ថានភាព Bot Send បានទេ។');
        } finally {
            setUpdatingBotStatusId('');
        }
    };

    const deleteSetting = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget.item._id);
        setError('');
        try {
            if (deleteTarget.type === 'lost') await deleteLostModeSetting(deleteTarget.item._id);
            else if (deleteTarget.type === 'bot') await deleteLostModeBotSetting(deleteTarget.item._id);
            else await deleteTelegramBot(deleteTarget.item._id);
            setMessage(deleteTarget.type === 'lost'
                ? `បានលុប Code Alert/Send ${deleteTarget.item.code}។`
                : deleteTarget.type === 'bot'
                    ? `បានលុប Bot Send ${deleteTarget.item.botSettingId}។`
                    : `បានលុប Telegram Bot ${deleteTarget.item.name}។`);
            setDeleteTarget(null);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចលុបការកំណត់បានទេ។');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <LostModeSettingsHeader
                    activeTab={activeTab}
                    visibleTabs={visibleTabs}
                    lostModeCount={lostModes.length}
                    botSettingCount={botSettings.length}
                    telegramBotCount={telegramBots.length}
                    search={search}
                    message={message}
                    error={formOpen ? '' : error}
                    canCreate={canPerform('create')}
                    onSearchChange={(event) => setSearch(event.target.value)}
                    onCreate={openCreate}
                    onRetry={refresh}
                    onTabChange={setActiveTab}
                />
                {botStatusError && !formOpen && (
                    <div role="alert" className="mt-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                        {botStatusError}
                    </div>
                )}
                <LostModeSettingsTable
                    activeTab={activeTab}
                    tabOrder={visibleTabs}
                    loading={loading}
                    error={error}
                    rows={pageRows}
                    deletingId={deletingId}
                    updatingBotStatusId={updatingBotStatusId}
                    canEdit={(item) => canPerform('edit') && isCurrentBrandRecord(item, currentBrandId)}
                    canDelete={(item) => canPerform('delete') && isCurrentBrandRecord(item, currentBrandId)}
                    canToggleBotStatus={(item) => isCurrentBrandRecord(item, currentBrandId)
                        && canPerform(item.isActive === false ? 'activate' : 'block')}
                    onEdit={openEdit}
                    onDelete={openDelete}
                    onToggleBotStatus={toggleBotStatus}
                />

                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label="Total:"
                    onItemsPerPageChange={setItemsPerPage}
                    onPageChange={setCurrentPage}
                    totalCount={filteredRows.length}
                />
            </div>

            {formOpen && (
                <LostModeSettingForm
                    activeTab={activeTab}
                    brands={currentBrands}
                    editing={editing}
                    canSave={canPerform(editing ? 'edit' : 'create')}
                    form={form}
                    formError={formError}
                    lostModes={currentBrandModes}
                    telegramBots={currentBrandBots}
                    saving={saving}
                    onClose={() => setFormOpen(false)}
                    onFieldChange={updateField}
                    onFormChange={updateFormValue}
                    onSubmit={saveSetting}
                />
            )}
            {deleteTarget && (
                <ConfirmDeleteLostModeSetting
                    target={deleteTarget}
                    deleting={Boolean(deletingId)}
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={deleteSetting}
                />
            )}
        </main>
    );
};

export default LostMode;

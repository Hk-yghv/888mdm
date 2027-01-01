import { FaSave, FaTimes } from 'react-icons/fa';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';

const getCodeAlertType = (code = '') => {
    const normalized = code.trim().toUpperCase();
    if (normalized.startsWith('WF_')) return 'WF';
    if (normalized.startsWith('INS_')) return 'INS';
    if (normalized.startsWith('DFF_')) return 'DFF';
    return 'LMS';
};

const getInstallmentAlertPhase = (code = '') => {
    const normalized = code.trim().toUpperCase();
    const singleDayBefore = normalized.match(/^INS_BEFORE_DUE_(\d+)$/);
    if (singleDayBefore && Number(singleDayBefore[1]) <= 365) return `before-${Number(singleDayBefore[1])}`;
    if (singleDayBefore) return 'invalid-before';
    if (normalized === 'INS_DUE') return 'due';
    if (normalized.startsWith('INS_AFTER_')) return 'after';
    if (normalized.startsWith('INS_BEFORE_')) return 'before';
    return 'both';
};

const CodeAlertScheduleFields = ({ code, form, onFieldChange, onFormChange }) => {
    const alertType = getCodeAlertType(code);
    if (alertType === 'INS') {
        const phase = getInstallmentAlertPhase(code);
        return (
            <div className="grid grid-cols-1 gap-4 rounded border border-blue-100 bg-blue-50 p-4 sm:col-span-2 sm:grid-cols-2">
                <p className="text-sm font-semibold text-blue-900 sm:col-span-2">Installment alert schedule</p>
                {phase === 'before' ? (
                    <p className="text-xs text-gray-600 sm:col-span-2">At the selected Bot Send time (Cambodia), sends once 3 days before, once 1 day before, and once on the due date. It does not send on other dates.</p>
                ) : phase.startsWith('before-') ? (
                    <p className="text-xs text-gray-600 sm:col-span-2">At the selected Bot Send time (Cambodia), sends once when {phase.slice('before-'.length)} {Number(phase.slice('before-'.length)) === 1 ? 'day' : 'days'} remain until the due date, and does not send on other dates.</p>
                ) : phase === 'invalid-before' ? (
                    <p className="text-xs text-red-700 sm:col-span-2">The day number in INS_BEFORE_DUE_... must be between 0 and 365.</p>
                ) : phase === 'due' ? (
                    <p className="text-xs text-gray-600 sm:col-span-2">At the selected Bot Send time (Cambodia), sends once on the due date only.</p>
                ) : phase === 'after' ? (
                    <p className="text-xs text-gray-600 sm:col-span-2">At the selected Bot Send time (Cambodia), sends every day starting the day after the due date. It does not send on or before the due date.</p>
                ) : phase === 'both' ? (
                    <>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Days before due date</label>
                            <input type="number" min="0" max="365" value={form.daysBeforeDue ?? 3} onChange={onFieldChange('daysBeforeDue')} className="w-full rounded-[5px] border border-gray-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Days after due date</label>
                            <input type="number" min="0" max="365" value={form.daysAfterDue ?? 7} onChange={onFieldChange('daysAfterDue')} className="w-full rounded-[5px] border border-gray-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <p className="text-xs text-gray-600 sm:col-span-2">At the selected Bot Send time (Cambodia), sends daily throughout the configured date range, inclusive. All installment alerts stop once Principal and Interest are fully paid.</p>
                    </>
                ) : null}
                {phase !== 'both' && (
                    <p className="text-xs text-gray-600 sm:col-span-2">All installment alerts stop once Principal and Interest are fully paid.</p>
                )}
            </div>
        );
    }

    if (alertType === 'DFF') {
        return (
            <div className="grid grid-cols-1 gap-4 rounded border border-amber-100 bg-amber-50 p-4 sm:col-span-2 sm:grid-cols-2">
                <p className="text-sm font-semibold text-amber-900 sm:col-span-2">Day Off alert schedule</p>
                <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Days before Day Off starts</label>
                    <input type="number" min="0" max="365" value={form.daysBeforeDayOff ?? 1} onChange={onFieldChange('daysBeforeDayOff')} className="w-full rounded-[5px] border border-gray-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                </div>
                <label className="flex items-center gap-2 self-end pb-2 text-xs font-medium text-gray-700">
                    <input type="checkbox" checked={form.sendOnDayOffStart !== false} onChange={(event) => onFormChange('sendOnDayOffStart', event.target.checked)} />
                    Send on the Day Off start date
                </label>
                <p className="text-xs text-gray-600 sm:col-span-2">At the selected Bot Send time (Cambodia), sends only on the selected lead day (when greater than 0) and, if checked, on the Day Off start date. No alert is sent on other dates. Multi-day Day Off alerts use the start date.</p>
            </div>
        );
    }

    if (alertType === 'WF') {
        return (
            <div className="rounded border border-indigo-100 bg-indigo-50 p-4 sm:col-span-2">
                <p className="text-sm font-semibold text-indigo-900">Contract workflow alert</p>
                <p className="mt-1 text-xs text-gray-600">This alert is sent immediately after its matching stage succeeds. Use one of: WF_APPLICANT_SUBMITTED, WF_CEO_APPROVED, WF_DEVICE_ENROLLED, WF_ACCOUNTING_DISBURSED, WF_PAYMENT_SCHEDULE_SET.</p>
            </div>
        );
    }

    return (
        <p className="rounded border border-emerald-100 bg-emerald-50 p-3 text-xs text-emerald-800 sm:col-span-2">
            LostMode alerts are queued after confirmation and sent at the selected Bot Send time (Cambodia), defaulting to 08:00.
        </p>
    );
};

const LostModeSettingForm = ({
    activeTab,
    brands,
    editing,
    form,
    formError,
    lostModes,
    saving,
    canSave,
    telegramBots,
    onClose,
    onFieldChange,
    onFormChange,
    onSubmit,
}) => {
    const selectedCode = lostModes.find((item) => item._id === form.lostModeSettingId);
    const selectedBrandId = String(selectedCode?.brandId?._id || selectedCode?.brandId || '');
    const availableTelegramBots = telegramBots.filter((bot) => (
        String(bot.brandId?._id || bot.brandId || '') === selectedBrandId
    ));
    const selectedAlertType = getCodeAlertType(selectedCode?.code || '');
    const isLmsCode = selectedAlertType === 'LMS';
    const isWorkflowCode = selectedAlertType === 'WF';
    const isSendNow = isWorkflowCode || (isLmsCode && form.sendTime === 'Now');

    return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4">
        <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[5px] bg-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                <h2 className="text-lg font-bold text-gray-800">{editing ? 'Edit' : 'Create'} {activeTab === 'lost' ? 'Code Alert/Send' : activeTab === 'bot' ? 'Bot Send' : 'Telegram Bot'}</h2>
                <button type="button" onClick={onClose} disabled={saving} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close"><FaTimes /></button>
            </header>
            <form onSubmit={onSubmit} className="min-h-0 overflow-y-auto p-5">
                {formError && <p className="mb-4 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{formError}</p>}
                {activeTab === 'lost' ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID</label>
                            <input value={editing?.lostModeId || 'បង្កើតដោយស្វ័យប្រវត្តិ'} readOnly className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</label>
                            <input type="number" min="1" step="1" value={form.orderNum ?? ''} onChange={onFieldChange('orderNum')} readOnly={!editing} required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Code <span className="text-red-500">*</span></label>
                            <input value={form.code} onChange={onFieldChange('code')} maxLength="50" required placeholder="LMS_..., INS_..., DFF_..., WF_..." className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                            {getCodeAlertType(form.code) === 'INS' && <p className="mt-1 text-xs text-gray-500">Use INS_BEFORE_DUE_3 for 3 days before, INS_BEFORE_DUE_1 for 1 day before, INS_DUE for the due date, and INS_AFTER_DUE for daily overdue alerts. INS_BEFORE_DUE_N supports one alert N days before (0–365). Other INS_... codes use a custom daily date range. Disable the old combined INS_BEFORE_... Bot Send to avoid duplicate alerts.</p>}
                            {getCodeAlertType(form.code) === 'WF' && <p className="mt-1 text-xs text-gray-500">Use exactly one of the five workflow codes shown below. The alert is sent immediately after that contract stage succeeds.</p>}
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Brand <span className="text-red-500">*</span></label>
                            <CustomSelect value={form.brandId} onChange={(value) => onFormChange('brandId', value)} options={brands.map((brand) => ({ value: brand._id, label: brand.name }))} placeholder="-- Select Brand --" disabled={!brands.length} />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Description <span className="text-red-500">*</span></label>
                            <textarea value={form.description} onChange={onFieldChange('description')} maxLength="1000" rows="4" required placeholder="Use the alert placeholders shown below" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                            <p className="mt-1 text-xs text-gray-500">Available placeholders: {'{name_km}'}, {'{name_en}'}, {'{customer_id}'}, {'{contract}'}, {'{brand}'}, {'{model}'}, {'{serial}'}, {'{due_date}'}, {'{installment_no}'}, {'{amount_due}'}, {'{days_until_due}'}, {'{days_overdue}'}, {'{member_name}'}, {'{dayoff_id}'}, {'{dayoff_from}'}, {'{dayoff_to}'}, {'{reason}'}, {'{phone}'}, {'{performed_by}'}, {'{lost_mode_date}'}, {'{workflow_event}'}.</p>
                        </div>
                        <CodeAlertScheduleFields code={form.code} form={form} onFieldChange={onFieldChange} onFormChange={onFormChange} />
                        {getCodeAlertType(form.code) === 'LMS' && <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Phone Number <span className="text-red-500">*</span></label>
                            <input value={form.phoneNumber} onChange={onFieldChange('phoneNumber')} maxLength="50" required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>}
                    </div>
                ) : activeTab === 'bot' ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID</label>
                            <input value={editing?.botSettingId || 'បង្កើតដោយស្វ័យប្រវត្តិ'} readOnly className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</label>
                            <input type="number" min="1" step="1" value={form.orderNum ?? ''} onChange={onFieldChange('orderNum')} readOnly={!editing} required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Telegram ID <span className="text-red-500">*</span></label>
                            <input value={form.telegramId} onChange={onFieldChange('telegramId')} maxLength="64" required placeholder="-1001234567890" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Topic ID <span className="font-normal text-gray-500">(optional)</span></label>
                            <input value={form.topicId || ''} onChange={onFieldChange('topicId')} inputMode="numeric" maxLength="20" placeholder="Leave empty if this group has no topic" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <div>
                            {isWorkflowCode ? (
                                <p className="pt-6 text-xs text-emerald-700">Workflow alert will send immediately after its matching contract stage succeeds.</p>
                            ) : isLmsCode && (
                                <>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Send option</label>
                                    <select
                                        value={isSendNow ? 'Now' : 'scheduled'}
                                        onChange={(event) => onFormChange('sendTime', event.target.value === 'Now' ? 'Now' : '08:00')}
                                        className="mb-2 w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                                    >
                                        <option value="scheduled">At selected Cambodia time</option>
                                        <option value="Now">Now — immediately when confirmed</option>
                                    </select>
                                </>
                            )}
                            {!isSendNow && (
                                <>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Send time (Cambodia)</label>
                                    <input type="time" value={form.sendTime || '08:00'} onChange={onFieldChange('sendTime')} required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                                </>
                            )}
                            {isSendNow && !isWorkflowCode && <p className="text-xs text-emerald-700">LMS_ alert will send immediately after Lost Mode is confirmed.</p>}
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Code Alert/Send Code <span className="text-red-500">*</span></label>
                            <CustomSelect
                                value={form.lostModeSettingId}
                                onChange={(value) => {
                                    onFormChange('lostModeSettingId', value);
                                    onFormChange('botId', '');
                                    const nextCode = lostModes.find((item) => item._id === value)?.code || '';
                                    const nextAlertType = getCodeAlertType(nextCode);
                                    if (nextAlertType === 'WF') {
                                        onFormChange('sendTime', 'Now');
                                    } else if (form.sendTime === 'Now' && nextAlertType !== 'LMS') {
                                        onFormChange('sendTime', '08:00');
                                    }
                                }}
                                options={lostModes.map((item) => ({
                                    value: item._id,
                                    label: `${item.code} — ${item.brandId?.name || 'Unknown Brand'}`,
                                }))}
                                placeholder="-- Select Code Alert/Send Code --"
                                disabled={!lostModes.length}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Telegram Bot <span className="text-red-500">*</span></label>
                            <CustomSelect
                                value={form.botId}
                                onChange={(value) => onFormChange('botId', value)}
                                options={availableTelegramBots.map((bot) => ({
                                    value: bot._id,
                                    label: `${bot.name} — ${bot.username}`,
                                }))}
                                placeholder={selectedCode ? '-- Select Bot for this Brand --' : '-- Select Code Alert/Send first --'}
                                disabled={!selectedBrandId || !availableTelegramBots.length}
                            />
                        </div>
                        <p className="text-xs text-gray-500 sm:col-span-2">The selected Bot must belong to the Code Alert/Send Brand. The message template is taken from its Description. WF_ alerts send immediately after the matching contract stage; LMS_ alerts can send immediately when confirmed or at the selected Cambodia time; INS_ and DFF_ alerts use their selected daily time. Topic ID is optional.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID</label>
                            <input value={editing?.telegramBotId || 'បង្កើតដោយស្វ័យប្រវត្តិ'} readOnly className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</label>
                            <input type="number" min="1" step="1" value={form.orderNum ?? ''} onChange={onFieldChange('orderNum')} readOnly={!editing} required className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Brand <span className="text-red-500">*</span></label>
                            <CustomSelect value={form.brandId} onChange={(value) => onFormChange('brandId', value)} options={brands.map((brand) => ({ value: brand._id, label: brand.name }))} placeholder="-- Select Brand --" disabled={!brands.length} />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Name <span className="text-red-500">*</span></label>
                            <input value={form.name} onChange={onFieldChange('name')} maxLength="120" required placeholder="Bot display name" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Username <span className="text-red-500">*</span></label>
                            <input value={form.username} onChange={onFieldChange('username')} maxLength="120" required placeholder="@YourBot" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Token <span className="text-red-500">{editing ? '' : '*'}</span></label>
                            <input type="password" value={form.token || ''} onChange={onFieldChange('token')} maxLength="256" required={!editing} autoComplete="new-password" placeholder={editing ? 'Leave blank to keep current token' : 'Enter Telegram Bot API token'} className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                            <p className="mt-1 text-xs text-gray-500">{editing?.tokenConfigured ? 'A token is saved. Enter a new token only to replace it.' : 'The token is encrypted before it is stored and is never returned to the browser.'}</p>
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-xs font-semibold text-gray-700">Description</label>
                            <textarea value={form.description} onChange={onFieldChange('description')} maxLength="1000" rows="3" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                        </div>
                    </div>
                )}
                <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 pt-4">
                    <button type="button" onClick={onClose} disabled={saving} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                    {canSave && <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><FaSave /> {saving ? 'Saving…' : 'Save'}</button>}
                </div>
            </form>
        </div>
    </div>
    );
};

export default LostModeSettingForm;

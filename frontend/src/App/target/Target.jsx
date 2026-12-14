import { useCallback, useEffect, useState } from 'react';
import { FaBullseye, FaPen, FaPlus, FaTrash } from 'react-icons/fa';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import {
  createTarget,
  deleteTarget as deleteTargetRequest,
  endTarget,
  listTargets,
  updateTarget,
} from '../../services/targets';

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const METRIC_OPTIONS = [
  { value: 'money', label: 'Amount of money (USD)' },
  { value: 'device', label: 'Device count' },
  { value: 'customer', label: 'Customer count' },
];
const PERIOD_OPTIONS = [
  { value: 'day', label: '1 day' },
  { value: 'month', label: '1 month' },
  { value: 'year', label: '1 year' },
];
const METRIC_LABELS = Object.fromEntries(METRIC_OPTIONS.map(({ value, label }) => [value, label]));
const PERIOD_LABELS = Object.fromEntries(PERIOD_OPTIONS.map(({ value, label }) => [value, label]));

function todayAsDateInput() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function emptyTargetForm() {
  return {
    name: '',
    startDate: todayAsDateInput(),
    metric: 'money',
    goal: '',
    period: 'day',
    expiredDate: '',
  };
}

function formatDate(value) {
  if (!value) return '—';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : String(value);
}

function formatMetricValue(metric, value) {
  const number = Number(value) || 0;
  return metric === 'money'
    ? `$ ${number.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : number.toLocaleString('en-US');
}

function SummaryCard({ label, value }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{Number(value) || 0}</p>
    </article>
  );
}

export default function Target() {
  const canPerform = usePageActionPermissions(Route.target);
  const [targetData, setTargetData] = useState({ targets: [], completedPeriods: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editingTarget, setEditingTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState(emptyTargetForm);
  const [targetToEnd, setTargetToEnd] = useState(null);
  const [expiredDate, setExpiredDate] = useState('');
  const [activeTab, setActiveTab] = useState('targets');
  const [saving, setSaving] = useState(false);
  const [savingEnd, setSavingEnd] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const today = todayAsDateInput();

  const loadTargets = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const data = await listTargets({ signal });
      setTargetData(data);
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setError(requestError.message || 'Could not load Targets');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadTargets(controller.signal);
    return () => controller.abort();
  }, [loadTargets]);

  const handleCreate = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await createTarget({ ...form, goal: Number(form.goal) });
      setCreating(false);
      setForm(emptyTargetForm());
      setMessage('Target created successfully.');
      await loadTargets();
    } catch (requestError) {
      setError(requestError.message || 'Could not create this Target');
    } finally {
      setSaving(false);
    }
  };

  const openEditTarget = (target) => {
    setError('');
    setMessage('');
    setCreating(false);
    setEditingTarget(target);
    setForm({
      name: target.name || '',
      startDate: target.startDate,
      metric: target.metric,
      goal: String(target.goal),
      period: target.period,
      expiredDate: target.expiredDate || '',
    });
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    if (!editingTarget || saving) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await updateTarget(editingTarget._id, { ...form, goal: Number(form.goal) });
      setEditingTarget(null);
      setForm(emptyTargetForm());
      setMessage('Target updated successfully.');
      await loadTargets();
    } catch (requestError) {
      setError(requestError.message || 'Could not update this Target');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteTarget = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError('');
    setMessage('');
    try {
      await deleteTargetRequest(deleteTarget._id);
      setMessage('Target deleted successfully.');
      setDeleteTarget(null);
      await loadTargets();
    } catch (requestError) {
      setError(requestError.message || 'Could not delete this Target');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const openEndTarget = (target) => {
    setError('');
    setMessage('');
    setTargetToEnd(target);
    setExpiredDate(todayAsDateInput() < target.startDate ? target.startDate : todayAsDateInput());
  };

  const handleEndTarget = async (event) => {
    event.preventDefault();
    if (!targetToEnd || savingEnd) return;
    setSavingEnd(true);
    setError('');
    setMessage('');
    try {
      await endTarget(targetToEnd._id, expiredDate);
      setTargetToEnd(null);
      setMessage('Target ended successfully.');
      await loadTargets();
    } catch (requestError) {
      setError(requestError.message || 'Could not end this Target');
    } finally {
      setSavingEnd(false);
    }
  };

  if (!canPerform('read')) {
    return (
      <main className="min-w-0 flex-1 p-6">
        <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-900" role="alert">
          You do not have permission to view Targets.
        </p>
      </main>
    );
  }

  return (
    <main className="min-w-0 flex-1 space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-blue-800">
            <FaBullseye />
            <p className="text-sm font-semibold uppercase tracking-wider">Performance</p>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Target</h1>
          <p className="mt-1 text-sm text-slate-500">Manage Brand-wide targets and review completed periods.</p>
        </div>
        {canPerform('create') && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setMessage('');
              setEditingTarget(null);
              setForm(emptyTargetForm());
              setCreating((value) => !value);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <FaPlus /> Create Target
          </button>
        )}
      </header>

      {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      {message && <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</p>}

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Target summary">
        <SummaryCard label="Total Targets" value={targetData.summary.totalTargets} />
        <SummaryCard label="Ended Targets" value={targetData.summary.endedTargets} />
        <SummaryCard label="Completed periods" value={targetData.summary.completedPeriods} />
      </section>

      {(creating || editingTarget) && (
        <form onSubmit={editingTarget ? handleUpdate : handleCreate} className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm md:p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-900">{editingTarget ? 'Edit Target' : 'Create Target'}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            <label className="text-sm font-medium text-slate-700">
              Target name
              <input
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Enter Target name"
                className={INPUT_CLASS}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Start Target
              <CustomDatePicker
                value={form.startDate}
                onChange={(value) => setForm((current) => ({ ...current, startDate: value }))}
                valueFormat="iso"
                ariaLabel="Target start date"
                className="mt-1"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Target type
              <CustomSelect
                value={form.metric}
                onChange={(value) => setForm((current) => ({ ...current, metric: value }))}
                options={METRIC_OPTIONS}
                ariaLabel="Target type"
                ariaRequired
                className="mt-1"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Goal {form.metric === 'money' ? '(USD)' : '(count)'}
              <input
                type="number"
                min={form.metric === 'money' ? '0.01' : '1'}
                step={form.metric === 'money' ? '0.01' : '1'}
                required
                value={form.goal}
                onChange={(event) => setForm((current) => ({ ...current, goal: event.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Target period
              <CustomSelect
                value={form.period}
                onChange={(value) => setForm((current) => ({ ...current, period: value }))}
                options={PERIOD_OPTIONS}
                ariaLabel="Target period"
                ariaRequired
                className="mt-1"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Expired date (optional)
              <CustomDatePicker
                value={form.expiredDate}
                onChange={(value) => setForm((current) => ({ ...current, expiredDate: value }))}
                valueFormat="iso"
                minDate={form.startDate}
                ariaLabel="Optional Target expired date"
                className="mt-1"
              />
              {form.expiredDate && (
                <button
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, expiredDate: '' }))}
                  className="mt-1 text-xs font-medium text-blue-700 hover:underline"
                >
                  Clear expired date
                </button>
              )}
            </label>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            Money uses disbursed amount; Device counts contracts in active stages; Customer counts unique Customer IDs. Results are grouped by Cambodia calendar day, month, or year using contract creation date.
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Leave the expired date empty for this Target to continue indefinitely.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingTarget(null);
                setForm(emptyTargetForm());
              }}
              disabled={saving}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-md bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
              {saving ? 'Saving…' : editingTarget ? 'Save Changes' : 'Save Target'}
            </button>
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <nav className="flex border-b border-slate-200" role="tablist" aria-label="Target pages">
          {[
            { id: 'targets', label: 'Targets' },
            { id: 'completed', label: 'Completed Target Periods' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-3 text-sm font-semibold ${activeTab === tab.id ? 'border-blue-900 text-blue-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === 'targets' ? (
          <div className="overflow-x-auto">
            <table className="min-w-[900px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Target name</th>
                  <th className="px-4 py-3">Start Target</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Goal</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Period progress</th>
                  <th className="px-4 py-3">Completed periods</th>
                  <th className="px-4 py-3">Expiration status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-500">Loading Targets…</td></tr>
                ) : targetData.targets.length ? targetData.targets.map((target) => (
                  <tr key={target._id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{target.name || '—'}</td>
                    <td className="px-4 py-3">{formatDate(target.startDate)}</td>
                    <td className="px-4 py-3">{METRIC_LABELS[target.metric] || target.metric}</td>
                    <td className="px-4 py-3 font-semibold">{formatMetricValue(target.metric, target.goal)}</td>
                    <td className="px-4 py-3">{PERIOD_LABELS[target.period] || target.period}</td>
                    <td className="px-4 py-3">{formatMetricValue(target.metric, target.currentProgress)} / {formatMetricValue(target.metric, target.goal)}</td>
                    <td className="px-4 py-3">{target.completedPeriods}</td>
                    <td className="px-4 py-3">
                      {target.expiredDate
                        ? target.expiredDate < today ? `Ended ${formatDate(target.expiredDate)}` : `Expires ${formatDate(target.expiredDate)}`
                        : 'Active — no end date'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {canPerform('edit') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditTarget(target)}
                              aria-label={`Edit Target starting ${formatDate(target.startDate)}`}
                              className="inline-flex items-center gap-1 rounded border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                            >
                              <FaPen /> Edit
                            </button>
                            {!target.expiredDate && (
                              <button
                                type="button"
                                onClick={() => openEndTarget(target)}
                                className="rounded border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                              >
                                Set Expiration
                              </button>
                            )}
                          </>
                        )}
                        {canPerform('delete') && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(target)}
                            aria-label={`Delete Target starting ${formatDate(target.startDate)}`}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <FaTrash /> Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-500">No Targets have been created for this Brand.</td></tr>
                )}
              </tbody>
              {!loading && targetData.targets.length > 0 && (
                <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-700">
                  <tr>
                    <td colSpan={6} className="px-4 py-3">Total Targets: {targetData.summary.totalTargets}</td>
                    <td className="px-4 py-3">Periods reached: {targetData.summary.completedPeriods}</td>
                    <td colSpan={2} className="px-4 py-3 text-right">Ended: {targetData.summary.endedTargets}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[700px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Completed date / period</th>
                  <th className="px-4 py-3">Target name</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Goal</th>
                  <th className="px-4 py-3">Achieved</th>
                  <th className="px-4 py-3">Period type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Loading completed periods…</td></tr>
                ) : targetData.completedPeriods.length ? targetData.completedPeriods.map((period) => (
                  <tr key={`${period.targetId}-${period.period}`}>
                    <td className="px-4 py-3">{period.period}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{period.targetName || '—'}</td>
                    <td className="px-4 py-3">{METRIC_LABELS[period.metric] || period.metric}</td>
                    <td className="px-4 py-3">{formatMetricValue(period.metric, period.targetGoal)}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">{formatMetricValue(period.metric, period.actual)}</td>
                    <td className="px-4 py-3">{PERIOD_LABELS[period.periodType] || period.periodType}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No completed Target periods yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-target-title">
          <section className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
            <h2 id="delete-target-title" className="text-lg font-bold text-slate-900">Delete Target</h2>
            <p className="mt-2 text-sm text-slate-600">
              Delete this {METRIC_LABELS[deleteTarget.metric] || deleteTarget.metric} Target? Its progress and completed-period history will also be removed. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                Cancel
              </button>
              <button type="button" onClick={confirmDeleteTarget} disabled={deleting} className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">
                {deleting ? 'Deleting…' : 'Delete Target'}
              </button>
            </div>
          </section>
        </div>
      )}

      {targetToEnd && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="end-target-title">
          <form onSubmit={handleEndTarget} className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
            <h2 id="end-target-title" className="text-lg font-bold text-slate-900">End Target</h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose the last date included in this Target.
            </p>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              Expired date
              <CustomDatePicker
                value={expiredDate}
                onChange={setExpiredDate}
                valueFormat="iso"
                minDate={targetToEnd.startDate}
                ariaLabel="Target expired date"
                className="mt-1"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setTargetToEnd(null)} disabled={savingEnd} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={savingEnd || !expiredDate} className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">
                {savingEnd ? 'Saving…' : 'Confirm End'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

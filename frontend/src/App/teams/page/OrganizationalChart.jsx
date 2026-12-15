import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaLayerGroup, FaPlus, FaPrint, FaSearch, FaSitemap, FaTimes, FaUsers } from 'react-icons/fa';
import { listTeamMembers } from '../../../services/teamMembers';
import {
    createTeamOrganization,
    deleteTeamOrganization,
    listTeamOrganizations,
    updateTeamOrganization,
} from '../../../services/teamOrganizations';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';
import ConfirmDeleteOrganization from '../components/ConfirmDeleteOrganization';
import OrganizationalChartCanvas from '../components/OrganizationalChartCanvas';
import OrganizationalChartForm from '../components/OrganizationalChartForm';
import { getOrganizationChartStats } from '../teamOrganizationChart';
import '../organizationalChart.css';

const EMPTY_FORM = {
    teamMemberId: '',
    position: '',
    parentId: '',
    imageData: '',
};

const printOrganizationalChart = () => {
    const chart = document.querySelector('.org-chart-print-area');
    if (!chart) return false;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return false;

    const chartClone = chart.cloneNode(true);
    chartClone.removeAttribute('style');
    chartClone.querySelectorAll('.org-chart-screen-only').forEach((element) => element.remove());
    chartClone.querySelectorAll('.is-collapsed').forEach((element) => element.classList.remove('is-collapsed'));
    chartClone.querySelectorAll('.is-matched, .is-dimmed').forEach((element) => {
        element.classList.remove('is-matched', 'is-dimmed');
    });

    const stylesheetLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .map((link) => link.href)
        .map((href) => `<link rel="stylesheet" href="${href}">`)
        .join('');
    const inlineStyles = Array.from(document.querySelectorAll('style'))
        .map((style) => style.textContent)
        .join('\n');

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
<html>
<head>
    <meta charset="utf-8">
    <title>Organizational Chart</title>
    ${stylesheetLinks}
    <style>${inlineStyles}</style>
    <style>
        @page { size: 297mm 210mm !important; margin: 0 !important; }
        html, body { width: 297mm; height: 210mm; margin: 0; padding: 0; background: #fff; }
        body { overflow: hidden; }
        .org-chart-print-area {
            position: fixed !important;
            top: 0 !important;
            left: 50% !important;
            width: 297mm !important;
            height: 210mm !important;
            min-width: 0 !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 10mm !important;
            border: 0 !important;
            border-radius: 0 !important;
            background: #fff !important;
            transform: translateX(-50%) !important;
            box-shadow: none !important;
            overflow: hidden !important;
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
        }
        .org-chart-page-title {
            margin-bottom: 5mm !important;
            padding-bottom: 3mm !important;
        }
        .org-chart-canvas {
            display: flex !important;
            justify-content: center !important;
            overflow: visible !important;
            transform: scale(var(--org-chart-print-scale, 1)) !important;
            transform-origin: top center !important;
        }
        .org-chart-member:hover {
            transform: none !important;
        }
        .org-chart-member {
            animation: none !important;
            box-shadow: none !important;
        }
        .org-chart-screen-only { display: none !important; }
    </style>
</head>
<body>${chartClone.outerHTML}</body>
</html>`);
    printWindow.addEventListener('load', () => {
        const printArea = printWindow.document.querySelector('.org-chart-print-area');
        const titleEl = printArea?.querySelector('.org-chart-page-title');
        const tree = printArea?.querySelector('.org-tree-roots');
        if (printArea && tree) {
            const titleHeight = titleEl ? titleEl.getBoundingClientRect().height + 16 : 64;
            const availableWidth = Math.max(1, printArea.clientWidth - 48);
            const availableHeight = Math.max(1, printArea.clientHeight - titleHeight - 40);
            const scale = Math.min(
                1,
                availableWidth / Math.max(1, tree.scrollWidth),
                availableHeight / Math.max(1, tree.scrollHeight),
            );
            printWindow.document.documentElement.style.setProperty('--org-chart-print-scale', String(scale));
        }
        printWindow.requestAnimationFrame(() => {
            printWindow.focus();
            printWindow.print();
        });
    }, { once: true });
    printWindow.document.close();
    return true;
};

const OrganizationalChart = () => {
    const canPerform = usePageActionPermissions('/team/organizational-chart/list');
    const [organizations, setOrganizations] = useState([]);
    const [members, setMembers] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const [formError, setFormError] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [organizationRows, memberRows] = await Promise.all([
                listTeamOrganizations(),
                listTeamMembers(),
            ]);
            setOrganizations(organizationRows);
            setMembers(memberRows);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Organizational Chart');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    const memberById = useMemo(
        () => new Map(members.map((member) => [String(member._id), member])),
        [members],
    );

    const stats = useMemo(() => getOrganizationChartStats(organizations), [organizations]);

    const openCreate = (parentId = '') => {
        setEditing(null);
        setForm({ ...EMPTY_FORM, parentId: parentId ? String(parentId) : '' });
        setFormError('');
        setFormOpen(true);
    };

    const openEdit = (organization) => {
        setEditing(organization);
        setForm({
            teamMemberId: String(organization.teamMemberId?._id || organization.teamMemberId || ''),
            position: organization.position || '',
            parentId: String(organization.parentId || ''),
            imageData: organization.imageData || '',
        });
        setFormError('');
        setFormOpen(true);
    };

    const saveOrganization = async (event) => {
        event.preventDefault();
        const values = {
            teamMemberId: form.teamMemberId,
            position: form.position.trim(),
            parentId: form.parentId || null,
            imageData: form.imageData,
        };
        if (!values.teamMemberId || !values.position) {
            setFormError('Please select a Team Member and enter a Position / Role.');
            return;
        }

        setSaving(true);
        setFormError('');
        try {
            if (editing) await updateTeamOrganization(editing._id, values);
            else await createTeamOrganization(values);
            setFormOpen(false);
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not save Organizational Chart role.');
        } finally {
            setSaving(false);
        }
    };

    const deleteOrganization = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        setError('');
        try {
            await deleteTeamOrganization(deleteTarget._id);
            setDeleteTarget(null);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete Organizational Chart role.');
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    };

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setFormError('');
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-2xl font-bold leading-tight text-slate-900">Organizational Chart</h1>
                        {!loading && (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-blue-800">
                                    <FaUsers className="text-[11px]" /> {stats.totalMembers} Members
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-slate-700">
                                    <FaSitemap className="text-[11px] text-slate-500" /> {stats.roleCount} Roles
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-slate-700">
                                    <FaLayerGroup className="text-[11px] text-slate-500" /> {stats.maxDepth} Levels
                                </span>
                            </div>
                        )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                        Interactive hierarchy tree with A4 landscape print preview · Drag to pan, Ctrl+Scroll to zoom
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs focus-within:border-blue-500 sm:w-56">
                        <FaSearch className="shrink-0 text-xs text-slate-400" />
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search name or role..."
                            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 outline-none placeholder:text-slate-400"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="text-slate-400 hover:text-slate-600"
                                aria-label="Clear search"
                            >
                                <FaTimes className="text-[11px]" />
                            </button>
                        )}
                    </label>
                    {canPerform('print') && (
                        <button
                            type="button"
                            onClick={() => {
                                if (!printOrganizationalChart()) {
                                    setError('Please allow pop-ups to print the Organizational Chart.');
                                }
                            }}
                            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100"
                        >
                            <FaPrint /> Print A4
                        </button>
                    )}
                    {canPerform('create') && (
                        <button
                            type="button"
                            onClick={() => openCreate()}
                            className="flex items-center gap-2 rounded-lg bg-blue-950 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-blue-800"
                        >
                            <FaPlus /> Create Role
                        </button>
                    )}
                </div>
            </header>

            {error && (
                <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                    {error}
                </p>
            )}

            <div className="mt-4 flex min-h-0 flex-1 flex-col">
                {loading
                    ? (
                        <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
                            Loading Organizational Chart…
                        </div>
                    )
                    : (
                        <OrganizationalChartCanvas
                            rows={organizations}
                            searchQuery={search}
                            canCreate={canPerform('create')}
                            canEdit={canPerform('edit')}
                            canDelete={canPerform('delete')}
                            onCreateUnder={(parentOrg) => openCreate(parentOrg?._id)}
                            onEdit={openEdit}
                            onDelete={setDeleteTarget}
                        />
                    )}
            </div>

            {formOpen && (
                <OrganizationalChartForm
                    members={members}
                    organizations={organizations}
                    editing={editing}
                    form={form}
                    formError={formError}
                    saving={saving}
                    canSave={canPerform(editing ? 'edit' : 'create')}
                    onClose={() => setFormOpen(false)}
                    onMemberChange={(teamMemberId) => {
                        const member = memberById.get(String(teamMemberId));
                        setForm((current) => ({
                            ...current,
                            teamMemberId,
                            position: current.position || member?.position || '',
                        }));
                        setFormError('');
                    }}
                    onParentChange={(parentId) => {
                        setForm((current) => ({ ...current, parentId }));
                        setFormError('');
                    }}
                    onFieldChange={updateField}
                    onImageChange={(imageData, imageError) => {
                        setForm((current) => ({ ...current, imageData }));
                        setFormError(imageError);
                    }}
                    onSubmit={saveOrganization}
                />
            )}
            {deleteTarget && (
                <ConfirmDeleteOrganization
                    organization={deleteTarget}
                    deleting={deleting}
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={deleteOrganization}
                />
            )}
        </main>
    );
};

export default OrganizationalChart;

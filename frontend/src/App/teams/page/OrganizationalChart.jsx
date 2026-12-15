import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaPlus, FaPrint } from 'react-icons/fa';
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
    chartClone.querySelectorAll('.org-chart-screen-only').forEach((element) => element.remove());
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
        @page { size: A4 landscape !important; margin: 0 !important; }
        html, body { width: 297mm; height: 210mm; margin: 0; padding: 0; background: #fff; }
        body { overflow: hidden; }
        .org-chart-print-area {
            position: fixed !important;
            top: 0 !important;
            left: 50% !important;
            width: 297mm !important;
            height: 210mm !important;
            margin: 0 !important;
            padding: 10mm !important;
            transform: translateX(-50%) !important;
            box-shadow: none !important;
            overflow: hidden !important;
        }
        .org-chart-canvas {
            display: flex !important;
            justify-content: center !important;
            overflow: visible !important;
        }
        .org-chart-screen-only { display: none !important; }
    </style>
</head>
<body>${chartClone.outerHTML}</body>
</html>`);
    printWindow.addEventListener('load', () => {
        printWindow.focus();
        printWindow.print();
    }, { once: true });
    printWindow.document.close();
    return true;
};

const OrganizationalChart = () => {
    const canPerform = usePageActionPermissions('/team/organizational-chart/list');
    const [organizations, setOrganizations] = useState([]);
    const [members, setMembers] = useState([]);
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

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_FORM);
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
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Organizational Chart</h1>
                    <p className="mt-1 text-xs text-gray-500">A4 landscape preview and print</p>
                </div>
                <div className="flex gap-2">
                    {canPerform('print') && (
                        <button type="button" onClick={() => {
                            if (!printOrganizationalChart()) {
                                setError('Please allow pop-ups to print the Organizational Chart.');
                            }
                        }} className="flex items-center gap-2 rounded-[5px] border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100">
                            <FaPrint /> Print A4
                        </button>
                    )}
                    {canPerform('create') && (
                        <button type="button" onClick={openCreate} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                            <FaPlus /> Create Role
                        </button>
                    )}
                </div>
            </header>
            {error && <p className="mt-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
            <div className="org-chart-screen-scroll mt-5 min-h-0 flex-1 overflow-auto">
                {loading
                    ? <div className="p-10 text-center text-sm text-gray-500">Loading Organizational Chart…</div>
                    : (
                        <OrganizationalChartCanvas
                            rows={organizations}
                            canEdit={canPerform('edit')}
                            canDelete={canPerform('delete')}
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

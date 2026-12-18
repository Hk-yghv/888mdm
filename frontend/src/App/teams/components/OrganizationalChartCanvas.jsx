import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
    FaChevronDown,
    FaChevronUp,
    FaCompressAlt,
    FaEdit,
    FaEllipsisV,
    FaExpandAlt,
    FaPlus,
    FaSearchMinus,
    FaSearchPlus,
    FaSitemap,
    FaTrash,
    FaUser,
    FaUsers,
} from 'react-icons/fa';
import OrganizationPhotoViewer from './OrganizationPhotoViewer';
import {
    buildOrganizationChartGroups,
    findMatchingOrganizationIds,
    getMemberInitials,
} from '../teamOrganizationChart';
import {
    getCurrentBrandName,
    subscribeCurrentBrandContext,
} from '../../../utils/currentBrand';

const getId = (value) => String(value?._id || value || '');

const clampScale = (value) => Math.min(2, Math.max(0.35, Number(value.toFixed(2))));

const ChartMember = ({
    memberRow,
    position,
    depth,
    childrenByParentRowId,
    collapsedIds,
    effectiveCollapsedIds,
    matchedIds,
    hasActiveSearch,
    canCreate,
    canEdit,
    canDelete,
    onCreateUnder,
    onEdit,
    onDelete,
    onToggleCollapse,
    onPreviewPhoto,
}) => {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);
    const memberId = getId(memberRow);
    const member = memberRow.teamMemberId || {};
    const children = childrenByParentRowId.get(memberId) || [];
    const hasChildren = children.length > 0;
    const isCollapsed = effectiveCollapsedIds.has(memberId);
    const isMatched = hasActiveSearch && matchedIds.has(memberId);
    const isDimmed = hasActiveSearch && !matchedIds.has(memberId);
    const hasActions = canCreate || canEdit || canDelete;
    const initials = getMemberInitials(member.name);
    const depthTier = Math.min(depth, 4);

    useEffect(() => {
        if (!menuOpen) return undefined;
        const handleOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setMenuOpen(false);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [menuOpen]);

    return (
        <li className="org-member-slot">
            <div
                className={`org-chart-member ${isMatched ? 'is-matched' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                data-depth={depthTier}
            >
                <div className="org-chart-card-accent" />
                {hasActions && (
                    <div ref={menuRef} className="org-chart-node-actions org-chart-screen-only">
                        <button
                            type="button"
                            onClick={() => setMenuOpen((open) => !open)}
                            aria-label={`Actions for ${member.name || 'member'}`}
                            aria-expanded={menuOpen}
                            className="org-chart-actions-toggle"
                        >
                            <FaEllipsisV />
                        </button>
                        {menuOpen && (
                            <div className="org-chart-actions-menu">
                                {canCreate && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            onCreateUnder?.(memberRow);
                                        }}
                                    >
                                        <FaPlus /> Add Subordinate
                                    </button>
                                )}
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            onEdit(memberRow);
                                        }}
                                    >
                                        <FaEdit /> Edit
                                    </button>
                                )}
                                {canDelete && (
                                    <button
                                        type="button"
                                        className="is-danger"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            onDelete(memberRow);
                                        }}
                                    >
                                        <FaTrash /> Delete
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <div className="org-chart-avatar-wrap" data-depth={depthTier}>
                    {memberRow.imageData
                        ? (
                            <button
                                type="button"
                                onMouseDown={(event) => event.stopPropagation()}
                                onClick={() => onPreviewPhoto?.({
                                    name: member.name || 'Employee Photo',
                                    position,
                                    imageData: memberRow.imageData,
                                })}
                                className="org-chart-photo-trigger"
                                aria-label={`View photo of ${member.name || position}`}
                                title="Click to view & zoom photo"
                            >
                                <img
                                    src={memberRow.imageData}
                                    alt={member.name || position}
                                    className="org-chart-photo"
                                />
                                <span className="org-chart-photo-zoom-badge org-chart-screen-only" aria-hidden="true">
                                    <FaSearchPlus />
                                </span>
                            </button>
                        )
                        : (
                            <div className="org-chart-photo org-chart-photo-placeholder">
                                {initials ? <span>{initials}</span> : <FaUser />}
                            </div>
                        )}
                </div>

                <div className="org-chart-name" title={member.name || 'Unknown member'}>
                    {member.name || 'Unknown member'}
                </div>
            </div>

            {hasChildren && (
                <div className={`org-member-children-wrap ${isCollapsed ? 'is-collapsed' : ''}`}>
                    <div className="org-stem-down">
                        <button
                            type="button"
                            onClick={() => onToggleCollapse(memberId)}
                            className="org-collapse-btn org-chart-screen-only"
                            aria-label={isCollapsed ? 'Expand sub-branches' : 'Collapse sub-branches'}
                            title={isCollapsed ? `Expand (${children.length})` : 'Collapse branch'}
                        >
                            {isCollapsed ? `+${children.length}` : <FaChevronUp className="text-[9px]" />}
                        </button>
                    </div>
                    <ul className="org-branch-list">
                        {children.map((child) => (
                            <ChartNode
                                key={child.key}
                                group={child}
                                depth={depth + 1}
                                childrenByParentRowId={childrenByParentRowId}
                                collapsedIds={collapsedIds}
                                effectiveCollapsedIds={effectiveCollapsedIds}
                                matchedIds={matchedIds}
                                hasActiveSearch={hasActiveSearch}
                                canCreate={canCreate}
                                canEdit={canEdit}
                                canDelete={canDelete}
                                onCreateUnder={onCreateUnder}
                                onEdit={onEdit}
                                onDelete={onDelete}
                                onToggleCollapse={onToggleCollapse}
                                onPreviewPhoto={onPreviewPhoto}
                            />
                        ))}
                    </ul>
                </div>
            )}
        </li>
    );
};

const ChartNode = ({
    group,
    depth,
    childrenByParentRowId,
    collapsedIds,
    effectiveCollapsedIds,
    matchedIds,
    hasActiveSearch,
    canCreate,
    canEdit,
    canDelete,
    onCreateUnder,
    onEdit,
    onDelete,
    onToggleCollapse,
    onPreviewPhoto,
}) => {
    const hasSingleMember = group.members.length === 1;
    const depthTier = Math.min(depth, 4);

    return (
        <li className="org-branch-item">
            <div className="org-role-group" data-depth={depthTier}>
                <div className="org-role-pill" data-depth={depthTier}>
                    <span className="org-role-title">{group.position}</span>
                    {group.members.length > 1 && (
                        <span className="org-role-count" title={`${group.members.length} members`}>
                            <FaUsers className="text-[9px]" />
                            {group.members.length}
                        </span>
                    )}
                </div>
                <ul className={`org-members-list ${hasSingleMember ? 'is-single' : 'is-multi'}`}>
                    {group.members.map((memberRow) => (
                        <ChartMember
                            key={getId(memberRow)}
                            memberRow={memberRow}
                            position={group.position}
                            depth={depth}
                            childrenByParentRowId={childrenByParentRowId}
                            collapsedIds={collapsedIds}
                            effectiveCollapsedIds={effectiveCollapsedIds}
                            matchedIds={matchedIds}
                            hasActiveSearch={hasActiveSearch}
                            canCreate={canCreate}
                            canEdit={canEdit}
                            canDelete={canDelete}
                            onCreateUnder={onCreateUnder}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onToggleCollapse={onToggleCollapse}
                            onPreviewPhoto={onPreviewPhoto}
                        />
                    ))}
                </ul>
            </div>
        </li>
    );
};

const OrganizationalChartCanvas = ({
    rows,
    searchQuery = '',
    canCreate = false,
    canEdit = false,
    canDelete = false,
    onCreateUnder,
    onEdit,
    onDelete,
}) => {
    const brandName = useSyncExternalStore(
        subscribeCurrentBrandContext,
        getCurrentBrandName,
        getCurrentBrandName,
    );
    const { roots, childrenByParentRowId } = useMemo(() => buildOrganizationChartGroups(rows), [rows]);
    const hasActiveSearch = Boolean(String(searchQuery || '').trim());
    const { matchedIds, ancestorIds } = useMemo(
        () => findMatchingOrganizationIds(rows, searchQuery),
        [rows, searchQuery],
    );

    const [collapsedIds, setCollapsedIds] = useState(() => new Set());
    const [zoomMode, setZoomMode] = useState('fit');
    const [manualScale, setManualScale] = useState(1);
    const [fitScale, setFitScale] = useState(1);
    const [sheetSize, setSheetSize] = useState({ width: 0, height: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [photoPreview, setPhotoPreview] = useState(null);

    const workspaceRef = useRef(null);
    const viewportRef = useRef(null);
    const printAreaRef = useRef(null);
    const panOriginRef = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
    const activeScaleRef = useRef(1);

    const collapsibleIds = useMemo(
        () => rows.map(getId).filter((id) => (childrenByParentRowId.get(id) || []).length > 0),
        [rows, childrenByParentRowId],
    );

    const effectiveCollapsedIds = useMemo(() => {
        if (!hasActiveSearch) return collapsedIds;
        const next = new Set(collapsedIds);
        for (const ancestorId of ancestorIds) {
            next.delete(ancestorId);
        }
        return next;
    }, [collapsedIds, hasActiveSearch, ancestorIds]);

    const activeScale = zoomMode === 'fit' ? fitScale : manualScale;
    activeScaleRef.current = activeScale;

    useEffect(() => {
        const viewport = viewportRef.current;
        const sheet = printAreaRef.current;
        if (!viewport || !sheet) return undefined;

        const measure = () => {
            const width = sheet.offsetWidth;
            const height = sheet.offsetHeight;
            setSheetSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));

            const availableWidth = Math.max(1, viewport.clientWidth - 48);
            const availableHeight = Math.max(1, viewport.clientHeight - 48);
            const nextFit = clampScale(Math.min(
                1,
                availableWidth / Math.max(1, width),
                availableHeight / Math.max(1, height),
            ));
            setFitScale(nextFit);
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(viewport);
        observer.observe(sheet);
        return () => observer.disconnect();
    }, [rows, effectiveCollapsedIds]);

    const toggleCollapse = (memberId) => {
        setCollapsedIds((current) => {
            const next = new Set(current);
            if (next.has(memberId)) next.delete(memberId);
            else next.add(memberId);
            return next;
        });
    };

    const collapseAll = () => {
        setCollapsedIds(new Set(collapsibleIds));
    };

    const expandAll = () => {
        setCollapsedIds(new Set());
    };

    const zoomBy = (delta) => {
        const nextScale = clampScale(activeScaleRef.current + delta);
        activeScaleRef.current = nextScale;
        setZoomMode('manual');
        setManualScale(nextScale);
    };

    useEffect(() => {
        const workspace = workspaceRef.current;
        if (!workspace) return undefined;

        const handleNativeWheel = (event) => {
            if (!event.ctrlKey && !event.metaKey) return;
            event.preventDefault();
            event.stopPropagation();
            const delta = event.deltaY < 0 ? 0.1 : -0.1;
            const nextScale = clampScale(activeScaleRef.current + delta);
            activeScaleRef.current = nextScale;
            setZoomMode('manual');
            setManualScale(nextScale);
        };

        workspace.addEventListener('wheel', handleNativeWheel, { passive: false });
        return () => workspace.removeEventListener('wheel', handleNativeWheel);
    }, []);

    const handleMouseDown = (event) => {
        if (event.button !== 0) return;
        if (event.target.closest('button, a, input, .org-chart-actions-menu')) return;
        const viewport = viewportRef.current;
        if (!viewport) return;
        setIsPanning(true);
        panOriginRef.current = {
            x: event.clientX,
            y: event.clientY,
            scrollLeft: viewport.scrollLeft,
            scrollTop: viewport.scrollTop,
        };
    };

    useEffect(() => {
        if (!isPanning) return undefined;
        const handleMove = (event) => {
            const viewport = viewportRef.current;
            if (!viewport) return;
            const dx = event.clientX - panOriginRef.current.x;
            const dy = event.clientY - panOriginRef.current.y;
            viewport.scrollLeft = panOriginRef.current.scrollLeft - dx;
            viewport.scrollTop = panOriginRef.current.scrollTop - dy;
        };
        const handleUp = () => setIsPanning(false);
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
        return () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
    }, [isPanning]);

    const stageStyle = sheetSize.width && sheetSize.height
        ? {
            width: `${Math.round(sheetSize.width * activeScale)}px`,
            height: `${Math.round(sheetSize.height * activeScale)}px`,
        }
        : undefined;

    return (
        <div ref={workspaceRef} className="org-chart-workspace">
            <div
                ref={viewportRef}
                onMouseDown={handleMouseDown}
                className={`org-chart-viewport ${isPanning ? 'is-panning' : ''}`}
            >
                <div className="org-chart-scale-stage" style={stageStyle}>
                    <div
                        ref={printAreaRef}
                        className="org-chart-print-area"
                        style={{ '--org-chart-screen-scale': activeScale }}
                    >
                        <div className="org-chart-page-title">
                            <h2>{brandName || 'Brand'}</h2>
                        </div>

                        {roots.length
                            ? (
                                <div className="org-chart-canvas">
                                    <ul className="org-tree-roots org-chart-tree">
                                        {roots.map((root) => (
                                            <ChartNode
                                                key={root.key}
                                                group={root}
                                                depth={0}
                                                childrenByParentRowId={childrenByParentRowId}
                                                collapsedIds={collapsedIds}
                                                effectiveCollapsedIds={effectiveCollapsedIds}
                                                matchedIds={matchedIds}
                                                hasActiveSearch={hasActiveSearch}
                                                canCreate={canCreate}
                                                canEdit={canEdit}
                                                canDelete={canDelete}
                                                onCreateUnder={onCreateUnder}
                                                onEdit={onEdit}
                                                onDelete={onDelete}
                                                onToggleCollapse={toggleCollapse}
                                                onPreviewPhoto={setPhotoPreview}
                                            />
                                        ))}
                                    </ul>
                                </div>
                            )
                            : (
                                <div className="org-chart-empty">
                                    <FaSitemap className="mx-auto mb-3 text-3xl text-slate-300" />
                                    <p className="text-sm font-semibold text-slate-600">No organizational chart roles found.</p>
                                    <p className="mt-1 text-xs text-slate-400">Create a top-level role to start building your team tree.</p>
                                </div>
                            )}
                    </div>
                </div>
            </div>

            {roots.length > 0 && (
                <div className="org-chart-toolbar org-chart-screen-only" role="toolbar" aria-label="Chart controls">
                    {collapsibleIds.length > 0 && (
                        <>
                            <button
                                type="button"
                                onClick={expandAll}
                                disabled={effectiveCollapsedIds.size === 0}
                                className="org-toolbar-btn"
                                title="Expand all branches"
                            >
                                <FaChevronDown className="text-[11px]" />
                                <span>Expand</span>
                            </button>
                            <button
                                type="button"
                                onClick={collapseAll}
                                disabled={effectiveCollapsedIds.size === collapsibleIds.length}
                                className="org-toolbar-btn"
                                title="Collapse all branches"
                            >
                                <FaChevronUp className="text-[11px]" />
                                <span>Collapse</span>
                            </button>
                            <span className="org-toolbar-divider" />
                        </>
                    )}

                    <button
                        type="button"
                        onClick={() => zoomBy(-0.1)}
                        className="org-toolbar-icon-btn"
                        aria-label="Zoom out"
                        title="Zoom out"
                    >
                        <FaSearchMinus />
                    </button>
                    <span className="org-toolbar-zoom-label">{Math.round(activeScale * 100)}%</span>
                    <button
                        type="button"
                        onClick={() => zoomBy(0.1)}
                        className="org-toolbar-icon-btn"
                        aria-label="Zoom in"
                        title="Zoom in"
                    >
                        <FaSearchPlus />
                    </button>
                    <button
                        type="button"
                        onClick={() => setZoomMode('fit')}
                        className={`org-toolbar-btn ${zoomMode === 'fit' ? 'is-active' : ''}`}
                        title="Fit chart to view"
                    >
                        <FaCompressAlt className="text-[11px]" />
                        <span>Fit</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setZoomMode('manual');
                            setManualScale(1);
                        }}
                        className={`org-toolbar-btn ${zoomMode === 'manual' && manualScale === 1 ? 'is-active' : ''}`}
                        title="Reset zoom to 100%"
                    >
                        <FaExpandAlt className="text-[11px]" />
                        <span>100%</span>
                    </button>
                </div>
            )}

            <OrganizationPhotoViewer
                preview={photoPreview}
                onClose={() => setPhotoPreview(null)}
            />
        </div>
    );
};

export default OrganizationalChartCanvas;

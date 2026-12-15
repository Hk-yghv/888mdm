import { useEffect, useRef, useState } from 'react';
import { FaEdit, FaEllipsisV, FaTrash, FaUser } from 'react-icons/fa';
import { buildOrganizationChartGroups } from '../teamOrganizationChart';

const getId = (value) => String(value?._id || value || '');

const ChartMember = ({ memberRow, position, canEdit, canDelete, onEdit, onDelete }) => {
    const [menuOpen, setMenuOpen] = useState(false);
    const member = memberRow.teamMemberId || {};
    const hasActions = canEdit || canDelete;

    return (
        <div className="org-chart-member">
            {memberRow.imageData
                ? <img src={memberRow.imageData} alt={member.name || position} className="org-chart-photo" />
                : <div className="org-chart-photo org-chart-photo-placeholder"><FaUser /></div>}
            <div className="org-chart-name">{member.name || 'Unknown member'}</div>
            {hasActions && (
                <div className="org-chart-node-actions org-chart-screen-only">
                    <button
                        type="button"
                        onClick={() => setMenuOpen((open) => !open)}
                        aria-label={`Actions for ${member.name}`}
                        aria-expanded={menuOpen}
                        className="org-chart-actions-toggle"
                    >
                        <FaEllipsisV />
                    </button>
                    {menuOpen && (
                        <div className="org-chart-actions-menu">
                            {canEdit && (
                                <button type="button" onClick={() => { setMenuOpen(false); onEdit(memberRow); }}>
                                    <FaEdit /> Edit
                                </button>
                            )}
                            {canDelete && (
                                <button type="button" onClick={() => { setMenuOpen(false); onDelete(memberRow); }}>
                                    <FaTrash /> Delete
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const ChartNode = ({ group, childrenByParentKey, canEdit, canDelete, onEdit, onDelete }) => {
    const children = childrenByParentKey.get(group.key) || [];
    return (
        <li>
            <div className="org-chart-node">
                <div className="org-chart-position">{group.position}</div>
                <div className="org-chart-members">
                    {group.members.map((memberRow) => {
                        return (
                            <ChartMember
                                key={getId(memberRow)}
                                memberRow={memberRow}
                                position={group.position}
                                canEdit={canEdit}
                                canDelete={canDelete}
                                onEdit={onEdit}
                                onDelete={onDelete}
                            />
                        );
                    })}
                </div>
            </div>
            {children.length > 0 && (
                <ul>
                    {children.map((child) => (
                        <ChartNode
                            key={child.key}
                            group={child}
                            childrenByParentKey={childrenByParentKey}
                            canEdit={canEdit}
                            canDelete={canDelete}
                            onEdit={onEdit}
                            onDelete={onDelete}
                        />
                    ))}
                </ul>
            )}
        </li>
    );
};

const OrganizationalChartCanvas = ({ rows, canEdit, canDelete, onEdit, onDelete }) => {
    const { roots, childrenByParentKey } = buildOrganizationChartGroups(rows);
    const printAreaRef = useRef(null);
    const [screenScale, setScreenScale] = useState(1);

    useEffect(() => {
        const printArea = printAreaRef.current;
        const container = printArea?.closest('.org-chart-screen-scroll');
        const tree = printArea?.querySelector('.org-chart-tree');
        if (!printArea || !container || !tree) return undefined;

        const updateScale = () => {
            const availableWidth = Math.max(1, container.clientWidth - 32);
            const chartWidth = Math.max(printArea.offsetWidth, tree.scrollWidth);
            setScreenScale(Math.min(1, availableWidth / chartWidth));
        };

        updateScale();
        const observer = new ResizeObserver(updateScale);
        observer.observe(container);
        observer.observe(tree);
        return () => observer.disconnect();
    }, [rows]);

    return (
        <div
            ref={printAreaRef}
            className="org-chart-print-area"
            style={{ '--org-chart-screen-scale': screenScale }}
        >
            <div className="org-chart-page-title">
                <h2>Organizational Chart</h2>
                <p>Team Structure</p>
            </div>
            {roots.length
                ? (
                    <div className="org-chart-canvas">
                        <ul className="org-chart-tree">
                            {roots.map((root) => (
                                <ChartNode
                                    key={root.key}
                                    group={root}
                                    childrenByParentKey={childrenByParentKey}
                                    canEdit={canEdit}
                                    canDelete={canDelete}
                                    onEdit={onEdit}
                                    onDelete={onDelete}
                                />
                            ))}
                        </ul>
                    </div>
                )
                : <div className="org-chart-empty">No organizational chart roles found.</div>}
        </div>
    );
};

export default OrganizationalChartCanvas;

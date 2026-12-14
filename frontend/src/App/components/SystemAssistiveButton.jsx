import { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
    FaArrowLeft,
    FaBars,
    FaCamera,
    FaCheck,
    FaCopy,
    FaCompress,
    FaExpand,
    FaEye,
    FaHome,
    FaRedoAlt,
    FaSignOutAlt,
    FaSyncAlt,
    FaUserCircle,
} from 'react-icons/fa';

const POSITION_STORAGE_KEY = 'system-assistive-button-position';
const BUTTON_SIZE = 44;
const MENU_WIDTH = 232;
const MENU_HEIGHT = 150;
const MENU_GAP = 12;

function clampPosition(x, y) {
    return {
        x: Math.max(8, Math.min(x, Math.max(8, window.innerWidth - BUTTON_SIZE - 8))),
        y: Math.max(8, Math.min(y, Math.max(8, window.innerHeight - BUTTON_SIZE - 8))),
    };
}

function getInitialPosition() {
    const defaultPosition = clampPosition(window.innerWidth - BUTTON_SIZE - 20, 68);
    const savedPosition = window.localStorage.getItem(POSITION_STORAGE_KEY);
    if (!savedPosition) return defaultPosition;

    try {
        const parsed = JSON.parse(savedPosition);
        if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) {
            return clampPosition(parsed.x, parsed.y);
        }
    } catch {
        window.localStorage.removeItem(POSITION_STORAGE_KEY);
    }

    return defaultPosition;
}

const menuButtonClass = 'flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-base text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500';
const activeMenuButtonClass = `${menuButtonClass} border-blue-400 bg-blue-100 text-blue-800 ring-2 ring-blue-300`;

function SlashedIcon({ children }) {
    return (
        <span className="relative inline-flex items-center justify-center">
            {children}
            <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[-2px] top-1/2 h-0.5 -translate-y-1/2 -rotate-45 rounded-full bg-current shadow-[0_0_1px_white]"
            />
        </span>
    );
}

export default function SystemAssistiveButton({
    headerVisible,
    sidebarVisible,
    autoCopyEnabled,
    onToggleHeader,
    onToggleSidebar,
    onToggleAutoCopy,
    onDefaultPage,
    onProfile,
    onSignOut,
    onReloadData,
    onReloadPage,
    onExitTab,
}) {
    const [position, setPosition] = useState(getInitialPosition);
    const positionRef = useRef(position);
    const dragRef = useRef(null);
    const skipClickRef = useRef(false);
    const buttonRef = useRef(null);
    const menuRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [reloadMenuOpen, setReloadMenuOpen] = useState(false);
    const [confirmSignOut, setConfirmSignOut] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
    const [isCapturing, setIsCapturing] = useState(false);
    const [actionError, setActionError] = useState('');

    useEffect(() => {
        const handleResize = () => {
            const next = clampPosition(positionRef.current.x, positionRef.current.y);
            positionRef.current = next;
            setPosition(next);
            try {
                window.localStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify(next));
            } catch (error) {
                setActionError(error.message || 'Could not save the floating button position.');
            }
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        const updateFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', updateFullscreen);
        return () => document.removeEventListener('fullscreenchange', updateFullscreen);
    }, []);

    useEffect(() => {
        if (!menuOpen) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) {
                setMenuOpen(false);
                setReloadMenuOpen(false);
                setConfirmSignOut(false);
            }
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                setReloadMenuOpen(false);
                setConfirmSignOut(false);
            }
        };
        document.addEventListener('pointerdown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [menuOpen]);

    const updatePosition = (next) => {
        positionRef.current = next;
        setPosition(next);
    };

    const handlePointerDown = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: positionRef.current.x,
            originY: positionRef.current.y,
            moved: false,
        };
    };

    const handlePointerMove = (event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const deltaX = event.clientX - drag.startX;
        const deltaY = event.clientY - drag.startY;
        if (!drag.moved && Math.abs(deltaX) < 4 && Math.abs(deltaY) < 4) return;
        if (!drag.moved) {
            drag.moved = true;
            setMenuOpen(false);
        }
        updatePosition(clampPosition(drag.originX + deltaX, drag.originY + deltaY));
    };

    const finishDragging = (event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        if (drag.moved) {
            skipClickRef.current = true;
            try {
                window.localStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify(positionRef.current));
            } catch (error) {
                setActionError(error.message || 'Could not save the floating button position.');
            }
        }
        dragRef.current = null;
    };

    const toggleMenu = () => {
        if (skipClickRef.current) {
            skipClickRef.current = false;
            return;
        }
        setActionError('');
        setMenuOpen((open) => !open);
        setReloadMenuOpen(false);
        setConfirmSignOut(false);
    };

    const takeScreenshot = async () => {
        setIsCapturing(true);
        setActionError('');
        try {
            const image = await toPng(document.body, {
                filter: (node) => !(node instanceof Element && node.hasAttribute('data-assistive-ui')),
            });
            const link = document.createElement('a');
            link.download = `system-screenshot-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
            link.href = image;
            link.click();
            setMenuOpen(false);
        } catch (error) {
            setActionError(error.message || 'Could not capture the current page.');
        } finally {
            setIsCapturing(false);
        }
    };

    const toggleFullscreen = async () => {
        setActionError('');
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else if (document.documentElement.requestFullscreen) {
                await document.documentElement.requestFullscreen();
            } else {
                throw new Error('Fullscreen is not supported by this browser.');
            }
        } catch (error) {
            setActionError(error.message || 'Could not change fullscreen mode.');
        }
    };

    const menuAbove = position.y + BUTTON_SIZE + MENU_GAP + MENU_HEIGHT > window.innerHeight;
    const menuLeft = Math.max(
        8,
        Math.min(position.x, Math.max(8, window.innerWidth - MENU_WIDTH - 8)),
    );
    const menuTop = menuAbove
        ? Math.max(8, position.y - MENU_HEIGHT - MENU_GAP)
        : Math.min(position.y + BUTTON_SIZE + MENU_GAP, window.innerHeight - MENU_HEIGHT - 8);

    return (
        <div data-assistive-ui className="fixed z-[1200]" style={{ left: position.x, top: position.y }}>
            <button
                ref={buttonRef}
                type="button"
                aria-label={menuOpen ? 'Close system shortcuts' : 'Open system shortcuts'}
                aria-expanded={menuOpen}
                aria-haspopup="dialog"
                title="System shortcuts - drag to move"
                onClick={toggleMenu}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDragging}
                onPointerCancel={finishDragging}
                className="group flex h-11 w-11 touch-none cursor-grab items-center justify-center rounded-full border border-slate-500/25 bg-white/20 text-slate-600/60 shadow-[0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur-[1px] transition hover:border-white/80 hover:bg-slate-700/65 hover:text-white hover:shadow-[0_8px_24px_rgba(15,23,42,0.32)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white active:cursor-grabbing active:scale-95"
                style={{ backdropFilter: 'blur(1px)', WebkitBackdropFilter: 'blur(1px)' }}
            >
                <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-slate-600/40 shadow-[0_0_4px_rgba(15,23,42,0.08)] transition group-hover:border-white/95 group-hover:shadow-[0_0_8px_rgba(255,255,255,0.55)]">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-600/50 shadow-sm transition group-hover:bg-white" />
                </span>
            </button>

            {menuOpen && (
                <section
                    ref={menuRef}
                    role="dialog"
                    aria-label="System shortcuts"
                    className="fixed max-h-[calc(100vh-16px)] w-[232px] overflow-y-auto rounded-2xl border border-white/70 bg-white/90 p-3 text-slate-800 shadow-2xl backdrop-blur-2xl"
                    style={{ left: menuLeft, top: menuTop }}
                >
                    {reloadMenuOpen ? (
                        <div className="grid grid-cols-3 justify-items-center gap-2">
                            <button
                                type="button"
                                className={menuButtonClass}
                                aria-label="Back to system shortcuts"
                                title="Back"
                                onClick={() => setReloadMenuOpen(false)}
                            >
                                <FaArrowLeft />
                            </button>
                            <button
                                type="button"
                                className={menuButtonClass}
                                aria-label="Reload data"
                                title="Reload data"
                                onClick={() => {
                                    setMenuOpen(false);
                                    setReloadMenuOpen(false);
                                    onReloadData();
                                }}
                            >
                                <FaSyncAlt />
                            </button>
                            <button
                                type="button"
                                className={menuButtonClass}
                                aria-label="Reload page"
                                title="Reload page"
                                onClick={() => {
                                    setMenuOpen(false);
                                    setReloadMenuOpen(false);
                                    onReloadPage();
                                }}
                            >
                                <FaRedoAlt />
                            </button>
                        </div>
                    ) : confirmSignOut ? (
                        <div className="grid grid-cols-2 justify-items-center gap-2">
                            <button type="button" className={menuButtonClass} aria-label="Cancel sign out" title="Cancel" onClick={() => setConfirmSignOut(false)}>
                                <FaArrowLeft />
                            </button>
                            <button type="button" className={`${menuButtonClass} border-rose-200 text-rose-700 hover:bg-rose-50`} aria-label="Confirm sign out" title="Confirm sign out" onClick={onSignOut}>
                                <FaCheck />
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-4 justify-items-center gap-2">
                            <button type="button" className={menuButtonClass} aria-label="Screenshot" title="Screenshot" onClick={takeScreenshot} disabled={isCapturing}>
                                <FaCamera className={isCapturing ? 'animate-pulse' : ''} />
                            </button>
                            <button
                                type="button"
                                className={autoCopyEnabled ? activeMenuButtonClass : menuButtonClass}
                                aria-label={autoCopyEnabled ? 'Turn off automatic copy' : 'Turn on automatic copy'}
                                aria-pressed={autoCopyEnabled}
                                title={autoCopyEnabled ? 'Automatic copy: On' : 'Automatic copy: Off'}
                                onClick={onToggleAutoCopy}
                            >
                                {autoCopyEnabled ? <FaCopy /> : <SlashedIcon><FaCopy /></SlashedIcon>}
                            </button>
                            <button type="button" className={menuButtonClass} aria-label="Reload options" title="Reload options" onClick={() => setReloadMenuOpen(true)}>
                                <FaSyncAlt />
                            </button>
                            <button type="button" className={menuButtonClass} aria-label="Go to default page" title="Default page" onClick={() => { setMenuOpen(false); onDefaultPage(); }}>
                                <FaHome />
                            </button>
                            {onExitTab && (
                                <button
                                    type="button"
                                    className={menuButtonClass}
                                    aria-label="Exit workspace tab"
                                    title="Back to Workspace tabs"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onExitTab();
                                    }}
                                >
                                    <FaArrowLeft />
                                </button>
                            )}
                            <button type="button" className={menuButtonClass} aria-label="Open profile" title="Profile" onClick={() => { setMenuOpen(false); onProfile(); }}>
                                <FaUserCircle />
                            </button>
                            <button type="button" className={headerVisible ? menuButtonClass : activeMenuButtonClass} aria-label={headerVisible ? 'Hide header' : 'Show header'} aria-pressed={!headerVisible} title={headerVisible ? 'Hide Header' : 'Header hidden'} onClick={onToggleHeader}>
                                {headerVisible ? <FaEye /> : <SlashedIcon><FaEye /></SlashedIcon>}
                            </button>
                            <button type="button" className={sidebarVisible ? menuButtonClass : activeMenuButtonClass} aria-label={sidebarVisible ? 'Hide left menu' : 'Show left menu'} aria-pressed={!sidebarVisible} title={sidebarVisible ? 'Hide Left Menu' : 'Left Menu hidden'} onClick={onToggleSidebar}>
                                {sidebarVisible ? <FaBars /> : <SlashedIcon><FaBars /></SlashedIcon>}
                            </button>
                            <button type="button" className={isFullscreen ? activeMenuButtonClass : menuButtonClass} aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} aria-pressed={isFullscreen} title={isFullscreen ? 'Fullscreen: On' : 'Fullscreen'} onClick={toggleFullscreen}>
                                {isFullscreen ? <FaCompress /> : <FaExpand />}
                            </button>
                            <button type="button" className={`${menuButtonClass} text-rose-700 hover:border-rose-200 hover:bg-rose-50`} aria-label="Sign out" title="Sign out" onClick={() => setConfirmSignOut(true)}>
                                <FaSignOutAlt />
                            </button>
                        </div>
                    )}

                    {actionError && (
                        <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">
                            {actionError}
                        </p>
                    )}
                </section>
            )}
        </div>
    );
}

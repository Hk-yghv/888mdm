import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FaRedoAlt, FaSearchMinus, FaSearchPlus, FaTimes } from 'react-icons/fa';

const MIN_ZOOM = 50;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

const clampZoom = (value) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

const OrganizationPhotoViewer = ({ preview, onClose, onImageError, referrerPolicy }) => {
    const [zoom, setZoom] = useState(100);
    const [baseSize, setBaseSize] = useState(null);
    const [isPanning, setIsPanning] = useState(false);

    const stageRef = useRef(null);
    const zoomRef = useRef(100);
    const panOriginRef = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
    zoomRef.current = zoom;

    useEffect(() => {
        setZoom(100);
        setBaseSize(null);
    }, [preview?.imageData]);

    const changeZoom = useCallback((nextValue) => {
        const clamped = clampZoom(nextValue);
        zoomRef.current = clamped;
        setZoom(clamped);
    }, []);

    useEffect(() => {
        if (!preview) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
            else if (event.key === '+' || event.key === '=') changeZoom(zoomRef.current + ZOOM_STEP);
            else if (event.key === '-') changeZoom(zoomRef.current - ZOOM_STEP);
            else if (event.key === '0') changeZoom(100);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [preview, onClose, changeZoom]);

    useEffect(() => {
        const stage = stageRef.current;
        if (!stage || !preview) return undefined;

        const handleWheel = (event) => {
            event.preventDefault();
            event.stopPropagation();
            const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
            changeZoom(zoomRef.current + delta);
        };

        stage.addEventListener('wheel', handleWheel, { passive: false });
        return () => stage.removeEventListener('wheel', handleWheel);
    }, [preview, changeZoom]);

    useEffect(() => {
        if (!isPanning) return undefined;
        const handleMove = (event) => {
            const stage = stageRef.current;
            if (!stage) return;
            stage.scrollLeft = panOriginRef.current.scrollLeft - (event.clientX - panOriginRef.current.x);
            stage.scrollTop = panOriginRef.current.scrollTop - (event.clientY - panOriginRef.current.y);
        };
        const handleUp = () => setIsPanning(false);
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
        return () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
    }, [isPanning]);

    if (!preview) return null;

    const handleImageLoad = (event) => {
        const img = event.currentTarget;
        const stage = stageRef.current;
        const naturalWidth = img.naturalWidth || 400;
        const naturalHeight = img.naturalHeight || 400;
        const maxWidth = stage ? Math.max(280, stage.clientWidth - 48) : 640;
        const maxHeight = stage ? Math.max(240, stage.clientHeight - 48) : 480;

        // Upscale tiny avatars moderately while keeping huge photos comfortably fitted at 100%
        const preferredScale = naturalWidth < 360 && naturalHeight < 360 ? 2 : 1;
        const fitScale = Math.min(
            preferredScale,
            maxWidth / naturalWidth,
            maxHeight / naturalHeight,
        );
        setBaseSize({
            width: Math.round(naturalWidth * fitScale),
            height: Math.round(naturalHeight * fitScale),
        });
    };

    const handleStageMouseDown = (event) => {
        if (event.button !== 0 || zoom <= 100) return;
        const stage = stageRef.current;
        if (!stage) return;
        setIsPanning(true);
        panOriginRef.current = {
            x: event.clientX,
            y: event.clientY,
            scrollLeft: stage.scrollLeft,
            scrollTop: stage.scrollTop,
        };
    };

    const imageStyle = baseSize
        ? {
            width: `${Math.round(baseSize.width * (zoom / 100))}px`,
            height: `${Math.round(baseSize.height * (zoom / 100))}px`,
            maxWidth: 'none',
        }
        : {
            maxWidth: '100%',
            maxHeight: '68vh',
        };

    return createPortal(
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="org-photo-viewer-title"
            onClick={onClose}
        >
            <section
                className="animate-modal flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                    <div className="min-w-0">
                        <h2 id="org-photo-viewer-title" className="truncate text-base font-bold text-slate-900">
                            {preview.name || 'Employee Photo'}
                        </h2>
                        {preview.position && (
                            <p className="truncate text-xs font-medium text-slate-500">{preview.position}</p>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => changeZoom(zoom - ZOOM_STEP)}
                            disabled={zoom <= MIN_ZOOM}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Zoom out"
                            title="Zoom out (-)"
                        >
                            <FaSearchMinus />
                        </button>
                        <button
                            type="button"
                            onClick={() => changeZoom(100)}
                            className="min-w-14 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 tabular-nums transition hover:bg-slate-100"
                            title="Reset to 100%"
                        >
                            {zoom}%
                        </button>
                        <button
                            type="button"
                            onClick={() => changeZoom(zoom + ZOOM_STEP)}
                            disabled={zoom >= MAX_ZOOM}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Zoom in"
                            title="Zoom in (+)"
                        >
                            <FaSearchPlus />
                        </button>
                        <button
                            type="button"
                            onClick={() => changeZoom(100)}
                            disabled={zoom === 100}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Reset zoom"
                            title="Reset zoom"
                        >
                            <FaRedoAlt />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                            aria-label="Close photo viewer"
                            title="Close (Esc)"
                        >
                            <FaTimes />
                        </button>
                    </div>
                </header>

                <div
                    ref={stageRef}
                    onMouseDown={handleStageMouseDown}
                    className={`flex min-h-[340px] flex-1 overflow-auto bg-slate-100 p-6 select-none ${
                        zoom > 100 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
                    }`}
                >
                    <img
                        src={preview.imageData}
                        alt={preview.name || 'Employee photo'}
                        onLoad={handleImageLoad}
                        onError={onImageError}
                        referrerPolicy={referrerPolicy}
                        onDoubleClick={() => changeZoom(zoom === 100 ? 200 : 100)}
                        draggable={false}
                        style={imageStyle}
                        className="m-auto shrink-0 rounded-xl bg-white object-contain shadow-lg transition-[width,height] duration-150 ease-out"
                    />
                </div>

                <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2 text-[11px] text-slate-500">
                    <span>Scroll wheel or +/- to zoom · Double-click to toggle 200%</span>
                    <span>{zoom > 100 ? 'Drag image to pan' : 'Click outside or Esc to close'}</span>
                </footer>
            </section>
        </div>,
        document.body,
    );
};

export default OrganizationPhotoViewer;

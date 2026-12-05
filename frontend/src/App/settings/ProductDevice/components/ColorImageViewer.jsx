import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { getProductSetting } from '../../../../services/productSettings';

const MIN_ZOOM = 25;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

const ColorImageViewer = ({ setting, onClose, onSelect }) => {
    const [imageData, setImageData] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [zoom, setZoom] = useState(100);

    useEffect(() => {
        let current = true;
        setImageData('');
        setError('');
        setLoading(true);
        setZoom(100);
        getProductSetting(setting._id)
            .then((record) => {
                if (!record.imageData) throw new Error('No image is saved for this Color.');
                if (current) setImageData(record.imageData);
            })
            .catch((requestError) => {
                if (current) setError(requestError.message || 'Could not load the Color image');
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [setting._id]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    return createPortal(
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="color-image-title"
            onClick={onClose}
        >
            <section
                className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex items-center justify-between gap-4 border-b border-gray-200 px-5 py-3">
                    <div>
                        <h2 id="color-image-title" className="font-semibold text-gray-800">{setting.name} Image</h2>
                        <p className="text-xs text-gray-500">{setting.settingId}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value - ZOOM_STEP))}
                            disabled={loading || Boolean(error) || zoom <= MIN_ZOOM}
                            className="rounded border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40"
                            aria-label="Zoom out"
                        >
                            −
                        </button>
                        <button
                            type="button"
                            onClick={() => setZoom(100)}
                            disabled={loading || Boolean(error)}
                            className="min-w-14 rounded border border-gray-300 px-2 py-1.5 text-xs disabled:opacity-40"
                        >
                            {zoom}%
                        </button>
                        <button
                            type="button"
                            onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP))}
                            disabled={loading || Boolean(error) || zoom >= MAX_ZOOM}
                            className="rounded border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40"
                            aria-label="Zoom in"
                        >
                            +
                        </button>
                        <button type="button" onClick={onClose} className="ml-2 rounded px-2 py-1 text-xl text-gray-500 hover:bg-gray-100" aria-label="Close image viewer">
                            ×
                        </button>
                    </div>
                </header>
                <div className="min-h-48 flex-1 overflow-auto bg-gray-100 p-4">
                    {loading && <p className="py-16 text-center text-sm text-gray-500">Loading image…</p>}
                    {error && <p role="alert" className="py-16 text-center text-sm text-rose-700">{error}</p>}
                    {imageData && !loading && (
                        <img
                            src={imageData}
                            alt={`${setting.name} Color`}
                            className="mx-auto h-auto max-w-none"
                            style={{ width: `${zoom}%` }}
                        />
                    )}
                </div>
                {onSelect && (
                    <footer className="flex justify-end border-t border-gray-200 px-5 py-3">
                        <button
                            type="button"
                            onClick={() => {
                                onSelect(setting);
                                onClose();
                            }}
                            disabled={loading || Boolean(error)}
                            className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            ជ្រើសរើស
                        </button>
                    </footer>
                )}
            </section>
        </div>,
        document.body,
    );
};

export default ColorImageViewer;

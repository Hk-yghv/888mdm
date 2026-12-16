import { useEffect, useMemo, useState } from 'react';
import { FaImage, FaSearch } from 'react-icons/fa';
import ColorImageViewer from './ProductDevice/components/ColorImageViewer.jsx';
import { listProductSettings } from '../../services/productSettings.js';

export default function CheckColor() {
  const [colors, setColors] = useState([]);
  const [search, setSearch] = useState('');
  const [imageTarget, setImageTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    listProductSettings('Color')
      .then((settings) => {
        if (isCurrent) setColors(settings);
      })
      .catch((requestError) => {
        if (isCurrent) setError(requestError.message || 'Could not load Color settings');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const visibleColors = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return colors.filter((color) => {
      const model = `${color.modelId?.name || ''} ${color.modelId?.settingId || ''}`;
      if (!model.toLocaleLowerCase().includes('iphone')) return false;
      if (!query) return true;
      return [
        color.name,
        color.settingId,
        model,
        color.description,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(query));
    });
  }, [colors, search]);

  return (
    <main className="min-w-0 flex-1 overflow-auto p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Check Color</h1>
            <p className="mt-1 text-sm text-slate-500">Browse saved iPhone colors and open their images.</p>
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-blue-500 focus-within:bg-white">
            <FaSearch className="text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search color or model"
              aria-label="Search colors or models"
              className="w-full bg-transparent text-sm outline-none sm:w-64"
            />
          </label>
        </header>

        {error && <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}

        {loading ? (
          <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading colors...</p>
        ) : !error && visibleColors.length === 0 ? (
          <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {colors.length ? 'No iPhone colors match your search.' : 'No Color settings found.'}
          </p>
        ) : (
          <section aria-label="iPhone colors" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visibleColors.map((color) => (
              <button
                key={color._id}
                type="button"
                onClick={() => setImageTarget(color)}
                disabled={!color.hasImage}
                className="overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-sm transition hover:border-blue-300 hover:shadow-md disabled:cursor-default disabled:hover:border-slate-200 disabled:hover:shadow-sm"
              >
                <div className="flex aspect-square items-center justify-center bg-slate-50 p-3">
                  {color.thumbnailData
                    ? <img src={color.thumbnailData} alt="" className="h-full w-full object-contain" />
                    : <FaImage className="text-3xl text-slate-300" aria-hidden="true" />}
                </div>
                <div className="space-y-1 p-3">
                  <p className="truncate text-sm font-semibold text-slate-800">{color.name || 'Unnamed color'}</p>
                  <p className="truncate text-xs text-slate-500">{color.modelId?.name || 'Model not specified'}</p>
                  {color.description && <p className="line-clamp-2 text-xs text-slate-500">{color.description}</p>}
                  {!color.hasImage && <p className="text-[11px] text-slate-400">No image saved</p>}
                </div>
              </button>
            ))}
          </section>
        )}
      </div>

      {imageTarget && (
        <ColorImageViewer setting={imageTarget} onClose={() => setImageTarget(null)} />
      )}
    </main>
  );
}

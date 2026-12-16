import { useEffect, useMemo, useState } from 'react';
import { FaImage, FaSearch } from 'react-icons/fa';
import ColorImageViewer from './ProductDevice/components/ColorImageViewer.jsx';
import { listProductSettings } from '../../services/productSettings.js';

export default function CheckColor() {
  const [modelSettings, setModelSettings] = useState([]);
  const [colors, setColors] = useState([]);
  const [selectedModelId, setSelectedModelId] = useState('');
  const [search, setSearch] = useState('');
  const [imageTarget, setImageTarget] = useState(null);
  const [loadingModels, setLoadingModels] = useState(true);
  const [loadingColors, setLoadingColors] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    listProductSettings('Model')
      .then((settings) => {
        if (isCurrent) setModelSettings(settings);
      })
      .catch((requestError) => {
        if (isCurrent) setError(requestError.message || 'Could not load Color settings');
      })
      .finally(() => {
        if (isCurrent) setLoadingModels(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const models = useMemo(() => {
    return modelSettings
      .filter((model) => `${model.name || ''} ${model.settingId || ''}`.toLocaleLowerCase().includes('iphone'))
      .map((model) => ({
        id: String(model._id || ''),
        name: model.name || model.settingId || 'Unnamed model',
      }))
      .filter((model) => model.id)
      .sort((first, second) => first.name.localeCompare(second.name));
  }, [modelSettings]);

  useEffect(() => {
    if (!selectedModelId) {
      setColors([]);
      setLoadingColors(false);
      setError('');
      return undefined;
    }

    let isCurrent = true;
    setColors([]);
    setError('');
    setLoadingColors(true);
    listProductSettings('Color', { modelId: selectedModelId })
      .then((settings) => {
        if (isCurrent) setColors(settings);
      })
      .catch((requestError) => {
        if (isCurrent) setError(requestError.message || 'Could not load Color settings');
      })
      .finally(() => {
        if (isCurrent) setLoadingColors(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [selectedModelId]);

  const visibleColors = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return colors.filter((color) => {
      if (String(color.modelId?._id || '') !== selectedModelId) return false;
      if (!query) return true;
      return [
        color.name,
        color.settingId,
        color.modelId?.name,
        color.description,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(query));
    });
  }, [colors, search, selectedModelId]);

  return (
    <main className="min-w-0 flex-1 overflow-auto p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Check Color</h1>
            <p className="mt-1 text-sm text-slate-500">Browse saved iPhone colors and open their images.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-blue-500 focus-within:bg-white">
              <span className="shrink-0 text-xs font-semibold text-slate-500">Model</span>
              <select
                value={selectedModelId}
                onChange={(event) => setSelectedModelId(event.target.value)}
                disabled={loadingModels || models.length === 0}
                aria-label="Filter by model"
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none sm:w-48"
              >
                <option value="">Select an iPhone model</option>
                {models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-blue-500 focus-within:bg-white">
              <FaSearch className="text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search colors"
                aria-label="Search colors"
                disabled={!selectedModelId}
                className="w-full bg-transparent text-sm outline-none sm:w-48"
              />
            </label>
          </div>
        </header>

        {error && <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}

        {loadingModels || (selectedModelId && loadingColors) ? (
          <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {loadingModels ? 'Loading iPhone models...' : 'Loading selected model colors...'}
          </p>
        ) : !error && !selectedModelId ? (
          <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {models.length ? 'Select an iPhone model to view its colors.' : 'No iPhone models found.'}
          </p>
        ) : !error && visibleColors.length === 0 ? (
          <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No colors found for the selected model or search.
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

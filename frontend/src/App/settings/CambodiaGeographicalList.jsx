import { useEffect, useMemo, useState } from 'react';
import { FaChevronRight, FaFilePdf, FaSearch, FaTimes } from 'react-icons/fa';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import {
    filterCambodiaLocationTree,
    filterCambodiaVillages,
    loadCambodiaGeographyIndex,
    summarizeCambodiaProvinces,
} from '../../utils/cambodiaGeography';

const PAGE_SIZE = 100;
const INPUT_CLASS = 'h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const VIEWS = [
    { id: 'detail', label: 'Detail' },
    { id: 'summary', label: 'Summary' },
    { id: 'tree', label: 'Tree' },
];

function getLocationOptions(locations) {
    return locations.map((location) => ({
        value: location.code,
        label: location.nameEn
            ? `${location.nameKh || location.nameEn} · ${location.nameEn}`
            : location.nameKh,
    }));
}

function LocationCell({ location }) {
    return (
        <div>
            <div className="font-medium text-gray-900">{location.nameKh || location.nameEn || '—'}</div>
            {location.nameEn && location.nameEn !== location.nameKh && (
                <div className="mt-0.5 text-[11px] text-gray-500">{location.nameEn}</div>
            )}
            <div className="mt-0.5 font-mono text-[10px] text-gray-400">{location.code}</div>
        </div>
    );
}

function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
}

function createGeographyPrintHtml(rows, title, provinces) {
    const provinceNumbers = new Map(provinces.map((province, index) => [province.code, index + 1]));
    const tableRows = rows.map((row, index) => {
        const provinceSpan = getRowSpan(rows, index, 'province');
        const districtSpan = getRowSpan(rows, index, 'district');
        const communeSpan = getRowSpan(rows, index, 'commune');
        const locationCell = (location, rowSpan = 0) => {
            const nameKh = escapeHtml(location.nameKh || location.nameEn || '—');
            const nameEn = location.nameEn && location.nameEn !== location.nameKh
                ? `<div class="english">${escapeHtml(location.nameEn)}</div>`
                : '';
            const rowSpanAttribute = rowSpan > 0 ? ` rowspan="${rowSpan}"` : '';
            return `<td${rowSpanAttribute}><strong>${nameKh}</strong>${nameEn}<div class="code">${escapeHtml(location.code)}</div></td>`;
        };
        const cells = [];
        if (provinceSpan > 0) {
            cells.push(`<td class="number" rowspan="${provinceSpan}">${provinceNumbers.get(row.province.code) || ''}</td>`);
            cells.push(locationCell(row.province, provinceSpan));
        }
        if (districtSpan > 0) cells.push(locationCell(row.district, districtSpan));
        if (communeSpan > 0) cells.push(locationCell(row.commune, communeSpan));
        cells.push(locationCell(row.village));
        return `<tr>${cells.join('')}</tr>`;
    }).join('');

    return `<!doctype html>
<html lang="km">
<head>
    <meta charset="utf-8">
    <title>${escapeHtml(title)}</title>
    <style>
        @page { size: A4 landscape; margin: 10mm; }
        body { color: #172033; font-family: "Khmer OS Battambang", "Noto Sans Khmer", sans-serif; font-size: 9pt; }
        h1 { margin: 0 0 4px; font-size: 16pt; text-align: center; }
        .meta { margin: 0 0 14px; color: #566174; text-align: center; }
        table { width: 100%; border-collapse: collapse; }
        thead { display: table-header-group; }
        th, td { border: 1px solid #111827; padding: 5px 7px; text-align: center; vertical-align: middle; }
        th { background: #f7deb0; }
        tr { break-inside: avoid; }
        tbody tr:nth-child(even) { background: #f8fafc; }
        .number { width: 36px; }
        .english { margin-top: 2px; color: #596579; font-size: 8pt; }
        .code { margin-top: 2px; color: #7b8493; font-family: monospace; font-size: 7pt; }
    </style>
</head>
<body>
    <h1>${escapeHtml(title)}</h1>
    <p class="meta">${rows.length.toLocaleString('en-US')} ភូមិ · ${new Date().toLocaleDateString('en-GB')}</p>
    <table>
        <thead><tr><th>No</th><th>រាជធានី/ខេត្ត</th><th>ក្រុង/ស្រុក/ខណ្ឌ</th><th>ឃុំ/សង្កាត់</th><th>ភូមិ</th></tr></thead>
        <tbody>${tableRows}</tbody>
    </table>
</body>
</html>`;
}

function getRowSpan(rows, index, level) {
    const code = rows[index][level].code;
    if (index > 0 && rows[index - 1][level].code === code) return 0;
    let span = 1;
    while (index + span < rows.length && rows[index + span][level].code === code) {
        span += 1;
    }
    return span;
}

function TreeNode({ location }) {
    const [expanded, setExpanded] = useState(false);
    const hasChildren = location.children.length > 0;

    return (
        <li className="min-w-0">
            <div className="flex items-start gap-2 rounded-md px-2 py-2 hover:bg-amber-50">
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    disabled={!hasChildren}
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} ${location.nameKh || location.nameEn}`}
                    aria-expanded={hasChildren ? expanded : undefined}
                    className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center text-gray-500 disabled:cursor-default disabled:text-transparent"
                >
                    <FaChevronRight className={`text-[10px] transition-transform ${expanded ? 'rotate-90' : ''}`} />
                </button>
                <div className="min-w-0 flex-1">
                    <LocationCell location={location} />
                </div>
                {hasChildren && (
                    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-1 text-[10px] text-gray-600">
                        {location.children.length.toLocaleString('en-US')} កូន
                    </span>
                )}
            </div>
            {expanded && hasChildren && (
                <ul className="ml-4 border-l border-gray-200 pl-3">
                    {location.children.map((child) => (
                        <TreeNode key={child.code} location={child} />
                    ))}
                </ul>
            )}
        </li>
    );
}

export default function CambodiaGeographicalList({ pageTitle = 'Find Address' } = {}) {
    const [geographyIndex, setGeographyIndex] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [provinceCode, setProvinceCode] = useState('');
    const [districtCode, setDistrictCode] = useState('');
    const [communeCode, setCommuneCode] = useState('');
    const [villageCode, setVillageCode] = useState('');
    const [query, setQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [activeView, setActiveView] = useState('detail');
    const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
    const [exportError, setExportError] = useState('');

    useEffect(() => {
        let isCurrent = true;
        loadCambodiaGeographyIndex()
            .then((index) => {
                if (isCurrent) {
                    setGeographyIndex(index);
                    setProvinceCode((currentCode) => currentCode || index.provinceLocations[0]?.code || '');
                }
            })
            .catch((error) => {
                if (isCurrent) setLoadError(error.message || 'Could not load Cambodia geographical data');
            });
        return () => {
            isCurrent = false;
        };
    }, []);

    const provinces = geographyIndex?.provinceLocations || [];
    const districts = geographyIndex?.locationsByParentId.get(provinceCode) || [];
    const communes = geographyIndex?.locationsByParentId.get(districtCode) || [];
    const villages = geographyIndex?.locationsByParentId.get(communeCode) || [];
    const villageRows = geographyIndex?.villageRows || [];
    const filteredRows = useMemo(() => filterCambodiaVillages(villageRows, {
        provinceCode,
        districtCode,
        communeCode,
        villageCode,
        query,
    }), [villageRows, provinceCode, districtCode, communeCode, villageCode, query]);
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
    const pageRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const provinceSummaries = useMemo(
        () => summarizeCambodiaProvinces(filteredRows),
        [filteredRows],
    );
    const filteredTree = useMemo(() => filterCambodiaLocationTree(
        geographyIndex?.locationTree || [],
        { provinceCode, districtCode, communeCode, villageCode, query },
    ), [geographyIndex, provinceCode, districtCode, communeCode, villageCode, query]);

    useEffect(() => {
        setCurrentPage(1);
    }, [provinceCode, districtCode, communeCode, villageCode, query]);

    const resetFilters = () => {
        setProvinceCode(provinces[0]?.code || '');
        setDistrictCode('');
        setCommuneCode('');
        setVillageCode('');
        setQuery('');
        setCurrentPage(1);
    };

    const exportPdf = (scope) => {
        const rows = scope === 'all' ? villageRows : filteredRows;
        if (rows.length === 0) {
            setExportError('មិនមានទិន្នន័យសម្រាប់ Export ទេ។');
            setIsExportMenuOpen(false);
            return;
        }

        const selectedProvince = provinces.find((province) => province.code === provinceCode);
        const title = scope === 'all'
            ? `${pageTitle} - All Provinces`
            : `${pageTitle} - ${selectedProvince?.nameKh || selectedProvince?.nameEn || 'Selected Province'}`;
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            setExportError('កម្មវិធីរុករកបានរារាំងផ្ទាំងថ្មី។ សូមអនុញ្ញាត Pop-ups រួចសាកល្បងម្ដងទៀត។');
            setIsExportMenuOpen(false);
            return;
        }

        setExportError('');
        setIsExportMenuOpen(false);
        printWindow.document.open();
        printWindow.document.write(createGeographyPrintHtml(rows, title, provinces));
        printWindow.addEventListener('load', () => {
            printWindow.focus();
            printWindow.print();
        }, { once: true });
        printWindow.document.close();
    };

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">{pageTitle}</h1>
                    <p className="mt-1 text-sm text-gray-500">ស្វែងរកភូមិសាស្ត្រកម្ពុជាតាម រាជធានី/ខេត្ត ស្រុក ឃុំ និងភូមិ</p>
                </div>
                <section aria-label="Cambodia geographical filters" className="grid w-full gap-3 rounded-lg border border-gray-200 bg-white p-3 lg:w-auto lg:grid-cols-5">
                    <label className="text-xs font-semibold text-gray-700">
                        រាជធានី/ខេត្ត
                        <CustomSelect
                            value={provinceCode}
                            onChange={(value) => {
                                setProvinceCode(value);
                                setDistrictCode('');
                                setCommuneCode('');
                                setVillageCode('');
                            }}
                            options={getLocationOptions(provinces)}
                            placeholder="ជ្រើសរើស ខេត្ត"
                            disabled={!geographyIndex}
                        />
                    </label>
                    <label className="text-xs font-semibold text-gray-700">
                        ក្រុង/ស្រុក/ខណ្ឌ
                        <CustomSelect
                            value={districtCode}
                            onChange={(value) => {
                                setDistrictCode(value);
                                setCommuneCode('');
                                setVillageCode('');
                            }}
                            options={getLocationOptions(districts)}
                            placeholder="ជ្រើសរើស ស្រុក"
                            disabled={!provinceCode}
                            clearable
                        />
                    </label>
                    <label className="text-xs font-semibold text-gray-700">
                        ឃុំ/សង្កាត់
                        <CustomSelect
                            value={communeCode}
                            onChange={(value) => {
                                setCommuneCode(value);
                                setVillageCode('');
                            }}
                            options={getLocationOptions(communes)}
                            placeholder="ជ្រើសរើស ឃុំ"
                            disabled={!districtCode}
                            clearable
                        />
                    </label>
                    <label className="text-xs font-semibold text-gray-700">
                        ភូមិ
                        <CustomSelect
                            value={villageCode}
                            onChange={setVillageCode}
                            options={getLocationOptions(villages)}
                            placeholder="ជ្រើសរើស ភូមិ"
                            disabled={!communeCode}
                            clearable
                        />
                    </label>
                    <label className="text-xs font-semibold text-gray-700">
                        ស្វែងរកទីតាំង ឬលេខកូដ
                        <span className="relative mt-1 block">
                            <input
                                type="search"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="ខេត្ត / ស្រុក / ឃុំ / ភូមិ"
                                className={`${INPUT_CLASS} pr-9`}
                                disabled={!geographyIndex}
                            />
                            <FaSearch aria-hidden="true" className="pointer-events-none absolute right-3 top-3 text-gray-400" />
                        </span>
                    </label>
                    <div className="flex items-end lg:col-span-5">
                        <button
                            type="button"
                            onClick={resetFilters}
                            disabled={!districtCode && !communeCode && !query}
                            className="inline-flex h-9 items-center gap-2 rounded-md border border-gray-300 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <FaTimes aria-hidden="true" /> សម្អាត Filter
                        </button>
                    </div>
                </section>
            </header>

            {loadError && (
                <p role="alert" className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    មិនអាចផ្ទុកទិន្នន័យពី CambodiaGeographicalList2025.json បានទេ៖ {loadError}
                </p>
            )}
            {exportError && (
                <p role="alert" className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {exportError}
                </p>
            )}

            <nav aria-label="Cambodia geographical views" role="tablist" className="mt-4 flex shrink-0 gap-1 border-b border-gray-300">
                {VIEWS.map((view) => (
                    <button
                        key={view.id}
                        type="button"
                        role="tab"
                        aria-selected={activeView === view.id}
                        onClick={() => setActiveView(view.id)}
                        className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                            activeView === view.id
                                ? 'border-blue-600 text-blue-700'
                                : 'border-transparent text-gray-500 hover:text-gray-800'
                        }`}
                    >
                        {view.label}
                    </button>
                ))}
            </nav>

            <section role="tabpanel" className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden border border-gray-300 bg-white">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 text-sm">
                    <h2 className="font-semibold text-gray-800">
                        {activeView === 'detail' && 'Cambodia village detail'}
                        {activeView === 'summary' && 'Cambodia province summary'}
                        {activeView === 'tree' && 'Cambodia geographical tree'}
                    </h2>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        {geographyIndex && (
                            <span className="text-xs text-gray-600">
                                {activeView === 'detail'
                                    ? `បង្ហាញ ${pageRows.length.toLocaleString('en-US')} ក្នុង ${filteredRows.length.toLocaleString('en-US')} ភូមិ`
                                    : activeView === 'summary'
                                        ? `${provinceSummaries.length.toLocaleString('en-US')} ខេត្ត`
                                        : `${filteredTree.length.toLocaleString('en-US')} រាជធានី/ខេត្ត`}
                                {' · '}ភូមិសរុប {villageRows.length.toLocaleString('en-US')}
                            </span>
                        )}
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setIsExportMenuOpen((isOpen) => !isOpen)}
                                disabled={!geographyIndex || villageRows.length === 0}
                                aria-haspopup="menu"
                                aria-expanded={isExportMenuOpen}
                                className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <FaFilePdf aria-hidden="true" /> Export PDF
                            </button>
                            {isExportMenuOpen && (
                                <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-72 rounded-md border border-gray-200 bg-white p-2 shadow-lg">
                                    <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => exportPdf('filtered')}
                                        disabled={filteredRows.length === 0}
                                        className="block w-full rounded px-3 py-2 text-left text-xs text-gray-800 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Export ខេត្ត/Filter ដែលកំពុងបង្ហាញ
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => exportPdf('all')}
                                        className="block w-full rounded px-3 py-2 text-left text-xs text-gray-800 hover:bg-gray-50"
                                    >
                                        Export ទិន្នន័យលម្អិតគ្រប់ខេត្ត
                                    </button>
                                    <p className="px-3 pb-1 pt-2 text-[10px] text-gray-500">
                                        ក្នុងផ្ទាំង Print សូមជ្រើស “Save as PDF”។
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                    {!geographyIndex && !loadError && (
                        <p className="p-8 text-center text-gray-500">កំពុងផ្ទុកទិន្នន័យទីតាំង...</p>
                    )}
                    {loadError && (
                        <p className="p-8 text-center text-red-600">មិនអាចបង្ហាញទិន្នន័យបានទេ។</p>
                    )}

                    {geographyIndex && activeView === 'detail' && (
                        filteredRows.length === 0 ? (
                            <p className="p-8 text-center text-gray-500">រកមិនឃើញទីតាំងដែលត្រូវគ្នាទេ។</p>
                        ) : (
                            <table className="min-w-[1100px] w-full table-fixed border-collapse border border-gray-800 text-center text-xs">
                                <thead className="sticky top-0 z-10 bg-[#f7deb0] text-gray-900">
                                    <tr>
                                        <th className="w-14 border border-black px-2 py-3">No</th>
                                        <th className="w-1/4 border border-black px-3 py-3">រាជធានី/ខេត្ត</th>
                                        <th className="w-1/4 border border-black px-3 py-3">ក្រុង/ស្រុក/ខណ្ឌ</th>
                                        <th className="w-1/4 border border-black px-3 py-3">ឃុំ/សង្កាត់</th>
                                        <th className="w-1/4 border border-black px-3 py-3">ភូមិ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 text-gray-800">
                                    {pageRows.map((row, index) => {
                                        const provinceSpan = getRowSpan(pageRows, index, 'province');
                                        const districtSpan = getRowSpan(pageRows, index, 'district');
                                        const communeSpan = getRowSpan(pageRows, index, 'commune');
                                        return (
                                            <tr key={row.village.code} className="text-center hover:bg-amber-50">
                                                {provinceSpan > 0 && (
                                                    <>
                                                        <td rowSpan={provinceSpan} className="border border-black px-2 py-2 align-middle">
                                                            {provinces.findIndex((province) => province.code === row.province.code) + 1}
                                                        </td>
                                                        <td rowSpan={provinceSpan} className="border border-black px-3 py-2 align-middle">
                                                            <LocationCell location={row.province} />
                                                        </td>
                                                    </>
                                                )}
                                                {districtSpan > 0 && (
                                                    <td rowSpan={districtSpan} className="border border-black px-3 py-2 align-middle">
                                                        <LocationCell location={row.district} />
                                                    </td>
                                                )}
                                                {communeSpan > 0 && (
                                                    <td rowSpan={communeSpan} className="border border-black px-3 py-2 align-middle">
                                                        <LocationCell location={row.commune} />
                                                    </td>
                                                )}
                                                <td className="border border-black px-3 py-2 align-middle">
                                                    <LocationCell location={row.village} />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )
                    )}

                    {geographyIndex && activeView === 'summary' && (
                        provinceSummaries.length === 0 ? (
                            <p className="p-8 text-center text-gray-500">រកមិនឃើញទីតាំងដែលត្រូវគ្នាទេ។</p>
                        ) : (
                            <table className="w-full min-w-[700px] border-collapse text-center text-sm">
                                <thead className="sticky top-0 bg-[#f7deb0] text-gray-900">
                                    <tr>
                                        <th className="border border-gray-800 px-3 py-3">រាជធានី/ខេត្ត</th>
                                        <th className="border border-gray-800 px-3 py-3">ក្រុង/ស្រុក/ខណ្ឌ</th>
                                        <th className="border border-gray-800 px-3 py-3">ឃុំ/សង្កាត់</th>
                                        <th className="border border-gray-800 px-3 py-3">ភូមិ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {provinceSummaries.map((summary) => (
                                        <tr key={summary.province.code} className="hover:bg-amber-50">
                                            <td className="border border-gray-300 px-3 py-2"><LocationCell location={summary.province} /></td>
                                            <td className="border border-gray-300 px-3 py-2">{summary.districtCount.toLocaleString('en-US')}</td>
                                            <td className="border border-gray-300 px-3 py-2">{summary.communeCount.toLocaleString('en-US')}</td>
                                            <td className="border border-gray-300 px-3 py-2">{summary.villageCount.toLocaleString('en-US')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="bg-gray-50 font-semibold">
                                    <tr>
                                        <td className="border border-gray-300 px-3 py-3">សរុប</td>
                                        <td className="border border-gray-300 px-3 py-3">
                                            {provinceSummaries.reduce((total, item) => total + item.districtCount, 0).toLocaleString('en-US')}
                                        </td>
                                        <td className="border border-gray-300 px-3 py-3">
                                            {provinceSummaries.reduce((total, item) => total + item.communeCount, 0).toLocaleString('en-US')}
                                        </td>
                                        <td className="border border-gray-300 px-3 py-3">
                                            {provinceSummaries.reduce((total, item) => total + item.villageCount, 0).toLocaleString('en-US')}
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        )
                    )}

                    {geographyIndex && activeView === 'tree' && (
                        filteredTree.length === 0 ? (
                            <p className="p-8 text-center text-gray-500">រកមិនឃើញទីតាំងដែលត្រូវគ្នាទេ។</p>
                        ) : (
                            <ul className="space-y-1 p-3">
                                {filteredTree.map((province) => (
                                    <TreeNode key={province.code} location={province} />
                                ))}
                            </ul>
                        )
                    )}
                </div>

                {activeView === 'detail' && geographyIndex && filteredRows.length > 0 && (
                    <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-4 py-3">
                        <span className="text-xs text-gray-600">
                            ទំព័រ {currentPage.toLocaleString('en-US')} / {totalPages.toLocaleString('en-US')}
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                                disabled={currentPage <= 1}
                                className="rounded border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-white disabled:opacity-50"
                            >
                                មុន
                            </button>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                                disabled={currentPage >= totalPages}
                                className="rounded border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-white disabled:opacity-50"
                            >
                                បន្ទាប់
                            </button>
                        </div>
                    </footer>
                )}
            </section>
        </main>
    );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FaFilePdf, FaPrint } from 'react-icons/fa';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';
import { PRINT_DOCUMENTS, MAX_PRINT_COPIES } from '../components/printDocuments';
import CustomSelect from '../../contract/applicent/components/create_contract/CustomSelect';
import { listPrintDocumentPresets } from '../../../services/printDocumentPresets';

const printTranslations = {
    en: {
        printDocuments: 'Print Documents',
        printDocumentInstructions: 'Choose documents and copies, then print them together in one job.',
        printPageOrder: 'Page order',
        printPageOrderForward: 'First to last',
        printPageOrderReverse: 'Last to first',
        preparingPrint: 'Preparing print...',
        printSelected: 'Print selected',
        printPopupBlocked: 'Allow pop-ups to print the selected documents.',
        failedToPreparePrint: 'Could not prepare the documents for printing',
        documentList: 'Documents',
        customCopies: 'Custom copies',
        printPreset: 'Print set',
        manualPreset: 'Manual selection',
        presetLoadError: 'Could not load saved print sets',
        selectDocument: 'Select',
        noPrintDocumentsFound: 'No PDF documents were found in src/assets/file.',
        selectDocumentsToPrint: 'Select documents from the left to set custom copies.'
    },
    km: {
        printDocuments: 'បោះពុម្ពឯកសារ',
        printDocumentInstructions: 'ជ្រើសរើសឯកសារ និងចំនួនច្បាប់ចម្លង រួចបោះពុម្ពក្នុងមួយការងារ។',
        printPageOrder: 'លំដាប់ទំព័រ',
        printPageOrderForward: 'ពីដើមទៅចុង',
        printPageOrderReverse: 'ពីចុងទៅដើម',
        preparingPrint: 'កំពុងរៀបចំបោះពុម្ព...',
        printSelected: 'បោះពុម្ពឯកសារដែលបានជ្រើស',
        printPopupBlocked: 'សូមអនុញ្ញាត Pop-ups ដើម្បីបោះពុម្ពឯកសារដែលបានជ្រើស។',
        failedToPreparePrint: 'មិនអាចរៀបចំឯកសារសម្រាប់បោះពុម្ពបានទេ',
        documentList: 'ឯកសារ',
        customCopies: 'ចំនួនច្បាប់ចម្លង',
        printPreset: 'បញ្ជីបោះពុម្ព',
        manualPreset: 'ជ្រើសរើសដោយដៃ',
        presetLoadError: 'មិនអាចទាញយកបញ្ជីបោះពុម្ពបានទេ',
        selectDocument: 'ជ្រើសរើស',
        noPrintDocumentsFound: 'រកមិនឃើញឯកសារ PDF ក្នុង src/assets/file ទេ។',
        selectDocumentsToPrint: 'ជ្រើសរើសឯកសារខាងឆ្វេង ដើម្បីកំណត់ចំនួនច្បាប់ចម្លង។'
    }
};

const PrintDocuments = () => {
    const canPerform = usePageActionPermissions('/print/document');
    const lang = localStorage.getItem('mdm_lang') || 'km';
    const t = (key, fallback) => printTranslations[lang]?.[key] || printTranslations.en[key] || fallback || key;
    const [selectedDocuments, setSelectedDocuments] = useState({});
    const [pageOrder, setPageOrder] = useState('forward');
    const [printing, setPrinting] = useState(false);
    const [error, setError] = useState('');
    const [presets, setPresets] = useState([]);
    const [selectedPresetId, setSelectedPresetId] = useState('');
    const [presetError, setPresetError] = useState('');

    const loadPresets = useCallback(async () => {
        try {
            setPresetError('');
            setPresets(await listPrintDocumentPresets());
        } catch (requestError) {
            setPresetError(requestError.message || 'Could not load saved print sets');
        }
    }, []);

    useEffect(() => {
        loadPresets();
        const handleBrandChange = () => {
            setSelectedPresetId('');
            setSelectedDocuments({});
            loadPresets();
        };
        window.addEventListener('active-brand-changed', handleBrandChange);
        return () => window.removeEventListener('active-brand-changed', handleBrandChange);
    }, [loadPresets]);

    const manualBatch = useMemo(
        () => PRINT_DOCUMENTS
            .map((document) => ({
                ...document,
                copies: Number(selectedDocuments[document.fileName]) || 0
            }))
            .filter((document) => document.copies > 0),
        [selectedDocuments]
    );

    const printBatch = async (documents) => {
        if (documents.length === 0 || printing) return;
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            setError(t('printPopupBlocked', 'Allow pop-ups to print the selected documents.'));
            return;
        }

        setPrinting(true);
        setError('');
        printWindow.document.title = t('printDocuments');
        printWindow.document.body.innerHTML = `<p style="font:14px sans-serif;padding:24px">${t('preparingPrint', 'Preparing documents for printing...')}</p>`;

        try {
            const { PDFDocument } = await import('pdf-lib');
            const mergedPdf = await PDFDocument.create();
            const pageSequence = [];

            for (const document of documents) {
                if (typeof document.url !== 'string' || !document.url) {
                    throw new Error(`${document.fileName}: PDF asset URL is missing`);
                }
                const response = await fetch(document.url);
                if (!response.ok) {
                    throw new Error(
                        `${document.fileName}: HTTP ${response.status} ${response.statusText || 'Unable to load PDF'} (${response.url})`
                    );
                }
                const pdfBytes = await response.arrayBuffer();
                const header = new TextDecoder().decode(pdfBytes.slice(0, 1024));
                if (!header.includes('%PDF-')) {
                    throw new Error(
                        `${document.fileName}: the asset URL did not return a PDF ` +
                        `(Content-Type: ${response.headers.get('content-type') || 'unknown'}; ${response.url})`
                    );
                }

                let sourcePdf;
                try {
                    sourcePdf = await PDFDocument.load(pdfBytes);
                } catch (parseError) {
                    throw new Error(`${document.fileName}: ${parseError.message}`);
                }

                const pageIndices = sourcePdf.getPageIndices();
                for (let copy = 0; copy < document.copies; copy += 1) {
                    pageIndices.forEach((pageIndex) => {
                        pageSequence.push({ sourcePdf, pageIndex });
                    });
                }
            }

            if (pageOrder === 'reverse') {
                pageSequence.reverse();
            }
            for (const { sourcePdf, pageIndex } of pageSequence) {
                const [page] = await mergedPdf.copyPages(sourcePdf, [pageIndex]);
                mergedPdf.addPage(page);
            }

            if (mergedPdf.getPageCount() === 0) {
                throw new Error('The selected PDFs contain no printable pages');
            }

            const mergedBytes = await mergedPdf.save();
            const mergedUrl = URL.createObjectURL(
                new Blob([mergedBytes], { type: 'application/pdf' })
            );
            const releaseMergedUrl = () => URL.revokeObjectURL(mergedUrl);
            const printDocument = printWindow.document;
            printDocument.head.innerHTML = `
                <title>${t('printDocuments')}</title>
                <style>
                    @page { margin: 0; }
                    html, body, iframe { border: 0; height: 100%; margin: 0; padding: 0; width: 100%; }
                    iframe { display: block; }
                </style>
            `;
            printDocument.body.innerHTML = '';
            const pdfFrame = printDocument.createElement('iframe');
            pdfFrame.title = t('printDocuments');
            pdfFrame.addEventListener('load', () => {
                printWindow.focus();
                pdfFrame.contentWindow?.focus();
                pdfFrame.contentWindow?.print();
            }, { once: true });
            pdfFrame.src = mergedUrl;
            printWindow.addEventListener('afterprint', releaseMergedUrl, { once: true });
            printWindow.addEventListener('beforeunload', releaseMergedUrl, { once: true });
            window.setTimeout(releaseMergedUrl, 300000);
            printDocument.body.appendChild(pdfFrame);
        } catch (printError) {
            console.error('Prepare print documents error:', printError);
            printWindow.close();
            setError(`${t('failedToPreparePrint', 'Could not prepare the documents for printing')}: ${printError.message}`);
        } finally {
            setPrinting(false);
        }
    };

    const updateCopies = (fileName, value) => {
        const copies = Math.min(MAX_PRINT_COPIES, Math.max(0, Math.trunc(Number(value) || 0)));
        setSelectedDocuments((current) => ({ ...current, [fileName]: copies }));
    };

    const selectPreset = (presetId) => {
        setSelectedPresetId(presetId);
        const preset = presets.find((item) => item._id === presetId);
        if (!preset) {
            setSelectedDocuments({});
            return;
        }
        setSelectedDocuments(Object.fromEntries(
            preset.documents.map((document) => [document.fileName, document.copies]),
        ));
    };

    return (
        <main className="mx-auto h-[calc(100vh-52px)] min-w-0 w-full max-w-7xl flex-1 space-y-4 overflow-y-auto overscroll-y-contain p-2 md:p-3">
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-2 text-xl font-bold text-slate-800">
                        <FaFilePdf className="text-rose-600" />
                        {t('printDocuments')}
                    </h1>
                </div>
                <div className="flex flex-wrap gap-2">
                    <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700">
                        <span className="whitespace-nowrap font-medium">{t('printPreset', 'Print set')}</span>
                        <div className="w-56">
                            <CustomSelect
                                value={selectedPresetId}
                                onChange={selectPreset}
                                options={presets.map((preset) => ({ value: preset._id, label: preset.title }))}
                                placeholder={t('manualPreset', 'Manual selection')}
                                ariaLabel={t('printPreset', 'Print set')}
                                disabled={printing || Boolean(presetError)}
                                clearable
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700">
                        <span className="font-medium">{t('printPageOrder', 'Page order')}</span>
                        <div className="w-40">
                            <CustomSelect
                                value={pageOrder}
                                onChange={setPageOrder}
                                options={[
                                    { value: 'forward', label: t('printPageOrderForward', 'First to last') },
                                    { value: 'reverse', label: t('printPageOrderReverse', 'Last to first') },
                                ]}
                                ariaLabel={t('printPageOrder', 'Page order')}
                                disabled={printing}
                            />
                        </div>
                    </div>
                    {canPerform('print') && <button
                        type="button"
                        disabled={printing || manualBatch.length === 0}
                        onClick={() => printBatch(manualBatch)}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <FaPrint />
                        {printing ? t('preparingPrint', 'Preparing print...') : t('printSelected', 'Print selected')}
                    </button>}
                </div>
            </header>

            {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}
            {presetError && (
                <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    {t('presetLoadError', 'Could not load saved print sets')}: {presetError}
                </div>
            )}
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                {lang === 'km'
                    ? 'ជ្រើសរើសឯកសារ និងចំនួនច្បាប់ចម្លង ដើម្បីបោះពុម្ពក្នុងមួយការងារ។'
                    : 'Select documents and copy counts to print them together in one job.'}
            </div>

            <section className="grid overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[320px_minmax(0,1fr)]">
                <aside className="border-b border-slate-200 bg-slate-50 lg:border-b-0 lg:border-r">
                    <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-700">
                        {t('documentList', 'Documents')}
                    </h2>
                    <div className="max-h-[70vh] divide-y divide-slate-200 overflow-y-auto">
                        {PRINT_DOCUMENTS.map((document) => {
                            const customCopies = Number(selectedDocuments[document.fileName]) || 0;
                            return (
                                <label key={document.fileName} className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-white">
                                    <input
                                        type="checkbox"
                                        checked={customCopies > 0}
                                        onChange={(event) => updateCopies(document.fileName, event.target.checked ? 1 : 0)}
                                        className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                                        aria-label={`${t('selectDocument', 'Select')} ${document.fileName}`}
                                    />
                                    <FaFilePdf className="mt-0.5 shrink-0 text-rose-500" />
                                    <span className="break-words text-sm font-medium text-slate-700">{document.fileName}</span>
                                </label>
                            );
                        })}
                        {PRINT_DOCUMENTS.length === 0 && (
                            <p className="px-4 py-8 text-center text-sm text-slate-500">
                                {t('noPrintDocumentsFound', 'No PDF documents were found in src/assets/file.')}
                            </p>
                        )}
                    </div>
                </aside>

                <div className="min-w-0">
                    <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3 border-b border-slate-200 bg-white px-4 py-3 text-xs font-bold uppercase text-slate-600 sm:grid-cols-[minmax(0,1fr)_130px]">
                        <span>{t('documentList', 'Documents')}</span>
                        <span>{t('customCopies', 'Custom copies')}</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {manualBatch.map((document) => (
                            <div
                                key={document.fileName}
                                className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_130px]"
                            >
                                <span className="truncate text-sm font-medium text-slate-700" title={document.fileName}>
                                    {document.fileName}
                                </span>
                                <input
                                    type="number"
                                    min="0"
                                    max={MAX_PRINT_COPIES}
                                    step="1"
                                    value={document.copies}
                                    onChange={(event) => updateCopies(document.fileName, event.target.value)}
                                    aria-label={`${t('customCopies', 'Custom copies')}: ${document.fileName}`}
                                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none"
                                />
                            </div>
                        ))}
                        {manualBatch.length === 0 && (
                            <p className="px-4 py-8 text-center text-sm text-slate-500">
                                {t('selectDocumentsToPrint', 'Select documents from the left to set custom copies.')}
                            </p>
                        )}
                    </div>
                    <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
                        {lang === 'km'
                            ? 'ចំនួនច្បាប់ចម្លង 0 មានន័យថាមិនបោះពុម្ពឯកសារនោះទេ។'
                            : 'Set copies to 0 to skip a document. The browser will ask you to confirm printing.'}
                    </p>
                </div>
            </section>
        </main>
    );
};

export default PrintDocuments;

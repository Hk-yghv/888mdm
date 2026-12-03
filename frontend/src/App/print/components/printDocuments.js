export const MAX_PRINT_COPIES = 50;

const pdfAssets = import.meta.glob('../../../assets/documents/*.pdf', {
    eager: true,
    query: '?url'
});

export const PRINT_DOCUMENTS = Object.entries(pdfAssets)
    .map(([path, asset]) => {
        const fileName = decodeURIComponent(path.split('/').pop());
        const url = typeof asset === 'string' ? asset : asset?.default;
        if (typeof url !== 'string' || !url) {
            throw new Error(`Unable to resolve PDF asset URL for "${fileName}"`);
        }
        return { fileName, url };
    })
    .sort((first, second) => first.fileName.localeCompare(second.fileName));

export const normalizePrintDocumentSettings = (settings) => PRINT_DOCUMENTS.map((document) => {
    const savedSetting = Array.isArray(settings)
        ? settings.find((setting) => setting?.fileName === document.fileName)
        : null;
    const copies = Number(savedSetting?.copies);

    return {
        ...document,
        copies: Number.isInteger(copies) ? Math.min(MAX_PRINT_COPIES, Math.max(0, copies)) : 0
    };
});

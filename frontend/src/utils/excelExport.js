const exportHandlers = new WeakMap();
const EXCLUDED_COLUMNS = /^(?:#|no\.?|action|actions|option|options)$/i;
const NON_TOTAL_COLUMNS = /\b(?:id|number|imei|phone|serial|contract|month|term|year|date|time|cycle|rate|status|brand|model|no)\b/i;
const TOTAL_COLUMNS = /\b(?:amount|total|principal|interest|penalty|paid|balance|due|fee|charge|quantity|qty|count|price|cost|payment)\b/i;

export function getRouteExportRoot() {
    return document.querySelector('.route-page--active')
        || document.querySelector('.route-page--incoming')
        || document.querySelector('.route-page');
}

export function getVisibleTables(root) {
    if (!root) return [];
    return [...root.querySelectorAll('table')].filter((table) => table.getClientRects().length > 0);
}

export function getVisibleModalTableRoot(root) {
    if (!root) return null;
    const dialogs = [...root.querySelectorAll('[role="dialog"], [role="alertdialog"]')]
        .filter((dialog) => dialog.getClientRects().length > 0);
    return dialogs.reverse().find((dialog) => getVisibleTables(dialog).length > 0) || null;
}

export function registerTableExportHandler(element, handler) {
    if (!element || typeof handler !== 'function') return () => {};
    exportHandlers.set(element, handler);
    return () => exportHandlers.delete(element);
}

export function getTableExportHandler(element) {
    return element ? exportHandlers.get(element) : undefined;
}

function getCellText(cell) {
    return (cell.innerText || cell.textContent || '').replace(/\s+/g, ' ').trim();
}

function getTableModel(table, index) {
    const headerRows = [...(table.tHead?.rows || [])].filter((row) => row.getClientRects().length > 0);
    const headerRow = headerRows[headerRows.length - 1];
    if (!headerRow) return null;

    const columns = [...headerRow.cells]
        .map((cell, cellIndex) => ({
            index: cellIndex,
            label: getCellText(cell),
            hidden: getComputedStyle(cell).display === 'none',
        }))
        .filter((column) => column.label && !column.hidden && !EXCLUDED_COLUMNS.test(column.label));
    if (!columns.length) return null;

    const rows = [...table.tBodies].flatMap((body) => [...body.rows])
        .filter((row) => row.getClientRects().length > 0)
        .filter((row) => row.cells.length > Math.max(...columns.map(({ index: cellIndex }) => cellIndex)))
        .filter((row) => !row.querySelector('[role="alert"]'))
        .map((row) => columns.map(({ index }) => getCellText(row.cells[index] || { textContent: '' })))
        .filter((row) => row.some(Boolean));

    const heading = table.closest('.route-page')?.querySelector('h1')?.innerText?.trim();
    return {
        name: table.dataset.exportSheet || `${heading || 'Table'} ${index + 1}`,
        columns: columns.map(({ label }) => label),
        rows,
    };
}

export function extractVisibleTableModels(root) {
    return getVisibleTables(root)
        .map((table, index) => getTableModel(table, index))
        .filter(Boolean);
}

function numericValue(value) {
    const normalized = String(value || '')
        .trim()
        .replace(/\b(?:USD|KHR)\b/gi, '')
        .replace(/[$,\s៛]/g, '')
        .replace(/^\((.*)\)$/, '-$1');
    if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;
    const number = Number(normalized);
    return Number.isFinite(number) ? number : null;
}

function isTotalColumn(label) {
    return !NON_TOTAL_COLUMNS.test(label) && TOTAL_COLUMNS.test(label);
}

function countPair(value) {
    const match = String(value || '').trim().match(/^(\d+)\s*\/\s*(\d+)$/);
    return match ? [Number(match[1]), Number(match[2])] : null;
}

function safeSheetName(value, index, usedNames) {
    const base = String(value || 'Table')
        .replace(/[\\/?*[\]:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 25) || `Table ${index + 1}`;
    let name = base;
    let suffix = 2;
    while (usedNames.has(name.toLocaleLowerCase())) {
        const ending = ` ${suffix}`;
        name = `${base.slice(0, 31 - ending.length)}${ending}`;
        suffix += 1;
    }
    usedNames.add(name.toLocaleLowerCase());
    return name;
}

function getRowHeight(values, widths) {
    const lineCount = values.reduce((maximum, value, index) => {
        const width = widths[index] || 12;
        const lines = String(value ?? '').split(/\r?\n/).reduce(
            (total, line) => total + Math.max(1, Math.ceil(line.length / width)),
            0,
        );
        return Math.max(maximum, lines);
    }, 1);
    return Math.min(120, Math.max(20, lineCount * 15));
}

function applyCellStyle(cell, fillColor, bold = false) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } };
    cell.font = { name: 'Aptos', size: 10, bold, color: { argb: bold ? 'FF0F172A' : 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    };
}

function normalizeRows(model) {
    return model.rows.map((row) => row.map((value, index) => (
        isTotalColumn(model.columns[index]) ? numericValue(value) ?? value : value
    )));
}

export async function exportTableModelsToExcel(models, { pathname = window.location.pathname } = {}) {
    if (!models.length) throw new Error('There is no visible table data to export.');

    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SYSTEM MDM';
    workbook.created = new Date();
    const exportedAt = new Date();
    const exportedAtText = exportedAt.toLocaleString();
    const usedNames = new Set();

    models.forEach((model, modelIndex) => {
        const worksheet = workbook.addWorksheet(safeSheetName(model.name, modelIndex, usedNames));
        const columnCount = Math.max(model.columns.length, 4);
        const normalizedRows = normalizeRows(model);
        const title = model.name;
        worksheet.mergeCells(1, 1, 1, columnCount);
        worksheet.getCell(1, 1).value = title;
        worksheet.getRow(1).height = 30;
        worksheet.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF172554' } };
        worksheet.getCell(1, 1).font = { name: 'Aptos Display', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
        worksheet.getCell(1, 1).alignment = { vertical: 'middle', horizontal: 'left' };

        worksheet.addRow(['Total Records', normalizedRows.length, 'Exported At', exportedAtText]);
        worksheet.addRow(['Page', pathname]);
        if (columnCount > 2) worksheet.mergeCells(3, 2, 3, columnCount);
        [2, 3].forEach((rowNumber) => {
            worksheet.getRow(rowNumber).height = 22;
            worksheet.getRow(rowNumber).eachCell((cell, columnNumber) => {
                applyCellStyle(cell, columnNumber % 2 ? 'FFEFF6FF' : 'FFF8FAFC', columnNumber % 2 === 1);
            });
        });
        worksheet.addRow([]);

        const headerRowNumber = 5;
        const headerRow = worksheet.addRow(model.columns);
        headerRow.height = 28;
        headerRow.eachCell((cell) => {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
            cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF1E40AF' } },
                left: { style: 'thin', color: { argb: 'FF1E40AF' } },
                bottom: { style: 'thin', color: { argb: 'FF1E40AF' } },
                right: { style: 'thin', color: { argb: 'FF1E40AF' } },
            };
        });

        normalizedRows.forEach((values, rowIndex) => {
            const row = worksheet.addRow(values);
            row.height = getRowHeight(values, model.columns.map((_, index) => worksheet.getColumn(index + 1).width || 12));
            row.eachCell((cell, columnNumber) => {
                applyCellStyle(cell, rowIndex % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC');
                if (typeof cell.value === 'number') cell.numFmt = '#,##0.00;[Red]-#,##0.00';
                if (model.columns[columnNumber - 1] && isTotalColumn(model.columns[columnNumber - 1])) {
                    cell.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
                }
            });
        });

        const totalValues = model.columns.map((label, columnIndex) => {
            if (!isTotalColumn(label)) return columnIndex === 0 ? 'TOTAL' : '';
            const values = normalizedRows.map((row) => row[columnIndex]);
            if (/\/\s*old\b/i.test(label)) {
                const pairs = values.map(countPair).filter(Boolean);
                return pairs.length
                    ? `${pairs.reduce((sum, pair) => sum + pair[0], 0)} / ${pairs.reduce((sum, pair) => sum + pair[1], 0)}`
                    : '';
            }
            const numbers = values.filter((value) => typeof value === 'number');
            return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) : '';
        });
        if (totalValues.some((value, index) => index > 0 && value !== '')) {
            const totalRow = worksheet.addRow(totalValues);
            totalRow.height = 24;
            totalRow.eachCell((cell) => {
                applyCellStyle(cell, 'FFDBEAFE', true);
                if (typeof cell.value === 'number') cell.numFmt = '#,##0.00;[Red]-#,##0.00';
            });
        }

        const widths = model.columns.map((label, index) => {
            const longest = Math.max(
                label.length,
                ...normalizedRows.map((row) => String(row[index] ?? '').length),
            );
            return Math.max(12, Math.min(80, longest + 2));
        });
        widths.forEach((width, index) => {
            worksheet.getColumn(index + 1).width = width;
        });
        for (let rowNumber = headerRowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
            const row = worksheet.getRow(rowNumber);
            const values = model.columns.map((_, columnIndex) => row.getCell(columnIndex + 1).value ?? '');
            row.height = Math.max(row.height || 0, getRowHeight(values, widths));
        }

        worksheet.autoFilter = {
            from: { row: headerRowNumber, column: 1 },
            to: { row: headerRowNumber + normalizedRows.length, column: model.columns.length },
        };
        worksheet.views = [{ state: 'frozen', ySplit: headerRowNumber }];
        worksheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const filenameBase = pathname.split('/').filter(Boolean).join('-') || 'table-export';
    const timestamp = exportedAt.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${filenameBase}-${timestamp}.xlsx`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isVisible(element) {
    return Boolean(element && element.getClientRects().length);
}

function getPaginationControl(root, label) {
    return [...root.querySelectorAll('button[aria-label]')]
        .find((button) => button.getAttribute('aria-label') === label && isVisible(button));
}

function getPageSizeControl(root) {
    const label = [...root.querySelectorAll('p')]
        .find((element) => /^items per page:/i.test(getCellText(element)));
    if (!label) return null;

    let container = label.parentElement;
    while (container && container !== root && !container.querySelector('button[aria-label="Next page"]')) {
        container = container.parentElement;
    }
    if (!container) return null;
    const button = [...container.querySelectorAll('button')]
        .find((item) => isVisible(item) && /^\d+$/.test(getCellText(item)));
    const size = Number(getCellText(button));
    return button && Number.isSafeInteger(size) ? { button, container, size } : null;
}

function getPaginationRange(root) {
    const text = root.innerText || '';
    const match = text.match(/\b(\d[\d,]*)\s*-\s*(\d[\d,]*)\s+of\s+(\d[\d,]*)\b/i);
    if (!match) return null;
    return {
        first: Number(match[1].replace(/,/g, '')),
        last: Number(match[2].replace(/,/g, '')),
        total: Number(match[3].replace(/,/g, '')),
    };
}

function getTableSignature(root) {
    return extractVisibleTableModels(root).map((model) => {
        const first = model.rows[0]?.join('|') || '';
        const last = model.rows[model.rows.length - 1]?.join('|') || '';
        return `${model.rows.length}:${first}:${last}`;
    }).join('\u0000');
}

function getExpectedRowCount(root) {
    const range = getPaginationRange(root);
    if (!range) return 1;
    return Math.max(0, range.last - range.first + 1);
}

async function waitForTablePage(root, previousSignature) {
    const startedAt = Date.now();
    let sawLoading = false;
    while (Date.now() - startedAt < 45000) {
        const tables = getVisibleTables(root);
        if (tables.some((table) => table.querySelector('tbody [role="alert"]'))) {
            throw new Error('The table failed to load all records for Excel export.');
        }
        const isLoading = tables.some((table) => /\bloading\b/i.test(table.innerText || ''));
        sawLoading = sawLoading || isLoading;
        const signature = getTableSignature(root);
        const expected = getExpectedRowCount(root);
        const models = extractVisibleTableModels(root);
        if (models.length && !isLoading
            && models[0].rows.length >= expected
            && (sawLoading || signature !== previousSignature || Date.now() - startedAt >= 600)) {
            return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    throw new Error('Timed out while loading a table page for Excel export.');
}

async function selectPageSize(root, size) {
    let control = getPageSizeControl(root);
    if (!control || control.size === size) return false;
    control.button.click();
    const startedAt = Date.now();
    while (Date.now() - startedAt < 3000) {
        const option = [...control.container.querySelectorAll('button')]
            .find((button) => isVisible(button) && getCellText(button) === String(size));
        if (option) {
            const previousSignature = getTableSignature(root);
            option.click();
            await waitForTablePage(root, previousSignature);
            return true;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 30));
    }
    throw new Error('Could not change the table page size for Excel export.');
}

async function moveToFirstPage(root) {
    let pagesMoved = 0;
    let previous = getPaginationControl(root, 'Previous page');
    while (previous && !previous.disabled && previous.getAttribute('aria-disabled') !== 'true') {
        if (pagesMoved >= 10000) throw new Error('The table has too many pages to export safely.');
        const signature = getTableSignature(root);
        previous.click();
        await waitForTablePage(root, signature);
        pagesMoved += 1;
        previous = getPaginationControl(root, 'Previous page');
    }
    return pagesMoved + 1;
}

async function restoreTablePosition(root, originalSize, originalPage) {
    const sizeControl = getPageSizeControl(root);
    if (sizeControl && sizeControl.size !== originalSize) {
        await selectPageSize(root, originalSize);
    }
    for (let page = 1; page < originalPage; page += 1) {
        const next = getPaginationControl(root, 'Next page');
        if (!next || next.disabled || next.getAttribute('aria-disabled') === 'true') break;
        const signature = getTableSignature(root);
        next.click();
        await waitForTablePage(root, signature);
    }
}

export async function exportAllVisibleTablePages(root, options) {
    if (!root) throw new Error('The current page has no table to export.');
    const initialModels = extractVisibleTableModels(root);
    if (!initialModels.length) throw new Error('There is no visible table data to export.');
    if (initialModels.every((model) => model.rows.length === 0)) {
        return exportTableModelsToExcel(initialModels, options);
    }

    const initialSizeControl = getPageSizeControl(root);
    const originalSize = initialSizeControl?.size || 0;
    let originalPage = 1;
    let exportError;
    let models = [];

    try {
        if (getPaginationControl(root, 'Next page')) {
            if (initialSizeControl) {
                const range = getPaginationRange(root);
                if (range) originalPage = Math.max(1, Math.ceil(range.first / originalSize));
                await selectPageSize(root, 500);
            }
            if (originalPage === 1 && getPaginationControl(root, 'Previous page')?.disabled === false) {
                originalPage = await moveToFirstPage(root);
            } else if (getPaginationControl(root, 'Previous page') && !getPaginationControl(root, 'Previous page').disabled) {
                originalPage = await moveToFirstPage(root);
            }

            for (let page = 1; page <= 10000; page += 1) {
                const currentModels = extractVisibleTableModels(root);
                if (!currentModels.length) throw new Error('No visible table could be exported.');
                currentModels.forEach((model, index) => {
                    if (!models[index]) {
                        models[index] = { ...model, rows: [...model.rows] };
                        return;
                    }
                    if (model.columns.join('\u0000') !== models[index].columns.join('\u0000')) {
                        throw new Error('The table columns changed during Excel export.');
                    }
                    models[index].rows.push(...model.rows);
                });

                const next = getPaginationControl(root, 'Next page');
                if (!next || next.disabled || next.getAttribute('aria-disabled') === 'true') break;
                if (page === 10000) throw new Error('The table has too many pages to export safely.');
                const signature = getTableSignature(root);
                next.click();
                await waitForTablePage(root, signature);
            }
        } else {
            models = initialModels;
        }
    } catch (error) {
        exportError = error;
    }

    if (originalSize || originalPage > 1) {
        try {
            await restoreTablePosition(root, originalSize, originalPage);
        } catch (restoreError) {
            throw new Error(`${exportError?.message || 'Excel export failed.'} The original table view could not be restored: ${restoreError.message}`);
        }
    }
    if (exportError) throw exportError;
    return exportTableModelsToExcel(models, options);
}

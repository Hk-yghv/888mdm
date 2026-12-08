import formatContractNumber from '../contract/utils/formatContractNumber.js';
import { summarizeStockPawnRows } from './stockPawnReportUtils.js';

const TABLE_BORDER = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
};

const HEADERS = [
    'ល.រ',
    'ឈ្មោះអតិថិជន',
    'លេខកិច្ចសន្យា',
    '',
    'ប្រភេទបញ្ចាំ',
    '',
    'ថ្ងៃខែបញ្ចាំ',
    'ថ្ងៃផុតកំណត់បញ្ចាំ',
    'សេវា',
    'អត្រាការប្រាក់',
    'ចំនួនបញ្ចាំ',
    'ចំនួនខែ',
    'ផ្សេងៗ',
];

const COLUMN_WIDTHS = [4.6, 28, 11, 9, 22, 27, 10.4, 22, 7.3, 11.6, 13.3, 10, 11];

function containsKhmer(value) {
    return /[\u1780-\u17FF]/.test(String(value ?? ''));
}

function toExcelDate(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return null;
    const [year, month, day] = dateKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return null;
    }
    return date;
}

function getTermLabel(term) {
    const text = String(term ?? '').trim();
    if (!text) return '—';
    const match = text.match(/\d+/);
    if (!match) return text;
    return /months?/i.test(text) ? text : `${match[0]} Months`;
}

function formatRate(value) {
    return Number.isFinite(value) ? `${value}%` : '—';
}

function getAssetDescription(data = {}) {
    return `System Phone: ${data.deviceModel || '—'} ${data.modelNumber || '—'} / ${data.capacity || '—'}`;
}

function styleTableRow(row, { header = false, total = false } = {}) {
    row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = TABLE_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: header || total };
        if (header) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5DEB3' } };
            cell.font = { name: 'Khmer OS Battambang', size: 11, bold: true, color: { argb: 'FF000000' } };
        } else if (total) {
            cell.font = {
                name: containsKhmer(cell.value) ? 'Khmer OS Battambang' : 'Calibri',
                size: 12,
                bold: true,
                color: { argb: 'FF000000' },
            };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5DEB3' } };
        } else {
            cell.font = {
                name: containsKhmer(cell.value) ? 'Khmer OS Battambang' : 'Calibri',
                size: 11,
                color: { argb: 'FF000000' },
            };
        }
    });
}

function setTableCellValue(worksheet, address, value, numberFormat) {
    const cell = worksheet.getCell(address);
    cell.value = value;
    if (numberFormat) cell.numFmt = numberFormat;
    return cell;
}

export async function buildStockPawnReportWorkbook(rows) {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SYSTEM MDM';
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet('Stock Pawn Report');
    worksheet.properties.defaultRowHeight = 24;
    COLUMN_WIDTHS.forEach((width, index) => {
        worksheet.getColumn(index + 1).width = width;
    });

    worksheet.mergeCells('A1:M1');
    const title = worksheet.getCell('A1');
    title.value = 'STOCK PAWN REPORT MDM';
    title.font = { name: 'Arial', size: 18, bold: true, color: { argb: 'FFFF0000' } };
    title.alignment = { horizontal: 'center', vertical: 'middle', wrapText: false };
    worksheet.getRow(1).height = 30;
    worksheet.getRow(2).height = 8;

    const headerRow = worksheet.addRow(HEADERS);
    headerRow.height = 42;
    worksheet.mergeCells('C3:D3');
    worksheet.mergeCells('E3:F3');
    styleTableRow(headerRow, { header: true });
    worksheet.getCell('H3').alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: false,
    };

    rows.forEach((reportRow, index) => {
        const data = reportRow.contract?.data || {};
        const row = worksheet.addRow([
            index + 1,
            reportRow.customerName || '—',
            formatContractNumber(reportRow.contract?.contractNumber),
            '',
            getAssetDescription(data),
            '',
            toExcelDate(reportRow.pawnDate),
            toExcelDate(reportRow.maturityDate),
            formatRate(reportRow.serviceRate),
            formatRate(reportRow.interestRate),
            reportRow.pawnPrice,
            getTermLabel(reportRow.term),
            reportRow.isRenewed ? 'ដាក់ឡើងវិញ' : 'ថ្មី',
        ]);
        const rowNumber = row.number;
        worksheet.mergeCells(`C${rowNumber}:D${rowNumber}`);
        worksheet.mergeCells(`E${rowNumber}:F${rowNumber}`);
        row.height = 26.25;
        styleTableRow(row);
        row.getCell(7).numFmt = 'dd/mm/yyyy';
        row.getCell(8).numFmt = 'dd/mm/yyyy';
        row.getCell(11).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
        row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
        row.getCell(3).alignment = {
            vertical: 'middle',
            horizontal: 'center',
            wrapText: false,
            shrinkToFit: true,
        };
        row.getCell(5).alignment = {
            vertical: 'middle',
            horizontal: 'left',
            wrapText: false,
        };
    });

    const totals = summarizeStockPawnRows(rows);
    const summaryRows = [
        { label: `សរុប អតិថិជនថ្មី (${totals.newCount})`, amount: totals.newPawnPrice },
        { label: `សរុប អតិថិជនដាក់ឡើងវិញ (${totals.renewedCount})`, amount: totals.renewedPawnPrice },
        { label: `សរុបរួម (${totals.totalCount})`, amount: totals.totalPawnPrice },
    ];

    summaryRows.forEach((summary, index) => {
        const row = worksheet.addRow([summary.label]);
        const rowNumber = row.number;
        worksheet.mergeCells(`A${rowNumber}:J${rowNumber}`);
        setTableCellValue(worksheet, `K${rowNumber}`, summary.amount, '$#,##0.00;[Red]($#,##0.00);-');
        row.height = 30;
        styleTableRow(row, { total: true });
        row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        row.getCell(11).alignment = { vertical: 'middle', horizontal: 'center' };
        row.getCell(11).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
        if (index === summaryRows.length - 1) {
            row.eachCell({ includeEmpty: true }, (cell) => {
                cell.border = {
                    ...TABLE_BORDER,
                    top: { style: 'medium', color: { argb: 'FF000000' } },
                };
            });
        }
    });

    const checkRow = worksheet.lastRow.number + 2;
    worksheet.getCell(`B${checkRow}`).value = 'Check by:';
    worksheet.mergeCells(`J${checkRow}:K${checkRow}`);
    worksheet.getCell(`J${checkRow}`).value = 'Prepared by:';
    const nameRow = checkRow + 5;
    worksheet.getCell(`B${nameRow}`).value = 'Name:';
    worksheet.mergeCells(`J${nameRow}:K${nameRow}`);
    worksheet.getCell(`J${nameRow}`).value = 'Name:';

    worksheet.pageSetup = { fitToPage: false, scale: 100 };
    worksheet.views = [{ state: 'normal' }];
    return workbook;
}

export async function exportStockPawnReportToExcel(rows, { fromDate = '', toDate = '' } = {}) {
    const workbook = await buildStockPawnReportWorkbook(rows);
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateLabel = fromDate && toDate
        ? `${fromDate}_to_${toDate}`
        : new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `Stock_Pawn_Report_${dateLabel}.xlsx`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import formatContractNumber from '../contract/utils/formatContractNumber.js';
import { summarizeLostUnlostRows } from './lostUnlostReportUtils.js';

const BORDER = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
};

const WIDTHS = [6, 15, 20, 26, 38, 17, 15, 18, 17, 17, 12, 12, 12, 30];
const HEADERS = [
    'No',
    'ថ្ងៃ ខែ ឆ្នាំ',
    'លេខកិច្ចសន្យា',
    'ឈ្មោះអតិថិជន',
    'ប្រភេទបញ្ចាំ',
    'លេខទូរស័ព្ទ',
    'ថ្ងៃខែឆ្នាំបញ្ចាំ',
    'ថ្ងៃផុតកំណត់បង់',
    'Outstanding Amount',
    '',
    'ចំនួនថ្ងៃយឺត',
    'Lost',
    'Unlost',
    'មូលហេតុ',
];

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

function styleRow(row, { header = false, title = false } = {}) {
    row.eachCell({ includeEmpty: true }, (cell) => {
        if (!title) cell.border = BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
        if (header) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5DEB3' } };
        }
        cell.font = {
            name: header || containsKhmer(cell.value) ? 'Khmer OS Battambang' : 'Calibri',
            size: title ? 18 : 11,
            bold: header || title,
            color: { argb: title ? 'FFFF0000' : 'FF000000' },
        };
    });
}

export async function buildLostUnlostReportWorkbook(rows) {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SYSTEM MDM';
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet('Lost Unlost Report');
    worksheet.properties.defaultRowHeight = 24;
    WIDTHS.forEach((width, index) => {
        worksheet.getColumn(index + 1).width = width;
    });

    worksheet.mergeCells('A1:N1');
    worksheet.getCell('A1').value = 'LOST & UNLOST REPORT';
    worksheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle', wrapText: false };
    styleRow(worksheet.getRow(1), { title: true });
    worksheet.getRow(1).height = 30;
    worksheet.getRow(2).height = 8;

    const headerRow = worksheet.addRow([
        ...HEADERS.slice(0, 8),
        'Outstanding Amount',
        '',
        'ចំនួនថ្ងៃយឺត',
        'Status',
        '',
        'មូលហេតុ',
    ]);
    for (const column of 'ABCDEFGHKN') worksheet.mergeCells(`${column}3:${column}4`);
    worksheet.mergeCells('I3:J3');
    worksheet.mergeCells('L3:M3');
    const subHeaderRow = worksheet.getRow(4);
    subHeaderRow.getCell(9).value = 'Lost';
    subHeaderRow.getCell(10).value = 'Unlost';
    subHeaderRow.getCell(12).value = 'Lost';
    subHeaderRow.getCell(13).value = 'Unlost';
    styleRow(headerRow, { header: true });
    styleRow(subHeaderRow, { header: true });
    headerRow.height = 25;
    subHeaderRow.height = 25;

    rows.forEach((reportRow, index) => {
        const row = worksheet.addRow([
            index + 1,
            toExcelDate(reportRow.eventDate),
            formatContractNumber(reportRow.contract?.contractNumber),
            reportRow.customerName || '—',
            reportRow.assetDescription || '—',
            reportRow.phoneNumber || '—',
            toExcelDate(reportRow.pawnDate),
            toExcelDate(reportRow.maturityDate),
            reportRow.eventType === 'lost' ? reportRow.principalAmount : '',
            reportRow.eventType === 'unlost' ? reportRow.principalAmount : '',
            reportRow.daysLate,
            reportRow.lostStatus,
            reportRow.unlostStatus,
            reportRow.reason || '—',
        ]);
        row.height = 26.25;
        styleRow(row);
        row.getCell(2).numFmt = 'dd/mm/yyyy';
        row.getCell(7).numFmt = 'dd/mm/yyyy';
        row.getCell(8).numFmt = 'dd/mm/yyyy';
        [9, 10].forEach((column) => {
            row.getCell(column).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
        });
        row.getCell(3).alignment = {
            vertical: 'middle',
            horizontal: 'center',
            wrapText: false,
            shrinkToFit: true,
        };
        row.getCell(5).alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
    });

    if (rows.length > 0) {
        const totals = summarizeLostUnlostRows(rows);
        const totalRow = worksheet.addRow([
            `សរុបរួម (${totals.totalCount})`,
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            totals.lostAmount,
            totals.unlostAmount,
            totals.daysLateTotal,
            totals.lostCount,
            totals.unlostCount,
            '',
        ]);
        worksheet.mergeCells(`A${totalRow.number}:H${totalRow.number}`);
        totalRow.eachCell({ includeEmpty: true }, (cell) => {
            cell.font = { ...cell.font, bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5DEB3' } };
        });
        totalRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
        [9, 10].forEach((column) => {
            totalRow.getCell(column).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
        });
    }

    worksheet.views = [{ state: 'frozen', ySplit: 4 }];
    worksheet.pageSetup.fitToPage = false;
    worksheet.pageSetup.scale = 100;
    return workbook;
}

export async function exportLostUnlostReportToExcel(rows) {
    const workbook = await buildLostUnlostReportWorkbook(rows);
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = 'lost-unlost-report.xlsx';
    link.click();
    URL.revokeObjectURL(url);
}

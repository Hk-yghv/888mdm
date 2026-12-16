import formatContractNumber from '../contract/utils/formatContractNumber.js';
import { summarizePaidRedeemRenewRows } from './paidRedeemRenewReportUtils.js';

const BORDER = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
};

const WIDTHS = [6, 15, 30, 20, 17, 18, 18, 20, 18, 16, 16, 22];
const HEADERS = [
    'No',
    'ថ្ងៃលោះទ្រព្យ',
    'ឈ្មោះអតិថិជន',
    'លេខកិច្ចសន្យា',
    'ប្រភេទបញ្ចាំ',
    'Redeem Type',
    'Principle',
    'Interest&Fee',
    'System Fee',
    'Paid',
    'Waived',
    'Payment Method',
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

function styleRow(row, { header = false, total = false } = {}) {
    row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
        if (header || total) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5DEB3' } };
        }
        cell.font = {
            name: header || containsKhmer(cell.value) ? 'Khmer OS Battambang' : 'Calibri',
            size: 11,
            bold: header || total,
            color: { argb: 'FF000000' },
        };
    });
}

function addTotalRow(worksheet, label, count, totals, { strong = false } = {}) {
    const row = worksheet.addRow([`${label} (${count})`]);
    const number = row.number;
    worksheet.mergeCells(`A${number}:F${number}`);
    ['principal', 'interest', 'systemFee', 'penalty', 'waived'].forEach((key, index) => {
        worksheet.getCell(number, 7 + index).value = totals[key];
        worksheet.getCell(number, 7 + index).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
    });
    worksheet.getCell(number, 12).value = '';
    row.height = 30;
    styleRow(row, { total: true });
    worksheet.getCell(number, 1).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    if (strong) {
        row.eachCell({ includeEmpty: true }, (cell) => {
            cell.border = {
                ...BORDER,
                top: { style: 'medium', color: { argb: 'FF000000' } },
            };
        });
    }
}

function addReportRows(worksheet, rows, startIndex) {
    rows.forEach((reportRow, index) => {
        const row = worksheet.addRow([
            startIndex + index + 1,
            toExcelDate(reportRow.redeemDate || reportRow.paymentDate),
            reportRow.customerName || '—',
            formatContractNumber(reportRow.contract?.contractNumber),
            reportRow.assetDescription,
            reportRow.redeemType,
            reportRow.principal,
            reportRow.interest,
            Number(reportRow.systemFee) ? reportRow.systemFee : '',
            Number(reportRow.penalty) ? reportRow.penalty : '',
            Number(reportRow.waived) ? reportRow.waived : '',
            reportRow.paymentMethod,
        ]);
        row.height = 26.25;
        styleRow(row);
        row.getCell(2).numFmt = 'dd/mm/yyyy';
        [7, 8, 9, 10, 11].forEach((column) => {
            row.getCell(column).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
        });
        row.getCell(3).alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
        row.getCell(4).alignment = {
            vertical: 'middle',
            horizontal: 'center',
            wrapText: false,
        };
        row.getCell(5).alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
    });
}

export async function buildPaidRedeemRenewReportWorkbook(rows) {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SYSTEM MDM';
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet('Paid Redeem Renew');
    worksheet.properties.defaultRowHeight = 24;
    WIDTHS.forEach((width, index) => {
        worksheet.getColumn(index + 1).width = width;
    });

    worksheet.mergeCells('A1:L1');
    const title = worksheet.getCell('A1');
    title.value = 'PAID / REDEEM / RENEW REPORT';
    title.font = { name: 'Arial', size: 18, bold: true, color: { argb: 'FFFF0000' } };
    title.alignment = { horizontal: 'center', vertical: 'middle', wrapText: false };
    worksheet.getRow(1).height = 30;
    worksheet.getRow(2).height = 8;

    const headerRows = [
        ['No', 'ថ្ងៃលោះទ្រព្យ', 'ឈ្មោះអតិថិជន', 'លេខកិច្ចសន្យា', 'ប្រភេទបញ្ចាំ', 'Redeem Type', 'Redeem', '', '', '', '', 'Payment Method'],
        ['', '', '', '', '', '', 'Principle', 'Interest&Fee', 'System Fee', 'Penalty', '', ''],
        ['', '', '', '', '', '', '', '', '', 'Paid', 'Waived', ''],
    ];
    headerRows.forEach((values) => {
        const row = worksheet.addRow(values);
        row.height = 28;
        styleRow(row, { header: true });
    });
    worksheet.mergeCells('A3:A5');
    worksheet.mergeCells('B3:B5');
    worksheet.mergeCells('C3:C5');
    worksheet.mergeCells('D3:D5');
    worksheet.mergeCells('E3:E5');
    worksheet.mergeCells('F3:F5');
    worksheet.mergeCells('G3:K3');
    worksheet.mergeCells('G4:G5');
    worksheet.mergeCells('H4:H5');
    worksheet.mergeCells('I4:I5');
    worksheet.mergeCells('J4:K4');
    worksheet.mergeCells('L3:L5');
    ['G4', 'H4', 'I4'].forEach((address) => {
        worksheet.getCell(address).alignment = {
            vertical: 'middle',
            horizontal: 'center',
            wrapText: false,
        };
    });

    const payoffRows = rows.filter((row) => row.isPayoff);
    const installmentRows = rows.filter((row) => !row.isPayoff);
    const payoffTotals = summarizePaidRedeemRenewRows(payoffRows);
    const installmentTotals = summarizePaidRedeemRenewRows(installmentRows);
    const totals = summarizePaidRedeemRenewRows(rows);

    addReportRows(worksheet, payoffRows, 0);
    addTotalRow(worksheet, 'សរុបអតិថិជនបង់ផ្តាច់និងលោះ', payoffTotals.payoffCount, {
        principal: payoffTotals.payoffPrincipal,
        interest: payoffTotals.payoffInterest,
        systemFee: payoffTotals.payoffSystemFee,
        penalty: payoffTotals.payoffPenalty,
        waived: payoffTotals.payoffWaived,
    });
    addReportRows(worksheet, installmentRows, payoffRows.length);
    addTotalRow(worksheet, 'សរុបអតិថិជនបង់ដើម', installmentTotals.installmentCount, {
        principal: installmentTotals.installmentPrincipal,
        interest: installmentTotals.installmentInterest,
        systemFee: installmentTotals.installmentSystemFee,
        penalty: installmentTotals.installmentPenalty,
        waived: installmentTotals.installmentWaived,
    }, { strong: true });
    addTotalRow(worksheet, 'សរុបរួម', totals.totalCount, {
        principal: totals.totalPrincipal,
        interest: totals.totalInterest,
        systemFee: totals.totalSystemFee,
        penalty: totals.totalPenalty,
        waived: totals.totalWaived,
    }, { strong: true });

    worksheet.pageSetup = { fitToPage: false, scale: 100 };
    return workbook;
}

export async function exportPaidRedeemRenewReportToExcel(rows, { fromDate = '', toDate = '' } = {}) {
    const workbook = await buildPaidRedeemRenewReportWorkbook(rows);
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
    link.download = `Paid_Redeem_Renew_Report_${dateLabel}.xlsx`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

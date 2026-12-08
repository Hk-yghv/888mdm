import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { buildStockPawnReportWorkbook, exportStockPawnReportToExcel } from './stockPawnReportExport.js';

const rows = [
    {
        customerName: 'NEW CUSTOMER',
        pawnDate: '2026-03-02',
        maturityDate: '2026-09-02',
        serviceRate: 0.1,
        interestRate: 0.015,
        pawnPrice: 200,
        term: '6 Months',
        isRenewed: false,
        contract: {
            contractNumber: '1002',
            data: { deviceModel: 'iPhone 17 Pro', modelNumber: 'LL/A', capacity: '512GB' },
        },
    },
    {
        customerName: 'RETURNING CUSTOMER',
        pawnDate: '2026-03-04',
        maturityDate: '2026-12-04',
        serviceRate: 10,
        interestRate: 2,
        pawnPrice: 300,
        term: '9 Months',
        isRenewed: true,
        contract: {
            contractNumber: '1003',
            data: { deviceModel: 'iPhone 16', modelNumber: 'ZA/A', capacity: '256GB' },
        },
    },
];

test('builds a Book1-style workbook with report rows, totals, and landscape print setup', async () => {
    const workbook = await buildStockPawnReportWorkbook(rows);
    const sheet = workbook.getWorksheet('Stock Pawn Report');

    assert.equal(sheet.getCell('A1').value, 'STOCK PAWN REPORT MDM');
    assert.equal(sheet.getCell('A1').alignment.wrapText, false);
    assert.equal(sheet.getCell('A3').value, 'ល.រ');
    assert.equal(sheet.getCell('C3').value, 'លេខកិច្ចសន្យា');
    assert.equal(sheet.getCell('E3').value, 'ប្រភេទបញ្ចាំ');
    assert.equal(sheet.getCell('B4').value, 'NEW CUSTOMER');
    assert.equal(sheet.getCell('C4').value, 'HV-HQ-0001002');
    assert.equal(sheet.getCell('C4').alignment.wrapText, false);
    assert.equal(sheet.getCell('C4').alignment.shrinkToFit, true);
    assert.equal(sheet.getRow(4).height, 26.25);
    assert.equal(sheet.getCell('E4').value, 'System Phone: iPhone 17 Pro LL/A / 512GB');
    assert.equal(sheet.getCell('E4').alignment.wrapText, false);
    assert.equal(sheet.getCell('E4').alignment.shrinkToFit, undefined);
    assert.equal(sheet.getCell('E4').font.size, sheet.getCell('B4').font.size);
    assert.ok(sheet.getColumn(3).width + sheet.getColumn(4).width >= 20);
    assert.ok(sheet.getColumn(5).width + sheet.getColumn(6).width >= 49);
    assert.equal(sheet.getCell('G4').value.toISOString(), '2026-03-02T00:00:00.000Z');
    assert.equal(sheet.getCell('I4').value, '0.1%');
    assert.equal(sheet.getCell('J4').value, '0.015%');
    assert.equal(sheet.getCell('L4').value, '6 Months');
    assert.equal(sheet.getCell('L5').value, '9 Months');
    assert.equal(sheet.getCell('M5').value, 'ដាក់ឡើងវិញ');
    assert.equal(sheet.getCell('M5').font.name, 'Khmer OS Battambang');
    assert.equal(sheet.getCell('I5').value, '10%');
    assert.equal(sheet.getCell('J5').value, '2%');
    assert.equal(sheet.getCell('A6').value, 'សរុប អតិថិជនថ្មី (1)');
    assert.equal(sheet.getCell('A6').font.name, 'Khmer OS Battambang');
    assert.equal(sheet.getCell('K6').value, 200);
    assert.equal(sheet.getCell('A7').value, 'សរុប អតិថិជនដាក់ឡើងវិញ (1)');
    assert.equal(sheet.getCell('K7').value, 300);
    assert.equal(sheet.getCell('A8').value, 'សរុបរួម (2)');
    assert.equal(sheet.getCell('K8').value, 500);
    assert.equal(sheet.getCell('I4').value, '0.1%');
    assert.equal(sheet.getCell('J4').value, '0.015%');
    assert.equal(sheet.getCell('I5').value, '10%');
    assert.equal(sheet.getCell('J5').value, '2%');
    assert.equal(sheet.getCell('C4').alignment.wrapText, false);
    assert.equal(sheet.getCell('C4').alignment.shrinkToFit, true);
    assert.equal(sheet.getCell('E4').alignment.wrapText, false);
    assert.equal(sheet.getCell('E4').alignment.shrinkToFit, undefined);
    assert.equal(sheet.getCell('E4').font.size, sheet.getCell('B4').font.size);
    assert.equal(sheet.getCell('A3').fill.fgColor.argb, 'FFF5DEB3');
    assert.equal(sheet.getCell('H3').alignment.wrapText, false);
    assert.equal(sheet.getColumn(8).width, 22);
    assert.ok(sheet.model.merges.includes('C4:D4'));
    assert.equal(sheet.pageSetup.fitToPage, false);
    assert.equal(sheet.pageSetup.scale, 100);
    assert.equal(sheet.pageSetup.printArea, undefined);
    assert.equal(sheet.getCell('B4').alignment.wrapText, false);
});

test('downloads the workbook as an .xlsx file with the selected date range', async (context) => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let exportedBlob;
    let downloadedFileName = '';

    globalThis.window = { setTimeout };
    globalThis.document = {
        createElement: () => ({
            click() {},
            set href(value) {
                this.url = value;
            },
            set download(fileName) {
                downloadedFileName = fileName;
            },
        }),
    };
    URL.createObjectURL = (blob) => {
        exportedBlob = blob;
        return 'blob:test';
    };
    URL.revokeObjectURL = () => {};
    context.after(() => {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
    });

    await exportStockPawnReportToExcel(rows, { fromDate: '2026-03-01', toDate: '2026-03-31' });

    assert.ok(exportedBlob);
    assert.equal(downloadedFileName, 'Stock_Pawn_Report_2026-03-01_to_2026-03-31.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await exportedBlob.arrayBuffer()));
    const sheet = workbook.getWorksheet('Stock Pawn Report');
    assert.equal(sheet.getCell('K8').value, 500);
    assert.equal(sheet.pageSetup.fitToPage, false);
    assert.equal(sheet.pageSetup.printArea, undefined);
});

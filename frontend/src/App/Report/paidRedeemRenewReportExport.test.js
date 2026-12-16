import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import {
    buildPaidRedeemRenewReportWorkbook,
    exportPaidRedeemRenewReportToExcel,
} from './paidRedeemRenewReportExport.js';

const rows = [
    {
        id: 'payoff',
        customerName: 'RENEW CUSTOMER',
        paymentDate: '2026-03-02',
        assetDescription: 'System Phone',
        redeemType: 'បង់ផ្តាច់',
        paymentMethod: 'Cash',
        isPayoff: true,
        principal: 300,
        interest: 30,
        systemFee: 7,
        penalty: 5,
        waived: 2,
        contract: { contractNumber: '1001' },
    },
    {
        id: 'installment',
        customerName: 'MONTHLY CUSTOMER',
        paymentDate: '2026-03-03',
        redeemDate: '2026-08-03',
        assetDescription: 'System Phone',
        redeemType: 'បង់ដើម',
        paymentMethod: 'Bank',
        isPayoff: false,
        principal: 50,
        interest: 5,
        systemFee: 3,
        penalty: 1,
        waived: 1,
        contract: { contractNumber: '1002' },
    },
];

test('exports report with date before customer and grouped headers/totals', async () => {
    const workbook = await buildPaidRedeemRenewReportWorkbook(rows);
    const sheet = workbook.getWorksheet('Paid Redeem Renew');

    assert.equal(sheet.getCell('A1').value, 'PAID / REDEEM / RENEW REPORT');
    assert.equal(sheet.getCell('A1').alignment.wrapText, false);
    assert.equal(sheet.getCell('A3').value, 'No');
    assert.equal(sheet.getCell('B3').value, 'ថ្ងៃលោះទ្រព្យ');
    assert.equal(sheet.getCell('C3').value, 'ឈ្មោះអតិថិជន');
    assert.equal(sheet.getCell('B6').value.toISOString(), '2026-03-02T00:00:00.000Z');
    assert.equal(sheet.getCell('C6').value, 'RENEW CUSTOMER');
    assert.equal(sheet.getCell('D6').value, 'HV-HQ-0001001');
    assert.equal(sheet.getCell('D6').alignment.wrapText, false);
    assert.equal(sheet.getCell('D6').alignment.shrinkToFit, undefined);
    assert.equal(sheet.getCell('E6').value, 'System Phone');
    assert.equal(sheet.getCell('F6').font.name, 'Khmer OS Battambang');
    assert.equal(sheet.getCell('A7').font.name, 'Khmer OS Battambang');
    assert.equal(sheet.getColumn(5).width, 17);
    assert.equal(sheet.getRow(6).height, 26.25);
    assert.equal(sheet.getCell('G4').alignment.wrapText, false);
    assert.equal(sheet.getCell('H4').alignment.wrapText, false);
    assert.equal(sheet.getCell('I4').value, 'System Fee');
    assert.equal(sheet.getCell('G6').value, 300);
    assert.equal(sheet.getCell('I6').value, 7);
    assert.equal(sheet.getCell('L6').value, 'Cash');
    assert.equal(sheet.getCell('A7').value, 'សរុបអតិថិជនបង់ផ្តាច់និងលោះ (1)');
    assert.equal(sheet.getCell('G7').value, 300);
    assert.equal(sheet.getCell('I7').value, 7);
    assert.equal(sheet.getCell('B8').value.toISOString(), '2026-08-03T00:00:00.000Z');
    assert.equal(sheet.getCell('I8').value, 3);
    assert.equal(sheet.getCell('A9').value, 'សរុបអតិថិជនបង់ដើម (1)');
    assert.equal(sheet.getCell('A10').value, 'សរុបរួម (2)');
    assert.equal(sheet.getCell('G10').value, 350);
    assert.equal(sheet.getCell('I10').value, 10);
    assert.ok(sheet.model.merges.includes('G3:K3'));
    assert.ok(sheet.model.merges.includes('J4:K4'));
    assert.equal(sheet.pageSetup.fitToPage, false);
    assert.equal(sheet.pageSetup.scale, 100);
    assert.equal(sheet.pageSetup.printArea, undefined);
});

test('leaves zero Paid and Waived amounts blank on detail rows but keeps numeric totals', async () => {
    const workbook = await buildPaidRedeemRenewReportWorkbook([{
        ...rows[1],
        penalty: 0,
        waived: 0,
    }]);
    const sheet = workbook.getWorksheet('Paid Redeem Renew');

    assert.equal(sheet.getCell('J7').value, '');
    assert.equal(sheet.getCell('K7').value, '');
    assert.equal(sheet.getCell('J9').value, 0);
    assert.equal(sheet.getCell('K9').value, 0);
});

test('downloads an XLSX report using the selected payment date range', async (context) => {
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

    await exportPaidRedeemRenewReportToExcel(rows, {
        fromDate: '2026-03-01',
        toDate: '2026-03-31',
    });

    assert.ok(exportedBlob);
    assert.equal(downloadedFileName, 'Paid_Redeem_Renew_Report_2026-03-01_to_2026-03-31.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await exportedBlob.arrayBuffer()));
    assert.equal(workbook.getWorksheet('Paid Redeem Renew').getCell('C6').value, 'RENEW CUSTOMER');
});

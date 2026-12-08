import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildLostUnlostReportWorkbook,
} from './lostUnlostReportExport.js';

const rows = [
    {
        id: 'lost',
        eventDate: '2026-03-02',
        eventType: 'lost',
        customerName: 'CUSTOMER',
        phoneNumber: '012345678',
        assetDescription: 'System Phone:Model X MX-1 / 128GB',
        pawnDate: '2026-01-02',
        maturityDate: '2026-06-02',
        reason: 'Could not contact customer',
        daysLate: 5,
        principalAmount: 200,
        interestAmount: 20,
        lostStatus: 1,
        unlostStatus: '',
        contract: { contractNumber: '1001' },
    },
];

test('exports Lost & Unlost grouped columns and event-specific values', async () => {
    const workbook = await buildLostUnlostReportWorkbook(rows);
    const sheet = workbook.getWorksheet('Lost Unlost Report');

    assert.equal(sheet.getCell('A1').value, 'LOST & UNLOST REPORT');
    assert.equal(sheet.getCell('A3').value, 'No');
    assert.equal(sheet.getCell('G3').value, 'ថ្ងៃខែឆ្នាំបញ្ចាំ');
    assert.equal(sheet.getCell('I3').value, 'Principal');
    assert.equal(sheet.getCell('I4').value, 'Lost');
    assert.equal(sheet.getCell('J4').value, 'Unlost');
    assert.equal(sheet.getCell('K3').value, 'Interest');
    assert.equal(sheet.getCell('M3').value, 'ចំនួនថ្ងៃយឺត');
    assert.equal(sheet.getCell('N3').value, 'Status');
    assert.equal(sheet.getCell('N4').value, 'Lost');
    assert.equal(sheet.getCell('B5').value.toISOString(), '2026-03-02T00:00:00.000Z');
    assert.equal(sheet.getCell('C5').value, 'HV-HQ-0001001');
    assert.equal(sheet.getCell('E5').value, 'System Phone:Model X MX-1 / 128GB');
    assert.equal(sheet.getCell('G5').value.toISOString(), '2026-01-02T00:00:00.000Z');
    assert.equal(sheet.getCell('P5').value, 'Could not contact customer');
    assert.equal(sheet.getCell('M5').value, 5);
    assert.equal(sheet.getCell('I5').value, 200);
    assert.equal(sheet.getCell('J5').value, '');
    assert.equal(sheet.getCell('K5').value, 20);
    assert.equal(sheet.getRow(5).height, 26.25);
    assert.equal(sheet.getCell('E5').font.name, 'Calibri');
    assert.ok(sheet.model.merges.includes('I3:J3'));
    assert.ok(sheet.model.merges.includes('N3:O3'));
    assert.equal(sheet.pageSetup.fitToPage, false);
});

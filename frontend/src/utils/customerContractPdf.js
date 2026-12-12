import purchaseTemplate from '../assets/documents/3_កិច្ចសន្យាទិញ-លក់ (SUP).pdf?url';
import rentalTemplate from '../assets/documents/4_កិច្ចសន្យាជួល (SUP).pdf?url';
import khmerFontUrl from '../assets/font/font_khmer.ttf?url';

const PDF_WIDTH = 595.32;
const PDF_HEIGHT = 841.92;
const RENDER_SCALE = 4;

const dateFields = (date) => {
  const [year, month, day] = String(date || '').split('-');
  return { year: year || '', month: month || '', day: day || '' };
};

async function loadAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load a Customer Contract PDF asset');
  return response.arrayBuffer();
}

function drawText(commands, value, x, y, width, fontSize = 9) {
  const text = String(value || '').trim();
  if (!text) return;
  commands.push({ text, x, y, width, fontSize });
}

function drawAddress(commands, record, y1, y2) {
  drawText(commands, record.currentHouse, 169, y1, 42);
  drawText(commands, record.currentStreet, 260, y1, 66);
  drawText(commands, record.currentVillage, 393, y1, 75);
  drawText(commands, record.currentCommune, 135, y2, 95);
  drawText(commands, record.currentDistrict, 277, y2, 105);
  drawText(commands, record.currentProvince, 448, y2, 95);
}

function drawCustomerDetails(commands, record, layout) {
  const birth = dateFields(record.dateOfBirth);
  const issued = dateFields(record.idIssueDate);
  drawText(commands, record.customerNameKh, layout.name.x, layout.name.y, layout.name.width, 10);
  drawText(commands, birth.day, layout.birth.dayX, layout.birth.y, 22);
  drawText(commands, birth.month, layout.birth.monthX, layout.birth.y, 22);
  drawText(commands, birth.year, layout.birth.yearX, layout.birth.y, 38);
  drawText(commands, record.idNumber, layout.id.x, layout.id.y, layout.id.width);
  drawText(commands, issued.day, layout.issue.dayX, layout.issue.y, 22);
  drawText(commands, issued.month, layout.issue.monthX, layout.issue.y, 22);
  drawText(commands, issued.year, layout.issue.yearX, layout.issue.y, 38);
  drawAddress(commands, record, layout.address.y1, layout.address.y2);
  if (layout.signed) {
    const signed = dateFields(record.signedDate);
    drawText(commands, signed.day, layout.signed.dayX, layout.signed.y, 22);
    drawText(commands, signed.month, layout.signed.monthX, layout.signed.y, 22);
    drawText(commands, signed.year, layout.signed.yearX, layout.signed.y, 40);
  }
}

const PURCHASE_LAYOUT = {
  name: { x: 169, y: 715, width: 120 },
  birth: { y: 714, dayX: 328, monthX: 380, yearX: 432 },
  id: { x: 170, y: 692, width: 95 },
  issue: { y: 692, dayX: 356, monthX: 405, yearX: 454 },
  address: { y1: 672, y2: 652 },
  signed: { y: 127, dayX: 310, monthX: 363, yearX: 414 },
};

const RENTAL_LAYOUT = {
  name: { x: 170, y: 645, width: 105 },
  birth: { y: 645, dayX: 330, monthX: 380, yearX: 430 },
  id: { x: 170, y: 616, width: 105 },
  issue: { y: 616, dayX: 330, monthX: 380, yearX: 430 },
  address: { y1: 590, y2: 568 },
};

const RENTAL_SIGNED_LAYOUT = { y: 407, dayX: 186, monthX: 255, yearX: 326 };

async function createTextOverlay(pdf, commands, pageIndex = 0) {
  const font = new FontFace('customer-contract-khmer', `url(${khmerFontUrl})`);
  await font.load();
  document.fonts.add(font);

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(PDF_WIDTH * RENDER_SCALE);
  canvas.height = Math.ceil(PDF_HEIGHT * RENDER_SCALE);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare Customer Contract text for printing');
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#111111';

  for (const command of commands) {
    let size = command.fontSize;
    context.font = `${size * RENDER_SCALE}px customer-contract-khmer`;
    while (size > 5.5 && context.measureText(command.text).width > command.width * RENDER_SCALE) {
      size -= 0.5;
      context.font = `${size * RENDER_SCALE}px customer-contract-khmer`;
    }
    const textWidth = context.measureText(command.text).width;
    const baseline = (PDF_HEIGHT - command.y) * RENDER_SCALE;
    const metrics = context.measureText(command.text);
    const ascent = metrics.actualBoundingBoxAscent || size * RENDER_SCALE;
    const descent = metrics.actualBoundingBoxDescent || 2;
    context.fillStyle = '#ffffff';
    context.fillRect(
      command.x * RENDER_SCALE - 2,
      baseline - ascent - 2,
      Math.min(command.width * RENDER_SCALE + 4, textWidth + 4),
      ascent + descent + 4,
    );
    context.fillStyle = '#111111';
    context.fillText(command.text, command.x * RENDER_SCALE, baseline);
  }

  const image = await pdf.embedPng(await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode Customer Contract text for printing'));
        return;
      }
      blob.arrayBuffer().then(resolve, reject);
    }, 'image/png');
  }));
  const page = pdf.getPages()[pageIndex];
  page.drawImage(image, { x: 0, y: 0, width: PDF_WIDTH, height: PDF_HEIGHT });
  document.fonts.delete(font);
}

export async function createCustomerContractPdf(record) {
  const { PDFDocument } = await import('pdf-lib');
  const isRental = record.contractType === 'rental';
  const template = isRental ? rentalTemplate : purchaseTemplate;
  const pdfBytes = await loadAsset(template);
  const pdf = await PDFDocument.load(pdfBytes);
  const commands = [];
  drawCustomerDetails(commands, record, isRental ? RENTAL_LAYOUT : PURCHASE_LAYOUT);
  const amount = Number(record.amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  if (isRental) {
    drawText(commands, record.phoneBrand, 126, 488, 65);
    drawText(commands, record.deviceModel, 238, 488, 114);
    drawText(commands, record.color, 405, 488, 62);
    drawText(commands, record.rentalTerm, 145, 423, 93);
    drawText(commands, record.imeiSerial, 280, 465, 150);
    drawText(commands, amount, 515, 465, 54);
    drawText(commands, record.dailyLatePenalty, 180, 341, 70);
    drawText(commands, record.amountInWords, 110, 439, 375, 9);
    if (record.defaultPeriod) drawText(commands, record.defaultPeriod, 374, 341, 90);
  } else {
    drawText(commands, record.phoneBrand, 142, 520, 75);
    drawText(commands, record.deviceModel, 249, 520, 130);
    drawText(commands, record.color, 430, 520, 75);
    drawText(commands, record.imeiSerial, 300, 499, 150);
    drawText(commands, amount, 157, 483, 58);
    drawText(commands, record.amountInWords, 218, 483, 300, 9);
  }

  await createTextOverlay(pdf, commands);
  if (isRental) {
    const signedDate = dateFields(record.signedDate);
    const signedCommands = [];
    drawText(signedCommands, signedDate.day, RENTAL_SIGNED_LAYOUT.dayX, RENTAL_SIGNED_LAYOUT.y, 22);
    drawText(signedCommands, signedDate.month, RENTAL_SIGNED_LAYOUT.monthX, RENTAL_SIGNED_LAYOUT.y, 22);
    drawText(signedCommands, signedDate.year, RENTAL_SIGNED_LAYOUT.yearX, RENTAL_SIGNED_LAYOUT.y, 40);
    await createTextOverlay(pdf, signedCommands, 1);
  }
  return pdf.save();
}

export async function openCustomerContractPdf(record) {
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('Allow pop-ups to open the printable Customer Contract');
  try {
    const bytes = await createCustomerContractPdf(record);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    tab.location.href = url;
    tab.addEventListener('pagehide', () => URL.revokeObjectURL(url), { once: true });
  } catch (error) {
    tab.close();
    throw error;
  }
}

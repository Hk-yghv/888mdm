const MAX_TITLE_LENGTH = 120;
const MAX_DOCUMENTS = 100;
const MAX_COPIES = 50;

function requestError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function normalizePrintDocumentPreset(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Print preset details must be an object');
  }
  if (typeof body.title !== 'string' || !body.title.trim()) {
    throw requestError('Preset name is required');
  }
  const title = body.title.trim();
  if (title.length > MAX_TITLE_LENGTH) {
    throw requestError(`Preset name must be ${MAX_TITLE_LENGTH} characters or fewer`);
  }
  if (!Array.isArray(body.documents) || body.documents.length < 1 || body.documents.length > MAX_DOCUMENTS) {
    throw requestError(`Select between 1 and ${MAX_DOCUMENTS} PDF documents`);
  }

  const seenFileNames = new Set();
  const documents = body.documents.map((document) => {
    if (!document || typeof document.fileName !== 'string') {
      throw requestError('Each selected PDF must have a valid file name');
    }
    const fileName = document.fileName.trim();
    if (!/^[^\\/]+\.pdf$/i.test(fileName) || fileName.length > 255) {
      throw requestError(`Invalid PDF file name: ${fileName}`);
    }
    if (seenFileNames.has(fileName)) {
      throw requestError(`PDF "${fileName}" was selected more than once`);
    }
    seenFileNames.add(fileName);

    const copies = Number(document.copies);
    if (!Number.isSafeInteger(copies) || copies < 1 || copies > MAX_COPIES) {
      throw requestError(`Copies for "${fileName}" must be between 1 and ${MAX_COPIES}`);
    }
    return { fileName, copies };
  });

  return { title, normalizedTitle: title.toLowerCase(), documents };
}

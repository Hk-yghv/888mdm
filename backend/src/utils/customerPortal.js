import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

export const CUSTOMER_PORTAL_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function getSessionSecret(secret = process.env.CUSTOMER_PORTAL_SESSION_SECRET || process.env.ACCOUNT_SESSION_SECRET || '') {
  if (secret.length < 32) {
    const error = new Error('CUSTOMER_PORTAL_SESSION_SECRET or ACCOUNT_SESSION_SECRET must contain at least 32 characters');
    error.status = 503;
    throw error;
  }
  return secret;
}

function signPayload(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createCustomerPortalQrToken() {
  return randomBytes(32).toString('base64url');
}

export function hashCustomerPortalToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function getEncryptionKey(secret) {
  return createHash('sha256').update(getSessionSecret(secret)).digest();
}

export function encryptCustomerPortalToken(token, { secret } = {}) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}

export function decryptCustomerPortalToken(encryptedToken, { secret } = {}) {
  if (typeof encryptedToken !== 'string') throw new Error('Stored Customer QR data is invalid');
  const [encodedIv, encodedTag, encodedCiphertext, extra] = encryptedToken.split('.');
  if (!encodedIv || !encodedTag || !encodedCiphertext || extra) {
    throw new Error('Stored Customer QR data is invalid');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(secret),
    Buffer.from(encodedIv, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function createCustomerPortalSession(credential, {
  now = Date.now(),
  secret,
} = {}) {
  const sessionSecret = getSessionSecret(secret);
  const payload = Buffer.from(JSON.stringify({
    sub: String(credential._id),
    version: Number(credential.sessionVersion) || 0,
    exp: Math.floor(now / 1000) + CUSTOMER_PORTAL_SESSION_TTL_SECONDS,
  })).toString('base64url');
  return `${payload}.${signPayload(payload, sessionSecret)}`;
}

export function verifyCustomerPortalSession(token, {
  now = Date.now(),
  secret,
} = {}) {
  if (typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = Buffer.from(signPayload(payload, getSessionSecret(secret)));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof session.sub !== 'string'
      || !Number.isInteger(session.version)
      || !Number.isInteger(session.exp)
      || session.exp <= Math.floor(now / 1000)
    ) return null;
    return session;
  } catch {
    return null;
  }
}

function publicPaymentMethod(value) {
  const paymentMethod = String(value || '').trim();
  return /cash|សាច់ប្រាក់/i.test(paymentMethod)
    ? 'Cash'
    : /^(tt|transfer)$/i.test(paymentMethod)
      ? 'TT'
      : paymentMethod ? 'Bank' : '';
}

function publicPayment(payment = {}) {
  return {
    date: payment.date || payment.recordedAt || '',
    time: payment.time || '',
    amount: payment.paymentAmount ?? payment.amount ?? 0,
    type: payment.kind || payment.paymentType || '',
    status: payment.status || payment.paymentStatus || '',
    receipt: payment.orReceipt || payment.reference || '',
    paymentMethod: publicPaymentMethod(payment.paymentMethod || payment.payBy || payment.method),
    kind: payment.kind || '',
    paymentType: payment.paymentType || '',
    penaltyAmount: payment.penaltyAmount ?? 0,
    otherAmount: payment.otherAmount ?? payment.other ?? 0,
    isErasedPhone: /\berase phone\b/i.test(String(payment.comment || '')),
    allocations: Array.isArray(payment.allocations)
      ? payment.allocations.map((allocation) => ({
        month: allocation.month,
        amount: allocation.amount,
      }))
      : [],
    ...(payment.penaltyDays !== undefined ? { penaltyDays: payment.penaltyDays } : {}),
    ...(payment.checkedDate ? { checkedDate: payment.checkedDate } : {}),
  };
}

export function serializeCustomerPortalContracts(contracts, { dailyPenaltyAmount = 1 } = {}) {
  return contracts.map((contract) => {
    const data = contract.data || {};
    const registrationDate = contract.registrationDate
      && typeof contract.registrationDate === 'object'
      && !(contract.registrationDate instanceof Date)
      ? contract.registrationDate.date || ''
      : contract.registrationDate || '';
    const scheduleRows = Array.isArray(contract.paymentSchedule?.rows)
      ? contract.paymentSchedule.rows
      : [];
    const principalAmount = data.pawnPrice
      ?? data.loanAmount
      ?? contract.paymentSchedule?.amount
      ?? contract.disbursement?.amount
      ?? 0;
    const serviceRate = contract.paymentSchedule?.principalInstallmentRate ?? data.principal ?? 0;
    return {
      id: String(contract._id),
      contractNumber: contract.contractNumber || '',
      status: contract.status || '',
      redemption: contract.redemption ? {
        status: contract.redemption.status || '',
        type: contract.redemption.type || '',
        redeemedAt: contract.redemption.redeemedAt || null,
      } : null,
      createdAt: contract.createdAt || null,
      registrationDate,
      dailyPenaltyAmount,
      disbursement: contract.disbursement ? {
        date: contract.disbursement.date || contract.disbursement.recordedAt || '',
        time: contract.disbursement.time || '',
        amount: contract.disbursement.amount ?? 0,
        receipt: contract.disbursement.dvReceipt || '',
        paymentMethod: publicPaymentMethod(
          contract.disbursement.paymentMethod2
          || contract.paymentMethod2,
        ),
      } : null,
      data: {
        customerId: data.customerId || '',
        nameEn: data.nameEn || '',
        nameKh: data.nameKh || '',
        gender: data.gender || '',
        dob: data.dob || '',
        phones: data.phones || data.phone || data.telephone || [],
        idType: data.idType || '',
        idNumber: data.idNumber || '',
        relativePhones: Array.isArray(data.relativePhones) ? data.relativePhones : [],
        currentHouse: data.currentHouse || '',
        currentStreet: data.currentStreet || '',
        currentVillage: data.currentVillage || '',
        currentCommune: data.currentCommune || '',
        currentDistrict: data.currentDistrict || '',
        currentProvince: data.currentProvince || '',
        birthHouse: data.birthHouse || '',
        birthStreet: data.birthStreet || '',
        birthVillage: data.birthVillage || '',
        birthCommune: data.birthCommune || '',
        birthDistrict: data.birthDistrict || '',
        birthProvince: data.birthProvince || '',
        brand: data.brand || '',
        subBrand: data.subBrand || '',
        product: data.product || '',
        deviceModel: data.deviceModel || '',
        modelNumber: data.modelNumber || '',
        version: data.version || '',
        color: data.color || '',
        capacity: data.capacity || '',
        serialNumber: data.serialNumber || '',
        imei: data.imei || '',
        principal: principalAmount,
        serviceRate,
        interestRate: data.interestRate ?? 0,
        term: data.term || '',
        frequency: data.frequency || data.frequencyCode || '',
      },
      paymentSchedule: {
        amount: contract.paymentSchedule?.amount ?? null,
        principalInstallmentRate: contract.paymentSchedule?.principalInstallmentRate ?? null,
        interestRate: contract.paymentSchedule?.interestRate ?? null,
        termMonths: contract.paymentSchedule?.termMonths ?? null,
        termPeriods: contract.paymentSchedule?.termPeriods ?? null,
        rows: scheduleRows.map((row, index) => ({
          month: row.month || index + 1,
          dueDate: row.dueDate || '',
          principal: row.principal ?? 0,
          interest: row.interest ?? 0,
          total: row.total ?? row.totalDueMonth ?? row.amount ?? 0,
          customerPaid: row.customerPaid ?? 0,
          penaltyDays: row.penaltyDays ?? 0,
          penaltyWaivedDays: row.penaltyWaivedDays ?? 0,
          penalty: row.penalty ?? 0,
          status: row.status || (row.paidDate ? 'Paid' : 'Pending'),
          paidDate: row.paidDate || '',
          payments: (Array.isArray(row.payments) ? row.payments : []).map(publicPayment),
        })),
      },
    };
  });
}

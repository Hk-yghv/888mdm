import CustomerPortalTelegramChallenge from '../models/CustomerPortalTelegramChallenge.js';
import CustomerPortalTelegramLink from '../models/CustomerPortalTelegramLink.js';
import CustomerPortalCredential from '../models/CustomerPortalCredential.js';
import Contract from '../models/Contract.js';
import { runWithTenantContext } from '../middleware/tenantContext.js';
import {
  CUSTOMER_PORTAL_ELIGIBLE_CONTRACT_FILTER,
  getCustomerPortalTenantContext,
  normalizeCustomerPhone,
} from '../utils/customerPortalEligibility.js';

const BOT_TOKEN_ENV = 'CUSTOMER_TELEGRAM_BOT_TOKEN';
const MINI_APP_URL_ENV = 'CUSTOMER_TELEGRAM_MINI_APP_URL';

function getBotToken() {
  return process.env[BOT_TOKEN_ENV]?.trim() || '';
}

function getMiniAppUrl() {
  const value = process.env[MINI_APP_URL_ENV]?.trim() || '';
  if (!value) {
    const error = new Error(`${MINI_APP_URL_ENV} must be configured when ${BOT_TOKEN_ENV} is set`);
    error.status = 503;
    throw error;
  }
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') {
    const error = new Error(`${MINI_APP_URL_ENV} must use HTTPS`);
    error.status = 503;
    throw error;
  }
  return url.toString();
}

async function telegramApi(method, payload, { signal } = {}) {
  const token = getBotToken();
  if (!token) {
    const error = new Error(`${BOT_TOKEN_ENV} is not configured`);
    error.status = 503;
    throw error;
  }
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  const result = await response.json();
  if (!response.ok || result.ok !== true) {
    const error = new Error(`Telegram Bot API ${method} failed: ${result.description || response.statusText}`);
    error.status = 502;
    throw error;
  }
  return result.result;
}

async function sendLoginButton(chatId, text = 'ចុច Login ដើម្បីបើក Customer Mini App។') {
  return telegramApi('sendMessage', {
    chat_id: chatId,
    text,
    reply_markup: {
      inline_keyboard: [[{
        text: 'Login',
        web_app: { url: getMiniAppUrl() },
      }]],
    },
  });
}

async function setRestartMenuButton() {
  return telegramApi('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: 'ចាប់ផ្តើមឡើងវិញ',
      web_app: { url: getMiniAppUrl() },
    },
  });
}

export async function requestCustomerPortalContact(telegramUserId) {
  return telegramApi('sendMessage', {
    chat_id: telegramUserId,
    text: 'សូមចុចប៊ូតុងខាងក្រោម ដើម្បីចែករំលែកលេខទូរស័ព្ទរបស់គណនី Telegram នេះ។',
    reply_markup: {
      keyboard: [[{ text: 'ចែករំលែកលេខទូរស័ព្ទ', request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    },
  });
}

function contractScopeFilter(customerId) {
  return {
    'data.customerId': customerId,
    ...CUSTOMER_PORTAL_ELIGIBLE_CONTRACT_FILTER,
  };
}

async function handleContact(message) {
  const from = message.from;
  const contact = message.contact;
  if (!from?.id || !contact?.phone_number || String(contact.user_id) !== String(from.id)) {
    await telegramApi('sendMessage', {
      chat_id: from?.id,
      text: 'សូមប្រើប៊ូតុងចែករំលែកលេខទូរស័ព្ទរបស់អ្នកផ្ទាល់។',
      reply_markup: { remove_keyboard: true },
    });
    return;
  }

  const challenge = await CustomerPortalTelegramChallenge.findOne({
    telegramUserId: String(from.id),
    status: 'pending_contact',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 }).exec();
  if (!challenge) {
    await sendLoginButton(from.id, 'សំណើ Login ផុតកំណត់ហើយ។ សូមបើក Login ម្ដងទៀត។');
    return;
  }

  if (challenge.credentialId) {
    const credential = await CustomerPortalCredential.findOne({
      _id: challenge.credentialId,
      revokedAt: null,
    }).select('_id').lean().exec();
    if (!credential) {
      await CustomerPortalTelegramChallenge.deleteOne({ _id: challenge._id }).exec();
      await sendLoginButton(from.id, 'Customer Portal QR នេះត្រូវបានបិទហើយ។ សូមស្នើ QR ថ្មី។');
      return;
    }
  }

  const normalizedPhone = normalizeCustomerPhone(contact.phone_number);
  if (!challenge.phoneNumbers.includes(normalizedPhone)) {
    await telegramApi('sendMessage', {
      chat_id: from.id,
      text: 'លេខទូរស័ព្ទនេះមិនត្រូវនឹងព័ត៌មានអតិថិជនទេ។ សូមចែករំលែកលេខដែលបានចុះក្នុងកិច្ចសន្យា ឬទាក់ទងបុគ្គលិក។',
    });
    await requestCustomerPortalContact(String(from.id));
    return;
  }

  const scope = getCustomerPortalTenantContext({
    brandId: challenge.brandId,
    subBrandIds: challenge.subBrandIds,
  });
  const updated = await runWithTenantContext(scope, () => Contract.updateMany(
    contractScopeFilter(challenge.customerId),
    {
      $set: {
        'data.telegramUid': String(from.id),
        'data.telegramPhone': contact.phone_number,
      },
    },
  ).exec());
  if (updated.matchedCount === 0) {
    await CustomerPortalTelegramChallenge.deleteOne({ _id: challenge._id }).exec();
    await sendLoginButton(from.id, 'សិទ្ធិគណនីនេះបានផ្លាស់ប្ដូរ។ សូមស្នើ Login ម្ដងទៀត។');
    return;
  }

  await CustomerPortalTelegramLink.findOneAndUpdate(
    { telegramUserId: String(from.id) },
    {
      $set: {
        customerId: challenge.customerId,
        brandId: challenge.brandId,
        subBrandIds: challenge.subBrandIds,
        phone: contact.phone_number,
        active: true,
      },
      $inc: { sessionVersion: 1 },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
  ).exec();
  challenge.status = 'completed';
  await challenge.save();
  await sendLoginButton(from.id, 'បានបញ្ជាក់គណនីរួចរាល់។ ចុចប៊ូតុងខាងក្រោមដើម្បីបើក Mini App។');
}

async function handleUpdate(update) {
  const message = update.message;
  if (!message?.from?.id || message.chat?.type !== 'private') return;
  if (message.text && /^\/start(?:@\w+)?(?:\s|$)/i.test(message.text)) {
    await sendLoginButton(message.chat.id);
    return;
  }
  if (message.contact) await handleContact(message);
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function startCustomerPortalTelegramBot() {
  if (!getBotToken()) return async () => {};
  getMiniAppUrl();
  if (typeof fetch !== 'function') throw new Error('Node.js fetch support is required for the Telegram Mini App bot');

  await setRestartMenuButton();
  await telegramApi('deleteWebhook', { drop_pending_updates: false });
  const bot = await telegramApi('getMe', {});
  console.log(`Customer Portal Telegram Bot enabled: @${bot.username}`);
  let stopping = false;
  let offset = 0;
  let activeRequest;

  const polling = (async () => {
    while (!stopping) {
      activeRequest = new AbortController();
      try {
        const updates = await telegramApi('getUpdates', {
          offset,
          timeout: 25,
          allowed_updates: ['message'],
        }, { signal: activeRequest.signal });
        for (const update of updates) {
          offset = update.update_id + 1;
          try {
            await handleUpdate(update);
          } catch (error) {
            console.error('Customer Portal Telegram update failed:', error.message);
          }
        }
      } catch (error) {
        if (!stopping) {
          console.error('Customer Portal Telegram polling failed:', error.message);
          await wait(1500);
        }
      }
    }
  })();

  return async () => {
    stopping = true;
    activeRequest?.abort();
    await polling;
  };
}

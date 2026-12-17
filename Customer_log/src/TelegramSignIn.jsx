import { useEffect, useState } from 'react';
import QrScanner from 'qr-scanner';
import Icon from './Icon';
import { getCustomerPortalToken } from './qrToken';
import {
  cancelTelegramCustomer,
  confirmTelegramCustomer,
  getTelegramPortalSession,
  lookupTelegramCustomer,
} from './api';

function showError(error) {
  return error?.message || 'មិនអាចបញ្ជាក់អតិថិជនបានទេ។ សូមសាកល្បងម្ដងទៀត។';
}

export default function TelegramSignIn({ error: initialError = '', onAuthenticated }) {
  const [method, setMethod] = useState('qr');
  const [customerId, setCustomerId] = useState('');
  const [candidate, setCandidate] = useState(null);
  const [challengeId, setChallengeId] = useState('');
  const [waitingForContact, setWaitingForContact] = useState(false);
  const [readingQr, setReadingQr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(initialError);

  useEffect(() => {
    if (!waitingForContact) return undefined;
    let active = true;
    const timer = window.setInterval(async () => {
      if (!active) return;
      try {
        const session = await getTelegramPortalSession();
        if (active && session.authenticated) {
          active = false;
          onAuthenticated();
        }
      } catch (requestError) {
        if (active) {
          setError(showError(requestError));
          if (requestError.status === 401) active = false;
        }
      }
    }, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [waitingForContact, onAuthenticated]);

  const showCandidate = async (input) => {
    setSubmitting(true);
    setError('');
    try {
      const result = await lookupTelegramCustomer(input);
      setCandidate(result.customer);
      setChallengeId(result.challengeId);
      setWaitingForContact(false);
    } catch (requestError) {
      setError(showError(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const readQr = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.type !== 'image/jpeg') {
      setError('សូមជ្រើសរូប QR ជា JPG/JPEG។');
      return;
    }

    setReadingQr(true);
    setError('');
    try {
      const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
      await showCandidate({ token: getCustomerPortalToken(result.data) });
    } catch (requestError) {
      setError(requestError.message || 'រកមិនឃើញ QR Code ក្នុងរូប JPG នេះទេ។');
    } finally {
      setReadingQr(false);
    }
  };

  const submitCustomerId = async (event) => {
    event.preventDefault();
    await showCandidate({ customerId: customerId.trim() });
  };

  const confirm = async () => {
    setSubmitting(true);
    setError('');
    try {
      await confirmTelegramCustomer(challengeId);
      setWaitingForContact(true);
    } catch (requestError) {
      setError(showError(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const retry = async () => {
    if (challengeId) {
      try {
        await cancelTelegramCustomer(challengeId);
      } catch (requestError) {
        setError(showError(requestError));
        return;
      }
    }
    setCandidate(null);
    setChallengeId('');
    setWaitingForContact(false);
    setError('');
  };

  return (
    <main className="sign-in-screen">
      <section className="sign-in-card telegram-sign-in-card">
        <div className="portal-mark"><Icon name="customer" size={29} /></div>
        <p className="eyebrow">CUSTOMER MINI APP</p>
        <h1>ចូលគណនីអតិថិជន</h1>
        {!candidate && (
          <>
            <p className="muted">ត្រូវមាន Activated ឬ Redeem/Renew ដែលបានបញ្ជាក់ ដើម្បីបន្ត។</p>
            <div className="telegram-login-options" role="group" aria-label="វិធីស្វែងរកអតិថិជន">
              <button
                type="button"
                className={method === 'qr' ? 'telegram-option-active' : ''}
                onClick={() => { setMethod('qr'); setError(''); }}
              >
                តាម QR JPG
              </button>
              <button
                type="button"
                className={method === 'customerId' ? 'telegram-option-active' : ''}
                onClick={() => { setMethod('customerId'); setError(''); }}
              >
                តាម Customer ID
              </button>
            </div>
            {method === 'qr' ? (
              <label className={`upload-button telegram-upload ${readingQr || submitting ? 'upload-button-disabled' : ''}`}>
                <span>{readingQr ? 'កំពុងអាន QR…' : 'ជ្រើសរូប QR JPG'}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,image/jpeg"
                  aria-label="ជ្រើសរូប QR JPG"
                  disabled={readingQr || submitting}
                  onChange={readQr}
                />
              </label>
            ) : (
              <form className="telegram-customer-id-form" onSubmit={submitCustomerId}>
                <label htmlFor="telegram-customer-id">Customer ID</label>
                <input
                  id="telegram-customer-id"
                  autoComplete="off"
                  value={customerId}
                  onChange={(event) => setCustomerId(event.target.value)}
                  maxLength={100}
                  required
                />
                <button type="submit" className="install-button" disabled={submitting || !customerId.trim()}>
                  {submitting ? 'កំពុងពិនិត្យ…' : 'បន្ត'}
                </button>
              </form>
            )}
          </>
        )}

        {candidate && !waitingForContact && (
          <div className="telegram-customer-confirmation">
            <p className="muted">សូមពិនិត្យព័ត៌មានខាងក្រោម មុនពេលបន្ត។</p>
            <dl>
              <div><dt>Customer ID</dt><dd>{candidate.customerId}</dd></div>
              {candidate.name && <div><dt>ឈ្មោះ</dt><dd>{candidate.name}</dd></div>}
              {candidate.contractNumber && <div><dt>កិច្ចសន្យា</dt><dd>{candidate.contractNumber}</dd></div>}
              {(candidate.product || candidate.deviceModel) && (
                <div><dt>ឧបករណ៍</dt><dd>{[candidate.product, candidate.deviceModel].filter(Boolean).join(' · ')}</dd></div>
              )}
              {candidate.phoneHint && <div><dt>លេខទូរស័ព្ទ</dt><dd>•••• {candidate.phoneHint}</dd></div>}
              {candidate.redemptionType && <div><dt>ប្រភេទ</dt><dd>{candidate.redemptionType}</dd></div>}
              <div><dt>ស្ថានភាព</dt><dd>{candidate.status}</dd></div>
            </dl>
            <button type="button" className="install-button" onClick={confirm} disabled={submitting}>
              {submitting ? 'កំពុងស្នើសុំ…' : 'បញ្ជាក់ និងស្នើលេខទូរស័ព្ទ'}
            </button>
            <button type="button" className="text-button telegram-retry-button" onClick={retry} disabled={submitting}>
              ត្រឡប់ទៅសាកល្បងម្ដងទៀត
            </button>
          </div>
        )}

        {waitingForContact && (
          <div className="telegram-contact-pending" role="status">
            <p>បានផ្ញើសំណើទៅ Telegram bot ហើយ។ សូមត្រឡប់ទៅ chat ជាមួយ bot ហើយចុច “ចែករំលែកលេខទូរស័ព្ទ”។</p>
            <p className="muted">លេខទូរស័ព្ទត្រូវតែដូចនឹងលេខដែលបានចុះក្នុងកិច្ចសន្យា។ Telegram account ID នឹងទទួលដោយស្វ័យប្រវត្តិ។</p>
            <button
              type="button"
              className="text-button"
              onClick={() => window.Telegram?.WebApp?.close()}
            >
              ត្រឡប់ទៅ bot
            </button>
            <p className="muted">យើងកំពុងរង់ចាំការបញ្ជាក់…</p>
            <button type="button" className="text-button" onClick={retry}>បោះបង់ និងសាកល្បងម្ដងទៀត</button>
          </div>
        )}
        {error && <p className="error-message" role="alert">{error}</p>}
      </section>
    </main>
  );
}

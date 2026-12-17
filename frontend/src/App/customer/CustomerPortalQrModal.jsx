import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { FaBan, FaDownload, FaQrcode, FaSyncAlt } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import {
  createCustomerPortalCredential,
  getCustomerPortalCredential,
  revokeCustomerPortalCredential,
} from '../../services/customerPortal';

function getPortalLoginUrl(qrPayload) {
  const configuredUrl = import.meta.env.VITE_CUSTOMER_PORTAL_URL;
  const defaultOrigin = import.meta.env.DEV
    ? `${window.location.protocol}//${window.location.hostname}:5174`
    : window.location.origin;
  const url = new URL(configuredUrl || '/customer_log/', defaultOrigin);
  url.searchParams.set('qr', qrPayload);
  return url.toString();
}

export default function CustomerPortalQrModal({ customerId, onClose }) {
  const [portalLoginUrl, setPortalLoginUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState('');
  const [revoking, setRevoking] = useState(false);

  const generateQr = useCallback(async (regenerate = false) => {
    setLoading(true);
    setError('');
    setRevoked(false);
    try {
      const currentCredential = regenerate
        ? { active: false }
        : await getCustomerPortalCredential(customerId);
      const qrPayload = currentCredential.active
        ? currentCredential.qrPayload
        : await createCustomerPortalCredential(customerId);
      setPortalLoginUrl(getPortalLoginUrl(qrPayload));
    } catch (requestError) {
      setError(requestError.message || 'Could not create the Customer QR code');
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    generateQr();
  }, [generateQr]);

  const revokeQr = async () => {
    if (!window.confirm('Revoke this QR code and sign out all devices using it?')) return;
    setRevoking(true);
    setError('');
    try {
      await revokeCustomerPortalCredential(customerId);
      setPortalLoginUrl('');
      setRevoked(true);
    } catch (requestError) {
      setError(requestError.message || 'Could not revoke Customer QR access');
    } finally {
      setRevoking(false);
    }
  };

  const downloadQr = async () => {
    const svg = document.getElementById('customer-portal-qr');
    if (!(svg instanceof SVGElement)) {
      setError('Could not prepare the Customer QR download');
      return;
    }
    const source = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Could not render the Customer QR image'));
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1024;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create the Customer QR image');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.96));
      if (!jpeg) throw new Error('Could not convert the Customer QR image to JPEG');
      const jpegUrl = URL.createObjectURL(jpeg);
      const link = document.createElement('a');
      link.href = jpegUrl;
      link.download = `customer-${customerId}-portal-qr.jpg`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(jpegUrl), 1000);
    } catch (downloadError) {
      setError(downloadError.message || 'Could not prepare the Customer QR download');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-portal-qr-title"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="customer-portal-qr-title" className="text-lg font-bold text-slate-900">Customer Portal QR</h2>
            <p className="mt-1 text-sm text-slate-500">Customer ID: {customerId}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close QR code dialog" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <MdClose className="text-xl" />
          </button>
        </div>

        {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

        <div className="flex min-h-64 items-center justify-center rounded-xl bg-slate-50 p-4">
          {loading ? (
            <p className="text-sm text-slate-500">Creating a secure QR code…</p>
          ) : revoked ? (
            <div className="text-center text-slate-600">
              <FaBan className="mx-auto mb-2 text-3xl text-slate-400" />
              <p className="font-semibold">Portal access has been revoked.</p>
            </div>
          ) : portalLoginUrl ? (
            <QRCodeSVG
              id="customer-portal-qr"
              value={portalLoginUrl}
              size={256}
              level="H"
              includeMargin
              bgColor="#ffffff"
              fgColor="#111827"
              role="img"
              aria-label={`Reusable Customer Portal QR for ${customerId}`}
              className="h-64 w-64 max-w-full rounded-lg bg-white"
            />
          ) : (
            <div className="text-center text-slate-600">
              <FaQrcode className="mx-auto mb-2 text-3xl text-slate-400" />
              <p>Generate a QR code to let this customer sign in.</p>
            </div>
          )}
        </div>

        <p className="mt-3 text-xs leading-5 text-amber-800">
          Anyone with this QR image can view this customer’s contract and payment information. It remains active until you regenerate or revoke it.
        </p>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {portalLoginUrl && !revoked && (
            <button
              type="button"
              onClick={downloadQr}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FaDownload /> Download
            </button>
          )}
          {!revoked && (
            <button
              type="button"
              onClick={() => generateQr(true)}
              disabled={loading || revoking}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-800 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-900 disabled:opacity-60"
            >
              <FaSyncAlt /> {portalLoginUrl ? 'Regenerate' : 'Create QR'}
            </button>
          )}
          {portalLoginUrl && !revoked && (
            <button
              type="button"
              onClick={revokeQr}
              disabled={revoking || loading}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              <FaBan /> {revoking ? 'Revoking…' : 'Revoke'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';

function getCameraErrorMessage(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'សូមអនុញ្ញាតឱ្យ Browser ប្រើកាមេរ៉ា ហើយសាកល្បងម្ដងទៀត។';
    case 'NotFoundError':
      return 'រកមិនឃើញកាមេរ៉ានៅលើឧបករណ៍នេះទេ។ អ្នកអាចជ្រើសរូប QR ជំនួសបាន។';
    case 'NotReadableError':
      return 'កាមេរ៉ាកំពុងត្រូវបានប្រើដោយកម្មវិធីផ្សេង។ សូមបិទកម្មវិធីនោះហើយសាកល្បងម្ដងទៀត។';
    default:
      return 'មិនអាចបើកកាមេរ៉ាបានទេ។ អ្នកអាចជ្រើសរូប QR ជំនួសបាន។';
  }
}

function CameraScanner({ onDecoded, onClose }) {
  const videoRef = useRef(null);
  const [cameraError, setCameraError] = useState('');
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    let active = true;
    let scanner;

    try {
      scanner = new QrScanner(
        videoRef.current,
        (result) => {
          if (!active) return;
          active = false;
          scanner.stop();
          onDecoded(result.data);
        },
        { preferredCamera: 'environment', returnDetailedScanResult: true },
      );
    } catch (error) {
      setCameraError(getCameraErrorMessage(error));
      setStarting(false);
      return undefined;
    }

    scanner.start()
      .then(() => {
        if (active) setStarting(false);
      })
      .catch((error) => {
        if (!active) return;
        setCameraError(getCameraErrorMessage(error));
        setStarting(false);
      });

    return () => {
      active = false;
      scanner.destroy();
    };
  }, [onDecoded]);

  return (
    <div
      className="scanner-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="scanner-dialog" role="dialog" aria-modal="true" aria-labelledby="qr-scanner-title">
        <div className="scanner-heading">
          <div>
            <p className="eyebrow">CUSTOMER PORTAL</p>
            <h2 id="qr-scanner-title">ស្កេន QR Code</h2>
          </div>
          <button type="button" className="scanner-close" onClick={onClose} aria-label="បិទកាមេរ៉ា">×</button>
        </div>
        <div className="scanner-video-wrap">
          <video ref={videoRef} autoPlay muted playsInline aria-label="Camera QR scanner" />
          {starting && !cameraError && <p className="scanner-status">កំពុងបើកកាមេរ៉ា…</p>}
        </div>
        {cameraError
          ? <p className="error-message" role="alert">{cameraError}</p>
          : <p className="scanner-help">ដាក់ QR Code ឱ្យនៅចំកណ្ដាលស៊ុម។</p>}
        <button type="button" className="secondary-button" onClick={onClose}>បិទ</button>
      </section>
    </div>
  );
}

export default function QrSignIn({ onDecoded }) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [readingImage, setReadingImage] = useState(false);
  const [error, setError] = useState('');

  const handleDecoded = useCallback((value) => {
    setError('');
    setCameraOpen(false);
    onDecoded(value);
  }, [onDecoded]);

  const readImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setReadingImage(true);
    setError('');
    try {
      const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
      handleDecoded(result.data);
    } catch {
      setError('រកមិនឃើញ QR Code ក្នុងរូបនេះទេ។ សូមជ្រើសរូបច្បាស់ដែលបង្ហាញ QR ពេញ។');
    } finally {
      setReadingImage(false);
    }
  };

  return (
    <>
      <div className="qr-sign-in-actions">
        <button type="button" className="install-button" onClick={() => { setError(''); setCameraOpen(true); }}>
          ស្កេន QR ដោយកាមេរ៉ា
        </button>
        <label className={`upload-button ${readingImage ? 'upload-button-disabled' : ''}`}>
          <span>{readingImage ? 'កំពុងអានរូប…' : 'ជ្រើសរូប QR ពីទូរស័ព្ទ'}</span>
          <input
            type="file"
            accept="image/*"
            aria-label="ជ្រើសរូបភាព QR Code"
            disabled={readingImage}
            onChange={readImage}
          />
        </label>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {cameraOpen && <CameraScanner onDecoded={handleDecoded} onClose={() => setCameraOpen(false)} />}
    </>
  );
}

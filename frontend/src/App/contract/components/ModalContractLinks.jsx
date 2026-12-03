import { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';

const EMPTY_FIELDS = {
  facebookUid: '',
  facebookLink: '',
  telegramUid: '',
  telegramPhone: '',
  urlFile: '',
};

export default function ModalContractLinks({ isOpen, onClose, onSave, contract, error }) {
  const [activePage, setActivePage] = useState('facebook');
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSaving, setIsSaving] = useState(false);
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const data = contract?.data || {};
    setActivePage('facebook');
    setFields({
      facebookUid: data.facebookUid || data.facebook || '',
      facebookLink: data.facebookLink || '',
      telegramUid: data.telegramUid || data.telegram || '',
      telegramPhone: data.telegramPhone || '',
      urlFile: data.urlFile || '',
    });
  }, [isOpen, contract]);

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      setIsClosing(false);
    } else if (isRendered) {
      setIsClosing(true);
      const timer = window.setTimeout(() => {
        setIsRendered(false);
        setIsClosing(false);
      }, 180);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, isRendered]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isRendered) return null;

  const handleClose = () => {
    if (!isSaving) onClose();
  };

  const activeFields = activePage === 'facebook'
    ? [
      { key: 'facebookUid', label: 'Facebook UID', placeholder: 'Enter Facebook UID' },
      { key: 'facebookLink', label: 'Facebook Link', placeholder: 'Enter Facebook profile or page link' },
    ]
    : activePage === 'telegram'
      ? [
      { key: 'telegramUid', label: 'Telegram UID', placeholder: 'Enter Telegram UID' },
      { key: 'telegramPhone', label: 'Telegram Phone Number', placeholder: 'Enter Telegram phone number' },
      ]
      : [
        { key: 'urlFile', label: 'URL File', placeholder: 'Enter file URL' },
      ];

  const updateField = (key, value) => {
    setFields((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (section) => {
    setIsSaving(true);
    try {
      const saved = await onSave({ section, ...fields });
      if (saved) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Customer Links</h2>
            <p className="mt-1 text-xs text-gray-500">{contract?.data?.nameEn || contract?.data?.nameKh || 'Contract'}</p>
          </div>
          <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-full p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close">
            <MdClose className="text-xl" />
          </button>
        </div>

        <div className="border-b border-gray-200 px-5 pt-4">
          <div className="flex gap-2">
            {['facebook', 'telegram', 'urlFile'].map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => {
                  setActivePage(page);
                }}
                className={`rounded-t-md border-b-2 px-4 py-2 text-sm font-medium cursor-pointer ${
                  activePage === page
                    ? 'border-blue-900 text-blue-900'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                {page === 'facebook' ? 'Facebook' : page === 'telegram' ? 'Telegram' : 'URL File'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 px-5 py-5">
          {activeFields.map((field) => (
            <label key={field.key} className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">{field.label}</span>
              <input
                type="text"
                value={fields[field.key]}
                onChange={(event) => updateField(field.key, event.target.value)}
                placeholder={field.placeholder}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </label>
          ))}
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-4">
          <button type="button" onClick={handleClose} disabled={isSaving} className="rounded-md border border-gray-300 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer">
            Close
          </button>
          <button type="button" onClick={() => handleSave(activePage)} disabled={isSaving} className="rounded-md border border-blue-900 px-4 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-50 cursor-pointer">
            {isSaving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={() => handleSave('all')} disabled={isSaving} className="rounded-md bg-blue-950 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer">
            {isSaving ? 'Saving…' : 'Save All'}
          </button>
        </div>
      </div>
    </div>
  );
}

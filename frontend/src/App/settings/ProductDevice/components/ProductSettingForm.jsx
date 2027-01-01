import { useRef, useState } from 'react';
import { FaPlus } from 'react-icons/fa';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import { FIELDS, getSettingLabel, labelClass, textInputClass } from './productDeviceConfig';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const createThumbnail = (imageData) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
        try {
            const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
            if (!longestSide) throw new Error('The selected file is not a valid image');
            const scale = Math.min(1, 128 / longestSide);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.75));
        } catch (error) {
            reject(error);
        }
    };
    image.onerror = () => reject(new Error('Could not generate an image preview'));
    image.src = imageData;
});

const ProductSettingForm = ({
    activeTab,
    editingSetting,
    formValues,
    formError,
    dependencyError,
    saving,
    canSave,
    loading,
    loadingDependencies,
    getFieldOptions,
    onChange,
    onValidationError,
    onClose,
    onSubmit,
}) => {
    const [readingImage, setReadingImage] = useState(false);
    const readingImageRef = useRef(false);

    const processImageFile = async (file) => {
        if (!file) return;
        if (readingImageRef.current) {
            onValidationError('Please wait for the current image to finish loading.');
            return;
        }
        if (!IMAGE_TYPES.includes(file.type)) {
            onValidationError('Choose a JPEG, PNG, WebP, or GIF image.');
            return;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            onValidationError('Image must be 10 MB or smaller.');
            return;
        }

        readingImageRef.current = true;
        setReadingImage(true);
        try {
            const imageData = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => {
                    if (typeof reader.result === 'string') resolve(reader.result);
                    else reject(new Error('Could not read the selected image'));
                };
                reader.onerror = () => reject(new Error('Could not read the selected image'));
                reader.readAsDataURL(file);
            });
            const thumbnailData = await createThumbnail(imageData);
            onChange('imageData', imageData);
            onChange('thumbnailData', thumbnailData);
        } catch (error) {
            onValidationError(error.message || 'Could not read the selected image.');
        } finally {
            readingImageRef.current = false;
            setReadingImage(false);
        }
    };

    const handleImageChange = (event) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        void processImageFile(file).finally(() => {
            input.value = '';
        });
    };

    const handlePaste = (event) => {
        const clipboardItems = Array.from(event.clipboardData?.items || []);
        const imageItem = clipboardItems.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
        const imageFile = imageItem?.getAsFile()
            || Array.from(event.clipboardData?.files || []).find((file) => file.type.startsWith('image/'));
        if (!imageFile) return;

        event.preventDefault();
        void processImageFile(imageFile);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="product-setting-title">
            <form onSubmit={onSubmit} onPaste={handlePaste} className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[5px] bg-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between border-b border-gray-200 p-5">
                <div>
                    <h2 id="product-setting-title" className="text-lg font-bold text-gray-800">{editingSetting ? `Edit ${getSettingLabel(activeTab)}` : `Create ${getSettingLabel(activeTab)}`}</h2>
                    <p className="mt-1 text-xs text-gray-500">Product / Device Information</p>
                </div>
            </header>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
                {formError && <p className="rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{formError}</p>}
                {dependencyError && <p className="rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{dependencyError}</p>}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                        <label className={labelClass}>ID {getSettingLabel(activeTab)}</label>
                        <input
                            value={editingSetting?.settingId || 'បង្កើតដោយស្វ័យប្រវត្តិ'}
                            readOnly
                            className={`${textInputClass} bg-gray-100 text-gray-500`}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Order num</label>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={formValues.orderNum ?? ''}
                            onChange={(event) => onChange('orderNum', event.target.value)}
                            readOnly={!editingSetting}
                            required
                            className={`${textInputClass} ${!editingSetting ? 'bg-gray-100 text-gray-500' : ''}`}
                        />
                    </div>
                    {FIELDS[activeTab].map((field) => {
                        const options = field.type === 'select' ? getFieldOptions(field) : [];
                        const disabled = field.type === 'select' && (
                            !options.length
                            || ((field.key === 'colorId' || field.key === 'modelNumberId') && !formValues.modelId)
                            || (field.key === 'modelId' && !formValues.productTypeId)
                            || ((field.key === 'paymentMethodId' || field.key === 'frequencyId') && !formValues.productId)
                            || (field.key === 'frequencyId' && !formValues.paymentMethodId)
                        );
                        return (
                            <div key={field.key} className={field.type === 'textarea' || field.type === 'switch' ? 'md:col-span-2' : ''}>
                                <label className={labelClass}>
                                    {field.label} {field.type !== 'switch' && field.required !== false && <span className="text-red-500">*</span>}
                                </label>
                                {field.type === 'switch' ? (
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={Boolean(formValues[field.key])}
                                        onClick={() => onChange(field.key, !formValues[field.key])}
                                        disabled={saving || loading || loadingDependencies}
                                        className="mt-2 flex items-center gap-3 text-left disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <span className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${formValues[field.key] ? 'bg-blue-700' : 'bg-gray-300'}`}>
                                            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${formValues[field.key] ? 'translate-x-0.5' : 'translate-x-5'}`} />
                                        </span>
                                        <span className="text-xs font-medium text-gray-700">
                                            {formValues[field.key] ? 'Left: show account fields' : 'Right: hide account fields'}
                                        </span>
                                    </button>
                                ) : field.type === 'select' ? (
                                    <CustomSelect
                                        value={formValues[field.key] || ''}
                                        onChange={(value) => onChange(field.key, value)}
                                        options={options}
                                        placeholder={`-- Select ${field.label} --`}
                                        disabled={disabled}
                                    />
                                ) : field.type === 'image' ? (
                                    <div className="space-y-3">
                                        <input
                                            type="file"
                                            accept={IMAGE_TYPES.join(',')}
                                            onChange={handleImageChange}
                                            disabled={saving || loading || loadingDependencies || readingImage}
                                            className={textInputClass}
                                        />
                                        <p className="text-xs text-gray-500">JPEG, PNG, WebP, or GIF; maximum 10 MB. The image is stored in the database as Base64.</p>
                                        {formValues[field.key] && (
                                            <div className="flex items-start gap-3">
                                                <img
                                                    src={formValues[field.key]}
                                                    alt={formValues.name ? `${formValues.name} preview` : 'Color preview'}
                                                    className="h-24 w-24 rounded border border-gray-200 object-contain"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onChange(field.key, '');
                                                        onChange('thumbnailData', '');
                                                    }}
                                                    disabled={saving || readingImage}
                                                    className="text-xs font-semibold text-rose-700 underline disabled:opacity-50"
                                                >
                                                    Remove image
                                                </button>
                                            </div>
                                        )}
                                        {readingImage && <p className="text-xs text-blue-700" role="status">Reading image…</p>}
                                    </div>
                                ) : field.type === 'textarea' ? (
                                    <textarea
                                        value={formValues[field.key] || ''}
                                        onChange={(event) => onChange(field.key, event.target.value)}
                                        maxLength="1000"
                                        rows="3"
                                        className={textInputClass}
                                    />
                                ) : (
                                    <input
                                        type={field.type}
                                        min={field.min}
                                        step={field.step}
                                        value={formValues[field.key] ?? ''}
                                        onChange={(event) => onChange(field.key, event.target.value)}
                                        maxLength={field.type === 'text' ? 120 : undefined}
                                        required={field.required !== false}
                                        className={textInputClass}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
            <footer className="flex shrink-0 justify-end gap-3 border-t border-gray-200 p-4">
                <button type="button" onClick={onClose} disabled={saving || readingImage} className="rounded-[5px] border border-gray-300 bg-gray-100 px-5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200 disabled:opacity-50">Cancel</button>
                {canSave && (
                    <button type="submit" disabled={saving || loading || loadingDependencies || readingImage} className="flex items-center gap-1.5 rounded-[5px] bg-blue-950 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                        <FaPlus className="text-xs" />
                        {saving ? 'Saving…' : editingSetting ? 'Save Changes' : 'Create'}
                    </button>
                )}
            </footer>
        </form>
        </div>
    );
};

export default ProductSettingForm;

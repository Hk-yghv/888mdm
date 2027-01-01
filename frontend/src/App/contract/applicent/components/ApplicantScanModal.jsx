import React, { useRef, useState } from 'react';
import { FaCamera, FaTrash } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import {
    resolveApplicantAddress,
    scanApplicantDocuments,
} from '../../../../services/contracts';
import { loadCambodiaGeographyIndex } from '../../../../utils/cambodiaGeography';
import {
    getUnmatchedAddressPrefix,
    hasUnmatchedAddress,
    prepareApplicantOcrFields,
} from '../page/applicantOcr';

const MAX_IMAGE_COUNT = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function readImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
        reader.onload = () => {
            const dataUrl = String(reader.result || '');
            const data = dataUrl.split(',')[1];
            if (!data) {
                reject(new Error(`Could not read ${file.name} as an image`));
                return;
            }
            resolve({ mimeType: file.type, data });
        };
        reader.readAsDataURL(file);
    });
}

const ApplicantScanModal = ({ onClose, onComplete }) => {
    const fileInputRef = useRef(null);
    const [files, setFiles] = useState([]);
    const [isScanning, setIsScanning] = useState(false);
    const [error, setError] = useState('');

    const handleFilesSelected = (event) => {
        const selectedFiles = Array.from(event.target.files || []);
        event.target.value = '';
        if (selectedFiles.length > MAX_IMAGE_COUNT) {
            setError(`Choose no more than ${MAX_IMAGE_COUNT} images.`);
            return;
        }
        const invalidFile = selectedFiles.find((file) => (
            !ACCEPTED_TYPES.has(file.type) || file.size > MAX_IMAGE_BYTES
        ));
        if (invalidFile) {
            setError(`${invalidFile.name} must be a JPEG, PNG, or WebP image under 4 MB.`);
            return;
        }
        setError('');
        setFiles(selectedFiles);
    };

    const handleScan = async () => {
        if (!files.length || isScanning) return;
        setIsScanning(true);
        setError('');
        try {
            const images = await Promise.all(files.map(readImage));
            const fields = await scanApplicantDocuments(images);
            let locationIndex;
            const warnings = [];
            let searchSources = [];
            try {
                locationIndex = await loadCambodiaGeographyIndex();
            } catch (locationError) {
                locationIndex = null;
                warnings.push(`Address names could not be matched with the local location list: ${locationError.message}`);
            }
            let preparedFields = prepareApplicantOcrFields(fields, locationIndex);
            const unmatchedPrefix = getUnmatchedAddressPrefix(preparedFields, locationIndex);
            if (unmatchedPrefix) {
                const address = {
                    province: preparedFields[`${unmatchedPrefix}Province`] || '',
                    district: preparedFields[`${unmatchedPrefix}District`] || '',
                    commune: preparedFields[`${unmatchedPrefix}Commune`] || '',
                    village: preparedFields[`${unmatchedPrefix}Village`] || '',
                };
                if (!address.village && !address.commune) {
                    warnings.push('A village or commune was not readable, so online address verification was skipped.');
                } else {
                    try {
                        const result = await resolveApplicantAddress(address);
                        searchSources = result.results;
                        const suggestedFields = Object.fromEntries(
                            ['province', 'district', 'commune', 'village']
                                .map((level) => [
                                    `${unmatchedPrefix}${level[0].toUpperCase()}${level.slice(1)}`,
                                    result.address[level] || '',
                                ])
                                .filter(([, value]) => value),
                        );
                        const mappedSuggestion = prepareApplicantOcrFields(suggestedFields, locationIndex);
                        const requiredLevels = ['province', 'district', 'commune', 'village']
                            .filter((level) => address[level])
                            .map((level) => `${unmatchedPrefix}${level[0].toUpperCase()}${level.slice(1)}`);
                        const suggestionHasRequiredLevels = requiredLevels.every((key) => mappedSuggestion[key]);
                        if (
                            searchSources.length
                            && suggestionHasRequiredLevels
                            && !hasUnmatchedAddress(mappedSuggestion, unmatchedPrefix, locationIndex)
                        ) {
                            preparedFields = { ...preparedFields, ...mappedSuggestion };
                        } else if (searchSources.length) {
                            warnings.push('Online results were found, but the updated address could not be verified against the current system list. Please review it manually.');
                        } else {
                            warnings.push('No online address results were found. The recognized address was kept for manual review.');
                        }
                    } catch (lookupError) {
                        warnings.push(`Online address verification failed: ${lookupError.message}`);
                    }
                }
            }
            onComplete(preparedFields, warnings.join(' '), searchSources);
        } catch (scanError) {
            setError(scanError.message || 'Could not scan the selected images.');
        } finally {
            setIsScanning(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
            onClick={onClose}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="applicant-scan-title"
                className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                    <div className="flex items-center gap-2">
                        <FaCamera className="text-blue-600" />
                        <h2 id="applicant-scan-title" className="font-bold text-gray-800">Scan documents</h2>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close scan dialog">
                        <MdClose className="text-xl text-gray-500" />
                    </button>
                </header>

                <div className="space-y-4 p-5">
                    <p className="text-sm text-gray-600">
                        Add up to {MAX_IMAGE_COUNT} ID-card or device-info photos. Ollama will read visible fields and fill the form.
                    </p>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={handleFilesSelected}
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isScanning}
                        className="w-full rounded-lg border border-dashed border-blue-300 bg-blue-50 px-4 py-5 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
                    >
                        ជ្រើសរើសរូបភាព
                    </button>
                    {files.length > 0 && (
                        <ul className="max-h-36 space-y-2 overflow-y-auto">
                            {files.map((file, index) => (
                                <li key={`${file.name}-${file.lastModified}`} className="flex items-center justify-between rounded bg-gray-50 px-3 py-2 text-sm">
                                    <span className="truncate pr-3">{file.name}</span>
                                    <button
                                        type="button"
                                        aria-label={`Remove ${file.name}`}
                                        disabled={isScanning}
                                        onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                                        className="shrink-0 text-red-600 disabled:opacity-50"
                                    >
                                        <FaTrash />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
                </div>

                <footer className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isScanning}
                        className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-200 disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleScan}
                        disabled={!files.length || isScanning}
                        className="rounded bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {isScanning ? 'Scanning…' : 'Scan and fill'}
                    </button>
                </footer>
            </section>
        </div>
    );
};

export default ApplicantScanModal;

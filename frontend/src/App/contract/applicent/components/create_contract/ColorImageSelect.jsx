import { useEffect, useRef, useState } from 'react';
import { FaChevronDown, FaImage } from 'react-icons/fa';
import ColorImageViewer from '../../../../settings/ProductDevice/components/ColorImageViewer';

const ColorImageSelect = ({ colors, selectedColor, value, placeholder, onChange, disabled }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [imageToView, setImageToView] = useState(null);
    const wrapperRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        if (isOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    return (
        <div ref={wrapperRef} className="relative">
            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                disabled={disabled}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                className={`flex w-full items-center justify-between gap-2 rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 transition hover:border-gray-300 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
            >
                <span className="flex min-w-0 items-center gap-2">
                    {selectedColor?.thumbnailData
                        ? <img src={selectedColor.thumbnailData} alt="" className="h-8 w-8 shrink-0 rounded object-contain" />
                        : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-gray-200 text-gray-500"><FaImage /></span>}
                    <span className="truncate">{selectedColor?.name || (value.startsWith('legacy:') ? value.slice('legacy:'.length) : '') || placeholder}</span>
                </span>
                <FaChevronDown className={`shrink-0 text-xs text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {isOpen && (
                <div className="absolute top-full z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white p-2 shadow-lg" role="listbox" aria-label="Choose Color image">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {colors.map((color) => (
                            <button
                                key={color._id}
                                type="button"
                                role="option"
                                aria-selected={value === color._id}
                                onClick={() => {
                                    if (color.hasImage) {
                                        setImageToView(color);
                                    } else {
                                        onChange(color._id);
                                        setIsOpen(false);
                                    }
                                }}
                                className={`flex min-w-0 flex-col items-center gap-1 rounded border p-2 text-xs transition ${value === color._id
                                    ? 'border-blue-500 bg-blue-50 text-blue-800'
                                    : 'border-gray-200 text-gray-700 hover:border-blue-300 hover:bg-gray-50'
                                    }`}
                            >
                                {color.thumbnailData
                                    ? <img src={color.thumbnailData} alt="" className="h-16 w-16 rounded object-contain" />
                                    : <span className="flex h-16 w-16 items-center justify-center rounded bg-gray-100 text-gray-400"><FaImage /></span>}
                                <span className="max-w-full truncate">{color.name}</span>
                            </button>
                        ))}
                        {!colors.length && <p className="col-span-full py-4 text-center text-xs text-gray-500">No Colors available</p>}
                    </div>
                </div>
            )}
            {imageToView && (
                <ColorImageViewer
                    setting={imageToView}
                    onSelect={() => {
                        onChange(imageToView._id);
                        setIsOpen(false);
                        setImageToView(null);
                    }}
                    onClose={() => setImageToView(null)}
                />
            )}
        </div>
    );
};

export default ColorImageSelect;

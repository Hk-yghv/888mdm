import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    FaPrint,
    FaIdCard,
    FaCloudUploadAlt,
    FaTrashAlt,
    FaRedo,
    FaSlidersH,
    FaCheck,
    FaPaste,
    FaFileImage,
    FaUndoAlt,
    FaPlus,
    FaMinus,
    FaExclamationTriangle,
    FaTimes,
    FaInfoCircle,
    FaCopy,
    FaEdit,
    FaCropAlt,
    FaFont,
    FaSquare,
    FaAlignCenter,
    FaSyncAlt,
    FaLayerGroup,
} from 'react-icons/fa';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';
import {
    A4_HEIGHT_PX,
    A4_WIDTH_PX,
    applySideMarginPx,
    applyTopMarginPx,
    centerImageHorizontally,
    clampNumber,
    computeMovedImagePosition,
    computeResizedImageFrame,
    createPrintImageItem,
    getCropCorners,
    getImageMarginMetrics,
    getPerspectiveTransform,
    getRenderedHeightPercent,
    resetImageAspectRatio,
} from '../components/printIdLayout';

const RESIZE_HANDLES = [
    { key: 'nw', cursor: 'nwse-resize', style: { top: '-6px', left: '-6px' } },
    { key: 'n', cursor: 'ns-resize', style: { top: '-6px', left: '50%', transform: 'translateX(-50%)' } },
    { key: 'ne', cursor: 'nesw-resize', style: { top: '-6px', right: '-6px' } },
    { key: 'e', cursor: 'ew-resize', style: { top: '50%', right: '-6px', transform: 'translateY(-50%)' } },
    { key: 'se', cursor: 'nwse-resize', style: { bottom: '-6px', right: '-6px' } },
    { key: 's', cursor: 'ns-resize', style: { bottom: '-6px', left: '50%', transform: 'translateX(-50%)' } },
    { key: 'sw', cursor: 'nesw-resize', style: { bottom: '-6px', left: '-6px' } },
    { key: 'w', cursor: 'ew-resize', style: { top: '50%', left: '-6px', transform: 'translateY(-50%)' } },
];

const readImageFileMeta = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
        const src = typeof reader.result === 'string' ? reader.result : '';
        if (!src) {
            reject(new Error('Could not read the selected image.'));
            return;
        }
        const probe = new Image();
        probe.onload = () => {
            resolve({
                src,
                name: file.name || 'Pasted_ID_Card.png',
                sizeLabel: `${(file.size / 1024).toFixed(1)} KB`,
                naturalWidth: probe.naturalWidth || 856,
                naturalHeight: probe.naturalHeight || 540,
            });
        };
        probe.onerror = () => {
            resolve({
                src,
                name: file.name || 'Pasted_ID_Card.png',
                sizeLabel: `${(file.size / 1024).toFixed(1)} KB`,
                naturalWidth: 856,
                naturalHeight: 540,
            });
        };
        probe.src = src;
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
});

const PrintID = () => {
    const canPerform = usePageActionPermissions('/print/id');
    const canEdit = canPerform('edit');
    const lang = localStorage.getItem('mdm_lang') || 'km';
    const t = (key, fallback = '') => {
        if (key === 'cancel') {
            return lang === 'km' ? 'បោះបង់' : 'Cancel';
        }
        return fallback;
    };

    const [images, setImages] = useState([]);
    const [selectedImageId, setSelectedImageId] = useState(null);
    const [isDraggingUpload, setIsDraggingUpload] = useState(false);

    const [showAdjustments, setShowAdjustments] = useState(false);
    const [showEditor, setShowEditor] = useState(false);
    const [isCropMode, setIsCropMode] = useState(false);
    const [selectedAnnotationId, setSelectedAnnotationId] = useState(null);
    const [pasteSuccess, setPasteSuccess] = useState(false);

    const [snapGuides, setSnapGuides] = useState({ centerX: false, centerY: false });
    const [liveHud, setLiveHud] = useState(null);

    const [copies, setCopies] = useState(1);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [warningModalMessage, setWarningModalMessage] = useState('');
    const [showKioskTip, setShowKioskTip] = useState(false);

    const fileInputRef = useRef(null);
    const previewSheetRef = useRef(null);
    const cropFrameRefs = useRef(new Map());
    const activeCropSideRef = useRef(null);
    const pointerActionRef = useRef(null);

    const selectedImage = images.find((item) => item.id === selectedImageId) || images[0] || null;
    const marginMetrics = getImageMarginMetrics(selectedImage);

    useEffect(() => {
        if (!showConfirmModal) return undefined;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [showConfirmModal]);

    const updateSelectedImage = useCallback((updater) => {
        setImages((current) => {
            if (!current.length) return current;
            const targetId = current.some((item) => item.id === selectedImageId)
                ? selectedImageId
                : current[0].id;
            return current.map((item) => {
                if (item.id !== targetId) return item;
                return typeof updater === 'function' ? updater(item) : { ...item, ...updater };
            });
        });
    }, [selectedImageId]);

    const processFiles = useCallback(async (fileList) => {
        if (!canEdit) return;
        const candidates = Array.from(fileList || []);
        if (!candidates.length) return;

        const validFiles = candidates.filter((file) => file?.type?.startsWith('image/'));
        if (!validFiles.length) {
            setWarningModalMessage('សូមជ្រើសរើសឯកសារជារូបភាព (PNG, JPG, WEBP...)');
            return;
        }
        if (validFiles.length < candidates.length) {
            setWarningModalMessage('ឯកសារខ្លះមិនមែនជារូបភាពទេ — បានបញ្ចូលតែឯកសាររូបភាពប៉ុណ្ណោះ។');
        }

        try {
            const loadedMetas = await Promise.all(validFiles.map(readImageFileMeta));
            let lastAddedId = null;
            setImages((current) => {
                const next = [...current];
                for (const meta of loadedMetas) {
                    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                    next.push(createPrintImageItem({ id, ...meta }, next));
                    lastAddedId = id;
                }
                return next;
            });
            if (lastAddedId) setSelectedImageId(lastAddedId);
            setIsCropMode(false);
            setSelectedAnnotationId(null);
            setPasteSuccess(true);
            window.setTimeout(() => setPasteSuccess(false), 2400);
        } catch (readError) {
            setWarningModalMessage(readError.message || 'មិនអាចអានរូបភាពបានទេ។');
        }
    }, [canEdit]);

    const handleDragOver = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingUpload(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingUpload(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingUpload(false);
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
            void processFiles(files);
        }
    };

    const handleFileInputChange = (e) => {
        const input = e.currentTarget;
        const files = input.files;
        if (files && files.length > 0) {
            void processFiles(files);
        }
        input.value = '';
    };

    useEffect(() => {
        const handleGlobalPaste = (e) => {
            if (!canEdit) return;
            const target = e.target;
            if (target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(target.tagName) && target.type !== 'file') {
                const plainText = e.clipboardData?.getData('text/plain');
                if (plainText) return;
            }
            const items = Array.from(e.clipboardData?.items || []);
            const imageFiles = items
                .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
                .map((item) => item.getAsFile())
                .filter(Boolean);
            const fallbackFiles = Array.from(e.clipboardData?.files || []).filter((file) => file.type.startsWith('image/'));
            const filesToAdd = imageFiles.length ? imageFiles : fallbackFiles;
            if (!filesToAdd.length) return;
            e.preventDefault();
            void processFiles(filesToAdd);
        };

        window.addEventListener('paste', handleGlobalPaste);
        return () => window.removeEventListener('paste', handleGlobalPaste);
    }, [canEdit, processFiles]);

    const handleResetAll = () => {
        setImages([]);
        setSelectedImageId(null);
        setCopies(1);
        setIsCropMode(false);
        setShowEditor(false);
        setShowAdjustments(false);
        setSelectedAnnotationId(null);
        setSnapGuides({ centerX: false, centerY: false });
        setLiveHud(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const removeImage = (idToRemove) => {
        setImages((current) => {
            const next = current.filter((item) => item.id !== idToRemove);
            if (selectedImageId === idToRemove) {
                setSelectedImageId(next[0]?.id || null);
                setSelectedAnnotationId(null);
                setIsCropMode(false);
            }
            return next;
        });
    };

    const duplicateSelectedImage = () => {
        if (!selectedImage || !canEdit) return;
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const cascadeSeed = createPrintImageItem({
            id,
            src: selectedImage.src,
            name: `${selectedImage.name} (Copy)`,
            sizeLabel: selectedImage.sizeLabel,
            naturalWidth: selectedImage.naturalWidth,
            naturalHeight: selectedImage.naturalHeight,
        }, images);
        const clone = {
            ...selectedImage,
            id,
            name: `${selectedImage.name} (Copy)`,
            x: selectedImage.x,
            y: cascadeSeed.y,
            crop: { ...selectedImage.crop },
            cropCorners: selectedImage.cropCorners ? { ...selectedImage.cropCorners } : null,
            annotations: selectedImage.annotations.map((ann) => ({
                ...ann,
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            })),
        };
        setImages((current) => [...current, clone]);
        setSelectedImageId(id);
        setSelectedAnnotationId(null);
    };

    const bringSelectedToFront = () => {
        if (!selectedImage) return;
        setImages((current) => {
            const index = current.findIndex((item) => item.id === selectedImage.id);
            if (index < 0 || index === current.length - 1) return current;
            const next = [...current];
            const [item] = next.splice(index, 1);
            next.push(item);
            return next;
        });
    };

    const addAnnotation = (type) => {
        if (!selectedImage) return;
        const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        updateSelectedImage((item) => ({
            ...item,
            annotations: [
                ...item.annotations,
                {
                    id,
                    type,
                    text: type === 'text' ? 'អត្ថបទ' : '',
                    color: '#ef4444',
                    x: 10,
                    y: 10,
                    width: 25,
                    height: 20,
                    fontSize: 18,
                },
            ],
        }));
        setSelectedAnnotationId(id);
    };

    const updateSelectedAnnotation = (field, value) => {
        updateSelectedImage((item) => ({
            ...item,
            annotations: item.annotations.map((annotation) => (
                annotation.id === selectedAnnotationId
                    ? { ...annotation, [field]: value }
                    : annotation
            )),
        }));
    };

    const getCropFrameSize = (image) => {
        const frame = cropFrameRefs.current.get(image.id);
        if (frame?.clientWidth && frame?.clientHeight) {
            return { width: frame.clientWidth, height: frame.clientHeight };
        }
        const width = (Number(image.width) / 100) * A4_WIDTH_PX;
        const height = (getRenderedHeightPercent(image) / 100) * A4_HEIGHT_PX;
        return { width, height };
    };

    const updateCropFromPointer = (image, side, event) => {
        const frame = cropFrameRefs.current.get(image.id);
        if (!frame) return;

        const bounds = frame.getBoundingClientRect();
        const radians = (image.rotation * Math.PI) / 180;
        const deltaX = event.clientX - (bounds.left + bounds.width / 2);
        const deltaY = event.clientY - (bounds.top + bounds.height / 2);
        const scale = image.scalePercent / 100 || 1;
        const localX = (deltaX * Math.cos(radians) + deltaY * Math.sin(radians)) / scale + frame.clientWidth / 2;
        const localY = (-deltaX * Math.sin(radians) + deltaY * Math.cos(radians)) / scale + frame.clientHeight / 2;
        const value = side === 'top'
            ? (localY / frame.clientHeight) * 100
            : side === 'bottom'
                ? (1 - localY / frame.clientHeight) * 100
                : side === 'left'
                    ? (localX / frame.clientWidth) * 100
                    : (1 - localX / frame.clientWidth) * 100;

        const oppositeSide = side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : side === 'left' ? 'right' : 'left';
        setImages((current) => current.map((item) => (
            item.id === image.id
                ? {
                    ...item,
                    crop: {
                        ...item.crop,
                        [side]: clampNumber(value, 0, Math.min(35, 99 - item.crop[oppositeSide])),
                    },
                    cropCorners: null,
                }
                : item
        )));
    };

    const updateCropCornerFromPointer = (image, corner, event) => {
        const frame = cropFrameRefs.current.get(image.id);
        if (!frame) return;

        const bounds = frame.getBoundingClientRect();
        const radians = (image.rotation * Math.PI) / 180;
        const deltaX = event.clientX - (bounds.left + bounds.width / 2);
        const deltaY = event.clientY - (bounds.top + bounds.height / 2);
        const scale = image.scalePercent / 100 || 1;
        const x = (((deltaX * Math.cos(radians) + deltaY * Math.sin(radians)) / scale + frame.clientWidth / 2) / frame.clientWidth) * 100;
        const y = (((-deltaX * Math.sin(radians) + deltaY * Math.cos(radians)) / scale + frame.clientHeight / 2) / frame.clientHeight) * 100;

        setImages((current) => current.map((item) => {
            if (item.id !== image.id) return item;
            const currentCorners = item.cropCorners || getCropCorners(item.crop);
            const next = { ...currentCorners };
            const boundsByCorner = {
                topLeft: { minX: 0, maxX: next.topRight.x - 1, minY: 0, maxY: next.bottomLeft.y - 1 },
                topRight: { minX: next.topLeft.x + 1, maxX: 100, minY: 0, maxY: next.bottomRight.y - 1 },
                bottomRight: { minX: next.bottomLeft.x + 1, maxX: 100, minY: next.topRight.y + 1, maxY: 100 },
                bottomLeft: { minX: 0, maxX: next.bottomRight.x - 1, minY: next.topLeft.y + 1, maxY: 100 },
            }[corner];
            next[corner] = {
                x: clampNumber(x, boundsByCorner.minX, boundsByCorner.maxX),
                y: clampNumber(y, boundsByCorner.minY, boundsByCorner.maxY),
            };
            const points = [next.topLeft, next.topRight, next.bottomRight, next.bottomLeft];
            const isConvex = points.every((point, index) => {
                const nextPoint = points[(index + 1) % points.length];
                const afterNextPoint = points[(index + 2) % points.length];
                return (nextPoint.x - point.x) * (afterNextPoint.y - nextPoint.y)
                    - (nextPoint.y - point.y) * (afterNextPoint.x - nextPoint.x) > 0;
            });
            return isConvex ? { ...item, cropCorners: next } : item;
        }));
    };

    const startImageMove = (event, image) => {
        if (!canEdit || isCropMode || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        setSelectedImageId(image.id);

        pointerActionRef.current = {
            kind: 'move',
            imageId: image.id,
            startX: event.clientX,
            startY: event.clientY,
            initialImage: { ...image },
        };
    };

    const startImageResize = (event, image, handle) => {
        if (!canEdit || isCropMode || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        setSelectedImageId(image.id);

        pointerActionRef.current = {
            kind: 'resize',
            handle,
            imageId: image.id,
            startX: event.clientX,
            startY: event.clientY,
            initialImage: { ...image },
        };
    };

    const startImageRotate = (event, image) => {
        if (!canEdit || isCropMode || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const frame = cropFrameRefs.current.get(image.id);
        if (!frame) return;
        const rect = frame.getBoundingClientRect();
        pointerActionRef.current = {
            kind: 'rotate',
            imageId: image.id,
            centerX: rect.left + rect.width / 2,
            centerY: rect.top + rect.height / 2,
        };
    };

    const startAnnotationMove = (event, image, annotation) => {
        if (!canEdit || isCropMode || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        setSelectedImageId(image.id);
        setSelectedAnnotationId(annotation.id);

        const frame = cropFrameRefs.current.get(image.id);
        if (!frame) return;
        const rect = frame.getBoundingClientRect();
        pointerActionRef.current = {
            kind: 'annotation',
            imageId: image.id,
            annotationId: annotation.id,
            startX: event.clientX,
            startY: event.clientY,
            frameWidth: rect.width || 1,
            frameHeight: rect.height || 1,
            initialX: annotation.x,
            initialY: annotation.y,
        };
    };

    useEffect(() => {
        const handleWindowPointerMove = (event) => {
            const action = pointerActionRef.current;
            if (!action) return;

            if (action.kind === 'move') {
                const dxPercent = ((event.clientX - action.startX) / A4_WIDTH_PX) * 100;
                const dyPercent = ((event.clientY - action.startY) / A4_HEIGHT_PX) * 100;
                const moved = computeMovedImagePosition(
                    action.initialImage,
                    dxPercent,
                    dyPercent,
                    { snapCenter: !event.shiftKey },
                );
                setSnapGuides({ centerX: moved.snappedCenterX, centerY: moved.snappedCenterY });
                setLiveHud({
                    topPx: Math.round((moved.y / 100) * A4_HEIGHT_PX),
                    leftPx: Math.round((moved.x / 100) * A4_WIDTH_PX),
                    widthPx: Math.round((action.initialImage.width / 100) * A4_WIDTH_PX),
                });
                setImages((current) => current.map((item) => (
                    item.id === action.imageId ? { ...item, x: moved.x, y: moved.y } : item
                )));
                return;
            }

            if (action.kind === 'resize') {
                const dxPercent = ((event.clientX - action.startX) / A4_WIDTH_PX) * 100;
                const dyPercent = ((event.clientY - action.startY) / A4_HEIGHT_PX) * 100;
                const resized = computeResizedImageFrame(
                    action.initialImage,
                    action.handle,
                    dxPercent,
                    dyPercent,
                );
                setLiveHud({
                    topPx: Math.round((resized.y / 100) * A4_HEIGHT_PX),
                    leftPx: Math.round((resized.x / 100) * A4_WIDTH_PX),
                    widthPx: Math.round((resized.width / 100) * A4_WIDTH_PX),
                    heightPx: Math.round((resized.height / 100) * A4_HEIGHT_PX),
                });
                setImages((current) => current.map((item) => (
                    item.id === action.imageId
                        ? { ...item, x: resized.x, y: resized.y, width: resized.width, height: resized.height }
                        : item
                )));
                return;
            }

            if (action.kind === 'rotate') {
                const radians = Math.atan2(event.clientY - action.centerY, event.clientX - action.centerX);
                let degrees = (radians * 180) / Math.PI + 90;
                if (degrees > 180) degrees -= 360;
                if (degrees < -180) degrees += 360;
                if (!event.shiftKey) {
                    for (const snapAngle of [-180, -90, 0, 90, 180]) {
                        if (Math.abs(degrees - snapAngle) <= 2.5) {
                            degrees = snapAngle;
                            break;
                        }
                    }
                }
                const rounded = Math.round(degrees * 10) / 10;
                setLiveHud({ rotation: rounded });
                setImages((current) => current.map((item) => (
                    item.id === action.imageId ? { ...item, rotation: rounded } : item
                )));
                return;
            }

            if (action.kind === 'annotation') {
                const dxPercent = ((event.clientX - action.startX) / action.frameWidth) * 100;
                const dyPercent = ((event.clientY - action.startY) / action.frameHeight) * 100;
                const nextX = Math.round(clampNumber(action.initialX + dxPercent, 0, 95));
                const nextY = Math.round(clampNumber(action.initialY + dyPercent, 0, 95));
                setImages((current) => current.map((item) => (
                    item.id === action.imageId
                        ? {
                            ...item,
                            annotations: item.annotations.map((ann) => (
                                ann.id === action.annotationId ? { ...ann, x: nextX, y: nextY } : ann
                            )),
                        }
                        : item
                )));
            }
        };

        const handleWindowPointerUp = () => {
            if (!pointerActionRef.current) return;
            pointerActionRef.current = null;
            setSnapGuides({ centerX: false, centerY: false });
            setLiveHud(null);
        };

        window.addEventListener('pointermove', handleWindowPointerMove);
        window.addEventListener('pointerup', handleWindowPointerUp);
        window.addEventListener('pointercancel', handleWindowPointerUp);
        return () => {
            window.removeEventListener('pointermove', handleWindowPointerMove);
            window.removeEventListener('pointerup', handleWindowPointerUp);
            window.removeEventListener('pointercancel', handleWindowPointerUp);
        };
    }, []);

    const changeRotation = (amount) => {
        updateSelectedImage((item) => ({
            ...item,
            rotation: clampNumber(item.rotation + amount, -180, 180),
        }));
    };

    const rotateBy90 = () => {
        updateSelectedImage((item) => {
            const next = (item.rotation + 90) % 360;
            return { ...item, rotation: next > 180 ? next - 360 : next };
        });
    };

    const renderCropHandle = (image, side, className, label) => (
        <button
            key={side}
            type="button"
            role="slider"
            aria-label={label}
            aria-orientation={side === 'top' || side === 'bottom' ? 'horizontal' : 'vertical'}
            aria-valuemin={0}
            aria-valuemax={Math.min(35, 99 - image.crop[side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : side === 'left' ? 'right' : 'left'])}
            aria-valuenow={image.crop[side]}
            tabIndex={0}
            className={`absolute z-10 touch-none bg-transparent ${className}`}
            style={side === 'top'
                ? { left: `${image.crop.left}%`, right: `${image.crop.right}%`, top: `calc(${image.crop.top}% - 6px)` }
                : side === 'bottom'
                    ? { left: `${image.crop.left}%`, right: `${image.crop.right}%`, bottom: `calc(${image.crop.bottom}% - 6px)` }
                    : side === 'left'
                        ? { top: `${image.crop.top}%`, bottom: `${image.crop.bottom}%`, left: `calc(${image.crop.left}% - 6px)` }
                        : { top: `${image.crop.top}%`, bottom: `${image.crop.bottom}%`, right: `calc(${image.crop.right}% - 6px)` }}
            onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                activeCropSideRef.current = side;
                event.currentTarget.setPointerCapture(event.pointerId);
                updateCropFromPointer(image, side, event);
            }}
            onPointerMove={(event) => {
                if (activeCropSideRef.current === side) updateCropFromPointer(image, side, event);
            }}
            onPointerUp={() => {
                activeCropSideRef.current = null;
            }}
            onPointerCancel={() => {
                activeCropSideRef.current = null;
            }}
            onKeyDown={(event) => {
                if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key)) return;
                event.preventDefault();
                const change = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1;
                const opposite = side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : side === 'left' ? 'right' : 'left';
                updateSelectedImage((item) => ({
                    ...item,
                    crop: {
                        ...item.crop,
                        [side]: clampNumber(item.crop[side] + change, 0, Math.min(35, 99 - item.crop[opposite])),
                    },
                }));
            }}
        />
    );

    const renderCropCornerHandle = (image, corner, label) => {
        const corners = image.cropCorners || getCropCorners(image.crop);
        const point = corners[corner];
        return (
            <button
                key={corner}
                type="button"
                aria-label={label}
                className="absolute z-30 w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white bg-amber-500 shadow-md touch-none cursor-move"
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    activeCropSideRef.current = corner;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    updateCropCornerFromPointer(image, corner, event);
                }}
                onPointerMove={(event) => {
                    if (activeCropSideRef.current === corner) updateCropCornerFromPointer(image, corner, event);
                }}
                onPointerUp={() => {
                    activeCropSideRef.current = null;
                }}
                onPointerCancel={() => {
                    activeCropSideRef.current = null;
                }}
            />
        );
    };

    const renderAnnotations = (image, { interactive = false } = {}) => image.annotations.map((annotation) => {
        const isSelectedAnnotation = interactive && annotation.id === selectedAnnotationId && image.id === selectedImage?.id;
        return annotation.type === 'box' ? (
            <div
                key={annotation.id}
                onPointerDown={interactive ? (event) => startAnnotationMove(event, image, annotation) : undefined}
                style={{
                    position: 'absolute',
                    left: `${annotation.x}%`,
                    top: `${annotation.y}%`,
                    width: `${annotation.width}%`,
                    height: `${annotation.height}%`,
                    border: `2px solid ${annotation.color}`,
                    boxSizing: 'border-box',
                    cursor: interactive && canEdit && !isCropMode ? 'move' : 'default',
                    outline: isSelectedAnnotation ? '2px dashed #7c3aed' : 'none',
                    outlineOffset: '2px',
                    pointerEvents: interactive ? 'auto' : 'none',
                }}
            />
        ) : (
            <div
                key={annotation.id}
                onPointerDown={interactive ? (event) => startAnnotationMove(event, image, annotation) : undefined}
                style={{
                    position: 'absolute',
                    left: `${annotation.x}%`,
                    top: `${annotation.y}%`,
                    color: annotation.color,
                    fontSize: `${annotation.fontSize}px`,
                    lineHeight: 1.2,
                    fontWeight: 700,
                    textShadow: '0 1px 2px rgba(0, 0, 0, 0.7)',
                    whiteSpace: 'pre-wrap',
                    cursor: interactive && canEdit && !isCropMode ? 'move' : 'default',
                    outline: isSelectedAnnotation ? '1.5px dashed #7c3aed' : 'none',
                    outlineOffset: '2px',
                    pointerEvents: interactive ? 'auto' : 'none',
                }}
            >
                {annotation.text}
            </div>
        );
    });

    const getCropStyleForImage = (image) => {
        const activeCorners = image.cropCorners || getCropCorners(image.crop);
        const cropPolygon = `polygon(${[
            activeCorners.topLeft,
            activeCorners.topRight,
            activeCorners.bottomRight,
            activeCorners.bottomLeft,
        ].map(({ x, y }) => `${x}% ${y}%`).join(', ')})`;

        const frameSize = getCropFrameSize(image);
        const perspectiveTransform = getPerspectiveTransform(
            activeCorners,
            frameSize.width,
            frameSize.height,
        );
        return {
            activeCorners,
            cropContentStyle: image.cropOutputMode === 'perspective'
                ? { transform: perspectiveTransform, transformOrigin: 'top left' }
                : { clipPath: cropPolygon },
        };
    };

    const handleInitiatePrint = () => {
        if (!images.length) {
            setWarningModalMessage('សូមបញ្ចូល ឬ បិទភ្ជាប់រូបភាពកាតសម្គាល់ខ្លួនជាមុនសិន មុនពេលព្រីន!');
            return;
        }
        setShowConfirmModal(true);
    };

    const handleExecutePrint = () => {
        setShowConfirmModal(false);
        window.setTimeout(() => {
            window.print();
        }, 120);
    };

    const selectedAnnotation = selectedImage?.annotations.find((annotation) => annotation.id === selectedAnnotationId) || null;
    const selectedIndex = selectedImage ? images.findIndex((item) => item.id === selectedImage.id) : -1;

    return (
        <div className="min-h-full flex flex-col bg-[var(--app-bg,#f4f6f8)] text-[var(--app-text,#0f172a)] print:p-0">
            <style>
                {`
                @media print {
                    @page {
                        size: A4 portrait !important;
                        margin: 0mm !important;
                    }
                    html, body {
                        width: 210mm !important;
                        min-width: 210mm !important;
                        height: auto !important;
                        min-height: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        overflow: visible !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    body > *:not(#print-a4-sheet) {
                        display: none !important;
                    }
                    #print-a4-sheet,
                    #print-a4-sheet * {
                        visibility: visible !important;
                    }
                    #print-a4-sheet {
                        display: block !important;
                        position: static !important;
                        width: 210mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                        border: none !important;
                        background: #ffffff !important;
                    }
                    #print-a4-sheet img {
                        display: block !important;
                        max-width: none !important;
                    }
                    .printable-page {
                        display: block !important;
                        width: 210mm !important;
                        height: 297mm !important;
                        min-height: 297mm !important;
                        max-height: 297mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        page-break-after: always !important;
                        break-after: page !important;
                        background: #ffffff !important;
                        box-sizing: border-box !important;
                        position: relative !important;
                        overflow: hidden !important;
                    }
                    .printable-page:last-child {
                        page-break-after: auto !important;
                        break-after: auto !important;
                    }
                }
                `}
            </style>

            {/* Top Header & Action Bar */}
            <div className="no-print bg-white border-b border-slate-200 px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shadow-2xs">
                        <FaIdCard size={20} />
                    </div>
                    <div>
                        <h1 className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-2">
                            <span>{t('printIdCard') || 'Print id card'}</span>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold border border-emerald-300">
                                A4 Portrait
                            </span>
                        </h1>
                        <p className="text-xs text-slate-500 mt-0.5">
                            រូបភាព {images.length} | គម្លាតពីលើ {marginMetrics.topPx}px | គម្លាតសងខាង {marginMetrics.sidePx}px | ចំនួន {copies} សន្លឹក
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5">
                        <span className="text-[11px] font-semibold text-slate-600 px-2 select-none">
                            ចំនួនសន្លឹក:
                        </span>
                        <button
                            type="button"
                            onClick={() => setCopies((prev) => Math.max(1, prev - 1))}
                            className="w-7 h-7 flex items-center justify-center bg-white hover:bg-slate-200 text-slate-700 rounded-md transition-all active:scale-95 cursor-pointer shadow-2xs"
                            title={t('printDecreaseCopies', lang === 'km' ? 'បន្ថយចំនួនសន្លឹកមួយ' : 'Decrease copies by one')}
                        >
                            <FaMinus size={10} />
                        </button>
                        <input
                            type="number"
                            min="1"
                            max="50"
                            value={copies}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                setCopies(Number.isNaN(val) || val < 1 ? 1 : Math.min(val, 50));
                            }}
                            className="w-10 text-center font-bold text-xs text-emerald-700 bg-transparent outline-none py-1"
                        />
                        <button
                            type="button"
                            onClick={() => setCopies((prev) => Math.min(50, prev + 1))}
                            className="w-7 h-7 flex items-center justify-center bg-white hover:bg-slate-200 text-slate-700 rounded-md transition-all active:scale-95 cursor-pointer shadow-2xs"
                            title={t('printIncreaseCopies', lang === 'km' ? 'បន្ថែមចំនួនសន្លឹកមួយ' : 'Increase copies by one')}
                        >
                            <FaPlus size={10} />
                        </button>
                    </div>

                    {canPerform('edit') && <button
                        type="button"
                        onClick={handleResetAll}
                        className="h-[38px] px-3.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer active:scale-95 shadow-2xs"
                        title={t('printClearAll', lang === 'km' ? 'សម្អាតរូបភាព និងកំណត់ឡើងវិញទាំងអស់' : 'Clear images and reset all settings')}
                    >
                        <FaUndoAlt size={12} className="text-rose-600" />
                        <span>{t('printResetSettings', lang === 'km' ? 'កំណត់ឡើងវិញ' : 'Reset settings')}</span>
                    </button>}

                    {canPerform('edit') && <button
                        type="button"
                        onClick={() => setShowAdjustments(!showAdjustments)}
                        disabled={!selectedImage}
                        className={`h-[38px] px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${showAdjustments
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-2xs'
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                        title={t('printAdjustMargins', lang === 'km' ? 'កំណត់គម្លាតបន្ថែម' : 'Adjust margins')}
                    >
                        <FaSlidersH size={13} className="text-emerald-600" />
                        <span>{t('printMargins', lang === 'km' ? 'គម្លាត' : 'Margins')}</span>
                    </button>}

                    {canPerform('edit') && <button
                        type="button"
                        onClick={() => setShowEditor((open) => !open)}
                        disabled={!selectedImage}
                        aria-expanded={showEditor}
                        className={`h-[38px] px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${showEditor
                            ? 'bg-violet-50 border-violet-300 text-violet-700 shadow-2xs'
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                    >
                        <FaEdit size={13} className="text-violet-600" />
                        <span>កែរូបភាព</span>
                    </button>}

                    {canPerform('edit') && <button
                        type="button"
                        onClick={() => setIsCropMode((open) => !open)}
                        disabled={!selectedImage}
                        aria-pressed={isCropMode}
                        className={`h-[38px] px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${isCropMode
                            ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-2xs'
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                        title={isCropMode ? 'ចុចដើម្បីបិទការកាត់រូប' : 'ចុចដើម្បីទាញគែមកាត់រូប'}
                    >
                        <FaCropAlt size={13} className="text-amber-600" />
                        <span>{isCropMode ? 'បិទការកាត់' : 'កាត់រូប'}</span>
                    </button>}

                    {canPerform('print') && <button
                        type="button"
                        onClick={handleInitiatePrint}
                        className={`h-[38px] px-5 rounded-lg text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer active:scale-95 ${images.length
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25 border border-emerald-500'
                            : 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed shadow-none'
                            }`}
                        title={images.length ? `ចុចព្រីនចំនួន ${copies} សន្លឹក` : 'សូមបញ្ចូលរូបភាពជាមុនសិន'}
                    >
                        <FaPrint size={14} />
                        <span>{t('printNow') || 'ចុចព្រីន'} ({copies})</span>
                    </button>}
                </div>
            </div>

            {pasteSuccess && (
                <div className="no-print bg-emerald-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200 shadow-md">
                    <FaCheck size={13} />
                    <span>បានបញ្ចូលរូបភាពដោយជោគជ័យ! អាចទាញរៀបចំទីតាំង និងទំហំដោយផ្ទាល់លើ Preview ខាងក្រោម។</span>
                </div>
            )}

            <div className="flex-1 p-4 sm:p-6 space-y-6 max-w-7xl mx-auto w-full">
                {/* 1. Upload & Dropzone Section */}
                <div className="no-print bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                            <h2 className="text-sm font-bold text-slate-800">
                                បញ្ចូល ឬ បិទភ្ជាប់រូបភាពកាត (អាចដាក់បានច្រើនរូប • Drag &amp; Drop / Ctrl + V)
                            </h2>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                                <FaPaste size={11} className="text-amber-600" />
                                អាចចុច <kbd className="font-mono bg-white px-1 py-0.5 rounded border border-amber-300 font-bold">Ctrl + V</kbd> ដើម្បីបន្ថែមរូប
                            </span>

                            <button
                                type="button"
                                onClick={() => setShowKioskTip(!showKioskTip)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-medium hover:bg-sky-100 cursor-pointer"
                            >
                                <FaInfoCircle size={11} className="text-sky-600" />
                                <span>ព្រីនភ្លាមៗ</span>
                            </button>
                        </div>
                    </div>

                    {showKioskTip && (
                        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-xs text-sky-900 space-y-1.5 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between font-bold">
                                <span>💡 របៀបព្រីនភ្លាមៗដោយមិនចាំបាច់ឆ្លងកាត់ផ្ទាំង Browser:</span>
                                <button type="button" onClick={() => setShowKioskTip(false)} className="text-sky-600 hover:text-sky-800">
                                    <FaTimes size={12} />
                                </button>
                            </div>
                            <p className="text-[11px] text-sky-800">
                                កម្មវិធីរុករកដូចជា Google Chrome និង Microsoft Edge ទាមទារឱ្យបង្ហាញផ្ទាំង Print Preview។ បើអ្នកចង់ឱ្យការចុចព្រីនបញ្ជូនទៅម៉ាស៊ីនព្រីនភ្លាមៗ អ្នកអាចបើក Chrome ដោយបន្ថែម parameter នេះទៅ Shortcut របស់ Chrome:
                            </p>
                            <code className="block bg-white p-2 rounded border border-sky-300 font-mono text-[11px] select-all font-bold text-sky-700">
                                chrome.exe --kiosk-printing
                            </code>
                        </div>
                    )}

                    {/* Multi-Image Dropzone & Thumbnail Manager */}
                    <div
                        onDragOver={canEdit ? handleDragOver : undefined}
                        onDragLeave={canEdit ? handleDragLeave : undefined}
                        onDrop={canEdit ? handleDrop : undefined}
                        onClick={canEdit && !images.length ? () => fileInputRef.current?.click() : undefined}
                        className={`relative rounded-xl border-2 border-dashed p-5 text-center transition-all duration-200 ${isDraggingUpload
                            ? 'border-emerald-500 bg-emerald-50/80 scale-[1.005] shadow-md'
                            : images.length
                                ? 'border-emerald-300 bg-emerald-50/20'
                                : 'border-slate-300 hover:border-emerald-400 bg-slate-50/60 hover:bg-slate-50 cursor-pointer'
                            }`}
                    >
                        {canEdit && (
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={handleFileInputChange}
                                className="hidden"
                            />
                        )}

                        {images.length > 0 ? (
                            <div className="space-y-3 text-left">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-slate-700">
                                        រូបភាពលើទំព័រ ({images.length}) • ចុចលើរូបដើម្បីកែសម្រួល ឬទាញផ្ទាល់លើ A4 Preview
                                    </p>
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 cursor-pointer"
                                        >
                                            <FaPlus size={10} />
                                            <span>បន្ថែមរូបភាព</span>
                                        </button>
                                    )}
                                </div>
                                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                    {images.map((item, idx) => {
                                        const isActive = item.id === selectedImage?.id;
                                        return (
                                            <div
                                                key={item.id}
                                                onClick={() => {
                                                    setSelectedImageId(item.id);
                                                    setSelectedAnnotationId(null);
                                                }}
                                                className={`flex items-center gap-3 rounded-xl border p-2.5 cursor-pointer transition-all ${
                                                    isActive
                                                        ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-200'
                                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="w-14 h-11 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                                                    <img src={item.src} alt={item.name} className="w-full h-full object-cover" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-xs font-bold text-slate-800 truncate">
                                                        រូបទី {idx + 1} · {item.name}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500 mt-0.5">
                                                        {item.sizeLabel} · {Math.round(item.width)}% ទទឹង
                                                    </p>
                                                </div>
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            removeImage(item.id);
                                                        }}
                                                        className="rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                                                        title="លុបរូបភាពនេះ"
                                                    >
                                                        <FaTrashAlt size={11} />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : (
                            <div className="py-3 flex flex-col items-center justify-center group">
                                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 group-hover:scale-110 group-hover:bg-emerald-100 transition-all shadow-2xs border border-emerald-100">
                                    <FaCloudUploadAlt size={28} />
                                </div>
                                <p className="text-sm font-bold text-slate-700">
                                    ទាញរូបភាពទម្លាក់ទីនេះ (អាចទម្លាក់ច្រើនរូប) ឬ ចុច Ctrl+V ដើម្បីបិទភ្ជាប់រូប
                                </p>
                                <p className="text-xs text-slate-500 mt-1">
                                    គាំទ្រឯកសារ PNG, JPG, JPEG, WEBP ឬរូបភាពដែលបាន Copy ពី Snipping Tool
                                </p>
                                {canEdit && (
                                    <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold shadow-xs hover:bg-emerald-700 transition-colors">
                                        <FaFileImage size={13} />
                                        <span>ជ្រើសរើសរូបភាពពីកុំព្យូទ័រ</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Margin & Image Adjustment Controls (for selected image) */}
                    {showAdjustments && selectedImage && canEdit && (
                        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-50/80 p-4 rounded-xl border border-slate-200 text-xs">
                            <div className="space-y-1.5">
                                <div className="flex justify-between font-semibold text-slate-700">
                                    <span>គម្លាតពីលើ (រូបទី {selectedIndex + 1}):</span>
                                    <span className="font-mono text-emerald-700 font-bold">{marginMetrics.topPx}px</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="900"
                                    step="5"
                                    value={marginMetrics.topPx}
                                    onChange={(e) => updateSelectedImage((item) => applyTopMarginPx(item, Number(e.target.value)))}
                                    className="w-full accent-emerald-600 cursor-pointer"
                                />
                                <p className="text-[10px] text-slate-400">តាមស្តង់ដារ: 100px</p>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex justify-between font-semibold text-slate-700">
                                    <span>គម្លាតសងខាង (ចំកណ្តាល):</span>
                                    <span className="font-mono text-emerald-700 font-bold">{marginMetrics.sidePx}px</span>
                                </div>
                                <input
                                    type="range"
                                    min="20"
                                    max="340"
                                    step="5"
                                    value={clampNumber(marginMetrics.sidePx, 20, 340)}
                                    onChange={(e) => updateSelectedImage((item) => applySideMarginPx(item, Number(e.target.value)))}
                                    className="w-full accent-emerald-600 cursor-pointer"
                                />
                                <p className="text-[10px] text-slate-400">តាមស្តង់ដារ: 200px</p>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex justify-between font-semibold text-slate-700">
                                    <span>ទំហំរូបភាព (Scale):</span>
                                    <span className="font-mono text-emerald-700 font-bold">{selectedImage.scalePercent}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="50"
                                    max="150"
                                    step="5"
                                    value={selectedImage.scalePercent}
                                    onChange={(e) => updateSelectedImage({ scalePercent: Number(e.target.value) })}
                                    className="w-full accent-emerald-600 cursor-pointer"
                                />
                                <p className="text-[10px] text-slate-400">ទំហំដើម: 100%</p>
                            </div>

                            <div className="flex flex-col justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={rotateBy90}
                                        className="flex-1 h-[32px] px-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                        <FaRedo size={11} className="text-emerald-600" />
                                        <span>បង្វិល 90° ({selectedImage.rotation}°)</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateSelectedImage((item) => ({ ...item, showBorder: !item.showBorder }))}
                                        className={`h-[32px] px-2.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${selectedImage.showBorder
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                            : 'bg-white border-slate-200 text-slate-600'
                                            }`}
                                    >
                                        <span>បន្ទាត់កាត់</span>
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => updateSelectedImage((item) => resetImageAspectRatio({
                                        ...applyTopMarginPx(applySideMarginPx(item, 200), 100),
                                        rotation: 0,
                                        scalePercent: 100,
                                        showBorder: false,
                                    }))}
                                    className="w-full h-[32px] rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold transition-colors cursor-pointer"
                                >
                                    កំណត់តាមលំនាំដើម (100px &amp; 200px)
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Image Editor Panel (for selected image) */}
                    {showEditor && selectedImage && canEdit && (
                        <div className="border border-violet-200 bg-violet-50/50 rounded-xl p-4 space-y-4">
                            <div className="flex items-center justify-between border-b border-violet-100 pb-2">
                                <h3 className="text-sm font-bold text-slate-800">
                                    កែរូបភាព · រូបទី {selectedIndex + 1}
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => {
                                        updateSelectedImage({
                                            crop: { top: 0, right: 0, bottom: 0, left: 0 },
                                            cropCorners: null,
                                            rotation: 0,
                                            brightness: 100,
                                            contrast: 100,
                                            shadow: 0,
                                            annotations: [],
                                        });
                                        setIsCropMode(false);
                                        setSelectedAnnotationId(null);
                                    }}
                                    className="text-[11px] font-semibold text-violet-700 hover:text-violet-900"
                                >
                                    កំណត់ឡើងវិញ
                                </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-semibold text-slate-700">ទម្រង់កាត់ជ្រុង៖</span>
                                <button
                                    type="button"
                                    aria-pressed={selectedImage.cropOutputMode === 'polygon'}
                                    onClick={() => updateSelectedImage({ cropOutputMode: 'polygon' })}
                                    className={`rounded-lg border px-3 py-1.5 font-semibold ${selectedImage.cropOutputMode === 'polygon'
                                        ? 'border-violet-400 bg-violet-100 text-violet-800'
                                        : 'border-slate-200 bg-white text-slate-600'
                                        }`}
                                >
                                    កាត់តាមរាងដែលទាញ
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={selectedImage.cropOutputMode === 'perspective'}
                                    onClick={() => updateSelectedImage({ cropOutputMode: 'perspective' })}
                                    className={`rounded-lg border px-3 py-1.5 font-semibold ${selectedImage.cropOutputMode === 'perspective'
                                        ? 'border-violet-400 bg-violet-100 text-violet-800'
                                        : 'border-slate-200 bg-white text-slate-600'
                                        }`}
                                >
                                    កែឲ្យត្រង់ជាចតុកោណ
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {Object.entries({
                                    top: 'កាត់ពីលើ',
                                    right: 'កាត់ពីស្តាំ',
                                    bottom: 'កាត់ពីក្រោម',
                                    left: 'កាត់ពីឆ្វេង',
                                }).map(([side, label]) => (
                                    <label key={side} className="space-y-1 block">
                                        <span className="flex justify-between text-[11px] font-semibold text-slate-700">
                                            <span>{label}</span>
                                            <span className="font-mono text-violet-700">{Math.round(selectedImage.crop[side])}%</span>
                                        </span>
                                        <input
                                            type="range"
                                            min="0"
                                            max="35"
                                            step="1"
                                            value={selectedImage.crop[side]}
                                            onChange={(event) => {
                                                const oppositeSide = side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : side === 'left' ? 'right' : 'left';
                                                updateSelectedImage((item) => ({
                                                    ...item,
                                                    crop: {
                                                        ...item.crop,
                                                        [side]: Math.min(Number(event.target.value), 99 - item.crop[oppositeSide]),
                                                    },
                                                    cropCorners: null,
                                                }));
                                            }}
                                            className="w-full accent-violet-600"
                                        />
                                    </label>
                                ))}
                                <label className="space-y-1 block">
                                    <span className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
                                        <span>បង្វិលរូបភាព</span>
                                        <span className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => changeRotation(-1)}
                                                aria-label="បង្វិលថយក្រោយ ១ ដឺក្រេ"
                                                className="w-7 h-7 rounded border border-violet-200 bg-white text-violet-700 hover:bg-violet-100"
                                            >
                                                −
                                            </button>
                                            <input
                                                type="number"
                                                min="-180"
                                                max="180"
                                                step="0.1"
                                                value={selectedImage.rotation}
                                                aria-label="មុំបង្វិលជាដឺក្រេ"
                                                onChange={(event) => {
                                                    const value = event.target.valueAsNumber;
                                                    if (Number.isFinite(value)) {
                                                        updateSelectedImage({ rotation: clampNumber(value, -180, 180) });
                                                    }
                                                }}
                                                className="w-16 h-7 rounded border border-violet-200 bg-white px-1 text-center font-mono text-violet-700"
                                            />
                                            <span className="font-mono text-violet-700">°</span>
                                            <button
                                                type="button"
                                                onClick={() => changeRotation(1)}
                                                aria-label="បង្វិលទៅមុខ ១ ដឺក្រេ"
                                                className="w-7 h-7 rounded border border-violet-200 bg-white text-violet-700 hover:bg-violet-100"
                                            >
                                                +
                                            </button>
                                        </span>
                                    </span>
                                    <input
                                        type="range"
                                        min="-180"
                                        max="180"
                                        step="0.1"
                                        value={selectedImage.rotation}
                                        onChange={(event) => updateSelectedImage({ rotation: Number(event.target.value) })}
                                        className="w-full accent-violet-600"
                                    />
                                </label>
                                <label className="space-y-1 block">
                                    <span className="flex justify-between text-[11px] font-semibold text-slate-700">
                                        <span>ពន្លឺ</span>
                                        <span className="font-mono text-violet-700">{selectedImage.brightness}%</span>
                                    </span>
                                    <input
                                        type="range"
                                        min="40"
                                        max="200"
                                        step="1"
                                        value={selectedImage.brightness}
                                        onChange={(event) => updateSelectedImage({ brightness: Number(event.target.value) })}
                                        className="w-full accent-violet-600"
                                    />
                                </label>
                                <label className="space-y-1 block">
                                    <span className="flex justify-between text-[11px] font-semibold text-slate-700">
                                        <span>កម្រិតពណ៌/Contrast</span>
                                        <span className="font-mono text-violet-700">{selectedImage.contrast}%</span>
                                    </span>
                                    <input
                                        type="range"
                                        min="50"
                                        max="200"
                                        step="1"
                                        value={selectedImage.contrast}
                                        onChange={(event) => updateSelectedImage({ contrast: Number(event.target.value) })}
                                        className="w-full accent-violet-600"
                                    />
                                </label>
                                <label className="space-y-1 block">
                                    <span className="flex justify-between text-[11px] font-semibold text-slate-700">
                                        <span>ស្រមោល</span>
                                        <span className="font-mono text-violet-700">{selectedImage.shadow}px</span>
                                    </span>
                                    <input
                                        type="range"
                                        min="0"
                                        max="30"
                                        step="1"
                                        value={selectedImage.shadow}
                                        onChange={(event) => updateSelectedImage({ shadow: Number(event.target.value) })}
                                        className="w-full accent-violet-600"
                                    />
                                </label>
                            </div>

                            <div className="border-t border-violet-100 pt-3 space-y-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-slate-700 mr-1">បន្ថែមលើរូប៖</span>
                                    <button
                                        type="button"
                                        onClick={() => addAnnotation('text')}
                                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5"
                                    >
                                        <FaFont className="text-violet-600" /> បន្ថែមអក្សរ
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => addAnnotation('box')}
                                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5"
                                    >
                                        <FaSquare className="text-violet-600" /> បន្ថែមប្រអប់
                                    </button>
                                </div>

                                {selectedImage.annotations.length > 0 && (
                                    <div className="flex flex-wrap gap-2">
                                        {selectedImage.annotations.map((annotation, index) => (
                                            <button
                                                key={annotation.id}
                                                type="button"
                                                onClick={() => setSelectedAnnotationId(annotation.id)}
                                                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                                                    annotation.id === selectedAnnotationId
                                                        ? 'bg-violet-100 border-violet-300 text-violet-800'
                                                        : 'bg-white border-slate-200 text-slate-600'
                                                }`}
                                            >
                                                {annotation.type === 'text' ? 'អក្សរ' : 'ប្រអប់'} {index + 1}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {selectedAnnotation && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-lg p-3">
                                        {selectedAnnotation.type === 'text' && (
                                            <>
                                                <label className="space-y-1 sm:col-span-2">
                                                    <span className="block text-[10px] font-semibold text-slate-600">អត្ថបទ</span>
                                                    <input
                                                        type="text"
                                                        value={selectedAnnotation.text}
                                                        onChange={(event) => updateSelectedAnnotation('text', event.target.value)}
                                                        className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="block text-[10px] font-semibold text-slate-600">ទំហំអក្សរ</span>
                                                    <input
                                                        type="number"
                                                        min="8"
                                                        max="72"
                                                        value={selectedAnnotation.fontSize}
                                                        onChange={(event) => updateSelectedAnnotation('fontSize', clampNumber(Number(event.target.value) || 8, 8, 72))}
                                                        className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                                                    />
                                                </label>
                                            </>
                                        )}
                                        <label className="space-y-1">
                                            <span className="block text-[10px] font-semibold text-slate-600">ពណ៌</span>
                                            <input
                                                type="color"
                                                value={selectedAnnotation.color}
                                                onChange={(event) => updateSelectedAnnotation('color', event.target.value)}
                                                className="h-8 w-full rounded border border-slate-200 bg-white"
                                            />
                                        </label>
                                        <label className="space-y-1">
                                            <span className="flex justify-between text-[10px] font-semibold text-slate-600"><span>ទីតាំង X</span><span>{selectedAnnotation.x}%</span></span>
                                            <input type="range" min="0" max="95" value={selectedAnnotation.x} onChange={(event) => updateSelectedAnnotation('x', Number(event.target.value))} className="w-full accent-violet-600" />
                                        </label>
                                        <label className="space-y-1">
                                            <span className="flex justify-between text-[10px] font-semibold text-slate-600"><span>ទីតាំង Y</span><span>{selectedAnnotation.y}%</span></span>
                                            <input type="range" min="0" max="95" value={selectedAnnotation.y} onChange={(event) => updateSelectedAnnotation('y', Number(event.target.value))} className="w-full accent-violet-600" />
                                        </label>
                                        {selectedAnnotation.type === 'box' && (
                                            <>
                                                <label className="space-y-1">
                                                    <span className="flex justify-between text-[10px] font-semibold text-slate-600"><span>ទទឹង</span><span>{selectedAnnotation.width}%</span></span>
                                                    <input type="range" min="5" max="80" value={selectedAnnotation.width} onChange={(event) => updateSelectedAnnotation('width', Number(event.target.value))} className="w-full accent-violet-600" />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="flex justify-between text-[10px] font-semibold text-slate-600"><span>កម្ពស់</span><span>{selectedAnnotation.height}%</span></span>
                                                    <input type="range" min="5" max="80" value={selectedAnnotation.height} onChange={(event) => updateSelectedAnnotation('height', Number(event.target.value))} className="w-full accent-violet-600" />
                                                </label>
                                            </>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                updateSelectedImage((item) => ({
                                                    ...item,
                                                    annotations: item.annotations.filter((ann) => ann.id !== selectedAnnotationId),
                                                }));
                                                setSelectedAnnotationId(null);
                                            }}
                                            className="self-end px-3 py-1.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-semibold"
                                        >
                                            លុបធាតុនេះ
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* 2. Interactive A4 Paper Preview */}
                <div className="space-y-3">
                    <div className="no-print flex flex-wrap items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                            <h2 className="text-sm font-bold text-slate-800">
                                ទម្រង់មើលជាមុនលើក្រដាស A4 (អាចអូសរំកិល ពង្រីកបង្រួម និងបង្វិលដោយម៉ៅផ្ទាល់)
                            </h2>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 font-mono text-[11px] text-emerald-800 font-bold border border-emerald-200">
                                ចំនួនព្រីន: {copies} សន្លឹក
                            </span>
                            {selectedImage && (
                                <span className="hidden sm:inline font-mono text-[11px] text-slate-600">
                                    លើ {marginMetrics.topPx}px • ឆ្វេង {marginMetrics.leftPx}px • ទទឹង {marginMetrics.widthPx}px
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Interactive Quick Toolbar above Preview */}
                    {selectedImage && canEdit && (
                        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs text-xs">
                            <div className="flex items-center gap-2">
                                <span className="rounded-md bg-emerald-50 px-2 py-1 font-bold text-emerald-800 border border-emerald-200">
                                    រូបទី {selectedIndex + 1}
                                </span>
                                <span className="text-[11px] text-slate-500 hidden sm:inline">
                                    ចុចអូសលើរូបដើម្បីប្តូរទីតាំង • អូសជ្រុងដើម្បីប្តូរទំហំ • អូសរង្វង់ខាងលើដើម្បីបង្វិល
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => updateSelectedImage((item) => centerImageHorizontally(item))}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 cursor-pointer"
                                    title="ដាក់រូបចំកណ្តាលក្រដាស"
                                >
                                    <FaAlignCenter size={11} className="text-emerald-600" />
                                    <span>ដាក់ចំកណ្តាល</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={rotateBy90}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                    <FaRedo size={10} className="text-emerald-600" />
                                    <span>90°</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={duplicateSelectedImage}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-800 cursor-pointer"
                                    title="ចម្លងរូបភាពនេះបន្ថែម ១ ទៀត"
                                >
                                    <FaCopy size={11} className="text-blue-600" />
                                    <span>ចម្លងរូប</span>
                                </button>
                                {images.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={bringSelectedToFront}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                        title="នាំរូបនេះមកខាងមុខ"
                                    >
                                        <FaLayerGroup size={11} className="text-indigo-600" />
                                        <span>មកមុខ</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => removeImage(selectedImage.id)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                    title="លុបរូបនេះ"
                                >
                                    <FaTrashAlt size={10} />
                                    <span>លុប</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Realistic A4 Canvas Workspace */}
                    <div className="no-print w-full bg-slate-200/70 rounded-2xl p-4 sm:p-8 flex justify-center items-start overflow-x-auto border border-slate-300/80 shadow-inner min-h-[500px]">
                        <div
                            ref={previewSheetRef}
                            onDragOver={canEdit ? handleDragOver : undefined}
                            onDragLeave={canEdit ? handleDragLeave : undefined}
                            onDrop={canEdit ? handleDrop : undefined}
                            onClick={(event) => {
                                if (event.target === previewSheetRef.current) {
                                    setSelectedAnnotationId(null);
                                }
                            }}
                            style={{
                                width: `${A4_WIDTH_PX}px`,
                                minWidth: `${A4_WIDTH_PX}px`,
                                height: `${A4_HEIGHT_PX}px`,
                                minHeight: `${A4_HEIGHT_PX}px`,
                                backgroundColor: '#ffffff',
                                boxShadow: '0 15px 40px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08)',
                                position: 'relative',
                                overflow: 'hidden',
                                boxSizing: 'border-box',
                            }}
                            className="transition-all duration-200 rounded-[2px] select-none"
                        >
                            <div className="absolute top-2 right-3 text-[10px] text-slate-300 font-mono select-none pointer-events-none z-10">
                                A4 PORTRAIT (210mm × 297mm) • {copies} PAGE(S)
                            </div>

                            {/* Center Alignment Guides */}
                            {snapGuides.centerX && (
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-30 border-l border-dashed border-emerald-500"
                                />
                            )}
                            {snapGuides.centerY && (
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-0 right-0 top-1/2 z-30 border-t border-dashed border-emerald-500"
                                />
                            )}

                            {/* Live Drag/Resize/Rotate HUD */}
                            {liveHud && (
                                <div className="pointer-events-none fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-mono font-semibold text-white shadow-xl">
                                    {liveHud.rotation !== undefined
                                        ? `Rotation: ${liveHud.rotation}°`
                                        : `Top: ${liveHud.topPx}px • Left: ${liveHud.leftPx}px • W: ${liveHud.widthPx}px${liveHud.heightPx !== undefined ? ` • H: ${liveHud.heightPx}px` : ''}`}
                                </div>
                            )}

                            {images.length > 0 ? (
                                images.map((image) => {
                                    const isSelected = image.id === selectedImage?.id;
                                    const { activeCorners, cropContentStyle } = getCropStyleForImage(image);
                                    const heightPercent = getRenderedHeightPercent(image);
                                    return (
                                        <div
                                            key={image.id}
                                            style={{
                                                position: 'absolute',
                                                left: `${image.x}%`,
                                                top: `${image.y}%`,
                                                width: `${image.width}%`,
                                                height: `${heightPercent}%`,
                                                transform: `rotate(${image.rotation}deg) scale(${image.scalePercent / 100})`,
                                                transformOrigin: 'center center',
                                                zIndex: isSelected ? 20 : 10,
                                            }}
                                        >
                                            {/* Direct Rotation Handle */}
                                            {isSelected && !isCropMode && canEdit && (
                                                <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex flex-col items-center z-30">
                                                    <button
                                                        type="button"
                                                        onPointerDown={(event) => startImageRotate(event, image)}
                                                        aria-label="បង្វិលរូបភាពដោយម៉ៅ"
                                                        title="អូសដើម្បីបង្វិលរូបភាព"
                                                        className="flex h-6 w-6 items-center justify-center rounded-full border border-emerald-600 bg-white text-emerald-700 shadow-md hover:bg-emerald-50 cursor-grab active:cursor-grabbing touch-none"
                                                    >
                                                        <FaSyncAlt size={10} />
                                                    </button>
                                                    <span className="h-2 w-px bg-emerald-500" aria-hidden="true" />
                                                </div>
                                            )}

                                            {/* Selection Frame + Resize Handles */}
                                            <div
                                                ref={(element) => {
                                                    if (element) cropFrameRefs.current.set(image.id, element);
                                                    else cropFrameRefs.current.delete(image.id);
                                                }}
                                                onPointerDown={(event) => startImageMove(event, image)}
                                                style={{
                                                    position: 'relative',
                                                    width: '100%',
                                                    height: '100%',
                                                    cursor: canEdit && !isCropMode ? 'move' : 'default',
                                                    overflow: image.cropOutputMode === 'perspective' ? 'hidden' : undefined,
                                                }}
                                                className={isSelected && canEdit
                                                    ? 'ring-2 ring-emerald-500 ring-offset-2'
                                                    : 'hover:ring-1 hover:ring-slate-400'}
                                            >
                                                <div
                                                    style={{
                                                        ...cropContentStyle,
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: '100%',
                                                    }}
                                                >
                                                    <img
                                                        src={image.src}
                                                        alt={image.name}
                                                        draggable={false}
                                                        className={`block w-full h-full select-none ${
                                                            image.showBorder ? 'border-2 border-dashed border-slate-400 p-0.5' : ''
                                                        }`}
                                                        style={{
                                                            filter: `brightness(${image.brightness}%) contrast(${image.contrast}%) drop-shadow(0 2px ${image.shadow}px rgba(0, 0, 0, 0.35))`,
                                                        }}
                                                    />
                                                    {renderAnnotations(image, { interactive: isSelected })}
                                                </div>

                                                {isSelected && isCropMode && canEdit && (
                                                    <div className="absolute inset-0 z-20" aria-label="Crop image edges">
                                                        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                                                            <polygon
                                                                points={[activeCorners.topLeft, activeCorners.topRight, activeCorners.bottomRight, activeCorners.bottomLeft]
                                                                    .map(({ x, y }) => `${x},${y}`).join(' ')}
                                                                fill="rgba(251, 191, 36, 0.1)"
                                                                stroke="#f59e0b"
                                                                strokeWidth="0.6"
                                                                strokeDasharray="2 1"
                                                                vectorEffect="non-scaling-stroke"
                                                            />
                                                        </svg>
                                                        {!image.cropCorners && (
                                                            <>
                                                                {renderCropHandle(image, 'top', 'h-3 cursor-ns-resize', 'កាត់ពីលើ')}
                                                                {renderCropHandle(image, 'bottom', 'h-3 cursor-ns-resize', 'កាត់ពីក្រោម')}
                                                                {renderCropHandle(image, 'left', 'w-3 cursor-ew-resize', 'កាត់ពីឆ្វេង')}
                                                                {renderCropHandle(image, 'right', 'w-3 cursor-ew-resize', 'កាត់ពីស្តាំ')}
                                                            </>
                                                        )}
                                                        {renderCropCornerHandle(image, 'topLeft', 'កែជ្រុងលើឆ្វេង')}
                                                        {renderCropCornerHandle(image, 'topRight', 'កែជ្រុងលើស្តាំ')}
                                                        {renderCropCornerHandle(image, 'bottomRight', 'កែជ្រុងក្រោមស្តាំ')}
                                                        {renderCropCornerHandle(image, 'bottomLeft', 'កែជ្រុងក្រោមឆ្វេង')}
                                                    </div>
                                                )}

                                                {isSelected && !isCropMode && canEdit && RESIZE_HANDLES.map(({ key, cursor, style }) => (
                                                    <button
                                                        key={key}
                                                        type="button"
                                                        onPointerDown={(event) => startImageResize(event, image, key)}
                                                        aria-label={`Resize ${key}`}
                                                        style={{ ...style, cursor }}
                                                        className="absolute z-30 h-3 w-3 rounded-sm border border-emerald-700 bg-white shadow-sm touch-none hover:bg-emerald-100"
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <div
                                    style={{
                                        marginTop: '100px',
                                        marginLeft: '200px',
                                        marginRight: '200px',
                                        width: 'calc(100% - 400px)',
                                    }}
                                    className="h-[220px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80 flex flex-col items-center justify-center p-6 text-center select-none"
                                    onClick={canEdit ? () => fileInputRef.current?.click() : undefined}
                                >
                                    <div className="w-12 h-12 rounded-xl bg-slate-200/80 text-slate-400 flex items-center justify-center mb-2">
                                        <FaIdCard size={24} />
                                    </div>
                                    <p className="text-xs font-bold text-slate-500">
                                        ទីតាំងរូបភាពកាតសម្គាល់ខ្លួន
                                    </p>
                                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                                        អាចដាក់បានច្រើនរូប ហើយប្រើម៉ៅទាញរំកិល ពង្រីកបង្រួម និងបង្វិលនៅលើក្រដាស A4 នេះផ្ទាល់
                                    </p>
                                    {canEdit && (
                                        <span className="mt-3 px-3 py-1 rounded-md bg-white border border-slate-200 text-slate-600 text-[11px] font-semibold shadow-2xs hover:bg-slate-100 cursor-pointer">
                                            + បញ្ចូលរូបភាពឥឡូវនេះ
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* 3. PHYSICAL PRINT SHEET (Portaled to document.body so sidebar/route-page transforms cannot shift coordinates) */}
            {createPortal(
                <div
                    id="print-a4-sheet"
                    style={{
                        display: 'none',
                        width: '210mm',
                        margin: 0,
                        padding: 0,
                        backgroundColor: '#ffffff',
                    }}
                >
                    {images.length > 0 && Array.from({ length: copies }).map((_, pageIndex) => (
                        <div
                            key={pageIndex}
                            className="printable-page"
                            style={{
                                width: '210mm',
                                height: '297mm',
                                minHeight: '297mm',
                                maxHeight: '297mm',
                                backgroundColor: '#ffffff',
                                boxSizing: 'border-box',
                                position: 'relative',
                                overflow: 'hidden',
                            }}
                        >
                            {images.map((image, imageIndex) => {
                                const { cropContentStyle } = getCropStyleForImage(image);
                                const heightPercent = getRenderedHeightPercent(image);
                                return (
                                    <div
                                        key={`${image.id}-${pageIndex}`}
                                        style={{
                                            position: 'absolute',
                                            left: `${image.x}%`,
                                            top: `${image.y}%`,
                                            width: `${image.width}%`,
                                            height: `${heightPercent}%`,
                                            transform: `rotate(${image.rotation}deg) scale(${image.scalePercent / 100})`,
                                            transformOrigin: 'center center',
                                            overflow: image.cropOutputMode === 'perspective' ? 'hidden' : undefined,
                                        }}
                                    >
                                        <div
                                            style={{
                                                ...cropContentStyle,
                                                position: 'relative',
                                                width: '100%',
                                                height: '100%',
                                            }}
                                        >
                                            <img
                                                src={image.src}
                                                alt={`Print ID Card ${imageIndex + 1} Page ${pageIndex + 1}`}
                                                className={`block w-full h-full ${
                                                    image.showBorder ? 'border border-dashed border-gray-400 p-0.5' : ''
                                                }`}
                                                style={{
                                                    filter: `brightness(${image.brightness}%) contrast(${image.contrast}%) drop-shadow(0 2px ${image.shadow}px rgba(0, 0, 0, 0.35))`,
                                                }}
                                            />
                                            {renderAnnotations(image)}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>,
                document.body,
            )}

            {/* 4. CONFIRM PRINT MODAL */}
            {showConfirmModal && createPortal(
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[999999] p-4 overflow-y-auto overscroll-none animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
                                    <FaPrint size={18} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-800">
                                        {t('confirmPrint', lang === 'km' ? 'បញ្ជាក់ការព្រីន' : 'Confirm print')}
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                        សូមពិនិត្យព័ត៌មានមុនពេលដំណើរការព្រីន
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                            >
                                <FaTimes size={14} />
                            </button>
                        </div>

                        <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                            <div className="flex items-center gap-3">
                                {images[0] && (
                                    <div className="w-16 h-12 rounded-lg overflow-hidden border border-slate-300 bg-white shrink-0 flex items-center justify-center">
                                        <img src={images[0].src} alt="Preview" className="w-full h-full object-cover" />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold text-slate-800 truncate">
                                        {images.length === 1 ? images[0].name : `${images.length} រូបភាពលើទំព័រ A4`}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        ចំនួនរូបភាពសរុប: {images.length} រូប
                                    </p>
                                </div>
                            </div>

                            <div className="border-t border-slate-200/80 pt-2.5 space-y-1.5 font-medium text-slate-600 text-[11px]">
                                <div className="flex justify-between items-center">
                                    <span>ចំនួនសន្លឹកព្រីនចេញ:</span>
                                    <span className="font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded border border-emerald-200">
                                        {copies} សន្លឹក
                                    </span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span>ទម្រង់ក្រដាស:</span>
                                    <span className="font-semibold text-slate-800">A4 បញ្ឈរ</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="h-[38px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                            >
                                {t('cancel')}
                            </button>
                            {canPerform('print') && (
                                <button
                                    type="button"
                                    onClick={handleExecutePrint}
                                    className="h-[38px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/20 border border-emerald-500 flex items-center gap-2 cursor-pointer active:scale-95"
                                >
                                    <FaPrint size={13} />
                                    <span>ព្រីនឥឡូវនេះ</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>,
                document.body,
            )}

            {/* 5. WARNING MODAL */}
            {warningModalMessage && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[999999] p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl border border-amber-200 max-w-sm w-full p-5 shadow-2xl text-center space-y-3.5 animate-in zoom-in-95 duration-200">
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200 shadow-2xs">
                            <FaExclamationTriangle size={22} />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-slate-800">សូមបញ្ជាក់ព័ត៌មាន</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">{warningModalMessage}</p>
                        </div>
                        <div className="pt-2">
                            <button
                                type="button"
                                onClick={() => setWarningModalMessage('')}
                                className="w-full h-[36px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-md shadow-amber-600/20 cursor-pointer"
                            >
                                យល់ព្រម
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PrintID;

import React, { useEffect, useRef, useState } from 'react';
import { FaFileContract } from 'react-icons/fa';
import CustomSelect from './CustomSelect';
import { listProductSettings } from '../../../../../services/productSettings';

const inputClass = "w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-sm text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400";
const labelClass = "block text-xs font-semibold text-gray-700 mb-1.5";

const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== '';
const hasNumericValue = (value) => /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(String(value ?? '').trim());
const getReferenceId = (value) => (value && typeof value === 'object' ? value._id : value) || '';
const selectBrandSetting = (rows, brandId) => (
    rows.find((row) => String(getReferenceId(row.brandId)) === String(brandId || ''))
    || rows.find((row) => !getReferenceId(row.brandId))
);
const formatTerm = (count, code) => `${count} ${code}${count === 1 ? '' : 's'}`;
const sanitizeNumericInput = (value) => {
    const sanitized = value.replace(/[^0-9.]/g, '');
    const decimalIndex = sanitized.indexOf('.');
    if (decimalIndex === -1) return sanitized;
    return `${sanitized.slice(0, decimalIndex + 1)}${sanitized.slice(decimalIndex + 1).replace(/\./g, '')}`;
};

const ContractInfo = ({ formData, updateFormData }) => {
    const [settings, setSettings] = useState([]);
    const [settingsError, setSettingsError] = useState('');
    const [settingsLoading, setSettingsLoading] = useState(true);
    const previousBrandId = useRef(formData.brandId);

    useEffect(() => {
        let current = true;
        setSettingsLoading(true);
        setSettingsError('');
        listProductSettings('', { brandId: formData.brandId })
            .then((rows) => {
                if (current) setSettings(rows);
            })
            .catch((error) => {
                if (current) setSettingsError(error.message || 'Could not load Product/Payment settings');
            })
            .finally(() => {
                if (current) setSettingsLoading(false);
            });
        return () => { current = false; };
    }, [formData.brandId]);

    const products = settings.filter((setting) => setting.settingType === 'Product');
    const selectedProduct = products.find((product) => (
        product._id === formData.productId || product.name === formData.product
    ));
    const productValue = selectedProduct?._id || (formData.product ? `legacy:${formData.product}` : '');
    const productOptions = [
        ...(formData.product && !selectedProduct
            ? [{ value: `legacy:${formData.product}`, label: `${formData.product} (Current)` }]
            : []),
        ...products.map((product) => ({ value: product._id, label: product.name })),
    ];

    const paymentMethods = settings.filter((setting) => (
        setting.settingType === 'Payment Method 1'
        && selectedProduct
        && getReferenceId(setting.productId) === selectedProduct._id
    ));
    const hasProduct = hasValue(formData.product);
    const paymentMethod = formData.paymentMethod1 || formData.paymentMethod;
    const hasPaymentMethod = hasProduct && hasValue(paymentMethod);
    const hasFrequency = hasPaymentMethod && hasValue(formData.frequency);
    const hasTerm = hasFrequency && hasValue(formData.term);
    const hasPawnPrice = hasTerm && hasNumericValue(formData.pawnPrice);
    const hasInterestRate = hasPawnPrice && hasNumericValue(formData.interestRate);
    const selectedPaymentMethod = paymentMethods.find((item) => (
        item._id === formData.paymentMethodId || item.name === paymentMethod
    ));
    const paymentMethodValue = selectedPaymentMethod?._id || (paymentMethod ? `legacy:${paymentMethod}` : '');
    const paymentMethodOptions = [
        ...(paymentMethod && !selectedPaymentMethod
            ? [{ value: `legacy:${paymentMethod}`, label: `${paymentMethod} (Current)` }]
            : []),
        ...paymentMethods.map((item) => ({ value: item._id, label: item.name })),
    ];

    const frequencies = settings.filter((setting) => (
        setting.settingType === 'Frequency'
        && selectedProduct
        && selectedPaymentMethod
        && getReferenceId(setting.productId) === selectedProduct._id
        && getReferenceId(setting.paymentMethodId) === selectedPaymentMethod._id
    ));
    const selectedFrequency = frequencies.find((item) => (
        item._id === formData.frequencyId || item.name === formData.frequency
    ));
    const frequencyValue = selectedFrequency?._id || (formData.frequency ? `legacy:${formData.frequency}` : '');
    const frequencyOptions = [
        ...(formData.frequency && !selectedFrequency
            ? [{ value: `legacy:${formData.frequency}`, label: `${formData.frequency} (Current)` }]
            : []),
        ...frequencies.map((item) => ({ value: item._id, label: item.name })),
    ];

    const matchingTermSettings = settings.filter((setting) => (
        setting.settingType === 'Term'
        && selectedProduct
        && selectedPaymentMethod
        && selectedFrequency
        && getReferenceId(setting.productId) === selectedProduct._id
        && getReferenceId(setting.paymentMethodId) === selectedPaymentMethod._id
        && getReferenceId(setting.frequencyId) === selectedFrequency._id
    ));
    const brandTermSettings = matchingTermSettings.filter((setting) => (
        String(getReferenceId(setting.brandId)) === String(formData.brandId || '')
    ));
    const termSettings = brandTermSettings.length
        ? brandTermSettings
        : matchingTermSettings.filter((setting) => !getReferenceId(setting.brandId));
    const termOptions = termSettings.flatMap((termSetting) => (
        Array.from({ length: termSetting.to - termSetting.from + 1 }, (_, index) => {
            const label = formatTerm(termSetting.from + index, selectedFrequency.code);
            return { value: label, label };
        })
    ));
    if (formData.term && !termOptions.some((option) => option.value === formData.term)) {
        termOptions.unshift({ value: `legacy:${formData.term}`, label: `${formData.term} (Current)` });
    }

    const matchingRateSettings = settings.filter((setting) => (
        setting.settingType === 'Interest & Principal'
        && selectedProduct
        && selectedPaymentMethod
        && selectedFrequency
        && getReferenceId(setting.productId) === selectedProduct._id
        && getReferenceId(setting.paymentMethodId) === selectedPaymentMethod._id
        && getReferenceId(setting.frequencyId) === selectedFrequency._id
    ));
    const rateSetting = selectBrandSetting(matchingRateSettings, formData.brandId);
    useEffect(() => {
        if (previousBrandId.current === formData.brandId) return;
        previousBrandId.current = formData.brandId;
        updateFormData({
            term: '',
            termPeriods: '',
            pawnPrice: '',
            interestRate: '',
            principal: '',
        });
    }, [formData.brandId, updateFormData]);

    useEffect(() => {
        if (!selectedFrequency) return;
        const interestRate = rateSetting ? String(rateSetting.interestRate) : '';
        const principal = rateSetting ? String(rateSetting.principalInstallment) : '';
        if (formData.interestRate !== interestRate || formData.principal !== principal) {
            updateFormData({ interestRate, principal });
        }
    }, [
        formData.brandId,
        formData.frequencyId,
        formData.interestRate,
        formData.principal,
        rateSetting?._id,
        selectedFrequency,
        updateFormData,
    ]);

    const paymentMethodKey = String(paymentMethod).toLowerCase().replace(/[\s_-]/g, '');
    const isFixedInstallment = paymentMethodKey === 'fixedinstallment';

    const handleProductChange = (value) => {
        const selected = products.find((product) => product._id === value);
        const legacyProduct = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
        updateFormData({
            productId: selected?._id || '',
            product: selected?.name || legacyProduct,
            paymentMethod: '',
            paymentMethod1: '',
            paymentMethodId: '',
            frequency: '',
            frequencyId: '',
            frequencyCode: '',
            term: '',
            termPeriods: '',
            pawnPrice: '',
            interestRate: '',
            principal: '',
        });
    };

    const handlePaymentMethodChange = (value) => {
        const selected = paymentMethods.find((item) => item._id === value);
        const legacyPaymentMethod = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
        const selectedName = selected?.name || legacyPaymentMethod;
        updateFormData({
            paymentMethod: selectedName,
            paymentMethod1: selectedName,
            paymentMethodId: selected?._id || '',
            frequency: '',
            frequencyId: '',
            frequencyCode: '',
            term: '',
            termPeriods: '',
            pawnPrice: '',
            interestRate: '',
            principal: '',
        });
    };

    const handleFrequencyChange = (value) => {
        const selected = frequencies.find((item) => item._id === value);
        const legacyFrequency = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
        const selectedName = selected?.name || legacyFrequency;
        const matchingRateSettings = selected && settings.filter((setting) => (
            setting.settingType === 'Interest & Principal'
            && getReferenceId(setting.productId) === selectedProduct?._id
            && getReferenceId(setting.paymentMethodId) === selectedPaymentMethod?._id
            && getReferenceId(setting.frequencyId) === selected._id
        ));
        const selectedRateSetting = selectBrandSetting(matchingRateSettings || [], formData.brandId);
        updateFormData({
            frequency: selectedName,
            frequencyId: selected?._id || '',
            frequencyCode: selected?.code || '',
            term: '',
            termPeriods: '',
            pawnPrice: '',
            interestRate: selectedRateSetting ? String(selectedRateSetting.interestRate) : '',
            principal: selectedRateSetting ? String(selectedRateSetting.principalInstallment) : '',
        });
    };

    const handleTermChange = (value) => {
        const term = value.startsWith('legacy:') ? value.slice('legacy:'.length) : value;
        const match = term.match(/^\s*(\d+)/);
        updateFormData({
            term,
            termPeriods: match ? Number(match[1]) : '',
            pawnPrice: '',
        });
    };

    const handlePawnPriceChange = (event) => {
        const pawnPrice = sanitizeNumericInput(event.target.value);
        updateFormData({ pawnPrice });
    };

    const termValue = formData.term && termOptions.some((option) => option.value === formData.term)
        ? formData.term
        : formData.term ? `legacy:${formData.term}` : '';

    return (
        <div className="space-y-6 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                <FaFileContract className="text-blue-600 text-sm" />
                <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                    Contract Information
                </h2>
            </div>

            {settingsError && <p className="rounded border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700" role="alert">{settingsError}</p>}
            {!settingsError && hasPaymentMethod && !isFixedInstallment && (
                <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800" role="alert">
                    Payment schedule is currently supported only for Fixed Installment.
                </p>
            )}
            {!settingsError && hasFrequency && !rateSetting && (
                <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800" role="alert">
                    Configure Interest &amp; Principal for this Product, Payment Method, and Frequency before creating a schedule.
                </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div>
                    <label className={labelClass}>
                        Product <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                        dataRequiredField="product"
                        value={productValue}
                        onChange={handleProductChange}
                        options={productOptions}
                        placeholder="Select Product"
                        disabled={settingsLoading || Boolean(settingsError)}
                    />
                </div>

                {hasProduct && (
                    <div>
                        <label className={labelClass}>
                            Payment Method 1 <span className="text-red-500">*</span>
                        </label>
                        <CustomSelect
                            dataRequiredField="paymentMethod1"
                            value={paymentMethodValue}
                            onChange={handlePaymentMethodChange}
                            options={paymentMethodOptions}
                            placeholder="Select Payment Method 1"
                            disabled={settingsLoading || Boolean(settingsError) || !paymentMethods.length}
                        />
                    </div>
                )}

                {hasPaymentMethod && (
                    <div>
                        <label className={labelClass}>
                            Frequency <span className="text-red-500">*</span>
                        </label>
                        <CustomSelect
                            dataRequiredField="frequency"
                            value={frequencyValue}
                            onChange={handleFrequencyChange}
                            options={frequencyOptions}
                            placeholder="Select Frequency"
                            disabled={settingsLoading || Boolean(settingsError) || !frequencies.length}
                        />
                    </div>
                )}

                {hasFrequency && (
                    <div>
                        <label className={labelClass}>
                            Term <span className="text-red-500">*</span>
                        </label>
                        <CustomSelect
                            dataRequiredField="term"
                            value={termValue}
                            onChange={handleTermChange}
                            options={termOptions}
                            placeholder="Select Term"
                            disabled={settingsLoading || Boolean(settingsError) || !termOptions.length}
                        />
                    </div>
                )}

                {hasTerm && (
                    <div>
                        <label className={labelClass}>
                            Pawn Price <span className="text-red-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                            <span className="absolute left-3 text-gray-400 font-bold">$</span>
                            <input
                                type="text"
                                data-required-field="pawnPrice"
                                inputMode="decimal"
                                value={formData.pawnPrice}
                                onChange={handlePawnPriceChange}
                                placeholder="Enter amount (e.g. 200)"
                                className={`${inputClass} pl-8`}
                            />
                        </div>
                    </div>
                )}

                {hasPawnPrice && (
                    <div>
                        <label className={labelClass}>
                            Interest Rate <span className="text-red-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                            <input
                                type="number"
                                data-required-field="interestRate"
                                min="0"
                                step="0.01"
                                value={formData.interestRate || (rateSetting ? String(rateSetting.interestRate) : '')}
                                readOnly
                                placeholder="Configured by Interest & Principal"
                                className={`${inputClass} pr-8`}
                            />
                            <span className="absolute right-3 text-gray-400 font-bold">%</span>
                        </div>
                        {rateSetting?.interestDescription && <p className="mt-1 text-xs text-gray-500">{rateSetting.interestDescription}</p>}
                    </div>
                )}

                {hasInterestRate && (
                    <div>
                        <label className={labelClass}>
                            Principal Installment <span className="text-red-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                            <input
                                type="number"
                                data-required-field="principal"
                                min="0"
                                step="0.01"
                                value={formData.principal || (rateSetting ? String(rateSetting.principalInstallment) : '')}
                                readOnly
                                placeholder="Configured by Interest & Principal"
                                className={`${inputClass} pr-8`}
                            />
                            <span className="absolute right-3 text-gray-400 font-bold">%</span>
                        </div>
                        {rateSetting?.principalDescription && <p className="mt-1 text-xs text-gray-500">{rateSetting.principalDescription}</p>}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ContractInfo;

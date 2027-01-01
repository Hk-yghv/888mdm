import { useCallback, useEffect, useRef, useState } from 'react';
import {
    createProductSetting,
    deleteProductSetting,
    getProductSetting,
    listProductSettings,
    updateProductSetting,
} from '../../../../services/productSettings';
import { listBrands } from '../../../../services/brands';
import ConfirmDeleteSetting from '../components/ConfirmDeleteSetting';
import ColorImageViewer from '../components/ColorImageViewer';
import ProductDeviceHeader from '../components/ProductDeviceHeader';
import ProductDeviceTable from '../components/ProductDeviceTable';
import ProductSettingForm from '../components/ProductSettingForm';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import {
    createEmptyForm,
    FIELDS,
    getReferenceId,
    getSettingLabel,
    SETTING_TYPES,
} from '../components/productDeviceConfig';
import { filterCurrentBrandRecords, getCurrentBrandId, isCurrentBrandRecord } from '../../../../utils/currentBrand';

const ProductDevice = () => {
    const { activeTab, setActiveTab, visibleTabs, canPerform } = useSubpageTabs(
        '/settings/product_device/list',
        SETTING_TYPES,
        SETTING_TYPES[0],
    );
    const currentBrandId = getCurrentBrandId();
    const [settings, setSettings] = useState([]);
    const [referenceSettings, setReferenceSettings] = useState([]);
    const [countsByType, setCountsByType] = useState({});
    const [totalCount, setTotalCount] = useState(0);
    const [maxOrderNum, setMaxOrderNum] = useState(0);
    const [brands, setBrands] = useState([]);
    const [brandLoading, setBrandLoading] = useState(true);
    const [brandError, setBrandError] = useState('');
    const [search, setSearch] = useState('');
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [formValues, setFormValues] = useState({});
    const [editingSetting, setEditingSetting] = useState(null);
    const [formError, setFormError] = useState('');
    const [formLoading, setFormLoading] = useState(false);
    const [formLoadError, setFormLoadError] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [imageTarget, setImageTarget] = useState(null);
    const [deletingId, setDeletingId] = useState('');
    const editRequestId = useRef(0);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const includeAllBrandsType = ['Term', 'Interest & Principal'].includes(activeTab)
                ? activeTab
                : '';
            const result = await listProductSettings(activeTab, {
                includeAllBrandsType,
                order: 'desc',
                page: currentPage,
                limit: itemsPerPage,
                search,
            });
            setSettings(result.settings);
            setTotalCount(result.totalCount);
            setCountsByType(result.countsByType);
            setMaxOrderNum(result.maxOrderNum);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Product/Device settings');
        } finally {
            setLoading(false);
        }
    }, [activeTab, currentPage, itemsPerPage, search]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    useEffect(() => {
        let current = true;
        listBrands()
            .then((rows) => {
                if (current) setBrands(rows);
            })
            .catch((requestError) => {
                if (current) setBrandError(requestError.message || 'Could not load Brand options');
            })
            .finally(() => {
                if (current) setBrandLoading(false);
            });
        return () => {
            current = false;
        };
    }, []);

    useEffect(() => setCurrentPage(1), [activeTab, itemsPerPage, search]);

    const filteredRows = settings;
    const pageCount = Math.max(1, Math.ceil(totalCount / itemsPerPage));
    const pageRows = settings;
    const firstItem = totalCount ? (currentPage - 1) * itemsPerPage + 1 : 0;
    const lastItem = Math.min(currentPage * itemsPerPage, totalCount);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const loadReferenceSettings = async (type) => {
        const sourceTypes = [...new Set(FIELDS[type]
            .map(({ source }) => source)
            .filter((source) => SETTING_TYPES.includes(source)))];
        const rows = await Promise.all(sourceTypes.map((source) => listProductSettings(source, { order: 'asc' })));
        return rows.flat();
    };

    const openCreateForm = async () => {
        const requestId = editRequestId.current + 1;
        editRequestId.current = requestId;
        setEditingSetting(null);
        setReferenceSettings([]);
        setFormValues({ ...createEmptyForm(activeTab), orderNum: maxOrderNum + 1 });
        setFormError('');
        setFormLoading(true);
        setFormLoadError(false);
        setFormOpen(true);
        try {
            const rows = await loadReferenceSettings(activeTab);
            if (requestId === editRequestId.current) setReferenceSettings(rows);
        } catch (requestError) {
            if (requestId === editRequestId.current) {
                setFormError(requestError.message || 'Could not load Product/Device options');
            }
        } finally {
            if (requestId === editRequestId.current) setFormLoading(false);
        }
    };

    const openEditForm = async (setting) => {
        const requestId = editRequestId.current + 1;
        editRequestId.current = requestId;
        const values = createEmptyForm(activeTab);
        values.orderNum = setting.orderNum || '';
        FIELDS[activeTab].forEach(({ key }) => {
            values[key] = typeof setting[key] === 'boolean'
                ? setting[key]
                : getReferenceId(setting[key]) || setting[key] || '';
        });
        setEditingSetting(setting);
        setReferenceSettings([]);
        setFormValues(values);
        setFormError('');
        setFormLoadError(false);
        setFormLoading(true);
        setFormOpen(true);

        try {
            const rows = await loadReferenceSettings(activeTab);
            if (requestId === editRequestId.current) {
                setReferenceSettings(rows);
            }
        } catch (requestError) {
            if (requestId === editRequestId.current) {
                setFormError(requestError.message || 'Could not load Product/Device options');
            }
        }
        if (activeTab === 'Color') {
            try {
                const fullSetting = await getProductSetting(setting._id);
                if (requestId === editRequestId.current) {
                    setFormValues((current) => ({
                        ...current,
                        imageData: fullSetting.imageData || '',
                        thumbnailData: fullSetting.thumbnailData || '',
                    }));
                }
            } catch (requestError) {
                if (requestId === editRequestId.current) {
                    setFormError(requestError.message || 'Could not load the saved Color image');
                    setFormLoadError(true);
                }
            }
        }
        if (requestId === editRequestId.current) setFormLoading(false);
    };

    const closeForm = () => {
        editRequestId.current += 1;
        setFormOpen(false);
        setFormLoading(false);
    };

    const updateFormField = (key, value) => {
        const dependentFields = {
            productTypeId: ['modelId', 'colorId', 'modelNumberId'],
            modelId: ['colorId', 'modelNumberId'],
            colorId: ['modelNumberId'],
            productId: ['paymentMethodId', 'frequencyId'],
            paymentMethodId: ['frequencyId'],
        };
        setFormValues((current) => ({
            ...current,
            [key]: value,
            ...Object.fromEntries((dependentFields[key] || []).map((field) => [field, ''])),
        }));
        setFormError('');
    };

    const getFieldOptions = (field) => {
        if (field.options) return field.options;
        if (field.source === 'Brand') {
            return filterCurrentBrandRecords(brands, currentBrandId)
                .map((brand) => ({ value: brand._id, label: brand.name }));
        }
        let options = referenceSettings.filter((setting) => setting.settingType === field.source);
        if (field.key === 'modelId' && formValues.productTypeId) {
            options = options.filter((setting) => getReferenceId(setting.productTypeId) === formValues.productTypeId);
        }
        if (field.key === 'colorId' && formValues.modelId) {
            options = options.filter((setting) => getReferenceId(setting.modelId) === formValues.modelId);
        }
        if (field.key === 'modelNumberId' && formValues.modelId && formValues.colorId) {
            options = options.filter((setting) => (
                getReferenceId(setting.modelId) === formValues.modelId
                && getReferenceId(setting.colorId) === formValues.colorId
            ));
        }
        if (field.key === 'paymentMethodId' && formValues.productId) {
            options = options.filter((setting) => getReferenceId(setting.productId) === formValues.productId);
        }
        if (field.key === 'frequencyId' && formValues.productId && formValues.paymentMethodId) {
            options = options.filter((setting) => (
                getReferenceId(setting.productId) === formValues.productId
                && getReferenceId(setting.paymentMethodId) === formValues.paymentMethodId
            ));
        }
        return options
            .sort((left, right) => Number(left.orderNum || 0) - Number(right.orderNum || 0))
            .map((setting) => ({ value: setting._id, label: setting.name }));
    };

    const handleSave = async (event) => {
        event.preventDefault();
        const requiredFields = FIELDS[activeTab].filter(({ required }) => required !== false);
        if (requiredFields.some(({ key }) => formValues[key] === '' || formValues[key] === undefined)) {
            setFormError('សូមបំពេញព័ត៌មានដែលបានដាក់សញ្ញា *។');
            return;
        }
        if (activeTab === 'Term') {
            const from = Number(formValues.from);
            const to = Number(formValues.to);
            if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < from || to > 600) {
                setFormError('From និង To ត្រូវជាចំនួនគត់ ហើយ To ត្រូវធំជាង ឬស្មើ From (អតិបរមា 600)។');
                return;
            }
        }

        const values = { settingType: activeTab, ...formValues };
        ['from', 'to', 'interestRate', 'principalInstallment'].forEach((key) => {
            if (values[key] !== undefined && values[key] !== '') values[key] = Number(values[key]);
        });

        setSaving(true);
        setFormError('');
        try {
            const saved = editingSetting
                ? await updateProductSetting(editingSetting._id, values)
                : await createProductSetting(values);
            setFormOpen(false);
            setMessage(`${editingSetting ? 'បានកែប្រែ' : 'បានបង្កើត'} ${getSettingLabel(activeTab)} ${saved.settingId} ដោយជោគជ័យ។`);
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'មិនអាចរក្សាទុកទិន្នន័យបានទេ។');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget._id);
        setError('');
        setMessage('');
        try {
            await deleteProductSetting(deleteTarget._id);
            setMessage(`បានលុប ${getSettingLabel(activeTab)} ${deleteTarget.settingId} ដោយជោគជ័យ។`);
            setDeleteTarget(null);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចលុបទិន្នន័យបានទេ។');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <ProductDeviceHeader
                    activeTab={activeTab}
                    search={search}
                    message={message}
                    error={error}
                    canCreate={canPerform('create')}
                    onSearchChange={setSearch}
                    onCreate={openCreateForm}
                    onRetry={refresh}
                />
                <ProductDeviceTable
                    activeTab={activeTab}
                    settingTypes={visibleTabs}
                    settings={settings}
                    countsByType={countsByType}
                    totalCount={totalCount}
                    loading={loading}
                    error={error}
                    deleting={Boolean(deletingId)}
                    rows={pageRows}
                    filteredRows={filteredRows}
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    pageCount={pageCount}
                    firstItem={firstItem}
                    lastItem={lastItem}
                    canEdit={(setting) => canPerform('edit')
                        && (!['Term', 'Interest & Principal'].includes(setting.settingType)
                            || isCurrentBrandRecord(setting, currentBrandId))}
                    canDelete={(setting) => canPerform('delete')
                        && (!['Term', 'Interest & Principal'].includes(setting.settingType)
                            || isCurrentBrandRecord(setting, currentBrandId))}
                    onTabChange={(type) => {
                        setActiveTab(type);
                        setSearch('');
                        setMessage('');
                        setError('');
                    }}
                    onEdit={openEditForm}
                    onDelete={setDeleteTarget}
                    onViewImage={setImageTarget}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={setItemsPerPage}
                />
            </div>

            {formOpen && (
                <ProductSettingForm
                    activeTab={activeTab}
                    editingSetting={editingSetting}
                    canSave={canPerform(editingSetting ? 'edit' : 'create')}
                    formValues={formValues}
                    formError={formError}
                    saving={saving}
                    loading={loading || formLoading || (formLoadError && !formValues.imageData)}
                    dependencyError={['Term', 'Interest & Principal'].includes(activeTab) ? brandError : ''}
                    loadingDependencies={['Term', 'Interest & Principal'].includes(activeTab) && brandLoading}
                    getFieldOptions={getFieldOptions}
                    onChange={updateFormField}
                    onValidationError={setFormError}
                    onClose={closeForm}
                    onSubmit={handleSave}
                />
            )}
            {deleteTarget && (
                <ConfirmDeleteSetting
                    activeTab={activeTab}
                    setting={deleteTarget}
                    deleting={Boolean(deletingId)}
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={handleDelete}
                />
            )}
            {imageTarget && (
                <ColorImageViewer setting={imageTarget} onClose={() => setImageTarget(null)} />
            )}
        </main>
    );
};

export default ProductDevice;

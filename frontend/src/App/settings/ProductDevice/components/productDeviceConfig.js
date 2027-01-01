export const SETTING_TYPES = [
    'Model',
    'Product Type',
    'Color',
    'Model Number',
    'Capacity',
    'ID Type',
    'Product',
    'Payment Method 1',
    'Payment Method 2',
    'Frequency',
    'Term',
    'Interest & Principal',
    'History Service',
    'History Service Status',
    'Contact',
];

export const SETTING_LABELS = {
    'History Service': 'History Service Name',
};

export const getSettingLabel = (type) => SETTING_LABELS[type] || type;

const FREQUENCY_CODE_OPTIONS = ['Day', 'Week', 'Month', 'Year'].map((code) => ({ value: code, label: code }));

export const FIELDS = {
    Model: [
        { key: 'productTypeId', label: 'Product Type', type: 'select', source: 'Product Type' },
        { key: 'name', label: 'Model', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    'Product Type': [
        { key: 'name', label: 'Product Type', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    Color: [
        { key: 'modelId', label: 'Model', type: 'select', source: 'Model' },
        { key: 'name', label: 'Color', type: 'text' },
        { key: 'imageData', label: 'Image', type: 'image', required: false },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    'Model Number': [
        { key: 'name', label: 'Model Number', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    Capacity: [
        { key: 'modelId', label: 'Model', type: 'select', source: 'Model' },
        { key: 'name', label: 'Capacity', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    'ID Type': [
        { key: 'name', label: 'ID Type', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    Product: [
        { key: 'name', label: 'Product', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    'Payment Method 1': [
        { key: 'productId', label: 'Product', type: 'select', source: 'Product' },
        { key: 'name', label: 'Payment Method 1', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    'Payment Method 2': [
        { key: 'name', label: 'Payment Method 2', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
        { key: 'showAccounts', label: 'Show From/To Account Fields', type: 'switch' },
    ],
    Frequency: [
        { key: 'productId', label: 'Product', type: 'select', source: 'Product' },
        { key: 'paymentMethodId', label: 'Payment Method 1', type: 'select', source: 'Payment Method 1' },
        { key: 'code', label: 'Code', type: 'select', options: FREQUENCY_CODE_OPTIONS },
        { key: 'name', label: 'Frequency', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    Term: [
        { key: 'productId', label: 'Product', type: 'select', source: 'Product' },
        { key: 'brandId', label: 'Brand', type: 'select', source: 'Brand' },
        { key: 'paymentMethodId', label: 'Payment Method 1', type: 'select', source: 'Payment Method 1' },
        { key: 'frequencyId', label: 'Frequency', type: 'select', source: 'Frequency' },
        { key: 'from', label: 'From', type: 'number', min: 1, step: 1 },
        { key: 'to', label: 'To', type: 'number', min: 1, step: 1 },
    ],
    'Interest & Principal': [
        { key: 'productId', label: 'Product', type: 'select', source: 'Product' },
        { key: 'brandId', label: 'Brand', type: 'select', source: 'Brand' },
        { key: 'paymentMethodId', label: 'Payment Method 1', type: 'select', source: 'Payment Method 1' },
        { key: 'frequencyId', label: 'Frequency', type: 'select', source: 'Frequency' },
        { key: 'interestRate', label: 'Interest Rate (%)', type: 'number', min: 0, step: '0.01' },
        { key: 'interestDescription', label: 'Description Interest', type: 'textarea', required: false },
        { key: 'principalInstallment', label: 'Principal Installment (%)', type: 'number', min: 0, step: '0.01' },
        { key: 'principalDescription', label: 'Description Principal', type: 'textarea', required: false },
    ],
    'History Service': [
        { key: 'name', label: 'Name', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    'History Service Status': [
        { key: 'name', label: 'Status', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
    Contact: [
        { key: 'name', label: 'Contact var name', type: 'text' },
        { key: 'description', label: 'Description', type: 'textarea', required: false },
    ],
};

export const COLUMNS = {
    Model: [['settingId', 'ID Model'], ['orderNum', 'Order num'], ['productTypeId.name', 'Product Type'], ['name', 'Model'], ['description', 'Description']],
    'Product Type': [['settingId', 'ID Product Type'], ['orderNum', 'Order num'], ['name', 'Product Type'], ['description', 'Description']],
    Color: [['settingId', 'ID Color'], ['orderNum', 'Order num'], ['modelId.name', 'Model'], ['name', 'Color'], ['thumbnailData', 'Image'], ['description', 'Description']],
    'Model Number': [['settingId', 'ID Model Number'], ['orderNum', 'Order num'], ['name', 'Model Number'], ['description', 'Description']],
    Capacity: [['settingId', 'ID Capacity'], ['orderNum', 'Order num'], ['modelId.name', 'Model'], ['name', 'Capacity'], ['description', 'Description']],
    'ID Type': [['settingId', 'ID Type ID'], ['orderNum', 'Order num'], ['name', 'ID Type'], ['description', 'Description']],
    Product: [['settingId', 'ID Product'], ['orderNum', 'Order num'], ['name', 'Product'], ['description', 'Description']],
    'Payment Method 1': [['settingId', 'ID Payment Method 1'], ['orderNum', 'Order num'], ['productId.name', 'Product'], ['name', 'Payment Method 1'], ['description', 'Description']],
    'Payment Method 2': [['settingId', 'ID Payment Method 2'], ['orderNum', 'Order num'], ['name', 'Payment Method 2'], ['description', 'Description'], ['showAccounts', 'Account Fields']],
    Frequency: [['settingId', 'ID Frequency'], ['orderNum', 'Order num'], ['productId.name', 'Product'], ['paymentMethodId.name', 'Payment Method 1'], ['code', 'Code'], ['name', 'Frequency'], ['description', 'Description']],
    Term: [['settingId', 'ID Term'], ['orderNum', 'Order num'], ['productId.name', 'Product'], ['brandId.name', 'Brand'], ['paymentMethodId.name', 'Payment Method 1'], ['frequencyId.name', 'Frequency'], ['from', 'From'], ['to', 'To']],
    'Interest & Principal': [['settingId', 'ID Interest & Principal'], ['orderNum', 'Order num'], ['productId.name', 'Product'], ['brandId.name', 'Brand'], ['paymentMethodId.name', 'Payment Method 1'], ['frequencyId.name', 'Frequency'], ['interestRate', 'Interest Rate (%)'], ['interestDescription', 'Description Interest'], ['principalInstallment', 'Principal Installment (%)'], ['principalDescription', 'Description Principal']],
    'History Service': [['settingId', 'ID History Service Name'], ['orderNum', 'Order num'], ['name', 'Name'], ['description', 'Description']],
    'History Service Status': [['settingId', 'ID History Service Status'], ['orderNum', 'Order num'], ['name', 'Status'], ['description', 'Description']],
    Contact: [['settingId', 'ID Contact'], ['orderNum', 'Order num'], ['name', 'Contact var name'], ['description', 'Description']],
};

export const textInputClass = 'w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100';
export const labelClass = 'mb-1.5 block text-xs font-semibold text-gray-700';

export const getReferenceId = (value) => (value && typeof value === 'object' ? value._id : value) || '';
export const readPath = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);

export const createEmptyForm = (type) => Object.fromEntries(
    FIELDS[type].map(({ key, type: fieldType }) => [key, fieldType === 'switch' ? true : '']),
);

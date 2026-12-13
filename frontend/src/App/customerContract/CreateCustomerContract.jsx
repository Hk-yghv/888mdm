import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaSave } from 'react-icons/fa';
import { CurrentAddressFields } from '../contract/applicent/components/create_contract/CustomerAddress';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import ColorImageSelect from '../contract/applicent/components/create_contract/ColorImageSelect';
import Route from '../../routes/Routes.json';
import {
  createCustomerContractDocument,
  getCustomerContractDocument,
  updateCustomerContractDocument,
} from '../../services/customerContractDocuments';
import { listProductSettings } from '../../services/productSettings';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const LABEL_CLASS = 'block text-sm font-medium text-gray-700';
const CONTACT_COUNT = 4;
const PHONE_BRAND_OPTIONS = [{ value: 'iPhone', label: 'iPhone' }];

const emptyContacts = () => Array.from({ length: CONTACT_COUNT }, () => ({
  name: '',
  phoneNumber: '',
  relationship: '',
}));

const stripIPhonePrefix = (value) => String(value || '').replace(/^iPhone\s+/i, '').trim();
const getReferenceId = (value) => (value && typeof value === 'object' ? value._id : value) || '';
const englishColorName = (value) => String(value || '')
  .replace(/[\u1780-\u17FF]+/g, ' ')
  .replace(/[\s/|,;:()-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function todayAsDateInput() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function emptyForm() {
  return {
    customerNameKh: '',
    dateOfBirth: '',
    idNumber: '',
    idIssueDate: '',
    signedDate: todayAsDateInput(),
    currentHouse: '',
    currentStreet: '',
    currentVillage: '',
    currentCommune: '',
    currentDistrict: '',
    currentProvince: '',
    phoneBrand: 'iPhone',
    deviceModel: '',
    color: '',
    imeiSerial: '',
    amount: '',
    amountInWords: '',
    rentalTerm: '',
    dailyLatePenalty: '',
    defaultPeriod: '',
    contacts: emptyContacts(),
  };
}

function TextField({ label, name, value, onChange, type = 'text', required = true, ...attributes }) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <input
        {...attributes}
        className={INPUT_CLASS}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        required={required}
      />
    </label>
  );
}

export default function CreateCustomerContract() {
  const canPerform = usePageActionPermissions(Route.customerContract.list);
  const navigate = useNavigate();
  const { contractId } = useParams();
  const isEditing = Boolean(contractId);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loadingContract, setLoadingContract] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [models, setModels] = useState([]);
  const [colors, setColors] = useState([]);
  const [colorDisplayMode, setColorDisplayMode] = useState('text');
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    let current = true;
    listProductSettings()
      .then((settings) => {
        if (current) {
          setModels(settings.filter((setting) => (
            setting.settingType === 'Model'
            && /^iPhone(?:\s|$)/i.test(String(setting.name || '').trim())
          )));
          setColors(settings.filter((setting) => setting.settingType === 'Color'));
        }
      })
      .catch((error) => {
        if (current) setSettingsError(error.message || 'Could not load model and color options');
      })
      .finally(() => {
        if (current) setLoadingSettings(false);
      });

    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!contractId) {
      setForm(emptyForm());
      setLoadingContract(false);
      setLoadError('');
      return undefined;
    }

    const controller = new AbortController();
    setLoadingContract(true);
    setLoadError('');
    getCustomerContractDocument(contractId, { signal: controller.signal })
      .then((contract) => {
        const editableContract = { ...contract };
        [
          'contractType',
          '_id',
          'brandId',
          'subBrandId',
          'createdBy',
          'createdAt',
          'updatedAt',
        ].forEach((field) => delete editableContract[field]);
        setForm({
          ...emptyForm(),
          ...editableContract,
          phoneBrand: 'iPhone',
          deviceModel: stripIPhonePrefix(contract.deviceModel),
          color: englishColorName(contract.color),
          contacts: Array.from({ length: CONTACT_COUNT }, (_, index) => ({
            name: contract.contacts?.[index]?.name || '',
            phoneNumber: contract.contacts?.[index]?.phoneNumber || '',
            relationship: contract.contacts?.[index]?.relationship || '',
          })),
          amount: String(contract.amount ?? ''),
          dailyLatePenalty: String(contract.dailyLatePenalty ?? ''),
        });
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setLoadError(error.message || 'Could not load this Customer Contract');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingContract(false);
      });

    return () => controller.abort();
  }, [contractId]);

  const updateFormData = (changes) => setForm((current) => ({ ...current, ...changes }));
  const handleChange = (event) => {
    const { name, value } = event.target;
    const normalizedValue = name === 'customerNameKh'
      ? value.replace(/[^\u1780-\u17D3\u17DD\s]/g, '')
      : name === 'idNumber'
        ? value.replace(/[\u1780-\u17FF]/g, '')
        : value;
    updateFormData({ [name]: normalizedValue });
  };

  const handleContactChange = (index, field, value) => {
    setForm((current) => ({
      ...current,
      contacts: current.contacts.map((contact, contactIndex) => (
        contactIndex === index ? { ...contact, [field]: value } : contact
      )),
    }));
  };

  const selectedModel = models.find((model) => (
    stripIPhonePrefix(model.name).toLowerCase() === String(form.deviceModel || '').trim().toLowerCase()
  ));
  const legacyModel = form.deviceModel && !selectedModel
    ? stripIPhonePrefix(form.deviceModel)
    : '';
  const modelValue = selectedModel?._id || (legacyModel ? `legacy:${legacyModel}` : '');
  const modelOptions = [
    ...(legacyModel ? [{ value: `legacy:${legacyModel}`, label: legacyModel }] : []),
    ...models.map((model) => ({
      value: model._id,
      label: stripIPhonePrefix(model.name),
    })),
  ];
  const availableColors = selectedModel
    ? colors
      .filter((color) => getReferenceId(color.modelId) === selectedModel._id)
      .map((color) => ({ ...color, name: englishColorName(color.name) }))
      .filter((color) => color.name)
    : [];
  const availableImageColors = availableColors.filter((color) => color.hasImage);
  const normalizedColor = englishColorName(form.color).toLowerCase();
  const selectedColor = normalizedColor
    ? availableColors.find((color) => color.name.toLowerCase() === normalizedColor)
    : undefined;
  const legacyColor = form.color && !selectedColor ? englishColorName(form.color) : '';
  const colorValue = selectedColor?._id || (legacyColor ? `legacy:${legacyColor}` : '');
  const colorOptions = [
    ...(legacyColor ? [{ value: `legacy:${legacyColor}`, label: legacyColor }] : []),
    ...availableColors.map((color) => ({ value: color._id, label: color.name })),
  ];
  const handleColorChange = (value) => {
    const selected = availableColors.find((color) => color._id === value);
    const stringValue = String(value || '');
    const legacyName = stringValue.startsWith('legacy:')
      ? stringValue.slice('legacy:'.length)
      : '';
    updateFormData({
      color: selected ? selected.name : legacyName,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError('');
    try {
      const values = {
        ...form,
        amount: Number(form.amount),
        dailyLatePenalty: Number(form.dailyLatePenalty),
      };
      const contract = isEditing
        ? await updateCustomerContractDocument(contractId, values)
        : await createCustomerContractDocument(values);
      navigate(Route.customerContract.list, {
        state: {
          success: `Customer Contract ${isEditing ? 'updated' : 'saved'} for ${contract.customerNameKh}.`,
        },
      });
    } catch (error) {
      setFormError(error.message || 'Could not save this Customer Contract');
    } finally {
      setSaving(false);
    }
  };

  if (!canPerform(isEditing ? 'edit' : 'create')) {
    return (
      <main className="min-w-0 flex-1 p-6">
        <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-900" role="alert">
          You do not have permission to {isEditing ? 'edit' : 'create'} Customer Contracts.
        </p>
      </main>
    );
  }

  return (
    <main className="min-w-0 flex-1 p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{isEditing ? 'Edit' : 'Create'} Customer Contract</h1>
          <p className="text-sm text-gray-500">
            {isEditing ? 'Update the customer and phone details for the agreement.' : 'Enter the customer and phone details for the agreement.'}
          </p>
        </div>
        <Link to={Route.customerContract.list} className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:text-blue-900">
          <FaArrowLeft /> Back to Customer Contracts
        </Link>
      </div>

      {formError && (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {formError}
        </p>
      )}

      {loadError && (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {loadError}
        </p>
      )}
      {loadingContract ? (
        <p className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          Loading Customer Contract…
        </p>
      ) : !loadError && (
      <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm md:p-6">
        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Agreement</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <span className={LABEL_CLASS}>Contract date</span>
              <CustomDatePicker
                value={form.signedDate}
                onChange={(value) => updateFormData({ signedDate: value })}
                valueFormat="iso"
                ariaLabel="Contract date"
                className="mt-1"
              />
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Customer information</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <TextField label="Customer name (Khmer)" name="customerNameKh" value={form.customerNameKh} onChange={handleChange} />
            <TextField label="Date of birth" name="dateOfBirth" type="date" value={form.dateOfBirth} onChange={handleChange} />
            <TextField label="Identity card number" name="idNumber" value={form.idNumber} onChange={handleChange} />
            <div>
              <span className={LABEL_CLASS}>Identity card issue date</span>
              <CustomDatePicker
                value={form.idIssueDate}
                onChange={(value) => updateFormData({ idIssueDate: value })}
                valueFormat="iso"
                ariaLabel="Identity card issue date"
                className="mt-1"
              />
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Contact information</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {form.contacts.map((contact, index) => (
              <fieldset key={index} className="rounded-md border border-gray-200 p-4">
                <legend className="px-1 text-sm font-semibold text-gray-700">Contact {index + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Name"
                    name={`contacts.${index}.name`}
                    value={contact.name}
                    onChange={(event) => handleContactChange(index, 'name', event.target.value)}
                    required={false}
                  />
                  <TextField
                    label="Phone number"
                    name={`contacts.${index}.phoneNumber`}
                    type="tel"
                    value={contact.phoneNumber}
                    onChange={(event) => handleContactChange(index, 'phoneNumber', event.target.value)}
                    required={false}
                  />
                  <TextField
                    label="Relationship"
                    name={`contacts.${index}.relationship`}
                    value={contact.relationship}
                    onChange={(event) => handleContactChange(index, 'relationship', event.target.value)}
                    required={false}
                  />
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        <section>
          <CurrentAddressFields formData={form} updateFormData={updateFormData} requireVillage />
        </section>

        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Phone information</h2>
          {settingsError && (
            <p className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
              {settingsError}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className={LABEL_CLASS}>Phone brand</span>
              <CustomSelect
                value={form.phoneBrand}
                onChange={(value) => updateFormData({ phoneBrand: value })}
                options={PHONE_BRAND_OPTIONS}
                placeholder="Select phone brand"
                ariaLabel="Phone brand"
                ariaRequired
              />
            </div>
            <div>
              <span className={LABEL_CLASS}>Model</span>
              <CustomSelect
                value={modelValue}
                onChange={(value) => {
                  const selected = models.find((model) => model._id === value);
                  const stringValue = String(value || '');
                  const legacyName = stringValue.startsWith('legacy:')
                    ? stringValue.slice('legacy:'.length)
                    : '';
                  updateFormData({
                    deviceModel: selected ? stripIPhonePrefix(selected.name) : legacyName,
                    color: '',
                  });
                }}
                options={modelOptions}
                placeholder={loadingSettings ? 'Loading models…' : 'Select model'}
                disabled={loadingSettings || Boolean(settingsError)}
                ariaLabel="Phone model"
                ariaRequired
                clearable
              />
            </div>
            <div>
              <span className={LABEL_CLASS}>Color</span>
              <div className="mt-1 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  {colorDisplayMode === 'text' ? (
                    <CustomSelect
                      value={colorValue}
                      onChange={handleColorChange}
                      options={colorOptions}
                      placeholder={loadingSettings ? 'Loading colors…' : 'Select color'}
                      disabled={loadingSettings || Boolean(settingsError) || !selectedModel}
                      ariaLabel="Phone color"
                      ariaRequired
                      clearable
                    />
                  ) : (
                    <ColorImageSelect
                      colors={availableImageColors}
                      selectedColor={selectedColor?.hasImage ? selectedColor : null}
                      value={colorValue}
                      placeholder={loadingSettings ? 'Loading color photos…' : 'Select color photo'}
                      onChange={handleColorChange}
                      disabled={loadingSettings || Boolean(settingsError) || !selectedModel}
                    />
                  )}
                </div>
                <div className="inline-flex shrink-0 rounded border border-gray-200 bg-white p-0.5" role="group" aria-label="Color selection mode">
                  {[
                    { value: 'text', label: 'Text' },
                    { value: 'image', label: 'Photo' },
                  ].map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => setColorDisplayMode(mode.value)}
                      aria-pressed={colorDisplayMode === mode.value}
                      className={`rounded px-2.5 py-1.5 text-[11px] font-semibold transition ${colorDisplayMode === mode.value ? 'bg-blue-700 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <TextField label="IMEI / Serial number" name="imeiSerial" value={form.imeiSerial} onChange={handleChange} />
            <TextField
              label="Amount used in both contracts (USD)"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={handleChange}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Rental terms</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <TextField label="Rental term" name="rentalTerm" value={form.rentalTerm} onChange={handleChange} placeholder="e.g. 12 months" />
            <TextField label="Late penalty per day (USD)" name="dailyLatePenalty" type="number" min="0.01" step="0.01" value={form.dailyLatePenalty} onChange={handleChange} />
            <TextField label="Non-payment period (optional)" name="defaultPeriod" value={form.defaultPeriod} onChange={handleChange} required={false} />
          </div>
        </section>

        <div className="flex justify-end border-t border-gray-100 pt-4">
          <button
            type="submit"
            disabled={saving || Boolean(loadError)}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
          >
            <FaSave /> {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Save Contract'}
          </button>
        </div>
      </form>
      )}
    </main>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaSave } from 'react-icons/fa';
import { CurrentAddressFields } from '../contract/applicent/components/create_contract/CustomerAddress';
import Route from '../../routes/Routes.json';
import { createCustomerContractDocument } from '../../services/customerContractDocuments';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const LABEL_CLASS = 'block text-sm font-medium text-gray-700';

function todayAsDateInput() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function emptyForm() {
  return {
    contractType: 'purchase',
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
    phoneBrand: '',
    deviceModel: '',
    color: '',
    imeiSerial: '',
    amount: '',
    amountInWords: '',
    rentalTerm: '',
    dailyLatePenalty: '',
    defaultPeriod: '',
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
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const updateFormData = (changes) => setForm((current) => ({ ...current, ...changes }));
  const handleChange = (event) => {
    const { name, value } = event.target;
    updateFormData({ [name]: value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError('');
    try {
      const contract = await createCustomerContractDocument({
        ...form,
        amount: Number(form.amount),
        dailyLatePenalty: form.contractType === 'rental' ? Number(form.dailyLatePenalty) : 0,
      });
      navigate(Route.customerContract.list, {
        state: { success: `Customer Contract saved for ${contract.customerNameKh}.` },
      });
    } catch (error) {
      setFormError(error.message || 'Could not save this Customer Contract');
    } finally {
      setSaving(false);
    }
  };

  if (!canPerform('create')) {
    return (
      <main className="min-w-0 flex-1 p-6">
        <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-900" role="alert">
          You do not have permission to create Customer Contracts.
        </p>
      </main>
    );
  }

  return (
    <main className="min-w-0 flex-1 p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Create Customer Contract</h1>
          <p className="text-sm text-gray-500">Enter the customer and phone details for the agreement.</p>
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

      <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm md:p-6">
        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Agreement</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className={LABEL_CLASS}>
              Contract type
              <select name="contractType" value={form.contractType} onChange={handleChange} className={INPUT_CLASS}>
                <option value="purchase">Purchase and Sale</option>
                <option value="rental">Rental</option>
              </select>
            </label>
            <TextField label="Contract date" name="signedDate" type="date" value={form.signedDate} onChange={handleChange} />
          </div>
        </section>

        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Customer information</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <TextField label="Customer name (Khmer)" name="customerNameKh" value={form.customerNameKh} onChange={handleChange} />
            <TextField label="Date of birth" name="dateOfBirth" type="date" value={form.dateOfBirth} onChange={handleChange} />
            <TextField label="Identity card number" name="idNumber" value={form.idNumber} onChange={handleChange} />
            <TextField label="Identity card issue date" name="idIssueDate" type="date" value={form.idIssueDate} onChange={handleChange} />
          </div>
        </section>

        <section>
          <CurrentAddressFields formData={form} updateFormData={updateFormData} requireVillage />
        </section>

        <section>
          <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Phone information</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <TextField label="Phone brand" name="phoneBrand" value={form.phoneBrand} onChange={handleChange} />
            <TextField label="Model" name="deviceModel" value={form.deviceModel} onChange={handleChange} />
            <TextField label="Color" name="color" value={form.color} onChange={handleChange} />
            <TextField label="IMEI / Serial number" name="imeiSerial" value={form.imeiSerial} onChange={handleChange} />
            <TextField
              label={form.contractType === 'rental' ? 'Monthly rent (USD)' : 'Purchase amount (USD)'}
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={handleChange}
            />
            <TextField label="Amount in words (Khmer, optional)" name="amountInWords" value={form.amountInWords} onChange={handleChange} required={false} />
          </div>
        </section>

        {form.contractType === 'rental' && (
          <section>
            <h2 className="mb-4 border-b border-gray-100 pb-2 text-sm font-bold uppercase tracking-wide text-gray-800">Rental terms</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <TextField label="Rental term" name="rentalTerm" value={form.rentalTerm} onChange={handleChange} placeholder="e.g. 12 months" />
              <TextField label="Late penalty per day (USD)" name="dailyLatePenalty" type="number" min="0.01" step="0.01" value={form.dailyLatePenalty} onChange={handleChange} />
              <TextField label="Non-payment period (optional)" name="defaultPeriod" value={form.defaultPeriod} onChange={handleChange} required={false} />
            </div>
          </section>
        )}

        <div className="flex justify-end border-t border-gray-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
          >
            <FaSave /> {saving ? 'Saving…' : 'Save Contract'}
          </button>
        </div>
      </form>
    </main>
  );
}

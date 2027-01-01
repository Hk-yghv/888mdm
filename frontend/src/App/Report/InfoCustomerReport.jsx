import { useMemo } from 'react';
import useContractList from '../contract/hooks/useContractList';
import { getCustomerAge, getFirstCycleCustomerGroups } from './customerReportUtils';
import { normalizeRelativePhones } from '../../utils/relativePhones';

const getCustomerName = (data) => [data.nameEn, data.nameKh].filter(Boolean).join(' / ') || '—';
const getPhoneNumbers = (...values) => values
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .map((value) => (value && typeof value === 'object' ? value.phone : value))
    .filter(Boolean)
    .join(', ') || '—';

const getAddress = (data, type) => [
    data[`${type}House`] && `ផ្ទះ ${data[`${type}House`]}`,
    data[`${type}Street`] && `ផ្លូវ ${data[`${type}Street`]}`,
    data[`${type}Village`] && `ភូមិ ${data[`${type}Village`]}`,
    data[`${type}Commune`] && `ឃុំ/សង្កាត់ ${data[`${type}Commune`]}`,
    data[`${type}District`] && `ស្រុក/ខណ្ឌ ${data[`${type}District`]}`,
    data[`${type}Province`] && `ខេត្ត/រាជធានី ${data[`${type}Province`]}`,
].filter(Boolean).join(', ') || '—';

const getPawnType = (data) => [
    data.product,
    data.deviceModel,
    data.modelNumber,
    data.capacity,
].filter(Boolean).join(' / ') || '—';

function InfoCustomerReport() {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const customers = useMemo(() => getFirstCycleCustomerGroups(contracts), [contracts]);

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="shrink-0">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Info customer</h1>
            </header>
            <div className="mt-4 w-full max-w-full overflow-x-auto border border-gray-300 bg-white shadow-sm">
                <table className="min-w-[1800px] w-full table-fixed border-collapse border border-gray-800 text-left text-xs">
                    <thead className="bg-[#f7deb0] text-gray-900">
                        <tr>
                            <th className="w-[4%] border border-black px-2 py-4 text-center">No</th>
                            <th className="w-[9%] border border-black px-2 py-4 text-center">idcustomer</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">Customer name</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-center">Date of birth</th>
                            <th className="w-[4%] border border-black px-2 py-4 text-center">Age</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">Current address</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">Birth Address</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">Permanent Address</th>
                            <th className="w-[8%] border border-black px-2 py-4 text-center">Phone number</th>
                            <th className="w-[8%] border border-black px-2 py-4 text-center">Relative phone number</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">ប្រភេទបញ្ចាំ</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 text-gray-800">
                        {loading && (
                            <tr><td colSpan={11} className="p-6 text-center text-gray-500">Loading customer information…</td></tr>
                        )}
                        {!loading && error && (
                            <tr><td colSpan={11} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>
                        )}
                        {!loading && !error && !customers.length && (
                            <tr><td colSpan={11} className="p-6 text-center text-gray-500">No first-cycle customers found.</td></tr>
                        )}
                        {!loading && !error && customers.map((customer, index) => {
                            const data = customer.latestContract?.data || {};
                            return (
                                <tr key={customer.key} className="hover:bg-amber-50">
                                    <td className="border border-black px-2 py-2 text-center">{index + 1}</td>
                                    <td className="border border-black px-3 py-2">{data.customerId || '—'}</td>
                                    <td className="border border-black px-3 py-2">{getCustomerName(data)}</td>
                                    <td className="border border-black px-3 py-2 text-center">{data.dob || '—'}</td>
                                    <td className="border border-black px-3 py-2 text-center">{getCustomerAge(data.dob) ?? '—'}</td>
                                    <td className="border border-black px-3 py-2">{getAddress(data, 'current')}</td>
                                    <td className="border border-black px-3 py-2">{getAddress(data, 'birth')}</td>
                                    <td className="border border-black px-3 py-2">{getAddress(data, 'permanent')}</td>
                                    <td className="border border-black px-3 py-2">{getPhoneNumbers(data.phones, data.phoneNumber, data.phone)}</td>
                                    <td className="border border-black px-3 py-2">{getPhoneNumbers(normalizeRelativePhones(data.relativePhones).map((relative) => relative.phone))}</td>
                                    <td className="border border-black px-3 py-2">{getPawnType(data)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                    {!loading && !error && (
                        <tfoot className="border-t-2 border-gray-800 bg-[#f7deb0] font-bold text-gray-900">
                            <tr>
                                <td colSpan={10} className="border border-gray-800 px-3 py-3">សរុបអតិថិជន</td>
                                <td className="border border-gray-800 px-3 py-3 text-center">{customers.length.toLocaleString()}</td>
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </main>
    );
}

export default InfoCustomerReport;

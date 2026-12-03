import ContractNumberLink from '../../../contract/components/ContractNumberLink';
import formatDateTime from '../../../contract/utils/formatDateTime';
import formatMoney from '../utils/formatMoney';
import khmerAmountWords from '../utils/khmerAmountWords';
import ReceiptLink from './ReceiptLink';

const DVRecipt = ({ receipts, selectedContractId, selectedReceipt }) => {
    const selected = receipts.find(({ contract, disbursement }) => (
        contract._id === selectedContractId && disbursement.dvReceipt === selectedReceipt
    ));
    const data = selected?.contract.data || {};
    const disbursement = selected?.disbursement;
    const paymentMethod = disbursement?.paymentMethod2 || selected?.contract.paymentMethod2 || '';
    const paidByCash = /cash/i.test(paymentMethod);

    return (
        <div className="min-w-0">
            {selectedReceipt && !selected && (
                <p role="alert" className="border-b border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    DV.Receipt {selectedReceipt} could not be found.
                </p>
            )}
            {selected && (
                <div className='p-20'>
                    <h2 className='text-center text-blue-800' style={{ fontFamily: 'moul' }}>ប័ណ្ណបញ្ចេញប្រាក់</h2>
                    <h2 className='text-center text-blue-800' style={{ fontFamily: 'khmer' }}>DISBURSEMENT VOUCHER</h2>
                    <div className='flex items-end justify-end'>
                        <div>
                            <div className='flex items-center justify-between gap-5'>
                                <div className='text-right'>DV.Recipt:</div>
                                <div className='border-b-2 border-black w-50 text-center text-blue-800'>{disbursement?.dvReceipt || '—'}</div>
                            </div>
                            <div className='flex items-center justify-between'>
                                <div className='text-right'>Date:</div>
                                <div className='border-b-2 border-black w-50 text-center text-blue-800'><i>{disbursement ? formatDateTime(disbursement.date || disbursement.recordedAt, disbursement.time) : '—'}</i></div>
                            </div>
                        </div>
                    </div>
                    <div className='w-full mt-10'>
                        <table className='border'>
                            <tbody className='border '>

                                <tr className='border '>
                                    <td className='border p-2 w-70'>ឈ្មោះអតិថិជន(Customer Name)</td>
                                    <td className='border p-2 w-70'>{data.nameKh || '—'}</td>
                                    <td className='border p-2 w-30 font-bold' colSpan={2} style={{ textDecoration: 'underline' }}><i>Payment by:</i></td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>លេខកិច្ចសន្យា(Ticket No)</td>
                                    <td className='border p-2 '>{selected?.contract.contractNumber || '—'}</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{!paidByCash ? '✓' : ''}</div>
                                    </td>
                                    <td className='border p-2 '>Bank</td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>ប្រភេទទ្រព្យ(LOB Type)</td>
                                    <td className='border p-2 '>{data.product || '—'}</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300'></div>
                                    </td>
                                    <td className='border p-2 '>TT</td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>ប្រាក់ដើមឱ្យខ្ចី(Principal Amount)</td>
                                    <td className='border p-2 '>{disbursement ? formatMoney(disbursement.amount) : '—'}</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{paidByCash ? '✓' : ''}</div>
                                    </td>
                                    <td className='border p-2 '>Cash</td>
                                </tr>
                                <tr className='border'>
                                    <td className='border p-2 w-70 h-20' style={{lineHeight: '2'}} colSpan={2} rowSpan={2}>
                                        <div>ជាអក្សរ(SAID IN WORDS):</div>
                                        <div className='pl-20'>
                                            {disbursement ? khmerAmountWords(disbursement.amount) : '—'}
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
            
        </div>
    );
};

export default DVRecipt;
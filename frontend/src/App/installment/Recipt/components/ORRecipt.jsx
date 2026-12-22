import ContractNumberLink from '../../../contract/components/ContractNumberLink';
import formatDateTime from '../../../contract/utils/formatDateTime';
import formatMoney from '../utils/formatMoney';
import khmerAmountWords from '../utils/khmerAmountWords';
import { getReceiptAmounts, getReceiptDetails } from '../utils/receiptDetails';
import ReceiptLink from './ReceiptLink';

const formatOptionalMoney = (value) => {
    const amount = Number(typeof value === 'string' ? value.replace(/[$,\s]/g, '') : value);
    const roundedAmount = Math.round((amount + Number.EPSILON) * 100) / 100;
    return Number.isFinite(amount) && roundedAmount !== 0 ? formatMoney(amount) : '';
};

const formatReceiptAmount = (amount, breakdown) => (
    breakdown?.length > 1
        ? `${breakdown.map(formatMoney).join(' + ')} = ${formatMoney(amount)}`
        : formatOptionalMoney(amount)
);

const ORRecipt = ({ receipts, selectedContractId, selectedReceipt }) => {
    const selected = receipts.find(({ contract, payment }) => (
        contract._id === selectedContractId && payment.orReceipt === selectedReceipt
    ));
    const details = selected ? getReceiptDetails(selected) : null;
    const reasonHeading = details?.amounts.systemFee > 0
        ? 'មូលហេតុ System Fee(Reason for System Fee):'
        : details?.amounts.other > 0 || details?.otherReason
            ? 'មូលហេតុផ្សេងៗ(Reason for Other):'
            : 'មូលហេតុពិន័យ(Reason for penalty):';
    const otherLabel = details?.amounts.systemFee > 0 ? 'System Fee' : 'ផ្សេងៗ';
    const otherReason = details?.amounts.systemFee > 0
        ? details.systemFeeReason
        : details?.otherReason;

    return (
        <div className="min-w-0">
            {selectedReceipt && !selected && (
                <p role="alert" className="border-b border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    OR.Receipt {selectedReceipt} could not be found.
                </p>
            )}
            {selected && (
                <div className='p-10 px-20'>
                    <h2 className='text-center text-blue-800' style={{ fontFamily: 'moul' }}>បង្កាន់ដៃទទួលប្រាក់</h2>
                    <h2 className='text-center text-blue-800' style={{ fontFamily: 'khmer' }}>OFFICEAL RECEIPT</h2>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-end' }}>
                        <div>
                            <div className='flex items-center justify-between gap-5'>
                                <div className='text-right'>OR.Recipt:</div>
                                <div className='border-b-2 border-black w-50 text-center text-blue-800'>{details.receiptNumber}</div>
                            </div>
                            <div className='flex items-center justify-between'>
                                <div className='text-right'>Date:</div>
                                <div className='border-b-2 border-black w-50 text-center text-blue-800'><i>{formatDateTime(details.date, details.time)}</i></div>
                            </div>
                        </div>
                    </div>
                    <div className='w-full mt-10'>
                        <table className='border'>
                            <tbody className='border '>

                                <tr className='border '>
                                    <td className='border p-2 w-70'>ឈ្មោះអតិថិជន(Customer Name)</td>
                                    <td className='border p-2 w-70'>{details.customerName}</td>
                                    <td className='border p-2 w-30 font-bold' colSpan={2} style={{ textDecoration: 'underline' }}><i>Payment by:</i></td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>លេខកិច្ចសន្យា(Ticket No)</td>
                                    <td className='p-2 text-blue-800'>{details.contractNumber}</td>
                                    <td className='border p-2 w-60'>Bank</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.isBank ? '✓' : ''}</div>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>ប្រភេទទ្រព្យ(LOB Type)</td>
                                    <td className='border p-2 '>{details.product}</td>
                                    <td className='border p-2 '>TT</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.isTT ? '✓' : ''}</div>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>បង់ប្រាក់ដើម(Principal Amount)</td>
                                    <td className='border p-2 '>{formatReceiptAmount(details.amounts.principal, details.amountBreakdown?.principal)}</td>
                                    <td className='border p-2 '>Cash</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.isCash ? '✓' : ''}</div>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>ការប្រាក់ និងសេវ៉ា(Interest&Fee )</td>
                                    <td className='border p-2 '>{formatReceiptAmount(details.amounts.interest, details.amountBreakdown?.interest)}</td>
                                    <td className='border p-2 '>ដាក់បញ្ចាំថ្មី</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'></div>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>ប្រាក់ពិន័យ(Penalty)</td>
                                    <td className='border p-2 '>{formatReceiptAmount(details.amounts.penalty, details.penaltyBreakdown)}</td>
                                    <td className='border p-2 '>បន្តសេវ៉ាបញ្ចាំ</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.isPaid ? '✓' : ''}</div>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2'>ថ្លៃប្រព័ន្ធ(System Fee)</td>
                                    <td className='border p-2 '>{formatOptionalMoney(details.amounts.systemFee)}</td>
                                    <td className='border p-2 '>លោះទ្រព្យបញ្ចាំ</td>
                                    <td className='p-2 flex items-center justify-center'>
                                        <div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.isPaidOff ? '✓' : ''}</div>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>ផ្សេងៗ(Other)</td>
                                    <td className='border p-2 '>{formatOptionalMoney(details.amounts.other)}</td>
                                    <td className='border p-2 ' colSpan={2}></td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70'>សរុប(Total)</td>
                                    <td className='p-2 text-red-500 font-bold'>{formatMoney(details.amounts.total)}</td>
                                    <td className='border p-2 font-bold' style={{ textDecoration: 'underline' }} colSpan={2}>
                                        <i>{reasonHeading}</i>
                                    </td>
                                </tr>
                                <tr className='border '>
                                    <td className='border p-2 w-70 h-20' style={{lineHeight: '2'}} colSpan={2} rowSpan={2}>
                                        <div>ជាអក្សរ(SAID IN WORDS):</div>
                                        <div className='pl-20'>
                                            {khmerAmountWords(details.amounts.total)}
                                        </div>
                                    </td>
                                    <td className='border p-2'>លុបចេញពីប្រព័ន្ធ(Erased)</td>
                                    <td className='p-2 flex items-center justify-center'><div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.isErasedPhone ? '✓' : ''}</div></td>
                                </tr>
                                <tr className='border '>
                                    {/* <td className='border p-2'>{otherLabel}({otherReason || '..........................................'})</td> */}
                                    <td className='border p-2'>ផ្សេងៗ(..........................................)</td>
                                    {/* <td className='p-2 flex items-center justify-center'><div className='w-5 h-5 border border-blue-300 text-center leading-5'>{details.amounts.systemFee > 0 || details.otherReason ? '✓' : ''}</div></td> */}
                                    <td className='p-2 flex items-center justify-center'><div className='w-5 h-5 border border-blue-300 text-center leading-5'></div></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

        </div>
    );
};

export default ORRecipt;
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getCustomerContractDocument } from '../../services/customerContractDocuments';
import khmerAmountWords from '../installment/Recipt/utils/khmerAmountWords';
import { FaArrowLeft, FaPrint } from 'react-icons/fa';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import './customerContractPrint.css';

export default function CustomerContractView() {
  const canPerform = usePageActionPermissions(Route.customerContract.list);
  const { contractId } = useParams();
  const [contract, setContract] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    getCustomerContractDocument(contractId, { signal: controller.signal })
      .then(setContract)
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') {
          setError(loadError.message || 'មិនអាចទាញទិន្នន័យបានទេ');
        }
      });

    return () => controller.abort();
  }, [contractId]);

  useEffect(() => {
    document.body.classList.add('customer-contract-printing');
    return () => document.body.classList.remove('customer-contract-printing');
  }, []);

  if (error) {
    return (
      <main className="min-w-0 flex-1 p-6">
        <p className="rounded-md border border-red-200 bg-red-50 p-4 text-red-700" role="alert">
          {error}
        </p>
      </main>
    );
  }

  if (!contract) {
    return (
      <main className="min-w-0 flex-1 p-6">
        <p className="rounded-md border border-gray-200 bg-white p-4 text-gray-600" role="status">
          កំពុងទាញទិន្នន័យ…
        </p>
      </main>
    );
  }

  const [year, month, day] = (contract.dateOfBirth || '').split('-');
  const [issueYear, issueMonth, issueDay] = (contract.idIssueDate || '').split('-');
  const [signYear, signMonth, signDay] = (contract.signedDate || '').split('-');
  const amount = Number(contract.amount);
  const months = Number.parseInt(contract.rentalTerm, 10);
  const monthlyRent =
    Number.isFinite(amount) && Number.isFinite(months) && months > 0
      ? amount / months + amount * 0.115
      : null;


  return (
    <main className="customer-contract-view min-h-[calc(100vh-52px)] min-w-0 flex-1 bg-gray-100 p-4 md:p-6">
      <style>
        {`
          p {
            font-size: 12pt;
            line-height: 25px;
          }
        `}
      </style>
      <div className="customer-contract-toolbar no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <Link
          to={Route.customerContract.list}
          className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <FaArrowLeft /> Back to Customer Contracts
        </Link>
        <h1 className="text-sm font-semibold text-gray-700">Customer name: {contract.customerNameKh || 'N/A'}</h1>
        {canPerform('print') && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <FaPrint /> Print
          </button>
        )}
      </div>
      <article className="customer-contract-paper relative mx-auto p-10 px-16 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">
        <h3 className='text-center' style={{ fontFamily: "moul", lineHeight: "25px", fontSize: '11pt' }}>ព្រះរាជាណាចក្រកម្ពុជា<br />ជាតិ សាសនា ព្រះមហាក្សត្រ<br /></h3>
        <h3 style={{ textAlign: "center", fontSize: "18pt" }} font="Symbol">6</h3>
        <h3 className='text-center' style={{ textDecoration: "underline", fontFamily: 'moul', fontSize: '12pt' }}>កិច្ចសន្យាជួល</h3>
        <p className='text-center'><i><b>ដោយនិងរវាង</b></i></p>
        <p><span className='pl-10'></span>
          <span style={{ fontFamily: 'moul' }}>កញ្ញា</span> ឃូ គីមហេង ភេទ ស្រី ថ្ងៃខែឆ្នាំកំណើត 05-09-2003 សញ្ជាតិ ខ្មែរ កាន់អត្តសញ្ញាណប័ណ្ណ 140164890 ចុះថ្ងៃទី 27-04-2020 ចេញដោយ ក្រសួងមហាផ្ទៃ ដែលមានអាសយដ្ឋាន បច្ចុប្បន្ន ភូមិប៉ាក់ខ្លង២ ឃុំ ប៉ាក់ខ្លង ស្រុកមណ្ឌលសីមា ខេត្តកោះកុង ជា<b>ភាគីម្ចាស់ទូរស័ព្ទ</b> (ចាប់ពីពេលនេះតទៅហៅថា <span style={{ fontFamily: 'moul' }}>ភាគី “ក”</span>) ។
        </p>
        <p className='text-center'><i><b>និង</b></i></p>
        <p><span className='pl-10'></span>
          <span style={{ fontFamily: 'moul' }}>លោក<span>/</span>លោកស្រី</span> {contract.customerNameKh || '.............................'} កើតថ្ងៃទី{day || '..........'} ខែ{month || '.........'} ឆ្នាំ{year || '..................'} សញ្ជាតិខ្មែរ កាន់អត្តសញ្ញាណប័ណ្ណលេខៈ {contract.idNumber || '................................'} ចុះថ្ងៃទី{issueDay || '........'} ខែ{issueMonth || '..........'} ឆ្នាំ{issueYear || '....................'} មានអាសយដ្ឋាននៅផ្ទះលេខ{contract.currentHouse || '...........'} ផ្លូវ{contract.currentStreet || '........'} ភូមិ{contract.currentVillage || '................'} ឃុំ/សង្កាត់{contract.currentCommune || '....................'} ស្រុក/ខណ្ឌ{contract.currentDistrict || '....................'} ខេត្ត/រាជធានី{contract.currentProvince || '....................'} ជា<b>ភាគីអ្នកជួល</b> (ចាប់ពីពេលនេះតទៅហៅថា <span style={{ fontFamily: 'moul' }}>ភាគី “ខ”</span>) ។
        </p>
        <p className='text-center' style={{ fontFamily: 'moul', lineHeight: '50px' }}>
          ភាគីទាំងពីរបានព្រមព្រៀងគ្នាអនុវត្តនូវលក្ខខណ្ឌទាំងឡាយដូចខាងក្រោម ៖
        </p>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ១៖</p>
          <p>
            ភាគី “ក” យល់ព្រមជួលទូរស័ព្ទម៉ាក <span style={{ display: 'inline-block', width: '14mm', textAlign: 'center' }}>{contract.phoneBrand || '..............................'}</span> ម៉ូដែល <span style={{ display: 'inline-block', width: '25mm', textAlign: 'center' }}>{contract.deviceModel || '.............................'}</span> ពណ៌ <span style={{ display: 'inline-block', width: '35mm', textAlign: 'right' }}>{contract.color || '.............................'}</span> <br />លេខIMEI/Serial៖<span style={{ display: 'inline-block', width: '35mm', textAlign: 'center' }}>{contract.imeiSerial || '.............................'}</span> ជូនភាគី “ខ” ក្នុងតម្លៃព្រមព្រៀងគ្នាចំនួន USD <span style={{ display: 'inline-block', width: '10mm', textAlign: 'right' }}>{monthlyRent === null ? '..................' : monthlyRent.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2, })}</span> <br />( {monthlyRent === null ? '..........................................................................................' : khmerAmountWords(monthlyRent)} ) ក្នុង១ខែ ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ២៖</p>
          <p>
            ភាគី “ក” យល់ព្រមជួលឱ្យភាគី “ខ” ក្នុងរយៈពេល<span style={{ display: 'inline-block', width: '25mm', textAlign: 'center' }}>{contract.rentalTerm || '........................'}</span><s>សប្តាហ៍</s>/ខែ គិតចាប់ពីថ្ងៃចុះកិច្ចសន្យានេះតទៅ។ ករណីភាគី “ខ” មានការយឺតយ៉ាវក្នុងការបង់ប្រាក់ឈ្នួល ភាគី “ខ” យល់ព្រមបង់ប្រាក់ពិន័យចំនួនUSD .......................(...............................ដុល្លារអាមេរិក) ក្នុង១ថ្ងៃ លើប្រាក់ដែលត្រូវបង់ រហូតដល់ថ្ងៃបង់ប្រាក់ឈ្នួលគ្រប់ចំនួនជូនភាគី “ក” ។ ក្នុងករណីដែលភាគី “ខ” ខកខានមិនបានបង់ការប្រាក់និងប្រាក់ដើម លើសរយៈពេល ............ (......) ខែ គិតចាប់ពីដល់ថ្ងៃកំណត់ត្រូវបង់ នោះចាត់ទុកថាភាគី “ខ” បានរំលោភបំពាន់កិច្ចសន្យាធ្ងន់ធ្ងរ ហើយភាគី “ខ” ត្រូវយកទូរស័ព្ទដែលបានជួលនេះមកប្រគល់ជូនភាគី “ក” វិញ។ ក្នុងករណីនេះ ភាគី “ខ” មិនមានសិទ្ធិ ជំទាស់ ឬទាមទារសំណងណាមួយពីភាគី “ក” ឡើយ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៣៖</p>
          <p>
            ចំពោះការជួលនេះភាគី “ខ” យល់ព្រមដោយស្មគ្រចិត្តគ្មានការបង្ខិតបង្ខំឱ្យភាគី “ក” ដាក់តំឡើងកម្មវិធីប្រព័ន្ធសុវត្ថិភាពក្នុងទូរស័ព្ទដែលបានជួលនេះ ក្នុងគោលបំណងដើម្បីឱ្យមានការគ្រប់គ្រងប្រើប្រាស់ឧបករណ៍សុវត្ថិភាពលើទូរស័ព្ទជួល ដោយភាគី “ក” មិនចូលប្រើប្រាស់ទិន្នន័យផ្ទាល់ខ្លួនរបស់ភាគី “ខ” ឡើយ ។ រាល់ទិន្នន័យផ្ទាល់ខ្លួនក្នុងទូរស័ព្ទជួលរបស់ភាគី “ខ” នោះភាគី “ខ” ត្រូវចាត់ចែងរក្សាទុកនិងត្រូវទទួលខុសត្រូវដោយខ្លួនឯង។ ករណីភាគី “ខ” មិនបានអនុវត្តបង់ប្រាក់ឈ្នួល ឬមិនបង់ប្រាក់ពិន័យឬមិនអនុវត្តតាមខ្លឹមសារនៃកិច្ចសន្យាជួលនេះ ភាគី “ក” មានសិទ្ធិក្នុងការចាក់សោប្លុក (Block ) កម្មវិធីប្រព័ន្ធសុវត្ថិភាពដែលបានដាក់ក្នុងទូរស័ព្ទដែលបានជួលនេះ មិនឱ្យភាគី “ខ” ប្រើប្រាស់ទូរស័ព្ទជួលបានឡើយ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៤៖</p>
          <p>
            ក្នុងអំឡុងពេលឬដល់ថ្ងៃកំណត់នៃកិច្ចសន្យាជួល ភាគី “ខ” មានសិទ្ធិទិញទូរស័ព្ទដែលជួលនេះ ពីភាគី “ក” ក្នុងតម្លៃដើមវិញ តាមកិច្ចសន្យាទិញ-លក់ បូករួមជាមួយប្រាក់ពិន័យ និងប្រាក់ឈ្នួលដែលបង់យឺតយ៉ាវ (ប្រសិនបើមាន)។ ករណីដល់ថ្ងៃកំណត់នៃកិច្ចសន្យាជួល បើភាគី “ខ” ពុំមានលទ្ធភាពទិញទូរស័ព្ទវិញទេ ភាគី “ខ” ត្រូវយកទូរស័ព្ទមកប្រគល់ជូនភាគី “ក” ជាកំហិត ហើយក្នុងអំឡុងពេលជួលនេះភាគី “ខ” ត្រូវថែរក្សាទូរស័ព្ទឱ្យដូចស្ថានភាពដើម កុំឱ្យមានការបាត់បង់ទូរស័ព្ទ ឬធ្វើឱ្យខូចខាតទូរស័ព្ទធ្ងន់ធ្ងរ លើកលែងតែការសឹករិចរឹលតាមធម្មជាតិ ។
          </p>
        </div>
        <p className="absolute bottom-10 right-16 m-0 text-right">១</p>
      </article>
      <br />
      <article className="customer-contract-paper relative mx-auto p-10 px-16 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៥៖</p>
          <p>
            ភាគី “ខ” មិនមានសិទ្ធិយកទូរស័ព្ទដែលជួលនេះទៅធ្វើការដាក់បញ្ចាំ លក់ រឺធ្វើអំពើណាមួយដែលនាំឱ្យបាត់បង់ប្រយោជន៍របស់ភាគី “ក” ឡើយ។ ប្រសិនបើភាគី “ខ” បានធ្វើឱ្យបាត់បង់ទូរស័ព្ទ ឬធ្វើឱ្យខូចខាតទូរស័ព្ទធ្ងន់ធ្ងរភាគី “ខ” ត្រូវប្រគល់ប្រាក់ដើមគ្រប់ចំនួនដែលភាគី “ខ” បានលក់មកឱ្យភាគី “ក” តាមកិច្ចសន្យាទិញ-លក់ បូករួមជាមួយប្រាក់ពិន័យ និងប្រាក់ឈ្នួលដែលបង់យឺតយ៉ាវ (ប្រសិនបើមាន) ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៦៖</p>
          <p>
            ភាគី “ខ” យល់ព្រមឱ្យភាគី “ក” ចាត់វិធានការណ៍តាមផ្លូវច្បាប់ទៅលើភាគី “ខ” ប្រសិនបើភាគី “ខ” មិនអនុវត្តតាមកាតព្វកិច្ចដូចមានចែងក្នុងកិច្ចសន្យានេះ។ ភាគីទាំងពីរសន្យាអនុវត្តកិច្ចសន្យានេះឱ្យបានត្រឹមត្រូវ ។ ក្នុងករណីភាគីណាមួយបំពានកិច្ចសន្យានេះត្រូវទទួលខុសត្រូវចំពោះមុខច្បាប់ និងសងការខូចខាតទៅភាគីរងការបំពានតាមច្បាប់ និងតាមការទាម ទារពីភាគីរងការបំពាន។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៧៖</p>
          <p>
            គូភាគីនៃកិច្ចសន្យា បានអាន និងយល់ដឹងទាំងស្រុង ទៅលើលក្ខខណ្ឌនៃកិច្ចសន្យាទាំងមូលមុនពេលផ្តិតមេដៃ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}><span className='p-7'></span></p>
          <p>
            កិច្ចសន្យានេះធ្វើឡើងជាភាសាខ្មែរចំនួន ០២ (ពីរ) ច្បាប់ដើម ដោយរក្សាទុកនៅ៖ <span style={{ fontFamily: 'moul' }}>ភាគី “ក”</span> ចំនួន ០១ ច្បាប់ <span style={{ fontFamily: 'moul' }}>ភាគី “ខ”</span> ចំនួន ០១ ច្បាប់។
          </p>
        </div>
        <p>
          <span style={{ fontFamily: 'moul' }}><i style={{ fontFamily: 'moul' }}>ដើម្បីជាសាក្ខីភាព</i> ភាគី “ក” <span>និង</span> ភាគី “ខ”</span> បានផ្តិតមេដៃ/ហត្ថលេខាដោយទទួលស្គាល់ និងយល់ព្រមទៅលើលក្ខខណ្ឌទាំងអស់នៃកិច្ចសន្យា និងចូលជាធរមានចាប់ពីថ្ងៃដែលបានផ្តិតមេដៃនេះតទៅ។
        </p>
        <p className='text-center'>
          ធ្វើនៅរាជធានីភ្នំពេញ, ថ្ងៃទី<span style={{ display: 'inline-block', width: '5mm', textAlign: 'left' }}>{signDay || '..'}</span> ខែ<span style={{ display: 'inline-block', width: '5mm', textAlign: 'left' }}>{signMonth || '................'}</span> ឆ្នាំ<span style={{ display: 'inline-block', width: '5mm', textAlign: 'left' }}>{signYear || '....................'}</span>
        </p>
        <div className='flex justify-between'>
          <p style={{ fontFamily: 'moul' }}>
            ស្នាមមេដៃស្តាំ <span>/</span> ហត្ថលេខា ភាគី “ក”
          </p>
          <p style={{ fontFamily: 'moul' }}>
            ស្នាមមេដៃស្តាំ <span>/</span> ហត្ថលេខា ភាគី “ខ”
          </p>
        </div>
        <p className="absolute bottom-10 right-16 m-0 text-right">២</p>
      </article>
      <br />
      <article className="customer-contract-paper relative mx-auto p-10 px-16 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">
        <h3 className='text-center' style={{ fontFamily: "moul", lineHeight: "20px", fontSize: '11pt' }}>ព្រះរាជាណាចក្រកម្ពុជា<br />ជាតិ សាសនា ព្រះមហាក្សត្រ<br /></h3>
        <h3 style={{ textAlign: "center", fontSize: "18pt" }} font="Symbol">6</h3>
        <h3 className='text-center' style={{ textDecoration: "underline", fontFamily: 'moul', fontSize: '12pt' }}>កិច្ចសន្យាទិញ-លក់</h3>
        <p className='text-center'><i><b>ដោយនិងរវាង</b></i></p>
        <p><span className='pl-10'></span>
          <span style={{ fontFamily: 'moul' }}>លោក<span>/</span>លោកស្រី</span> {contract.customerNameKh || '.............................'} កើតថ្ងៃទី{day || '..........'} ខែ{month || '.........'} ឆ្នាំ{year || '..................'} សញ្ជាតិខ្មែរ កាន់អត្តសញ្ញាណប័ណ្ណលេខៈ {contract.idNumber || '................................'} ចុះថ្ងៃទី{issueDay || '........'} ខែ{issueMonth || '..........'} ឆ្នាំ{issueYear || '....................'} មានអាសយដ្ឋាននៅផ្ទះលេខ{contract.currentHouse || '...........'} ផ្លូវ{contract.currentStreet || '........'} ភូមិ{contract.currentVillage || '................'} ឃុំ/សង្កាត់{contract.currentCommune || '....................'} ស្រុក/ខណ្ឌ{contract.currentDistrict || '....................'} ខេត្ត/រាជធានី{contract.currentProvince || '....................'} ជា<b>ភាគីអ្នកជួល</b> (ចាប់ពីពេលនេះតទៅហៅថា <span style={{ fontFamily: 'moul' }}>ភាគី “ក”</span>) ។        </p>
        <p className='text-center'><i><b>និង</b></i></p>
        <p><span className='pl-10'></span>
          <span style={{ fontFamily: 'moul' }}>កញ្ញា</span> ឃូ គីមហេង ភេទ ស្រី ថ្ងៃខែឆ្នាំកំណើត 05-09-2003 សញ្ជាតិ ខ្មែរ កាន់អត្តសញ្ញាណប័ណ្ណ 140164890 ចុះថ្ងៃទី 27-04-2020 ចេញដោយ ក្រសួងមហាផ្ទៃ ដែលមានអាសយដ្ឋាន បច្ចុប្បន្ន ភូមិប៉ាក់ខ្លង២ ឃុំ ប៉ាក់ខ្លង ស្រុកមណ្ឌលសីមា ខេត្តកោះកុង ជា<b>ភាគីម្ចាស់ទូរស័ព្ទ</b> (ចាប់ពីពេលនេះតទៅហៅថា <span style={{ fontFamily: 'moul' }}>ភាគី “ខ”</span>) ។
        </p>
        <p className='text-center' style={{ fontFamily: 'moul', lineHeight: '50px' }}>
          ភាគីទាំងពីរបានព្រមព្រៀងគ្នាអនុវត្តនូវលក្ខខណ្ឌទាំងឡាយដូចខាងក្រោម ៖
        </p>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ១៖</p>
          <p>
            ភាគី “ក” យល់ព្រមលក់ ហើយភាគី “ខ” យល់ព្រមទិញទូរស័ព្ទម៉ាក <span style={{ display: 'inline-block', width: '14mm', textAlign: 'center' }}>{contract.phoneBrand || '..............................'}</span> ម៉ូដែល <span style={{ display: 'inline-block', width: '25mm', textAlign: 'center' }}>{contract.deviceModel || '.............................'}</span> ពណ៌ <span style={{ display: 'inline-block', width: '30mm', textAlign: 'center' }}>{contract.color || '.............................'}</span> លេខIMEI/Serial៖<span style={{ display: 'inline-block', width: '30mm', textAlign: 'center' }}>{contract.imeiSerial || '.............................'}</span> ក្នុងតម្លៃព្រមព្រៀងគ្នាចំនួន USD <span style={{ display: 'inline-block', width: '10mm', textAlign: 'right' }}>{amount || '..................'}</span> ( {amount === null ? '..........................................................................................' : khmerAmountWords(amount)} ) ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ២៖</p>
          <p>
            ភាគី “ខ” យល់ព្រមប្រគល់ប្រាក់គ្រប់ចំនួនជូនភាគី “ក” នៅថ្ងៃចុះកិច្ចសន្យានេះ ហើយភាគី “ក” ក៏បានទទួលប្រាក់គ្រប់ចំនួនពីភាគី “ខ” ផងដែរ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៣៖</p>
          <p>
            ភាគី “ក” ធានាអះអាងថាទូរស័ព្ទដែលខ្លួនបានលក់ជូនភាគី “ខ” ខាងលើនេះ ជាទូរស័ព្ទកម្មសិទ្ធិស្របច្បាប់របស់ភាគី “ក” ដោយមិនជាប់ពាក់ព័ន្ធនឹងវិវាទ បំណុល រឺបទល្មើសណាមួយឡើយ។ ប្រសិនបើមិនដូចការធានាអះអាងនេះទេ ភាគី “ក” សុខចិត្តទទួលខុសត្រូវចំពោះមុខច្បាប់។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៤៖</p>
          <p>
            ភាគី “ក” និងភាគី “ខ” បានព្រមព្រៀងគ្នា ធ្វើការជួលទូរស័ព្ទដែលជាកម្មវត្ថុនៃការទិញ-លក់នេះ ជូនភាគី “ក” វិញ ក្នុងតម្លៃព្រមព្រៀងគ្នាតាមកិច្ចសន្យាជួល។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៥៖</p>
          <p>
            ភាគីទាំងពីរសន្យាអនុវត្តកិច្ចសន្យានេះឱ្យបានត្រឹមត្រូវ ។ ក្នុងករណីភាគីណាមួយបំពានកិច្ចសន្យានេះត្រូវទទួលខុសត្រូវចំពោះមុខច្បាប់ និងសងការខូចខាតទៅភាគីរងការបំពានតាមច្បាប់ និងតាមការទាម ទារពីភាគីរងការបំពាន។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}>ប្រការ៦៖</p>
          <p>
            គូភាគីនៃកិច្ចសន្យា បានអាន និងយល់ដឹងទាំងស្រុង ទៅលើលក្ខខណ្ឌនៃកិច្ចសន្យាទាំងមូលមុនពេលផ្តិតមេដៃ។
          </p>
        </div>
        <div className='flex gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}><span className='p-7'></span></p>
          <p>
            កិច្ចសន្យានេះធ្វើឡើងជាភាសាខ្មែរចំនួន ០២ (ពីរ) ច្បាប់ដើម ដោយរក្សាទុកនៅ៖
          </p>
        </div>
        <div className='flex justify-between gap-2 text-justify'>
          <p style={{ fontFamily: 'moul' }}><span className='p-7'></span></p>
          <div className='flex justify-between w-full'>
            <div>
              <p style={{ fontFamily: 'moul' }}>
                -	ភាគី “ក” <br />
                -	ភាគី “ខ”
              </p>
            </div>
            <div className='pr-10'>
              <p>
                ចំនួន     ០១ ច្បាប់ <br />
                ចំនួន     ០១ ច្បាប់
              </p>
            </div>
          </div>
        </div>
        <div className='flex gap-2 text-justify'>
          {/* <p style={{ fontFamily: 'moul' }}><span className='p-7'></span></p> */}
          <p>
            <i><span style={{ fontFamily: 'moul' }}>ដើម្បីជាសាក្ខីភាព ភាគី “ក”</span></i> និង <span style={{ fontFamily: 'moul' }}>ភាគី “ខ”</span> បានផ្តិតមេដៃ/ហត្ថលេខាដោយទទួលស្គាល់ និងយល់ព្រមទៅលើលក្ខខណ្ឌទាំងអស់នៃកិច្ចសន្យា និងចូលជាធរមានចាប់ពីថ្ងៃដែលបានផ្តិតមេដៃនេះតទៅ។
          </p>
        </div>
        <p className='text-center'>
          ធ្វើនៅរាជធានីភ្នំពេញ, ថ្ងៃទី<span style={{ display: 'inline-block', width: '5mm', textAlign: 'left' }}>{signDay || '..'}</span> ខែ<span style={{ display: 'inline-block', width: '5mm', textAlign: 'left' }}>{signMonth || '................'}</span> ឆ្នាំ<span style={{ display: 'inline-block', width: '5mm', textAlign: 'left' }}>{signYear || '....................'}</span>
        </p>
        <div className='flex justify-between'>
          <p style={{ fontFamily: 'moul' }}>
            ស្នាមមេដៃស្តាំ <span>/</span> ហត្ថលេខា ភាគី “ក”
          </p>
          <p style={{ fontFamily: 'moul' }}>
            ស្នាមមេដៃស្តាំ <span>/</span> ហត្ថលេខា ភាគី “ខ”
          </p>
        </div>
        <p className="absolute bottom-10 right-16 m-0 text-right">១</p>
      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-15 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">
        <h4 className='text-center' style={{ fontFamily: 'moul', fontSize: '12pt' }}>សេចក្តីជូនដំណឹង <br /> អំពីការគ្រប់គ្រងឥណទានក្រោយពេលខ្ចី </h4>
        <div className='border-2 border-red-500 w-full my-1'></div>

        <p>
          1. &nbsp; ការរំលឹកអំពីហានិភ័យ <br />
          • ប្រព័ន្ធអាំចនឹងធ្វើការចាក់សោរទូរស័ព្ទ(គ្រប់គ្រងឧបករណ៍)ពីចម្ងាយ ដែលធ្វើឱ្យទូរស័ព្ទមិនអាចប្រើប្រាស់បាន។ <br />
          • ការព្រមានអំពីការឈូសម៉ាស៊ីនទូរស័ព្ទ(Erased all content/Reset)តាមហាងខាងក្រៅ <br />
          &emsp;- ការដោះសោរឡើងវិញ(នៅពេលក្រោយ)អតិថិជននឹងត្រូវបង់ប្រាក់ចន្លោះពី $20 ដល់ $50។ <br />
          &emsp;- គ្រឿងទូរស័ព្ទគឺត្រូវបានចាក់សោរជាផ្លូវការ ទោះបីជាទូរសស័ព្ទនឡយកទៅឈូសម៉ាស៊ីនក៏ដោយ(ឈូសម៉ាស៊ីនក៏មិនអាចដោះសោរបានដែរ)។ <br />
          2. &nbsp; និតិវិធីដោះស្រាយក្រោយពេលយឺតយ៉ាវ <br />
          &emsp;- យន្តការសម្របសម្រួល ប្រសិនបើមានការលំបាកផ្នែគហិរញ្ញវត្ថុ គួរតែម្ចាស់ទាក់តងមកពិភាក្សារ។ <br />
          &emsp;- ការដោះដូរទ្រព្យសម្បត្តិ(ទូរស័ព្ទ)សងបំណុល យើងអាចទទួលទូរស័ព្ទដើម្បីទូទាត់បំណុល។ ប្រសិនបើតម្លៃទ្រពញយលើសពីបំណុល ទឹកប្រាក់ដែលនៅសល់នឹងត្រូវ​ប្រគល់ជូនវិញ។
        </p>
        <div className='bg-red-500 w-ful p-3 flex items-center justify-center text-white mt-20'>
          លេខទូរស័ព្ទទំនាក់ទំនងតែមួយគត់៖ 012 568 854
        </div>

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">
        <h1 className="text-center" style={{ fontFamily: 'moul' }}>លិខិតធានាអះអាង</h1>
        <p>
          ខ្ញុំបាទ/នាងខ្ញុំឈ្មោះ................................កាន់អតសញ្ញាណបណ្ណលេខ.................ចុះទី............
          មានអាសយដ្ឋាននៅផ្ទះលេខ...........ភូមិ.............ឃុំ.................ស្រុក...................ខេត្ត...........។
          <br /><br />
          សូមបញ្ជាក់ និងយល់ព្រមថាពីពេលនេះតទៅ រាល់ពេលដែលត្រូវបង់សងប្រាក់ត្រឡបមកក្រុមហ៊ុនវិញគឺត្រូវផ្ទេរទៅគណនីដែលបានកំណត់ខាងក្រោមប៉ុណ្នោះ៖ br

        </p>
        <table className="border border-gray-500 w-full p-2">
          <tbody>
            <tr>
              <td>ឈ្មោះធនាគារ</td>
              <td>ឈ្មោះគណនីធធនាគារ</td>
              <td>លេខគណនីធនាគារ</td>
            </tr>
            <tr>
              <td>Advanced Bank of Asia Limited</td>
              <td>SREYLEN ROEURN</td>
              <td>008546023</td>
            </tr>
          </tbody>
        </table>

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">

      </article>
      <br />
      <article className="customer-contract-paper mx-auto p-10 text-justify" style={{ fontFamily: 'simreap' }} aria-label="Blank A4 contract sheet">

      </article>
    </main>
  );
}

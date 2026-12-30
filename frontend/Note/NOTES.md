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
          ខ្ញុំបាទ/នាងខ្ញុំឈ្មោះ {contract.customerNameKh || '................................'} កាន់អតសញ្ញាណបណ្ណលេខ {contract.idNumber || '.................'} ចុះថ្ងៃទី {issueDay || '..'} ខែ {issueMonth || '..'} ឆ្នាំ {issueYear || '....'} មានអាសយដ្ឋាននៅផ្ទះលេខ {contract.currentHouse || '...........'} ភូមិ {contract.currentVillage || '.............'} ឃុំ {contract.currentCommune || '.................'} ស្រុក {contract.currentDistrict || '...................'} ខេត្ត {contract.currentProvince || '...........'} ។
          <br /><br />
          សូមបញ្ជាក់ និងយល់ព្រមថាពីពេលនេះតទៅ រាល់ពេលដែលត្រូវបង់សងប្រាក់ត្រឡបមកក្រុមហ៊ុនវិញគឺត្រូវផ្ទេរទៅគណនីដែលបានកំណត់ខាងក្រោមប៉ុណ្នោះ៖

        </p>
        <table className="mt-4 w-full border-collapse border border-gray-500">
          <tbody>
            <tr>
              <td className="border border-gray-500 p-2 font-semibold">ឈ្មោះធនាគារ</td>
              <td className="border border-gray-500 p-2 font-semibold">ឈ្មោះគណនីធនាគារ</td>
              <td className="border border-gray-500 p-2 font-semibold">លេខគណនីធនាគារ</td>
            </tr>
            <tr>
              <td className="border border-gray-500 p-2">Advanced Bank of Asia Limited</td>
              <td className="border border-gray-500 p-2">SREYLEN ROEURN</td>
              <td className="border border-gray-500 p-2">008546023</td>
            </tr>
          </tbody>
        </table>

      </article>

{contract.permanentHouse || "..........."} ផ្លូវ
{contract.permanentStreet || "........"} ភូមិ
{contract.permanentVillage || "................"} ឃុំ/សង្កាត់
{contract.permanentCommune || "...................."} ស្រុក/ខណ្ឌ
{contract.permanentDistrict || "...................."} ខេត្ត/រាជធានី
{contract.permanentProvince || "...................."} ជា



$base = "https://api.sys-888.houv.online/api/contracts?stage=activated_list&paginate=true&page=1&limit=10&dateField=registrationDate
"
$stamp = [guid]::NewGuid().ToString("N")

1..1000 | ForEach-Object {
  $url = "$base/api/__security_scan_test_$stamp-$_"
  try {
    $response = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 5 -UseBasicParsing
    $code = [int]$response.StatusCode
  } catch {
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode
    } else {
      $code = "network error"
    }
  }
  Write-Output "$_`: $code"
}
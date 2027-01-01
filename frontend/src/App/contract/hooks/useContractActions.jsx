import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { MdCheckCircle } from 'react-icons/md';
import { applyContractAction, updateContractLinks } from '../../../services/contracts';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';
import ModalCEOApprovalAction from '../approve/components/ModalCEOApprovalAction';
import ModalConfirmApprovalAction from '../approve/components/ModalConfirmApprovalAction';
import ModalCancelContract from '../applicent/components/create_contract/ModalCancelContract';
import ModalSubmitContract from '../applicent/components/create_contract/ModalSubmitContract';
import { getFirstIncompleteCreateContractRequirement } from '../applicent/page/applicantFormUtils';
import ModalContractLinks from '../components/ModalContractLinks';
import ModalTerminationRequest from '../terminate/components/ModalTerminationRequest';
import ModalConfirmUnenrole from '../terminate/components/ModalConfirmUnenrole';
import ModalKillContract from '../terminate/components/ModalKillContract';

const getName = (contract) => contract.data?.nameEn || contract.data?.nameKh || '—';
const getAmount = (contract) => contract.data?.pawnPrice
  ? `${contract.data?.term || ''} / ${contract.data.pawnPrice}`.trim()
  : '';

export default function useContractActions(refresh) {
  const navigate = useNavigate();
  const canEditApplicant = usePageActionPermissions('/contract/applicant/applicant_create');
  const [selectedItem, setSelectedItem] = useState(null);
  const [actionType, setActionType] = useState('approve');
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [negativeActionConfirmOpen, setNegativeActionConfirmOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [terminationRequestOpen, setTerminationRequestOpen] = useState(false);
  const [confirmUnenroleOpen, setConfirmUnenroleOpen] = useState(false);
  const [killContractOpen, setKillContractOpen] = useState(false);
  const [confirmRejectTerminateOpen, setConfirmRejectTerminateOpen] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3000);
  };

  const openAction = (contract, action) => {
    if (action === 'submit') {
      const missingRequirement = getFirstIncompleteCreateContractRequirement(contract.data || {});
      if (missingRequirement) {
        if (!canEditApplicant('edit')) {
          showToast('You do not have permission to edit this Applicant. Ask an administrator to complete the required fields.');
          return;
        }
        navigate('/contract/applicant/applicant_create', {
          state: {
            editMode: true,
            contractId: contract._id,
            contractData: contract.data || {},
            createBy: contract.createBy,
            contractStatus: contract.status,
            returnPath: '/contract/applicant/applicant_list',
            submitMissingRequirement: missingRequirement,
          },
        });
        return;
      }
    }
    setSelectedItem({
      ...contract,
      customerName: getName(contract),
      model: contract.data?.deviceModel || '',
      imei: contract.data?.imei || '',
      monthlyAmount: getAmount(contract),
    });
    setError('');
    if (action === 'submit') setSubmitOpen(true);
    else if (action === 'cancelDraft') setCancelOpen(true);
    else if (action === 'link') setLinksOpen(true);
    else if (action === 'requestTerminate') setTerminationRequestOpen(true);
    else if (action === 'confirmTerminate') setConfirmUnenroleOpen(true);
    else if (action === 'killContract') setKillContractOpen(true);
    else if (action === 'rejectTerminate') setConfirmRejectTerminateOpen(true);
    else if (['reject', 'failed', 'cancel'].includes(action)) {
      setActionType(action);
      setNegativeActionConfirmOpen(true);
    }
    else {
      setActionType(action);
      setApprovalOpen(true);
    }
  };

  const sendAction = async (id, details, close) => {
    try {
      const result = await applyContractAction(id, details);
      close();
      setError('');
      await refresh();
      const alertWarnings = Array.isArray(result?.alertWarnings) ? result.alertWarnings : [];
      showToast(alertWarnings.length
        ? `Saved, but the Telegram alert has an issue: ${alertWarnings.join('; ')}`
        : 'Saved successfully');
      return true;
    } catch (requestError) {
      setError(requestError.message);
      showToast(requestError.message);
      return false;
    }
  };

  const confirmApprovalAction = (details) => sendAction(
    details.item._id,
    {
      action: details.actionType,
      officerName: details.officerName,
      date: details.date,
      time: details.time,
      imei: details.imei,
      amount: details.amount,
      fromAccount: details.fromAccount,
      toAccount: details.toAccount,
      referent: details.referent,
      dvReceipt: details.dvReceipt,
      remark: details.remark,
      comment: details.comment,
      paymentMethod2: details.paymentMethod2 || details.bankAccount || details.fromAccount,
      paymentMethod2SettingId: details.paymentMethod2SettingId,
      bankAccount: details.bankAccount || details.paymentMethod2 || details.fromAccount,
    },
    () => setApprovalOpen(false),
  );

  const continueNegativeAction = () => {
    setNegativeActionConfirmOpen(false);
    setApprovalOpen(true);
  };

  const confirmSubmit = ({ createBy, executedBy, registrationsBy, date, time }) => sendAction(
    selectedItem._id,
    { action: 'submit', createBy, executedBy, registrationsBy, date, time },
    () => setSubmitOpen(false),
  );

  const confirmCancel = ({ cancelledBy }) => sendAction(
    selectedItem._id,
    { action: 'cancel', officerName: cancelledBy },
    () => setCancelOpen(false),
  );

  const confirmTerminationRequest = ({ date, officerName, description }) => sendAction(
    selectedItem._id,
    { action: 'requestTerminate', date, officerName, description },
    () => setTerminationRequestOpen(false),
  );

  const confirmUnenrole = () => sendAction(
    selectedItem._id,
    { action: 'finalizeTerminate' },
    () => setConfirmUnenroleOpen(false),
  );

  const confirmKillContract = ({ killedBy, comment }) => sendAction(
    selectedItem._id,
    { action: 'killContract', killedBy, comment },
    () => setKillContractOpen(false),
  );

  const confirmRejectTerminate = () => sendAction(
    selectedItem._id,
    { action: 'rejectTerminate' },
    () => setConfirmRejectTerminateOpen(false),
  );

  const saveLinks = async (details) => {
    try {
      await updateContractLinks(selectedItem._id, details);
      setError('');
      await refresh();
      const sectionLabels = {
        facebook: 'Facebook',
        telegram: 'Telegram',
        urlFile: 'URL File',
      };
      showToast(details.section === 'all'
        ? 'Facebook, Telegram, and URL File details saved'
        : `${sectionLabels[details.section] || 'Customer link'} details saved`);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    }
  };

  const overlays = createPortal(
    <>
      <ModalCEOApprovalAction
        isOpen={approvalOpen}
        onClose={() => setApprovalOpen(false)}
        onConfirm={confirmApprovalAction}
        actionType={actionType}
        itemData={selectedItem}
      />
      <ModalConfirmApprovalAction
        isOpen={negativeActionConfirmOpen}
        onClose={() => setNegativeActionConfirmOpen(false)}
        onConfirm={continueNegativeAction}
        actionType={actionType}
        customerName={selectedItem ? getName(selectedItem) : ''}
      />
      <ModalSubmitContract
        isOpen={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onSubmit={confirmSubmit}
        customerName={selectedItem ? getName(selectedItem) : ''}
        initialCreateBy={selectedItem?.createBy || ''}
      />
      <ModalCancelContract
        isOpen={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onCancelContract={confirmCancel}
        customerName={selectedItem ? getName(selectedItem) : ''}
      />
      <ModalContractLinks
        isOpen={linksOpen}
        onClose={() => {
          setLinksOpen(false);
          setError('');
        }}
        onSave={saveLinks}
        contract={selectedItem}
        error={error}
      />
      <ModalTerminationRequest
        isOpen={terminationRequestOpen}
        onClose={() => {
          setTerminationRequestOpen(false);
          setError('');
        }}
        onConfirm={confirmTerminationRequest}
        customerName={selectedItem ? getName(selectedItem) : ''}
        error={error}
      />
      <ModalConfirmUnenrole
        isOpen={confirmUnenroleOpen}
        onClose={() => {
          setConfirmUnenroleOpen(false);
          setError('');
        }}
        onConfirm={confirmUnenrole}
        customerName={selectedItem ? getName(selectedItem) : ''}
        error={error}
      />
      <ModalConfirmUnenrole
        isOpen={confirmRejectTerminateOpen}
        onClose={() => {
          setConfirmRejectTerminateOpen(false);
          setError('');
        }}
        onConfirm={confirmRejectTerminate}
        customerName={selectedItem ? getName(selectedItem) : ''}
        error={error}
        title="Reject Termination Request"
        message="Reject this termination request and restore the contract status to Activated?"
        confirmText="Reject"
      />
      <ModalKillContract
        isOpen={killContractOpen}
        onClose={() => {
          setKillContractOpen(false);
          setError('');
        }}
        onConfirm={confirmKillContract}
        customerName={selectedItem ? getName(selectedItem) : ''}
        contractNumber={selectedItem?.killContract?.originalContractNumber || selectedItem?.contractNumber}
        error={error}
      />
      {error && <div role="alert" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</div>}
      {toast && (
        <div className="fixed bottom-8 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-gray-900/95 px-5 py-2.5 text-xs font-medium text-white shadow-2xl">
          <MdCheckCircle className="text-base text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </>,
    document.body,
  );

  return ({ openAction, overlays });
}

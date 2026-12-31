import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CiMenuKebab } from 'react-icons/ci';
import { MdCheckCircleOutline, MdDeleteForever, MdEdit, MdHistory, MdInsertLink, MdOutlineCancel, MdOutlineEmail } from 'react-icons/md';
import { HiMiniCalendarDateRange } from 'react-icons/hi2';
import { PagePermissionsContext, usePageActionPermissions } from '../../../utils/pageTabPermissions';
import { canReadRoute } from '../../../utils/routePermissions';

const ACTION_PERMISSION_LOCATIONS = {
  applicant: { route: '/contract/applicant/applicant_list' },
  ceo: { route: '/contract/approve/approval_list', tabId: 'ceo' },
  enrole: { route: '/contract/approve/approval_list', tabId: 'enrole' },
  accounting: { route: '/contract/approve/approval_list', tabId: 'accounting' },
  pending_terminate: { route: '/contract/terminate/terminate_list', tabId: 'terminate' },
  activated: { route: '/contract/activate/activate_list' },
  redeemed: { route: '/contract/redeem/redeem_list', tabId: 'redeem' },
  redeemed_unenroled: { route: '/contract/redeem/redeem_list', tabId: 'unenrole' },
  comments: { route: '/contract/comment/comment_list' },
  rejected: { route: '/contract/rejected_cencelled/list', tabId: 'ceo' },
  failed_enrole: { route: '/contract/rejected_cencelled/list', tabId: 'enrole' },
  cancelled: { route: '/contract/rejected_cencelled/list', tabId: 'accounting' },
  unenroled: { route: '/contract/terminate/terminate_list', tabId: 'unenrole' },
};

export default function ContractActionsMenu({ contract, stage, onAction, commentCanEdit = true }) {
  const navigate = useNavigate();
  const { isSuperAdmin, permissions = {} } = useContext(PagePermissionsContext);
  const actionLocation = ACTION_PERMISSION_LOCATIONS[stage] || ACTION_PERMISSION_LOCATIONS.applicant;
  const canPerform = usePageActionPermissions(actionLocation.route, actionLocation.tabId);
  const canOpenPaymentSchedule = isSuperAdmin || canReadRoute(
    `/contract/activate/payment_schedule/${encodeURIComponent(contract._id)}`,
    permissions,
  );
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [openUpwards, setOpenUpwards] = useState(false);
  const menuRef = useRef(null);

  const handleToggle = () => {
    if (!open && menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpwards(spaceBelow < 190 && spaceAbove > spaceBelow);
    }
    setOpen((value) => !value);
  };

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      const timer = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, 160);
      return () => window.clearTimeout(timer);
    }
  }, [open, rendered]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const edit = () => {
    setOpen(false);
    navigate('/contract/applicant/applicant_create', {
      state: {
        editMode: true,
        contractId: contract._id,
        contractData: contract.data,
        createBy: contract.createBy,
        contractStatus: contract.status,
        returnPath: stage === 'applicant'
          ? '/contract/applicant/applicant_list'
          : '/contract/approve/approval_list',
      },
    });
  };
  const editActivatedContract = () => {
    setOpen(false);
    navigate('/contract/applicant/applicant_create', {
      state: {
        editMode: true,
        customerDeviceOnly: true,
        contractId: contract._id,
        contractData: contract.data,
        createBy: contract.createBy,
        contractStatus: contract.status,
        returnPath: '/contract/activate/activate_list',
      },
    });
  };
  const noAction = () => setOpen(false);
  const action = (name) => {
    setOpen(false);
    onAction(contract, name);
  };
  const openPaymentSchedule = () => {
    setOpen(false);
    navigate(`/contract/activate/payment_schedule/${encodeURIComponent(contract._id)}`);
  };

  let items = [];
  if (stage === 'applicant') {
    items = [
      ['Edit', <MdEdit className="text-sm text-blue-600" />, edit, 'edit'],
      ['Submit', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('submit'), 'submit'],
      ['Cancelled', <MdOutlineCancel className="text-sm text-red-600" />, () => action('cancelDraft'), 'cancel'],
    ];
  } else if (stage === 'ceo') {
    if (contract.status === 'ceo_pending') {
      items = [
        ['Edit', <MdEdit className="text-sm text-blue-600" />, edit, 'edit'],
        ['Approve', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('approve'), 'approve'],
        ['Rejected', <MdOutlineCancel className="text-sm text-red-600" />, () => action('reject'), 'reject'],
      ];
    }
  } else if (stage === 'enrole') {
    if (contract.status === 'ceo_approved') {
      items = [
        ['Edit', <MdEdit className="text-sm text-blue-600" />, edit, 'edit'],
        ['Enrole Device', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('enrole'), 'enrole'],
        ['Failed', <MdOutlineCancel className="text-sm text-red-600" />, () => action('failed'), 'failed'],
      ];
    }
  } else if (stage === 'accounting') {
    if (contract.status === 'device_enroled') {
      items = [
        ['Payment', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('disburse'), 'payment'],
        ['Cancelled', <MdOutlineCancel className="text-sm text-red-600" />, () => action('cancel'), 'cancel'],
      ];
    }
  } else if (stage === 'pending_terminate') {
    items = [
      ['Terminate', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('confirmTerminate'), 'terminate'],
      ['Reject', <MdOutlineCancel className="text-sm text-red-600" />, () => action('rejectTerminate'), 'reject'],
    ];
  } else if (stage === 'activated') {
    if (contract.status === 'activated') {
      items = [
        ...(isSuperAdmin && contract.termination?.status !== 'Pending Terminate'
          ? [['Edit Customer / Device', <MdEdit className="text-sm text-blue-600" />, editActivatedContract]]
          : []),
        ['Link', <MdInsertLink className="text-sm text-purple-600" />, () => action('link'), 'link'],
        ['UDID Device', <MdEdit className="text-sm text-blue-600" />, () => action('editUdidDevice'), 'edit_udid_device'],
        ['Config Mail', <MdOutlineEmail className="text-sm text-blue-600" />, () => action('editMailConfig'), 'edit_mail_config'],
        ['Contract Sys', <MdEdit className="text-sm text-blue-600" />, () => action('editContractSys'), 'edit_contract_sys'],
        ...(contract.paymentSchedule
          ? [['Payment Schedule', <HiMiniCalendarDateRange className="text-sm text-green-600" />, openPaymentSchedule, 'payment_schedule']]
          : [['Payment Schedule', <HiMiniCalendarDateRange className="text-sm text-green-600" />, noAction, 'payment_schedule']]),
        ...(isSuperAdmin && contract.paymentSchedule && contract.termination?.status !== 'Pending Terminate'
          ? [['Edit Payment Schedule', <HiMiniCalendarDateRange className="text-sm text-blue-600" />, () => action('editSchedule')]]
          : []),
        ...(contract.termination?.status === 'Pending Terminate'
          ? []
          : [['Terminate', <MdOutlineCancel className="text-sm text-red-600" />, () => action('requestTerminate'), 'terminate']]),
      ];
    }
  } else if (stage === 'redeemed') {
    items = [
      ...(contract.paymentSchedule
        ? [['Payment Schedule', <HiMiniCalendarDateRange className="text-sm text-green-600" />, openPaymentSchedule]]
        : []),
      ...(contract.status === 'pending_redeem' && contract.redemption?.type !== 'Renew'
        ? [
            ['Confirm Redeem', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('confirmRedeem'), 'confirm_redeem'],
            ['Release Redeem', <MdOutlineCancel className="text-sm text-red-600" />, () => action('releaseRedeem'), 'reject_redeem'],
          ]
        : []),
      ...(contract.status === 'pending_redeem' && contract.redemption?.type === 'Renew'
        ? [
            ['Confirm Renew', <MdCheckCircleOutline className="text-sm text-green-600" />, () => action('confirmRenew'), 'confirm_redeem'],
            ['Release Renew', <MdOutlineCancel className="text-sm text-red-600" />, () => action('releaseRedeem'), 'reject_redeem'],
          ]
        : []),
      ...(contract.status === 'redeemed' && contract.deviceStatus === 'Pending Unenrole'
        ? [['Reopen Redeem Decision', <MdOutlineCancel className="text-sm text-red-600" />, () => action('reopenRedeemDecision'), 'reject_redeem']]
        : []),
    ];
  } else if (stage === 'redeemed_unenroled') {
    items = [
      ...(contract.paymentSchedule
        ? [['Payment Schedule', <HiMiniCalendarDateRange className="text-sm text-green-600" />, openPaymentSchedule]]
        : []),
    ];
  } else if (stage === 'unenroled') {
    items = contract.status === 'terminated' && contract.deviceStatus === 'Unenrole'
      ? [['Kill Contract', <MdDeleteForever className="text-sm text-red-600" />, () => action('killContract'), 'kill_contract']]
      : [];
  } else if (stage === 'comments') {
    items = [
      ...(commentCanEdit ? [['Edit', <MdEdit className="text-sm text-blue-600" />, () => action('editComment'), 'edit']] : []),
      ...(commentCanEdit ? [['Expire', <MdOutlineCancel className="text-sm text-red-600" />, () => action('expireComment'), 'edit']] : []),
      ['Show History', <MdHistory className="text-sm text-gray-600" />, () => action('showHistory'), 'show_history'],
    ];
  } else {
    items = [
      ['Link', <MdInsertLink className="text-sm text-purple-600" />, noAction, 'link'],
    ];
  }

  items = items.filter(([label, , , permission]) => (
    (!permission || canPerform(permission))
    && (label !== 'Payment Schedule' || canOpenPaymentSchedule)
  ));
  if (!items.length) return null;

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        type="button"
        onClick={handleToggle}
        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-gray-300"
        aria-label="Contract actions"
      >
        <CiMenuKebab className="text-base" />
      </button>
      {rendered && (
        <div
          className={`absolute right-0 z-50 min-w-36 rounded-lg border border-gray-200 bg-white py-1 shadow-lg ${
            openUpwards ? 'bottom-full mb-1' : 'top-full mt-1'
          } ${closing ? 'animate-popup-out' : 'animate-popup'}`}
          style={{ transformOrigin: openUpwards ? 'bottom right' : 'top right' }}
        >
          {items.map(([label, icon, run]) => (
            <button
              key={label}
              type="button"
              onClick={run}
              className="flex w-full cursor-pointer items-center gap-2 border-t border-gray-100 px-3 py-2 text-left text-[11pt] font-medium text-gray-700 first:border-t-0 hover:bg-blue-50 hover:text-blue-700"
            >
              {icon}<span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

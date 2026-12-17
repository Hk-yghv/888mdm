import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QrSignIn from './QrSignIn';
import TelegramSignIn from './TelegramSignIn';
import Icon from './Icon';
import { getCustomerPortalToken } from './qrToken';
import {
  getCustomerPortalProfile,
  getTelegramPortalSession,
  signInWithQr,
  signOutCustomerPortal,
} from './api';
import { getScheduleAmounts } from './schedule';
import { getReceiptDetails } from '../../frontend/src/App/installment/Recipt/utils/receiptDetails.js';
import khmerAmountWords from '../../frontend/src/App/installment/Recipt/utils/khmerAmountWords.js';
import formatDateTime from '../../frontend/src/App/contract/utils/formatDateTime.js';

const TABS = [
  { id: 'home', icon: 'home', label: 'ទំព័រដើម' },
  { id: 'profile', icon: 'user', label: 'ប្រវត្តិរូប' },
  { id: 'schedule', icon: 'calendar', label: 'កាលវិភាគ' },
  { id: 'history', icon: 'history', label: 'ប្រវត្តិ' },
  { id: 'contracts', icon: 'contract', label: 'កិច្ចសន្យា' },
  { id: 'devices', icon: 'device', label: 'ឧបករណ៍' },
];

function formatAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—';
}

function formatOptionalReceiptAmount(value) {
  const amount = Number(typeof value === 'string' ? value.replace(/[$,\s]/g, '') : value);
  const roundedAmount = Math.round((amount + Number.EPSILON) * 100) / 100;
  return Number.isFinite(amount) && roundedAmount !== 0 ? formatAmount(amount) : '';
}

function formatReceiptAmount(amount, breakdown) {
  return breakdown?.length > 1
    ? `${breakdown.map(formatAmount).join(' + ')} = ${formatAmount(amount)}`
    : formatOptionalReceiptAmount(amount);
}

function formatRate(value) {
  if (value === null || value === undefined || value === '') return '—';
  const rate = String(value).trim();
  return rate.endsWith('%') ? rate : `${rate}%`;
}

function formatTerm(value) {
  if (value === null || value === undefined || value === '') return '—';
  const term = String(value).trim();
  return /ខែ|month/i.test(term) ? term : `${term} ខែ`;
}

function formatDate(value) {
  if (!value) return '—';
  const raw = String(typeof value === 'object' && value.date ? value.date : value);
  const dayFirst = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dayFirst) return `${dayFirst[1]}/${dayFirst[2]}/${dayFirst[3]}`;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleDateString();
}

function dateSortValue(value) {
  const raw = String(typeof value === 'object' && value.date ? value.date : value || '');
  const dayFirst = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  const sortable = dayFirst ? `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}` : raw;
  const parsed = new Date(sortable).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function statusLabel(value) {
  return String(value || 'Unknown').replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function contractStatusLabel(contract) {
  const redemptionLabel = contract.redemption?.type || contract.redemption?.status || '';
  if (['pending_redeem', 'redeemed'].includes(contract.status)
    && /^(redeem|renew)$/i.test(redemptionLabel)) {
    const typeLabel = statusLabel(redemptionLabel);
    return contract.status === 'pending_redeem' ? `Pending ${typeLabel}` : typeLabel;
  }
  return statusLabel(contract.status);
}

function getScheduleRows(contracts) {
  return contracts.flatMap((contract) => (contract.paymentSchedule?.rows || []).map((row, index) => ({
    ...row,
    contractId: contract.id,
    contractNumber: contract.contractNumber,
    dailyPenaltyAmount: contract.dailyPenaltyAmount,
    rowKey: `${contract.id}-${row.month || index + 1}`,
  })));
}

function getPaymentEvents(contracts) {
  const events = [];
  contracts.forEach((contract) => {
    if (contract.disbursement) {
      events.push({
        id: `${contract.id}-disbursement`,
        date: contract.disbursement.date,
        time: contract.disbursement.time,
        title: 'Loan disbursed',
        amount: contract.disbursement.amount,
        reference: contract.disbursement.receipt,
        receiptType: 'dv',
        receiptDetails: {
          receiptNumber: contract.disbursement.receipt,
          date: contract.disbursement.date,
          time: contract.disbursement.time,
          customerName: contract.data.nameKh,
          contractNumber: contract.contractNumber,
          product: contract.data.product,
          amount: contract.disbursement.amount,
          paymentMethod: contract.disbursement.paymentMethod,
        },
        contractNumber: contract.contractNumber,
      });
    }
    (contract.paymentSchedule?.rows || []).forEach((row, index) => {
      if (row.payments?.length) {
        row.payments.forEach((payment, paymentIndex) => {
          events.push({
            id: `${contract.id}-${row.month || index + 1}-${paymentIndex}`,
            date: payment.date,
            time: payment.time,
            title: payment.type || 'Payment',
            amount: payment.amount,
            status: payment.status,
            reference: payment.receipt,
            receiptType: 'or',
            receiptDetails: getReceiptDetails({
              contract,
              row,
              payment: {
                ...payment,
                paymentAmount: payment.amount,
                orReceipt: payment.receipt,
                date: payment.date,
                time: payment.time,
                comment: payment.isErasedPhone ? 'ERASE PHONE' : '',
              },
            }),
            contractNumber: contract.contractNumber,
          });
        });
      } else if (row.paidDate) {
        events.push({
          id: `${contract.id}-${row.month || index + 1}-paid`,
          date: row.paidDate,
          title: `Installment ${row.month || index + 1}`,
          amount: row.total,
          status: 'Paid',
          contractNumber: contract.contractNumber,
        });
      }
    });
  });
  return events.sort((left, right) => dateSortValue(right.date) - dateSortValue(left.date));
}

function EmptyState({ children }) {
  return <div className="empty-state">{children}</div>;
}

function SummaryCard({ label, value, note }) {
  return (
    <article className="summary-card">
      <p className="summary-label">{label}</p>
      <p className="summary-value">{value}</p>
      {note && <p className="summary-note">{note}</p>}
    </article>
  );
}

function formatProfileValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item && typeof item === 'object') {
        return [item.name, item.relationship, item.phone].filter(Boolean).join(' · ');
      }
      return item;
    }).filter(Boolean).join(', ') || '—';
  }
  return value === null || value === undefined || value === '' ? '—' : value;
}

function ProfileField({ label, value }) {
  return (
    <div className="profile-field">
      <dt>{label}</dt>
      <dd>{formatProfileValue(value)}</dd>
    </div>
  );
}

function ProfileView({ customer }) {
  const addressFields = [
    ['ផ្ទះ', 'House'],
    ['ផ្លូវ', 'Street'],
    ['ភូមិ', 'Village'],
    ['ឃុំ/សង្កាត់', 'Commune'],
    ['ស្រុក/ខណ្ឌ', 'District'],
    ['ខេត្ត/រាជធានី', 'Province'],
  ];

  return (
    <section className="panel">
      <div className="page-heading">
        <p className="eyebrow">ព័ត៌មានគណនី</p>
        <h1>ប្រវត្តិរូបអតិថិជន</h1>
      </div>
      <div className="profile-section">
        <h2>ព័ត៌មានផ្ទាល់ខ្លួន</h2>
        <dl className="profile-grid">
          <ProfileField label="Customer ID" value={customer.customerId} />
          <ProfileField label="ឈ្មោះជាភាសាខ្មែរ" value={customer.nameKh} />
          <ProfileField label="ឈ្មោះជាភាសាអង់គ្លេស" value={customer.nameEn} />
          <ProfileField label="ភេទ" value={customer.gender} />
          <ProfileField label="ថ្ងៃខែឆ្នាំកំណើត" value={formatDate(customer.dob)} />
          <ProfileField label="លេខទូរស័ព្ទ" value={customer.phones} />
          <ProfileField label="ប្រភេទអត្តសញ្ញាណប័ណ្ណ" value={customer.idType} />
          <ProfileField label="លេខអត្តសញ្ញាណប័ណ្ណ" value={customer.idNumber} />
          <ProfileField label="Brand / Subbrand" value={[customer.brand, customer.subBrand].filter(Boolean)} />
        </dl>
      </div>
      {['current', 'birth'].map((prefix) => (
        <div key={prefix} className="profile-section">
          <h2>{prefix === 'current' ? 'អាសយដ្ឋានបច្ចុប្បន្ន' : 'អាសយដ្ឋានកំណើត'}</h2>
          <dl className="profile-grid">
            {addressFields.map(([label, suffix]) => (
              <ProfileField
                key={suffix}
                label={label}
                value={customer[`${prefix}${suffix}`]}
              />
            ))}
          </dl>
        </div>
      ))}
      <div className="profile-section">
        <h2>ទំនាក់ទំនងសាច់ញាតិ</h2>
        <dl className="profile-grid">
          <ProfileField label="ឈ្មោះ · ទំនាក់ទំនង · លេខទូរស័ព្ទ" value={customer.relativePhones} />
        </dl>
      </div>
    </section>
  );
}

function HomeView({ customer, contracts, rows, events, onNavigate }) {
  const nextPayment = rows.find((row) => !/paid|complete/i.test(row.status || ''));
  const activeContracts = contracts.filter((contract) => /activated|pending/i.test(contract.status));

  return (
    <>
      <section className="welcome-card">
        <p className="eyebrow">CUSTOMER PORTAL</p>
        <h1>សួស្តី{customer.nameKh ? ` ${customer.nameKh}` : ''}</h1>
        {customer.nameEn && <p className="welcome-name">{customer.nameEn}</p>}
        <p className="welcome-id">Customer ID · {customer.customerId}</p>
      </section>

      <section className="summary-grid" aria-label="Account overview">
        <SummaryCard label="កិច្ចសន្យា" value={contracts.length} note={`${activeContracts.length} កំពុងដំណើរការ`} />
        <SummaryCard label="ប្រវត្តិបង់ប្រាក់" value={events.length} note="រួមទាំងកិច្ចសន្យាទាំងអស់" />
      </section>

      <section className="panel next-payment">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">បង់ប្រាក់បន្ទាប់</p>
            <h2>កាលវិភាគបង់ប្រាក់</h2>
          </div>
          <button type="button" className="text-button" onClick={() => onNavigate('schedule')}>មើលទាំងអស់</button>
        </div>
        {nextPayment ? (
          <div className="payment-highlight">
            <div>
              <p className="muted">{nextPayment.contractNumber || 'កិច្ចសន្យា'} · លើកទី {nextPayment.month}</p>
              <p className="large-date">{formatDate(nextPayment.dueDate)}</p>
            </div>
            <strong>{formatAmount(nextPayment.total)}</strong>
          </div>
        ) : (
          <EmptyState>មិនមានកាលវិភាគបង់ប្រាក់បន្ទាប់ទេ។</EmptyState>
        )}
      </section>

      <section className="quick-links" aria-label="Customer information">
        {TABS.slice(1).map((tab) => (
          <button type="button" key={tab.id} className="quick-link" onClick={() => onNavigate(tab.id)}>
            <span className="quick-icon"><Icon name={tab.icon} size={18} /></span>
            <span>{tab.label}</span>
            <span className="quick-arrow"><Icon name="chevronRight" size={16} /></span>
          </button>
        ))}
      </section>
    </>
  );
}

function ScheduleRecord({ row }) {
  const amounts = getScheduleAmounts(row, row.dailyPenaltyAmount);
  const statusLabelText = amounts.remainingDue <= 0.005
    ? 'បានបង់រួច'
    : amounts.hasPendingPayment
      ? 'កំពុងរង់ចាំការបញ្ជាក់'
      : amounts.lateDays
        ? 'ហួសកំណត់'
        : 'មិនទាន់បង់';

  return (
    <article className="record-card">
      <div className="record-topline">
        <div>
          <p className="record-title">ការបង់ប្រាក់លើកទី {row.month}</p>
          <p className="muted">{row.contractNumber || 'កិច្ចសន្យា'}</p>
        </div>
        <span className={`status-pill ${amounts.remainingDue <= 0.005 ? 'status-paid' : 'status-pending'}`}>
          {statusLabelText}
        </span>
      </div>
      <div className="record-details">
        <span>ថ្ងៃត្រូវបង់ <strong>{formatDate(row.dueDate)}</strong></span>
        <span>ប្រាក់ដើមត្រូវបង់ <strong>{formatAmount(amounts.principal)}</strong></span>
        <span>ការប្រាក់ <strong>{formatAmount(amounts.interest)}</strong></span>
        <span>យឺត <strong>{amounts.lateDays} ថ្ងៃ</strong></span>
        <span>ពិន័យ ({amounts.penaltyDays} ថ្ងៃ) <strong>{formatAmount(amounts.penalty)}</strong></span>
        <span>បានបង់រួច <strong>{formatAmount(amounts.totalPaid)}</strong></span>
        {amounts.penaltyPaid > 0 && (
          <span>បានបង់ពិន័យ <strong>{formatAmount(amounts.penaltyPaid)}</strong></span>
        )}
      </div>
      <div className="record-total"><span>ត្រូវបង់សរុប</span><strong>{formatAmount(amounts.totalDue)}</strong></div>
      <div className="record-total remaining-total">
        <span>នៅសល់ត្រូវបង់</span><strong>{formatAmount(amounts.remainingDue)}</strong>
      </div>
      {amounts.totalPaid > 0 && (
        <p className="payment-confirmation" role="status">
          {amounts.remainingDue <= 0.005
            ? `បានបង់គ្រប់ ${formatAmount(amounts.totalPaid)} សម្រាប់ខែទី ${row.month}។`
            : `បានបង់ ${formatAmount(amounts.totalPaid)} សម្រាប់ខែទី ${row.month} នៅខ្វះ ${formatAmount(amounts.remainingDue)}។`}
        </p>
      )}
    </article>
  );
}

function ScheduleView({ contracts, contractId, onBack, onSelectContract }) {
  const selectedContracts = contractId ? contracts.filter((contract) => contract.id === contractId) : contracts;
  const rows = getScheduleRows(selectedContracts);
  return (
    <section className="panel">
      <div className="page-heading">
        <p className="eyebrow">ការបង់ប្រាក់</p>
        <h1>កាលវិភាគបង់ប្រាក់</h1>
        <label className="schedule-contract-filter">
          <span>ជ្រើសរើសកិច្ចសន្យា</span>
          <select
            className="schedule-contract-select"
            value={contractId}
            onChange={(event) => onSelectContract(event.target.value)}
          >
            <option value="">គ្រប់កិច្ចសន្យា ({contracts.length})</option>
            {contracts.slice().reverse().map((contract) => (
              <option key={contract.id} value={contract.id}>
                {[
                  contract.contractNumber || 'កិច្ចសន្យា',
                  contract.redemption?.type || statusLabel(contract.status),
                ].join(' · ')}
              </option>
            ))}
          </select>
        </label>
        {contractId && (
          <button type="button" className="text-button schedule-back-button" onClick={onBack}>
            មើលកាលវិភាគគ្រប់កិច្ចសន្យា
          </button>
        )}
      </div>
      {!rows.length ? <EmptyState>មិនទាន់មានកាលវិភាគបង់ប្រាក់ទេ។</EmptyState> : (
        <div className="record-list">
          {rows.map((row) => <ScheduleRecord key={row.rowKey} row={row} />)}
        </div>
      )}
    </section>
  );
}

function HistoryView({ events }) {
  const [selectedReceiptEvent, setSelectedReceiptEvent] = useState(null);

  return (
    <section className="panel">
      <div className="page-heading">
        <p className="eyebrow">គណនីរបស់អ្នក</p>
        <h1>ប្រវត្តិបង់ប្រាក់</h1>
      </div>
      {!events.length ? <EmptyState>មិនមានប្រវត្តិបង់ប្រាក់ទេ។</EmptyState> : (
        <div className="record-list">
          {events.map((event) => (
            <article key={event.id} className="record-card">
              <div className="record-topline">
                <div>
                  <p className="record-title">{event.title}</p>
                  <p className="muted">{event.contractNumber || 'កិច្ចសន្យា'}</p>
                </div>
                <strong className="history-amount">{formatAmount(event.amount)}</strong>
              </div>
              <div className="record-details">
                <span>កាលបរិច្ឆេទ <strong>{formatDate(event.date)}</strong></span>
                {event.time && <span>ម៉ោង <strong>{event.time}</strong></span>}
                {event.status && <span>ស្ថានភាព <strong>{statusLabel(event.status)}</strong></span>}
              </div>
              {event.reference && <p className="reference">បង្កាន់ដៃ · {event.reference}</p>}
              <button
                type="button"
                className="receipt-action"
                onClick={() => setSelectedReceiptEvent(event)}
                disabled={!event.reference || !event.receiptDetails}
              >
                {event.reference && event.receiptDetails ? 'មើលបង្កាន់ដៃ' : 'មិនមានបង្កាន់ដៃ'}
              </button>
            </article>
          ))}
        </div>
      )}
      {selectedReceiptEvent && (
        <ReceiptDialog
          event={selectedReceiptEvent}
          onClose={() => setSelectedReceiptEvent(null)}
        />
      )}
    </section>
  );
}

function ReceiptDialog({ event, onClose }) {
  const isDisbursement = event.receiptType === 'dv';
  const details = event.receiptDetails;
  const fitViewportRef = useRef(null);
  const receiptPaperRef = useRef(null);
  const [receiptScale, setReceiptScale] = useState(1);
  const amounts = details.amounts || {};
  const paymentMethod = details.paymentMethod || '';
  const isCash = /cash|សាច់ប្រាក់/i.test(paymentMethod);
  const isTransfer = /^tt$/i.test(paymentMethod);
  const isBank = Boolean(paymentMethod) && !isCash && !isTransfer;
  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (keyEvent) => {
      if (keyEvent.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useLayoutEffect(() => {
    const viewport = fitViewportRef.current;
    const receipt = receiptPaperRef.current;
    if (!viewport || !receipt) return undefined;

    const fitReceipt = () => {
      const availableWidth = viewport.clientWidth;
      const availableHeight = viewport.clientHeight;
      const receiptWidth = receipt.scrollWidth;
      const receiptHeight = receipt.scrollHeight;
      if (!availableWidth || !availableHeight || !receiptWidth || !receiptHeight) return;
      const scale = Math.min(1, availableWidth / receiptWidth, availableHeight / receiptHeight);
      setReceiptScale((currentScale) => (
        Math.abs(currentScale - scale) > 0.005 ? scale : currentScale
      ));
    };

    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(fitReceipt);
    if (observer) {
      observer.observe(viewport);
      observer.observe(receipt);
    } else {
      window.addEventListener('resize', fitReceipt);
    }
    fitReceipt();
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', fitReceipt);
    };
  }, [event.id]);

  return createPortal(
    <div
      className="receipt-modal-backdrop"
      role="presentation"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <section
        className="receipt-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-dialog-title"
      >
        <header className="receipt-modal-header">
          <h2 id="receipt-dialog-title">បង្កាន់ដៃ · {details.receiptNumber || event.reference}</h2>
          <button type="button" className="receipt-modal-close" onClick={onClose} aria-label="បិទបង្កាន់ដៃ" autoFocus>×</button>
        </header>
        <div className="receipt-fit-viewport" ref={fitViewportRef}>
          <div
            className={`receipt-paper ${isDisbursement ? 'dv-receipt-paper' : 'or-receipt-paper'}`}
            ref={receiptPaperRef}
            style={{ '--receipt-scale': receiptScale }}
          >
            <h3 className="receipt-title-kh">
              {isDisbursement ? 'ប័ណ្ណបញ្ចេញប្រាក់' : 'បង្កាន់ដៃទទួលប្រាក់'}
            </h3>
            <h3 className="receipt-title-en">
              {isDisbursement ? 'DISBURSEMENT VOUCHER' : 'OFFICEAL RECEIPT'}
            </h3>
            <div className="receipt-meta">
              <div><span>{isDisbursement ? 'DV.Recipt' : 'OR.Recipt'}:</span><strong>{details.receiptNumber || event.reference || '—'}</strong></div>
              <div><span>Date:</span><strong>{formatDateTime(details.date, details.time) || '—'}</strong></div>
            </div>
            {isDisbursement ? (
              <table className="receipt-table">
                <tbody>
                  <tr><th>ឈ្មោះអតិថិជន (Customer Name)</th><td>{details.customerName || '—'}</td><th colSpan="2">Payment by</th></tr>
                  <tr><th>លេខកិច្ចសន្យា (Ticket No)</th><td>{details.contractNumber || '—'}</td><td>Bank</td><td>{isBank ? '✓' : ''}</td></tr>
                  <tr><th>ប្រភេទទ្រព្យ (LOB Type)</th><td>{details.product || '—'}</td><td>TT</td><td>{isTransfer ? '✓' : ''}</td></tr>
                  <tr><th>ប្រាក់ដើមឱ្យខ្ចី (Principal Amount)</th><td>{formatAmount(details.amount)}</td><td>Cash</td><td>{isCash ? '✓' : ''}</td></tr>
                  <tr><th colSpan="4">ជាអក្សរ (SAID IN WORDS): {khmerAmountWords(details.amount)}</th></tr>
                </tbody>
              </table>
            ) : (
              <div className="or-receipt-content">
                <table className="receipt-table or-receipt-table">
                  <colgroup>
                    <col style={{ width: '30%' }} />
                    <col style={{ width: '31%' }} />
                    <col style={{ width: '25%' }} />
                    <col style={{ width: '14%' }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td>ឈ្មោះអតិថិជន(Customer Name)</td>
                      <td>{details.customerName}</td>
                      <td className="or-receipt-payment-heading" colSpan="2"><i>Payment by:</i></td>
                    </tr>
                    <tr>
                      <td>លេខកិច្ចសន្យា(Ticket No)</td>
                      <td className="receipt-blue">{details.contractNumber}</td>
                      <td>Bank</td>
                      <td><span className="receipt-checkbox">{details.isBank ? '✓' : ''}</span></td>
                    </tr>
                    <tr>
                      <td>ប្រភេទទ្រព្យ(LOB Type)</td>
                      <td>{details.product}</td>
                      <td>TT</td>
                      <td><span className="receipt-checkbox">{details.isTT ? '✓' : ''}</span></td>
                    </tr>
                    <tr>
                      <td>បង់ប្រាក់ដើម(Principal Amount)</td>
                      <td>{formatReceiptAmount(amounts.principal, details.amountBreakdown?.principal)}</td>
                      <td>Cash</td>
                      <td><span className="receipt-checkbox">{details.isCash ? '✓' : ''}</span></td>
                    </tr>
                    <tr>
                      <td>ការប្រាក់ និងសេវ៉ា(Interest&Fee )</td>
                      <td>{formatReceiptAmount(amounts.interest, details.amountBreakdown?.interest)}</td>
                      <td>ដាក់បញ្ចាំថ្មី</td>
                      <td><span className="receipt-checkbox" /></td>
                    </tr>
                    <tr>
                      <td>ប្រាក់ពិន័យ(Penalty)</td>
                      <td>{formatOptionalReceiptAmount(amounts.penalty)}</td>
                      <td>បន្តសេវ៉ាបញ្ចាំ</td>
                      <td><span className="receipt-checkbox">{details.isPaid ? '✓' : ''}</span></td>
                    </tr>
                    <tr>
                      <td>ផ្សេងៗ(Other)</td>
                      <td>{formatOptionalReceiptAmount(amounts.other)}</td>
                      <td>លោះទ្រព្យបញ្ចាំ</td>
                      <td><span className="receipt-checkbox">{details.isPaidOff ? '✓' : ''}</span></td>
                    </tr>
                    <tr>
                      <td>សរុប(Total)</td>
                      <td className="receipt-total">{formatAmount(amounts.total)}</td>
                      <td className="or-receipt-reason-heading" colSpan="2">
                        <i>មូលហេតុពិន័យ(Reason for penatly):</i>
                      </td>
                    </tr>
                    <tr>
                      <td className="or-receipt-words" colSpan="2" rowSpan="2">
                        <div>ជាអក្សរ(SAID IN WORDS):</div>
                        <div className="or-receipt-words-value">{khmerAmountWords(amounts.total)}</div>
                      </td>
                      <td>លុបចេញពីប្រព័ន្ធ(Erased)</td>
                      <td><span className="receipt-checkbox">{details.isErasedPhone ? '✓' : ''}</span></td>
                    </tr>
                    <tr>
                      <td>ផ្សេងៗ({details.otherReason || '..........................................'})</td>
                      <td><span className="receipt-checkbox">{details.otherReason ? '✓' : ''}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}

function ContractsView({ contracts, onOpenContract }) {
  return (
    <section className="panel">
      <div className="page-heading">
        <p className="eyebrow">កិច្ចសន្យា</p>
        <h1>កិច្ចសន្យារបស់ខ្ញុំ</h1>
      </div>
      {!contracts.length ? <EmptyState>មិនមានកិច្ចសន្យាទេ។</EmptyState> : (
        <div className="record-list">
          {contracts.slice().reverse().map((contract) => (
            <button
              type="button"
              key={contract.id}
              className="record-card contract-record-button"
              onClick={() => onOpenContract(contract.id)}
              aria-label={`មើលកាលវិភាគកិច្ចសន្យា ${contract.contractNumber || ''}`}
            >
              <div className="record-topline">
                <div>
                  <p className="record-title">{contract.contractNumber || 'Contract'}</p>
                  <p className="muted">{formatDate(contract.registrationDate || contract.createdAt)}</p>
                </div>
                <span className="status-pill">{contractStatusLabel(contract)}</span>
              </div>
              <div className="record-details">
                <span>ប្រាក់ដែលបានស្នើ <strong>{formatAmount(contract.data.principal)}</strong></span>
                <span>សេវាជួល <strong>{formatRate(contract.data.serviceRate)}</strong></span>
                <span>អត្រាការប្រាក់ <strong>{formatRate(contract.paymentSchedule?.interestRate ?? contract.data.interestRate)}</strong></span>
                <span>ការប្រាក់សរុប <strong>{formatAmount((contract.paymentSchedule?.rows || []).reduce((total, row) => total + (Number(row.interest) || 0), 0))}</strong></span>
                <span>រយៈពេល <strong>{formatTerm(contract.data.term || contract.paymentSchedule?.termMonths || contract.paymentSchedule?.termPeriods || contract.paymentSchedule?.rows?.length)}</strong></span>
                <span>ប្រេកង់ <strong>{contract.data.frequency || '—'}</strong></span>
              </div>
              <p className="contract-schedule-hint">ចុចដើម្បីមើលកាលវិភាគបង់ប្រាក់ ›</p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function DevicesView({ contracts }) {
  return (
    <section className="panel">
      <div className="page-heading">
        <p className="eyebrow">ព័ត៌មានឧបករណ៍</p>
        <h1>ឧបករណ៍របស់ខ្ញុំ</h1>
      </div>
      {!contracts.length ? <EmptyState>មិនមានព័ត៌មានឧបករណ៍ទេ។</EmptyState> : (
        <div className="record-list">
          {contracts.slice().reverse().map((contract) => (
            <article key={contract.id} className="device-card">
              <div className="device-icon"><Icon name="device" size={21} /></div>
              <div className="device-content">
                <p className="record-title">{contract.data.deviceModel || contract.data.product || 'Device'}</p>
                <p className="muted">{contract.contractNumber || 'Contract'} · {contractStatusLabel(contract)}</p>
                <section className="profile-section">
                  <h2>ព័ត៌មានលម្អិតឧបករណ៍</h2>
                  <dl className="profile-grid">
                    <ProfileField label="Brand / ម៉ាក" value={contract.data.brand} />
                    <ProfileField label="Sub-brand" value={contract.data.subBrand} />
                    <ProfileField label="Product" value={contract.data.product} />
                    <ProfileField label="ម៉ូដែល" value={contract.data.deviceModel} />
                    <ProfileField label="លេខម៉ូដែល" value={contract.data.modelNumber} />
                    <ProfileField label="ទំហំផ្ទុក" value={contract.data.capacity} />
                    <ProfileField label="កំណែឧបករណ៍" value={contract.data.version} />
                    <ProfileField label="ពណ៌" value={contract.data.color} />
                    <ProfileField label="IMEI" value={contract.data.imei} />
                    <ProfileField label="Serial Number" value={contract.data.serialNumber} />
                    <ProfileField label="កាលបរិច្ឆេទចុះកិច្ចសន្យា" value={formatDate(contract.registrationDate)} />
                  </dl>
                </section>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function SignInScreen({ error, onInstall, installMessage, onQrDecoded }) {
  return (
    <main className="sign-in-screen">
      <div className="sign-in-card">
        <div className="portal-mark"><Icon name="customer" size={29} /></div>
        <p className="eyebrow">CUSTOMER PORTAL</p>
        <h1>ចូលដោយស្កេន QR Code</h1>
        <p className="muted">ប្រើកាមេរ៉ាស្កេន QR ឬជ្រើសរូប QR ពីទូរស័ព្ទរបស់អ្នក។</p>
        {error && <p className="error-message" role="alert">{error}</p>}
        <QrSignIn onDecoded={onQrDecoded} />
        <div className="install-area">
          <button type="button" className="install-button" onClick={onInstall}>បន្ថែមទៅអេក្រង់ដើម</button>
          {installMessage && <p className="install-message" role="status">{installMessage}</p>}
        </div>
      </div>
    </main>
  );
}

export default function App() {
  const isTelegramMiniApp = Boolean(window.Telegram?.WebApp?.initData);
  const [profile, setProfile] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedContractId, setSelectedContractId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installMessage, setInstallMessage] = useState('');

  useEffect(() => {
    const handleInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
  }, []);

  const loadProfile = useCallback(async () => {
    const result = await getCustomerPortalProfile();
    setProfile(result);
    setError('');
  }, []);

  const handleTelegramAuthenticated = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await loadProfile();
    } catch (requestError) {
      setProfile(null);
      setError(requestError.message || 'មិនអាចបើក Mini App បានទេ។');
    } finally {
      setLoading(false);
    }
  }, [loadProfile]);

  const handleQrDecoded = useCallback(async (value) => {
    try {
      const token = getCustomerPortalToken(value);
      setLoading(true);
      setError('');
      await signInWithQr(token);
      await loadProfile();
    } catch (requestError) {
      setProfile(null);
      setError(requestError.message || 'មិនអាចចូល Customer Portal បានទេ។');
    } finally {
      setLoading(false);
    }
  }, [loadProfile]);

  useEffect(() => {
    let active = true;
    if (isTelegramMiniApp) {
      window.Telegram.WebApp.ready();
      window.Telegram.WebApp.expand();
    }
    const qrPayload = isTelegramMiniApp
      ? ''
      : (() => {
        const params = new URLSearchParams(window.location.search);
        return params.get('qr') || params.get('token') || '';
      })();
    if (qrPayload) window.history.replaceState(null, '', import.meta.env.BASE_URL);

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        if (isTelegramMiniApp) {
          const session = await getTelegramPortalSession();
          if (!session.authenticated) return;
        }
        if (qrPayload) await signInWithQr(qrPayload);
        await loadProfile();
      } catch (requestError) {
        if (active) {
          setProfile(null);
          setError(requestError.status === 401 && !qrPayload
            ? ''
            : requestError.message || 'Could not load your Customer Portal');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [isTelegramMiniApp, loadProfile]);

  const rows = useMemo(() => getScheduleRows(profile?.contracts || []), [profile]);
  const events = useMemo(() => getPaymentEvents(profile?.contracts || []), [profile]);

  const logout = async () => {
    setError('');
    try {
      await signOutCustomerPortal();
      setProfile(null);
      setActiveTab('home');
    } catch (requestError) {
      setError(requestError.message || 'Could not sign out');
    }
  };

  const installPortal = async () => {
    if (!installPrompt) {
      setInstallMessage('សូមបើក Menu របស់ Browser ហើយជ្រើស “Add to Home Screen” ឬ “Install app”។');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallMessage(choice.outcome === 'accepted' ? 'បានបន្ថែមទៅអេក្រង់ដើម។' : '');
      setInstallPrompt(null);
    } catch (installError) {
      setInstallMessage(installError.message || 'មិនអាចដំឡើង Customer Portal បានទេ។');
    }
  };

  if (loading) {
    return <main className="loading-screen"><span className="loader" />កំពុងផ្ទុកគណនី…</main>;
  }
  if (!profile) {
    if (isTelegramMiniApp) {
      return (
        <TelegramSignIn
          error={error}
          onAuthenticated={handleTelegramAuthenticated}
        />
      );
    }
    return (
      <SignInScreen
        error={error}
        onInstall={installPortal}
        installMessage={installMessage}
        onQrDecoded={handleQrDecoded}
      />
    );
  }

  const viewProps = {
    customer: profile.customer,
    contracts: profile.contracts,
    rows,
    events,
    onNavigate: setActiveTab,
    onOpenContract: (contractId) => {
      setSelectedContractId(contractId);
      setActiveTab('schedule');
    },
  };
  const activeView = {
    home: <HomeView {...viewProps} />,
    profile: <ProfileView customer={profile.customer} />,
    schedule: <ScheduleView
      contracts={profile.contracts}
      contractId={selectedContractId}
      onSelectContract={setSelectedContractId}
      onBack={() => {
        setSelectedContractId('');
        setActiveTab('contracts');
      }}
    />,
    history: <HistoryView events={events} />,
    contracts: <ContractsView contracts={profile.contracts} onOpenContract={viewProps.onOpenContract} />,
    devices: <DevicesView contracts={profile.contracts} />,
  }[activeTab];

  return (
    <div className="portal-shell">
      <header className="top-bar">
        <div className="brand-lockup">
          <span className="portal-mark small"><Icon name="customer" size={20} /></span>
          <span>Customer Portal</span>
        </div>
        <button type="button" className="sign-out-button" onClick={logout}>
          <Icon name="logout" size={16} />
          <span>Sign out</span>
        </button>
      </header>

      <main className="portal-content">
        {error && <p className="error-message" role="alert">{error}</p>}
        {activeView}
      </main>

      <nav className="bottom-nav" aria-label="Customer portal sections">
        {TABS.map((tab) => (
          <button
            type="button"
            key={tab.id}
            className={`nav-item ${activeTab === tab.id ? 'nav-item-active' : ''}`}
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id !== 'schedule') setSelectedContractId('');
            }}
            aria-current={activeTab === tab.id ? 'page' : undefined}
          >
            <span className="nav-icon"><Icon name={tab.icon} size={20} /></span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function readNonNegativeNumber(value, field) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    const error = new Error(`${field} must be a non-negative number`);
    error.status = 400;
    throw error;
  }
  return roundMoney(parsed);
}

function isLockedScheduleRow(row) {
  return Number(row.customerPaid) > 0
    || (Array.isArray(row.payments) && row.payments.some((payment) => payment?.status !== 'Rejected'));
}

export function prepareActivatedScheduleEdit({
  schedule,
  requestedRows,
  dailyPenaltyAmount,
  getPenaltyDays,
  isValidScheduleDate,
}) {
  const currentRows = schedule?.rows;
  if (!Array.isArray(currentRows) || !currentRows.length
    || !Array.isArray(requestedRows) || requestedRows.length !== currentRows.length) {
    const error = new Error('The edited schedule must contain every existing installment');
    error.status = 400;
    throw error;
  }

  const amount = Number(schedule.amount ?? schedule.totalPrincipal);
  if (!Number.isFinite(amount) || amount <= 0) {
    const error = new Error('The existing schedule amount is invalid');
    error.status = 409;
    throw error;
  }

  const rows = currentRows.map((currentRow, index) => {
    const requestedRow = requestedRows[index];
    if (!requestedRow || Number(requestedRow.month || index + 1) !== Number(currentRow.month || index + 1)) {
      const error = new Error(`Period ${index + 1} does not match the existing schedule`);
      error.status = 400;
      throw error;
    }

    const dueDate = requestedRow.dueDate;
    if (!isValidScheduleDate(dueDate)) {
      const error = new Error(`Period ${index + 1} must have a valid due date`);
      error.status = 400;
      throw error;
    }
    const principal = readNonNegativeNumber(requestedRow.principal, `Period ${index + 1} principal`);
    const interest = readNonNegativeNumber(requestedRow.interest, `Period ${index + 1} interest`);
    const locked = isLockedScheduleRow(currentRow);
    if (locked && (
      dueDate !== currentRow.dueDate
      || principal !== roundMoney(Number(currentRow.principal) || 0)
      || interest !== roundMoney(Number(currentRow.interest) || 0)
    )) {
      const error = new Error(`Period ${index + 1} has payment history and cannot be changed`);
      error.status = 409;
      throw error;
    }

    const updatedRow = locked
      ? currentRow
      : { ...currentRow, dueDate, principal, interest };
    const penaltyDays = locked
      ? Number(currentRow.penaltyDays) || 0
      : getPenaltyDays(updatedRow);
    const penalty = locked && currentRow.penalty !== undefined
      ? Number(currentRow.penalty)
      : roundMoney(penaltyDays * dailyPenaltyAmount);
    const amountDue = locked && currentRow.amountDue !== undefined
      ? Number(currentRow.amountDue)
      : roundMoney(Number(updatedRow.principal) + Number(updatedRow.interest));
    const totalDue = locked && currentRow.totalDue !== undefined
      ? Number(currentRow.totalDue)
      : roundMoney(amountDue + penalty);

    return {
      ...updatedRow,
      ...(locked ? {} : {
        penaltyDays,
        penalty,
        amountDue,
        totalDue,
        loanAmount: roundMoney(amount),
      }),
    };
  });

  const totalPrincipal = roundMoney(rows.reduce((total, row) => total + Number(row.principal), 0));
  if (totalPrincipal !== roundMoney(amount)) {
    const error = new Error('Principal installments must add up to the existing loan amount');
    error.status = 400;
    throw error;
  }

  let repaidPrincipal = 0;
  const rowsWithBalances = rows.map((row) => {
    if (row.totalDue > 0 && Number(row.customerPaid || 0) >= row.totalDue) {
      repaidPrincipal = roundMoney(repaidPrincipal + Number(row.principal));
    }
    return {
      ...row,
      remainingPrincipal: roundMoney(Math.max(0, amount - repaidPrincipal)),
    };
  });
  const totalInterest = roundMoney(rowsWithBalances.reduce((total, row) => total + Number(row.interest), 0));
  const totalPenalty = roundMoney(rowsWithBalances.reduce((total, row) => total + Number(row.penalty), 0));
  const totalDue = roundMoney(rowsWithBalances.reduce((total, row) => total + Number(row.totalDue), 0));
  const totalPaid = roundMoney(rowsWithBalances.reduce((total, row) => total + (Number(row.customerPaid) || 0), 0));

  return {
    rows: rowsWithBalances,
    amount: roundMoney(amount),
    totalPrincipal,
    totalInterest,
    totalPenalty,
    totalPayment: roundMoney(amount + totalInterest),
    totalDue,
    totalPaid,
    firstDueDate: rowsWithBalances[0].dueDate,
    lastDueDate: rowsWithBalances[rowsWithBalances.length - 1].dueDate,
  };
}

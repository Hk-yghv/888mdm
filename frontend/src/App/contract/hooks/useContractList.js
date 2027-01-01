import { useCallback, useEffect, useRef, useState } from 'react';
import { listContractChanges, listContracts, listContractsPage } from '../../../services/contracts';
import { mergeContractChanges } from './contractChanges';

export default function useContractList(stage, onCountChange, includeAllSubBrands = false, query, pollIntervalMs = 0) {
  const onCountChangeRef = useRef(onCountChange);
  const requestIdRef = useRef(0);
  const cursorRef = useRef('');
  onCountChangeRef.current = onCountChange;
  const [contracts, setContracts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const page = query?.page;
  const limit = query?.limit;
  const search = query?.search;
  const fromDate = query?.fromDate;
  const toDate = query?.toDate;
  const dateField = query?.dateField;
  const redemptionStatus = query?.redemptionStatus;
  const redemptionType = query?.redemptionType;
  const deviceStatus = query?.deviceStatus;
  const isPaginated = Boolean(query);

  const refresh = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError('');
    try {
      if (isPaginated) {
        const result = await listContractsPage(stage, {
          includeAllSubBrands,
          page,
          limit,
          search,
          fromDate,
          toDate,
          dateField,
          redemptionStatus,
          redemptionType,
          deviceStatus,
        });
        if (requestId !== requestIdRef.current) return;
        cursorRef.current = result.cursor;
        setContracts(result.contracts);
        setTotalCount(result.totalCount);
        onCountChangeRef.current?.(result.totalCount);
      } else {
        const results = await listContracts(stage, { includeAllSubBrands });
        if (requestId !== requestIdRef.current) return;
        setContracts(results);
        setTotalCount(results.length);
        onCountChangeRef.current?.(results.length);
      }
    } catch (requestError) {
      if (requestId !== requestIdRef.current) return;
      setError(requestError.message);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [
    stage,
    includeAllSubBrands,
    isPaginated,
    page,
    limit,
    search,
    fromDate,
    toDate,
    dateField,
    redemptionStatus,
    redemptionType,
    deviceStatus,
  ]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!pollIntervalMs || !isPaginated || loading || !cursorRef.current) return undefined;
    let isCurrent = true;
    let timer;
    const pollChanges = async () => {
      const previousCursor = cursorRef.current;
      try {
        const result = await listContractChanges(stage, {
          includeAllSubBrands,
          page,
          limit,
          search,
          fromDate,
          toDate,
          dateField,
          redemptionStatus,
          redemptionType,
          deviceStatus,
          cursor: previousCursor,
        });
        if (!isCurrent) return;
        cursorRef.current = result.cursor;
        setContracts((current) => mergeContractChanges(current, result, {
          page,
          limit,
          cursor: previousCursor,
        }));
        setTotalCount(result.totalCount);
        onCountChangeRef.current?.(result.totalCount);
        setError('');
      } catch (requestError) {
        if (isCurrent) setError(requestError.message || 'Could not refresh contract updates');
      } finally {
        if (isCurrent) timer = window.setTimeout(pollChanges, pollIntervalMs);
      }
    };
    timer = window.setTimeout(pollChanges, pollIntervalMs);
    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [
    pollIntervalMs,
    isPaginated,
    loading,
    stage,
    includeAllSubBrands,
    page,
    limit,
    search,
    fromDate,
    toDate,
    dateField,
    redemptionStatus,
    redemptionType,
    deviceStatus,
  ]);

  return { contracts, totalCount, loading, error, refresh };
}

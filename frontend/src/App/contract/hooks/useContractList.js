import { useCallback, useEffect, useRef, useState } from 'react';
import { listContracts, listContractsPage } from '../../../services/contracts';

export default function useContractList(stage, onCountChange, includeAllSubBrands = false, query) {
  const onCountChangeRef = useRef(onCountChange);
  const requestIdRef = useRef(0);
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
        });
        if (requestId !== requestIdRef.current) return;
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
  }, [stage, includeAllSubBrands, isPaginated, page, limit, search, fromDate, toDate, dateField]);

  useEffect(() => { refresh(); }, [refresh]);

  return { contracts, totalCount, loading, error, refresh };
}

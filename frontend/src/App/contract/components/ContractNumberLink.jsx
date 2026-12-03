import { useNavigate } from 'react-router-dom';
import formatContractNumber from '../utils/formatContractNumber';

export default function ContractNumberLink({ contractId, contractNumber, className = '' }) {
    const navigate = useNavigate();
    const formatted = formatContractNumber(contractNumber);

    if (!contractNumber || formatted === '—' || !contractId) {
        return <span className={className}>{formatted}</span>;
    }

    return (
        <button
            type="button"
            onClick={(event) => {
                event.stopPropagation();
                navigate(
                    `/installment/installment/installment_list?contractId=${encodeURIComponent(contractId)}&search=${encodeURIComponent(formatted)}`
                );
            }}
            className={`cursor-pointer font-medium text-blue-600 underline hover:text-blue-800 ${className}`}
        >
            {formatted}
        </button>
    );
}

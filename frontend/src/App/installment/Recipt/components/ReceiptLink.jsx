import { useNavigate } from 'react-router-dom';
import Route from '../../../../routes/Routes.json';

export default function ReceiptLink({ type, contractId, receipt, className = '' }) {
    const navigate = useNavigate();

    if (!receipt || !contractId) return <span className={className}>{receipt || '—'}</span>;

    return (
        <button
            type="button"
            onClick={(event) => {
                event.stopPropagation();
                const params = new URLSearchParams({
                    type,
                    contractId,
                    receipt,
                });
                navigate(`${Route.installment.recipt}?${params.toString()}`);
            }}
            className={`cursor-pointer font-semibold text-purple-700 underline decoration-purple-500 underline-offset-2 hover:text-purple-900 ${className}`}
        >
            {receipt}
        </button>
    );
}

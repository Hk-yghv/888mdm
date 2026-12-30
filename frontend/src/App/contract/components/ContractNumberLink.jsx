import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import Route from '../../../routes/Routes.json';
import formatContractNumber from '../utils/formatContractNumber';
import { PagePermissionsContext } from '../../../utils/pageTabPermissions';
import { canReadRoute } from '../../../utils/routePermissions';

export default function ContractNumberLink({ contractId, contractNumber, displayText, className = '' }) {
    const navigate = useNavigate();
    const { permissions = {}, isSuperAdmin = false } = useContext(PagePermissionsContext);
    const formatted = formatContractNumber(contractNumber);
    const label = displayText ?? formatted;
    const canOpenInstallments = isSuperAdmin || canReadRoute(Route.installment.installment, permissions);

    if (!contractNumber || formatted === '—' || !contractId || !canOpenInstallments) {
        return <span className={className}>{label}</span>;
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
            {label}
        </button>
    );
}

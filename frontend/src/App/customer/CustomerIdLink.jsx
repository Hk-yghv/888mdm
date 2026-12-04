import { useContext } from 'react';
import { Link } from 'react-router-dom';
import Route from '../../routes/Routes.json';
import { PagePermissionsContext } from '../../utils/pageTabPermissions';
import { canReadRoute } from '../../utils/routePermissions';

export default function CustomerIdLink({ customerId, className = '' }) {
    const { permissions = {}, isSuperAdmin = false } = useContext(PagePermissionsContext);
    const value = String(customerId || '').trim();
    const canOpenCustomers = isSuperAdmin || canReadRoute(Route.customer, permissions);

    if (!value) return <span className={className}>—</span>;
    if (!canOpenCustomers) return <span className={className}>{value}</span>;

    return (
        <Link
            to={`/customer?customerId=${encodeURIComponent(value)}`}
            onClick={(event) => event.stopPropagation()}
            className={`font-semibold text-violet-950 underline decoration-1 underline-offset-2 hover:text-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 ${className}`}
        >
            {value}
        </Link>
    );
}

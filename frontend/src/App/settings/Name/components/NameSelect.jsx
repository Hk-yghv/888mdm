import { useEffect, useState } from 'react';
import { listNames } from '../../../../services/names';
import { getCurrentNameDisplay } from '../../../../utils/nameDisplay';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';

const NameSelect = ({
    value,
    onChange,
    placeholder = 'ជ្រើសរើសឈ្មោះ',
    disabled = false,
    className = '',
    autoFocus = false,
    excludeNames = [],
}) => {
    const [names, setNames] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let current = true;
        listNames()
            .then((rows) => { if (current) setNames(rows); })
            .catch(() => { if (current) setNames([]); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, []);

    const normalizeName = (name) => String(name || '').trim().toLocaleLowerCase();
    const currentName = normalizeName(getCurrentNameDisplay(value, names));
    const excludedNames = new Set(excludeNames.map(normalizeName));
    const availableNames = names.filter((item) => {
        const name = item.displayName || item.name;
        return !excludedNames.has(normalizeName(name)) || normalizeName(name) === currentName;
    });

    return (
        <CustomSelect
            value={getCurrentNameDisplay(value, names)}
            onChange={onChange}
            disabled={disabled || loading}
            options={availableNames.map((item) => ({
                value: item.displayName || item.name,
                label: item.displayName || item.name,
            }))}
            placeholder={loading ? 'Loading…' : placeholder}
            className={`w-full ${className}`}
            showArrow
        />
    );
};

export default NameSelect;

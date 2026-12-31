import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect.jsx';
import { listMailConfigs } from '../../../../services/mailConfigs';

const CONFIG_TYPES = ['Mail', 'iCloud', 'Apple ID', 'Apple Business'];

export default function ModalConfigMail({ contract, saving, onClose, onSave }) {
    const [type, setType] = useState(contract?.mailConfig?.type || CONFIG_TYPES[0]);
    const [configs, setConfigs] = useState([]);
    const [selectedId, setSelectedId] = useState(contract?.mailConfig?.type === type ? contract.mailConfig.id : '');
    const [search, setSearch] = useState('');
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [saveError, setSaveError] = useState('');
    const dropdownRef = useRef(null);

    useEffect(() => {
        let current = true;
        setLoading(true);
        setError('');
        setSaveError('');
        listMailConfigs(type)
            .then((rows) => {
                if (current) setConfigs(rows);
            })
            .catch((requestError) => {
                if (current) setError(requestError.message || 'Could not load Mail Config options.');
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [type]);

    useEffect(() => {
        if (!dropdownOpen) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!dropdownRef.current?.contains(event.target)) setDropdownOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [dropdownOpen]);

    const filteredConfigs = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return configs.filter((config) => !query || [
            config.configId,
            config.name,
            config.account,
        ].some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    }, [configs, search]);

    const selectedConfig = configs.find((config) => config._id === selectedId);

    const selectType = (nextType) => {
        setType(nextType);
        setSelectedId('');
        setSearch('');
        setError('');
        setSaveError('');
    };

    const submit = async (event) => {
        event.preventDefault();
        if (saving || loading) return;
        try {
            await onSave(contract._id, selectedId || null);
            onClose();
        } catch (requestError) {
            setSaveError(requestError.message || 'Could not save Mail Config.');
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
            <form
                onSubmit={submit}
                role="dialog"
                aria-modal="true"
                aria-labelledby="config-mail-title"
                className="w-full max-w-lg rounded-lg bg-white p-5 shadow-xl"
            >
                <h2 id="config-mail-title" className="text-lg font-bold text-gray-800">Config Mail</h2>
                <p className="mt-1 text-sm text-gray-600">
                    {contract?.data?.nameEn || contract?.data?.nameKh || 'Customer'} · {contract?.contractNumber || 'Contract'}
                </p>

                <label className="mt-4 block text-sm font-medium text-gray-700">
                    Config type
                    <CustomSelect
                        value={type}
                        onChange={selectType}
                        options={CONFIG_TYPES.map((option) => ({ value: option, label: option }))}
                        ariaLabel="Config type"
                        className="mt-1"
                    />
                </label>

                <div className="mt-4" ref={dropdownRef}>
                    <label htmlFor="mail-config-search" className="block text-sm font-medium text-gray-700">Mail Config</label>
                    <input
                        id="mail-config-search"
                        role="combobox"
                        aria-expanded={dropdownOpen}
                        aria-controls="mail-config-options"
                        value={dropdownOpen ? search : selectedConfig
                            ? `${selectedConfig.type} · ${selectedConfig.account}`
                            : ''}
                        onFocus={() => {
                            setSearch('');
                            setDropdownOpen(true);
                        }}
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setSelectedId('');
                            setDropdownOpen(true);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') setDropdownOpen(false);
                        }}
                        disabled={loading || Boolean(error)}
                        placeholder={loading ? 'Loading configs…' : `Search ${type} configs`}
                        autoComplete="off"
                        className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                    />
                    {dropdownOpen && !loading && !error && (
                        <ul
                            id="mail-config-options"
                            role="listbox"
                            className="mt-1 max-h-52 overflow-y-auto rounded-md border border-gray-200 bg-white p-1 shadow-lg"
                        >
                            <li role="option" aria-selected={!selectedId}>
                                <button
                                    type="button"
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => {
                                        setSelectedId('');
                                        setSearch('');
                                        setDropdownOpen(false);
                                    }}
                                    className="w-full rounded px-3 py-2 text-left text-sm text-gray-600 hover:bg-slate-50"
                                >No Mail Config</button>
                            </li>
                            {filteredConfigs.map((config) => (
                                <li key={config._id} role="option" aria-selected={selectedId === config._id}>
                                    <button
                                        type="button"
                                        onMouseDown={(event) => event.preventDefault()}
                                        onClick={() => {
                                            setSelectedId(config._id);
                                            setSearch('');
                                            setDropdownOpen(false);
                                        }}
                                        className={`w-full rounded px-3 py-2 text-left text-sm hover:bg-blue-50 ${selectedId === config._id ? 'bg-blue-50 text-blue-800' : 'text-gray-700'}`}
                                    >
                                        <span className="block font-medium">{config.type} · {config.account}</span>
                                        <span className="block text-xs text-gray-500">{config.configId}</span>
                                    </button>
                                </li>
                            ))}
                            {!filteredConfigs.length && <li className="px-3 py-2 text-sm text-gray-500">No matching configs found.</li>}
                        </ul>
                    )}
                </div>

                {selectedConfig && <p className="mt-2 text-xs text-gray-500">Selected: {selectedConfig.type} · {selectedConfig.account}</p>}
                {!selectedId && contract?.mailConfig && (
                    <p className="mt-2 text-xs text-amber-700">Saving without a selection will remove the current Mail Config.</p>
                )}
                {(error || saveError) && <p role="alert" className="mt-3 text-sm text-red-600">{error || saveError}</p>}
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >Cancel</button>
                    <button
                        type="submit"
                        disabled={saving || loading || (Boolean(error) && Boolean(selectedId))}
                        className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >{saving ? 'Saving…' : !selectedId && contract?.mailConfig ? 'Unlink Config' : 'Save Config'}</button>
                </div>
            </form>
        </div>,
        document.body,
    );
}

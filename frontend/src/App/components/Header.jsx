import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { FaBuilding, FaCodeBranch, FaSignOutAlt, FaUserCircle } from 'react-icons/fa';
import './Header.css';
import Route from '../../routes/Routes.json';

function getId(value) {
    return String(value?._id || value || '');
}

const Header = ({ session, selectedBrandId, selectedSubBrandId, onBrandChange, onSubBrandChange, onLogout }) => {
    const navigate = useNavigate();
    const headerRef = useRef(null);
    const logoutCloseTimer = useRef(null);
    const [openMenu, setOpenMenu] = useState('');
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const [logoutConfirmClosing, setLogoutConfirmClosing] = useState(false);
    const brands = session?.brands || [];
    const brand = brands.find((item) => getId(item) === selectedBrandId) || session?.brand;
    const subBrands = (session?.subBrands || []).filter((item) => (
        !session?.account?.isSuperAdmin || getId(item.brandId) === selectedBrandId
    ));
    const brandOptions = brands.map((item) => ({
        value: getId(item),
        label: item.name,
    }));
    const subBrandOptions = subBrands.map((subBrand) => ({
        value: getId(subBrand),
        label: subBrand.name,
    }));
    const selectedSubBrand = subBrands.find((item) => getId(item) === selectedSubBrandId);

    useEffect(() => {
        if (!openMenu) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!headerRef.current?.contains(event.target)) setOpenMenu('');
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setOpenMenu('');
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [openMenu]);

    const closeLogoutConfirm = useCallback((afterClose) => {
        if (logoutCloseTimer.current) return;
        setLogoutConfirmClosing(true);
        const closingDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 180;
        logoutCloseTimer.current = window.setTimeout(() => {
            logoutCloseTimer.current = null;
            setShowLogoutConfirm(false);
            setLogoutConfirmClosing(false);
            afterClose?.();
        }, closingDuration);
    }, []);

    useEffect(() => () => {
        if (logoutCloseTimer.current) window.clearTimeout(logoutCloseTimer.current);
    }, []);

    useEffect(() => {
        if (!showLogoutConfirm) return undefined;
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') closeLogoutConfirm();
        };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [closeLogoutConfirm, showLogoutConfirm]);

    const toggleMenu = (menu) => {
        setOpenMenu((current) => current === menu ? '' : menu);
    };

    const requestLogout = () => {
        setOpenMenu('');
        setLogoutConfirmClosing(false);
        setShowLogoutConfirm(true);
    };

    return (
        <header ref={headerRef} className="app-header flex h-[52px] w-full items-center justify-between gap-3 px-4">
            <Link to="" className="header-brand shrink-0">
                <h3 className="font-bold text-white">SYSTEM</h3>
            </Link>
            <div className="flex min-w-0 items-center gap-1">
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => toggleMenu('brand')}
                        disabled={!session?.account?.isSuperAdmin || brands.length < 2}
                        aria-label={`Brand: ${brand?.name || 'None'}`}
                        aria-expanded={openMenu === 'brand'}
                        title={brand?.name || 'Brand'}
                        className="header-action"
                    >
                        <FaBuilding />
                    </button>
                    {openMenu === 'brand' && (
                        <div className="header-popover absolute right-0 top-full z-[1000] mt-2 min-w-48 p-1.5">
                            {brandOptions.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => {
                                        onBrandChange(option.value);
                                        setOpenMenu('');
                                    }}
                                    className={`header-option ${option.value === selectedBrandId ? 'is-selected' : ''}`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {subBrands.length > 1 && (
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => toggleMenu('subbrand')}
                            aria-label={`Subbrand: ${selectedSubBrand?.name || 'Select Subbrand'}`}
                            aria-expanded={openMenu === 'subbrand'}
                            title={selectedSubBrand?.name || 'Select Subbrand'}
                            className="header-action"
                        >
                            <FaCodeBranch />
                        </button>
                        {openMenu === 'subbrand' && (
                            <div className="header-popover absolute right-0 top-full z-[1000] mt-2 min-w-48 p-1.5">
                                {subBrandOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => {
                                            onSubBrandChange(option.value);
                                            setOpenMenu('');
                                        }}
                                        className={`header-option ${option.value === selectedSubBrandId ? 'is-selected' : ''}`}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
                <div className="relative ml-1">
                    {!session?.account?.isSuperAdmin ? (
                        <>
                            <button
                                type="button"
                                onClick={() => toggleMenu('profile')}
                                aria-label="Account Profile menu"
                                aria-expanded={openMenu === 'profile'}
                                title={session?.account?.name || 'Account Profile'}
                                className="header-action"
                            >
                                <FaUserCircle />
                            </button>
                            {openMenu === 'profile' && (
                                <div className="header-popover absolute right-0 top-full z-[1000] mt-2 min-w-52 p-1.5">
                                    <div className="header-profile-summary">
                                        <p className="truncate text-sm font-semibold text-gray-800">{session?.account?.name}</p>
                                        <p className="truncate text-xs text-gray-500">{session?.account?.username}</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigate(Route.profile);
                                            setOpenMenu('');
                                        }}
                                        className="header-option"
                                    >
                                        Profile
                                    </button>
                                    <button
                                        type="button"
                                        onClick={requestLogout}
                                        className="header-option is-danger"
                                    >
                                        Sign out
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={requestLogout}
                            aria-label="Sign out"
                            title="Sign out"
                            className="header-action"
                        >
                            <FaSignOutAlt />
                        </button>
                    )}
                </div>
            </div>
            {showLogoutConfirm && createPortal(
                <div
                    className={`logout-confirm-backdrop${logoutConfirmClosing ? ' is-closing' : ''}`}
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="logout-confirm-title"
                    aria-describedby="logout-confirm-description"
                    onClick={() => closeLogoutConfirm()}
                >
                    <div
                        className={`logout-confirm-card${logoutConfirmClosing ? ' is-closing' : ''}`}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="logout-confirm-icon">
                            <FaSignOutAlt aria-hidden="true" />
                        </div>
                        <h2 id="logout-confirm-title">Sign out?</h2>
                        <p id="logout-confirm-description">Are you sure you want to sign out of your account?</p>
                        <div className="logout-confirm-actions">
                            <button
                                type="button"
                                autoFocus
                                onClick={() => closeLogoutConfirm()}
                                className="logout-confirm-cancel"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => closeLogoutConfirm(onLogout)}
                                className="logout-confirm-submit"
                            >
                                Sign out
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </header>
    );
};

export default Header;
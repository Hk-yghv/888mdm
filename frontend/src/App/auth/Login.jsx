import { useEffect, useRef, useState } from 'react';
import {
    FaArrowLeft,
    FaArrowRight,
    FaChartLine,
    FaCheckCircle,
    FaExclamationTriangle,
    FaEye,
    FaEyeSlash,
    FaLock,
    FaShieldAlt,
    FaSpinner,
    FaTelegramPlane,
    FaTimes,
    FaUser,
} from 'react-icons/fa';
import { loginAccount, verifyAccountTwoFactor } from '../../services/accounts';
import './login.css';

const REMEMBER_DEVICE_KEY = 'system_mdm_remember_device';
const OTP_LENGTH = 6;

function formatCountdown(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

const FEATURE_CARDS = [
    {
        icon: FaShieldAlt,
        accent: 'from-cyan-400/25 to-blue-500/20 text-cyan-300 border-cyan-400/30',
        title: 'Role-Based Access & Security',
        description: 'Granular workspace permissions, brand isolation, and Telegram 2FA verification.',
        floatClass: 'signin-float-card',
    },
    {
        icon: FaChartLine,
        accent: 'from-indigo-400/25 to-sky-500/20 text-indigo-200 border-indigo-400/30',
        title: 'Contracts, Installments & Accounting',
        description: 'Track approvals, repayment schedules, daily entries, and live financial KPIs.',
        floatClass: 'signin-float-card-delayed',
    },
];

function readRememberDevicePreference() {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(REMEMBER_DEVICE_KEY) === 'true';
    } catch {
        return false;
    }
}

export default function Login({ onAuthenticated }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [rememberDevice, setRememberDevice] = useState(readRememberDevicePreference);
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [challengeToken, setChallengeToken] = useState('');
    const [otpDigits, setOtpDigits] = useState(() => Array(OTP_LENGTH).fill(''));
    const [error, setError] = useState('');
    const [isShaking, setIsShaking] = useState(false);
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const [lockoutUntil, setLockoutUntil] = useState(0);
    const [lockoutRemaining, setLockoutRemaining] = useState(0);

    const shellRef = useRef(null);
    const usernameInputRef = useRef(null);
    const passwordInputRef = useRef(null);
    const otpInputRefs = useRef([]);

    const code = otpDigits.join('');

    useEffect(() => {
        if (challengeToken) {
            otpInputRefs.current[0]?.focus();
        } else {
            usernameInputRef.current?.focus();
        }
    }, [challengeToken]);

    useEffect(() => {
        if (!error) return undefined;
        setIsShaking(true);
        const timer = setTimeout(() => setIsShaking(false), 450);
        return () => clearTimeout(timer);
    }, [error]);

    useEffect(() => {
        if (!lockoutUntil) return undefined;
        const updateCountdown = () => {
            const remaining = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
            setLockoutRemaining(remaining);
            if (!remaining) {
                setLockoutUntil(0);
                setError('');
            }
        };
        updateCountdown();
        const intervalId = window.setInterval(updateCountdown, 1000);
        return () => window.clearInterval(intervalId);
    }, [lockoutUntil]);

    const handlePointerMove = (event) => {
        const shell = shellRef.current;
        if (!shell) return;
        const rect = shell.getBoundingClientRect();
        const x = `${Math.round(event.clientX - rect.left)}px`;
        const y = `${Math.round(event.clientY - rect.top)}px`;
        shell.style.setProperty('--mx', x);
        shell.style.setProperty('--my', y);
    };

    const syncCapsLock = (event) => {
        if (typeof event.getModifierState === 'function') {
            setCapsLockOn(event.getModifierState('CapsLock'));
        }
    };

    const persistRememberDevicePreference = (enabled) => {
        if (typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(REMEMBER_DEVICE_KEY, enabled ? 'true' : 'false');
        } catch {
            // Ignore storage restrictions
        }
    };

    const submitCredentialsOrCode = async (overrideCode = null) => {
        if (loading || lockoutRemaining) return;
        setError('');
        setMessage('');

        if (challengeToken) {
            const finalCode = String(overrideCode ?? code).trim();
            if (!/^\d{6}$/.test(finalCode)) {
                setError('Please enter the 6-digit verification code.');
                return;
            }
            setLoading(true);
            try {
                const session = await verifyAccountTwoFactor(challengeToken, finalCode, rememberDevice);
                onAuthenticated(session);
            } catch (requestError) {
                setError(requestError.message || 'Verification failed');
                setOtpDigits(Array(OTP_LENGTH).fill(''));
                setTimeout(() => otpInputRefs.current[0]?.focus(), 0);
            } finally {
                setLoading(false);
            }
            return;
        }

        const trimmedUsername = username.trim();
        if (trimmedUsername.length < 3) {
            setError('Username must be at least 3 characters.');
            usernameInputRef.current?.focus();
            return;
        }
        if (!password) {
            setError('Please enter your password.');
            passwordInputRef.current?.focus();
            return;
        }

        setLoading(true);
        try {
            const result = await loginAccount(trimmedUsername, password, rememberDevice);
            persistRememberDevicePreference(rememberDevice);
            if (result.requiresTwoFactor) {
                setChallengeToken(result.challengeToken);
                setOtpDigits(Array(OTP_LENGTH).fill(''));
                setMessage('A 6-digit verification code was sent to your Telegram account.');
                return;
            }
            onAuthenticated(result);
        } catch (requestError) {
            const retryAfterSeconds = Number(requestError.retryAfterSeconds) || 0;
            if (requestError.status === 429 && retryAfterSeconds > 0) {
                setLockoutRemaining(retryAfterSeconds);
                setLockoutUntil(Date.now() + retryAfterSeconds * 1000);
            }
            setError(requestError.message || 'Could not sign in');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        void submitCredentialsOrCode();
    };

    const handleOtpChange = (index, rawValue) => {
        const cleaned = rawValue.replace(/\D/g, '');
        if (!cleaned) {
            setOtpDigits((current) => current.map((digit, i) => (i === index ? '' : digit)));
            return;
        }

        if (cleaned.length > 1) {
            const pasted = cleaned.slice(0, OTP_LENGTH).split('');
            const nextDigits = Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] || otpDigits[i] || '');
            setOtpDigits(nextDigits);
            const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
            otpInputRefs.current[focusIdx]?.focus();
            if (nextDigits.every(Boolean)) {
                void submitCredentialsOrCode(nextDigits.join(''));
            }
            return;
        }

        const nextDigits = otpDigits.map((digit, i) => (i === index ? cleaned : digit));
        setOtpDigits(nextDigits);
        if (index < OTP_LENGTH - 1) {
            otpInputRefs.current[index + 1]?.focus();
        }
        if (nextDigits.every(Boolean)) {
            void submitCredentialsOrCode(nextDigits.join(''));
        }
    };

    const handleOtpKeyDown = (index, event) => {
        if (event.key === 'Backspace') {
            if (otpDigits[index]) {
                setOtpDigits((current) => current.map((digit, i) => (i === index ? '' : digit)));
            } else if (index > 0) {
                otpInputRefs.current[index - 1]?.focus();
                setOtpDigits((current) => current.map((digit, i) => (i === index - 1 ? '' : digit)));
            }
        } else if (event.key === 'ArrowLeft' && index > 0) {
            otpInputRefs.current[index - 1]?.focus();
        } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
            otpInputRefs.current[index + 1]?.focus();
        }
    };

    const handleOtpPaste = (event) => {
        const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
        if (!pasted) return;
        event.preventDefault();
        const nextDigits = Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] || '');
        setOtpDigits(nextDigits);
        const focusIdx = Math.min(pasted.length, OTP_LENGTH) - 1;
        otpInputRefs.current[Math.max(0, focusIdx)]?.focus();
        if (pasted.length === OTP_LENGTH) {
            void submitCredentialsOrCode(pasted);
        }
    };

    const resetToSignIn = () => {
        setChallengeToken('');
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setMessage('');
        setError('');
    };

    return (
        <main
            ref={shellRef}
            onMouseMove={handlePointerMove}
            className="signin-shell flex items-center justify-center px-4 py-8 sm:px-6 lg:px-10"
        >
            <div className="signin-grid" aria-hidden="true" />
            <div className="signin-spotlight" aria-hidden="true" />
            <div className="signin-orb signin-orb-one" aria-hidden="true" />
            <div className="signin-orb signin-orb-two" aria-hidden="true" />
            <div className="signin-orb signin-orb-three" aria-hidden="true" />

            <div className="relative z-10 grid w-full max-w-5xl items-center gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
                {/* Left Brand Showcase */}
                <section className="signin-showcase-enter hidden flex-col justify-center text-white lg:flex">
                    <div className="inline-flex w-fit items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-blue-200 backdrop-blur-sm">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                        SYSTEM MDM · Workspace Portal
                    </div>

                    <h2 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-white">
                        Manage your operations
                        <span className="block bg-gradient-to-r from-sky-300 via-blue-200 to-indigo-300 bg-clip-text text-transparent">
                            with speed &amp; clarity.
                        </span>
                    </h2>

                    <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
                        Sign in to access customer contracts, installment schedules, accounting entries, and real-time performance dashboards.
                    </p>

                    <div className="mt-8 space-y-4">
                        {FEATURE_CARDS.map((card, index) => {
                            const Icon = card.icon;
                            return (
                                <div
                                    key={card.title}
                                    className={`${card.floatClass} ${index === 0 ? 'signin-stagger-1' : 'signin-stagger-2'} flex items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md`}
                                >
                                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${card.accent}`}>
                                        <Icon className="text-lg" aria-hidden="true" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-white">{card.title}</h3>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-300">{card.description}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Right SignIn Card */}
                <div
                    className={`signin-card ${isShaking ? 'is-shaking' : ''} mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-white/20 bg-white/95 shadow-[0_24px_60px_-15px_rgba(2,6,23,0.65)] backdrop-blur-xl`}
                >
                    <div className="h-1.5 w-full bg-gradient-to-r from-blue-950 via-blue-600 to-cyan-500" />

                    <form onSubmit={handleSubmit} className="space-y-5 p-7 sm:p-8" noValidate>
                        <header className="flex items-start justify-between gap-3">
                            <div>
                                <div className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-800">
                                    {challengeToken ? <FaTelegramPlane aria-hidden="true" /> : <FaShieldAlt aria-hidden="true" />}
                                    <span>{challengeToken ? 'Two-Factor Check' : 'Secure Sign In'}</span>
                                </div>
                                <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                                    SYSTEM MDM
                                </h1>
                                <p className="mt-1 text-sm text-slate-500">
                                    {challengeToken
                                        ? 'Enter the 6-digit Telegram verification code.'
                                        : 'Welcome back! Sign in with your Account.'}
                                </p>
                            </div>
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-950 to-blue-700 text-white shadow-md">
                                {challengeToken ? <FaTelegramPlane className="text-lg" aria-hidden="true" /> : <FaLock className="text-base" aria-hidden="true" />}
                            </div>
                        </header>

                        {(error || lockoutRemaining > 0) && (
                            <p role="alert" className="signin-alert-enter flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                                <FaExclamationTriangle className="shrink-0 text-rose-600" aria-hidden="true" />
                                <span>
                                    {lockoutRemaining > 0
                                        ? `Too many failed sign-in attempts. Try again in ${formatCountdown(lockoutRemaining)}.`
                                        : error}
                                </span>
                            </p>
                        )}
                        {message && (
                            <p role="status" className="signin-alert-enter flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
                                <FaCheckCircle className="shrink-0 text-emerald-600" aria-hidden="true" />
                                <span>{message}</span>
                            </p>
                        )}

                        {!challengeToken ? (
                            <div key="credentials-step" className="signin-step-panel space-y-4">
                                <div>
                                    <label htmlFor="signin-username" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                                        Username
                                    </label>
                                    <div className="relative mt-1.5">
                                        <FaUser className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" aria-hidden="true" />
                                        <input
                                            id="signin-username"
                                            ref={usernameInputRef}
                                            value={username}
                                            onChange={(event) => {
                                                setUsername(event.target.value);
                                                if (error) setError('');
                                            }}
                                            placeholder="@username"
                                            autoComplete="username"
                                            minLength={3}
                                            maxLength={64}
                                            required
                                            disabled={loading || lockoutRemaining > 0}
                                            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2.5 pl-10 pr-9 text-sm font-medium text-slate-900 transition focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
                                        />
                                        {username && !loading && !lockoutRemaining && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setUsername('');
                                                    usernameInputRef.current?.focus();
                                                }}
                                                aria-label="Clear username"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                                            >
                                                <FaTimes className="text-xs" aria-hidden="true" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <label htmlFor="signin-password" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                                            Password
                                        </label>
                                        {capsLockOn && (
                                            <span className="signin-alert-enter inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                                <FaExclamationTriangle className="text-[10px]" aria-hidden="true" /> Caps Lock is on
                                            </span>
                                        )}
                                    </div>
                                    <div className="relative mt-1.5">
                                        <FaLock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400" aria-hidden="true" />
                                        <input
                                            id="signin-password"
                                            ref={passwordInputRef}
                                            type={showPassword ? 'text' : 'password'}
                                            value={password}
                                            onChange={(event) => {
                                                setPassword(event.target.value);
                                                if (error) setError('');
                                            }}
                                            onKeyDown={syncCapsLock}
                                            onKeyUp={syncCapsLock}
                                            placeholder="Enter your password"
                                            autoComplete="current-password"
                                            maxLength={128}
                                            required
                                            disabled={loading || lockoutRemaining > 0}
                                            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2.5 pl-10 pr-10 text-sm font-medium text-slate-900 transition focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((visible) => !visible)}
                                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            disabled={loading || lockoutRemaining > 0}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-50"
                                        >
                                            {showPassword ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
                                        </button>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-0.5 text-xs">
                                    <label
                                        className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-600 select-none"
                                        title="Trust this device for 1 month so OTP verification is only required on the first sign-in"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={rememberDevice}
                                            onChange={(event) => {
                                                const checked = event.target.checked;
                                                setRememberDevice(checked);
                                                persistRememberDevicePreference(checked);
                                            }}
                                            disabled={loading || lockoutRemaining > 0}
                                            className="h-4 w-4 rounded border-slate-300 text-blue-800 accent-blue-900"
                                        />
                                        <span>Remember Device</span>
                                    </label>
                                    <span className="font-medium text-slate-400">1 month OTP trust</span>
                                </div>
                            </div>
                        ) : (
                            <div key="two-factor-step" className="signin-step-panel space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                        Verification code
                                    </span>
                                    <span className="text-[11px] font-medium text-slate-400">
                                        {code.length}/{OTP_LENGTH} digits
                                    </span>
                                </div>
                                <div className="grid grid-cols-6 gap-2" onPaste={handleOtpPaste}>
                                    {otpDigits.map((digit, index) => (
                                        <input
                                            key={index}
                                            ref={(element) => {
                                                otpInputRefs.current[index] = element;
                                            }}
                                            type="text"
                                            inputMode="numeric"
                                            autoComplete={index === 0 ? 'one-time-code' : 'off'}
                                            aria-label={`Verification digit ${index + 1}`}
                                            maxLength={OTP_LENGTH}
                                            value={digit}
                                            onChange={(event) => handleOtpChange(index, event.target.value)}
                                            onKeyDown={(event) => handleOtpKeyDown(index, event)}
                                            disabled={loading}
                                            className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50 text-center font-mono text-xl font-bold text-slate-900 transition focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
                                        />
                                    ))}
                                </div>
                                <p className="text-center text-xs text-slate-500">
                                    You can paste the full 6-digit code directly from Telegram.
                                </p>
                            </div>
                        )}

                        <div className="space-y-2.5 pt-1">
                            <button
                                type="submit"
                                disabled={loading}
                                className="signin-submit-btn flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-950/25 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-blue-950/30 active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {loading ? (
                                    <>
                                        <FaSpinner className="animate-spin" aria-hidden="true" />
                                        <span>Please wait…</span>
                                    </>
                                ) : challengeToken ? (
                                    <>
                                        <span>Verify and sign in</span>
                                        <FaArrowRight className="text-xs" aria-hidden="true" />
                                    </>
                                ) : (
                                    <>
                                        <span>{lockoutRemaining > 0 ? `Try again in ${formatCountdown(lockoutRemaining)}` : 'Sign in'}</span>
                                        <FaArrowRight className="text-xs" aria-hidden="true" />
                                    </>
                                )}
                            </button>

                            {challengeToken && (
                                <button
                                    type="button"
                                    onClick={resetToSignIn}
                                    disabled={loading}
                                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60"
                                >
                                    <FaArrowLeft className="text-[11px]" aria-hidden="true" />
                                    <span>Back to sign in</span>
                                </button>
                            )}
                        </div>
                    </form>
                </div>
            </div>
        </main>
    );
}

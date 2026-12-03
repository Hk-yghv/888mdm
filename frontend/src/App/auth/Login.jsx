import { useState } from 'react';
import { loginAccount, verifyAccountTwoFactor } from '../../services/accounts';

export default function Login({ onAuthenticated }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [challengeToken, setChallengeToken] = useState('');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');
        setLoading(true);
        try {
            if (challengeToken) {
                const session = await verifyAccountTwoFactor(challengeToken, code);
                onAuthenticated(session);
                return;
            }
            const result = await loginAccount(username, password);
            if (result.requiresTwoFactor) {
                setChallengeToken(result.challengeToken);
                setMessage('A verification code was sent to your Telegram account.');
                return;
            }
            onAuthenticated(result);
        } catch (requestError) {
            setError(requestError.message || 'Could not sign in');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
            <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-7 shadow-lg">
                <header>
                    <h1 className="text-2xl font-bold text-slate-900">SYSTEM MDM</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {challengeToken ? 'Enter the Telegram verification code.' : 'Sign in with your Account.'}
                    </p>
                </header>

                {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
                {message && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

                {!challengeToken ? (
                    <>
                        <label className="block text-sm font-medium text-slate-700">
                            Username
                            <input
                                value={username}
                                onChange={(event) => setUsername(event.target.value)}
                                placeholder="@username"
                                autoComplete="username"
                                minLength={3}
                                maxLength={64}
                                required
                                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                            />
                        </label>
                        <label className="block text-sm font-medium text-slate-700">
                            Password
                            <input
                                type="password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                autoComplete="current-password"
                                maxLength={128}
                                required
                                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                            />
                        </label>
                    </>
                ) : (
                    <label className="block text-sm font-medium text-slate-700">
                        Verification code
                        <input
                            value={code}
                            onChange={(event) => setCode(event.target.value)}
                            inputMode="numeric"
                            pattern="[0-9]{6}"
                            minLength={6}
                            maxLength={6}
                            autoComplete="one-time-code"
                            required
                            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2.5 font-mono text-lg tracking-[0.3em] outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        />
                    </label>
                )}

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-md bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {loading ? 'Please wait…' : challengeToken ? 'Verify and sign in' : 'Sign in'}
                </button>
                {challengeToken && (
                    <button
                        type="button"
                        onClick={() => {
                            setChallengeToken('');
                            setCode('');
                            setMessage('');
                            setError('');
                        }}
                        disabled={loading}
                        className="w-full text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-60"
                    >
                        Back to sign in
                    </button>
                )}
            </form>
        </main>
    );
}

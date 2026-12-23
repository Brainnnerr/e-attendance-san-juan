import { useState } from 'react';
import { supabase } from '../lib/supabase';
import sjLogo from '../assets/sj-logo-bg.png';
import landingBg from '../assets/landing-bg.jpg';

export default function LoginPage({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      if (onLoginSuccess && data?.user) {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full bg-cover bg-center bg-no-repeat font-sans"
      style={{ backgroundImage: `url(${landingBg})` }}
    >
      {/* Black Overlay Layer */}
      <div className="absolute inset-0 bg-black/60" />

      {/* Main Content Grid */}
      <div className="relative z-10 grid min-h-screen grid-cols-1 lg:grid-cols-2">
        {/* Left Side: Larger Logo (No White Padding) & Text */}
        <section className="hidden lg:flex flex-col items-center justify-center p-12 text-center text-white">
          <img
            src={sjLogo}
            alt="San Juan, Sulat Official Seal"
            className="mb-7 h-72 w-72 rounded-full object-contain drop-shadow-2xl"
          />

          <h1 className="text-4xl font-extrabold uppercase tracking-tight drop-shadow-md">
            E-Attendance
          </h1>
          <p className="mt-2.5 text-lg font-medium tracking-wide text-white/90 drop-shadow">
            San Juan, Sulat
          </p>
        </section>

        {/* Right Side: Sign In Form */}
        <section className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-[430px] rounded-2xl border border-white/20 bg-white/95 p-8 shadow-2xl backdrop-blur-sm sm:p-10">
            {/* Mobile Logo Header */}
            <div className="mb-6 flex flex-col items-center text-center lg:hidden">
              <img
                src={sjLogo}
                alt="San Juan, Sulat Official Seal"
                className="mb-3 h-28 w-28 rounded-full object-contain drop-shadow-md"
              />
              <h2 className="text-xl font-extrabold uppercase tracking-wide text-slate-900">
                E-Attendance
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                SAN JUAN, SULAT
              </p>
            </div>

            <div className="mb-7 text-center lg:text-left">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Admin Sign In
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Sign in with your Secretary or Administrator account.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="user@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1c35d6] focus:ring-3 focus:ring-[#1c35d6]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-16 text-sm text-slate-900 outline-none transition focus:border-[#1c35d6] focus:ring-3 focus:ring-[#1c35d6]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 cursor-pointer text-xs font-semibold text-[#1c35d6] hover:text-[#1427a1]"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full cursor-pointer rounded-xl bg-[#1c35d6] py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-[#162bb0] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="mt-6 text-center text-[11px] text-slate-500">
              Authorized personnel only. All access is logged.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
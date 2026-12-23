import { useState } from 'react';
import { ShieldCheck, KeyRound, Mail, Eye, EyeOff, MapPin } from 'lucide-react';
import { supabase } from '../../lib/supabase';

export default function SettingsTab({ user }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    if (newPassword.length < 6) {
      setMessage({
        type: 'error',
        text: 'Password must be at least 6 characters long.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Passwords do not match.' });
      return;
    }

    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSaving(false);

    if (error) {
      setMessage({ type: 'error', text: error.message });
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setMessage({ type: 'success', text: 'Password updated successfully.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold text-slate-900">Settings</h2>
        <p className="text-xs text-slate-500">
          Manage your admin account credentials and portal information.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Account Info */}
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <ShieldCheck className="h-4 w-4 text-[#1c35d6]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Account Information
            </h3>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <span className="flex items-center gap-2 text-slate-500">
                <Mail className="h-4 w-4 text-slate-400" />
                Admin Email
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {user?.email || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <span className="flex items-center gap-2 text-slate-500">
                <MapPin className="h-4 w-4 text-slate-400" />
                Barangay
              </span>
              <span className="font-semibold text-slate-900 text-right">
                San Juan, Sulat, Eastern Samar
              </span>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <form
          onSubmit={handleUpdatePassword}
          className="rounded-md border border-slate-200 bg-white overflow-hidden"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <KeyRound className="h-4 w-4 text-[#1c35d6]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Change Password
            </h3>
          </div>

          <div className="p-5 space-y-4">
            {message.text && (
              <div
                className={`rounded-md border px-3.5 py-2.5 text-xs font-medium ${
                  message.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {message.text}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                New Password
              </label>
              <div className="flex items-center rounded-md border border-slate-300 bg-slate-50 px-3 focus-within:border-[#1c35d6] focus-within:bg-white transition">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full min-w-0 flex-1 bg-transparent py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none border-0"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="ml-2 shrink-0 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Confirm New Password
              </label>
              <div className="flex items-center rounded-md border border-slate-300 bg-slate-50 px-3 focus-within:border-[#1c35d6] focus-within:bg-white transition">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-w-0 flex-1 bg-transparent py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none border-0"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={
                    showConfirmPassword ? 'Hide password' : 'Show password'
                  }
                  className="ml-2 shrink-0 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#1c35d6] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#162bb0] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
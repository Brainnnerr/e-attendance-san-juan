import { useEffect, useState } from 'react';
import {
  Plus,
  QrCode,
  X,
  Pencil,
  Trash2,
  KeyRound,
  Search,
  Printer,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../../lib/supabase';
import sanJuanLogo from '../../assets/sj-logo-bg.png';

const CATEGORIES = [
  'Barangay Captain',
  'Brgy. Kagawad',
  'Brgy. Secretary',
  'Brgy. Treasurer',
  'SK Chairperson',
  'Brgy. Tanod',
  'Lupon Tagapamayapa',
  'BHW',
  'BNS',
  'Utility / Staff',
];

const EMPTY_FORM = {
  full_name: '',
  category: 'Brgy. Tanod',
};

const PAGE_SIZE = 10;

function chunkArray(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function getAvatarUrl(member) {
  return (
    member?.avatar_url ||
    member?.profile_photo_url ||
    member?.photo_url ||
    null
  );
}

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PlantillaTab() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [qrMember, setQrMember] = useState(null);
  const [photoMember, setPhotoMember] = useState(null);
  const [showPrintAll, setShowPrintAll] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [deletingMember, setDeletingMember] = useState(null);
  const [resetMember, setResetMember] = useState(null);
  const [credNotice, setCredNotice] = useState(null);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [form, setForm] = useState(EMPTY_FORM);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchMembers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('plantilla_members')
      .select('*')
      .order('plantilla_code', { ascending: true });

    if (error) {
      alert(error.message);
    } else {
      setMembers(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  // Reset to page 1 when search or category filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterCategory]);

  // Auto-dismiss notification after 5 seconds
  useEffect(() => {
    if (!credNotice) return;
    const timer = setTimeout(() => {
      setCredNotice(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [credNotice]);

  // Calls the PostgreSQL RPC function instead of an Edge Function
  const callAuthFunction = async ({
    action,
    memberId = null,
    memberData = null,
  }) => {
    const { data, error } = await supabase.rpc('admin_plantilla_auth', {
      p_action: action,
      p_member_id: memberId,
      p_full_name: memberData?.full_name ?? null,
      p_category: memberData?.category ?? null,
    });
    if (error) throw error;
    return data;
  };

  // Register Plantilla + Auto-create mobile login (default password = SJ-XXXX)
  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        category: form.category,
      };

      const res = await callAuthFunction({
        action: 'register_with_account',
        memberData: payload,
      });

      setCredNotice({
        code: res.member.plantilla_code,
        name: res.member.full_name,
        email: res.loginEmail,
        password: res.defaultPassword,
        warning: null,
      });

      setForm(EMPTY_FORM);
      setShowForm(false);
      await fetchMembers();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Save Edit Modal
  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editingMember) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('plantilla_members')
        .update({
          full_name: editingMember.full_name.trim(),
          category: editingMember.category,
          is_active: editingMember.is_active,
        })
        .eq('id', editingMember.id);

      if (error) throw error;
      setEditingMember(null);
      await fetchMembers();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Confirm Reset Password Modal
  const confirmResetPassword = async () => {
    if (!resetMember) return;
    setSaving(true);
    try {
      const action = resetMember.auth_user_id
        ? 'reset_password'
        : 'create_account';
      const res = await callAuthFunction({ action, memberId: resetMember.id });

      setCredNotice({
        code: resetMember.plantilla_code,
        name: resetMember.full_name,
        email: res.loginEmail,
        password: res.defaultPassword,
        warning: null,
      });
      setResetMember(null);
      await fetchMembers();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Confirm Delete Modal
  const confirmDelete = async () => {
    if (!deletingMember) return;
    setSaving(true);
    try {
      await callAuthFunction({
        action: 'delete_all',
        memberId: deletingMember.id,
      });
      setMembers((prev) => prev.filter((m) => m.id !== deletingMember.id));
      setDeletingMember(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleScanner = async (member) => {
    const nextVal = !member.can_scan;
    const { error } = await supabase
      .from('plantilla_members')
      .update({ can_scan: nextVal })
      .eq('id', member.id);

    if (!error) {
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, can_scan: nextVal } : m))
      );
    } else {
      alert(error.message);
    }
  };

  // All matching members (used by Print All QR so every page is included)
  const filteredMembers = members.filter((m) => {
    const matchesCat =
      filterCategory === 'ALL' || m.category === filterCategory;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (m.full_name || '').toLowerCase().includes(q) ||
      (m.plantilla_code || '').toLowerCase().includes(q) ||
      (m.category || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  // Pagination slice (for table display only)
  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedMembers = filteredMembers.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  // Print All QR ALWAYS uses filteredMembers (all pages), 4 per bond paper
  const qrPages = chunkArray(filteredMembers, 4);

  return (
    <div className="space-y-4">
      {/* Print Styles for Bond Paper (4 QR codes per page, 2x2) & Single QR */}
      <style>{`
        @page {
          size: letter portrait;
          margin: 0;
        }
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden;
          }
          #qr-print-area,
          #qr-print-area *,
          #single-qr-print-area,
          #single-qr-print-area * {
            visibility: visible;
          }
          #qr-print-area {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            overflow: visible !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          #single-qr-print-area {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            max-width: none !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            background: white !important;
            box-shadow: none !important;
            border: none !important;
          }
          .qr-page-sheet {
            page-break-after: always;
            break-after: page;
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 12mm !important;
            width: 100% !important;
            min-height: auto !important;
            overflow: visible !important;
          }
          .qr-page-sheet:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .no-print {
            display: none !important;
          }
        }
        @keyframes shrinkBar {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>

     {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Plantilla Management
          </h2>
          <p className="text-xs text-slate-500">
            Register personnel (auto Plantilla ID &amp; mobile login), manage accounts, and toggle QR scanner access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filteredMembers.length === 0}
            onClick={() => setShowPrintAll(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-slate-500" />
            Print All QR ({filteredMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1c35d6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162bb0] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Register Plantilla
          </button>
        </div>
      </div>
      
      {/* Auto-Dismissing Credentials Banner (5s) */}
      {credNotice && (
        <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start gap-3 p-4">
            <div className="mt-0.5 rounded-full bg-emerald-50 p-1.5 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="flex-1 space-y-1 text-xs">
              <p className="font-bold text-slate-900">
                Mobile Account Ready —{' '}
                <span className="uppercase">{credNotice.name}</span>{' '}
                <span className="font-mono font-semibold text-slate-500">
                  ({credNotice.code})
                </span>
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-600">
                <p>
                  Login ID:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {credNotice.email}
                  </span>
                </p>
                <p>
                  Default Password:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {credNotice.password}
                  </span>
                </p>
              </div>
              {credNotice.warning && (
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                  {credNotice.warning}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCredNotice(null)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              title="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="h-0.5 w-full bg-slate-100">
            <div
              className="h-full bg-emerald-500"
              style={{ animation: 'shrinkBar 5s linear forwards' }}
            />
          </div>
        </div>
      )}

      {/* Register Form (Name & Category only) */}
      {showForm && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3"
        >
          <input
            required
            placeholder="Full Name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1c35d6]"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1c35d6]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Plantilla'}
          </button>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            placeholder="Search by ID, name, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#1c35d6]"
          />
        </div>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#1c35d6]"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200/80 bg-white">
        {loading ? (
          <p className="p-6 text-xs text-slate-400">Loading plantilla...</p>
        ) : filteredMembers.length === 0 ? (
          <p className="p-6 text-xs text-slate-400">No plantilla found.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200/70 bg-[#f8fafc] text-[11px] font-bold uppercase tracking-[0.08em] text-[#94a3b8]">
                    <th className="w-16 px-6 py-4">Photo</th>
                    <th className="px-6 py-4">Full Name</th>
                    <th className="px-6 py-4">Plantilla ID</th>
                    <th className="px-6 py-4">Category</th>
                    <th className="px-6 py-4">Scanner</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedMembers.map((m) => {
                    const avatarUrl = getAvatarUrl(m);
                    return (
                      <tr
                        key={m.id}
                        className="transition-colors hover:bg-[#f8fafc]"
                      >
                        <td className="px-6 py-3">
                          <button
                            type="button"
                            onClick={() => setPhotoMember(m)}
                            title={
                              avatarUrl
                                ? `View ${m.full_name}'s photo`
                                : 'No profile photo'
                            }
                            className="group relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-[11px] font-bold text-slate-500 transition hover:border-[#1c35d6] hover:ring-2 hover:ring-[#1c35d6]/20 cursor-pointer"
                          >
                            {avatarUrl ? (
                              <img
                                src={avatarUrl}
                                alt={m.full_name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{getInitials(m.full_name)}</span>
                            )}
                          </button>
                        </td>
                        <td className="px-6 py-4 text-[13px] font-bold uppercase tracking-[0.01em] text-[#0f172a]">
                          {m.full_name}
                        </td>
                        <td className="px-6 py-4 font-mono text-[13px] text-[#64748b]">
                          {m.plantilla_code || '—'}
                        </td>
                        <td className="px-6 py-4 text-[13px] text-[#475569]">
                          {m.category}
                        </td>
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            onClick={() => toggleScanner(m)}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer ${
                              m.can_scan ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                            title={
                              m.can_scan ? 'Disable Scanner' : 'Enable Scanner'
                            }
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition ${
                                m.can_scan ? 'translate-x-4.5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQrMember(m)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="View QR"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              QR
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMember({ ...m })}
                              className="inline-flex items-center rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setResetMember(m)}
                              className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50/70 p-1.5 text-amber-700 hover:bg-amber-100 cursor-pointer"
                              title="Reset Mobile Password to Plantilla ID"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingMember(m)}
                              className="inline-flex items-center rounded-md border border-red-200 bg-red-50/70 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 bg-[#f8fafc] px-6 py-3">
              <p className="text-xs text-slate-500">
                Showing{' '}
                <span className="font-semibold text-slate-700">
                  {startIndex + 1}
                </span>
                –
                <span className="font-semibold text-slate-700">
                  {Math.min(startIndex + PAGE_SIZE, filteredMembers.length)}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-700">
                  {filteredMembers.length}
                </span>{' '}
                personnel
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>

                <span className="px-2 text-xs font-medium text-slate-600">
                  Page{' '}
                  <span className="font-bold text-slate-900">{safePage}</span> of{' '}
                  <span className="font-bold text-slate-900">{totalPages}</span>
                </span>

                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Profile Photo Preview Modal */}
      {photoMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPhotoMember(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold uppercase text-slate-900">
                  {photoMember.full_name}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  {photoMember.plantilla_code || '—'} • {photoMember.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoMember(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-slate-50 p-6">
              {getAvatarUrl(photoMember) ? (
                <img
                  src={getAvatarUrl(photoMember)}
                  alt={photoMember.full_name}
                  className="max-h-[360px] w-full rounded-md object-contain"
                />
              ) : (
                <div className="flex h-48 w-48 items-center justify-center rounded-full border border-slate-200 bg-white text-4xl font-bold text-slate-400">
                  {getInitials(photoMember.full_name)}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleEditSave}
            className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Edit {editingMember.plantilla_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              required
              placeholder="Full Name"
              value={editingMember.full_name}
              onChange={(e) =>
                setEditingMember({ ...editingMember, full_name: e.target.value })
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1c35d6]"
            />

            <select
              value={editingMember.category}
              onChange={(e) =>
                setEditingMember({ ...editingMember, category: e.target.value })
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1c35d6]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={!!editingMember.is_active}
                onChange={(e) =>
                  setEditingMember({
                    ...editingMember,
                    is_active: e.target.checked,
                  })
                }
              />
              Active Personnel
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#1c35d6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162bb0] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-red-50 p-2 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Plantilla Member
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Are you sure you want to delete{' '}
                  <span className="font-bold uppercase text-slate-900">
                    {deletingMember.full_name}
                  </span>{' '}
                  (
                  <span className="font-mono">
                    {deletingMember.plantilla_code}
                  </span>
                  )? This will remove their record and mobile login.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmDelete}
                className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Deleting...' : 'Delete Member'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Confirmation Modal */}
      {resetMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-amber-50 p-2 text-amber-600">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Reset Mobile Password
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Reset password for{' '}
                  <span className="font-bold uppercase text-slate-900">
                    {resetMember.full_name}
                  </span>{' '}
                  back to their Plantilla ID{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {resetMember.plantilla_code}
                  </span>
                  ?
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetMember(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmResetPassword}
                className="rounded-md bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Resetting...' : 'Reset Password'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single QR Preview Modal (centered on screen & print) */}
      {qrMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            id="single-qr-print-area"
            className="mx-auto w-full max-w-xs rounded-lg bg-white p-6 text-center shadow-2xl"
          >
            <div className="flex w-full flex-col items-center justify-center">
              <div className="flex w-full justify-end no-print">
                <button
                  type="button"
                  onClick={() => setQrMember(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-2 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                Barangay San Juan
              </p>
              <div className="mx-auto my-2 flex items-center justify-center rounded-md border border-slate-200 bg-white p-3">
                <QRCodeSVG
                  value={qrMember.qr_token}
                  size={190}
                  level="H"
                  imageSettings={{
                    src: sanJuanLogo,
                    height: 44,
                    width: 44,
                    excavate: true,
                  }}
                />
              </div>
              <p className="mt-2 text-center font-mono text-xs font-bold text-[#64748b]">
                {qrMember.plantilla_code}
              </p>
              <p className="text-center text-sm font-bold uppercase text-[#0f172a]">
                {qrMember.full_name}
              </p>
              <p className="text-center text-xs text-[#475569]">
                {qrMember.category}
              </p>
              <button
                type="button"
                onClick={() => window.print()}
                className="mt-5 w-full rounded-md bg-[#1c35d6] py-2 text-xs font-semibold text-white hover:bg-[#162bb0] cursor-pointer no-print"
              >
                Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print All QR Preview Modal (Bond Paper - 4 QR Codes per Page, ALL filteredMembers) */}
      {showPrintAll && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm">
          <div className="no-print flex items-center justify-between border-b border-slate-700 bg-slate-900 px-6 py-3 text-white">
            <div>
              <h3 className="text-sm font-bold">
                QR Sheet Preview ({filteredMembers.length} personnel •{' '}
                {qrPages.length} {qrPages.length === 1 ? 'page' : 'pages'})
              </h3>
              <p className="text-[11px] text-slate-300">
                Formatted for bond paper (4 QR cards per page). In the print dialog, choose &ldquo;Save as PDF&rdquo; and uncheck &ldquo;Headers and footers&rdquo;.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-md bg-[#1c35d6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162bb0] cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Print / Save as PDF
              </button>
              <button
                type="button"
                onClick={() => setShowPrintAll(false)}
                className="rounded-md border border-slate-600 p-2 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                title="Close Preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            id="qr-print-area"
            className="flex-1 overflow-y-auto bg-slate-200 p-6 space-y-6"
          >
            {qrPages.map((pageMembers, pageIdx) => (
              <div
                key={pageIdx}
                className="qr-page-sheet mx-auto w-full max-w-[816px] rounded-sm border border-slate-300 bg-white p-8 shadow-lg"
                style={{ minHeight: '1056px' }}
              >
                <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Barangay San Juan — E-Attendance QR IDs
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Sulat, Eastern Samar
                    </p>
                  </div>
                  <p className="font-mono text-[11px] text-slate-400">
                    Page {pageIdx + 1} of {qrPages.length}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  {pageMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 p-6 text-center"
                      style={{ minHeight: '420px' }}
                    >
                      <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        Barangay San Juan
                      </p>
                      <div className="rounded-md border border-slate-200 bg-white p-3">
                        <QRCodeSVG
                          value={m.qr_token}
                          size={180}
                          level="H"
                          imageSettings={{
                            src: sanJuanLogo,
                            height: 42,
                            width: 42,
                            excavate: true,
                          }}
                        />
                      </div>
                      <p className="mt-4 font-mono text-sm font-bold text-slate-600">
                        {m.plantilla_code || '—'}
                      </p>
                      <p className="mt-1 text-base font-bold uppercase tracking-tight text-slate-900">
                        {m.full_name}
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {m.category}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
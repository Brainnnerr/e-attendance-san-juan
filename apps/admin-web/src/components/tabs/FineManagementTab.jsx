import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Wallet,
  X,
  AlertCircle,
  Banknote,
  CalendarDays,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

const PAGE_SIZE = 10;

function getLocalDateKey(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function FineManagementTab() {
  const [fines, setFines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'unpaid' | 'paid'
  const [page, setPage] = useState(1);
  const [expandedCode, setExpandedCode] = useState(null);

  // Modal state: { type: 'single' | 'bulk', fine?, member? }
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchFines = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('fines')
      .select('*, plantilla_members(id, plantilla_code, full_name, category)')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[FINES FETCH ERROR]', error.message);
    }
    setFines(data || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchFines();
  }, []);

  const isFinePaid = (f) => Boolean(f.is_paid) || f.status === 'paid';

  // Daily collections (ONLY records days that actually have paid fines)
  const dailyCollections = useMemo(() => {
    const map = new Map();

    for (const f of fines) {
      if (!isFinePaid(f) || !f.paid_at) continue;
      const dateKey = getLocalDateKey(f.paid_at);
      if (!dateKey) continue;

      const amt = Number(f.amount || 0);
      if (amt <= 0) continue;

      if (!map.has(dateKey)) {
        map.set(dateKey, { dateKey, total: 0, count: 0 });
      }
      const entry = map.get(dateKey);
      entry.total += amt;
      entry.count += 1;
    }

    return Array.from(map.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [fines]);

  const todayKey = getLocalDateKey(new Date().toISOString());
  const collectedToday = useMemo(() => {
    const entry = dailyCollections.find((d) => d.dateKey === todayKey);
    return entry ? entry.total : 0;
  }, [dailyCollections, todayKey]);

  // Group fines per plantilla member and compute totals
  const groupedMembers = useMemo(() => {
    const map = new Map();

    for (const f of fines) {
      const code = (
        f.plantilla_code ||
        f.plantilla_members?.plantilla_code ||
        'UNKNOWN'
      )
        .toString()
        .toUpperCase();

      if (!map.has(code)) {
        map.set(code, {
          plantilla_code: code,
          plantilla_id: f.plantilla_id || f.plantilla_members?.id || null,
          full_name: f.plantilla_members?.full_name || 'Unknown',
          category: f.plantilla_members?.category || '',
          total_amount: 0,
          unpaid_total: 0,
          paid_total: 0,
          unpaid_count: 0,
          items: [],
        });
      }

      const entry = map.get(code);
      const amt = Number(f.amount || 0);
      const paid = isFinePaid(f);

      entry.total_amount += amt;
      if (paid) {
        entry.paid_total += amt;
      } else {
        entry.unpaid_total += amt;
        entry.unpaid_count += 1;
      }
      entry.items.push(f);
    }

    return Array.from(map.values()).sort((a, b) => b.unpaid_total - a.unpaid_total);
  }, [fines]);

  // Apply search + status filter
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();

    return groupedMembers.filter((m) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'unpaid' && m.unpaid_total > 0) ||
        (statusFilter === 'paid' && m.unpaid_total === 0);

      if (!matchesStatus) return false;
      if (!q) return true;

      const matchesHeader =
        m.plantilla_code.toLowerCase().includes(q) ||
        m.full_name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q);

      const matchesReason = m.items.some((i) =>
        (i.reason || '').toLowerCase().includes(q)
      );

      return matchesHeader || matchesReason;
    });
  }, [groupedMembers, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedMembers = filteredMembers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const overallUnpaid = useMemo(
    () => groupedMembers.reduce((sum, m) => sum + m.unpaid_total, 0),
    [groupedMembers]
  );

  const handleConfirmPay = async () => {
    if (!confirmTarget) return;
    setSubmitting(true);
    const now = new Date().toISOString();

    if (confirmTarget.type === 'single') {
      const fineId = confirmTarget.fine.id;
      const { error } = await supabase
        .from('fines')
        .update({ is_paid: true, status: 'paid', paid_at: now })
        .eq('id', fineId);

      if (!error) {
        setFines((prev) =>
          prev.map((f) =>
            f.id === fineId
              ? { ...f, is_paid: true, status: 'paid', paid_at: now }
              : f
          )
        );
        setConfirmTarget(null);
      } else {
        alert(error.message);
      }
    } else if (confirmTarget.type === 'bulk') {
      const unpaidIds = confirmTarget.member.items
        .filter((f) => !isFinePaid(f))
        .map((f) => f.id);

      if (unpaidIds.length > 0) {
        const { error } = await supabase
          .from('fines')
          .update({ is_paid: true, status: 'paid', paid_at: now })
          .in('id', unpaidIds);

        if (!error) {
          setFines((prev) =>
            prev.map((f) =>
              unpaidIds.includes(f.id)
                ? { ...f, is_paid: true, status: 'paid', paid_at: now }
                : f
            )
          );
          setConfirmTarget(null);
        } else {
          alert(error.message);
        }
      }
    }

    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      {/* Header + Summary Cards */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Fine Management</h2>
          <p className="text-xs text-slate-500">
            Track total fines per plantilla member and mark unpaid penalties as settled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/70 px-3.5 py-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-emerald-600/10 text-emerald-700">
              <Banknote className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                Collected Today
              </p>
              <p className="text-sm font-bold text-emerald-900">
                ₱{collectedToday.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3.5 py-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-[#1c35d6]/10 text-[#1c35d6]">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Total Unpaid
              </p>
              <p className="text-sm font-bold text-slate-900">
                ₱{overallUnpaid.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Daily Collections Log (saved via fines.paid_at, only shows days with collections) */}
      <div className="rounded-md border border-slate-200 bg-white p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Daily Collections
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Stored in database for Reports
          </span>
        </div>
        {dailyCollections.length === 0 ? (
          <p className="text-xs text-slate-400">
            No collections recorded yet. Only days with paid fines appear here.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {dailyCollections.map((d) => (
              <div
                key={d.dateKey}
                className="flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
              >
                <span className="font-semibold text-slate-700">
                  {d.dateKey === todayKey ? 'Today' : formatDisplayDate(d.dateKey)}
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-bold text-emerald-700">
                  ₱{d.total.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-slate-400">
                  ({d.count} {d.count === 1 ? 'payment' : 'payments'})
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Search + Filter Bar */}
      <div className="rounded-md border border-slate-200 bg-white p-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search Plantilla ID, name, category, or reason..."
            className="w-full rounded border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="all">All Status</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
          </select>

          <span className="text-xs text-slate-500 whitespace-nowrap">
            {filteredMembers.length} {filteredMembers.length === 1 ? 'record' : 'records'}
          </span>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-6 text-center text-xs text-slate-500">Loading fines...</p>
        ) : paginatedMembers.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No matching fine records found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Plantilla ID</th>
                  <th className="px-4 py-2.5">Personnel</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Total Fines</th>
                  <th className="px-4 py-2.5">Unpaid Balance</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedMembers.map((m) => {
                  const isExpanded = expandedCode === m.plantilla_code;
                  const allSettled = m.unpaid_total === 0;

                  return (
                    <>
                      <tr
                        key={m.plantilla_code}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">
                          {m.plantilla_code}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {m.full_name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {m.category || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          ₱{m.total_amount.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-900">
                          ₱{m.unpaid_total.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${
                              allSettled
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {allSettled ? 'Paid' : `Unpaid (${m.unpaid_count})`}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!allSettled && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({ type: 'bulk', member: m })
                                }
                                className="inline-flex items-center gap-1 rounded bg-[#1c35d6] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#172bb0] cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Mark All Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCode(isExpanded ? null : m.plantilla_code)
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              {isExpanded ? (
                                <>
                                  Hide <ChevronUp className="h-3.5 w-3.5" />
                                </>
                              ) : (
                                <>
                                  Details <ChevronDown className="h-3.5 w-3.5" />
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Individual Fines Breakdown */}
                      {isExpanded && (
                        <tr
                          key={`${m.plantilla_code}-details`}
                          className="bg-slate-50/70"
                        >
                          <td colSpan={7} className="px-5 py-3">
                            <div className="rounded border border-slate-200 bg-white overflow-hidden">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-100 text-slate-500 uppercase tracking-wider">
                                  <tr>
                                    <th className="px-4 py-2">Reason</th>
                                    <th className="px-4 py-2">Amount</th>
                                    <th className="px-4 py-2">Status</th>
                                    <th className="px-4 py-2 text-right">Action</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {m.items.map((f) => {
                                    const paid = isFinePaid(f);
                                    return (
                                      <tr key={f.id}>
                                        <td className="px-4 py-2 text-slate-700">
                                          {f.reason || 'Attendance Fine'}
                                        </td>
                                        <td className="px-4 py-2 font-semibold text-slate-900">
                                          ₱{Number(f.amount || 0).toFixed(2)}
                                        </td>
                                        <td className="px-4 py-2">
                                          <span
                                            className={`rounded px-2 py-0.5 font-semibold ${
                                              paid
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-red-50 text-red-700 border border-red-200'
                                            }`}
                                          >
                                            {paid ? 'Paid' : 'Unpaid'}
                                          </span>
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                          {!paid ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setConfirmTarget({
                                                  type: 'single',
                                                  fine: f,
                                                  member: m,
                                                })
                                              }
                                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                            >
                                              <CheckCircle2 className="h-3 w-3" />
                                              Mark Paid
                                            </button>
                                          ) : (
                                            <span className="text-slate-400">
                                              Settled
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
          <span>
            Page <strong className="text-slate-700">{currentPage}</strong> of{' '}
            <strong className="text-slate-700">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-200 bg-white px-3 py-1 font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-slate-200 bg-white px-3 py-1 font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-md border border-slate-200 bg-white shadow-lg overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                Confirm Payment
              </h3>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-2.5 text-xs text-slate-600">
              <p>
                Want to mark{' '}
                <strong className="text-slate-900">
                  {confirmTarget.type === 'bulk'
                    ? `all ${confirmTarget.member.unpaid_count} unpaid fine(s)`
                    : 'this fine'}
                </strong>{' '}
                for{' '}
                <strong className="text-slate-900">
                  {confirmTarget.member.full_name}
                </strong>{' '}
                as <strong className="text-emerald-700">Paid</strong>?
              </p>

              <p className="text-sm font-bold text-emerald-700">
                ₱
                {(confirmTarget.type === 'bulk'
                  ? confirmTarget.member.unpaid_total
                  : Number(confirmTarget.fine.amount || 0)
                ).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmTarget(null)}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmPay}
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Updating...' : 'Mark Paid'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
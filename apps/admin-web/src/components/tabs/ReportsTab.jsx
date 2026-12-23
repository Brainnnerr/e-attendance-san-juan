import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  FileText,
  Users,
  Banknote,
  Wallet,
  CalendarDays,
  Search,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import sanJuanLogo from '../../assets/sj-logo-bg.png';

const REPORT_TYPES = [
  {
    id: 'collections',
    label: 'Daily Collections',
    icon: Banknote,
    desc: 'Daily totals of settled fines based on payment date.',
  },
  {
    id: 'financial',
    label: 'Financial Report',
    icon: Wallet,
    desc: 'Fines breakdown per plantilla member (paid vs. unpaid).',
  },
  {
    id: 'plantilla',
    label: 'Plantilla List',
    icon: Users,
    desc: 'Complete directory of registered barangay personnel.',
  },
  {
    id: 'attendance',
    label: 'Attendance Logs',
    icon: CalendarDays,
    desc: 'Recorded Time In / Time Out logs for activities.',
  },
];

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

function getManilaDateKey(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }); // YYYY-MM-DD
}

function formatDisplayDate(dateKey) {
  if (!dateKey) return '—';
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatIsoTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export default function ReportsTab() {
  const [activeReport, setActiveReport] = useState('collections');
  const [loading, setLoading] = useState(true);

  // Universal filters (shared across all report types)
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedEventFilter, setSelectedEventFilter] = useState('ALL');

  // Raw data
  const [members, setMembers] = useState([]);
  const [fines, setFines] = useState([]);
  const [logs, setLogs] = useState([]);

  const fetchAll = async () => {
    setLoading(true);
    const [membersRes, finesRes, logsRes] = await Promise.all([
      supabase
        .from('plantilla_members')
        .select('*')
        .order('plantilla_code', { ascending: true }),
      supabase
        .from('fines')
        .select('*, plantilla_members(id, plantilla_code, full_name, category)')
        .order('created_at', { ascending: false }),
      supabase
        .from('attendance_logs')
        .select(
          'id, event_id, plantilla_code, time_in, time_out, scanned_by, created_at, events(title, event_date), plantilla_members(full_name, category)'
        )
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    if (membersRes.error) console.error('[MEMBERS]', membersRes.error.message);
    if (finesRes.error) console.error('[FINES]', finesRes.error.message);
    if (logsRes.error) console.error('[LOGS]', logsRes.error.message);

    setMembers(membersRes.data || []);
    setFines(finesRes.data || []);
    setLogs(logsRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const isFinePaid = (f) => Boolean(f.is_paid) || f.status === 'paid';

  // Unique activities for Attendance Logs filter
  const activityOptions = useMemo(() => {
    const map = new Map();
    for (const l of logs) {
      if (l.event_id && l.events?.title && !map.has(String(l.event_id))) {
        map.set(String(l.event_id), l.events.title);
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [logs]);

  // 1. Daily Collections data (filtered by universal category & search)
  const dailyCollections = useMemo(() => {
    const map = new Map();
    const q = search.trim().toLowerCase();

    for (const f of fines) {
      if (!isFinePaid(f) || !f.paid_at) continue;

      const memberCat = f.plantilla_members?.category || '';
      if (categoryFilter !== 'ALL' && memberCat !== categoryFilter) continue;

      const dateKey = getManilaDateKey(f.paid_at);
      if (!dateKey) continue;

      const amt = Number(f.amount || 0);
      if (amt <= 0) continue;

      if (q) {
        const matchesDate =
          dateKey.includes(q) ||
          formatDisplayDate(dateKey).toLowerCase().includes(q);
        const matchesMember =
          (f.plantilla_members?.full_name || '').toLowerCase().includes(q) ||
          (f.plantilla_code || '').toLowerCase().includes(q);
        if (!matchesDate && !matchesMember) continue;
      }

      if (!map.has(dateKey)) {
        map.set(dateKey, { dateKey, count: 0, total: 0 });
      }
      const entry = map.get(dateKey);
      entry.count += 1;
      entry.total += amt;
    }

    return Array.from(map.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [fines, categoryFilter, search]);

  const totalCollected = useMemo(
    () => dailyCollections.reduce((sum, d) => sum + d.total, 0),
    [dailyCollections]
  );

  // 2. Financial Summary per member (filtered by category, status, search)
  const financialRows = useMemo(() => {
    const map = new Map();

    for (const f of fines) {
      const memberCat = f.plantilla_members?.category || '—';
      if (categoryFilter !== 'ALL' && memberCat !== categoryFilter) continue;

      const code = String(
        f.plantilla_code || f.plantilla_members?.plantilla_code || 'UNKNOWN'
      ).toUpperCase();

      if (!map.has(code)) {
        map.set(code, {
          plantilla_code: code,
          full_name: f.plantilla_members?.full_name || 'Unknown',
          category: memberCat,
          total: 0,
          paid: 0,
          unpaid: 0,
          count: 0,
        });
      }
      const entry = map.get(code);
      const amt = Number(f.amount || 0);
      entry.total += amt;
      entry.count += 1;
      if (isFinePaid(f)) {
        entry.paid += amt;
      } else {
        entry.unpaid += amt;
      }
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter((m) => {
        if (statusFilter === 'SETTLED' && m.unpaid > 0) return false;
        if (statusFilter === 'UNPAID' && m.unpaid === 0) return false;

        if (!q) return true;
        return (
          m.plantilla_code.toLowerCase().includes(q) ||
          m.full_name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) => b.unpaid - a.unpaid || a.full_name.localeCompare(b.full_name)
      );
  }, [fines, categoryFilter, statusFilter, search]);

  const financialTotals = useMemo(
    () =>
      financialRows.reduce(
        (acc, r) => {
          acc.total += r.total;
          acc.paid += r.paid;
          acc.unpaid += r.unpaid;
          return acc;
        },
        { total: 0, paid: 0, unpaid: 0 }
      ),
    [financialRows]
  );

  // 3. Plantilla List (filtered by category, status, search)
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (categoryFilter !== 'ALL' && m.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === 'ACTIVE' && m.is_active === false) return false;
      if (statusFilter === 'INACTIVE' && m.is_active !== false) return false;

      if (!q) return true;
      return (
        (m.full_name || '').toLowerCase().includes(q) ||
        (m.plantilla_code || '').toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q)
      );
    });
  }, [members, categoryFilter, statusFilter, search]);

  // 4. Attendance Logs (filtered by category, activity, search)
  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const memberCat = l.plantilla_members?.category || '';
      if (categoryFilter !== 'ALL' && memberCat !== categoryFilter) {
        return false;
      }
      if (
        selectedEventFilter !== 'ALL' &&
        String(l.event_id) !== String(selectedEventFilter)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        (l.plantilla_members?.full_name || '').toLowerCase().includes(q) ||
        (l.plantilla_code || '').toLowerCase().includes(q) ||
        (l.events?.title || '').toLowerCase().includes(q) ||
        (l.scanned_by || '').toLowerCase().includes(q)
      );
    });
  }, [logs, categoryFilter, selectedEventFilter, search]);

  const currentMeta =
    REPORT_TYPES.find((r) => r.id === activeReport) || REPORT_TYPES[0];

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    selectedEventFilter !== 'ALL';

  const handleClearFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setSelectedEventFilter('ALL');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Print Styles */}
      <style>{`
        @page {
          size: letter portrait;
          margin: 12mm;
        }
        @media print {
          html, body {
            background: white !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden;
          }
          #report-print-area,
          #report-print-area * {
            visibility: visible;
          }
          #report-print-area {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Reports</h2>
          <p className="text-xs text-slate-500">
            Preview and download printable PDF reports for Barangay San Juan records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-md bg-[#1c35d6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162bb0] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / Download PDF
          </button>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {REPORT_TYPES.map((rt) => {
          const Icon = rt.icon;
          const active = activeReport === rt.id;
          return (
            <button
              key={rt.id}
              type="button"
              onClick={() => {
                setActiveReport(rt.id);
                setStatusFilter('ALL');
              }}
              className={`flex flex-col items-start rounded-md border p-3 text-left transition cursor-pointer ${
                active
                  ? 'border-[#1c35d6] bg-blue-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon
                  className={`h-4 w-4 ${
                    active ? 'text-[#1c35d6]' : 'text-slate-400'
                  }`}
                />
                <span
                  className={`text-xs font-bold ${
                    active ? 'text-[#1c35d6]' : 'text-slate-800'
                  }`}
                >
                  {rt.label}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{rt.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Universal Filter Bar (applies to all reports) */}
      <div className="no-print flex flex-wrap items-center gap-2.5 rounded-md border border-slate-200 bg-white p-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${currentMeta.label.toLowerCase()}...`}
            className="w-full rounded border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        {activeReport === 'financial' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Status</option>
            <option value="UNPAID">Unpaid</option>
            <option value="SETTLED">Settled</option>
          </select>
        )}

        {activeReport === 'plantilla' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        )}

        {activeReport === 'attendance' && (
          <select
            value={selectedEventFilter}
            onChange={(e) => setSelectedEventFilter(e.target.value)}
            className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Activities</option>
            {activityOptions.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="px-2 text-[11px] font-semibold text-[#1c35d6] hover:underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {/* Printable Preview Sheet */}
      <div
        id="report-print-area"
        className="rounded-md border border-slate-200 bg-white p-6"
      >
        {/* Report Letterhead */}
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <img
              src={sanJuanLogo}
              alt="Barangay San Juan"
              className="h-12 w-12 object-contain"
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                Republic of the Philippines • Municipality of Sulat
              </p>
              <h3 className="text-base font-bold uppercase tracking-tight text-slate-900">
                Barangay San Juan — {currentMeta.label}
              </h3>
              <p className="text-[11px] text-slate-500">
                Eastern Samar
                {categoryFilter !== 'ALL' ? ` • Category: ${categoryFilter}` : ''}
              </p>
            </div>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            <p className="font-semibold text-slate-700">Generated</p>
            <p>
              {new Date().toLocaleDateString('en-PH', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Loading report data...
          </div>
        ) : (
          <>
            {/* 1. DAILY COLLECTIONS */}
            {activeReport === 'collections' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Collection Days
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {dailyCollections.length}
                    </p>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Total Payments
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {dailyCollections.reduce((s, d) => s + d.count, 0)}
                    </p>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50/70 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Total Collected
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-900">
                      ₱{totalCollected.toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                </div>

                {dailyCollections.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No collections recorded for the selected filters.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5 text-center">No. of Payments</th>
                        <th className="px-4 py-2.5 text-right">Amount Collected</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyCollections.map((d) => (
                        <tr key={d.dateKey}>
                          <td className="px-4 py-2.5 font-semibold text-slate-800">
                            {formatDisplayDate(d.dateKey)}
                          </td>
                          <td className="px-4 py-2.5 text-center text-slate-600">
                            {d.count}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            ₱{d.total.toLocaleString('en-PH', {
                              minimumFractionDigits: 2,
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                      <tr>
                        <td className="px-4 py-2.5">Grand Total</td>
                        <td className="px-4 py-2.5 text-center">
                          {dailyCollections.reduce((s, d) => s + d.count, 0)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-emerald-800">
                          ₱{totalCollected.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                )}
              </div>
            )}

            {/* 2. FINANCIAL REPORT */}
            {activeReport === 'financial' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Total Fines Issued
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      ₱{financialTotals.total.toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50/70 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Total Paid
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-900">
                      ₱{financialTotals.paid.toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div className="rounded border border-red-200 bg-red-50/70 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-red-700">
                      Total Unpaid
                    </p>
                    <p className="mt-1 text-lg font-bold text-red-900">
                      ₱{financialTotals.unpaid.toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                </div>

                {financialRows.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No fine records found.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Plantilla ID</th>
                        <th className="px-4 py-2.5">Full Name</th>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                        <th className="px-4 py-2.5 text-right">Paid</th>
                        <th className="px-4 py-2.5 text-right">Unpaid</th>
                        <th className="px-4 py-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {financialRows.map((r) => (
                        <tr key={r.plantilla_code}>
                          <td className="px-4 py-2 font-mono font-semibold text-slate-600">
                            {r.plantilla_code}
                          </td>
                          <td className="px-4 py-2 font-bold uppercase text-slate-900">
                            {r.full_name}
                          </td>
                          <td className="px-4 py-2 text-slate-600">{r.category}</td>
                          <td className="px-4 py-2 text-right font-semibold text-slate-800">
                            ₱{r.total.toFixed(2)}
                          </td>
                          <td className="px-4 py-2 text-right text-emerald-700 font-semibold">
                            ₱{r.paid.toFixed(2)}
                          </td>
                          <td className="px-4 py-2 text-right text-red-700 font-bold">
                            ₱{r.unpaid.toFixed(2)}
                          </td>
                          <td className="px-4 py-2 text-center">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                r.unpaid === 0
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {r.unpaid === 0 ? 'Settled' : 'Unpaid'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* 3. PLANTILLA LIST (Scanner column removed) */}
            {activeReport === 'plantilla' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Total Personnel:{' '}
                  <strong className="text-slate-900">{filteredMembers.length}</strong>
                </p>
                {filteredMembers.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No plantilla members found.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 w-10">#</th>
                        <th className="px-4 py-2.5">Plantilla ID</th>
                        <th className="px-4 py-2.5">Full Name</th>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMembers.map((m, idx) => (
                        <tr key={m.id}>
                          <td className="px-4 py-2 text-slate-400">{idx + 1}</td>
                          <td className="px-4 py-2 font-mono font-semibold text-slate-600">
                            {m.plantilla_code || '—'}
                          </td>
                          <td className="px-4 py-2 font-bold uppercase text-slate-900">
                            {m.full_name}
                          </td>
                          <td className="px-4 py-2 text-slate-600">{m.category}</td>
                          <td className="px-4 py-2 text-center">
                            {m.is_active === false ? 'Inactive' : 'Active'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* 4. ATTENDANCE LOGS */}
            {activeReport === 'attendance' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Showing{' '}
                  <strong className="text-slate-900">{filteredLogs.length}</strong>{' '}
                  log(s)
                </p>
                {filteredLogs.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No attendance logs found.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Activity</th>
                        <th className="px-4 py-2.5">Plantilla ID</th>
                        <th className="px-4 py-2.5">Personnel</th>
                        <th className="px-4 py-2.5">Time In</th>
                        <th className="px-4 py-2.5">Time Out</th>
                        <th className="px-4 py-2.5">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2 font-semibold text-slate-800">
                            {l.events?.title || '—'}
                            {l.events?.event_date ? (
                              <span className="block text-[10px] font-normal text-slate-400">
                                {l.events.event_date}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-2 font-mono text-slate-600">
                            {l.plantilla_code || '—'}
                          </td>
                          <td className="px-4 py-2 font-bold uppercase text-slate-900">
                            {l.plantilla_members?.full_name || 'Unknown'}
                          </td>
                          <td className="px-4 py-2 text-emerald-700 font-medium">
                            {formatIsoTime(l.time_in)}
                          </td>
                          <td className="px-4 py-2 text-slate-700 font-medium">
                            {formatIsoTime(l.time_out)}
                          </td>
                          <td className="px-4 py-2 text-slate-500 font-mono text-[11px]">
                            {l.scanned_by || 'SCANNER'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </>
        )}

        {/* Signature Footer for Printed PDF */}
        <div className="mt-10 grid grid-cols-2 gap-12 pt-6 text-xs text-slate-700">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Prepared by:
            </p>
            <div className="mt-8 border-b border-slate-400 w-56" />
            <p className="mt-1 font-semibold">Barangay Secretary</p>
          </div>
          <div className="text-right flex flex-col items-end">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Noted by:
            </p>
            <div className="mt-8 border-b border-slate-400 w-56" />
            <p className="mt-1 font-semibold">Punong Barangay</p>
          </div>
        </div>
      </div>

      {/* Hint */}
      <p className="no-print flex items-center gap-1.5 text-[11px] text-slate-400">
        <FileText className="h-3.5 w-3.5" />
        Tip: Click <strong className="text-slate-600">Print / Download PDF</strong>, choose <strong className="text-slate-600">Save as PDF</strong>, and uncheck &ldquo;Headers and footers&rdquo; for a clean copy.
      </p>
    </div>
  );
}
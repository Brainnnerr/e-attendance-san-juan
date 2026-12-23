import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  CalendarDays,
  Receipt,
  Banknote,
  RefreshCw,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

const formatDateShort = (dateStr) => {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function OverviewTab() {
  const [members, setMembers] = useState([]);
  const [events, setEvents] = useState([]);
  const [fines, setFines] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchOverview = async () => {
    setLoading(true);
    const [plantillaRes, eventsRes, finesRes] = await Promise.all([
      supabase
        .from('plantilla_members')
        .select('id, plantilla_code, full_name, category, can_scan, is_active'),
      supabase
        .from('events')
        .select('id, title, event_date, is_closed, expires_at, fine_amount')
        .order('created_at', { ascending: false }),
      supabase.from('fines').select('id, amount, status, is_paid, paid_at'),
    ]);

    if (plantillaRes.error) console.error('[PLANTILLA]', plantillaRes.error.message);
    if (eventsRes.error) console.error('[EVENTS]', eventsRes.error.message);
    if (finesRes.error) console.error('[FINES]', finesRes.error.message);

    setMembers(plantillaRes.data || []);
    setEvents(eventsRes.data || []);
    setFines(finesRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const stats = useMemo(() => {
    const activeMembers = members.filter((m) => m.is_active !== false);
    const scannerEnabled = members.filter((m) => m.can_scan).length;
    const openEvents = events.filter((ev) => !ev.is_closed).length;

    let collected = 0;
    let unpaid = 0;
    for (const f of fines) {
      const amt = Number(f.amount || 0);
      const paid = Boolean(f.is_paid) || f.status === 'paid';
      if (paid) collected += amt;
      else unpaid += amt;
    }

    return {
      totalPlantilla: members.length,
      activeMembers: activeMembers.length,
      scannerEnabled,
      totalEvents: events.length,
      openEvents,
      collected,
      unpaid,
    };
  }, [members, events, fines]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map();
    for (const m of members) {
      const cat = m.category || 'Uncategorized';
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [members]);

  const cards = [
    {
      label: 'Total Plantilla',
      value: stats.totalPlantilla,
      sub: `${stats.activeMembers} active • ${stats.scannerEnabled} scanner enabled`,
      icon: Users,
      accent: 'text-[#1c35d6] bg-blue-50 border-blue-100',
    },
    {
      label: 'Activities',
      value: stats.totalEvents,
      sub: `${stats.openEvents} open • ${stats.totalEvents - stats.openEvents} closed`,
      icon: CalendarDays,
      accent: 'text-slate-700 bg-slate-100 border-slate-200',
    },
    {
      label: 'Collected Fines',
      value: `₱${stats.collected.toLocaleString('en-PH', {
        minimumFractionDigits: 2,
      })}`,
      sub: 'Total settled payments',
      icon: Banknote,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Unpaid Fines',
      value: `₱${stats.unpaid.toLocaleString('en-PH', {
        minimumFractionDigits: 2,
      })}`,
      sub: 'Outstanding balance',
      icon: Receipt,
      accent: 'text-red-700 bg-red-50 border-red-200',
    },
  ];

  const recentEvents = events.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Overview</h2>
          <p className="text-xs text-slate-500">
            Quick summary of Barangay San Juan personnel, activities, and fines.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchOverview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {cards.map(({ label, value, sub, icon: Icon, accent }) => (
          <div
            key={label}
            className="rounded-lg border border-slate-200 bg-white p-4 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {label}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 truncate">
                {loading ? '—' : value}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 truncate">{sub}</p>
            </div>
            <div className={`shrink-0 rounded-md border p-2.5 ${accent}`}>
              <Icon className="h-4 w-4" />
            </div>
          </div>
        ))}
      </div>

      {/* Middle Row: Category Breakdown + Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Personnel by Category */}
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Personnel by Category
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              {stats.totalPlantilla} total
            </span>
          </div>
          <div className="p-4">
            {loading ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Loading breakdown...
              </p>
            ) : categoryBreakdown.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No plantilla records yet.
              </p>
            ) : (
              <div className="space-y-3">
                {categoryBreakdown.map(({ category, count }) => {
                  const pct =
                    stats.totalPlantilla > 0
                      ? Math.round((count / stats.totalPlantilla) * 100)
                      : 0;
                  return (
                    <div key={category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {category}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                        <div
                          className="h-full bg-[#1c35d6]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Recent Activities
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              {stats.openEvents} open
            </span>
          </div>
          {loading ? (
            <p className="p-6 text-center text-xs text-slate-400">
              Loading activities...
            </p>
          ) : recentEvents.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              No activities created yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentEvents.map((ev) => {
                const isClosed = Boolean(ev.is_closed);
                const isExpired =
                  !isClosed && new Date(ev.expires_at) < new Date();
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {ev.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDateShort(ev.event_date)} • Fine: ₱
                        {Number(ev.fine_amount || 0).toFixed(2)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isClosed
                          ? 'bg-slate-100 text-slate-600'
                          : isExpired
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {isClosed ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {isClosed ? 'Closed' : isExpired ? 'Expired' : 'Active'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Users,
  Download,
  User,
  Calendar,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

const formatIsoTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const isMemberIncludedInEvent = (member, event) => {
  if (!member || !event) return false;
  const targets = event.target_categories;
  if (!Array.isArray(targets) || targets.length === 0) return true;
  const normalizedTargets = targets.map((t) => String(t).trim().toLowerCase());
  const cat = String(member.category || '').trim().toLowerCase();
  return normalizedTargets.includes('all') || normalizedTargets.includes(cat);
};

// Paginates Supabase queries past the default 1,000-row limit
const fetchAllRows = async (buildQuery, pageSize = 1000) => {
  let all = [];
  let from = 0;

  while (true) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
};

export default function AttendanceMonitorTab() {
  const [events, setEvents] = useState([]);
  const [members, setMembers] = useState([]);
  const [logs, setLogs] = useState([]); // logs for selected event OR selected member

  const [viewMode, setViewMode] = useState('EVENT'); // 'EVENT' | 'MEMBER'
  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const fetchBaseData = async () => {
    setLoading(true);
    try {
      const [evList, rawMembers] = await Promise.all([
        fetchAllRows(() =>
          supabase
            .from('events')
            .select('id, title, event_date, target_categories, is_closed, fine_amount')
            .order('event_date', { ascending: false })
        ),
        fetchAllRows(() =>
          supabase
            .from('plantilla_members')
            .select('id, plantilla_code, full_name, category, is_active')
            .order('full_name', { ascending: true })
        ),
      ]);

      const memList = rawMembers.filter((m) => m.is_active !== false);
      setEvents(evList);
      setMembers(memList);

      if (!selectedEventId && evList.length > 0) {
        setSelectedEventId(String(evList[0].id));
      }
      if (!selectedMemberId && memList.length > 0) {
        setSelectedMemberId(String(memList[0].id));
      }
    } catch (error) {
      console.error('[ATTENDANCE MONITOR BASE]', error.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchLogsForEvent = async (eventId) => {
    if (!eventId) {
      setLogs([]);
      return;
    }
    try {
      const data = await fetchAllRows(() =>
        supabase
          .from('attendance_logs')
          .select('id, event_id, plantilla_code, time_in, time_out, scanned_by')
          .eq('event_id', eventId)
      );
      setLogs(data);
    } catch (error) {
      console.error('[ATTENDANCE MONITOR LOGS]', error.message);
      setLogs([]);
    }
  };

  const fetchLogsForMember = async (memberCode) => {
    if (!memberCode) {
      setLogs([]);
      return;
    }
    try {
      const data = await fetchAllRows(() =>
        supabase
          .from('attendance_logs')
          .select('id, event_id, plantilla_code, time_in, time_out, scanned_by')
          .eq('plantilla_code', String(memberCode).trim().toUpperCase())
      );
      setLogs(data);
    } catch (error) {
      console.error('[ATTENDANCE MONITOR MEMBER LOGS]', error.message);
      setLogs([]);
    }
  };

  useEffect(() => {
    fetchBaseData();
  }, []);

  const selectedEvent = useMemo(
    () => events.find((e) => String(e.id) === String(selectedEventId)) || null,
    [events, selectedEventId]
  );

  const selectedMember = useMemo(
    () => members.find((m) => String(m.id) === String(selectedMemberId)) || null,
    [members, selectedMemberId]
  );

  useEffect(() => {
    if (viewMode === 'EVENT') {
      fetchLogsForEvent(selectedEventId);
    } else if (viewMode === 'MEMBER' && selectedMember?.plantilla_code) {
      fetchLogsForMember(selectedMember.plantilla_code);
    } else {
      setLogs([]);
    }
  }, [viewMode, selectedEventId, selectedMember?.plantilla_code]);

  // Events filtered by date range (used in By Plantilla mode & Event dropdown)
  const dateFilteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const d = ev.event_date || '';
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [events, dateFrom, dateTo]);

  // Rows for "By Activity" mode
  const eventRows = useMemo(() => {
    if (!selectedEvent) return [];

    const logByCode = new Map();
    for (const l of logs) {
      if (l.plantilla_code) {
        logByCode.set(String(l.plantilla_code).trim().toUpperCase(), l);
      }
    }

    return members
      .filter((m) => isMemberIncludedInEvent(m, selectedEvent))
      .map((m) => {
        const code = String(m.plantilla_code || '').trim().toUpperCase();
        const log = logByCode.get(code) || null;
        const hasIn = Boolean(log?.time_in);
        const hasOut = Boolean(log?.time_out);

        let status = 'ABSENT';
        if (hasIn && hasOut) status = 'PRESENT';
        else if (hasIn || hasOut) status = 'INCOMPLETE';

        return {
          ...m,
          status,
          time_in: log?.time_in || null,
          time_out: log?.time_out || null,
          scanned_by: log?.scanned_by || null,
        };
      });
  }, [selectedEvent, members, logs]);

  // Rows for "By Plantilla" mode (only events where the selected member is included)
  const memberRows = useMemo(() => {
    if (!selectedMember) return [];

    const logByEventId = new Map();
    for (const l of logs) {
      if (l.event_id) {
        logByEventId.set(String(l.event_id), l);
      }
    }

    return dateFilteredEvents
      .filter((ev) => isMemberIncludedInEvent(selectedMember, ev))
      .map((ev) => {
        const log = logByEventId.get(String(ev.id)) || null;
        const hasIn = Boolean(log?.time_in);
        const hasOut = Boolean(log?.time_out);

        let status = 'ABSENT';
        if (hasIn && hasOut) status = 'PRESENT';
        else if (hasIn || hasOut) status = 'INCOMPLETE';

        return {
          id: ev.id,
          title: ev.title,
          event_date: ev.event_date,
          fine_amount: ev.fine_amount,
          status,
          time_in: log?.time_in || null,
          time_out: log?.time_out || null,
          scanned_by: log?.scanned_by || null,
        };
      });
  }, [selectedMember, dateFilteredEvents, logs]);

  const activeRows = viewMode === 'EVENT' ? eventRows : memberRows;

  const summary = useMemo(() => {
    let present = 0;
    let incomplete = 0;
    let absent = 0;
    for (const r of activeRows) {
      if (r.status === 'PRESENT') present += 1;
      else if (r.status === 'INCOMPLETE') incomplete += 1;
      else absent += 1;
    }
    return { total: activeRows.length, present, incomplete, absent };
  }, [activeRows]);

  const categoryOptions = useMemo(() => {
    const set = new Set();
    for (const r of eventRows) {
      if (r.category) set.add(r.category);
    }
    return Array.from(set).sort();
  }, [eventRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (
        viewMode === 'EVENT' &&
        categoryFilter !== 'ALL' &&
        r.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      if (viewMode === 'EVENT') {
        return (
          (r.full_name || '').toLowerCase().includes(q) ||
          (r.plantilla_code || '').toLowerCase().includes(q) ||
          (r.category || '').toLowerCase().includes(q)
        );
      }
      return (
        (r.title || '').toLowerCase().includes(q) ||
        (r.event_date || '').toLowerCase().includes(q)
      );
    });
  }, [activeRows, viewMode, statusFilter, categoryFilter, search]);

  const handleDownloadPDF = () => {
    const isEventMode = viewMode === 'EVENT';
    const reportTitle = isEventMode
      ? 'BARANGAY SAN JUAN — ATTENDANCE REPORT'
      : 'BARANGAY SAN JUAN — PERSONNEL ATTENDANCE';

    const subtitleText = isEventMode
      ? `${selectedEvent?.title || 'Activity'}${
          selectedEvent?.event_date ? ` (${selectedEvent.event_date})` : ''
        }`
      : `${selectedMember?.full_name || 'Personnel'} (${
          selectedMember?.plantilla_code || '—'
        }) — ${selectedMember?.category || '—'}${
          dateFrom || dateTo
            ? ` | ${dateFrom || 'Start'} to ${dateTo || 'Latest'}`
            : ''
        }`;

    const generatedDate = new Date().toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    // Update this path if your seal is stored elsewhere in /public
    const logoUrl = `${window.location.origin}/barangay-seal.png`;

    const headersHtml = isEventMode
      ? `<th>Plantilla ID</th>
         <th>Full Name</th>
         <th>Category</th>
         <th>Time In</th>
         <th>Time Out</th>
         <th>Source</th>
         <th style="text-align:right;">Status</th>`
      : `<th>Date</th>
         <th>Activity</th>
         <th>Time In</th>
         <th>Time Out</th>
         <th>Source</th>
         <th style="text-align:right;">Status</th>`;

    const rowsHtml = filteredRows
      .map((r) => {
        const badgeColor =
          r.status === 'PRESENT'
            ? '#047857'
            : r.status === 'INCOMPLETE'
            ? '#b45309'
            : '#b91c1c';

        if (isEventMode) {
          return `<tr>
            <td style="font-family:monospace;color:#475569;">${r.plantilla_code || '—'}</td>
            <td style="font-weight:700;text-transform:uppercase;color:#0f172a;">${r.full_name || ''}</td>
            <td style="color:#475569;">${r.category || '—'}</td>
            <td style="color:#047857;font-weight:600;">${formatIsoTime(r.time_in)}</td>
            <td style="color:#334155;font-weight:600;">${formatIsoTime(r.time_out)}</td>
            <td style="font-family:monospace;color:#64748b;font-size:10px;">${r.scanned_by || '—'}</td>
            <td style="text-align:right;font-weight:700;color:${badgeColor};">${r.status}</td>
          </tr>`;
        }

        return `<tr>
          <td style="font-family:monospace;color:#475569;">${r.event_date || '—'}</td>
          <td style="font-weight:700;color:#0f172a;">${r.title || '—'}</td>
          <td style="color:#047857;font-weight:600;">${formatIsoTime(r.time_in)}</td>
          <td style="color:#334155;font-weight:600;">${formatIsoTime(r.time_out)}</td>
          <td style="font-family:monospace;color:#64748b;font-size:10px;">${r.scanned_by || '—'}</td>
          <td style="text-align:right;font-weight:700;color:${badgeColor};">${r.status}</td>
        </tr>`;
      })
      .join('');

    const win = window.open('', '_blank', 'width=1000,height=720');
    if (!win) return;

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${reportTitle}</title>
          <style>
            * { box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              padding: 32px 36px;
              color: #0f172a;
              margin: 0;
              background: #ffffff;
            }
            .header {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 16px;
              padding-bottom: 16px;
              border-bottom: 2px solid #0f172a;
              margin-bottom: 20px;
            }
            .header-left {
              display: flex;
              align-items: center;
              gap: 14px;
            }
            .seal {
              width: 48px;
              height: 48px;
              object-fit: contain;
              border-radius: 50%;
            }
            .eyebrow {
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.08em;
              color: #64748b;
              text-transform: uppercase;
            }
            .title {
              font-size: 16px;
              font-weight: 800;
              color: #0f172a;
              margin: 2px 0;
              letter-spacing: -0.01em;
            }
            .subtitle {
              font-size: 11px;
              color: #64748b;
            }
            .header-right {
              text-align: right;
              font-size: 11px;
              white-space: nowrap;
            }
            .header-right strong {
              display: block;
              font-weight: 700;
              color: #0f172a;
              margin-bottom: 2px;
            }
            .header-right span {
              color: #64748b;
            }
            .kpi-grid {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 12px;
              margin-bottom: 20px;
            }
            .kpi-card {
              border: 1px solid #e2e8f0;
              border-radius: 8px;
              padding: 12px 14px;
              background: #ffffff;
            }
            .kpi-card.present {
              border-color: #a7f3d0;
              background: #f0fdf4;
            }
            .kpi-card.present .kpi-label,
            .kpi-card.present .kpi-value {
              color: #047857;
            }
            .kpi-card.incomplete .kpi-label,
            .kpi-card.incomplete .kpi-value {
              color: #b45309;
            }
            .kpi-card.absent .kpi-label,
            .kpi-card.absent .kpi-value {
              color: #b91c1c;
            }
            .kpi-label {
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.05em;
              text-transform: uppercase;
              color: #64748b;
              margin-bottom: 6px;
            }
            .kpi-value {
              font-size: 20px;
              font-weight: 800;
              color: #0f172a;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              overflow: hidden;
              font-size: 11px;
            }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            th {
              background: #f8fafc;
              color: #64748b;
              font-size: 10px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              text-align: left;
              padding: 10px 12px;
              border-bottom: 1px solid #e2e8f0;
            }
            td {
              padding: 10px 12px;
              border-bottom: 1px solid #f1f5f9;
              color: #334155;
            }
            tr:last-child td {
              border-bottom: none;
            }
            .summary-row td {
              background: #f8fafc;
              border-top: 1px solid #e2e8f0;
              font-weight: 700;
              color: #0f172a;
            }
            .signatures {
              display: flex;
              justify-content: space-between;
              margin-top: 48px;
              page-break-inside: avoid;
            }
            .sig-block {
              width: 220px;
            }
            .sig-label {
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.05em;
              color: #64748b;
              text-transform: uppercase;
              margin-bottom: 32px;
            }
            .sig-line {
              border-top: 1px solid #0f172a;
              padding-top: 4px;
              font-size: 10px;
              color: #64748b;
            }
            @media print {
              body { padding: 12px 16px; }
              .kpi-card.present { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              th, .summary-row td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="header-left">
              <img src="${logoUrl}" class="seal" alt="Seal" onerror="this.style.display='none'" />
              <div>
                <div class="eyebrow">REPUBLIC OF THE PHILIPPINES &bull; MUNICIPALITY OF SULAT</div>
                <div class="title">${reportTitle}</div>
                <div class="subtitle">Eastern Samar &bull; ${subtitleText}</div>
              </div>
            </div>
            <div class="header-right">
              <strong>Generated</strong>
              <span>${generatedDate}</span>
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">${isEventMode ? 'Included Plantilla' : 'Included Activities'}</div>
              <div class="kpi-value">${summary.total}</div>
            </div>
            <div class="kpi-card present">
              <div class="kpi-label">Present</div>
              <div class="kpi-value">${summary.present}</div>
            </div>
            <div class="kpi-card incomplete">
              <div class="kpi-label">Incomplete</div>
              <div class="kpi-value">${summary.incomplete}</div>
            </div>
            <div class="kpi-card absent">
              <div class="kpi-label">Absent</div>
              <div class="kpi-value">${summary.absent}</div>
            </div>
          </div>

          <table>
            <thead>
              <tr>${headersHtml}</tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="${isEventMode ? 7 : 6}" style="text-align:center;color:#64748b;padding:20px;">No records found.</td></tr>`}
              <tr class="summary-row">
                <td colspan="${isEventMode ? 6 : 5}">Total Records</td>
                <td style="text-align:right;">${filteredRows.length}</td>
              </tr>
            </tbody>
          </table>

          <div class="signatures">
            <div class="sig-block">
              <div class="sig-label">Prepared By:</div>
              <div class="sig-line">Signature over Printed Name</div>
            </div>
            <div class="sig-block">
              <div class="sig-label">Noted By:</div>
              <div class="sig-line">Signature over Printed Name</div>
            </div>
          </div>

          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); }, 250);
            };
          </script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Attendance Monitor</h2>
          <p className="text-xs text-slate-500">
            Track Present, Incomplete, or Absent status by activity or by individual plantilla member.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={loading || filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1c35d6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => {
              fetchBaseData();
              if (viewMode === 'EVENT') fetchLogsForEvent(selectedEventId);
              else if (selectedMember?.plantilla_code) {
                fetchLogsForMember(selectedMember.plantilla_code);
              }
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Mode Switcher + Primary Selector + Date Filter */}
      <div className="rounded-md border border-slate-200 bg-white p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Toggle: By Activity vs By Plantilla */}
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => {
                setViewMode('EVENT');
                setStatusFilter('ALL');
                setSearch('');
              }}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'EVENT'
                  ? 'bg-white text-[#1c35d6] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              By Activity
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('MEMBER');
                setStatusFilter('ALL');
                setCategoryFilter('ALL');
                setSearch('');
              }}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'MEMBER'
                  ? 'bg-white text-[#1c35d6] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              By Plantilla
            </button>
          </div>

          {/* Date Range Filter */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Date:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Selector Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
          {viewMode === 'EVENT' ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                <label className="text-xs font-bold text-slate-600">Activity:</label>
                <select
                  value={selectedEventId}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value);
                    setCategoryFilter('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="flex-1 min-w-[220px] max-w-md rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
                >
                  {dateFilteredEvents.length === 0 ? (
                    <option value="">No activities in selected dates</option>
                  ) : (
                    dateFilteredEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} {ev.event_date ? `(${ev.event_date})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
              {selectedEvent && (
                <div className="text-[11px] text-slate-500">
                  Included:{' '}
                  <strong className="text-slate-800">
                    {Array.isArray(selectedEvent.target_categories) &&
                    selectedEvent.target_categories.length > 0
                      ? selectedEvent.target_categories.join(', ')
                      : 'All Categories'}
                  </strong>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                <label className="text-xs font-bold text-slate-600">Plantilla:</label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value);
                    setStatusFilter('ALL');
                  }}
                  className="flex-1 min-w-[220px] max-w-md rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
                >
                  {members.length === 0 ? (
                    <option value="">No plantilla members</option>
                  ) : (
                    members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.plantilla_code}) — {m.category}
                      </option>
                    ))
                  )}
                </select>
              </div>
              {selectedMember && (
                <div className="text-[11px] text-slate-500">
                  Category:{' '}
                  <strong className="text-slate-800">
                    {selectedMember.category}
                  </strong>{' '}
                  • Showing only included events
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-slate-200 bg-white p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {viewMode === 'EVENT' ? 'Included Plantilla' : 'Included Activities'}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900">{summary.total}</p>
          </div>
          <Users className="h-5 w-5 text-slate-400" />
        </div>
        <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Present
            </p>
            <p className="mt-1 text-xl font-bold text-emerald-900">
              {summary.present}
            </p>
          </div>
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
        </div>
        <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
              Incomplete
            </p>
            <p className="mt-1 text-xl font-bold text-amber-900">
              {summary.incomplete}
            </p>
          </div>
          <AlertCircle className="h-5 w-5 text-amber-600" />
        </div>
        <div className="rounded-md border border-red-200 bg-red-50/70 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-red-700">
              Absent
            </p>
            <p className="mt-1 text-xl font-bold text-red-900">{summary.absent}</p>
          </div>
          <XCircle className="h-5 w-5 text-red-600" />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-slate-200 bg-white p-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              viewMode === 'EVENT'
                ? 'Search name, Plantilla ID, or category...'
                : 'Search activity title or date...'
            }
            className="w-full rounded border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          />
        </div>
        {viewMode === 'EVENT' && (
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
        >
          <option value="ALL">All Status</option>
          <option value="PRESENT">Present</option>
          <option value="INCOMPLETE">Incomplete</option>
          <option value="ABSENT">Absent</option>
        </select>
      </div>

      {/* Attendance Table */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-xs text-slate-400">
            Loading attendance monitor...
          </p>
        ) : viewMode === 'EVENT' && !selectedEvent ? (
          <p className="p-8 text-center text-xs text-slate-400">
            Select an activity to view attendance status.
          </p>
        ) : viewMode === 'MEMBER' && !selectedMember ? (
          <p className="p-8 text-center text-xs text-slate-400">
            Select a plantilla member to view attendance history.
          </p>
        ) : filteredRows.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">
            No matching attendance records found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {viewMode === 'EVENT' ? (
                  <tr>
                    <th className="px-4 py-3">Plantilla ID</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Time In</th>
                    <th className="px-4 py-3">Time Out</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                ) : (
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Activity</th>
                    <th className="px-4 py-3">Time In</th>
                    <th className="px-4 py-3">Time Out</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    {viewMode === 'EVENT' ? (
                      <>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-600">
                          {r.plantilla_code || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-bold uppercase text-slate-900">
                          {r.full_name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{r.category}</td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {r.event_date || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-900">
                          {r.title}
                        </td>
                      </>
                    )}
                    <td className="px-4 py-2.5 font-medium text-emerald-700">
                      {formatIsoTime(r.time_in)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-700">
                      {formatIsoTime(r.time_out)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {r.scanned_by || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === 'PRESENT'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : r.status === 'INCOMPLETE'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
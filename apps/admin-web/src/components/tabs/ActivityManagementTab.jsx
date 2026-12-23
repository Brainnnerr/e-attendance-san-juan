import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  MapPin,
  Plus,
  Users,
  X,
  CheckCircle2,
  Clock,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ClipboardCheck,
  LogIn,
  LogOut,
  Pencil,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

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

const ITEMS_PER_PAGE = 10;

const formatTime12h = (timeStr) => {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  let h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${suffix}`;
};

const formatIsoTime = (iso) => {
  if (!iso) return null;
  return new Date(iso).toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export default function ActivityManagementTab() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  // End & Apply Fines modal state
  const [eventToEnd, setEventToEnd] = useState(null);
  const [endingEvent, setEndingEvent] = useState(false);

  // Delete modal state
  const [eventToDelete, setEventToDelete] = useState(null);
  const [deletingEvent, setDeletingEvent] = useState(false);

  // Manual Attendance modal state
  const [showManualModal, setShowManualModal] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [members, setMembers] = useState([]);
  const [eventLogs, setEventLogs] = useState({}); // { [plantilla_code]: log }
  const [manualSearch, setManualSearch] = useState('');
  const [loadingManual, setLoadingManual] = useState(false);
  const [savingCode, setSavingCode] = useState(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Form state
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(() =>
    new Date().toISOString().split('T')[0]
  );
  const [timeStart, setTimeStart] = useState('08:00');
  const [timeEnd, setTimeEnd] = useState('17:00');
  const [location, setLocation] = useState('Barangay San Juan Covered Court');
  const [fineAmount, setFineAmount] = useState('50');
  const [isAll, setIsAll] = useState(true);
  const [selectedCategories, setSelectedCategories] = useState([]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchEvents = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      showToast(error.message, 'error');
    } else {
      setEvents(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const openEvents = useMemo(
    () => events.filter((ev) => !ev.is_closed),
    [events]
  );

  const selectedEvent = useMemo(
    () => openEvents.find((ev) => String(ev.id) === String(selectedEventId)) || null,
    [openEvents, selectedEventId]
  );

  // Fetch personnel list and logs for selected event when Manual Attendance modal opens
  const fetchManualData = async (eventId) => {
    setLoadingManual(true);
    const [membersRes, logsRes] = await Promise.all([
      supabase
        .from('plantilla_members')
        .select('id, plantilla_code, full_name, category')
        .order('full_name', { ascending: true }),
      eventId
        ? supabase
            .from('attendance_logs')
            .select('id, event_id, plantilla_code, time_in, time_out')
            .eq('event_id', eventId)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (membersRes.error) {
      showToast(membersRes.error.message, 'error');
    } else {
      setMembers(membersRes.data || []);
    }

    if (logsRes.error) {
      showToast(logsRes.error.message, 'error');
    } else {
      const map = {};
      for (const l of logsRes.data || []) {
        const key = String(l.plantilla_code || '').toUpperCase();
        if (key) map[key] = l;
      }
      setEventLogs(map);
    }

    setLoadingManual(false);
  };

  const handleOpenManualModal = () => {
    const defaultEv = openEvents[0]?.id || '';
    setSelectedEventId(defaultEv);
    setManualSearch('');
    setShowManualModal(true);
    fetchManualData(defaultEv);
  };

  const handleSelectManualEvent = (eventId) => {
    setSelectedEventId(eventId);
    fetchManualData(eventId);
  };

  // Only show personnel kasali in the selected event, then apply search
  const filteredManualMembers = useMemo(() => {
    if (!selectedEvent) return [];

    const targets = (selectedEvent.target_categories || []).map((t) =>
      String(t).trim().toUpperCase()
    );
    if (targets.length === 0) return [];

    const isAllTargets = targets.includes('ALL');
    const q = manualSearch.trim().toLowerCase();

    return members.filter((m) => {
      const memberCat = (m.category || '').trim().toUpperCase();
      const isIncluded =
        isAllTargets || (memberCat && targets.includes(memberCat));
      if (!isIncluded) return false;

      if (!q) return true;
      return (
        m.full_name?.toLowerCase().includes(q) ||
        m.plantilla_code?.toLowerCase().includes(q) ||
        m.category?.toLowerCase().includes(q)
      );
    });
  }, [members, manualSearch, selectedEvent]);

  const handleManualAttendance = async (member, mode) => {
    if (!selectedEventId) {
      showToast('Please select an activity first.', 'error');
      return;
    }

    const code = String(member.plantilla_code || '').toUpperCase();
    const existing = eventLogs[code];
    const hasIn = Boolean(existing?.time_in);
    const hasOut = Boolean(existing?.time_out);

    // Block re-recording if already attended (both Time In and Time Out logged)
    if (hasIn && hasOut) {
      showToast(`${member.full_name} has already completed attendance.`, 'error');
      return;
    }
    if (mode === 'in' && hasIn) {
      showToast(`${member.full_name} is already timed in.`, 'error');
      return;
    }
    if (mode === 'out' && hasOut) {
      showToast(`${member.full_name} is already timed out.`, 'error');
      return;
    }

    const now = new Date().toISOString();
    setSavingCode(code);

    const payload = {
      event_id: selectedEventId,
      plantilla_code: code,
      plantilla_id: member.id,
      scanned_by: 'ADMIN_MANUAL',
    };

    if (mode === 'in') {
      payload.time_in = now;
      if (existing?.time_out) payload.time_out = existing.time_out;
    } else if (mode === 'out') {
      if (existing?.time_in) payload.time_in = existing.time_in;
      payload.time_out = now;
    } else {
      payload.time_in = existing?.time_in || now;
      payload.time_out = existing?.time_out || now;
    }

    let res;
    if (existing?.id) {
      res = await supabase
        .from('attendance_logs')
        .update({
          time_in: payload.time_in ?? existing.time_in,
          time_out: payload.time_out ?? existing.time_out,
          scanned_by: 'ADMIN_MANUAL',
        })
        .eq('id', existing.id)
        .select('id, event_id, plantilla_code, time_in, time_out')
        .single();
    } else {
      res = await supabase
        .from('attendance_logs')
        .insert([payload])
        .select('id, event_id, plantilla_code, time_in, time_out')
        .single();
    }

    setSavingCode(null);

    if (res.error) {
      showToast(res.error.message, 'error');
      return;
    }

    setEventLogs((prev) => ({ ...prev, [code]: res.data }));
    const label =
      mode === 'in'
        ? 'Time In'
        : mode === 'out'
        ? 'Time Out'
        : 'Time In & Time Out';
    showToast(`Recorded ${label} for ${member.full_name}.`);
  };

  const getStatusKey = (ev) => {
    if (ev.is_closed) return 'CLOSED';
    if (new Date(ev.expires_at) < new Date()) return 'EXPIRED';
    return 'ACTIVE';
  };

  const getStatusBadge = (ev) => {
    const key = getStatusKey(ev);
    if (key === 'CLOSED') {
      return { label: 'Closed', cls: 'bg-slate-100 text-slate-600' };
    }
    if (key === 'EXPIRED') {
      return { label: 'Expired', cls: 'bg-amber-50 text-amber-700' };
    }
    return { label: 'Active (24h)', cls: 'bg-emerald-50 text-emerald-700' };
  };

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const matchesStatus =
        statusFilter === 'ALL' || getStatusKey(ev) === statusFilter;
      const matchesSearch =
        !q ||
        ev.title?.toLowerCase().includes(q) ||
        ev.location?.toLowerCase().includes(q) ||
        ev.event_date?.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [events, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / ITEMS_PER_PAGE));
  const paginatedEvents = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredEvents.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredEvents, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const toggleCategory = (cat) => {
    if (isAll) setIsAll(false);
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleToggleAll = () => {
    if (!isAll) {
      setIsAll(true);
      setSelectedCategories([]);
    } else {
      setIsAll(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setEventDate(new Date().toISOString().split('T')[0]);
    setTimeStart('08:00');
    setTimeEnd('17:00');
    setLocation('Barangay San Juan Covered Court');
    setFineAmount('50');
    setIsAll(true);
    setSelectedCategories([]);
    setEditingEvent(null);
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  const handleOpenEditModal = (ev) => {
    if (ev.is_closed) {
      showToast('Closed activities cannot be edited.', 'error');
      return;
    }

    setEditingEvent(ev);
    setTitle(ev.title || '');
    setEventDate(ev.event_date || new Date().toISOString().split('T')[0]);
    setTimeStart(ev.time_start ? String(ev.time_start).slice(0, 5) : '08:00');
    setTimeEnd(ev.time_end ? String(ev.time_end).slice(0, 5) : '17:00');
    setLocation(ev.location || '');
    setFineAmount(String(ev.fine_amount ?? 0));

    const targets = Array.isArray(ev.target_categories) ? ev.target_categories : [];
    if (targets.includes('ALL') || targets.length === 0) {
      setIsAll(true);
      setSelectedCategories([]);
    } else {
      setIsAll(false);
      setSelectedCategories(targets);
    }

    setShowModal(true);
  };

  const handleCloseFormModal = () => {
    setShowModal(false);
    resetForm();
  };

  const handleSubmitEvent = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Please enter an activity title.', 'error');
      return;
    }

    if (!timeStart || !timeEnd) {
      showToast('Please set both start and end times.', 'error');
      return;
    }

    if (timeEnd <= timeStart) {
      showToast('Time End must be later than Time Start.', 'error');
      return;
    }

    const targets = isAll ? ['ALL'] : selectedCategories;
    if (targets.length === 0) {
      showToast('Select "ALL" or at least one personnel category.', 'error');
      return;
    }

    setSubmitting(true);

    if (editingEvent) {
      if (editingEvent.is_closed) {
        setSubmitting(false);
        showToast('Closed activities cannot be edited.', 'error');
        return;
      }

      const { error } = await supabase
        .from('events')
        .update({
          title: title.trim(),
          event_date: eventDate,
          time_start: timeStart,
          time_end: timeEnd,
          location: location.trim(),
          fine_amount: Number(fineAmount) || 0,
          target_categories: targets,
        })
        .eq('id', editingEvent.id)
        .eq('is_closed', false);

      setSubmitting(false);

      if (error) {
        showToast(error.message, 'error');
        return;
      }

      showToast('Activity updated successfully.');
      handleCloseFormModal();
      fetchEvents();
      return;
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { error } = await supabase.from('events').insert([
      {
        title: title.trim(),
        event_date: eventDate,
        time_start: timeStart,
        time_end: timeEnd,
        location: location.trim(),
        fine_amount: Number(fineAmount) || 0,
        target_categories: targets,
        expires_at: expiresAt,
        is_closed: false,
      },
    ]);

    setSubmitting(false);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    showToast('Activity created! Valid for 24 hours.');
    handleCloseFormModal();
    fetchEvents();
  };

  const confirmEndEvent = async () => {
    if (!eventToEnd) return;
    setEndingEvent(true);

    const { data, error } = await supabase.rpc('finalize_event_fines', {
      p_event_id: eventToEnd.id,
    });

    setEndingEvent(false);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    showToast(
      `Activity closed. ${data?.fines_created ?? 0} fine(s) generated.`
    );
    setEventToEnd(null);
    fetchEvents();
  };

  const confirmDeleteEvent = async () => {
    if (!eventToDelete) return;
    setDeletingEvent(true);

    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', eventToDelete.id);

    setDeletingEvent(false);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    showToast(`Deleted "${eventToDelete.title}".`);
    setEventToDelete(null);
    fetchEvents();
  };

  return (
    <div className="space-y-4">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed right-5 top-5 z-50 rounded-md border px-4 py-3 text-sm font-medium shadow-sm ${
            toast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Activity Management</h2>
          <p className="text-xs text-slate-500">
            Create activities valid for 24 hours. Personnel who miss Time In or Time Out will be fined when closed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleOpenManualModal}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ClipboardCheck className="h-4 w-4 text-[#1c35d6]" />
            Manual Attendance
          </button>
          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 rounded-md bg-[#1c35d6] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Activity
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search activity, location, or date..."
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 focus:border-[#1c35d6] focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active (24h)</option>
            <option value="EXPIRED">Expired</option>
            <option value="CLOSED">Closed</option>
          </select>
          <span className="text-xs font-medium text-slate-500">
            {filteredEvents.length} record{filteredEvents.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Schedule & Location</th>
                <th className="px-4 py-3">Personnel (Fined if Missing)</th>
                <th className="px-4 py-3">Fine</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading activities...
                  </td>
                </tr>
              ) : paginatedEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No activities found.
                  </td>
                </tr>
              ) : (
                paginatedEvents.map((ev) => {
                  const status = getStatusBadge(ev);
                  const isAllTargets = ev.target_categories?.includes('ALL');
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {ev.title}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>{ev.event_date}</span>
                        </div>
                        {(ev.time_start || ev.time_end) && (
                          <div className="mt-1 flex items-center gap-1.5 text-slate-600">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {formatTime12h(ev.time_start)} – {formatTime12h(ev.time_end)}
                            </span>
                          </div>
                        )}
                        <div className="mt-1 flex items-center gap-1.5 text-slate-500">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          <span>{ev.location || '—'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {isAllTargets
                              ? 'All Personnel'
                              : ev.target_categories?.join(', ')}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        ₱{Number(ev.fine_amount || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${status.cls}`}
                        >
                          {ev.is_closed ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!ev.is_closed ? (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(ev)}
                                title="Edit Activity"
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1c35d6] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => setEventToDelete(ev)}
                                title="Delete Activity"
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => setEventToEnd(ev)}
                                className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                              >
                                End & Apply Fines
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="mr-1 text-xs text-slate-400">
                                Finalized
                              </span>
                              <button
                                onClick={() => setEventToDelete(ev)}
                                title="Delete Activity"
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {!loading && filteredEvents.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Page <strong className="text-slate-900">{currentPage}</strong> of{' '}
              <strong className="text-slate-900">{totalPages}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Manual Attendance Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-slate-200 bg-white shadow-lg">
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Manual Attendance
                </h3>
                <p className="text-xs text-slate-500">
                  Record Time In or Time Out manually if there is an internet or scanner issue.
                </p>
              </div>
              <button
                onClick={() => setShowManualModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Activity Selector + Search Bar */}
            <div className="shrink-0 space-y-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Select Activity
                </label>
                {openEvents.length === 0 ? (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    No open activities available. Create an activity first.
                  </p>
                ) : (
                  <select
                    value={selectedEventId}
                    onChange={(e) => handleSelectManualEvent(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1c35d6] focus:outline-none"
                  >
                    {openEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} ({ev.event_date})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  placeholder="Search by name or Plantilla ID..."
                  className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1c35d6] focus:outline-none"
                />
              </div>
            </div>

            {/* Scrollable Personnel List */}
            <div className="flex-1 overflow-y-auto px-5 py-3">
              {loadingManual ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Loading personnel...
                </p>
              ) : filteredManualMembers.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No matching required personnel found for this activity.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredManualMembers.map((m) => {
                    const code = String(m.plantilla_code || '').toUpperCase();
                    const log = eventLogs[code];
                    const hasIn = Boolean(log?.time_in);
                    const hasOut = Boolean(log?.time_out);
                    const isComplete = hasIn && hasOut;
                    const isBusy = savingCode === code;

                    return (
                      <div
                        key={m.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 py-3"
                      >
                        <div className="min-w-0">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {m.full_name}{' '}
                            <span className="font-mono text-xs font-normal text-slate-500">
                              ({code})
                            </span>
                          </span>
                          {(hasIn || hasOut) && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-medium text-emerald-700">
                                In: {formatIsoTime(log.time_in) || '—'}
                              </span>
                              <span className="text-slate-300">|</span>
                              <span className="font-medium text-slate-700">
                                Out: {formatIsoTime(log.time_out) || '—'}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {isComplete ? (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Already Attended
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy || !selectedEventId || hasIn}
                                onClick={() => handleManualAttendance(m, 'in')}
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
                              >
                                <LogIn className="h-3 w-3" />
                                {hasIn ? 'In ✓' : 'Time In'}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy || !selectedEventId || hasOut}
                                onClick={() => handleManualAttendance(m, 'out')}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                              >
                                <LogOut className="h-3 w-3" />
                                {hasOut ? 'Out ✓' : 'Time Out'}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy || !selectedEventId}
                                onClick={() => handleManualAttendance(m, 'both')}
                                className="inline-flex items-center gap-1 rounded bg-[#1c35d6] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Both
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex shrink-0 justify-end border-t border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Activity Modal (Scrollable) */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-lg border border-slate-200 bg-white shadow-lg">
            {/* Fixed Modal Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingEvent ? 'Edit Activity' : 'Create New Activity'}
              </h3>
              <button
                onClick={handleCloseFormModal}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form
              id="create-activity-form"
              onSubmit={handleSubmitEvent}
              className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
            >
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Activity Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Monthly Barangay Assembly"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1c35d6] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1c35d6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Amount of Fine (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={fineAmount}
                    onChange={(e) => setFineAmount(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1c35d6] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Time Start
                  </label>
                  <input
                    type="time"
                    required
                    value={timeStart}
                    onChange={(e) => setTimeStart(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1c35d6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Time End
                  </label>
                  <input
                    type="time"
                    required
                    value={timeEnd}
                    onChange={(e) => setTimeEnd(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1c35d6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Barangay Hall"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1c35d6] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Personnel Fined if No Time In & Time Out
                </label>
                <p className="mb-2 text-[11px] text-slate-500">
                  Checked personnel will automatically receive the fine if they fail to complete both Time In and Time Out.
                </p>
                <label className="mb-2 inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isAll}
                    onChange={handleToggleAll}
                    className="h-3.5 w-3.5 accent-[#1c35d6]"
                  />
                  ALL Personnel
                </label>

                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((cat) => {
                    const checked = !isAll && selectedCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                          checked
                            ? 'border-[#1c35d6] bg-blue-50 font-semibold text-[#1c35d6]'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat)}
                          className="h-3.5 w-3.5 accent-[#1c35d6]"
                        />
                        {cat}
                      </label>
                    );
                  })}
                </div>
              </div>
            </form>

            {/* Fixed Modal Footer */}
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={handleCloseFormModal}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-activity-form"
                disabled={submitting}
                className="rounded-md bg-[#1c35d6] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? 'Saving...'
                  : editingEvent
                  ? 'Save Changes'
                  : 'Create Activity'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Activity Confirmation Modal */}
      {eventToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 shadow-lg">
            <div className="mb-3 flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  Delete Activity
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Are you sure you want to delete{' '}
                  <strong className="text-slate-900">"{eventToDelete.title}"</strong>?
                </p>
              </div>
              <button
                onClick={() => setEventToDelete(null)}
                disabled={deletingEvent}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-md border border-red-100 bg-red-50/70 p-3 text-xs text-red-800">
              This action cannot be undone. Associated attendance logs or fines linked to this activity may also be affected.
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEventToDelete(null)}
                disabled={deletingEvent}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteEvent}
                disabled={deletingEvent}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingEvent ? 'Deleting...' : 'Delete Activity'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* End & Apply Fines Confirmation Modal */}
      {eventToEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 shadow-lg">
            <div className="mb-3 flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  End Activity & Apply Fines
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Are you sure you want to close{' '}
                  <strong className="text-slate-900">"{eventToEnd.title}"</strong>?
                </p>
              </div>
              <button
                onClick={() => setEventToEnd(null)}
                disabled={endingEvent}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-md border border-red-100 bg-red-50/70 p-3 text-xs text-red-800">
              All active required personnel who did not complete both{' '}
              <strong>Time In</strong> and <strong>Time Out</strong> will automatically
              be fined{' '}
              <strong>₱{Number(eventToEnd.fine_amount || 0).toFixed(2)}</strong>.
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEventToEnd(null)}
                disabled={endingEvent}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmEndEvent}
                disabled={endingEvent}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {endingEvent ? 'Applying Fines...' : 'Confirm & Apply Fines'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
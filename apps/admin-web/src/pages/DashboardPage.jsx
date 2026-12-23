import { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardCheck,
  Receipt,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import sjLogo from '../assets/sj-logo-bg.png';
import OverviewTab from '../components/tabs/OverviewTab';
import PlantillaTab from '../components/tabs/PlantillaTab';
import ActivityManagementTab from '../components/tabs/ActivityManagementTab';
import AttendanceMonitorTab from '../components/tabs/AttendanceMonitorTab';
import FineManagementTab from '../components/tabs/FineManagementTab';
import ReportsTab from '../components/tabs/ReportsTab';
import SettingsTab from '../components/tabs/SettingsTab';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'plantilla', label: 'Plantilla', icon: Users },
  { id: 'activities', label: 'Activities', icon: CalendarDays },
  { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
  { id: 'fines', label: 'Fines', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function DashboardPage({ user }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const renderTab = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewTab />;
      case 'plantilla':
        return <PlantillaTab />;
      case 'activities':
        return <ActivityManagementTab />;
      case 'attendance':
        return <AttendanceMonitorTab />;
      case 'fines':
        return <FineManagementTab />;
      case 'reports':
        return <ReportsTab />;
      case 'settings':
        return <SettingsTab user={user} />;
      default:
        return <OverviewTab />;
    }
  };

  const currentLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen flex bg-slate-50 font-sans text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0f172a] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <img
              src={sjLogo}
              alt="San Juan, Sulat"
              className="h-10 w-10 rounded-full object-contain"
            />
            <div>
              <p className="text-sm font-bold leading-tight">E-Attendance</p>
              <p className="text-[11px] text-slate-400">San Juan, Sulat</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-[#1c35d6] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <p className="mb-3 truncate text-[11px] text-slate-400">
            {user?.email || 'Admin'}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-white/15 py-2 text-xs font-semibold text-slate-200 hover:bg-red-600/20 hover:border-red-500/40 hover:text-red-300 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              {currentLabel}
            </h1>
          </div>
        </header>

        <main className="flex-1 p-6">{renderTab()}</main>
      </div>
    </div>
  );
}
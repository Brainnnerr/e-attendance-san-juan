import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';

import HomeScreen from './HomeScreen';
import ScannerScreen from './ScannerScreen';
import ProfileScreen from './ProfileScreen';
import SettingsScreen from './SettingsScreen';

function formatTime(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export default function MainDashboard({ member, onLogout, onMemberUpdate }) {
  const [activeTab, setActiveTab] = useState('home');
  const [totalFine, setTotalFine] = useState(0);
  const [activities, setActivities] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const canScan = Boolean(member?.can_scan);

  const loadDashboardData = useCallback(async () => {
    const code = member?.plantilla_code?.toUpperCase();
    const userCategory = (member?.category || '').trim().toUpperCase();
    if (!code) return;

    // 1. Fetch fines for this member (include status just in case)
    const { data: finesData, error: finesError } = await supabase
      .from('fines')
      .select('event_id, amount, is_paid, status')
      .eq('plantilla_code', code);

    if (finesError) console.log('[FINES FETCH ERROR]', finesError.message);

    const isPaidFine = (f) => Boolean(f.is_paid) || f.status === 'paid';

    const unpaidTotal = (finesData || [])
      .filter((f) => !isPaidFine(f))
      .reduce((sum, f) => sum + Number(f.amount || 0), 0);
    setTotalFine(unpaidTotal);

    // Track events whose fine is already marked Paid
    const paidEventIds = new Set(
      (finesData || [])
        .filter((f) => isPaidFine(f) && f.event_id)
        .map((f) => f.event_id)
    );

    // 2. Fetch member's attendance logs
    const { data: logsData, error: logsError } = await supabase
      .from('attendance_logs')
      .select('id, event_id, time_in, time_out')
      .eq('plantilla_code', code)
      .order('time_in', { ascending: false, nullsFirst: false });

    if (logsError) console.log('[LOGS FETCH ERROR]', logsError.message);

    const logsMap = Object.fromEntries(
      (logsData || []).map((l) => [l.event_id, l])
    );

    // 3. Fetch events and strictly keep ONLY events targeting this member
    const { data: eventsData, error: eventsError } = await supabase
      .from('events')
      .select('id, title, event_date, target_categories, is_closed')
      .order('event_date', { ascending: false });

    if (eventsError) console.log('[EVENTS FETCH ERROR]', eventsError.message);

    const relevantEvents = (eventsData || []).filter((ev) => {
      // Hide activity once its fine is marked Paid
      if (paidEventIds.has(ev.id)) return false;

      const targets = (ev.target_categories || []).map((t) =>
        String(t).trim().toUpperCase()
      );
      if (targets.length === 0) return false;
      return (
        targets.includes('ALL') || (userCategory && targets.includes(userCategory))
      );
    });

    const mapped = relevantEvents.map((ev) => {
      const log = logsMap[ev.id];
      const hasLog = Boolean(log && (log.time_in || log.time_out));
      return {
        id: log?.id ?? ev.id,
        title: ev.title || 'Activity',
        date: ev.event_date || '',
        status: hasLog ? 'Present' : 'Absent',
        time_in: formatTime(log?.time_in),
        time_out: formatTime(log?.time_out),
        is_closed: Boolean(ev.is_closed),
      };
    });

    setActivities(mapped);
  }, [member?.plantilla_code, member?.category]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDashboardData();
    setRefreshing(false);
  }, [loadDashboardData]);

  useEffect(() => {
    if (activeTab === 'home') {
      loadDashboardData();
    }
  }, [activeTab, loadDashboardData]);

  const TABS = canScan
    ? [
        { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
        { key: 'scanner', label: 'Scanner', icon: 'qr-code-outline', activeIcon: 'qr-code' },
        { key: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
        { key: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
      ]
    : [
        { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
        { key: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
        { key: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
      ];

  const renderContent = () => {
    switch (activeTab) {
      case 'scanner':
        return <ScannerScreen member={member} />;
      case 'profile':
        return (
          <ProfileScreen
            member={member}
            onAvatarChange={(updated) => onMemberUpdate?.(updated)}
          />
        );
      case 'settings':
        return <SettingsScreen member={member} onLogout={onLogout} />;
      default:
        return (
          <HomeScreen
            member={member}
            totalFine={totalFine}
            activities={activities}
            refreshing={refreshing}
            onRefresh={handleRefresh}
          />
        );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.content}>{renderContent()}</View>

      <SafeAreaView edges={['bottom']} style={styles.tabBarSafe}>
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={styles.tabItem}
                activeOpacity={0.7}
                onPress={() => setActiveTab(tab.key)}
              >
                <Ionicons
                  name={isActive ? tab.activeIcon : tab.icon}
                  size={22}
                  color={isActive ? '#1c35d6' : '#64748b'}
                />
                <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8fafc' },
  content: { flex: 1 },
  tabBarSafe: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  tabBar: { flexDirection: 'row', height: 60, backgroundColor: '#ffffff' },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  tabLabelActive: { color: '#1c35d6' },
});
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';

const formatTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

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

export default function SettingsScreen({ member, onLogout }) {
  // Change Password modal state
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Activity History modal state
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const handleAbout = () => {
    Alert.alert(
      'Barangay San Juan E-Attendance',
      'Version 1.0.0\nPersonnel QR ID & Attendance Portal\nSulat, Eastern Samar\n\nDeveloped by brainnnerrdev'
    );
  };

  const resetPasswordFields = () => {
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      Alert.alert('Invalid Password', 'Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'New password and confirm password do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.rpc('member_change_password', {
        p_member_id: member?.id,
        p_new_password: newPassword,
      });

      if (error) throw error;

      setPasswordModalVisible(false);
      resetPasswordFields();
      Alert.alert(
        'Password Updated',
        'Your password has been changed successfully.'
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const openHistoryModal = async () => {
    setHistoryModalVisible(true);
    setLoadingHistory(true);
    try {
      const code = String(member?.plantilla_code || '').trim();
      const userCategory = String(member?.category || '').trim();

      if (!code || !userCategory) {
        setHistoryLogs([]);
        return;
      }

      // 1. Kunin ang lahat ng events na naka-'ALL' o kasama ang category ng user
      const { data: eventsData, error: eventsError } = await supabase
        .from('events')
        .select('id, title, event_date, target_categories, created_at')
        .order('event_date', { ascending: false });

      if (eventsError) throw eventsError;

      const includedEvents = (eventsData || []).filter((ev) => {
        const targets = ev.target_categories;
        if (!Array.isArray(targets) || targets.length === 0) return false;
        return targets.includes('ALL') || targets.includes(userCategory);
      });

      if (includedEvents.length === 0) {
        setHistoryLogs([]);
        return;
      }

      // 2. Kunin ang sariling attendance_logs ng user
      const { data: logsData, error: logsError } = await supabase
        .from('attendance_logs')
        .select('id, event_id, time_in, time_out, created_at')
        .eq('plantilla_code', code);

      if (logsError) throw logsError;

      const logMap = new Map();
      (logsData || []).forEach((log) => {
        logMap.set(log.event_id, log);
      });

      // 3. I-merge para lumabas ang Present, Incomplete, at Absent
      const merged = includedEvents.map((ev) => {
        const log = logMap.get(ev.id);
        return {
          id: ev.id,
          time_in: log?.time_in || null,
          time_out: log?.time_out || null,
          events: {
            title: ev.title,
            event_date: ev.event_date,
          },
        };
      });

      setHistoryLogs(merged);
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to load activity history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>Settings</Text>

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>ACCOUNT & ACTIVITY</Text>

        <TouchableOpacity
          style={styles.row}
          onPress={() => setPasswordModalVisible(true)}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="key-outline" size={20} color="#475569" />
            <Text style={styles.rowText}>Change Password</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.row, styles.rowBorder]}
          onPress={openHistoryModal}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="time-outline" size={20} color="#475569" />
            <Text style={styles.rowText}>Activity History</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.row, styles.rowBorder]}
          onPress={handleAbout}
        >
          <View style={styles.rowLeft}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color="#475569"
            />
            <Text style={styles.rowText}>About App</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.logoutBtn}
        activeOpacity={0.8}
        onPress={onLogout}
      >
        <Ionicons name="log-out-outline" size={18} color="#dc2626" />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      {/* Change Password Modal */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPasswordModalVisible(false);
          resetPasswordFields();
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <TouchableOpacity
                onPress={() => {
                  setPasswordModalVisible(false);
                  resetPasswordFields();
                }}
              >
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Enter a new password for your account. If forgotten, the Barangay
              Secretary / Admin can reset it for you.
            </Text>

            <Text style={styles.inputLabel}>New Password</Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Enter new password"
                placeholderTextColor="#94a3b8"
                secureTextEntry={!showNewPassword}
                value={newPassword}
                onChangeText={setNewPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowNewPassword((v) => !v)}
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#64748b"
                />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { marginTop: 12 }]}>
              Confirm New Password
            </Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Re-enter new password"
                placeholderTextColor="#94a3b8"
                secureTextEntry={!showConfirmPassword}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((v) => !v)}
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#64748b"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                disabled={savingPassword}
                onPress={() => {
                  setPasswordModalVisible(false);
                  resetPasswordFields();
                }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, savingPassword && { opacity: 0.6 }]}
                disabled={savingPassword}
                onPress={handleChangePassword}
              >
                <Text style={styles.saveBtnText}>
                  {savingPassword ? 'Saving...' : 'Update Password'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Activity History Modal */}
      <Modal
        visible={historyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.historyModalCard]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Activity History</Text>
              <TouchableOpacity onPress={() => setHistoryModalVisible(false)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            {loadingHistory ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator size="small" color="#1c35d6" />
                <Text style={styles.emptyText}>Loading history...</Text>
              </View>
            ) : historyLogs.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="calendar-outline" size={32} color="#cbd5e1" />
                <Text style={styles.emptyText}>
                  No attendance records yet.
                </Text>
              </View>
            ) : (
              <FlatList
                data={historyLogs}
                keyExtractor={(item) => String(item.id)}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 8 }}
                renderItem={({ item }) => {
                  const hasBoth = Boolean(item.time_in && item.time_out);
                  const hasAny = Boolean(item.time_in || item.time_out);
                  const statusLabel = hasBoth
                    ? 'PRESENT'
                    : hasAny
                    ? 'INCOMPLETE'
                    : 'ABSENT';

                  return (
                    <View style={styles.historyItem}>
                      <View style={styles.historyTop}>
                        <Text style={styles.historyTitle} numberOfLines={1}>
                          {item.events?.title || 'Activity'}
                        </Text>
                        <View
                          style={[
                            styles.badge,
                            hasBoth
                              ? styles.badgePresent
                              : hasAny
                              ? styles.badgeIncomplete
                              : styles.badgeAbsent,
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              hasBoth
                                ? styles.badgeTextPresent
                                : hasAny
                                ? styles.badgeTextIncomplete
                                : styles.badgeTextAbsent,
                            ]}
                          >
                            {statusLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.historyDate}>
                        {formatDateShort(item.events?.event_date)}
                      </Text>
                      <View style={styles.timeRow}>
                        <View style={styles.timeCol}>
                          <Text style={styles.timeLabel}>TIME IN</Text>
                          <Text style={styles.timeInValue}>
                            {formatTime(item.time_in)}
                          </Text>
                        </View>
                        <View style={styles.timeCol}>
                          <Text style={styles.timeLabel}>TIME OUT</Text>
                          <Text style={styles.timeOutValue}>
                            {formatTime(item.time_out)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  content: {
    padding: 20,
    paddingBottom: 32,
    gap: 16,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  card: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#64748b',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0f172a',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    paddingVertical: 13,
    marginTop: 4,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#dc2626',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  historyModalCard: {
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 14,
    lineHeight: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  eyeBtn: {
    paddingLeft: 8,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#1c35d6',
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748b',
  },
  historyItem: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#f8fafc',
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  historyDate: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
    marginBottom: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  badgePresent: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  badgeIncomplete: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  badgeAbsent: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  badgeTextPresent: {
    color: '#047857',
  },
  badgeTextIncomplete: {
    color: '#b45309',
  },
  badgeTextAbsent: {
    color: '#b91c1c',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
  timeCol: {
    flex: 1,
  },
  timeLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.4,
  },
  timeInValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#047857',
    marginTop: 2,
  },
  timeOutValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 2,
  },
});
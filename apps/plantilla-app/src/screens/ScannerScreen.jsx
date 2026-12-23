import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';

export default function ScannerScreen({ member }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [scanMode, setScanMode] = useState('IN'); // 'IN' or 'OUT'
  const [scanning, setScanning] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  // End Event confirmation modal state
  const [endModalVisible, setEndModalVisible] = useState(false);
  const [endingEvent, setEndingEvent] = useState(false);

  const fetchActiveEvents = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('is_closed', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      setEvents(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchActiveEvents();
  }, []);

  const handleOpenCamera = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Permission Needed', 'Allow camera access to scan QR codes.');
        return;
      }
    }
    setScanLocked(false);
    setLastResult(null);
    setScanning(true);
  };

  const handleBarcodeScanned = async ({ data }) => {
    if (scanLocked || !selectedEvent) return;
    setScanLocked(true);

    const code = String(data || '').trim().toUpperCase();
    try {
      const { data: res, error } = await supabase.rpc('record_attendance_scan', {
        p_event_id: selectedEvent.id,
        p_plantilla_code: code,
        p_mode: scanMode,
        p_scanned_by: member?.plantilla_code || 'SECRETARY',
      });

      if (error) throw error;

      setLastResult({
        success: true,
        title: `${res.action} RECORDED`,
        message: `${res.member_name} (${res.category})`,
      });
    } catch (err) {
      setLastResult({
        success: false,
        title: 'SCAN REJECTED',
        message: err?.message || 'Could not record attendance.',
      });
    }

    // Brief cooldown so it doesn't double-scan immediately
    setTimeout(() => setScanLocked(false), 2000);
  };

  const confirmEndEvent = async () => {
    if (!selectedEvent) return;
    setEndingEvent(true);
    const { data, error } = await supabase.rpc('finalize_event_fines', {
      p_event_id: selectedEvent.id,
    });
    setEndingEvent(false);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }

    setEndModalVisible(false);
    Alert.alert(
      'Event Closed',
      `${data?.fines_created ?? 0} absentee fine(s) generated.`
    );
    setSelectedEvent(null);
    setScanning(false);
    fetchActiveEvents();
  };

  const getIncludedPlantilla = (ev) => {
    if (!ev?.target_categories || ev.target_categories.length === 0) {
      return 'All Personnel';
    }
    return ev.target_categories.includes('ALL')
      ? 'All Personnel'
      : ev.target_categories.join(', ');
  };

  // Camera View
  if (scanning && selectedEvent) {
    return (
      <View style={styles.cameraContainer}>
        <View style={styles.cameraTopBar}>
          <TouchableOpacity
            style={styles.cameraBackBtn}
            onPress={() => setScanning(false)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={28} color="#ffffff" />
          </TouchableOpacity>
          <Text style={styles.modePill}>
            {scanMode === 'IN' ? 'TIME IN MODE' : 'TIME OUT MODE'}
          </Text>
        </View>

        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
        />

        <View style={styles.cameraFooter}>
          <Text style={styles.cameraEventTitle} numberOfLines={1}>
            {String(selectedEvent.title || '').toUpperCase()}
          </Text>
          {lastResult ? (
            <View
              style={[
                styles.resultBanner,
                lastResult.success ? styles.resultSuccess : styles.resultError,
              ]}
            >
              <Text style={styles.resultTitle}>{lastResult.title}</Text>
              <Text style={styles.resultMsg}>{lastResult.message}</Text>
            </View>
          ) : (
            <Text style={styles.cameraHint}>
              Point camera at personnel QR ID card.
            </Text>
          )}
        </View>
      </View>
    );
  }

  // Selected Event View
  if (selectedEvent) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <TouchableOpacity
          style={styles.inlineBackBtn}
          onPress={() => setSelectedEvent(null)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={28} color="#0f172a" />
        </TouchableOpacity>

        <View style={styles.selectedCard}>
          <Text style={styles.selectedTitle}>
            {String(selectedEvent.title || '').toUpperCase()}
          </Text>

          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={16} color="#64748b" />
            <Text style={styles.detailText}>
              {selectedEvent.location || 'Barangay Hall'}
            </Text>
          </View>

          <View style={styles.infoBox}>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>INCLUDED PLANTILLA</Text>
              <Text style={styles.infoValue}>
                {getIncludedPlantilla(selectedEvent)}
              </Text>
            </View>
            <View style={styles.infoDivider} />
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>ABSENT FINE</Text>
              <Text style={styles.fineValue}>
                ₱{Number(selectedEvent.fine_amount || 0).toFixed(2)}
              </Text>
            </View>
          </View>

          <Text style={styles.modeLabel}>SELECT SCANNER MODE</Text>
          <View style={styles.modeToggleRow}>
            <TouchableOpacity
              style={[
                styles.modeBtn,
                scanMode === 'IN' && styles.modeBtnActiveIn,
              ]}
              onPress={() => setScanMode('IN')}
            >
              <Ionicons
                name="log-in-outline"
                size={18}
                color={scanMode === 'IN' ? '#ffffff' : '#15803d'}
              />
              <Text
                style={[
                  styles.modeBtnText,
                  scanMode === 'IN' && styles.modeBtnTextActive,
                ]}
              >
                Time In
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeBtn,
                scanMode === 'OUT' && styles.modeBtnActiveOut,
              ]}
              onPress={() => setScanMode('OUT')}
            >
              <Ionicons
                name="log-out-outline"
                size={18}
                color={scanMode === 'OUT' ? '#ffffff' : '#dc2626'}
              />
              <Text
                style={[
                  styles.modeBtnText,
                  scanMode === 'OUT' && styles.modeBtnTextActive,
                ]}
              >
                Time Out
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.startScanBtn}
            onPress={handleOpenCamera}
          >
            <Ionicons name="qr-code-outline" size={20} color="#ffffff" />
            <Text style={styles.startScanText}>
              Start {scanMode === 'IN' ? 'Time In' : 'Time Out'} Scanner
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.endEventBtn}
          onPress={() => setEndModalVisible(true)}
        >
          <Ionicons name="stop-circle-outline" size={18} color="#dc2626" />
          <Text style={styles.endEventText}>End Event & Apply Fines</Text>
        </TouchableOpacity>

        {/* End Event Confirmation Modal */}
        <Modal
          visible={endModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => !endingEvent && setEndModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={styles.modalIconWrap}>
                  <Ionicons name="warning-outline" size={22} color="#dc2626" />
                </View>
                <TouchableOpacity
                  disabled={endingEvent}
                  onPress={() => setEndModalVisible(false)}
                >
                  <Ionicons name="close" size={22} color="#64748b" />
                </TouchableOpacity>
              </View>

              <Text style={styles.modalTitle}>End Activity & Apply Fines?</Text>
              <Text style={styles.modalBody}>
                Are you sure you want to close{' '}
                <Text style={styles.boldText}>
                  {String(selectedEvent.title || '').toUpperCase()}
                </Text>{' '}
                and apply a{' '}
                <Text style={styles.fineTextBold}>
                  ₱{Number(selectedEvent.fine_amount || 0).toFixed(2)}
                </Text>{' '}
                fine to all absent included personnel?
              </Text>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  disabled={endingEvent}
                  onPress={() => setEndModalVisible(false)}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmEndBtn, endingEvent && { opacity: 0.6 }]}
                  disabled={endingEvent}
                  onPress={confirmEndEvent}
                >
                  {endingEvent ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.confirmEndBtnText}>End & Apply</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </ScrollView>
    );
  }

  // Active Events List (Clean: Activity Name + Location only)
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Text style={styles.pageTitle}>Scanner</Text>
        <TouchableOpacity onPress={fetchActiveEvents}>
          <Ionicons name="refresh-outline" size={22} color="#1c35d6" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#1c35d6" style={{ marginTop: 40 }} />
      ) : events.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="calendar-outline" size={28} color="#94a3b8" />
          <Text style={styles.emptyTitle}>No active events</Text>
          <Text style={styles.emptySub}>
            Events created in Admin (valid 24h) will appear here.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {events.map((ev) => (
            <TouchableOpacity
              key={ev.id}
              style={styles.eventCard}
              activeOpacity={0.75}
              onPress={() => setSelectedEvent(ev)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.eventTitle}>
                  {String(ev.title || '').toUpperCase()}
                </Text>
                <View style={styles.locationRow}>
                  <Ionicons name="location-outline" size={14} color="#64748b" />
                  <Text style={styles.eventLocation} numberOfLines={1}>
                    {ev.location || 'Barangay Hall'}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 20, paddingBottom: 32, gap: 14 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  pageTitle: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
  list: { gap: 12 },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 16,
    gap: 10,
  },
  eventTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  eventLocation: { fontSize: 13, color: '#64748b' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  emptySub: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  inlineBackBtn: {
    alignSelf: 'flex-start',
    padding: 6,
    marginLeft: -6,
    marginBottom: 2,
  },
  selectedCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 18,
  },
  selectedTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  detailText: { fontSize: 13, color: '#64748b' },
  infoBox: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    padding: 12,
    gap: 10,
  },
  infoItem: { gap: 2 },
  infoDivider: { height: 1, backgroundColor: '#e2e8f0' },
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#64748b',
  },
  infoValue: { fontSize: 13, fontWeight: '600', color: '#1c35d6' },
  fineValue: { fontSize: 15, fontWeight: '700', color: '#dc2626' },
  modeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#64748b',
    marginTop: 18,
    marginBottom: 8,
  },
  modeToggleRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
  },
  modeBtnActiveIn: { backgroundColor: '#15803d', borderColor: '#15803d' },
  modeBtnActiveOut: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  modeBtnText: { fontSize: 14, fontWeight: '700', color: '#334155' },
  modeBtnTextActive: { color: '#ffffff' },
  startScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1c35d6',
    borderRadius: 8,
    paddingVertical: 14,
  },
  startScanText: { fontSize: 15, fontWeight: '600', color: '#ffffff' },
  endEventBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    paddingVertical: 13,
  },
  endEventText: { fontSize: 14, fontWeight: '600', color: '#dc2626' },
  cameraContainer: { flex: 1, backgroundColor: '#0f172a' },
  cameraTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#0f172a',
  },
  cameraBackBtn: {
    padding: 6,
  },
  modePill: {
    backgroundColor: '#1c35d6',
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  camera: { flex: 1 },
  cameraFooter: {
    backgroundColor: '#0f172a',
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  cameraEventTitle: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  cameraHint: { color: '#cbd5e1', fontSize: 12 },
  resultBanner: {
    width: '100%',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  resultSuccess: { backgroundColor: '#15803d' },
  resultError: { backgroundColor: '#dc2626' },
  resultTitle: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  resultMsg: { color: '#ffffff', fontSize: 13, marginTop: 2, textAlign: 'center' },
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  modalBody: {
    fontSize: 13,
    lineHeight: 20,
    color: '#475569',
  },
  boldText: { fontWeight: '700', color: '#0f172a' },
  fineTextBold: { fontWeight: '700', color: '#dc2626' },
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
  confirmEndBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#dc2626',
    minWidth: 100,
    alignItems: 'center',
  },
  confirmEndBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
});
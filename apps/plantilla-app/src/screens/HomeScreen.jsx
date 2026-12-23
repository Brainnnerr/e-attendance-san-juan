import { Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

function getWarayGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Maupay nga aga';
  if (hour >= 12 && hour < 13) return 'Maupay nga udto';
  if (hour >= 13 && hour < 18) return 'Maupay nga kulop';
  return 'Maupay nga gab-e';
}

export default function HomeScreen({
  member,
  totalFine = 0,
  activities = [],
  refreshing = false,
  onRefresh,
}) {
  const greeting = getWarayGreeting();
  const fullName = member?.full_name || 'Personnel';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={['#1c35d6']}
          tintColor="#1c35d6"
        />
      }
    >
      {/* Greeting Header */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>{greeting},</Text>
          <Text style={styles.userName} numberOfLines={1}>
            {fullName}
          </Text>
          {member?.category ? (
            <Text style={styles.userRole}>{member.category}</Text>
          ) : null}
        </View>
        <Image
          source={require('../../assets/sj-logo-bg.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      {/* Total Fine Card (matching Login #1c35d6) */}
      <View style={styles.fineCard}>
        <View style={styles.fineTopRow}>
          <View style={styles.fineLabelWrap}>
            <View style={styles.fineIconBadge}>
              <Ionicons name="wallet-outline" size={18} color="#ffffff" />
            </View>
            <Text style={styles.fineLabel}>TOTAL FINE</Text>
          </View>
          <Ionicons name="receipt-outline" size={20} color="rgba(255,255,255,0.65)" />
        </View>
        <Text style={styles.fineAmount}>
          ₱{Number(totalFine).toLocaleString('en-PH', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </Text>
        <Text style={styles.fineSub}>
          {Number(totalFine) > 0 ? 'Unpaid attendance penalties' : 'No pending penalties'}
        </Text>
      </View>

      {/* Activities Header */}
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleWrap}>
          <Ionicons name="list-outline" size={18} color="#1c35d6" />
          <Text style={styles.sectionTitle}>Activities</Text>
        </View>
        <Text style={styles.sectionCount}>{activities.length} total</Text>
      </View>

      {/* Activities List */}
      {activities.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="calendar-outline" size={24} color="#64748b" />
          </View>
          <Text style={styles.emptyTitle}>No activities yet</Text>
          <Text style={styles.emptyText}>Your attendance logs will appear here.</Text>
        </View>
      ) : (
        <View style={styles.activitiesList}>
          {activities.map((item, index) => {
            const hasIn = Boolean(item.time_in);
            const hasOut = Boolean(item.time_out);
            const isPresent = hasIn && hasOut;
            const isIncomplete = (hasIn || hasOut) && !isPresent;

            const badgeLabel = isPresent
              ? 'Present'
              : isIncomplete
              ? 'Incomplete'
              : 'Absent';

            return (
              <View key={item.id ?? index} style={styles.activityCard}>
                {/* Top row: Icon + Title/Date + Status badge */}
                <View style={styles.activityTop}>
                  <View
                    style={[
                      styles.activityIconBadge,
                      isPresent
                        ? styles.presentIconBg
                        : isIncomplete
                        ? styles.incompleteIconBg
                        : styles.absentIconBg,
                    ]}
                  >
                    <Ionicons
                      name={
                        isPresent
                          ? 'calendar-outline'
                          : isIncomplete
                          ? 'time-outline'
                          : 'alert-circle-outline'
                      }
                      size={20}
                      color={
                        isPresent
                          ? '#1c35d6'
                          : isIncomplete
                          ? '#d97706'
                          : '#dc2626'
                      }
                    />
                  </View>

                  <View style={styles.activityTitleWrap}>
                    <Text style={styles.activityTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    {item.date ? (
                      <View style={styles.dateRow}>
                        <Ionicons name="time-outline" size={12} color="#64748b" />
                        <Text style={styles.activityDate}>{item.date}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      isPresent
                        ? styles.presentBadge
                        : isIncomplete
                        ? styles.incompleteBadge
                        : styles.absentBadge,
                    ]}
                  >
                    <Ionicons
                      name={
                        isPresent
                          ? 'checkmark-circle'
                          : isIncomplete
                          ? 'warning'
                          : 'close-circle'
                      }
                      size={13}
                      color={
                        isPresent
                          ? '#15803d'
                          : isIncomplete
                          ? '#b45309'
                          : '#b91c1c'
                      }
                    />
                    <Text
                      style={[
                        styles.statusText,
                        isPresent
                          ? styles.presentText
                          : isIncomplete
                          ? styles.incompleteText
                          : styles.absentText,
                      ]}
                    >
                      {badgeLabel}
                    </Text>
                  </View>
                </View>

                {/* Bottom row: Time In / Time Out */}
                {(isPresent || isIncomplete) && (
                  <>
                    <View style={styles.timeRow}>
                      <View style={styles.timeBox}>
                        <View style={styles.timeLabelRow}>
                          <Ionicons name="log-in-outline" size={14} color="#15803d" />
                          <Text style={styles.timeLabel}>TIME IN</Text>
                        </View>
                        <Text style={styles.timeValue}>{item.time_in || '—'}</Text>
                      </View>

                      <View style={styles.timeDivider} />

                      <View style={styles.timeBox}>
                        <View style={styles.timeLabelRow}>
                          <Ionicons name="log-out-outline" size={14} color="#dc2626" />
                          <Text style={styles.timeLabel}>TIME OUT</Text>
                        </View>
                        <Text style={styles.timeValue}>{item.time_out || '—'}</Text>
                      </View>
                    </View>

                    {isIncomplete && (
                      <Text
                        style={[
                          styles.incompleteNote,
                          item.is_closed && styles.incompleteNoteClosed,
                        ]}
                      >
                        {item.is_closed
                          ? 'Activity ended. Incomplete attendance has been fined.'
                          : 'Complete both Time In and Time Out to avoid a fine.'}
                      </Text>
                    )}
                  </>
                )}
              </View>
            );
          })}
        </View>
      )}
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  greeting: {
    fontSize: 14,
    fontWeight: '500',
    color: '#64748b',
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2,
  },
  userRole: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1c35d6',
    marginTop: 2,
  },
  logo: {
    width: 48,
    height: 48,
  },
  fineCard: {
    backgroundColor: '#1c35d6',
    borderRadius: 10,
    padding: 20,
    marginBottom: 24,
  },
  fineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  fineLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fineIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fineLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.9)',
  },
  fineAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: '#ffffff',
  },
  fineSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  activitiesList: {
    gap: 12,
  },
  activityCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 16,
  },
  activityTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  activityIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presentIconBg: {
    backgroundColor: '#eef2ff',
  },
  incompleteIconBg: {
    backgroundColor: '#fef3c7',
  },
  absentIconBg: {
    backgroundColor: '#fef2f2',
  },
  activityTitleWrap: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  activityDate: {
    fontSize: 12,
    color: '#64748b',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  presentBadge: {
    backgroundColor: '#dcfce7',
  },
  incompleteBadge: {
    backgroundColor: '#fef3c7',
  },
  absentBadge: {
    backgroundColor: '#fee2e2',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  presentText: {
    color: '#15803d',
  },
  incompleteText: {
    color: '#b45309',
  },
  absentText: {
    color: '#b91c1c',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  timeBox: {
    flex: 1,
  },
  timeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  timeDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 14,
  },
  timeLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#64748b',
  },
  timeValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  incompleteNote: {
    fontSize: 11,
    fontWeight: '600',
    color: '#b45309',
    marginTop: 8,
  },
  incompleteNoteClosed: {
    color: '#b91c1c',
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingVertical: 30,
    alignItems: 'center',
    gap: 6,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  emptyText: {
    fontSize: 12,
    color: '#64748b',
  },
});
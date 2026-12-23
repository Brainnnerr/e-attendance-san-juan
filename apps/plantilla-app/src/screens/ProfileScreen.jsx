import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';

function InfoRow({ icon, label, value, isLast }) {
  return (
    <View style={[styles.row, !isLast && styles.rowBorder]}>
      <View style={styles.rowIconWrap}>
        <Ionicons name={icon} size={18} color="#1c35d6" />
      </View>
      <View style={styles.rowContent}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value || '—'}</Text>
      </View>
    </View>
  );
}

export default function ProfileScreen({ member, onAvatarChange }) {
  const [avatarUri, setAvatarUri] = useState(member?.avatar_url || null);
  const [uploading, setUploading] = useState(false);
  const isActive = member?.is_active !== false;
  const qrValue = member?.plantilla_code || 'SJ-0000';

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        'Please allow photo library access to update your profile picture.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    if (!asset.base64) {
      Alert.alert('Upload Failed', 'Could not read image data.');
      return;
    }

    setAvatarUri(asset.uri);
    setUploading(true);

    try {
      const ext = (asset.fileName?.split('.').pop() || 'jpg').toLowerCase();
      const contentType = asset.mimeType || `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      const filePath = `${qrValue.toUpperCase()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, decode(asset.base64), {
          contentType,
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

      const { data: updatedMember, error: rpcError } = await supabase.rpc(
        'update_plantilla_avatar',
        {
          p_plantilla_code: qrValue,
          p_avatar_url: publicUrl,
        }
      );

      if (rpcError) throw rpcError;

      setAvatarUri(publicUrl);
      onAvatarChange?.(updatedMember);
      Alert.alert('Updated', 'Profile picture saved.');
    } catch (err) {
      console.log('[AVATAR UPLOAD ERROR]', err);
      setAvatarUri(member?.avatar_url || null);
      Alert.alert('Upload Failed', err?.message || 'Could not save profile picture.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>Profile</Text>

      {/* Profile Header with Editable Avatar */}
      <View style={styles.profileCard}>
        <TouchableOpacity
          style={styles.avatarWrap}
          activeOpacity={0.8}
          onPress={handlePickImage}
          disabled={uploading}
        >
          <Image
            source={
              avatarUri
                ? { uri: avatarUri }
                : require('../../assets/sj-logo-bg.png')
            }
            style={styles.avatar}
            resizeMode={avatarUri ? 'cover' : 'contain'}
          />
          {uploading && (
            <View style={styles.uploadingOverlay}>
              <ActivityIndicator color="#ffffff" />
            </View>
          )}
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={14} color="#ffffff" />
          </View>
        </TouchableOpacity>

        <Text style={styles.name}>{member?.full_name || 'Personnel'}</Text>
        <Text style={styles.role}>{member?.category || 'Barangay Personnel'}</Text>

        <TouchableOpacity
          style={styles.changePhotoBtn}
          activeOpacity={0.7}
          onPress={handlePickImage}
          disabled={uploading}
        >
          <Ionicons name="image-outline" size={14} color="#1c35d6" />
          <Text style={styles.changePhotoText}>
            {uploading ? 'Uploading...' : 'Update Profile Picture'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Personal QR Code Card (same as Admin) */}
      <View style={styles.qrCard}>
        <View style={styles.qrHeaderRow}>
          <Ionicons name="qr-code-outline" size={16} color="#1c35d6" />
          <Text style={styles.qrHeader}>PERSONAL QR ID</Text>
        </View>

        <View style={styles.qrBox}>
          <QRCode
            value={qrValue}
            size={190}
            ecl="H"
            logo={require('../../assets/sj-logo-bg.png')}
            logoSize={38}
            logoBackgroundColor="#ffffff"
            logoBorderRadius={6}
            backgroundColor="#ffffff"
            color="#0f172a"
          />
        </View>

        <Text style={styles.qrCodeText}>{qrValue}</Text>
        <Text style={styles.qrHint}>
          Present this QR code to the scanner for attendance.
        </Text>
      </View>

      {/* Plantilla Details */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>PLANTILLA DETAILS</Text>
        <InfoRow
          icon="id-card-outline"
          label="Plantilla ID"
          value={member?.plantilla_code}
        />
        <InfoRow
          icon="person-outline"
          label="Full Name"
          value={member?.full_name}
        />
        <InfoRow
          icon="briefcase-outline"
          label="Category / Position"
          value={member?.category}
        />
        <InfoRow
          icon={isActive ? 'checkmark-circle-outline' : 'close-circle-outline'}
          label="Account Status"
          value={isActive ? 'Active' : 'Inactive'}
          isLast
        />
      </View>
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
  profileCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    borderColor: '#1c35d6',
    backgroundColor: '#f8fafc',
  },
  uploadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 46,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1c35d6',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
  },
  role: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748b',
    marginTop: 2,
  },
  changePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#eef2ff',
  },
  changePhotoText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1c35d6',
  },
  qrCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  qrHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  qrHeader: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#1c35d6',
  },
  qrBox: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  qrCodeText: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#0f172a',
  },
  qrHint: {
    marginTop: 4,
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  cardTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#64748b',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  rowIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowContent: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 2,
  },
  rowValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
});
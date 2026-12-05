import React, { useState } from 'react';
import { ActivityIndicator, Image, Modal, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ASSETS, imageSource } from '../assets';
import { colors } from '../theme';
import { Avatar } from './UI';

export function coverSource(uri) {
  return imageSource(uri) ?? ASSETS.dalat_mist;
}

export function ProfileCoverImage({ source }) {
  return (
    <>
      <Image source={source} style={s.coverImage} />
      <View pointerEvents="none" style={s.coverShade} />
    </>
  );
}

export default function ProfilePhotos({ profile, onLogout }) {
  const [photo, setPhoto] = useState(null);
  const cover = coverSource(profile.cover);
  const avatar = imageSource(profile.avatar);
  return (
    <View>
      <View style={s.cover}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Xem ảnh bìa"
          onPress={() => setPhoto({ source: cover, title: 'Ảnh bìa' })}
        >
          <ProfileCoverImage source={cover} />
        </TouchableOpacity>
        {onLogout ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đăng xuất" style={s.logoutBtn} onPress={onLogout}>
            <Ionicons name="log-out-outline" size={20} color="#fff" />
          </TouchableOpacity>
        ) : null}
      </View>
      <TouchableOpacity
        style={s.avatarRing}
        disabled={!avatar}
        accessible={!!avatar}
        accessibilityRole="button"
        accessibilityLabel="Xem ảnh đại diện"
        onPress={() => setPhoto({ source: avatar, title: 'Ảnh đại diện' })}
      >
        <Avatar name={profile.name} uri={profile.avatar} size={84} />
      </TouchableOpacity>
      {photo ? <ProfilePhotoViewer photo={photo} onClose={() => setPhoto(null)} /> : null}
    </View>
  );
}

function ProfilePhotoViewer({ photo, onClose }) {
  const [status, setStatus] = useState('loading');
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={s.viewer}>
        <View style={s.viewerHeader}>
          <Text accessibilityRole="header" style={s.viewerTitle}>{photo.title}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đóng ảnh" onPress={onClose} style={s.viewerClose}>
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={s.viewerBody}>
          {status === 'failed' ? (
            <Text accessibilityRole="alert" style={s.viewerTitle}>Không tải được ảnh.</Text>
          ) : (
            <Image
              source={photo.source}
              style={s.viewerImage}
              resizeMode="contain"
              onLoad={() => setStatus('loaded')}
              onError={() => setStatus('failed')}
            />
          )}
          {status === 'loading' ? <ActivityIndicator color="#fff" /> : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  cover: { height: 150, backgroundColor: colors.primary },
  coverImage: { width: '100%', height: '100%' },
  coverShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(27,67,50,0.35)' },
  logoutBtn: { position: 'absolute', top: 12, right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  avatarRing: { alignSelf: 'center', marginTop: -42, padding: 4, backgroundColor: colors.bg, borderRadius: 50 },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  viewerTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  viewerClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  viewerBody: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
});

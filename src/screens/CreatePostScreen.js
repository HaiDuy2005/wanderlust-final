import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, Image, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius } from '../theme';
import { CATEGORIES } from '../theme';
import { useAuth } from '../context/AuthContext';
import { createPost, getPostById } from '../db/postRepo';
import { savePostEdit } from '../sync/sync';
import { NetworkError } from '../sync/supabase';
import { imageSource } from '../assets';
import { Button, Field, StarRating, Chip, Loading, EmptyState } from '../components/UI';
import AddressPicker from '../components/AddressPicker';
import MapPreview from '../components/MapPreview';
import { hasMapCoordinate } from '../utils/maps';
import { pickImages, takePhoto, compressImage, persistImage, getCurrentPlace, MAX_IMAGES } from '../utils/media';
import { formatBytes, formatCoord, formatDate, toISODate } from '../utils/format';
import { notify } from '../utils/notify';

const EMPTY_GPS = { latitude: null, longitude: null, address: null };
const GPS_MESSAGES = {
  denied: 'Chưa được cấp quyền vị trí. Bạn có thể nhập địa chỉ để ghim vị trí.',
  disabled: 'Dịch vụ vị trí đang tắt. Hãy bật GPS hoặc nhập địa chỉ.',
  error: 'Không lấy được vị trí hiện tại. Hãy thử lại hoặc nhập địa chỉ.',
};

export default function CreatePostScreen({ navigation }) {
  return <PostForm navigation={navigation} />;
}

export function EditPostScreen({ navigation, route }) {
  const { user } = useAuth();
  const { id } = route.params;
  const [post, setPost] = useState(undefined);

  useEffect(() => {
    let active = true;
    getPostById(id, user.id).then((result) => {
      if (active) setPost(result?.user_id === user.id ? result : null);
    }).catch(() => {
      if (active) setPost(null);
    });
    return () => { active = false; };
  }, [id, user.id]);

  if (post === undefined) return <Loading />;
  if (!post) {
    return (
      <SafeAreaView style={s.safe}>
        <EmptyState icon="alert-circle-outline" title="Không mở được bài viết để chỉnh sửa"
          action={<Button title="Quay lại" onPress={() => navigation.goBack()} />} />
      </SafeAreaView>
    );
  }
  return <PostForm key={post.id} navigation={navigation} post={post} />;
}

function PostForm({ navigation, post }) {
  const { user, bump, syncNow } = useAuth();
  const editing = !!post;
  const [title, setTitle] = useState(post?.title ?? '');
  const [content, setContent] = useState(post?.content ?? '');
  const [destination, setDestination] = useState(post?.destination ?? '');
  const [category, setCategory] = useState(post?.category ?? 'thiennhien');
  const [rating, setRating] = useState(post?.rating ?? 0);
  const [date, setDate] = useState(() => {
    if (!post) return new Date();
    const saved = new Date(`${post.travel_date}T00:00:00`);
    return Number.isNaN(saved.getTime()) ? null : saved;
  });
  const [showDate, setShowDate] = useState(false);
  const [photos, setPhotos] = useState(() => post?.images.map((uri, index) => ({ id: `saved-${index}`, uri, saved: true })) ?? []);
  const [photoDenied, setPhotoDenied] = useState(false);
  const [gps, setGps] = useState(() => post ? {
    latitude: post.latitude, longitude: post.longitude, address: post.address,
  } : EMPTY_GPS);
  const [errors, setErrors] = useState({});
  const [publishing, setPublishing] = useState(false);
  const savingEdit = useRef(false);

  const [gpsStatus, setGpsStatus] = useState('idle');
  const [manualEntry, setManualEntry] = useState(false);
  const gpsRequest = useRef(null);
  const waitingForLocation = manualEntry || gpsStatus === 'detecting';

  useEffect(() => () => { gpsRequest.current = null; }, []);

  const detectLocation = async () => {
    if (gpsRequest.current) return;
    setManualEntry(false);
    setGpsStatus('detecting');

    const request = {};
    gpsRequest.current = request;
    let timer;
    try {
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => resolve({ status: 'error' }), 20000);
      });
      const result = await Promise.race([getCurrentPlace(), timeout]);
      if (gpsRequest.current !== request) return;
      if (result.status === 'ok' && hasMapCoordinate(result)) {
        const { latitude, longitude, address } = result;
        setGps({ latitude, longitude, address });
        setGpsStatus('idle');
      } else {
        setGpsStatus(result.status === 'ok' ? 'error' : result.status);
      }
    } finally {
      clearTimeout(timer);
      if (gpsRequest.current === request) gpsRequest.current = null;
    }
  };

  const openAddressPicker = () => {
    gpsRequest.current = null;
    setGpsStatus('idle');
    setManualEntry(true);
  };

  const confirmAddress = ({ latitude, longitude, address, approximate }) => {
    setGps({ latitude, longitude, address, approximate });
    setManualEntry(false);
  };

  // ---------- Ảnh (expo-image-picker + expo-image-manipulator) ----------
  const addAssets = async (assets) => {
    const placeholders = assets.map((a, i) => ({ id: `${Date.now()}-${i}`, uri: a.uri, processing: true }));
    setPhotos((p) => [...p, ...placeholders]);
    await Promise.all(
      assets.map(async (asset, i) => {
        const id = placeholders[i].id;
        try {
          const out = await compressImage(asset);
          setPhotos((p) => p.map((x) => (x.id === id ? { ...x, ...out, processing: false } : x)));
        } catch {
          setPhotos((p) => p.filter((x) => x.id !== id));
          notify('Không xử lý được một ảnh.');
        }
      })
    );
  };

  const onPick = async () => {
    const left = MAX_IMAGES - photos.length;
    if (left <= 0) return notify(`Tối đa ${MAX_IMAGES} ảnh.`);
    const { denied, assets } = await pickImages(left);
    setPhotoDenied(denied);
    if (assets.length) {
      setErrors((e) => ({ ...e, photos: undefined }));
      addAssets(assets);
    }
  };

  const onCamera = async () => {
    if (photos.length >= MAX_IMAGES) return notify(`Tối đa ${MAX_IMAGES} ảnh.`);
    const { denied, assets } = await takePhoto();
    setPhotoDenied(denied);
    if (assets.length) {
      setErrors((e) => ({ ...e, photos: undefined }));
      addAssets(assets);
    }
  };

  const removePhoto = (id) => setPhotos((p) => p.filter((x) => x.id !== id));

  const busy = photos.some((p) => p.processing);
  const totalOriginal = photos.reduce((n, p) => n + (p.originalSize || 0), 0);
  const totalCompressed = photos.reduce((n, p) => n + (p.compressedSize || 0), 0);

  // ---------- Đăng bài ----------
  const validate = () => {
    const e = {};
    if (title.trim().length < 3 && (!post || title !== post.title)) e.title = 'Vui lòng nhập tiêu đề (tối thiểu 3 ký tự).';
    if (content.trim().length < 10 && (!post || content !== post.content)) e.content = 'Nhật ký cần ít nhất 10 ký tự.';
    if (!destination.trim() && (!post || destination !== post.destination)) e.destination = 'Vui lòng nhập tên điểm đến.';
    if (photos.length === 0 && (!post || post.images.length > 0)) e.photos = 'Hãy thêm ít nhất một ảnh.';
    if (rating === 0 && (!post || rating !== post.rating)) e.rating = 'Hãy đánh giá điểm đến từ 1 đến 5 sao.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const reset = () => {
    setTitle('');
    setContent('');
    setDestination('');
    setCategory('thiennhien');
    setRating(0);
    setDate(new Date());
    setPhotos([]);
    setErrors({});
    setGps(EMPTY_GPS);
    setGpsStatus('idle');
  };

  const publish = async () => {
    if (waitingForLocation || publishing) return;
    if (busy) return notify('Ảnh đang được xử lý, vui lòng đợi một chút.');
    if (!validate()) return;
    setPublishing(true);
    try {
      // chép ảnh đã nén vào thư mục lưu trữ lâu dài của app
      const saved = [];
      for (const p of photos) saved.push(await persistImage(p.uri));
      await createPost({
        userId: user.id,
        title: title.trim(),
        content: content.trim(),
        destination: destination.trim(),
        category,
        rating,
        travelDate: toISODate(date),
        latitude: gps.latitude,
        longitude: gps.longitude,
        address: gps.address,
        images: saved,
      });
      bump();
      reset();
      // đẩy ảnh + bài viết lên máy chủ để các máy khác cùng thấy
      const res = await syncNow();
      if (!res || res.pending > 0) notify('Đã lưu trên máy. Bài sẽ tự đồng bộ khi có Internet.');
      else notify('Đã đăng bài viết thành công!');
      navigation.navigate('Trang chủ');
    } catch (e) {
      Alert.alert('Lỗi', 'Không đăng được bài viết. Vui lòng thử lại.');
    } finally {
      setPublishing(false);
    }
  };

  const saveEdits = async () => {
    if (savingEdit.current || waitingForLocation) return;
    if (busy) return notify('Ảnh đang được xử lý, vui lòng đợi một chút.');
    if (!validate()) return;

    const entered = {
      title, content, destination, category, rating,
      travel_date: date ? toISODate(date) : post.travel_date,
      latitude: gps.latitude, longitude: gps.longitude, address: gps.address,
    };
    const changes = Object.fromEntries(Object.entries(entered).filter(([key, value]) => value !== post[key]));
    for (const key of ['title', 'content', 'destination']) {
      if (key in changes) changes[key] = changes[key].trim();
    }
    const photosChanged = photos.length !== post.images.length || photos.some((p, index) => p.uri !== post.images[index]);
    if (!photosChanged && Object.keys(changes).length === 0) return navigation.goBack();

    savingEdit.current = true;
    setPublishing(true);
    try {
      if (photosChanged) {
        changes.images = [];
        for (const photo of photos) changes.images.push(photo.saved ? photo.uri : await persistImage(photo.uri));
      }
      const result = await savePostEdit(user, post.id, changes);
      bump();
      if (result.pending) {
        syncNow();
        notify('Đã lưu chỉnh sửa trên máy. Bài sẽ đồng bộ khi có Internet.');
      } else {
        notify('Đã lưu chỉnh sửa bài viết.');
      }
      if (navigation.isFocused()) navigation.goBack();
    } catch (error) {
      if (navigation.isFocused()) {
        const message = error instanceof NetworkError
          ? 'Cần kết nối Internet để cập nhật bài đã đăng. Vui lòng thử lại.'
          : error?.message || 'Không lưu được chỉnh sửa. Vui lòng thử lại.';
        Alert.alert('Không lưu được bài viết', message);
      }
    } finally {
      savingEdit.current = false;
      setPublishing(false);
    }
  };

  const submit = editing ? saveEdits : publish;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        {editing ? (
          <View style={s.editHeading}>
            <TouchableOpacity onPress={() => navigation.goBack()} disabled={publishing} accessibilityRole="button" accessibilityLabel="Quay lại" style={s.back}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={s.headerTitle}>Chỉnh sửa bài viết</Text>
          </View>
        ) : <Text style={s.headerTitle}>Tạo bài viết</Text>}
        <TouchableOpacity onPress={submit} disabled={publishing || waitingForLocation} style={[s.publish, (publishing || waitingForLocation) && { opacity: 0.6 }]}>
          {publishing ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.publishText}>{editing ? 'Lưu' : 'Đăng'}</Text>}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView pointerEvents={editing && publishing ? 'none' : 'auto'} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={s.kicker}>CÂU CHUYỆN CỦA BẠN</Text>
          <Field label="Tiêu đề" value={title} onChangeText={setTitle} placeholder="Đặt tên cho hành trình" error={errors.title} maxLength={80} />
          <Field label="Nhật ký hành trình" value={content} onChangeText={setContent} placeholder="Kể lại những điều bạn thấy, nghe và cảm nhận..." multiline error={errors.content} />
          <Field label="Điểm đến" value={destination} onChangeText={setDestination} placeholder="Ví dụ: Đà Lạt, Lâm Đồng" error={errors.destination} />

          <Text style={s.label}>Loại hình</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
            {CATEGORIES.filter((c) => c.key !== 'all').map((c) => (
              <Chip key={c.key} label={c.label} active={category === c.key} onPress={() => setCategory(c.key)} />
            ))}
          </ScrollView>

          {/* ---- Hình ảnh ---- */}
          <Text style={s.kicker}>HÌNH ẢNH</Text>
          <Text style={s.hint}>
            Tối đa {MAX_IMAGES} ảnh · ảnh được tự động nén (JPEG 70%, rộng tối đa 1080px)
          </Text>
          <View style={s.pickRow}>
            <TouchableOpacity style={s.pickBox} onPress={onPick} activeOpacity={0.8}>
              <Ionicons name="images-outline" size={26} color={colors.primary} />
              <Text style={s.pickText}>Chọn từ thư viện</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.pickBox} onPress={onCamera} activeOpacity={0.8}>
              <Ionicons name="camera-outline" size={26} color={colors.primary} />
              <Text style={s.pickText}>Chụp ảnh</Text>
            </TouchableOpacity>
          </View>
          {errors.photos ? <Text style={s.error}>{errors.photos}</Text> : null}

          {photoDenied && (
            <View style={s.warn}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.error} />
              <Text style={s.warnText}>Wanderlust chưa được cấp quyền truy cập ảnh/camera.</Text>
              <TouchableOpacity onPress={() => Linking.openSettings()}>
                <Text style={s.warnLink}>Mở cài đặt</Text>
              </TouchableOpacity>
            </View>
          )}

          {photos.length > 0 && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
                {photos.map((p, idx) => (
                  <View key={p.id} style={s.thumbWrap}>
                    <Image source={p.saved ? imageSource(p.uri) : { uri: p.uri }} style={s.thumb} />
                    {p.processing && (
                      <View style={s.thumbOverlay}>
                        <ActivityIndicator color="#fff" />
                        <Text style={{ color: '#fff', fontSize: 10, marginTop: 4 }}>Đang nén...</Text>
                      </View>
                    )}
                    {idx === 0 && !p.processing && (
                      <View style={s.coverBadge}>
                        <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>Ảnh bìa</Text>
                      </View>
                    )}
                    <TouchableOpacity style={s.removeBtn} onPress={() => removePhoto(p.id)} hitSlop={8}>
                      <Ionicons name="close" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
              {(!editing || totalOriginal > 0 || totalCompressed > 0) && <View style={s.sizeBox}>
                <Ionicons name="contract-outline" size={16} color={colors.primary} />
                <Text style={s.sizeText}>
                  {photos.length} ảnh · Gốc {formatBytes(totalOriginal)} → Sau nén {formatBytes(totalCompressed)}
                  {totalOriginal > 0 && totalCompressed > 0 ? ` (giảm ${Math.max(0, Math.round((1 - totalCompressed / totalOriginal) * 100))}%)` : ''}
                </Text>
              </View>}
            </>
          )}

          {/* ---- Đánh giá & ngày ---- */}
          <Text style={[s.kicker, { marginTop: 24 }]}>ĐÁNH GIÁ & THỜI GIAN</Text>
          <Text style={s.label}>Đánh giá điểm đến</Text>
          <StarRating value={rating} onChange={(v) => { setRating(v); setErrors((e) => ({ ...e, rating: undefined })); }} size={32} />
          {errors.rating ? <Text style={s.error}>{errors.rating}</Text> : null}

          <Text style={[s.label, { marginTop: 16 }]}>Ngày đi</Text>
          <TouchableOpacity style={s.dateBtn} onPress={() => setShowDate((v) => !v)}>
            <Ionicons name="calendar-outline" size={20} color={colors.primary} />
            <Text style={s.dateText}>{date ? formatDate(date.toISOString()) : 'Chọn ngày đi'}</Text>
          </TouchableOpacity>
          {showDate && (
            <DateTimePicker
              value={date ?? new Date()}
              mode="date"
              maximumDate={new Date()}
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={(e, d) => {
                if (Platform.OS === 'android') setShowDate(false);
                if (d && e.type !== 'dismissed') setDate(d);
              }}
            />
          )}

          {/* ---- Vị trí GPS ---- */}
          <Text style={[s.kicker, { marginTop: 24 }]}>VỊ TRÍ GPS</Text>
          <GpsPanel gps={gps} status={gpsStatus} onRefresh={detectLocation} />
          {manualEntry ? (
            <AddressPicker initialAddress={gps.address} onConfirm={confirmAddress} onCancel={() => setManualEntry(false)} />
          ) : (
            <Button title="Nhập tên hoặc địa chỉ" icon="search-outline" variant="outline" onPress={openAddressPicker} style={{ marginTop: 8 }} />
          )}
          {editing && hasMapCoordinate(gps) && !waitingForLocation && (
            <Button title="Bỏ vị trí" variant="outline" onPress={() => {
              setGps(EMPTY_GPS);
              setGpsStatus('idle');
            }} style={{ marginTop: 8 }} />
          )}

          <Button title={editing ? 'Lưu chỉnh sửa' : 'Đăng bài viết'} onPress={submit} loading={publishing} disabled={busy || waitingForLocation} style={{ marginTop: 28 }} />
          {busy && <Text style={[s.hint, { textAlign: 'center', marginTop: 8 }]}>Đang nén ảnh, vui lòng đợi...</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function GpsPanel({ gps, status, onRefresh }) {
  const hasLocation = hasMapCoordinate(gps);
  const detecting = status === 'detecting';
  return (
    <View>
      <View style={s.coordRow}>
        <View style={s.coordCell}>
          <Text style={s.coordLabel}>Vĩ độ</Text>
          <Text style={s.coordValue}>{formatCoord(gps.latitude, 'lat')}</Text>
        </View>
        <View style={s.coordCell}>
          <Text style={s.coordLabel}>Kinh độ</Text>
          <Text style={s.coordValue}>{formatCoord(gps.longitude, 'lng')}</Text>
        </View>
      </View>
      {gps.address ? (
        <View style={s.addrRow}>
          <Ionicons name="location" size={16} color={colors.primary} />
          <Text style={s.addrText}>{gps.approximate ? 'Vị trí gần đúng: ' : ''}{gps.address}</Text>
        </View>
      ) : null}
      <MapPreview key={gps.latitude + ',' + gps.longitude} latitude={gps.latitude} longitude={gps.longitude} title={gps.address} height={150} />
      <Button title="Lấy vị trí hiện tại" accessibilityLabel="Lấy vị trí hiện tại" icon="locate" variant="soft" onPress={onRefresh} loading={detecting} style={{ marginTop: 12 }} />
      {(detecting || GPS_MESSAGES[status]) && (
        <Text role="status" accessibilityLiveRegion="polite" style={[s.hint, { marginTop: 8 }]}>
          {detecting ? 'Đang xác định vị trí hiện tại…' : GPS_MESSAGES[status]}
        </Text>
      )}
      {status === 'denied' && Platform.OS !== 'web' && (
        <Button title="Mở cài đặt" variant="outline" onPress={() => Linking.openSettings()} style={{ marginTop: 8 }} />
      )}
      {!hasLocation && status === 'idle' && (
        <Text style={[s.hint, { marginTop: 8 }]}>Chọn cách xác định vị trí để ghim địa điểm vào bài viết.</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { fontSize: 22, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  editHeading: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  back: { width: 40, height: 44, justifyContent: 'center' },
  publish: { backgroundColor: colors.primary, minWidth: 72, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  publishText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  scroll: { padding: 16, paddingBottom: 48 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, color: colors.textMuted, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 8 },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  error: { color: colors.error, fontSize: 12, marginTop: 6 },
  pickRow: { flexDirection: 'row', marginTop: 10 },
  pickBox: { flex: 1, height: 96, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.sage + '66', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  pickText: { marginTop: 6, fontSize: 13, fontWeight: '600', color: colors.primary },
  warn: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', backgroundColor: '#FEF2F2', padding: 12, borderRadius: radius.md, marginTop: 12 },
  warnText: { flex: 1, marginLeft: 8, fontSize: 13, color: colors.error },
  warnLink: { fontWeight: '700', color: colors.error, marginLeft: 8 },
  thumbWrap: { marginRight: 10 },
  thumb: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.sage },
  thumbOverlay: { ...StyleSheet.absoluteFillObject, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  coverBadge: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(27,67,50,0.9)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  removeBtn: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' },
  sizeBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.sage, padding: 10, borderRadius: radius.md, marginTop: 12 },
  sizeText: { flex: 1, marginLeft: 8, fontSize: 12, color: colors.primary, fontWeight: '600' },
  dateBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 48, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14 },
  dateText: { marginLeft: 10, fontSize: 15, color: colors.text },

  coordRow: { flexDirection: 'row', marginBottom: 10 },
  coordCell: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, marginRight: 8, borderWidth: 1, borderColor: colors.border },
  coordLabel: { fontSize: 11, color: colors.textMuted, marginBottom: 2 },
  coordValue: { fontSize: 15, fontWeight: '700', color: colors.text },
  addrRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  addrText: { flex: 1, marginLeft: 6, fontSize: 13, color: colors.text, lineHeight: 19 },
});

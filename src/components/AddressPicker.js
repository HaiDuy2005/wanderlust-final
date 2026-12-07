import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../theme';
import { searchAddresses } from '../utils/geocoding';
import MapPreview from './MapPreview';
import { Button, Field } from './UI';

const SUGGESTION_DELAY_MS = 700;

export default function AddressPicker({ initialAddress, onConfirm, onCancel }) {
  const [query, setQuery] = useState(initialAddress || '');
  const [matches, setMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const debounce = useRef(null);

  useEffect(() => () => {
    clearTimeout(debounce.current);
    request.current?.abort();
    request.current = null;
  }, []);

  const search = useCallback(async (text, suggestions) => {
    const keyword = text.trim();
    if (keyword.length < 3) {
      if (!suggestions) setError('Nhập địa chỉ hoặc tên địa điểm.');
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setSearching(true);
    setError('');
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const results = await searchAddresses(keyword, controller.signal, { suggestions });
      if (controller.signal.aborted) throw new Error('Address lookup cancelled');
      if (request.current !== controller) return;
      setMatches(results);
      if (results.length === 0) setError('Chưa có kết quả phù hợp. Thử tên đầy đủ, kèm phường hoặc tỉnh/thành.');
    } catch {
      if (request.current === controller) {
        setError('Chưa tìm được địa điểm. Hãy kiểm tra kết nối rồi thử lại.');
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setSearching(false);
      }
    }
  }, []);

  const updateQuery = (value) => {
    clearTimeout(debounce.current);
    request.current?.abort();
    request.current = null;
    setQuery(value);
    setMatches([]);
    setSelected(null);
    setSearching(false);
    setError('');
    debounce.current = setTimeout(() => search(value, true), SUGGESTION_DELAY_MS);
  };

  const submitSearch = () => {
    clearTimeout(debounce.current);
    request.current?.abort();
    request.current = null;
    setSelected(null);
    search(query, false);
  };

  const preview = (match) => {
    Keyboard.dismiss();
    setSelected(match);
  };

  return (
    <View style={s.panel}>
      <Field
        label="Tên địa điểm hoặc địa chỉ"
        accessibilityLabel="Tên địa điểm hoặc địa chỉ"
        placeholder="Ví dụ: Trường THPT Cà Mau"
        value={query}
        onChangeText={updateQuery}
        onSubmitEditing={submitSearch}
        returnKeyType="search"
        maxLength={200}
        error={error}
        style={s.field}
      />
      <View style={s.actions}>
        <Button title="Tìm địa điểm" icon="search-outline" onPress={submitSearch} loading={searching} style={s.search} />
        <Button title="Hủy" variant="outline" onPress={onCancel} />
      </View>
      {selected ? (
        <View style={s.preview}>
          {selected.name ? <Text style={s.placeName}>{selected.name}</Text> : null}
          <Text style={s.address}>{selected.address}</Text>
          {selected.approximate ? <Text style={s.hint}>Vị trí gần đúng · chưa khớp số nhà</Text> : null}
          <View style={s.previewMap}>
            <MapPreview latitude={selected.latitude} longitude={selected.longitude} title={selected.name || selected.address} height={150} />
          </View>
          <View style={s.actions}>
            <Button title="Dùng vị trí này" onPress={() => onConfirm(selected)} style={s.search} />
            <Button title="Chọn lại" variant="outline" onPress={() => setSelected(null)} />
          </View>
        </View>
      ) : matches.map((match) => (
        <TouchableOpacity
          key={match.key}
          accessibilityRole="button"
          accessibilityLabel={'Xem vị trí: ' + [match.name, match.address].filter(Boolean).join(', ') + (match.approximate ? ', vị trí gần đúng' : '')}
          onPress={() => preview(match)}
          style={s.result}
        >
          <Ionicons name="location-outline" color={colors.primary} size={20} />
          <View style={s.resultText}>
            {match.name ? <Text style={s.placeName}>{match.name}</Text> : null}
            <Text style={s.address}>{match.address}</Text>
            <Text style={s.hint}>{match.approximate ? 'Vị trí gần đúng · chưa khớp số nhà' : 'Xem trên bản đồ'}</Text>
          </View>
        </TouchableOpacity>
      ))}
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => {})}
        style={s.credit}
      >
        Dữ liệu địa chỉ © OpenStreetMap
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { marginTop: 12, padding: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md },
  field: { marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  search: { flex: 1 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopColor: colors.border, borderTopWidth: 1, paddingVertical: 12, marginTop: 8 },
  resultText: { flex: 1 },
  preview: { marginTop: 12 },
  previewMap: { marginVertical: 10 },
  placeName: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 3 },
  address: { color: colors.text, fontSize: 14 },
  hint: { color: colors.primary, fontSize: 12, marginTop: 4 },
  credit: { color: colors.textMuted, fontSize: 11, textDecorationLine: 'underline', marginTop: 10 },
});

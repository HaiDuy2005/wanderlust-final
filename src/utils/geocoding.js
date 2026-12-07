import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { normalizeText } from './format';
import { hasMapCoordinate } from './maps';

const SEARCH_URL = process.env.EXPO_PUBLIC_PHOTON_URL || 'https://photon.komoot.io/api';
const HOUSE_NUMBER = /^\d+[\p{L}]?(?:[/-]\d+[\p{L}]?)*(?=[\s,])/u;

// Address: https://bdu.edu.vn/contact/
// Campus center (09°11′11″N, 105°09′53″E): https://tulieuvankien.dangcongsan.vn/upload/3000006/20251024/fe79295fe3256941dbab1d585140fda0TT-10-BTNMT.pdf#page=7
const BDU_CA_MAU = {
  key: 'bdu-ca-mau',
  name: 'Trường Đại học Bình Dương – Phân hiệu Cà Mau',
  address: 'Số 3 Lê Thị Riêng, phường Tân Thành, Cà Mau',
  latitude: 9 + 11 / 60 + 11 / 3600,
  longitude: 105 + 9 / 60 + 53 / 3600,
};

// Address: https://thuvienphapluat.vn/van-ban/Cong-nghe-thong-tin/Quyet-dinh-1220-QD-UBND-2025-Ma-dinh-danh-dien-tu-cac-co-quan-don-vi-dia-phuong-Ca-Mau-671491.aspx
// Campus pin: https://vietnam.worldplaces.me/vi/view-place/73358046-truong-thpt-ca-mau.html
const THPT_CA_MAU = {
  key: 'thpt-ca-mau',
  name: 'Trường THPT Cà Mau',
  address: '41 Phan Đình Phùng, phường An Xuyên, Cà Mau',
  latitude: 9.17941,
  longitude: 105.14556,
};

function expandSchoolTerms(text) {
  return text
    .replace(/\bthpt\b/gi, 'trung học phổ thông')
    .replace(/\bthcs\b/gi, 'trung học cơ sở')
    .replace(/(^|\s)(?:đh|dh)(?=\s|$)/gi, '$1đại học');
}

function searchTerms(text) {
  return normalizeText(expandSchoolTerms(text.normalize('NFC'))).match(/[\p{L}\p{N}]+/gu) ?? [];
}

function matchKnownPlaces(normalizedName) {
  const name = normalizedName
    .replace(/\bphan hieu\b/g, '')
    .replace(/\btai\b/g, '')
    .replace(/^truong\b/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 3) return { places: [], exact: false };

  const schoolAlias = 'trung hoc pho thong ca mau';
  const universityAliases = ['dai hoc binh duong ca mau', 'bdu ca mau'];
  if (name === schoolAlias) return { places: [THPT_CA_MAU], exact: true };
  if (universityAliases.includes(name)) return { places: [BDU_CA_MAU], exact: true };

  return {
    places: [
      ...(schoolAlias.startsWith(name) ? [THPT_CA_MAU] : []),
      ...(universityAliases.some((alias) => alias.startsWith(name)) ? [BDU_CA_MAU] : []),
    ],
    exact: false,
  };
}

async function fetchMatches(query, signal) {
  const response = await fetch(SEARCH_URL + '?limit=6&q=' + encodeURIComponent(query), { signal });
  if (!response.ok) throw new Error('Address lookup failed');
  const result = await response.json();
  if (!Array.isArray(result.features)) throw new Error('Invalid address lookup response');
  return result.features;
}

async function searchOpenStreetMap(query, houseNumber, signal) {
  let matches = await fetchMatches(query, signal);
  if (matches.length === 0 && houseNumber) {
    matches = await fetchMatches(query.replace(HOUSE_NUMBER, '').replace(/^[\s,]+/, ''), signal);
  }

  const terms = searchTerms(query.replace(/^(?:quán|trường)\s+/i, ''));
  const addresses = new Map();
  for (const match of matches) {
    if (match?.geometry?.type !== 'Point' || !Array.isArray(match.geometry.coordinates)) continue;
    const [longitude, latitude] = match.geometry.coordinates;
    if (!hasMapCoordinate({ latitude, longitude })) continue;

    const { name, street, housenumber, district, locality, city, county, state, country } = match.properties ?? {};
    const streetAddress = [housenumber, street].filter(Boolean).join(' ');
    const placeName = name && streetAddress !== name && street !== name ? name : undefined;
    const locationParts = [streetAddress, district, locality, city, county, state, country].filter(Boolean);
    const addressParts = streetAddress && placeName ? locationParts : [name, ...locationParts];
    const address = [...new Set(addressParts.filter(Boolean))].join(', ');
    if (!address) continue;

    if (!houseNumber) {
      const candidateTerms = new Set(searchTerms([name, ...locationParts].filter(Boolean).join(' ')));
      const matched = terms.every((term, index) => candidateTerms.has(term) ||
        (index === terms.length - 1 && term.length >= 2 && [...candidateTerms].some((word) => word.startsWith(term))));
      if (!matched) continue;
    }

    const key = latitude + ',' + longitude + ',' + address;
    const approximate = Boolean(houseNumber && String(housenumber ?? '').toLowerCase() !== houseNumber);
    const distinctName = placeName && !address.startsWith(placeName) ? placeName : undefined;
    addresses.set(key, { key, name: distinctName, latitude, longitude, address, approximate });
  }
  return [...addresses.values()].sort((a, b) => Number(a.approximate) - Number(b.approximate));
}

async function findIOSAddress(query, houseNumber, signal) {
  const [point] = await Location.geocodeAsync(query);
  if (signal.aborted || !point || !hasMapCoordinate(point)) return null;

  const { latitude, longitude } = point;
  const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
  const street = normalizeText(place?.street ?? '');
  if (String(place?.streetNumber ?? '').toLowerCase() !== houseNumber ||
      !street || !normalizeText(query).includes(street)) return null;

  const streetAddress = [place.streetNumber, place.street].join(' ');
  const address = [...new Set([streetAddress, place.district, place.city, place.region, place.country].filter(Boolean))].join(', ');
  return { key: latitude + ',' + longitude + ',' + address, latitude, longitude, address, approximate: false };
}

export async function searchAddresses(input, signal, { suggestions = false } = {}) {
  const query = expandSchoolTerms(input.trim().replace(/\s+/g, ' ').replace(/(^|[\s,])p\.?(?=\s)/gi, '$1phường'));
  const houseNumber = query.match(HOUSE_NUMBER)?.[0].toLowerCase();
  const { places, exact } = matchKnownPlaces(searchTerms(query).join(' '));
  if (exact) return places;

  const useIOSSearch = !suggestions && Platform.OS === 'ios' && houseNumber;
  let results;

  try {
    results = await searchOpenStreetMap(query, houseNumber, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    if (places.length) return places;
    if (!useIOSSearch) throw error;
  }

  if (useIOSSearch && !signal.aborted && !results?.some((match) => !match.approximate)) {
    let timer;
    try {
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), 4000);
      });
      const exact = await Promise.race([findIOSAddress(query, houseNumber, signal), timeout]);
      if (exact && !signal.aborted) return [exact, ...(results ?? [])];
    } catch {
      // Keep the OpenStreetMap matches if the system geocoder fails.
    } finally {
      clearTimeout(timer);
    }
  }

  if (!results) throw new Error('Address lookup failed');
  return [...places, ...results].slice(0, 6);
}

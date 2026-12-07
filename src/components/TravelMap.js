import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { getMapBounds, getMapView } from '../utils/maps';
import { colors } from '../theme';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export default function TravelMap({ points, interactive = false, ...props }) {
  const [west, south, east, north] = getMapBounds(points);
  const view = useMemo(() => getMapView(west, south, east, north, interactive), [west, south, east, north, interactive]);
  const Renderer = expoGo ? ExpoGoMap : OpenMap;
  return <Renderer {...props} points={points} view={view} interactive={interactive} />;
}

function OpenMap({ points, view, interactive, currentLocation, selectedId, onSelect, onError }) {
  const { Map, Camera, Marker } = require('@maplibre/maplibre-react-native');
  const camera = useMemo(() => currentLocation ? {
    center: [currentLocation.longitude, currentLocation.latitude], zoom: 13, duration: 600, easing: 'ease',
  } : view, [currentLocation, view]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={STYLE_URL}
      androidView="texture"
      dragPan={interactive}
      touchZoom={interactive}
      touchRotate={false}
      touchPitch={false}
      compass={false}
      logo={false}
      attribution
      attributionPosition={{ bottom: interactive ? 38 : 8, right: 8 }}
      onPress={onSelect && (() => onSelect(null))}
      onDidFailLoadingMap={onError}
    >
      <Camera initialViewState={view} {...camera} />
      {points.map(({ id, latitude, longitude, title }) => (
        <Marker
          key={id}
          id={`post-${id}`}
          lngLat={[longitude, latitude]}
          anchor="bottom"
          accessibilityLabel={title}
          onPress={onSelect && ((event) => { event.stopPropagation(); onSelect(id); })}
        >
          <Ionicons name="location" size={32} color={selectedId === id ? colors.accent : colors.primary} />
        </Marker>
      ))}
      {currentLocation && (
        <Marker id="current-location" lngLat={[currentLocation.longitude, currentLocation.latitude]} accessibilityLabel="Vị trí hiện tại">
          <View style={s.location} />
        </Marker>
      )}
    </Map>
  );
}

function asRegion({ center: [longitude, latitude], zoom }) {
  const delta = zoom === 5 ? 14 : zoom === 12 ? 0.07 : 0.04;
  return { latitude, longitude, latitudeDelta: delta, longitudeDelta: delta };
}

function ExpoGoMap({ points, view, interactive, currentLocation, selectedId, onSelect }) {
  const { default: MapView, Marker } = require('react-native-maps');
  const map = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready || !interactive) return;
    if (currentLocation) {
      map.current?.animateToRegion({ ...currentLocation, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 600);
    } else if (view.bounds) {
      const [west, south, east, north] = view.bounds;
      map.current?.fitToCoordinates([{ latitude: south, longitude: west }, { latitude: north, longitude: east }], {
        edgePadding: view.padding, animated: true,
      });
    } else {
      map.current?.animateToRegion(asRegion(view));
    }
  }, [currentLocation, interactive, ready, view]);

  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      initialRegion={interactive ? undefined : asRegion(view)}
      region={interactive ? undefined : asRegion(view)}
      scrollEnabled={interactive}
      zoomEnabled={interactive}
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      showsUserLocation={!!currentLocation}
      liteMode={!interactive}
      onMapReady={() => setReady(true)}
      onPress={onSelect && (() => onSelect(null))}
    >
      {points.map(({ id, latitude, longitude, title }) => (
        <Marker
          key={id}
          coordinate={{ latitude, longitude }}
          title={title}
          pinColor={selectedId === id ? colors.accent : colors.primary}
          onPress={onSelect && ((event) => { event.stopPropagation(); onSelect(id); })}
        />
      ))}
    </MapView>
  );
}

const s = StyleSheet.create({
  location: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: '#fff', backgroundColor: '#2563EB' },
});

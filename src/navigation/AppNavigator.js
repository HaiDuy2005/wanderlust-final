import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { NavigationContainer, DefaultTheme, StackActions, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadow } from '../theme';
import { useAuth } from '../context/AuthContext';

import { LoginScreen, RecoverAccountScreen, RegisterScreen } from '../screens/AuthScreens';
import HomeScreen from '../screens/HomeScreen';
import ExploreScreen from '../screens/ExploreScreen';
import CreatePostScreen, { EditPostScreen } from '../screens/CreatePostScreen';
import SavedScreen from '../screens/SavedScreen';
import { ProfileScreen, FriendProfileScreen, EditProfileScreen } from '../screens/ProfileScreens';
import PostDetailScreen from '../screens/PostDetailScreen';
import MapScreen from '../screens/MapScreen';
import FriendsScreen from '../screens/FriendsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.primary } };

const ICONS = {
  'Trang chủ': ['home', 'home-outline'],
  'Khám phá': ['compass', 'compass-outline'],
  'Đã lưu': ['bookmark', 'bookmark-outline'],
  'Cá nhân': ['person', 'person-outline'],
};

// Nút "Tạo bài" nổi bật ở giữa thanh điều hướng
function CreateButton({ onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={s.createWrap}>
      <View style={s.createBtn}>
        <Ionicons name="add" size={32} color="#fff" />
      </View>
    </TouchableOpacity>
  );
}

function Tabs() {
  const insets = useSafeAreaInsets();
  const { incomingFriendRequests } = useAuth();
  return (
    <Tab.Navigator
      initialRouteName="Trang chủ"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: colors.border,
          height: 58 + Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarIcon: ({ focused, color }) => {
          const icon = ICONS[route.name];
          return icon ? <Ionicons name={focused ? icon[0] : icon[1]} size={23} color={color} /> : null;
        },
      })}
    >
      <Tab.Screen name="Trang chủ" component={HomeScreen} />
      <Tab.Screen name="Khám phá" component={ExploreScreen} />
      <Tab.Screen
        name="Tạo bài"
        component={CreatePostScreen}
        options={{
          tabBarLabel: () => null,
          tabBarButton: (props) => <CreateButton onPress={props.onPress} />,
        }}
      />
      <Tab.Screen name="Đã lưu" component={SavedScreen} />
      <Tab.Screen
        name="Cá nhân"
        component={ProfileScreen}
        options={{
          tabBarBadge: incomingFriendRequests || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.error, color: '#fff' },
          tabBarAccessibilityLabel: incomingFriendRequests ? `Cá nhân, ${incomingFriendRequests} lời mời kết bạn đang chờ` : 'Cá nhân',
        }}
      />
    </Tab.Navigator>
  );
}

function FriendRequestBanner({ onOpen }) {
  const { incomingFriendRequestIds } = useAuth();
  const insets = useSafeAreaInsets();
  const [seen, setSeen] = useState(() => new Set());
  if (incomingFriendRequestIds.every((id) => seen.has(id))) return null;

  const dismiss = () => setSeen(new Set(incomingFriendRequestIds));
  const message = `Bạn có ${incomingFriendRequestIds.length} lời mời kết bạn`;
  return (
    <View style={[s.friendBanner, { top: insets.top + 8 }]} accessibilityLiveRegion="polite">
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${message}. Xem lời mời`}
        style={s.friendBannerMain}
        onPress={() => {
          dismiss();
          onOpen();
        }}
      >
        <Ionicons name="person-add-outline" size={20} color={colors.primary} />
        <View style={s.friendBannerCopy}>
          <Text style={s.friendBannerTitle}>{message}</Text>
          <Text style={s.friendBannerAction}>Xem lời mời</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đóng thông báo kết bạn" style={s.friendBannerClose} onPress={dismiss}>
        <Ionicons name="close" size={21} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

export default function AppNavigator() {
  const { user } = useAuth();
  const navigation = useNavigationContainerRef();
  return (
    <View style={s.root}>
      <NavigationContainer ref={navigation} theme={theme}>
        {user ? (
          <Stack.Navigator>
            <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
            <Stack.Screen name="PostDetail" component={PostDetailScreen} options={{ headerShown: false }} />
            <Stack.Screen name="EditPost" component={EditPostScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Map" component={MapScreen} options={{ headerShown: false }} />
            <Stack.Screen
              name="Friends"
              component={FriendsScreen}
              options={{
                title: 'Bạn bè',
                headerTintColor: colors.primary,
                headerStyle: { backgroundColor: colors.bg },
                headerShadowVisible: false,
              }}
            />
            <Stack.Screen
              name="FriendProfile"
              component={FriendProfileScreen}
              options={{
                title: 'Trang cá nhân',
                headerTintColor: colors.primary,
                headerStyle: { backgroundColor: colors.bg },
                headerShadowVisible: false,
              }}
            />
            <Stack.Screen
              name="EditProfile"
              component={EditProfileScreen}
              options={{
                title: 'Chỉnh sửa trang cá nhân',
                headerTintColor: colors.primary,
                headerStyle: { backgroundColor: colors.bg },
                headerShadowVisible: false,
              }}
            />
          </Stack.Navigator>
        ) : (
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
            <Stack.Screen name="RecoverAccount" component={RecoverAccountScreen} />
          </Stack.Navigator>
        )}
      </NavigationContainer>
      {user ? (
        <FriendRequestBanner
          key={user.id}
          onOpen={() => {
            if (navigation.isReady()) navigation.dispatch(StackActions.push('Friends'));
          }}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  createWrap: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  createBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -16,
    borderWidth: 4,
    borderColor: colors.bg,
    ...shadow,
  },
  friendBanner: {
    position: 'absolute', left: 12, right: 12, zIndex: 10, flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, ...shadow,
  },
  friendBannerMain: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  friendBannerCopy: { flex: 1 },
  friendBannerTitle: { color: colors.text, fontWeight: '700' },
  friendBannerAction: { marginTop: 3, color: colors.primary },
  friendBannerClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});


import { Ionicons } from '@expo/vector-icons';
import { Link, Slot, usePathname } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { colors } from '@/constants/theme';

const NAV_ITEMS = [
  {
    label: 'Home',
    href: '/(tabs)',
    path: '/',
    icon: 'home-outline',
  },
  {
    label: 'Rooms',
    href: '/(tabs)/events',
    path: '/events',
    icon: 'musical-notes-outline',
  },
  {
    label: 'Playlists',
    href: '/(tabs)/playlists',
    path: '/playlists',
    icon: 'list-outline',
  },
  {
    label: 'Friends',
    href: '/(tabs)/friends',
    path: '/friends',
    icon: 'people-outline',
  },
] as const;

export default function TabsWebLayout() {
  const pathname = usePathname();
  const { width } = useWindowDimensions();

  const collapsed = width < 950;
  const [menuOpen, setMenuOpen] = useState(false);
  const narrow = width < 720;

  const isActive = (path: string) => {
    if (path === '/') {
      return pathname === '/' || pathname === '/index';
    }

    return (
      pathname === path ||
      pathname.startsWith(`${path}/`)
    );
  };

  const profileActive = isActive('/profile');

  const navigation = (
    <View style={[styles.navigation, collapsed && styles.navigationCollapsed]}>
      {NAV_ITEMS.map((item) => {
        const active = isActive(item.path);

        return (
          <Link key={item.href} href={item.href} asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (collapsed) setMenuOpen(false);
              }}
              style={StyleSheet.flatten([
                styles.navPressable,
                collapsed && styles.navPressableCollapsed,
              ])}
            >
              {({ hovered, pressed }) => (
                <View
                  style={[
                    styles.navSurface,
                    collapsed && styles.navSurfaceCollapsed,
                    active && styles.navSurfaceActive,
                    collapsed && active && styles.navSurfaceActiveCollapsed,
                    hovered && !active && styles.navSurfaceHover,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.navContent}>
                    {active && (
                      <Ionicons
                        name={item.icon}
                        size={17}
                        color="#FFB020"
                      />
                    )}

                    <Text
                      numberOfLines={1}
                      style={[
                        styles.navText,
                        active && styles.navTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </View>
                </View>
              )}
            </Pressable>
          </Link>
        );
      })}
    </View>
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={[styles.headerInner, narrow && styles.headerInnerCompact]}>
          {/* LEFT: LOGO */}
          <View style={styles.leftColumn}>
            <Link href="/(tabs)" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Music Room Home"
                style={styles.brand}
              >
                <View style={styles.brandIcon}>
                  <Ionicons
                    name="musical-notes"
                    size={23}
                    color={colors.onAccent}
                  />
                </View>

                <Text style={styles.brandText}>
                  Music Room
                </Text>
              </Pressable>
            </Link>
          </View>

          {/* CENTER: NAVIGATION */}
          {!collapsed && (
            <View style={styles.centerColumn}>
              {navigation}
            </View>
          )}

          {/* RIGHT: PROFILE */}
          <View style={styles.rightColumn}>
            <View style={styles.headerActions}>
              <Link href="/(tabs)/profile" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Profile"
                  accessibilityState={{ selected: profileActive }}
                  style={styles.profilePressable}
                >
                  {({ hovered, pressed }) => (
                    <View
                      style={[
                        styles.profileSurface,
                        profileActive && styles.profileActive,
                        hovered && styles.profileHover,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={profileActive ? 'person' : 'person-outline'}
                        size={21}
                        color={profileActive ? '#FFB020' : '#FFFFFF'}
                      />
                    </View>
                  )}
                </Pressable>
              </Link>

              {collapsed && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={menuOpen ? 'Close navigation' : 'Open navigation'}
                  accessibilityState={{ expanded: menuOpen }}
                  onPress={() => setMenuOpen((open) => !open)}
                  style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={menuOpen ? 'close' : 'menu'}
                    size={21}
                    color={colors.text}
                  />
                </Pressable>
              )}
            </View>
          </View>
        </View>

        {collapsed && menuOpen && (
          <View style={[styles.mobileMenu, width >= 720 && styles.mobileMenuWide]}>
            {navigation}
          </View>
        )}
      </View>

      <View style={styles.content}>
        <Slot />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: '100%',
    backgroundColor: colors.bg,
  },

  header: {
    zIndex: 10,
    backgroundColor: '#101010',
    borderBottomWidth: 1,
    borderBottomColor: '#202020',
  },

  headerInner: {
    width: '100%',
    // 1240px content width plus the page's 24px side gutters.
    maxWidth: 1288,
    height: 94,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
  },

  headerInnerCompact: {
    paddingHorizontal: 16,
  },

  leftColumn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },

  centerColumn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rightColumn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
  },

  brandIcon: {
    width: 50,
    height: 50,
    backgroundColor: '#FFB020',
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  brandText: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.6,
  },

  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },

  navigationCollapsed: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 4,
  },

  navPressable: {
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },

  navPressableCollapsed: {
    width: '100%',
    alignItems: 'stretch',
  },

  navSurface: {
    height: 52,
    minWidth: 76,
    paddingHorizontal: 17,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
  },

  navSurfaceActive: {
    minWidth: 112,
    backgroundColor: '#302417',
    borderColor: '#46311B',
  },

  navSurfaceCollapsed: {
    width: '100%',
    minWidth: 0,
    justifyContent: 'flex-start',
    paddingHorizontal: 14,
  },

  navSurfaceActiveCollapsed: {
    minWidth: 0,
  },

  navSurfaceHover: {
    backgroundColor: '#22201D',
  },

  navContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },

  navText: {
    fontSize: 15,
    color: '#B8B5B0',
    fontWeight: '500',
    lineHeight: 20,
  },

  navTextActive: {
    color: '#FFB020',
    fontWeight: '700',
  },

  profilePressable: {
    height: 52,
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileSurface: {
    height: 52,
    width: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#49433C',
    backgroundColor: '#24211E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuButton: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#49433C',
    borderRadius: 26,
    backgroundColor: '#24211E',
  },

  profileActive: {
    backgroundColor: '#302417',
    borderColor: '#FFB020',
  },

  profileHover: {
    borderColor: '#77716A',
  },

  mobileMenu: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: '#202020',
    backgroundColor: '#101010',
  },

  mobileMenuWide: {
    paddingHorizontal: 24,
  },

  pressed: {
    opacity: 0.7,
  },

  content: {
    flex: 1,
  },
});

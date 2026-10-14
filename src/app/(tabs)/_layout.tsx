import { ComponentProps } from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, fontWeight } from '@/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

// Builds the options of one tab: a title and an icon that fills in when active
function tab(title: string, icon: IconName, iconActive: IconName) {
  return {
    title,
    tabBarIcon: ({
      color,
      size,
      focused,
    }: {
      color: string;
      size: number;
      focused: boolean;
    }) => <Ionicons name={focused ? iconActive : icon} size={size} color={color} />,
  };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.surface2,
        },
        tabBarLabelStyle: {
          fontSize: fontSize.xs,
          fontWeight: fontWeight.medium,
        },
      }}
    >
      <Tabs.Screen name="index" options={tab('Home', 'home-outline', 'home')} />
      <Tabs.Screen name="events" options={tab('Events', 'calendar-outline', 'calendar')} />
      <Tabs.Screen
        name="playlists"
        options={tab('Playlists', 'musical-notes-outline', 'musical-notes')}
      />
      <Tabs.Screen
        name="devices"
        options={tab('Devices', 'phone-portrait-outline', 'phone-portrait')}
      />
      <Tabs.Screen name="profile" options={tab('Profile', 'person-outline', 'person')} />
    </Tabs>
  );
}
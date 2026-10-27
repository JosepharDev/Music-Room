import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, fontWeight } from '@/constants/theme';

type IconName = string;

function tab(title: string, icon: IconName, iconActive: IconName) {
  return {
    title,
    tabBarIcon: ({
      color,
      size,
      focused,
    }: {
      color: any;
      size: number;
      focused: boolean;
    }) => (
      <Ionicons
        name={(focused ? iconActive : icon) as any}
        size={size}
        color={color}
      />
    ),
  };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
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
      <Tabs.Screen name="events" options={tab('Rooms', 'musical-notes-outline', 'musical-notes')}/>
      <Tabs.Screen name="playlists" options={tab('Playlists', 'list-outline', 'list')}/>
      <Tabs.Screen name="friends" options={tab('Friends', 'people-outline', 'people')} />
      <Tabs.Screen name="profile" options={tab('Profile', 'person-outline', 'person')} />
    </Tabs>
  );
}
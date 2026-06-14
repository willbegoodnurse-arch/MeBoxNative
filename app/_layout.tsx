import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

const colors = {
  background: '#1a1f35',
  text: '#ffffff',
  subtext: '#8892a4',
  active: '#72a7ff',
  border: 'rgba(255,255,255,0.08)',
};

type TabIconName =
  | 'chatbubble'
  | 'chatbubble-outline'
  | 'alarm'
  | 'alarm-outline'
  | 'list'
  | 'list-outline'
  | 'link'
  | 'link-outline'
  | 'settings'
  | 'settings-outline';

function tabIcon(activeName: TabIconName, inactiveName: TabIconName) {
  return ({ color, focused }: { color: string; focused: boolean }) => (
    <Ionicons name={focused ? activeName : inactiveName} size={20} color={color} />
  );
}

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.text,
          tabBarInactiveTintColor: colors.subtext,
          tabBarStyle: {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            height: 60,
            paddingBottom: 8,
            paddingTop: 5,
          },
          tabBarItemStyle: {
            borderRadius: 18,
            marginHorizontal: 2,
          },
          tabBarLabelStyle: {
            fontSize: 10,
            fontWeight: '800',
          },
          sceneStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Chat',
            tabBarLabel: 'Chat',
            tabBarIcon: tabIcon('chatbubble', 'chatbubble-outline'),
          }}
        />
        <Tabs.Screen
          name="reminders"
          options={{
            title: 'Reminders',
            tabBarLabel: 'Reminders',
            tabBarIcon: tabIcon('alarm', 'alarm-outline'),
          }}
        />
        <Tabs.Screen
          name="lists"
          options={{
            title: 'Lists',
            tabBarLabel: 'Lists',
            tabBarIcon: tabIcon('list', 'list-outline'),
          }}
        />
        <Tabs.Screen
          name="links"
          options={{
            title: 'Links',
            tabBarLabel: 'Links',
            tabBarIcon: tabIcon('link', 'link-outline'),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarLabel: 'Settings',
            tabBarIcon: tabIcon('settings', 'settings-outline'),
          }}
        />
        <Tabs.Screen
          name="list-detail"
          options={{
            href: null,
          }}
        />
      </Tabs>
    </>
  );
}

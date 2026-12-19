import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { useColors } from '@/hooks/use-theme';
import { useSettings } from '@/store/settings';

export default function TabsLayout() {
  const onboarded = useSettings((s) => s.onboarded);
  const c = useColors();
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <NativeTabs
      backgroundColor={c.surface}
      tintColor={c.accent}
      iconColor={{ default: c.textTertiary, selected: c.accent }}
      indicatorColor={c.accentSoft}
      rippleColor={c.accentSoft}
      labelStyle={{ default: { color: c.textTertiary }, selected: { color: c.accentText } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'music.note.list', selected: 'music.note.list' }} md="library_music" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="learn">
        <NativeTabs.Trigger.Label>Learn</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'graduationcap', selected: 'graduationcap.fill' }} md="school" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DISCLAIMER, DISCLAIMER_DETAIL } from '../lib/copy';
import { colors, common } from './theme';
import { useInsets, useLayout } from './useLayout';

type Tone = 'primary' | 'work' | 'rest' | 'ghost' | 'danger' | 'link';

/**
 * Enabled buttons are solid (or outlined, for ghost). Disabled buttons lose their fill, get a dashed outline and
 * muted text, so the difference does not rely on opacity alone (WCAG 1.4.1 / 1.4.11).
 */
export function Button({ title, onPress, tone = 'primary', disabled = false, testID, accessibilityHint, fullWidth = false, small = false }: { title: string; onPress: () => void; tone?: Tone; disabled?: boolean; testID?: string; accessibilityHint?: string; fullWidth?: boolean; small?: boolean }) {
  const bg = tone === 'work' ? colors.work : tone === 'rest' ? colors.rest : tone === 'danger' ? colors.danger : tone === 'ghost' || tone === 'link' ? 'transparent' : colors.button;
  const fg = tone === 'work' || tone === 'rest' ? colors.onState : colors.text;
  const { uiScale } = useLayout();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      {...(accessibilityHint ? { accessibilityHint } : {})}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        uiScale !== 1 && { minHeight: 56 * uiScale },
        tone === 'link' && styles.link,
        fullWidth && { alignSelf: 'stretch' },
        small && styles.small,
        disabled ? styles.disabled : [{ backgroundColor: bg, opacity: pressed ? 0.8 : 1 }, tone === 'ghost' && styles.ghost],
      ]}
    >
      <Text style={[styles.buttonText, { fontSize: (small ? 17 : 20) * uiScale }, tone === 'link' && styles.linkText, { color: disabled ? colors.disabledText : fg }]}>{title}</Text>
    </Pressable>
  );
}

/** Scrolling screen whose content is centred and capped in width, so it reads well on an iPad. */
export function ScreenScroll({ children, testID, keyboardShouldPersistTaps }: { children: ReactNode; testID?: string; keyboardShouldPersistTaps?: 'always' | 'handled' | 'never' }) {
  const { contentMaxWidth } = useLayout();
  const insets = useInsets();
  // Screens sit under the navigation header, which already clears the status bar: pad only bottom and sides.
  const pad = { paddingBottom: 16 + insets.bottom, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right };
  return (
    <ScrollView style={common.screen} contentContainerStyle={[common.content, pad, { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center' }]} testID={testID} keyboardShouldPersistTaps={keyboardShouldPersistTaps ?? 'never'}>
      {children}
    </ScrollView>
  );
}

/** One choice in a RadioGroup. Announced as a radio button with its checked state on iOS and Android. */
export function Chip({ label, selected, onPress, disabled = false, testID }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean; testID?: string }) {
  const { uiScale } = useLayout();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={[styles.chip, uiScale !== 1 && { minHeight: 44 * uiScale, paddingHorizontal: 18 }, selected && styles.chipSelected, disabled && styles.disabled]}
    >
      <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      <Text style={[styles.chipText, { fontSize: 16 * uiScale }, selected && styles.chipTextSelected, disabled && { color: colors.disabledText }]}>{label}</Text>
    </Pressable>
  );
}

/** A labelled set of radio Chips (accessibilityRole "radiogroup"). */
export function RadioGroup({ label, children, testID }: { label: string; children: ReactNode; testID?: string }) {
  return (
    // accessible={false}: the group must not swallow its radio buttons into one element (iOS).
    <View accessible={false} accessibilityRole="radiogroup" accessibilityLabel={label} style={common.row} testID={testID}>
      {children}
    </View>
  );
}

/** The legal-positioning disclaimer (SPEC §1, §5). Shown in onboarding and in settings. */
export function Disclaimer({ detailed = true }: { detailed?: boolean }) {
  return (
    <View style={[common.card, { borderColor: colors.warning }]} accessibilityRole="summary" testID="disclaimer">
      <Text style={[common.h2]}>{DISCLAIMER}</Text>
      {detailed ? <Text style={common.muted}>{DISCLAIMER_DETAIL}</Text> : null}
    </View>
  );
}

export function TrialNotice({ username }: { username?: string }) {
  return (
    <View style={[common.card, { borderColor: colors.warning }]}>
      <Text style={common.h2} accessibilityRole="header">LogM8 field trial</Text>
      <Text style={common.text}>This is a trial version of LogM8. Keep using your Written Work Diary and normal fatigue procedures throughout the trial.</Text>
      <Text style={common.muted}>These are trial accounts for testing. Use only the login assigned to you.</Text>
      {username ? <Text style={common.text}>Trial account {username}</Text> : null}
    </View>
  );
}

/** Account banner for invite-only builds: trial accounts keep the trial notices, full accounts are labelled as such. */
export function AccountNotice({ account }: { account: { username: string; access: 'trial' | 'full' } }) {
  if (account.access === 'trial') return <TrialNotice username={account.username} />;
  return (
    <View style={common.card} testID="full-account-notice">
      <Text style={common.h2} accessibilityRole="header">LogM8 full version</Text>
      <Text style={common.text}>Account {account.username}</Text>
    </View>
  );
}

export function Field({ label, error, children }: { label: string; error?: string | undefined; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={common.text}>{label}</Text>
      {children}
      {error ? <Text style={common.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, flexGrow: 1 },
  ghost: { borderWidth: 1, borderColor: colors.border },
  small: { minHeight: 48, paddingHorizontal: 14 },
  link: { minHeight: 44, flexGrow: 0, alignSelf: 'center', paddingHorizontal: 8 },
  disabled: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.disabledBorder },
  buttonText: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  linkText: { fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
  chip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipSelected: { backgroundColor: colors.selected, borderColor: colors.text, borderWidth: 2 },
  chipText: { color: colors.text, fontSize: 16 },
  chipTextSelected: { fontWeight: '700' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.text },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.text },
});

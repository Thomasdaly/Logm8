import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ScreenScroll } from '../src/components/ui';

// Android 15+ (e.g. Galaxy S24 Ultra) draws edge-to-edge: content must clear the navigation bar itself.
const navBar = { top: 40, right: 0, bottom: 48, left: 0 };

function withInsets(children: ReactNode, insets = navBar) {
  return <SafeAreaInsetsContext.Provider value={insets}>{children}</SafeAreaInsetsContext.Provider>;
}

function contentStyle(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.contentContainerStyle);
}

test('scrolling screens end above the Android navigation bar', async () => {
  await render(withInsets(<ScreenScroll testID="s"><Text>Body</Text></ScreenScroll>));
  expect(contentStyle('s').paddingBottom).toBe(16 + 48);
});

test('scrolling screens clear side cutouts in landscape', async () => {
  await render(withInsets(<ScreenScroll testID="s"><Text>Body</Text></ScreenScroll>, { top: 0, right: 0, bottom: 21, left: 44 }));
  expect(contentStyle('s')).toMatchObject({ paddingLeft: 60, paddingRight: 16, paddingBottom: 37 });
});

test('without a safe-area provider the normal padding is kept', async () => {
  await render(<ScreenScroll testID="s"><Text>Body</Text></ScreenScroll>);
  expect(contentStyle('s').paddingBottom).toBe(16);
});

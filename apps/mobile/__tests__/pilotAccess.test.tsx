import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AccountNotice } from '../src/components/ui';
import { PilotAccess, usePilotAccount, type PilotAccessPort } from '../src/state/PilotAccess';

const account = { id: 'dadf420f-8ef9-40f1-9e88-07ac2f623f0e', username: 'driver01', access: 'trial' as const };

function DriverApp() {
  const pilot = usePilotAccount();
  return <Text>{pilot ? `Driver app for ${pilot.username}` : 'Driver app'}</Text>;
}

function renderPilot(port: PilotAccessPort) {
  return render(<PilotAccess port={port}><DriverApp /></PilotAccess>);
}

test('shows both trial notices before letting a driver into the app', async () => {
  const port: PilotAccessPort = {
    loadAccount: async () => null,
    signIn: async (username, password) => username === 'driver01' && password === 'test-password' ? account : null,
  };
  await renderPilot(port);

  expect(await screen.findByText(/this is a trial version of logm8/i)).toBeOnTheScreen();
  expect(screen.getByText(/these are trial accounts/i)).toBeOnTheScreen();
  expect(screen.queryByText(/driver app/i)).toBeNull();

  await fireEvent.changeText(screen.getByLabelText('Trial username'), ' Driver01 ');
  await fireEvent.changeText(screen.getByLabelText('Trial password'), 'test-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

  expect(await screen.findByText('Driver app for driver01')).toBeOnTheScreen();
});

test('a rejected login keeps the app locked and explains how to retry', async () => {
  await renderPilot({ loadAccount: async () => null, signIn: async () => null });
  await fireEvent.changeText(await screen.findByLabelText('Trial username'), 'driver01');
  await fireEvent.changeText(screen.getByLabelText('Trial password'), 'wrong-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

  expect(await screen.findByText(/check your trial username and password/i)).toBeOnTheScreen();
  expect(screen.queryByText(/driver app/i)).toBeNull();
});

test('an enrolled device opens its driver app without signing in again', async () => {
  await renderPilot({
    loadAccount: async () => account,
    signIn: async () => { throw new Error('A returning driver should not need the network'); },
  });

  expect(await screen.findByText('Driver app for driver01')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Trial username')).toBeNull();
});

test('a full-version account is labelled as full, without the trial notices', async () => {
  await render(<AccountNotice account={{ username: 'mum', access: 'full' }} />);
  expect(screen.getByText('LogM8 full version')).toBeOnTheScreen();
  expect(screen.getByText('Account mum')).toBeOnTheScreen();
  expect(screen.queryByText(/trial/i)).toBeNull();
});

test('a trial account keeps the trial notices', async () => {
  await render(<AccountNotice account={{ username: 'driver01', access: 'trial' }} />);
  expect(screen.getByText(/this is a trial version of logm8/i)).toBeOnTheScreen();
  expect(screen.getByText('Trial account driver01')).toBeOnTheScreen();
});

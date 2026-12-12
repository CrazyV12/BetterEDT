import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ScheduleProvider } from './src/state/ScheduleContext';
import { ScheduleScreen } from './src/screens/ScheduleScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <ScheduleProvider>
        <ScheduleScreen />
      </ScheduleProvider>
    </SafeAreaProvider>
  );
}

import './src/native/quiet';
import './src/native/probe';

import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { Shell } from './src/native/Shell';

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Shell />
    </SafeAreaProvider>
  );
}

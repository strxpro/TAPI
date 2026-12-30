import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

const VIEW: number = require('./assets/app.html');

// Gives the document a stable origin, so localStorage survives restarts.
const ORIGIN = 'https://tapi.local';

void SplashScreen.preventAutoHideAsync().catch(() => {});

async function readView(): Promise<string> {
  const asset = await Asset.fromModule(VIEW).downloadAsync();
  if (!asset.localUri) throw new Error('assets/app.html');
  return new File(asset.localUri).text();
}

export default function App() {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    readView().then(setHtml, (e: unknown) => {
      setError(e instanceof Error ? e.message : String(e));
      void SplashScreen.hideAsync();
    });
  }, []);

  return (
    <View style={styles.fill}>
      <StatusBar style="auto" />
      {error !== null && (
        <View style={styles.error}>
          <Text>Nie udało się otworzyć aplikacji: {error}</Text>
        </View>
      )}
      {html !== null && (
        <WebView
          source={{ html, baseUrl: ORIGIN }}
          originWhitelist={[ORIGIN]}
          style={styles.fill}
          onLoadEnd={() => {
            void SplashScreen.hideAsync();
          }}
          bounces={false}
          overScrollMode="never"
          textZoom={100}
          setSupportMultipleWindows={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  error: { flex: 1, justifyContent: 'center', padding: 24 },
});

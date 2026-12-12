import type { CapacitorConfig } from '@capacitor/cli'

// The Android app loads the same Vite build that GitHub Pages serves.
// Progress lives in the WebView's localStorage, which Android keeps
// between launches as long as the app id and scheme stay the same.
const config: CapacitorConfig = {
  appId: 'io.github.salazarco.ladderquest',
  appName: 'Ladder Quest',
  webDir: 'dist',
}

export default config

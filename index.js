// App entry. The background sync task must be defined before anything else runs, because
// Android may start the JavaScript in the background with no screen (see backgroundSync.ts).
import './src/services/backgroundSync';
import 'expo-router/entry';

// Test set-up shared by every test: the phone's secure store and haptics
// are native modules with no JavaScript side, so they are stood in for here
// (an in-memory store; haptics that do nothing), and the passkey module
// reports no passkeys, as the web build does.
const mockStore = new Map();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItemAsync: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  deleteItemAsync: jest.fn(async (k) => { mockStore.delete(k); }),
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Error: 'error', Success: 'success' },
}));
jest.mock('react-native-passkey', () => ({ Passkey: { isSupported: () => false, get: jest.fn(), create: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// The network's state is a native module too: the package's own stand-in
// (online, listeners that never fire), so a screen that listens for coming
// back online (the question player) renders in any test. A test that needs
// the phone offline mocks it itself, which replaces this one.
// A screen rendered on its own in a test has no navigator around it: the
// "discard what you typed?" guard's hook (src/lib/confirmLeave.ts) is a
// stand-in here. A test of the guard itself mocks it again, to see what is
// held and to answer.
jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: () => {} }));
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock'));
// The app's own configuration (app.config.ts, for the APP_VARIANT the test
// run names), as a build would carry it in expo-constants.
jest.mock('expo-constants', () => {
  const config = require('./app.config.ts').default({ config: {} });
  return { __esModule: true, default: { expoConfig: config, easConfig: null } };
});
// The web view is a native view: here a plain view that keeps what it was
// given and records what the app injects into its page (the programming
// labs' CodeHost; read back as require('react-native-webview').injected).
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const injected = jest.fn();
  const WebView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ injectJavaScript: injected }));
    return React.createElement(View, { ...props, testID: 'web-view' });
  });
  return { WebView, injected };
});
// The video player is native too (a lesson now shows its first video inline,
// so any test that opens a lesson draws one): a player that never plays and
// whose listeners never fire, and its view as a plain view keeping its props.
// A test that drives the player (learn-video-captions) mocks it itself.
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    useVideoPlayer: () => ({ playing: false, play: () => {}, pause: () => {}, addListener: () => ({ remove: () => {} }) }),
    VideoView: (props) => React.createElement(View, { ...props, testID: 'video-view' }),
  };
});
// The gesture handlers (components/StrokeSurface.tsx) are native too: the
// package's own set-up stands in for them.
require('react-native-gesture-handler/jestSetup');
// The native text view of reading text (modules/rich-text, used by
// components/ReadingText.tsx) as React Native's Text holding the paragraph's
// words, each formula as its copy text, in its first run's colour and size,
// so a test finds the words and their colour as it does any Text's; the props
// the native view gets (paragraph, selectable, header, onLinkPress) stay on
// the element for a test to read or call.
jest.mock('./modules/rich-text/src/native', () => {
  const { createElement } = require('react');
  const { Text } = require('react-native');
  // ARGB as #rrggbb (opaque) or rgba(), as a style would write it.
  const colour = (n) => {
    const a = (n >>> 24) & 255;
    const rgb = (n & 0xffffff).toString(16).padStart(6, '0');
    return a === 255 ? `#${rgb}` : `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a / 255})`;
  };
  return {
    NativeRichText: (props) => {
      const first = props.paragraph.runs[0];
      const style = first ? { color: colour(first.color), fontSize: first.size } : undefined;
      return createElement(Text, { ...props, style: [style, props.style], testID: props.testID ?? 'rich-text' },
        props.paragraph.runs.map((r) => r.text).join(''));
    },
  };
});

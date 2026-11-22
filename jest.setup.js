// The real AsyncStorage is a native module; its maintained mock is an in-memory
// store, which is exactly the fidelity these tests want — they assert on what
// was persisted, not on how it crossed the bridge.
// The mock ships as CommonJS, so it needs the `default` interop the app's
// `import AsyncStorage from ...` call sites expect.
jest.mock('@react-native-async-storage/async-storage', () => {
  const mock = require('@react-native-async-storage/async-storage/jest/async-storage-mock');
  return { __esModule: true, ...mock, default: mock };
});

// expo-notifications (SDK 58) subscribes a default handler as soon as it is
// imported, and `setNotificationHandler` later calls `.remove()` on that
// subscription. jest-expo's generic native-module mock makes `addListener`
// async, so the "subscription" is a Promise with no `remove` and the first
// `setNotificationHandler` call throws at module load. A synchronous stub that
// returns a real subscription shape is all the handler module needs.
jest.mock('expo-notifications/build/NotificationsHandlerModule', () => ({
  __esModule: true,
  default: {
    addListener: () => ({ remove: () => {} }),
    removeListeners: () => {},
    handleNotificationAsync: async () => {},
  },
}));

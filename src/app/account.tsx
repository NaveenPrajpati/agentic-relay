/**
 * The account screen: who you are signed in as, and how to stop being.
 *
 * Deletion is deliberately the hardest thing on it to do by accident. Three
 * gates stand in front of the request, each catching a different mistake:
 *
 *  - **a typed phrase** catches the slip — a mis-tap cannot produce the word
 *    "DELETE" in a text field;
 *  - **the password** catches someone who is not the account holder, which is
 *    what a borrowed unlocked phone or a stolen token amounts to. This one is
 *    checked server-side; the others are only advisory;
 *  - **a final dialog** states the consequence in plain words, at the moment it
 *    becomes real.
 *
 * Guests skip the password because they have none. Their accounts hold one
 * anonymous session's work, so the phrase and the dialog carry it.
 */
import { useAuth } from '@/context/AuthContext';
import { openLanding } from '@/navigation/apps';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Typed verbatim to arm deletion. Uppercase so it cannot be produced by
 *  autocomplete finishing a word the user started for another reason. */
const CONFIRM_PHRASE = 'DELETE';

/** What goes, in the user's terms rather than the schema's. Worth listing:
 *  most of it lives in features they may not associate with this account. */
const ERASED = [
  'Your tasks, notes and everything the assistant remembers about you',
  'Your learning roadmaps, digests and quiz history',
  'Your job applications and uploaded resumes',
  'Your chats and uploaded documents',
];

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout, deleteAccount } = useAuth();

  const [confirming, setConfirming] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isGuest = !!user?.is_guest;
  const phraseOk = phrase.trim().toUpperCase() === CONFIRM_PHRASE;
  const passwordOk = isGuest || password.length > 0;
  const armed = phraseOk && passwordOk && !busy;

  const reset = () => {
    setConfirming(false);
    setPhrase('');
    setPassword('');
    setError('');
  };

  const runDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await deleteAccount(isGuest ? undefined : password);
      // The session is gone, so the root guard would bounce any route here to
      // the login screen anyway. Going to the launcher makes that one clean
      // transition instead of a redirect landing mid-screen.
      openLanding();
    } catch (e: any) {
      // Left on screen with the fields intact — a wrong password is the most
      // likely outcome here and retyping everything would be a punishment for
      // a typo.
      setError(e?.response?.data?.detail ?? e?.message ?? 'Could not delete your account.');
      setBusy(false);
    }
  };

  const confirmFinal = () => {
    if (!armed) return;
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Delete your account and everything in it? This cannot be undone.')
      ) {
        runDelete();
      }
      return;
    }
    // `Alert.alert` renders no buttons on web, which is why the branch above
    // exists rather than this being the only path.
    Alert.alert(
      'Delete account?',
      'This erases your account and everything in it. It cannot be undone.',
      [
        { text: 'Keep my account', style: 'cancel' },
        { text: 'Delete forever', style: 'destructive', onPress: runDelete },
      ]
    );
  };

  return (
    <View className="flex-1 bg-gray-50" style={{ paddingTop: insets.top }}>
      <View className="border-b border-gray-200 bg-white px-5 py-4">
        <TouchableOpacity onPress={() => router.back()} className="mb-2" hitSlop={8}>
          <Text className="text-sm text-violet-600">← Back</Text>
        </TouchableOpacity>
        <Text className="text-xl font-bold text-gray-900">Account</Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <ScrollView
          className="flex-1 p-4"
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled">
          {/* Who you are */}
          <View className="mb-4 flex-row items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-violet-100">
              <Text className="text-lg font-bold text-violet-700">
                {(user?.name || user?.email || 'G').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-base font-semibold text-gray-900">{user?.name || 'Guest'}</Text>
              <Text className="text-sm text-gray-500">
                {isGuest ? 'Guest workspace' : user?.email}
              </Text>
            </View>
          </View>

          {/* A guest's work is only on this device's account, and deleting it
              is the one irreversible way to lose it. Offer the alternative
              before the destructive path, not after. */}
          {isGuest && (
            <TouchableOpacity
              onPress={() => router.push('/auth/convert-guest' as any)}
              className="mb-4 rounded-xl border border-violet-200 bg-violet-50 p-4"
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-sm font-semibold text-violet-800">
                Keep your work — create an account
              </Text>
              <Text className="mt-0.5 text-xs leading-relaxed text-violet-700">
                Guest workspaces are tied to this device and expire. Signing up keeps everything you
                have made.
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={logout}
            className="mb-6 items-center rounded-xl border border-gray-200 bg-white py-3.5"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-sm font-semibold text-gray-700">Sign out</Text>
          </TouchableOpacity>

          {/* Danger zone */}
          <Text className="mb-2 text-xs font-bold tracking-wide text-red-600 uppercase">
            Danger zone
          </Text>

          <View className="rounded-xl border border-red-200 bg-white p-4">
            <Text className="text-sm font-semibold text-gray-900">Delete this account</Text>
            <Text className="mt-1 text-xs leading-relaxed text-gray-500">
              Permanently erases your account and everything in it. This cannot be undone, and there
              is no way to recover it afterwards.
            </Text>

            {!confirming ? (
              <TouchableOpacity
                onPress={() => setConfirming(true)}
                className="mt-3 items-center rounded-xl border border-red-200 bg-red-50 py-3"
                activeOpacity={0.8}
                accessibilityRole="button">
                <Text className="text-sm font-semibold text-red-700">Delete account</Text>
              </TouchableOpacity>
            ) : (
              <View className="mt-3">
                <View className="mb-3 rounded-lg bg-red-50 p-3">
                  <Text className="mb-1.5 text-xs font-semibold text-red-800">
                    This will erase:
                  </Text>
                  {ERASED.map((item) => (
                    <View key={item} className="mb-1 flex-row gap-2">
                      <Text className="text-xs text-red-400">·</Text>
                      <Text className="flex-1 text-xs leading-relaxed text-red-800">{item}</Text>
                    </View>
                  ))}
                </View>

                <Text className="mb-1 text-xs font-semibold text-gray-500">
                  Type {CONFIRM_PHRASE} to confirm
                </Text>
                <TextInput
                  className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900"
                  value={phrase}
                  onChangeText={setPhrase}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder={CONFIRM_PHRASE}
                  placeholderTextColor="#9ca3af"
                  accessibilityLabel={`Type ${CONFIRM_PHRASE} to confirm`}
                />

                {!isGuest && (
                  <>
                    <Text className="mb-1 text-xs font-semibold text-gray-500">Your password</Text>
                    <TextInput
                      className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType="password"
                      placeholder="••••••••"
                      placeholderTextColor="#9ca3af"
                      accessibilityLabel="Your password"
                    />
                  </>
                )}

                {!!error && (
                  <View className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3">
                    <Text className="text-sm text-red-700">{error}</Text>
                  </View>
                )}

                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={reset}
                    disabled={busy}
                    className="flex-1 items-center rounded-xl border border-gray-200 bg-white py-3"
                    activeOpacity={0.8}
                    accessibilityRole="button">
                    <Text className="text-sm font-semibold text-gray-700">Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={confirmFinal}
                    disabled={!armed}
                    className={`flex-1 items-center rounded-xl py-3 ${
                      armed ? 'bg-red-600' : 'bg-gray-200'
                    }`}
                    activeOpacity={0.8}
                    accessibilityRole="button">
                    {busy ? (
                      <ActivityIndicator size="small" color="white" />
                    ) : (
                      <Text
                        className={`text-sm font-semibold ${
                          armed ? 'text-white' : 'text-gray-400'
                        }`}>
                        Delete forever
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

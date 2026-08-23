import ScreenHeader from '@/components/ui/ScreenHeader';
import {
  SavedVersionCard,
  TailoredResumeCard,
} from '@/features/job-helper/components/MessageCards';
import { openResume } from '@/features/job-helper/download';
import { useJobHelperStore } from '@/features/job-helper/store';
import type { ChatMessage } from '@/features/job-helper/types';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

const STARTERS = [
  'Find me remote Python backend jobs',
  "Here's a job description — am I a fit?",
  'Tailor my resume for the role I saved',
  'Which applications am I still waiting on?',
  'What should I learn for the jobs I want?',
];

const NAV: { label: string; href: string }[] = [
  { label: 'Find jobs', href: '/job-helper/search' },
  { label: 'Applications', href: '/job-helper/applications' },
  { label: 'Resume', href: '/job-helper/resume' },
];

function Bubble({
  msg,
  busy,
  onApprove,
  onReject,
  onDownload,
}: {
  msg: ChatMessage;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onDownload: (resumeId: string, fmt: 'pdf' | 'docx') => void;
}) {
  if (msg.role === 'user') {
    return (
      <View className="mb-3 items-end">
        <View className="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-2.5">
          <Text className="text-sm text-white">{msg.text}</Text>
        </View>
      </View>
    );
  }

  const savedId =
    msg.result?.resume_status === 'approved and saved' ? msg.result.resume_version_id : undefined;

  return (
    <View className="mb-3 w-full items-start">
      {!!msg.text && (
        <View
          className={`mb-2 max-w-[90%] rounded-2xl rounded-tl-sm px-4 py-2.5 ${
            msg.isError ? 'bg-red-50' : 'bg-gray-100'
          }`}>
          <Text
            className={`text-sm leading-relaxed ${msg.isError ? 'text-red-700' : 'text-gray-800'}`}>
            {msg.text}
          </Text>
        </View>
      )}

      {msg.approval && (
        <View className="mb-2 w-full max-w-md">
          <TailoredResumeCard
            proposal={msg.approval}
            resolved={msg.resolved}
            busy={busy}
            onApprove={onApprove}
            onReject={onReject}
          />
        </View>
      )}

      {!!savedId && (
        <View className="w-full max-w-md">
          <SavedVersionCard resumeId={savedId} onDownload={(fmt) => onDownload(savedId, fmt)} />
        </View>
      )}
    </View>
  );
}

export default function JobHelperChatScreen() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [input, setInput] = useState('');

  // The drawer renders a native header on mobile (see app/(agents)/_layout).
  // Offset the KeyboardAvoidingView by it so the input bar isn't covered.
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width <= 500;
  const headerHeight = Platform.OS === 'ios' && isMobile ? insets.top + 44 : 0;

  const {
    messages,
    chatLoading,
    pendingApproval,
    sendMessage,
    resolveApproval,
    newConversation,
    resumes,
    loadResumes,
  } = useJobHelperStore();

  // The empty state needs to know whether there is a resume at all — the first
  // thing this agent asks for, and the thing every other feature depends on.
  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  const hasResume = resumes.some((r) => r.kind === 'base');

  const send = (text: string) => {
    const t = text.trim();
    if (!t || chatLoading) return;
    setInput('');
    sendMessage(t);
  };

  const handleDownload = async (resumeId: string, fmt: 'pdf' | 'docx') => {
    const resume = resumes.find((r) => r.id === resumeId);
    const result = await openResume(resume ?? { id: resumeId, file: null }, fmt);
    if (!result.ok && result.message) {
      Toast.show({ type: 'info', text1: 'Download', text2: result.message });
    }
  };

  return (
    <View className="bg-bg flex-1">
      <ScreenHeader
        title="Job Helper"
        subtitle="Find roles, track applications, tailor your resume"
        right={
          <TouchableOpacity
            onPress={newConversation}
            className="rounded-lg bg-gray-100 px-3 py-1.5"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-xs text-gray-600">New chat</Text>
          </TouchableOpacity>
        }>
        <View className="mt-3 flex-row flex-wrap gap-2">
          {NAV.map((n) => (
            <TouchableOpacity
              key={n.href}
              onPress={() => router.push(n.href as any)}
              className="rounded-lg bg-gray-100 px-3 py-1.5"
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-xs font-medium text-gray-700">{n.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScreenHeader>

      <KeyboardAvoidingView
        // Android resizes the window automatically (adjustResize), so only iOS
        // needs explicit avoidance — adding it on Android double-counts the gap.
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerHeight}
        style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          className="flex-1 px-4 pt-4"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{
            paddingBottom: 12,
            maxWidth: 768,
            width: '100%',
            alignSelf: 'center',
          }}>
          {messages.length === 0 && (
            <View className="py-10">
              <View className="mb-6 items-center">
                <Text className="mb-2 text-5xl">💼</Text>
                <Text className="mb-1 text-base font-semibold text-gray-700">
                  What are you going for?
                </Text>
                <Text className="text-center text-sm leading-relaxed text-gray-400">
                  Paste a job description, search for openings,{'\n'}or ask how your resume stacks
                  up.
                </Text>
              </View>

              {/* The one prerequisite worth pushing, and only while it is missing. */}
              {!hasResume && (
                <TouchableOpacity
                  onPress={() => router.push('/job-helper/resume' as any)}
                  className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3"
                  activeOpacity={0.7}
                  accessibilityRole="button">
                  <Text className="text-sm font-semibold text-indigo-900">
                    Add your resume first
                  </Text>
                  <Text className="mt-0.5 text-xs leading-relaxed text-indigo-700">
                    Upload a file or type your details in. Everything else — fit scores, tailoring —
                    works from it.
                  </Text>
                </TouchableOpacity>
              )}

              <View className="gap-2">
                {STARTERS.map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => send(s)}
                    className="rounded-xl border border-gray-200 bg-white px-4 py-3"
                    activeOpacity={0.7}>
                    <Text className="text-sm text-gray-700">{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {messages.map((m) => (
            <Bubble
              key={m.id}
              msg={m}
              busy={chatLoading && !!pendingApproval}
              onApprove={() => resolveApproval('approved')}
              onReject={() => resolveApproval('rejected')}
              onDownload={handleDownload}
            />
          ))}

          {chatLoading && !pendingApproval && (
            <View className="mb-3 items-start">
              <View className="rounded-2xl rounded-tl-sm bg-gray-100 px-4 py-3">
                <ActivityIndicator size="small" />
              </View>
            </View>
          )}
        </ScrollView>

        <View className="border-t border-gray-200 bg-white px-4 py-3">
          <View className="mx-auto w-full flex-row items-end gap-3" style={{ maxWidth: 768 }}>
            <TextInput
              className="flex-1 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
              style={{ maxHeight: 120 }}
              placeholder="Paste a job description, or ask…"
              placeholderTextColor="#9ca3af"
              multiline
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => send(input)}
              accessibilityLabel="Message the job helper"
            />
            <TouchableOpacity
              onPress={() => send(input)}
              disabled={!input.trim() || chatLoading}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              className={`h-11 w-11 items-center justify-center rounded-full ${
                !input.trim() || chatLoading ? 'bg-gray-200' : 'bg-indigo-600'
              }`}
              activeOpacity={0.8}>
              {chatLoading ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="text-lg font-bold text-white">↑</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

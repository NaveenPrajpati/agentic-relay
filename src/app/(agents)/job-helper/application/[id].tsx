import {
  ChipRow,
  GapBreakdown,
  MatchScore,
  relativeDate,
  StatusChip,
} from '@/features/job-helper/components/common';
import { useJobHelperStore } from '@/features/job-helper/store';
import type { Application, ApplicationStatus } from '@/features/job-helper/types';
import { applicationLabel, APPLICATION_STATUSES } from '@/features/job-helper/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mb-4 rounded-xl border border-gray-200 bg-white p-4">
      <Text className="mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase">
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function ApplicationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);

  const {
    applications,
    loadApplication,
    setStatus,
    addNote,
    assessFit,
    fitLoading,
    removeApplication,
    sendMessage,
  } = useJobHelperStore();

  const app: Application | undefined = applications.find((a) => a.id === id);

  useEffect(() => {
    if (!id) return;
    loadApplication(id).finally(() => setLoading(false));
  }, [id, loadApplication]);

  if (loading && !app) {
    return (
      <View className="bg-bg flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  if (!app) {
    return (
      <View className="bg-bg flex-1 items-center justify-center p-6">
        <Text className="text-sm text-gray-400">This application no longer exists.</Text>
      </View>
    );
  }

  const analysis = app.analysis;
  const gap = app.gap;

  const changeStatus = async (status: ApplicationStatus) => {
    try {
      await setStatus(app.id, status);
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Could not update', text2: e?.message });
    }
  };

  const submitNote = async () => {
    const text = note.trim();
    if (!text) return;
    setNote('');
    try {
      await addNote(app.id, text);
    } catch {
      Toast.show({ type: 'error', text1: 'Could not save that note' });
    }
  };

  /** Hand the turn to the chat, scoped to this application. */
  const ask = (text: string) => {
    sendMessage(text, { applicationId: app.id });
    router.push('/job-helper' as any);
  };

  return (
    <ScrollView
      className="bg-bg flex-1"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, maxWidth: 768, width: '100%', alignSelf: 'center' }}>
      {/* Header */}
      <View className="mb-4">
        <Text className="mb-1 text-lg font-bold text-gray-900">{applicationLabel(app)}</Text>
        <View className="flex-row flex-wrap items-center gap-2">
          <StatusChip status={app.status} />
          {!!app.location && <Text className="text-xs text-gray-500">{app.location}</Text>}
          {!!analysis?.seniority && (
            <Text className="text-xs text-gray-500">· {analysis.seniority}</Text>
          )}
          {!!app.source_url && (
            <TouchableOpacity onPress={() => Linking.openURL(app.source_url!)} activeOpacity={0.7}>
              <Text className="text-xs font-medium text-indigo-600">Open posting</Text>
            </TouchableOpacity>
          )}
        </View>
        {!!app.deadline && (
          <Text className="mt-1 text-xs text-amber-700">Closes {app.deadline}</Text>
        )}
      </View>

      {/* Status */}
      <Section title="Stage">
        <View className="flex-row flex-wrap gap-2">
          {APPLICATION_STATUSES.map((status) => {
            const active = app.status === status;
            return (
              <TouchableOpacity
                key={status}
                onPress={() => changeStatus(status)}
                className={`rounded-lg px-3 py-1.5 ${active ? 'bg-gray-900' : 'bg-gray-100'}`}
                activeOpacity={0.7}
                accessibilityRole="button">
                <Text
                  className={`text-xs font-medium capitalize ${
                    active ? 'text-white' : 'text-gray-600'
                  }`}>
                  {status}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {app.status === 'applied' && !!app.applied_at && (
          <Text className="mt-2 text-[11px] text-gray-400">
            Applied {relativeDate(app.applied_at)}
          </Text>
        )}
      </Section>

      {/* Fit */}
      <Section title="How you match">
        {gap ? (
          <View className="gap-3">
            <View className="flex-row items-center gap-2">
              <MatchScore score={gap.match_score} />
              <Text className="text-[11px] text-gray-400">on required skills</Text>
            </View>
            <GapBreakdown gap={gap} />
            {!!gap.learn_first?.length && (
              <TouchableOpacity
                onPress={() => ask('Start a learning roadmap for the top gap on this role')}
                className="rounded-lg bg-amber-50 px-3 py-2.5"
                activeOpacity={0.7}
                accessibilityRole="button">
                <Text className="text-xs font-semibold text-amber-900">
                  Learn {gap.learn_first[0]} first
                </Text>
                <Text className="mt-0.5 text-[11px] text-amber-700">
                  Turn this gap into a study roadmap and tasks
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <TouchableOpacity
            onPress={() => assessFit(app.id)}
            disabled={fitLoading === app.id}
            className={`items-center rounded-lg py-2.5 ${
              fitLoading === app.id ? 'bg-gray-200' : 'bg-gray-900'
            }`}
            activeOpacity={0.8}
            accessibilityRole="button">
            {fitLoading === app.id ? (
              <ActivityIndicator size="small" />
            ) : (
              <Text className="text-xs font-semibold text-white">Score my resume against this</Text>
            )}
          </TouchableOpacity>
        )}
      </Section>

      {/* What the posting asks for */}
      {!!analysis && (
        <Section title="What they ask for">
          <View className="gap-3">
            {!!analysis.required_skills?.length && (
              <View className="gap-1.5">
                <Text className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                  Required
                </Text>
                <ChipRow items={analysis.required_skills} tint="bg-gray-100 text-gray-700" />
              </View>
            )}
            {!!analysis.preferred_skills?.length && (
              <View className="gap-1.5">
                <Text className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                  Nice to have
                </Text>
                <ChipRow items={analysis.preferred_skills} tint="bg-gray-50 text-gray-500" />
              </View>
            )}
            {!!analysis.responsibilities?.length && (
              <View className="gap-1">
                <Text className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                  You would be doing
                </Text>
                {analysis.responsibilities.slice(0, 6).map((r, i) => (
                  <View key={i} className="flex-row gap-2">
                    <Text className="text-xs text-gray-400">•</Text>
                    <Text className="flex-1 text-xs leading-relaxed text-gray-600">{r}</Text>
                  </View>
                ))}
              </View>
            )}
            {!!analysis.salary_text && (
              <Text className="text-xs text-gray-600">{analysis.salary_text}</Text>
            )}
          </View>
        </Section>
      )}

      {/* Actions that hand off to the agent */}
      <Section title="Next">
        <View className="gap-2">
          {[
            { label: 'Tailor my resume for this role', text: 'Tailor my resume for this role' },
            { label: 'Draft a cover letter', text: 'Draft a cover letter for this role' },
            { label: 'Prepare me for the interview', text: 'Prepare me for this interview' },
            {
              label: 'Add follow-up to my tasks',
              text: 'Add a follow-up task for this application',
            },
          ].map((action) => (
            <TouchableOpacity
              key={action.label}
              onPress={() => ask(action.text)}
              className="rounded-lg border border-gray-200 px-3 py-2.5"
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-xs font-medium text-gray-700">{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Section>

      {/* Notes */}
      <Section title="Notes">
        {app.notes?.length ? (
          <View className="mb-3 gap-2">
            {app.notes.map((n, i) => (
              <View key={i} className="rounded-lg bg-gray-50 px-3 py-2">
                <Text className="text-xs leading-relaxed text-gray-700">{n.content}</Text>
                <Text className="mt-1 text-[10px] text-gray-400">{relativeDate(n.created_at)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text className="mb-3 text-xs text-gray-400">
            Recruiter replies, interview outcomes — anything you want to remember.
          </Text>
        )}
        <View className="flex-row gap-2">
          <TextInput
            className="flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800"
            placeholder="Add a note…"
            placeholderTextColor="#9ca3af"
            value={note}
            onChangeText={setNote}
            onSubmitEditing={submitNote}
            accessibilityLabel="Add a note"
          />
          <TouchableOpacity
            onPress={submitNote}
            disabled={!note.trim()}
            className={`items-center justify-center rounded-lg px-4 ${
              note.trim() ? 'bg-gray-900' : 'bg-gray-200'
            }`}
            activeOpacity={0.8}
            accessibilityRole="button">
            <Text className="text-xs font-semibold text-white">Add</Text>
          </TouchableOpacity>
        </View>
      </Section>

      <TouchableOpacity
        onPress={async () => {
          try {
            await removeApplication(app.id);
            router.back();
          } catch (e: any) {
            Toast.show({ type: 'error', text1: 'Could not delete', text2: e?.message });
          }
        }}
        className="mb-8 items-center py-3"
        activeOpacity={0.7}
        accessibilityRole="button">
        <Text className="text-xs font-medium text-red-600">Stop tracking this application</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

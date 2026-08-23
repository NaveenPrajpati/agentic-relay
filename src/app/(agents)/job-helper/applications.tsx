import {
  applicationTimeline,
  MatchScore,
  StatusChip,
} from '@/features/job-helper/components/common';
import { useJobHelperStore } from '@/features/job-helper/store';
import type { Application, ApplicationStatus } from '@/features/job-helper/types';
import { applicationLabel, APPLICATION_STATUSES } from '@/features/job-helper/types';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

function ApplicationRow({ app, onPress }: { app: Application; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      className="mb-2 rounded-xl border border-gray-200 bg-white p-4"
      activeOpacity={0.7}
      accessibilityRole="button">
      <View className="mb-1 flex-row items-start gap-2">
        <Text className="flex-1 text-sm font-semibold text-gray-900">{applicationLabel(app)}</Text>
        <StatusChip status={app.status} />
      </View>
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-xs text-gray-500">
          {[app.location, applicationTimeline(app)].filter(Boolean).join(' · ')}
        </Text>
        {typeof app.gap?.match_score === 'number' && (
          <MatchScore score={app.gap.match_score} small />
        )}
      </View>
      {/* The nudge the follow-up sweep already raised, made visible in the list
          rather than only in the task app. */}
      {!!app.followup_nudged_at && app.status === 'applied' && (
        <Text className="mt-1.5 text-[11px] text-amber-700">Waiting on a reply — follow up</Text>
      )}
    </TouchableOpacity>
  );
}

export default function ApplicationsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<ApplicationStatus | 'all'>('all');
  const [pasting, setPasting] = useState(false);
  const [jd, setJd] = useState('');
  const [saving, setSaving] = useState(false);

  const { applications, applicationsLoading, applicationsError, loadApplications, trackPosting } =
    useJobHelperStore();

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const shown = filter === 'all' ? applications : applications.filter((a) => a.status === filter);

  const submitPaste = async () => {
    const text = jd.trim();
    if (!text || saving) return;
    setSaving(true);
    try {
      const app = await trackPosting({ jd_text: text });
      setJd('');
      setPasting(false);
      router.push(`/job-helper/application/${app.id}` as any);
    } catch (e: any) {
      Toast.show({
        type: 'error',
        text1: 'Could not read that posting',
        text2: e?.response?.data?.detail ?? e?.message ?? 'Try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      className="bg-bg flex-1"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={applicationsLoading} onRefresh={() => loadApplications()} />
      }
      contentContainerStyle={{ padding: 16, maxWidth: 768, width: '100%', alignSelf: 'center' }}>
      {/* Add a posting. Pasting is the primary path — most job sites block link
          fetching, so a paste box beats a URL field that usually fails. */}
      {pasting ? (
        <View className="mb-4 rounded-xl border border-gray-200 bg-white p-4">
          <Text className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            Paste the job description
          </Text>
          <TextInput
            className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-800"
            style={{ minHeight: 140, textAlignVertical: 'top' }}
            placeholder="Paste the full posting here…"
            placeholderTextColor="#9ca3af"
            multiline
            value={jd}
            onChangeText={setJd}
            accessibilityLabel="Job description text"
          />
          <View className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => {
                setPasting(false);
                setJd('');
              }}
              className="flex-1 items-center rounded-lg border border-gray-300 py-2.5"
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-xs font-semibold text-gray-700">Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={submitPaste}
              disabled={!jd.trim() || saving}
              className={`flex-1 items-center rounded-lg py-2.5 ${
                !jd.trim() || saving ? 'bg-gray-200' : 'bg-indigo-600'
              }`}
              activeOpacity={0.8}
              accessibilityRole="button">
              {saving ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="text-xs font-semibold text-white">Analyse & track</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View className="mb-4 flex-row gap-2">
          <TouchableOpacity
            onPress={() => setPasting(true)}
            className="flex-1 items-center rounded-xl bg-indigo-600 py-3"
            activeOpacity={0.8}
            accessibilityRole="button">
            <Text className="text-sm font-semibold text-white">Paste a job description</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/job-helper/search' as any)}
            className="items-center justify-center rounded-xl border border-gray-300 bg-white px-4"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-sm font-medium text-gray-700">Search</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Status filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-3"
        contentContainerStyle={{ gap: 8 }}>
        {(['all', ...APPLICATION_STATUSES] as const).map((status) => {
          const active = filter === status;
          const count =
            status === 'all'
              ? applications.length
              : applications.filter((a) => a.status === status).length;
          return (
            <TouchableOpacity
              key={status}
              onPress={() => setFilter(status)}
              className={`rounded-lg px-3 py-1.5 ${active ? 'bg-gray-900' : 'bg-gray-100'}`}
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text
                className={`text-xs font-medium capitalize ${active ? 'text-white' : 'text-gray-600'}`}>
                {status} {count > 0 ? `· ${count}` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {!!applicationsError && (
        <View className="mb-3 rounded-xl bg-red-50 px-4 py-3">
          <Text className="text-sm text-red-700">{applicationsError}</Text>
        </View>
      )}

      {shown.map((app) => (
        <ApplicationRow
          key={app.id}
          app={app}
          onPress={() => router.push(`/job-helper/application/${app.id}` as any)}
        />
      ))}

      {!applicationsLoading && shown.length === 0 && (
        <View className="items-center py-10">
          <Text className="mb-2 text-4xl">📋</Text>
          <Text className="text-center text-sm leading-relaxed text-gray-400">
            {filter === 'all'
              ? 'Nothing tracked yet. Paste a posting\nor search for openings.'
              : `No applications at “${filter}”.`}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

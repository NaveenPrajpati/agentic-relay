/**
 * What the assistant has learned, finally shown to the person it learned it
 * about.
 *
 * Three things arrive together from `GET /memory`, and none of them had a
 * screen:
 *
 *  - the **profile** the graph feeds into every reply it writes. It has been
 *    steering tone and priorities invisibly — `synthesize_response` reads it on
 *    every turn — with no way for the user to see what it thinks;
 *  - **what you've completed**, appended on every completed task;
 *  - **what you've researched**, appended on every research turn.
 *
 * The last two are the ones worth pointing at: `MEMORY_COMPLETED_KEY` and
 * `MEMORY_RESEARCH_KEY` have been accumulating in Mongo for the life of the
 * feature behind no endpoint anyone called and no screen anyone could open.
 * They needed no new API — `/memory` was already returning them.
 */
import { partitionMemory } from '@/features/personal-assistant/memory';
import { useMemory } from '@/features/personal-assistant/queries';
import { useRouter } from 'expo-router';
import { ReactNode } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

function Section({
  title,
  hint,
  count,
  children,
}: {
  title: string;
  hint?: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <View className="mb-5">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-xs font-bold tracking-wide text-gray-500 uppercase">{title}</Text>
        {count !== undefined && count > 0 && <Text className="text-xs text-gray-400">{count}</Text>}
      </View>
      {!!hint && <Text className="mb-2 text-xs leading-relaxed text-gray-400">{hint}</Text>}
      {children}
    </View>
  );
}

/** A capped list — these can run to fifty entries server-side, which is more
 *  scrolling than the question "what have I been up to" deserves. */
function RecentList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) {
    return <Text className="rounded-xl bg-white p-4 text-sm text-gray-400">{empty}</Text>;
  }
  return (
    <View className="rounded-xl border border-gray-200 bg-white p-4">
      {items.slice(0, 15).map((item, i) => (
        <View key={`${item}-${i}`} className="mb-1.5 flex-row gap-2">
          <Text className="text-sm text-gray-300">·</Text>
          <Text className="flex-1 text-sm text-gray-700">{item}</Text>
        </View>
      ))}
      {items.length > 15 && (
        <Text className="mt-1 text-xs text-gray-400">and {items.length - 15} more</Text>
      )}
    </View>
  );
}

export default function MemoryScreen() {
  const router = useRouter();
  const memory = useMemory();
  const view = partitionMemory(memory.data);

  const isEmpty =
    !memory.isPending &&
    !memory.isError &&
    view.profile.length === 0 &&
    view.completed.length === 0 &&
    view.researched.length === 0 &&
    view.other.length === 0;

  return (
    <View className="flex-1 bg-gray-50">
      <View className="border-b border-gray-200 bg-white px-5 py-4">
        <TouchableOpacity onPress={() => router.back()} className="mb-2">
          <Text className="text-sm text-violet-600">← Settings</Text>
        </TouchableOpacity>
        <Text className="text-xl font-bold text-gray-900">What I know</Text>
        <Text className="mt-0.5 text-sm text-gray-500">
          Learned from your conversations, and used in every reply
        </Text>
      </View>

      <ScrollView
        className="flex-1 p-4"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={memory.isFetching && !memory.isPending}
            onRefresh={() => void memory.refetch()}
          />
        }>
        {memory.isPending && (
          <View className="items-center py-12">
            <ActivityIndicator size="large" />
          </View>
        )}

        {memory.isError && (
          <View className="rounded-xl border border-red-200 bg-red-50 p-4">
            <Text className="mb-2 text-sm text-red-700">Couldn’t load what I know.</Text>
            <TouchableOpacity onPress={() => memory.refetch()} accessibilityRole="button">
              <Text className="text-sm font-medium text-red-600">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {isEmpty && (
          <View className="items-center rounded-xl border border-dashed border-gray-300 bg-white p-10">
            <Text className="mb-2 text-4xl">🧠</Text>
            <Text className="text-base font-semibold text-gray-900">Nothing learned yet</Text>
            <Text className="mt-1 text-center text-sm text-gray-500">
              Keep chatting — the assistant picks up your habits and priorities as you go.
            </Text>
          </View>
        )}

        {view.profile.length > 0 && (
          <Section title="About you" hint="The assistant reads these when it decides how to reply.">
            <View className="rounded-xl border border-gray-200 bg-white p-4">
              {view.profile.map((fact) => (
                <View key={fact.key} className="mb-2.5">
                  <Text className="text-xs font-medium text-gray-500">{fact.label}</Text>
                  <Text className="text-sm text-gray-800">{fact.value}</Text>
                </View>
              ))}
            </View>
          </Section>
        )}

        {view.completed.length > 0 && (
          <Section
            title="Recently completed"
            count={view.completed.length}
            hint="Every task you’ve ticked off, newest first.">
            <RecentList items={view.completed} empty="Nothing completed yet." />
          </Section>
        )}

        {view.researched.length > 0 && (
          <Section
            title="You’ve researched"
            count={view.researched.length}
            hint="Topics you’ve asked the assistant to look into.">
            <RecentList items={view.researched} empty="No research yet." />
          </Section>
        )}

        {view.other.length > 0 && (
          <Section
            title="Also remembered"
            hint="Facts picked up by the other agents you share this assistant with.">
            <View className="rounded-xl border border-gray-200 bg-white p-4">
              {view.other.map((fact) => (
                <View key={fact.key} className="mb-2.5">
                  <Text className="text-xs font-medium text-gray-500">{fact.label}</Text>
                  <Text className="text-sm text-gray-800">{fact.value}</Text>
                </View>
              ))}
            </View>
          </Section>
        )}

        {!memory.isPending && !isEmpty && (
          <TouchableOpacity
            onPress={() => router.push('/personal-assistant/notes' as any)}
            className="rounded-xl border border-gray-200 bg-white p-4"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-sm font-medium text-violet-600">
              Facts you’ve told it to remember →
            </Text>
            <Text className="mt-0.5 text-xs text-gray-500">
              Notes are kept separately, and you can add to them.
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

import ScreenHeader from '@/components/ui/ScreenHeader';
import SectionNav, { useWideNav } from '@/components/ui/SectionNav';
import { NOTE_KINDS, NoteRow } from '@/features/learning/components/Notes';
import { useLearning } from '@/features/learning/store';
import type { NoteKind } from '@/features/learning/types';
import { useFocusEffect, useRouter } from 'expo-router';
import { useColors } from '@/components/ui/theme';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * Everything the learner has written, across every roadmap — the reason to come
 * back to the app when they aren't mid-topic.
 */
export default function NotesScreen() {
  const router = useRouter();
  const { notes, notesLoading, fetchNotes, toggleNoteResolved, removeNote, editNote } = useLearning(
    'notes',
    'notesLoading',
    'fetchNotes',
    'toggleNoteResolved',
    'removeNote',
    'editNote'
  );
  const colors = useColors();
  const [kind, setKind] = useState<NoteKind | null>(null);
  // What is in the box, and what has been asked of the server. Two values so a
  // request goes out when the learner pauses, not on every keystroke.
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Searched server-side: the list is capped at the newest hundred, and
  // filtering that page here would report "nothing found" for an older note.
  useFocusEffect(
    useCallback(() => {
      fetchNotes({ ...(kind ? { kind } : {}), ...(query ? { q: query } : {}) });
    }, [kind, query])
  );

  // Questions worth revisiting are the point of writing them down, so unresolved
  // ones lead regardless of when they were written.
  const open = notes.filter((n) => n.kind === 'question' && !n.resolved);
  const rest = notes.filter((n) => !(n.kind === 'question' && !n.resolved));

  const wide = useWideNav();

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }} className="bg-bg">
      <ScreenHeader
        title="My notes"
        subtitle={
          query
            ? `${notes.length} matching “${query}”`
            : `${notes.length} saved across your roadmaps`
        }
        showMenu={!wide}>
        <SectionNav />

        <TextInput
          className="border-line bg-surface text-ink mt-2 rounded-lg border px-3 py-2 text-[13px]"
          placeholder="Search notes, topics, roadmaps…"
          placeholderTextColor={colors.inkFaint}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search notes"
        />

        {/* Kind filters are a second, narrower axis than the section nav, so they
            sit under it rather than competing with it. */}
        <View className="mt-2 flex-row flex-wrap gap-1.5">
          <TouchableOpacity
            onPress={() => setKind(null)}
            className={`rounded-lg border px-2.5 py-1 ${
              kind === null ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
            }`}
            activeOpacity={0.7}>
            <Text
              className={`text-[13px] ${
                kind === null ? 'text-primary font-medium' : 'text-ink-soft'
              }`}>
              All
            </Text>
          </TouchableOpacity>
          {NOTE_KINDS.map((k) => (
            <TouchableOpacity
              key={k.kind}
              onPress={() => setKind(k.kind)}
              className={`rounded-lg border px-2.5 py-1 ${
                kind === k.kind ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
              }`}
              activeOpacity={0.7}>
              <Text
                className={`text-[13px] ${
                  kind === k.kind ? 'text-primary font-medium' : 'text-ink-soft'
                }`}>
                {k.icon} {k.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScreenHeader>

      <ScrollView className="flex-1 p-4" contentContainerStyle={{ paddingBottom: 32 }}>
        {notesLoading && notes.length === 0 && (
          <View className="items-center py-12">
            <ActivityIndicator size="large" />
          </View>
        )}

        {/* A search that found nothing is not an empty notebook, and telling
            someone with forty notes to go and write their first one is wrong. */}
        {!notesLoading && notes.length === 0 && !!query && (
          <View className="border-line bg-surface items-center rounded-xl border border-dashed p-8">
            <Text className="text-ink mb-1 text-base font-semibold">Nothing matches “{query}”</Text>
            <Text className="text-ink-faint text-center text-sm leading-relaxed">
              Search looks at what a note says, its link, and the topic and roadmap it was written
              on.
            </Text>
          </View>
        )}

        {!notesLoading && notes.length === 0 && !query && (
          <View className="border-line bg-surface items-center rounded-xl border border-dashed p-10">
            <Text className="mb-2 text-4xl">📝</Text>
            <Text className="text-ink mb-1 text-base font-semibold">Nothing saved yet</Text>
            <Text className="text-ink-faint text-center text-sm leading-relaxed">
              Open a topic on any roadmap to jot a note, keep a snippet, bookmark a link, or park a
              question.
            </Text>
          </View>
        )}

        {open.length > 0 && (
          <View className="mb-4">
            <Text className="text-ink-faint mb-2 text-xs font-bold tracking-widest uppercase">
              Open questions
            </Text>
            {open.map((n) => (
              <TouchableOpacity
                key={n._id}
                activeOpacity={0.9}
                onPress={() => router.push(`/learning/${n.roadmapId}/${n.topicId}`)}>
                <NoteRow
                  note={n}
                  showSource
                  onToggleResolved={toggleNoteResolved}
                  onDelete={removeNote}
                  onEdit={editNote}
                />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {rest.length > 0 && (
          <View>
            {open.length > 0 && (
              <Text className="text-ink-faint mb-2 text-xs font-bold tracking-widest uppercase">
                Everything else
              </Text>
            )}
            {rest.map((n) => (
              <TouchableOpacity
                key={n._id}
                activeOpacity={0.9}
                onPress={() => router.push(`/learning/${n.roadmapId}/${n.topicId}`)}>
                <NoteRow
                  note={n}
                  showSource
                  onToggleResolved={toggleNoteResolved}
                  onDelete={removeNote}
                  onEdit={editNote}
                />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

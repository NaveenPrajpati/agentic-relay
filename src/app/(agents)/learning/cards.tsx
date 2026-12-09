import { Button } from '@/components/ui/Button';
import { Card, DashedCard } from '@/components/ui/Card';
import { PageBody } from '@/components/ui/Page';
import ScreenHeader from '@/components/ui/ScreenHeader';
import SectionNav, { useWideNav } from '@/components/ui/SectionNav';
import { useColors } from '@/components/ui/theme';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { toggleLesson, useLessonAudio } from '@/features/learning/audio';
import { DigestMarkdown } from '@/features/learning/components/Markdown';
import { toSpeech } from '@/features/learning/speech';
import { useLearning } from '@/features/learning/store';
import type { CardRating, Flashcard } from '@/features/learning/types';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * Flashcards: single facts, each on its own schedule.
 *
 * The topic review ladder brings back a whole subject; this keeps the specifics
 * — a term, a formula, which method does what. Cards are made only from what
 * the learner has already been shown: lessons once read, missed questions once
 * their answers are out. So nothing here is new, and the screen never has to
 * teach — only ask, reveal, and let the learner say how it went.
 *
 * Self-rated on purpose. Typing an answer to be graded would make each card a
 * model call and a minute of typing; tapping "Good" after honestly trying to
 * recall is how spaced repetition has always worked, and it is fast enough to
 * do twenty on a bus.
 */

const RATINGS: { rating: CardRating; label: string; box: string; text: string }[] = [
  { rating: 'again', label: 'Again', box: 'border-danger bg-danger-soft', text: 'text-danger' },
  { rating: 'hard', label: 'Hard', box: 'border-warning bg-warning-soft', text: 'text-warning' },
  { rating: 'good', label: 'Good', box: 'border-primary bg-primary-soft', text: 'text-primary' },
  { rating: 'easy', label: 'Easy', box: 'border-success bg-success-soft', text: 'text-success' },
];

function FlashcardView({
  card,
  onRate,
  onRemove,
  busy,
}: {
  card: Flashcard;
  onRate: (rating: CardRating) => void;
  onRemove: () => void;
  busy: boolean;
}) {
  // Per card: keyed by id at the call site, so the next card starts hidden.
  const [revealed, setRevealed] = useState(false);
  const listening = useLessonAudio((a) => a.playing === `card:${card._id}`);

  return (
    <Card className="mb-3">
      <View className="mb-2 flex-row items-center justify-between gap-2">
        <Text className="text-ink-faint flex-1 text-[13px]" numberOfLines={1}>
          {card.topicTitle ?? 'Flashcard'}
          {card.source === 'miss' ? ' · from a question you missed' : ''}
        </Text>
        <TouchableOpacity
          onPress={() =>
            toggleLesson(`card:${card._id}`, () =>
              revealed ? [toSpeech(card.front), toSpeech(card.back)] : [toSpeech(card.front)]
            )
          }
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Stop reading aloud' : 'Read this card aloud'}>
          <Text className="text-primary text-[13px] font-semibold">
            {listening ? '■ Stop' : '🔊'}
          </Text>
        </TouchableOpacity>
      </View>

      <DigestMarkdown markdown={card.front} />

      {revealed ? (
        <>
          <View className="border-line my-3 border-t" />
          <DigestMarkdown markdown={card.back} />

          <Text className="text-ink-faint mt-4 mb-2 text-[13px]">How did that go?</Text>
          <View className="flex-row gap-2">
            {RATINGS.map(({ rating, label, box, text }) => (
              <TouchableOpacity
                key={rating}
                disabled={busy}
                onPress={() => onRate(rating)}
                className={`flex-1 items-center rounded-xl border py-2.5 ${box} ${busy ? 'opacity-50' : ''}`}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`${label}, next in ${card.preview[rating]}`}>
                <Text className={`text-[15px] font-semibold ${text}`}>{label}</Text>
                <Text className="text-ink-faint mt-0.5 text-[11px]">{card.preview[rating]}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : (
        <View className="mt-4">
          <Button label="Show answer" full onPress={() => setRevealed(true)} />
        </View>
      )}

      <TouchableOpacity
        onPress={onRemove}
        disabled={busy}
        className="mt-3 self-center"
        hitSlop={8}
        accessibilityRole="button">
        <Text className="text-ink-faint text-[12px]">Remove this card</Text>
      </TouchableOpacity>
    </Card>
  );
}

export default function CardsScreen() {
  const { cards, cardsLoading, cardsError, fetchDueCards, reviewCard, deleteCard } = useLearning(
    'cards',
    'cardsLoading',
    'cardsError',
    'fetchDueCards',
    'reviewCard',
    'deleteCard'
  );
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const colors = useColors();
  const wide = useWideNav();

  useFocusEffect(
    useCallback(() => {
      setDone(0);
      fetchDueCards();
      // Leaving the screen ends whatever card was being read out.
      return () => useLessonAudio.getState().stop();
    }, [])
  );

  const current = cards[0];

  const act = async (run: () => Promise<void>, counts: boolean) => {
    setBusy(true);
    setError('');
    useLessonAudio.getState().stop();
    try {
      await run();
      if (counts) setDone((n) => n + 1);
    } catch (e: any) {
      setError(e?.message ?? 'That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View className="bg-bg flex-1">
        <ScreenHeader
          title="Flashcards"
          subtitle={
            cards.length > 0
              ? `${cards.length} due${done > 0 ? ` · ${done} done` : ''}`
              : 'Nothing due right now'
          }
          showMenu={!wide}
          actions={<ThemeToggle />}>
          <SectionNav />
        </ScreenHeader>

        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 40 }}>
          <PageBody className="pt-3">
            {!!error && (
              <View className="border-danger bg-danger-soft mb-3 rounded-xl border p-3">
                <Text className="text-danger text-[13px]">{error}</Text>
              </View>
            )}

            {cardsLoading && cards.length === 0 && (
              <View className="items-center py-12">
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            )}

            {!cardsLoading && !!cardsError && (
              <View className="border-danger bg-danger-soft mb-3 rounded-xl border p-4">
                <Text className="text-danger mb-2 text-[15px]">{cardsError}</Text>
                <Button label="Retry" variant="secondary" size="sm" onPress={fetchDueCards} />
              </View>
            )}

            {!!current && (
              <FlashcardView
                key={current._id}
                card={current}
                busy={busy}
                onRate={(rating) => act(() => reviewCard(current._id, rating), true)}
                onRemove={() => act(() => deleteCard(current._id), false)}
              />
            )}

            {!cardsLoading && !cardsError && cards.length === 0 && (
              <DashedCard className="items-center px-6 py-10">
                <Text className="mb-2 text-4xl">🃏</Text>
                <Text className="text-ink mb-1 text-[20px] font-bold">
                  {done > 0 ? `Done — ${done} reviewed` : 'All caught up'}
                </Text>
                <Text className="text-ink-soft text-center text-[15px] leading-relaxed">
                  Cards are made from lessons once you&apos;ve read them, and from questions you
                  missed once their answers are shown. Each comes back when it&apos;s about to fade.
                </Text>
              </DashedCard>
            )}
          </PageBody>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

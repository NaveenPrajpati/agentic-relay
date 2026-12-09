/**
 * A practice exercise: produce something with what the topic taught.
 *
 * Every other check here is multiple choice, which asks whether the learner can
 * recognise the right answer. This asks whether they can make one — write the
 * function, work the problem, apply the idea to a case — graded against a short
 * rubric shown up front, so they know what "good" means before they start.
 *
 * Optional and weightless, like the Feynman card beside it: collapsed to one
 * line until asked for, never a gate, and a poor attempt is just feedback. The
 * worked solution is always one tap away, with its one cost stated before the
 * tap: after reading it, a pass on this exercise isn't recorded.
 */
import { useState } from 'react';
import { Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useColors } from '@/components/ui/theme';
import type { Exercise, ExerciseResult, ExerciseVerdict } from '../types';
import { DigestMarkdown } from './Markdown';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

const VERDICT: Record<ExerciseVerdict, { mark: string; tone: string }> = {
  met: { mark: '✓', tone: 'text-success' },
  partial: { mark: '◐', tone: 'text-warning' },
  missing: { mark: '✗', tone: 'text-danger' },
};

const KIND_LABEL: Record<Exercise['kind'], string> = {
  code: 'Code',
  problem: 'Problem',
  written: 'Apply it',
};

function Result({ result }: { result: ExerciseResult }) {
  return (
    <View
      className={`mt-3 rounded-xl border p-3 ${
        result.passed ? 'border-success bg-success-soft' : 'border-warning bg-warning-soft'
      }`}>
      <Text className={`text-[15px] font-bold ${result.passed ? 'text-success' : 'text-warning'}`}>
        {result.passed
          ? `✓ Passed — ${result.score}%`
          : `${result.score}% — ${result.pass_score}% passes`}
      </Text>
      {/* Said plainly either way, so a pass after opening the solution isn't
          mistaken for one that counted. */}
      {result.passed && result.counted === false && (
        <Text className="text-ink-soft mt-0.5 text-[13px]">
          Not recorded on the topic — the solution was open.
        </Text>
      )}

      <View className="mt-2 gap-1.5">
        {result.criteria.map((c, i) => (
          <View key={i} className="flex-row gap-2">
            <Text className={`text-[15px] font-bold ${VERDICT[c.verdict].tone}`}>
              {VERDICT[c.verdict].mark}
            </Text>
            <View className="flex-1">
              <Text className="text-ink text-[13px] font-semibold">{c.criterion}</Text>
              {!!c.comment && (
                <Text className="text-ink-soft text-[13px] leading-relaxed">{c.comment}</Text>
              )}
            </View>
          </View>
        ))}
      </View>

      {!!result.feedback && (
        <Text className="text-ink-soft mt-2 text-[13px] leading-relaxed">{result.feedback}</Text>
      )}
    </View>
  );
}

export function ExerciseCard({
  title,
  exercise,
  result,
  busy,
  error,
  onStart,
  onSubmit,
  onReveal,
  onClose,
}: {
  /** The topic's title. */
  title: string;
  /** Null until one has been asked for. */
  exercise: Exercise | null;
  result: ExerciseResult | null;
  busy: boolean;
  error: string;
  /** `fresh` asks for a different exercise rather than the one underway. */
  onStart: (fresh: boolean) => void;
  onSubmit: (answer: string) => void;
  onReveal: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  // The answer box belongs to one exercise. Seeded from the last submission so
  // reopening the topic puts the learner back where they were; reset during
  // render when the exercise changes, as DigestCard does with its answers.
  const [answer, setAnswer] = useState(exercise?.draft ?? '');
  const [answerFor, setAnswerFor] = useState(exercise?._id ?? null);
  if ((exercise?._id ?? null) !== answerFor) {
    setAnswerFor(exercise?._id ?? null);
    setAnswer(exercise?.draft ?? '');
  }
  const [confirmReveal, setConfirmReveal] = useState(false);

  if (!exercise) {
    return (
      <TouchableOpacity
        onPress={() => onStart(false)}
        disabled={busy}
        activeOpacity={0.7}
        accessibilityRole="button">
        <Card className="border-primary/40 mt-3 border-dashed">
          <Text className="text-ink text-[15px] font-semibold">🛠 Put {title} to work</Text>
          <Text className="text-ink-soft mt-1 text-[13px] leading-relaxed">
            {busy
              ? 'Writing you an exercise…'
              : 'A short task to do, not pick: write the code, work the problem, or apply it to a case. Optional, 10–20 minutes, graded against a rubric you see first.'}
          </Text>
          {!!error && <Text className="text-danger mt-1.5 text-[13px]">{error}</Text>}
        </Card>
      </TouchableOpacity>
    );
  }

  const code = exercise.kind === 'code';
  const canSubmit = answer.trim().length >= 10 && !busy;

  return (
    <Card className="border-primary/40 mt-3">
      <View className="flex-row items-start justify-between gap-2">
        <Text className="text-ink flex-1 text-[15px] font-semibold">🛠 {exercise.title}</Text>
        <Text className="text-ink-faint text-[13px]">
          {KIND_LABEL[exercise.kind]}
          {code && exercise.language ? ` · ${exercise.language}` : ''}
        </Text>
      </View>

      <View className="mt-2">
        <DigestMarkdown markdown={exercise.prompt} />
      </View>

      <Text className="text-ink mt-3 mb-1 text-[13px] font-bold">A good answer</Text>
      {exercise.rubric.map((c, i) => (
        <View key={i} className="flex-row gap-2">
          <Text className="text-ink-faint text-[13px]">•</Text>
          <Text className="text-ink-soft flex-1 text-[13px] leading-relaxed">{c}</Text>
        </View>
      ))}

      <TextInput
        value={answer}
        onChangeText={setAnswer}
        editable={!busy}
        multiline
        textAlignVertical="top"
        autoCapitalize={code ? 'none' : 'sentences'}
        autoCorrect={!code}
        spellCheck={!code}
        placeholder={
          code ? 'Your code…' : exercise.kind === 'problem' ? 'Your working…' : 'Your answer…'
        }
        placeholderTextColor={colors.inkFaint}
        style={code ? { fontFamily: MONO } : undefined}
        className="border-line bg-surface text-ink mt-3 min-h-[140px] rounded-xl border p-3 text-[14px] leading-relaxed"
        accessibilityLabel={`Answer to ${exercise.title}`}
      />
      {code && (
        <Text className="text-ink-faint mt-1 text-[12px]">
          Checked by reading it, not by running it.
        </Text>
      )}

      {!!error && <Text className="text-danger mt-2 text-[13px]">{error}</Text>}

      <View className="mt-3">
        <Button
          label={result ? 'Submit again' : 'Submit'}
          full
          disabled={!canSubmit}
          loading={busy}
          loadingLabel="Grading…"
          onPress={() => onSubmit(answer.trim())}
        />
      </View>

      {!!result && <Result result={result} />}

      {exercise.revealed && !!exercise.solution && (
        <View className="border-line mt-3 border-t pt-3">
          <Text className="text-ink mb-1 text-[13px] font-bold">Worked solution</Text>
          <DigestMarkdown markdown={exercise.solution} />
        </View>
      )}

      {!exercise.revealed &&
        (confirmReveal ? (
          <View className="bg-surface-alt mt-3 rounded-xl p-3">
            <Text className="text-ink-soft text-[13px] leading-relaxed">
              After you&apos;ve seen it, passing this one won&apos;t be recorded on the topic — you
              can still submit and get feedback.
            </Text>
            <View className="mt-2 flex-row gap-2">
              <Button
                label="Show it"
                variant="secondary"
                size="sm"
                onPress={() => {
                  setConfirmReveal(false);
                  onReveal();
                }}
              />
              <Button
                label="Keep trying"
                variant="secondary"
                size="sm"
                onPress={() => setConfirmReveal(false)}
              />
            </View>
          </View>
        ) : null)}

      <View className="mt-3 flex-row flex-wrap justify-between gap-3">
        {!exercise.revealed && !confirmReveal && (
          <TouchableOpacity onPress={() => setConfirmReveal(true)} disabled={busy} hitSlop={8}>
            <Text className="text-primary text-[13px] font-semibold">Show worked solution</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => onStart(true)} disabled={busy} hitSlop={8}>
          <Text className="text-primary text-[13px] font-semibold">Different exercise</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onClose} disabled={busy} hitSlop={8}>
          <Text className="text-ink-faint text-[13px]">Close</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

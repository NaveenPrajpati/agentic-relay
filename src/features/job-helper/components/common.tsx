/** Small shared pieces for the Job Helper screens. */
import { Text, View } from 'react-native';
import type { Application, ApplicationStatus, SkillGap } from '../types';
import { STATUS_TONE } from '../types';

const STATUS_STYLE: Record<ApplicationStatus, { bg: string; text: string }> = {
  saved: { bg: 'bg-gray-100', text: 'text-gray-600' },
  applied: { bg: 'bg-indigo-50', text: 'text-indigo-700' },
  interviewing: { bg: 'bg-amber-50', text: 'text-amber-700' },
  offer: { bg: 'bg-emerald-50', text: 'text-emerald-700' },
  rejected: { bg: 'bg-red-50', text: 'text-red-700' },
  withdrawn: { bg: 'bg-gray-100', text: 'text-gray-500' },
};

export function StatusChip({ status }: { status: ApplicationStatus }) {
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.saved;
  return (
    <View className={`rounded-full px-2 py-0.5 ${style.bg}`}>
      <Text className={`text-[10px] font-semibold capitalize ${style.text}`}>{status}</Text>
    </View>
  );
}

/**
 * The fit score, coloured by band rather than by a gradient.
 *
 * Three bands, because the number is a judgement and pretending to more
 * precision than that would be dishonest: strong, worth a look, long shot.
 */
export function MatchScore({ score, small }: { score: number; small?: boolean }) {
  const tone =
    score >= 70
      ? { bg: 'bg-emerald-50', text: 'text-emerald-700' }
      : score >= 45
        ? { bg: 'bg-amber-50', text: 'text-amber-700' }
        : { bg: 'bg-red-50', text: 'text-red-700' };
  return (
    <View className={`rounded-lg px-2 py-0.5 ${tone.bg}`}>
      <Text className={`${small ? 'text-[10px]' : 'text-xs'} font-bold ${tone.text}`}>
        {score}% match
      </Text>
    </View>
  );
}

/** A wrapped row of short labels — skills, keywords. */
export function ChipRow({
  items,
  tint = 'bg-gray-100 text-gray-700',
  max,
}: {
  items: string[];
  tint?: string;
  max?: number;
}) {
  if (!items?.length) return null;
  const shown = max ? items.slice(0, max) : items;
  const rest = items.length - shown.length;
  const [bg, text] = tint.split(' ');
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {shown.map((item) => (
        <View key={item} className={`rounded-md px-2 py-0.5 ${bg}`}>
          <Text className={`text-[11px] ${text}`}>{item}</Text>
        </View>
      ))}
      {rest > 0 && <Text className="self-center text-[11px] text-gray-400">+{rest} more</Text>}
    </View>
  );
}

/**
 * The gap, in the order that matters to someone deciding whether to apply:
 * what they have, what is adjacent, what is absent.
 */
export function GapBreakdown({ gap }: { gap: SkillGap }) {
  const groups: { label: string; items: string[]; tint: string }[] = [
    { label: 'You have', items: gap.matched, tint: 'bg-emerald-50 text-emerald-700' },
    { label: 'Close enough', items: gap.partial, tint: 'bg-amber-50 text-amber-700' },
    { label: 'Missing', items: gap.missing, tint: 'bg-red-50 text-red-700' },
  ];
  return (
    <View className="gap-3">
      {groups
        .filter((g) => g.items?.length)
        .map((g) => (
          <View key={g.label} className="gap-1.5">
            <Text className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
              {g.label} · {g.items.length}
            </Text>
            <ChipRow items={g.items} tint={g.tint} />
          </View>
        ))}
      {!!gap.notes && <Text className="text-xs leading-relaxed text-gray-600">{gap.notes}</Text>}
    </View>
  );
}

export function relativeDate(iso?: string | null): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return months < 12 ? `${months}mo ago` : `${Math.floor(months / 12)}y ago`;
}

/** "Applied 12d ago" / "Saved 3d ago" — whichever date the row actually has. */
export function applicationTimeline(app: Application): string {
  if (app.applied_at) return `Applied ${relativeDate(app.applied_at)}`;
  return `Saved ${relativeDate(app.created_at)}`;
}

export { STATUS_TONE };

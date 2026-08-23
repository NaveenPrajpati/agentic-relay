/**
 * Picking a due date, without a native picker.
 *
 * `@react-native-community/datetimepicker` isn't installed, and adding it means
 * a native module and a new dev-client build for what is a month grid and three
 * shortcuts. This renders both in plain React Native instead, so it behaves the
 * same on iOS, Android and web.
 *
 * Until now the only way to give a task a due date was to phrase it so the
 * agent's extractor caught it ("remind me Friday"), and the only way to change
 * one was to ask again. The API has accepted `due_at` on `PUT /tasks/{id}` the
 * whole time.
 */
import { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

/**
 * Time of day for a date chosen from the grid.
 *
 * The grid picks a day, not a moment. 9am is early enough to be actionable and
 * late enough that a reminder doesn't land overnight — the same default
 * `reminders.ts` applies to a date the agent extracted without a time.
 */
const DEFAULT_HOUR = 9;

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * The days to draw for `month`, padded with nulls to whole weeks so the grid
 * lines up under the weekday headings.
 */
function monthGrid(month: Date): (Date | null)[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = Array(first.getDay()).fill(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(month.getFullYear(), month.getMonth(), day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function DueDatePicker({
  value,
  onChange,
  onClear,
}: {
  /** Current due date as an ISO string, if the task has one. */
  value?: string;
  onChange: (iso: string) => void;
  /** Omitted when clearing isn't offered. */
  onClear?: () => void;
}) {
  const selected = useMemo(() => {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [value]);

  const [month, setMonth] = useState(() => {
    const anchor = selected ?? new Date();
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  });

  const today = startOfDay(new Date());
  const cells = useMemo(() => monthGrid(month), [month]);

  /** Commits a day, carrying over the task's existing time of day so editing
   *  the date of a 4pm task doesn't silently move it to the morning. */
  const pick = (day: Date) => {
    const at = new Date(day);
    if (selected && (selected.getHours() !== 0 || selected.getMinutes() !== 0)) {
      at.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    } else {
      at.setHours(DEFAULT_HOUR, 0, 0, 0);
    }
    onChange(at.toISOString());
  };

  const pickOffset = (days: number) => {
    const day = new Date();
    day.setDate(day.getDate() + days);
    pick(day);
  };

  const shiftMonth = (delta: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));

  return (
    <View>
      {/* Shortcuts. Almost every due date someone sets by hand is one of these. */}
      <View className="mb-3 flex-row flex-wrap gap-2">
        {[
          { label: 'Today', days: 0 },
          { label: 'Tomorrow', days: 1 },
          { label: 'Next week', days: 7 },
        ].map((shortcut) => (
          <TouchableOpacity
            key={shortcut.label}
            onPress={() => pickOffset(shortcut.days)}
            className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-xs font-medium text-violet-700">{shortcut.label}</Text>
          </TouchableOpacity>
        ))}
        {!!onClear && !!value && (
          <TouchableOpacity
            onPress={onClear}
            className="rounded-full border border-gray-200 bg-white px-3 py-1.5"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-xs font-medium text-gray-500">No date</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Month */}
      <View className="rounded-xl border border-gray-200 bg-white p-3">
        <View className="mb-2 flex-row items-center justify-between">
          <TouchableOpacity
            onPress={() => shiftMonth(-1)}
            className="h-8 w-8 items-center justify-center rounded-lg bg-gray-100"
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Previous month">
            <Text className="text-sm text-gray-600">‹</Text>
          </TouchableOpacity>
          <Text className="text-sm font-semibold text-gray-900">
            {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </Text>
          <TouchableOpacity
            onPress={() => shiftMonth(1)}
            className="h-8 w-8 items-center justify-center rounded-lg bg-gray-100"
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Next month">
            <Text className="text-sm text-gray-600">›</Text>
          </TouchableOpacity>
        </View>

        <View className="mb-1 flex-row">
          {WEEKDAYS.map((day, i) => (
            <View key={i} className="flex-1 items-center">
              <Text className="text-xs font-medium text-gray-400">{day}</Text>
            </View>
          ))}
        </View>

        <View className="flex-row flex-wrap">
          {cells.map((day, i) => {
            if (!day) return <View key={i} className="h-9" style={{ width: `${100 / 7}%` }} />;
            const isSelected = !!selected && sameDay(day, selected);
            const isToday = sameDay(day, today);
            const isPast = day < today;
            return (
              <View
                key={i}
                className="h-9 items-center justify-center"
                style={{ width: `${100 / 7}%` }}>
                <TouchableOpacity
                  onPress={() => pick(day)}
                  className={`h-8 w-8 items-center justify-center rounded-full ${
                    isSelected ? 'bg-violet-600' : isToday ? 'bg-violet-50' : ''
                  }`}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={day.toDateString()}>
                  <Text
                    className={`text-sm ${
                      isSelected
                        ? 'font-semibold text-white'
                        : isToday
                          ? 'font-semibold text-violet-700'
                          : // Past days stay selectable — backdating a task is a
                            // legitimate thing to do — but read as secondary.
                            isPast
                            ? 'text-gray-300'
                            : 'text-gray-700'
                    }`}>
                    {day.getDate()}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

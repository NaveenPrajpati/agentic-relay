/**
 * One task, everywhere a list of tasks is shown.
 *
 * Tasks and Agenda drew their own near-identical rows, and both made completing
 * a task a three-tap trip: open the row, press Mark done, go back. The tick box
 * on the left was a decorative emoji — the whole row navigated. Here the box is
 * the control it looks like, and the two other things people do to a task
 * without wanting to read it — push it to tomorrow, throw it away — are behind
 * a swipe.
 *
 * The swipe is an accelerator, never the only way through: everything it
 * exposes is also on the detail screen, which matters for a gesture that isn't
 * discoverable and doesn't exist for keyboard or screen-reader users.
 */
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Text, TouchableOpacity, View } from 'react-native';

import type { Task } from '../types';
import {
  PriorityChip,
  RecurrenceBadge,
  SourceChip,
  confirmDestructive,
  formatDue,
  isOverdue,
} from './common';

function SwipeAction({
  label,
  icon,
  tint,
  onPress,
}: {
  label: string;
  icon: string;
  tint: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      className={`w-20 items-center justify-center ${tint}`}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Text className="text-lg">{icon}</Text>
      <Text className="mt-0.5 text-xs font-medium text-white">{label}</Text>
    </TouchableOpacity>
  );
}

export default function TaskRow({
  task,
  onPress,
  onToggle,
  onSnooze,
  onDelete,
  warn,
  selectable,
  selected,
}: {
  task: Task;
  onPress: () => void;
  onToggle: () => void;
  /** Push the due date out by a day. Omitted where snoozing makes no sense. */
  onSnooze?: () => void;
  onDelete?: () => void;
  /** Renders in the overdue treatment — set by the Agenda's overdue section. */
  warn?: boolean;
  /**
   * The list is assembling a batch. The box shows membership in that batch
   * rather than completion, so it must not read as a tick — a row that looks
   * done because it is *selected for* completion is a lie about current state.
   */
  selectable?: boolean;
  selected?: boolean;
}) {
  const done = task.status === 'done';
  const overdue = warn ?? isOverdue(task);

  const row = (
    <TouchableOpacity
      onPress={onPress}
      className={`rounded-xl border p-4 ${
        selectable && selected
          ? 'border-violet-300 bg-violet-50'
          : overdue && !done
            ? 'border-red-200 bg-red-50'
            : 'border-gray-200 bg-white'
      }`}
      activeOpacity={0.7}
      accessibilityRole="button">
      <View className="flex-row items-center gap-2">
        {/* The tick box, with a hit target bigger than the glyph — this is the
            fast path for the single most common action in the feature. */}
        <TouchableOpacity
          onPress={onToggle}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.6}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selectable ? !!selected : done }}
          accessibilityLabel={
            selectable
              ? `${selected ? 'Deselect' : 'Select'} ${task.title}`
              : done
                ? `Mark ${task.title} as pending`
                : `Complete ${task.title}`
          }>
          <Text className="text-base">
            {selectable ? (selected ? '🟣' : '⚪️') : done ? '✅' : '⬜️'}
          </Text>
        </TouchableOpacity>

        <Text
          className={`flex-1 text-sm font-medium ${
            done ? 'text-gray-400 line-through' : 'text-gray-900'
          }`}
          numberOfLines={2}>
          {task.title}
        </Text>
        <PriorityChip priority={task.priority} />
      </View>

      <View className="mt-1.5 flex-row flex-wrap items-center gap-2 pl-7">
        {!!task.due_at && (
          <Text className={`text-xs ${overdue && !done ? 'text-red-600' : 'text-gray-400'}`}>
            {overdue && !done ? 'Overdue · ' : ''}
            {formatDue(task.due_at)}
          </Text>
        )}
        <RecurrenceBadge recurrence={task.recurrence} />
        <SourceChip task={task} />
      </View>
    </TouchableOpacity>
  );

  // Nothing to reveal — skip the gesture handler rather than wrap every row in
  // a swipeable that opens onto an empty tray.
  if (!onSnooze && !onDelete) return <View className="mb-2">{row}</View>;

  return (
    <View className="mb-2 overflow-hidden rounded-xl">
      <Swipeable
        renderRightActions={() => (
          <View className="flex-row">
            {!!onSnooze && (
              <SwipeAction label="Tomorrow" icon="⏰" tint="bg-amber-500" onPress={onSnooze} />
            )}
            {!!onDelete && (
              <SwipeAction
                label="Delete"
                icon="🗑"
                tint="bg-red-600"
                onPress={() =>
                  confirmDestructive('Delete task', `Delete "${task.title}" permanently?`, onDelete)
                }
              />
            )}
          </View>
        )}
        // Deleting is irreversible and there is no undo, so the tray never
        // triggers on its own — the user has to aim at the action they meant.
        friction={2}
        rightThreshold={40}>
        {row}
      </Swipeable>
    </View>
  );
}

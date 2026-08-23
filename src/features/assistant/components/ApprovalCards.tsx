/**
 * Inline human-in-the-loop cards.
 *
 * Three different agents can pause a turn — the learning tracker before saving a
 * roadmap, the personal assistant before deleting tasks, the job helper before
 * saving a tailored resume. They arrive on one endpoint with three payload
 * shapes, so `ApprovalCard` dispatches on `type` and each variant renders what
 * that decision actually affects.
 */
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type {
  DeleteTaskProposal,
  Proposal,
  ResumeEdit,
  RoadmapProposal,
  TailoredResumeProposal,
} from '../types';

interface Actions {
  resolved?: 'approved' | 'rejected';
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}

/** Shared footer: the two buttons, or the locked outcome once decided. */
function Decision({
  resolved,
  busy,
  onApprove,
  onReject,
  approveLabel,
  rejectLabel,
  approvedText,
  rejectedText,
  tone,
}: Actions & {
  approveLabel: string;
  rejectLabel: string;
  approvedText: string;
  rejectedText: string;
  tone: string;
}) {
  if (resolved) {
    return (
      <View className="mt-3 rounded-lg bg-white/70 py-2">
        <Text className="text-center text-sm font-medium text-gray-600">
          {resolved === 'approved' ? `✓ ${approvedText}` : `✕ ${rejectedText}`}
        </Text>
      </View>
    );
  }
  return (
    <View className="mt-3 flex-row gap-2">
      <TouchableOpacity
        onPress={onApprove}
        disabled={busy}
        accessibilityRole="button"
        className={`flex-1 items-center rounded-lg py-2.5 ${tone}`}
        activeOpacity={0.8}>
        {busy ? (
          <ActivityIndicator size="small" color="white" />
        ) : (
          <Text className="text-sm font-semibold text-white">{approveLabel}</Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onReject}
        disabled={busy}
        accessibilityRole="button"
        className="flex-1 items-center rounded-lg bg-gray-200 py-2.5"
        activeOpacity={0.8}>
        <Text className="text-sm font-medium text-gray-700">{rejectLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

function RoadmapCard({ proposal, ...actions }: { proposal: RoadmapProposal } & Actions) {
  const { roadmap } = proposal;
  const topics = roadmap.topics ?? [];
  return (
    <View className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <Text className="mb-1 text-xs font-semibold tracking-wide text-amber-700 uppercase">
        {proposal.type === 'update_roadmap' ? 'Update roadmap' : 'New learning roadmap'}
      </Text>
      <Text className="text-base font-semibold text-gray-900">{roadmap.title}</Text>
      {!!roadmap.summary && (
        <Text className="mt-1 text-sm leading-relaxed text-gray-600">{roadmap.summary}</Text>
      )}

      <View className="mt-2 flex-row flex-wrap gap-2">
        <Text className="text-xs text-amber-700">{topics.length} topics</Text>
        {!!roadmap.total_estimated_hours && (
          <Text className="text-xs text-amber-700">· ~{roadmap.total_estimated_hours}h total</Text>
        )}
      </View>

      {/* Long roadmaps scroll inside the card rather than pushing the buttons
          off screen. */}
      <ScrollView className="mt-3 max-h-56" nestedScrollEnabled>
        {topics.map((t, i) => (
          <View key={t.id ?? i} className="mb-2 flex-row gap-2">
            <Text className="text-xs font-semibold text-amber-600">{i + 1}.</Text>
            <View className="flex-1">
              <Text className="text-sm font-medium text-gray-800">{t.title}</Text>
              {!!t.estimated_hours && (
                <Text className="text-[13px] text-gray-400">~{t.estimated_hours}h</Text>
              )}
            </View>
          </View>
        ))}
      </ScrollView>

      <Decision
        {...actions}
        approveLabel="Save roadmap"
        rejectLabel="Discard"
        approvedText="Saved — steps added to your tasks"
        rejectedText="Discarded"
        tone="bg-amber-600"
      />
    </View>
  );
}

function DeleteTasksCard({ proposal, ...actions }: { proposal: DeleteTaskProposal } & Actions) {
  return (
    <View className="rounded-xl border border-red-200 bg-red-50 p-4">
      <Text className="mb-2 text-xs font-semibold tracking-wide text-red-600 uppercase">
        Confirm deletion
      </Text>
      {(proposal.tasks ?? []).map((t) => (
        <View key={t.id} className="mb-1 flex-row gap-2">
          <Text className="text-sm text-red-500">🗑</Text>
          <Text className="flex-1 text-sm text-gray-800">{t.title}</Text>
        </View>
      ))}
      <Decision
        {...actions}
        approveLabel="Delete"
        rejectLabel="Keep"
        approvedText="Deleted"
        rejectedText="Kept"
        tone="bg-red-600"
      />
    </View>
  );
}

/**
 * One suggested resume change, before → after.
 *
 * The struck-through `before` is the exact line in the user's own document, so
 * they can find it and swap it there — which is the whole point, since we never
 * touch their file.
 */
function EditRow({ edit }: { edit: ResumeEdit }) {
  return (
    <View className="mb-2.5 gap-1">
      <Text className="text-[10px] font-semibold tracking-wide text-gray-400 uppercase">
        {edit.section}
      </Text>
      {edit.before ? (
        <View className="rounded-md bg-red-50 px-2 py-1">
          <Text className="text-[11px] leading-relaxed text-red-800 line-through">
            {edit.before}
          </Text>
        </View>
      ) : (
        <Text className="text-[10px] text-gray-400">New — nothing to replace</Text>
      )}
      <View className="rounded-md bg-emerald-50 px-2 py-1">
        <Text className="text-[11px] leading-relaxed text-emerald-900">{edit.after}</Text>
      </View>
    </View>
  );
}

function TailoredResumeCard({
  proposal,
  ...actions
}: { proposal: TailoredResumeProposal } & Actions) {
  const target = [proposal.role_title, proposal.company].filter(Boolean).join(' · ');
  const edits = proposal.edits ?? [];
  const changes = proposal.changes ?? [];

  return (
    <View className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
      <Text className="mb-1 text-xs font-semibold tracking-wide text-indigo-700 uppercase">
        Tailored resume
      </Text>
      {!!target && <Text className="mb-2 text-xs text-gray-500">For {target}</Text>}

      <ScrollView className="max-h-64" nestedScrollEnabled>
        {edits.length > 0
          ? edits.map((edit, i) => <EditRow key={`${edit.section}-${i}`} edit={edit} />)
          : changes.map((change, i) => (
              <View key={i} className="mb-1 flex-row gap-2">
                <Text className="text-xs text-indigo-400">•</Text>
                <Text className="flex-1 text-xs leading-relaxed text-gray-700">{change}</Text>
              </View>
            ))}
        {edits.length === 0 && changes.length === 0 && (
          <Text className="text-xs text-gray-500">No changes were listed.</Text>
        )}
      </ScrollView>

      <Text className="mt-2 text-[11px] leading-relaxed text-gray-500">
        Saved as a new version. Your uploaded resume file is never modified.
      </Text>

      <Decision
        {...actions}
        approveLabel="Save version"
        rejectLabel="Discard"
        approvedText="Saved as a new version"
        rejectedText="Discarded — resume unchanged"
        tone="bg-indigo-600"
      />
    </View>
  );
}

export default function ApprovalCard({ proposal, ...actions }: { proposal: Proposal } & Actions) {
  switch (proposal.type) {
    case 'pa_delete_task':
      return <DeleteTasksCard proposal={proposal} {...actions} />;
    case 'job_save_tailored_resume':
      return <TailoredResumeCard proposal={proposal} {...actions} />;
    case 'save_roadmap':
    case 'update_roadmap':
      return <RoadmapCard proposal={proposal} {...actions} />;
    default:
      return null;
  }
}

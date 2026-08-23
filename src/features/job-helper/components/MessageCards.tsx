/** Rich cards rendered inside job-helper chat bubbles. */
import { Text, TouchableOpacity, View } from 'react-native';
import type { ResumeEdit, TailoredResumeProposal } from '../types';

/**
 * One suggested change, shown as before → after.
 *
 * The `before` line is the point of the whole card: it is the exact text in the
 * user's own document, so they can find it and swap it there, keeping their
 * layout. A card that showed only the new wording would be asking them to trust
 * a rewrite they cannot locate.
 */
function EditRow({ edit }: { edit: ResumeEdit }) {
  return (
    <View className="mb-3 gap-1">
      <Text className="text-[10px] font-semibold tracking-wide text-gray-400 uppercase">
        {edit.section}
      </Text>
      {edit.before ? (
        <View className="rounded-md bg-red-50 px-2.5 py-1.5">
          <Text className="text-xs leading-relaxed text-red-800 line-through">{edit.before}</Text>
        </View>
      ) : (
        <Text className="text-[11px] text-gray-400">New — nothing to replace</Text>
      )}
      <View className="rounded-md bg-emerald-50 px-2.5 py-1.5">
        <Text className="text-xs leading-relaxed text-emerald-900">{edit.after}</Text>
      </View>
      {!!edit.why && <Text className="text-[11px] text-gray-500">{edit.why}</Text>}
    </View>
  );
}

/**
 * The approval gate for a tailored resume.
 *
 * Everything the user needs to say yes or no is on the card — what changed, and
 * the promise that their own file is untouched either way. An approval gate that
 * hides the diff is a rubber stamp.
 */
export function TailoredResumeCard({
  proposal,
  resolved,
  busy,
  onApprove,
  onReject,
}: {
  proposal: TailoredResumeProposal;
  resolved?: 'approved' | 'rejected';
  busy?: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const target = [proposal.role_title, proposal.company].filter(Boolean).join(' · ');
  const changes = proposal.changes ?? [];
  const edits = (proposal as { edits?: ResumeEdit[] }).edits ?? [];

  return (
    <View className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
      <Text className="text-sm font-semibold text-indigo-900">Tailored resume</Text>
      {!!target && <Text className="mb-3 text-xs text-indigo-700">For {target}</Text>}

      {edits.length > 0 ? (
        <View className="mb-2">
          {edits.map((edit, i) => (
            <EditRow key={`${edit.section}-${i}`} edit={edit} />
          ))}
        </View>
      ) : (
        <View className="mb-3 gap-1.5">
          {changes.map((change, i) => (
            <View key={i} className="flex-row gap-2">
              <Text className="text-xs text-indigo-400">•</Text>
              <Text className="flex-1 text-xs leading-relaxed text-gray-700">{change}</Text>
            </View>
          ))}
          {changes.length === 0 && (
            <Text className="text-xs text-gray-500">No changes were listed.</Text>
          )}
        </View>
      )}

      {!!proposal.keywords_added?.length && (
        <View className="mb-3">
          <Text className="mb-1 text-[10px] font-semibold tracking-wide text-gray-500 uppercase">
            Keywords now covered
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {proposal.keywords_added.map((k) => (
              <View key={k} className="rounded-md bg-white px-2 py-0.5">
                <Text className="text-[11px] text-indigo-700">{k}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <Text className="mb-3 text-[11px] leading-relaxed text-gray-500">
        Approving saves this as a new version. Your uploaded resume file is never modified — apply
        these edits in your own document to keep its layout.
      </Text>

      {resolved ? (
        <View className="rounded-lg bg-white/70 py-2">
          <Text className="text-center text-xs font-medium text-gray-500">
            {resolved === 'approved' ? '✓ Saved as a new version' : '✕ Discarded — nothing changed'}
          </Text>
        </View>
      ) : (
        <View className="flex-row gap-2">
          <TouchableOpacity
            onPress={onReject}
            disabled={busy}
            className="flex-1 items-center rounded-lg border border-gray-300 bg-white py-2.5"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-xs font-semibold text-gray-700">Discard</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onApprove}
            disabled={busy}
            className={`flex-1 items-center rounded-lg py-2.5 ${busy ? 'bg-indigo-300' : 'bg-indigo-600'}`}
            activeOpacity={0.8}
            accessibilityRole="button">
            <Text className="text-xs font-semibold text-white">Save version</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

/** Shown after a turn saved a version — the two ways to actually use it. */
export function SavedVersionCard({
  resumeId,
  onDownload,
}: {
  resumeId: string;
  onDownload: (fmt: 'pdf' | 'docx') => void;
}) {
  return (
    <View className="rounded-xl border border-gray-200 bg-white p-4">
      <Text className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">
        Saved version
      </Text>
      <Text className="mb-3 text-xs leading-relaxed text-gray-500">
        Download it, or apply the edits in your own file — both work, and your original is
        untouched.
      </Text>
      <View className="flex-row gap-2">
        {(['pdf', 'docx'] as const).map((fmt) => (
          <TouchableOpacity
            key={fmt}
            onPress={() => onDownload(fmt)}
            className="rounded-lg bg-gray-100 px-3 py-2"
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Download as ${fmt}`}>
            <Text className="text-xs font-medium text-gray-700">Download .{fmt}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text className="mt-2 text-[10px] text-gray-400">Version {resumeId.slice(-6)}</Text>
    </View>
  );
}

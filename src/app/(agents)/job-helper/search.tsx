import { ChipRow } from '@/features/job-helper/components/common';
import { listingKey, useJobHelperStore } from '@/features/job-helper/store';
import type { JobListing } from '@/features/job-helper/types';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

/**
 * Browsing job boards.
 *
 * Searching and tracking are deliberately separate here, as they are on the
 * server: this screen saves nothing. "Track this" is what turns a listing into
 * an application, and it costs an analysis call, so it is a button the user
 * presses rather than something that happens to every result they scroll past.
 */
function ListingCard({
  listing,
  tracking,
  onTrack,
}: {
  listing: JobListing;
  tracking: boolean;
  onTrack: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const preview = listing.description.slice(0, 240);

  return (
    <View className="mb-3 rounded-xl border border-gray-200 bg-white p-4">
      <View className="mb-1 flex-row items-start gap-2">
        <Text className="flex-1 text-sm font-semibold text-gray-900">{listing.title}</Text>
        {listing.remote && (
          <View className="rounded-md bg-emerald-50 px-2 py-0.5">
            <Text className="text-[10px] font-semibold text-emerald-700">Remote</Text>
          </View>
        )}
      </View>

      <Text className="mb-2 text-xs text-gray-500">
        {[listing.company, listing.location].filter(Boolean).join(' · ') || 'Company not stated'}
        {listing.salary ? ` · ${listing.salary}` : ''}
      </Text>

      {!!listing.description && (
        <>
          <Text className="mb-2 text-xs leading-relaxed text-gray-600">
            {expanded ? listing.description : preview}
            {!expanded && listing.description.length > 240 ? '…' : ''}
          </Text>
          {listing.description.length > 240 && (
            <TouchableOpacity onPress={() => setExpanded((v) => !v)} activeOpacity={0.7}>
              <Text className="mb-2 text-xs font-medium text-indigo-600">
                {expanded ? 'Show less' : 'Read full posting'}
              </Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {/* The board gave a teaser, so say so — the tracked analysis will be thin
          unless the full posting is fetched or pasted. */}
      {listing.description_truncated && (
        <Text className="mb-2 text-[11px] text-amber-700">
          This board only returns a summary. Open the posting for the full requirements.
        </Text>
      )}

      <View className="flex-row gap-2">
        <TouchableOpacity
          onPress={onTrack}
          disabled={tracking}
          className={`flex-1 items-center rounded-lg py-2 ${tracking ? 'bg-indigo-300' : 'bg-indigo-600'}`}
          activeOpacity={0.8}
          accessibilityRole="button">
          {tracking ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <Text className="text-xs font-semibold text-white">Track this</Text>
          )}
        </TouchableOpacity>
        {!!listing.url && (
          <TouchableOpacity
            onPress={() => Linking.openURL(listing.url)}
            className="rounded-lg border border-gray-300 px-3 py-2"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-xs font-medium text-gray-700">Open</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function JobSearchScreen() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [location, setLocation] = useState('');
  const [remote, setRemote] = useState(false);
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null);

  const { search, searchLoading, searchError, lastQuery, runSearch, trackPosting } =
    useJobHelperStore();

  const submit = () => {
    const query = q.trim();
    if (!query || searchLoading) return;
    runSearch({ q: query, location: location.trim() || undefined, remote, limit: 10 });
  };

  const track = async (listing: JobListing) => {
    setTrackingUrl(listing.url);
    try {
      // The description the board already gave us is sent as the posting text,
      // so tracking costs one analysis rather than a re-fetch of the page.
      const app = await trackPosting({
        jd_text: listing.description || undefined,
        source_url: listing.url || undefined,
      });
      Toast.show({ type: 'success', text1: 'Tracking', text2: listing.title });
      router.push(`/job-helper/application/${app.id}` as any);
    } catch (e: any) {
      Toast.show({
        type: 'error',
        text1: 'Could not track that',
        text2: e?.message ?? 'Try pasting the description instead.',
      });
    } finally {
      setTrackingUrl(null);
    }
  };

  return (
    <ScrollView
      className="bg-bg flex-1"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, maxWidth: 768, width: '100%', alignSelf: 'center' }}>
      <View className="mb-4 gap-2">
        <TextInput
          className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800"
          placeholder="Role and skills, e.g. python backend engineer"
          placeholderTextColor="#9ca3af"
          value={q}
          onChangeText={setQ}
          onSubmitEditing={submit}
          accessibilityLabel="What kind of job"
        />
        <TextInput
          className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800"
          placeholder="Location (optional)"
          placeholderTextColor="#9ca3af"
          value={location}
          onChangeText={setLocation}
          onSubmitEditing={submit}
          accessibilityLabel="Location"
        />
        <View className="flex-row items-center justify-between rounded-xl border border-gray-200 bg-white px-4 py-2.5">
          <Text className="text-sm text-gray-700">Remote only</Text>
          <Switch value={remote} onValueChange={setRemote} accessibilityLabel="Remote only" />
        </View>
        <TouchableOpacity
          onPress={submit}
          disabled={!q.trim() || searchLoading}
          className={`items-center rounded-xl py-3 ${
            !q.trim() || searchLoading ? 'bg-gray-200' : 'bg-indigo-600'
          }`}
          activeOpacity={0.8}
          accessibilityRole="button">
          {searchLoading ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <Text className="text-sm font-semibold text-white">Search</Text>
          )}
        </TouchableOpacity>
      </View>

      {!!searchError && (
        <View className="mb-3 rounded-xl bg-red-50 px-4 py-3">
          <Text className="text-sm text-red-700">{searchError}</Text>
        </View>
      )}

      {/* The board's own caveat about what it covers. Passed through rather than
          hidden — a partial view presented as the whole market is a lie. */}
      {!!search?.note && (
        <View className="mb-3 rounded-xl bg-amber-50 px-4 py-3">
          <Text className="text-xs leading-relaxed text-amber-800">{search.note}</Text>
          <Text className="mt-1 text-[10px] text-amber-600">via {search.provider}</Text>
        </View>
      )}

      {search?.listings.map((listing, i) => (
        <ListingCard
          key={listingKey(listing, i)}
          listing={listing}
          tracking={trackingUrl === listing.url}
          onTrack={() => track(listing)}
        />
      ))}

      {!searchLoading && !search && !searchError && (
        <View className="items-center py-10">
          <Text className="mb-2 text-4xl">🔍</Text>
          <Text className="text-center text-sm leading-relaxed text-gray-400">
            Search openings, then track the ones{'\n'}worth applying to.
          </Text>
          <View className="mt-4">
            <ChipRow
              items={['python backend', 'react native', 'data engineer', 'devops']}
              tint="bg-gray-100 text-gray-600"
            />
          </View>
        </View>
      )}

      {!searchLoading && search && search.listings.length === 0 && (
        <View className="items-center py-8">
          <Text className="text-sm text-gray-400">
            Nothing matched “{lastQuery}”. Try fewer words.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

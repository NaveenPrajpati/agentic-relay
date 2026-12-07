import { Badge, SectionLabel } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, InsetCard } from '@/components/ui/Card';
import { PageBody } from '@/components/ui/Page';
import ScreenHeader from '@/components/ui/ScreenHeader';
import { useColors } from '@/components/ui/theme';
import { confirmDestructive } from '@/features/personal-assistant/components/common';
import {
  ago,
  errorMessage,
  inr,
  isActive,
  lastMove,
  MAX_TRACK_DAYS,
  parseDays,
  timeLeft,
} from '@/features/price-tracker/format';
import {
  useExtendProduct,
  useRefreshProduct,
  useRemoveProduct,
  useTrackedProducts,
  useTrackProduct,
} from '@/features/price-tracker/queries';
import type { TrackedProduct } from '@/features/price-tracker/types';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

const DAY_PRESETS = [7, 15, 30, 60];

/** The days field plus its shortcuts — used to start tracking and to extend it. */
function DaysField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const colors = useColors();
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <TextInput
        className="border-line bg-surface-alt text-ink w-16 rounded-lg border px-3 py-2 text-center text-[15px] font-semibold"
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 2))}
        keyboardType="number-pad"
        placeholder="30"
        placeholderTextColor={colors.inkFaint}
        accessibilityLabel="Days to track"
      />
      <Text className="text-ink-soft text-[13px]">days</Text>
      {DAY_PRESETS.map((days) => {
        const selected = value === String(days);
        return (
          <TouchableOpacity
            key={days}
            onPress={() => onChange(String(days))}
            className={`rounded-lg border px-3 py-2 ${
              selected ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
            }`}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${days} days`}>
            <Text
              className={`text-[13px] ${selected ? 'text-primary font-semibold' : 'text-ink-soft'}`}>
              {days}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function AddProduct() {
  const colors = useColors();
  const [link, setLink] = useState('');
  const [days, setDays] = useState('30');
  const track = useTrackProduct();

  const parsedDays = parseDays(days);
  const ready = !!link.trim() && parsedDays !== null;

  const submit = () => {
    if (!ready || track.isPending) return;
    track.mutate(
      { link: link.trim(), days: parsedDays },
      {
        onSuccess: ({ product, created }) => {
          setLink('');
          Toast.show({
            type: 'success',
            text1: created ? 'Tracking started' : 'Already tracked. Days restarted.',
            text2: `${inr(product.price)} now · ${parsedDays} days`,
          });
        },
        onError: (error) =>
          Toast.show({
            type: 'error',
            text1: 'Could not track that',
            text2: errorMessage(error, 'Check the link and try again.'),
          }),
      }
    );
  };

  return (
    <Card className="mb-5">
      <Text className="text-ink mb-1 text-[15px] font-bold">Track a product</Text>
      <Text className="text-ink-soft mb-3 text-[13px] leading-relaxed">
        Paste a Flipkart product link. You get a notification each time the price goes lower.
      </Text>

      <TextInput
        className="border-line bg-surface-alt text-ink mb-3 rounded-xl border px-4 py-3 text-[15px]"
        placeholder="https://www.flipkart.com/…"
        placeholderTextColor={colors.inkFaint}
        value={link}
        onChangeText={setLink}
        onSubmitEditing={submit}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        accessibilityLabel="Flipkart product link"
      />

      <Text className="text-ink-soft mb-2 text-[13px]">Track for</Text>
      <DaysField value={days} onChange={setDays} />
      {!!days && parsedDays === null && (
        <Text className="text-danger mt-2 text-[13px]">Enter 1 to {MAX_TRACK_DAYS} days.</Text>
      )}

      <View className="mt-4 flex-row">
        <Button
          label="Track price"
          onPress={submit}
          disabled={!ready}
          loading={track.isPending}
          loadingLabel="Reading the price…"
          full
        />
      </View>
    </Card>
  );
}

function ProductCard({ product, focused }: { product: TrackedProduct; focused: boolean }) {
  const [extending, setExtending] = useState(false);
  const [days, setDays] = useState(String(product.track_days));
  const [showDetails, setShowDetails] = useState(false);
  const refresh = useRefreshProduct();
  const extend = useExtendProduct();
  const remove = useRemoveProduct();

  const active = isActive(product);
  const move = lastMove(product);
  const hasCardPrice = product.card_price != null && product.card_price < product.price;
  const parsedDays = parseDays(days);
  // Newest first: the last change is the one a returning user is looking for.
  const history = [...product.history].reverse();
  const hasDetails = product.card_offers.length > 1 || history.length > 1;

  const onRefresh = () =>
    refresh.mutate(product.id, {
      onSuccess: (next) =>
        Toast.show({
          type: 'success',
          text1: next.price < product.price ? 'Price dropped' : 'Price checked',
          text2: inr(next.price),
        }),
      onError: (error) =>
        Toast.show({
          type: 'error',
          text1: 'Could not check the price',
          text2: errorMessage(error, 'Try again in a bit.'),
        }),
    });

  const onExtend = () => {
    if (parsedDays === null) return;
    extend.mutate(
      { id: product.id, days: parsedDays },
      {
        onSuccess: () => {
          setExtending(false);
          Toast.show({ type: 'success', text1: `Tracking for ${parsedDays} days from today` });
        },
        onError: (error) =>
          Toast.show({
            type: 'error',
            text1: 'Could not update tracking',
            text2: errorMessage(error, 'Try again in a bit.'),
          }),
      }
    );
  };

  const onRemove = () =>
    confirmDestructive('Stop tracking', `Stop tracking “${product.title}”?`, () =>
      remove.mutate(product.id, {
        onError: () => Toast.show({ type: 'error', text1: 'Could not remove that' }),
      })
    );

  return (
    <Card className={`mb-3 ${focused ? 'border-primary' : ''} ${active ? '' : 'opacity-70'}`}>
      <View className="flex-row gap-3">
        {!!product.image && (
          <Image
            source={{ uri: product.image }}
            className="bg-surface-alt h-16 w-16 rounded-lg"
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        )}
        <View className="flex-1">
          <Text className="text-ink text-[15px] leading-snug font-semibold" numberOfLines={2}>
            {product.title}
          </Text>
          <View className="mt-1.5 flex-row flex-wrap gap-1.5">
            <Badge label={timeLeft(product)} tone={active ? 'primary' : 'neutral'} dot={active} />
            {product.in_stock === false && <Badge label="Out of stock" tone="warning" />}
          </View>
        </View>
      </View>

      <View className="mt-4 flex-row gap-3">
        <View className="flex-1">
          <Text className="text-ink-faint text-[12px] font-bold tracking-wider uppercase">
            Price
          </Text>
          <Text className="text-ink mt-0.5 text-[24px] font-extrabold">{inr(product.price)}</Text>
          {!!product.mrp && product.mrp > product.price && (
            <Text className="text-ink-faint text-[13px] line-through">{inr(product.mrp)}</Text>
          )}
        </View>
        <View className="flex-1">
          <Text className="text-ink-faint text-[12px] font-bold tracking-wider uppercase">
            With card
          </Text>
          {hasCardPrice ? (
            <>
              <Text className="text-success mt-0.5 text-[24px] font-extrabold">
                {inr(product.card_price!)}
              </Text>
              <Text className="text-ink-soft text-[13px]" numberOfLines={2}>
                {product.card_offer ?? 'Best offer on Flipkart'}
              </Text>
            </>
          ) : (
            <Text className="text-ink-soft mt-1.5 text-[13px] leading-relaxed">
              No card offer listed
            </Text>
          )}
        </View>
      </View>

      <View className="mt-3 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        {move && (
          <Text
            className={`text-[13px] font-semibold ${
              move.direction === 'down' ? 'text-success' : 'text-danger'
            }`}>
            {move.direction === 'down' ? '↓' : '↑'} {inr(move.amount)} since the last price
          </Text>
        )}
        {product.lowest_price < product.price && (
          <Text className="text-ink-soft text-[13px]">Lowest {inr(product.lowest_price)}</Text>
        )}
        <Text className="text-ink-faint text-[13px]">Checked {ago(product.last_checked_at)}</Text>
      </View>

      {!!product.last_error && (
        <View className="bg-warning-soft mt-3 rounded-lg px-3 py-2">
          <Text className="text-ink text-[13px] leading-relaxed">
            The last check couldn’t read the price. This is the price from{' '}
            {ago(product.last_checked_at)}.
          </Text>
        </View>
      )}

      {hasDetails && (
        <TouchableOpacity
          onPress={() => setShowDetails((open) => !open)}
          className="mt-3 self-start"
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDetails }}>
          <Text className="text-primary text-[13px] font-semibold">
            {showDetails ? 'Hide details' : 'Card offers and price changes'}
          </Text>
        </TouchableOpacity>
      )}

      {showDetails && (
        <InsetCard className="mt-2 gap-3">
          {product.card_offers.length > 0 && (
            <View>
              <SectionLabel>Card offers</SectionLabel>
              {product.card_offers.map((offer) => (
                <View
                  key={`${offer.bank}-${offer.card ?? ''}`}
                  className="flex-row items-start justify-between gap-3 py-1">
                  <Text className="text-ink flex-1 text-[13px]">
                    {offer.bank}
                    {offer.card ? ` · ${offer.card}` : ''}
                  </Text>
                  <Text className="text-ink text-[13px] font-semibold">
                    {inr(offer.price)}{' '}
                    <Text className="text-ink-soft font-normal">({inr(offer.discount)} off)</Text>
                  </Text>
                </View>
              ))}
            </View>
          )}
          {history.length > 1 && (
            <View>
              <SectionLabel>Price changes</SectionLabel>
              {history.map((point) => (
                <View key={point.at} className="flex-row justify-between gap-3 py-1">
                  <Text className="text-ink-soft text-[13px]">
                    {new Date(point.at).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </Text>
                  <Text className="text-ink text-[13px] font-semibold">
                    {inr(point.price)}
                    {point.card_price != null && point.card_price < point.price && (
                      <Text className="text-ink-soft font-normal">
                        {'  '}
                        {inr(point.card_price)} with card
                      </Text>
                    )}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </InsetCard>
      )}

      {extending && (
        <InsetCard className="mt-3">
          <Text className="text-ink-soft mb-2 text-[13px]">Track from today for</Text>
          <DaysField value={days} onChange={setDays} />
          <View className="mt-3 flex-row gap-2">
            <Button
              label="Save"
              size="sm"
              onPress={onExtend}
              disabled={parsedDays === null}
              loading={extend.isPending}
            />
            <Button label="Cancel" size="sm" variant="ghost" onPress={() => setExtending(false)} />
          </View>
        </InsetCard>
      )}

      <View className="mt-4 flex-row flex-wrap gap-2">
        <Button
          label="Open"
          size="sm"
          variant="secondary"
          onPress={() => Linking.openURL(product.url)}
          accessibilityHint="Opens the product on Flipkart"
        />
        <Button
          label="Check now"
          size="sm"
          variant="secondary"
          onPress={onRefresh}
          loading={refresh.isPending}
          loadingLabel="Checking…"
        />
        {!extending && (
          <Button
            label={active ? 'Change days' : 'Track again'}
            size="sm"
            variant="secondary"
            onPress={() => setExtending(true)}
          />
        )}
        <Button
          label="Remove"
          size="sm"
          variant="destructive"
          onPress={onRemove}
          loading={remove.isPending}
        />
      </View>
    </Card>
  );
}

/**
 * The price tracker: paste a Flipkart link, choose how many days, and the
 * server checks the price on a schedule and pushes a notification when it is
 * lower than the reading before. Everything shown here is the server's last
 * reading — the screen never fetches a marketplace itself.
 */
export default function PriceTrackerScreen() {
  // Set by a tapped price-drop notification; marks the product it was about.
  const { productId } = useLocalSearchParams<{ productId?: string }>();
  const { data, isLoading, isError, isRefetching, refetch } = useTrackedProducts();

  // The sweep changes prices while the app is closed, so a cached list is the
  // one thing this screen should not trust on arrival.
  useFocusEffect(
    useCallback(() => {
      // Don't cancel the mount fetch that is already on its way.
      refetch({ cancelRefetch: false });
    }, [refetch])
  );

  const products = data ?? [];
  const active = products.filter((product) => isActive(product));
  const ended = products.filter((product) => !isActive(product));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }} className="bg-bg">
      <ScreenHeader title="Price Tracker" subtitle="Flipkart prices, with card offers" />

      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }>
        <PageBody>
          {/* A form and a list of cards: narrower than the 1120px column reads better. */}
          <View className="w-full max-w-[720px] self-center">
            <AddProduct />

            {isLoading && (
              <View className="items-center py-10">
                <ActivityIndicator size="large" />
              </View>
            )}

            {isError && !data && (
              <Card className="items-center">
                <Text className="text-ink mb-3 text-[15px]">
                  Couldn’t load your tracked products.
                </Text>
                <Button label="Try again" variant="secondary" onPress={() => refetch()} />
              </Card>
            )}

            {!isLoading && !isError && products.length === 0 && (
              <View className="items-center px-6 py-8">
                <Text className="mb-2 text-4xl">🏷️</Text>
                <Text className="text-ink mb-1 text-base font-semibold">Nothing tracked yet</Text>
                <Text className="text-ink-faint text-center text-[13px] leading-relaxed">
                  In the Flipkart app, open a product, tap Share and copy the link. Paste it above.
                </Text>
              </View>
            )}

            {active.length > 0 && (
              <View className="mb-2">
                <SectionLabel>{`Tracking · ${active.length}`}</SectionLabel>
                {active.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    focused={product.id === productId}
                  />
                ))}
              </View>
            )}

            {ended.length > 0 && (
              <View>
                <SectionLabel>{`Ended · ${ended.length}`}</SectionLabel>
                {ended.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    focused={product.id === productId}
                  />
                ))}
              </View>
            )}
          </View>
        </PageBody>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * The iOS home screen / Lock Screen widget, via `expo-widgets`.
 *
 * The layout function is marked `'widget'`, which is what lets it be bundled
 * separately and evaluated inside the WidgetKit extension rather than in the
 * app. That has a hard consequence: it may only use `@expo/ui/swift-ui` and its
 * own props. No Zustand, no fetch, no NativeWind — none of that exists in the
 * extension. All state arrives as `props`, pushed by `syncDigestWidget`.
 *
 * This file is `.ios.tsx` on purpose: `@expo/ui/swift-ui` resolves to SwiftUI
 * source that requires native views, so importing it on Android would throw at
 * module scope. Metro picks the platform sibling instead.
 */
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, lineLimit, padding, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { WIDGET_DEEP_LINK } from './deepLink';
import {
  badge,
  badgeCaption,
  headline,
  subline,
  tone,
  toWidgetData,
  type DigestWidgetData,
} from './payload';
import type { Digest } from '../types';

/** Must match the `name` in the `expo-widgets` plugin config in app.json. */
const WIDGET_NAME = 'UnreadDigests';

// The queue count is the one thing readable at a glance, so it carries the
// accent; everything else is deliberately secondary. Grey for `unsynced`, so a
// widget with no data never reads as a real result.
const TINT = {
  waiting: '#F59E0B',
  caughtUp: '#22C55E',
  unsynced: '#8E8E93',
} as const;

/**
 * Everything the layout renders, already worked out.
 *
 * The babel plugin turns a `'widget'` function into a *string* of its own body,
 * which the extension evaluates with only `@expo/ui/swift-ui`, its modifiers and
 * React as globals. Nothing else in this module survives the trip: `TINT`,
 * `headline()`, `WIDGET_DEEP_LINK` — all would be ReferenceErrors inside the
 * extension, and a widget whose layout throws renders as an empty tile. So the
 * copy, the tint and the link are computed here in the app and travel as props.
 */
type IosWidgetProps = {
  headline: string;
  subline: string;
  badge: string;
  caption: string;
  roadmap: string | null;
  tint: string;
  url: string;
};

function toIosWidgetProps(data: DigestWidgetData): IosWidgetProps {
  return {
    headline: headline(data),
    subline: subline(data),
    badge: badge(data),
    caption: badgeCaption(data),
    roadmap: data.roadmap,
    tint: TINT[tone(data)],
    url: WIDGET_DEEP_LINK,
  };
}

// Reads nothing but `props` and `environment` — see `IosWidgetProps`.
function UnreadDigestsLayout(props: IosWidgetProps, environment: WidgetEnvironment) {
  'widget';

  // Before the app's first push the extension has no props at all, so every
  // field needs its own fallback rather than trusting the type.
  const title = props.headline || 'Not synced yet';
  const detail = props.subline || 'Open the app to load your digests';
  const glyph = props.badge || '–';
  const caption = props.caption || 'no data';
  const tint = props.tint || '#8E8E93';
  const link = widgetURL(props.url || 'agenticrelay:///learning');

  // Lock Screen accessory families are monochrome and tiny — a count and a
  // word is all that survives at that size.
  if (environment.widgetFamily === 'accessoryInline') {
    return <Text>{title}</Text>;
  }

  if (environment.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[link]}>
        <Text modifiers={[font({ size: 15, weight: 'semibold' })]}>{title}</Text>
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{detail}</Text>
      </VStack>
    );
  }

  if (environment.widgetFamily === 'systemMedium') {
    return (
      <HStack spacing={14} modifiers={[padding({ all: 16 }), link]}>
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ size: 44, weight: 'bold' }), foregroundStyle(tint)]}>
            {glyph}
          </Text>
          <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle('#8E8E93')]}>
            {caption}
          </Text>
        </VStack>

        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(1)]}>{title}</Text>
          <Text modifiers={[font({ size: 13 }), foregroundStyle('#8E8E93'), lineLimit(2)]}>
            {detail}
          </Text>
          {!!props.roadmap && (
            <Text modifiers={[font({ size: 11 }), foregroundStyle('#8E8E93'), lineLimit(1)]}>
              {props.roadmap}
            </Text>
          )}
        </VStack>
        <Spacer />
      </HStack>
    );
  }

  // systemSmall — the default. Only the count and the topic fit.
  return (
    <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 14 }), link]}>
      <Text modifiers={[font({ size: 40, weight: 'bold' }), foregroundStyle(tint)]}>{glyph}</Text>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>{title}</Text>
      <Spacer />
      <Text modifiers={[font({ size: 11 }), foregroundStyle('#8E8E93'), lineLimit(2)]}>
        {detail}
      </Text>
    </VStack>
  );
}

const widget = createWidget<IosWidgetProps>(WIDGET_NAME, UnreadDigestsLayout);

/**
 * Pushes the current queue to the widget.
 *
 * `updateSnapshot` rather than `updateTimeline`: the queue changes when the
 * learner acts or the server drips a new digest, neither of which is on a clock
 * we could schedule ahead of time.
 */
export function syncDigestWidget(digests: Digest[]): void {
  try {
    widget.updateSnapshot(toIosWidgetProps(toWidgetData(digests)));
  } catch {
    // Never let a widget refresh take a screen down with it.
  }
}

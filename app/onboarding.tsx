import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon, IconName } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { useOnboarding } from '@/hooks/useOnboarding';
import { colors, spacing, typography } from '@/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Page = {
  eyebrow: string;
  title: string;
  body: string;
  visual: 'aperture' | 'stack' | 'people';
};

const PAGES: Page[] = [
  {
    eyebrow: 'Your shelf',
    title: 'The watches you actually own.',
    body: 'WristShelf is a collector’s shelf, not a catalog. Everything here belongs to someone who photographed it.',
    visual: 'stack',
  },
  {
    eyebrow: 'Your photos',
    title: 'A watch joins the shelf when you photograph it.',
    body: 'Wrist shot, box shot, whatever. No photo, no shelf — that’s the whole rule.',
    visual: 'aperture',
  },
  {
    eyebrow: 'Your community',
    title: 'Share what you own, see what others do.',
    body: 'Follow collectors, react to their pictures, discover new references from real shelves.',
    visual: 'people',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { markComplete } = useOnboarding();
  const scrollRef = useRef<ScrollView>(null);
  const [pageIndex, setPageIndex] = useState(0);

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    if (idx !== pageIndex) setPageIndex(idx);
  }

  function goNext() {
    if (pageIndex < PAGES.length - 1) {
      scrollRef.current?.scrollTo({ x: (pageIndex + 1) * SCREEN_WIDTH, animated: true });
      return;
    }
    // Last page CTA lands the user on the camera, not on a generic "get
    // started" screen. The rule is easier to internalize when the first
    // action after learning it is the one the rule describes.
    markComplete().finally(() => {
      router.replace('/collection/add');
    });
  }

  async function skip() {
    await markComplete();
    router.replace('/(tabs)/explore');
  }

  const isLast = pageIndex === PAGES.length - 1;

  return (
    <Screen padded={false}>
      <View style={styles.topRow}>
        <View style={styles.dots}>
          {PAGES.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === pageIndex && styles.dotActive]}
            />
          ))}
        </View>
        {!isLast ? (
          <Pressable onPress={skip} hitSlop={12}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        style={styles.pager}
      >
        {PAGES.map((page) => (
          <View key={page.eyebrow} style={styles.page}>
            <View style={styles.visualWrap}>
              <PageVisual kind={page.visual} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.eyebrow}>{page.eyebrow}</Text>
              <Text style={styles.title}>{page.title}</Text>
              <Text style={styles.body}>{page.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        {isLast ? (
          <>
            <PrimaryButton label="Add your first watch" onPress={goNext} />
            <PrimaryButton label="Later" variant="secondary" onPress={skip} />
          </>
        ) : (
          <PrimaryButton label="Next" onPress={goNext} />
        )}
      </View>
    </Screen>
  );
}

function PageVisual({ kind }: { kind: Page['visual'] }) {
  if (kind === 'aperture') {
    return <Aperture size={140} motion="idle" />;
  }
  if (kind === 'stack') {
    return <ShelfStack />;
  }
  return <CommunityFrame />;
}

/** Three watch-face silhouettes stacked like a real shelf edge — matches the
 *  Shelf tab's own visual grammar. */
function ShelfStack() {
  return (
    <View style={styles.stack}>
      <View style={[styles.dial, styles.dialBack]} />
      <View style={[styles.dial, styles.dialMid]} />
      <View style={[styles.dial, styles.dialFront]} />
    </View>
  );
}

/** Overlapping avatar-frames — same shape family as CollectorRow. */
function CommunityFrame() {
  const items: { name: IconName; offset: number }[] = [
    { name: 'person', offset: -48 },
    { name: 'person', offset: 0 },
    { name: 'person', offset: 48 },
  ];
  return (
    <View style={styles.communityRow}>
      {items.map((item, i) => (
        <View
          key={i}
          style={[
            styles.avatar,
            { transform: [{ translateX: item.offset }] },
            i === 1 && styles.avatarFront,
          ]}
        >
          <Icon name={item.name} size={26} color={colors.gold} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotActive: {
    backgroundColor: colors.gold,
    width: 20,
  },
  skipText: { ...typography.caption, color: colors.textMuted },

  pager: { flex: 1 },
  page: {
    width: SCREEN_WIDTH,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
  },
  visualWrap: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxl,
  },
  copy: { gap: spacing.sm, alignItems: 'flex-start' },
  eyebrow: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    fontSize: 28,
    lineHeight: 34,
  },
  body: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },

  footer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },

  stack: {
    width: 200,
    height: 160,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dial: {
    position: 'absolute',
    borderRadius: 100,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.surface,
  },
  dialBack: {
    width: 120,
    height: 120,
    top: 0,
    left: 20,
    opacity: 0.35,
  },
  dialMid: {
    width: 128,
    height: 128,
    top: 12,
    left: -8,
    opacity: 0.6,
  },
  dialFront: {
    width: 132,
    height: 132,
    top: 24,
    left: 44,
  },

  communityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: -20,
  },
  avatarFront: {
    zIndex: 1,
    borderColor: colors.gold,
    backgroundColor: colors.surfaceElevated,
    width: 96,
    height: 96,
    borderRadius: 48,
  },
});


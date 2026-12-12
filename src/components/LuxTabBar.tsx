import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import { ComponentProps, useEffect, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Icon, IconName } from '@/components/Icon';
import { haptics } from '@/lib/haptics';
import { colors, fonts, gradients, radius, shadows, spacing, springs } from '@/theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export const TAB_ICONS: Record<string, { on: IconName; off: IconName }> = {
  collection: { on: 'hora-shelf', off: 'hora-shelf' },
  explore: { on: 'hora-home', off: 'hora-home' },
  rooms: { on: 'hora-rooms', off: 'hora-rooms' },
  profile: { on: 'hora-profile', off: 'hora-profile' },
};

const BAR_HEIGHT = 68;
const INDICATOR_W = 52;

function TabItem({
  label,
  icon,
  focused,
  onPress,
  onLongPress,
}: {
  label: string;
  icon: { on: IconName; off: IconName };
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.set(withSpring(focused ? 1 : 0, springs.snappy));
  }, [focused, progress]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(progress.get(), [0, 1], [3, -1]) },
      { scale: interpolate(progress.get(), [0, 1], [1, 1.08]) },
    ],
  }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 1], [0.0, 1]),
    transform: [{ translateY: interpolate(progress.get(), [0, 1], [4, 0]) }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
    >
      <Animated.View style={iconStyle}>
        <Icon
          name={focused ? icon.on : icon.off}
          size={29}
          active={focused}
          color={focused ? colors.goldLight : colors.textMuted}
        />
      </Animated.View>
      <Animated.Text style={[styles.label, labelStyle]} numberOfLines={1}>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

/**
 * Floating glass tab bar: a rounded capsule hovering above the bottom edge,
 * with a gold-glow indicator that springs between tabs. Laid out in normal
 * flow (not absolute) so no screen needs extra bottom padding.
 */
export function LuxTabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const slot = count ? width / count : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    if (!slot) return;
    x.set(withSpring(state.index * slot + (slot - INDICATOR_W) / 2, springs.snappy));
  }, [state.index, slot, x]);

  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (!width) x.set(state.index * (w / count) + (w / count - INDICATOR_W) / 2);
    setWidth(w);
  };

  return (
    <View style={[styles.host, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={[styles.bar, shadows.lg]} onLayout={onLayout}>
        {Platform.OS === 'ios' ? (
          <BlurView intensity={40} tint="dark" style={[StyleSheet.absoluteFill, styles.round]} />
        ) : null}
        <View style={[StyleSheet.absoluteFill, styles.round, styles.glass]} />

        {width > 0 && (
          <Animated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]}>
            <LinearGradient
              colors={gradients.goldGlow}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.indicatorLine} />
          </Animated.View>
        )}

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              haptics.select();
              navigateToTab(route.key);
            }
          };
          const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });

          return (
            <TabItem
              key={route.key}
              label={label}
              icon={TAB_ICONS[route.name] ?? { on: 'ellipse-outline', off: 'ellipse-outline' }}
              focused={focused}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  bar: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  round: { borderRadius: radius.pill, overflow: 'hidden' },
  glass: { backgroundColor: Platform.OS === 'ios' ? 'rgba(21,21,23,0.55)' : colors.surface },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 10, letterSpacing: 0.4, color: colors.goldLight },
  indicator: {
    position: 'absolute',
    top: 0,
    width: INDICATOR_W,
    height: BAR_HEIGHT * 0.7,
    alignItems: 'center',
    borderBottomLeftRadius: INDICATOR_W / 2,
    borderBottomRightRadius: INDICATOR_W / 2,
    overflow: 'hidden',
  },
  indicatorLine: { width: 22, height: 2, borderRadius: 1, backgroundColor: colors.gold },
});


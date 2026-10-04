import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, gradients } from '@/theme';

type Props = {
  uri?: string | null;
  name?: string | null;
  size?: number;
  /** Gold gradient ring — profile headers, featured collectors. */
  ring?: boolean;
  style?: StyleProp<ViewStyle>;
};

function initials(name?: string | null): string {
  if (!name) return '·';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '·';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

/** Photo or serif initials on a dark disc, optionally inside a gold ring. */
export function Avatar({ uri, name, size = 40, ring = false, style }: Props) {
  const ringWidth = ring ? Math.max(1.5, Math.round(size / 28)) : 0;
  const gap = ring ? Math.max(2, Math.round(size / 24)) : 0;
  const inner = size - (ringWidth + gap) * 2;

  const disc = (
    <View style={[styles.disc, { width: inner, height: inner, borderRadius: inner / 2 }]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={250}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={[styles.initials, { fontSize: inner * 0.4 }]} allowFontScaling={false}>
          {initials(name)}
        </Text>
      )}
    </View>
  );

  if (!ring) return <View style={style}>{disc}</View>;

  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style]}>
      {/* Clipped by the parent too: LinearGradient's own borderRadius isn't
          honoured everywhere (older Android), which would square the ring. */}
      <LinearGradient
        colors={gradients.goldSheen}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          styles.gap,
          { margin: ringWidth, borderRadius: (size - ringWidth * 2) / 2, padding: gap },
        ]}
      >
        {disc}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: {
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gap: { backgroundColor: colors.bg, flex: 1 },
  initials: { fontFamily: fonts.displaySemiBold, color: colors.goldLight },
});

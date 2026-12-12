import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, gradients } from '@/theme';

/** Up to two initials from the room's name: "Speedy Tuesday crew" → "ST". */
function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '·';
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0];
  return letters.toUpperCase();
}

/**
 * A room's seal: its monogram set inside two rings, like the crest on a
 * private salon's door. The rooms you host carry a full champagne outer ring.
 * When the host has set a picture, it fills the seal instead of the letters.
 */
export function RoomCrest({
  name,
  photoURL,
  size = 52,
  host = false,
}: {
  name: string;
  photoURL?: string;
  size?: number;
  host?: boolean;
}) {
  const inset = Math.max(3, Math.round(size * 0.08));
  return (
    <View
      style={[
        styles.outer,
        { width: size, height: size, borderRadius: size / 2 },
        host ? styles.outerHost : null,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LinearGradient colors={gradients.surfaceLit} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} />
      <View
        style={[
          styles.inner,
          { top: inset, left: inset, right: inset, bottom: inset, borderRadius: size / 2 - inset },
        ]}
      />
      <Text style={[styles.letters, { fontSize: size * 0.36, lineHeight: size * 0.44 }]}>{monogram(name)}</Text>
      {photoURL ? (
        <Image
          source={photoURL}
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
          contentFit="cover"
          transition={200}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    overflow: 'hidden',
  },
  outerHost: { borderWidth: 1, borderColor: colors.gold },
  inner: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairlineGold },
  letters: { fontFamily: fonts.displaySemiBold, color: colors.goldLight, letterSpacing: 0.5 },
});

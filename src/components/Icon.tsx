import { ColorValue, StyleProp, View, ViewStyle } from 'react-native';
import { HORA_ICON_SET, HoraIconName } from '@/components/icons/HoraIconSet';
import { colors } from '@/theme';

/**
 * Every icon in the app comes from Hora's own set (icons/HoraIconSet.tsx):
 * one drawing language, 24-grid, 1.5 stroke, a single jewel on objects.
 * "-outline" names are the idle drawing; their plain twins are lit.
 */
export type IconName = HoraIconName;

type Props = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  /** Light the glyph (soft gold wash, or solid for heart/star/pin). */
  active?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Icon({ name, size = 20, color, active, style }: Props) {
  const Glyph = HORA_ICON_SET[name];
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Glyph size={size} color={(color as string) ?? colors.textPrimary} active={active} />
    </View>
  );
}

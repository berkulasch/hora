import { StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { watchType, WatchTypeSize } from '@/theme/watchType';
import { cleanModelName } from '@/utils/watchName';

/** Brand over model, in the app-wide watch type (see `watchType`). */
export function WatchName({
  brand,
  model,
  size = 'sm',
  modelLines = 1,
  align,
  style,
}: {
  brand: string;
  model: string;
  size?: WatchTypeSize;
  modelLines?: number;
  align?: TextStyle['textAlign'];
  style?: StyleProp<ViewStyle>;
}) {
  const t = watchType[size];
  return (
    <View style={style}>
      <Text style={[t.brand, align ? { textAlign: align } : null]} numberOfLines={1}>
        {brand}
      </Text>
      <Text style={[t.model, align ? { textAlign: align } : null]} numberOfLines={modelLines}>
        {/* Names never carry parenthetical asides like "(two-tone, rectangular)". */}
        {cleanModelName(model)}
      </Text>
    </View>
  );
}

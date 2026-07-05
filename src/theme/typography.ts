import { Platform, TextStyle } from 'react-native';

const fontFamily = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export const typography = {
  display: { fontFamily, fontSize: 32, fontWeight: '700', letterSpacing: -0.5 } satisfies TextStyle,
  title: { fontFamily, fontSize: 24, fontWeight: '700', letterSpacing: -0.3 } satisfies TextStyle,
  heading: { fontFamily, fontSize: 18, fontWeight: '600' } satisfies TextStyle,
  body: { fontFamily, fontSize: 15, fontWeight: '400' } satisfies TextStyle,
  bodyStrong: { fontFamily, fontSize: 15, fontWeight: '600' } satisfies TextStyle,
  caption: { fontFamily, fontSize: 13, fontWeight: '400' } satisfies TextStyle,
  micro: { fontFamily, fontSize: 11, fontWeight: '500', letterSpacing: 0.4 } satisfies TextStyle,
};

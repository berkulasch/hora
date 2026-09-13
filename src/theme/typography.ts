import { TextStyle } from 'react-native';
import { fonts } from './fonts';

export const typography = {
  display: {
    fontFamily: fonts.headingBold,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.9,
    lineHeight: 36,
  } satisfies TextStyle,

  title: {
    fontFamily: fonts.heading,
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: -0.6,
    lineHeight: 30,
  } satisfies TextStyle,

  heading: {
    fontFamily: fonts.heading,
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.3,
    lineHeight: 24,
  } satisfies TextStyle,

  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 22,
  } satisfies TextStyle,

  bodyStrong: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  } satisfies TextStyle,

  caption: {
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  } satisfies TextStyle,

  captionStrong: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  } satisfies TextStyle,

  micro: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 1.2,
    lineHeight: 14,
    textTransform: 'uppercase',
  } satisfies TextStyle,

  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.8,
    lineHeight: 16,
    textTransform: 'uppercase',
  } satisfies TextStyle,
};

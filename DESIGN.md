---
name: Hora
description: A collector's shelf for wristwatches. Dark, warm and quiet, so the owner's photo is the exhibit.
colors:
  obsidian: "#0A0A0B"
  obsidian-raised: "#111113"
  surface: "#151517"
  surface-raised: "#1C1C1F"
  hairline: "#26262A"
  hairline-subtle: "#1C1C20"
  champagne: "#C8A96A"
  champagne-light: "#E6D3A3"
  champagne-deep: "#8E7444"
  champagne-muted: "#9C8452"
  ivory: "#F2EEE6"
  ivory-soft: "#BDB6A8"
  taupe: "#7A746A"
  danger: "#E0625A"
  success: "#7FC29B"
  steel: "#8FA9C4"
  sage: "#8DB59C"
  dusty-violet: "#A995CF"
  teal: "#7DB5B8"
  rose: "#C98F8B"
typography:
  hero:
    fontFamily: "Cormorant Garamond SemiBold, Georgia, serif"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: "44px"
    letterSpacing: "-0.6px"
  display:
    fontFamily: "Cormorant Garamond SemiBold, Georgia, serif"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: "38px"
    letterSpacing: "-0.4px"
  title:
    fontFamily: "Cormorant Garamond SemiBold, Georgia, serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: "32px"
    letterSpacing: "-0.2px"
  heading:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "22px"
    letterSpacing: "-0.2px"
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "22px"
  body-strong:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "22px"
  caption:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
  caption-strong:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
  label:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
    letterSpacing: "1px"
  micro:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "14px"
    letterSpacing: "1.4px"
  price:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: "28px"
    letterSpacing: "-0.4px"
    fontFeature: "\"tnum\" 1"
  money:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
    fontFeature: "\"lnum\" 1, \"tnum\" 1"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.champagne}"
    textColor: "{colors.obsidian}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "54px"
  button-primary-small:
    backgroundColor: "{colors.champagne}"
    textColor: "{colors.obsidian}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ivory}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "54px"
  button-ghost:
    textColor: "{colors.ivory-soft}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    height: "54px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ivory-soft}"
    typography: "{typography.caption-strong}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "34px"
  chip-selected:
    textColor: "{colors.champagne-light}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  text-field:
    textColor: "{colors.ivory}"
    typography: "{typography.body}"
    padding: "12px 0"
  tab-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.champagne-light}"
    rounded: "{rounded.pill}"
---

# Design System: Hora

## Overview

**Creative North Star: "The Private Vitrine"**

Hora is a lit glass case in a dark room. The owner's photo of their watch is the exhibit, and everything else is the cabinet around it: layered obsidian, thin hairlines, a little champagne-gold light falling on what matters. The interface stays quiet so a wrist shot, with its real reflections and scratches, can carry the screen.

Luxury here comes from restraint, not ornament. Names are set like catalogue entries, numbers are set like instruments, and gold is used sparingly enough that it still means something: the one action to take, the value of a collection, the tab you are on. Motion is quick to respond and slow to settle, like a well-damped crown.

Hora is not a social feed, not a trading app, not a brand showroom and not a template. It rejects engagement-bait feeds and loud counters, saturated or neon colour, value UI that looks like crypto or stock tickers, stock or marketing imagery in place of owners' photos, labels stacked above titles, big-number stat tiles, greetings, hype badges and decorative glow behind screens.

**Key Characteristics:**
- Dark only: warm obsidian surfaces, never pure black, with ivory text, never pure white.
- One champagne-gold accent, used sparingly for actions and values.
- A serif for titles and people, a grotesque sans for UI, and lining tabular figures for every number.
- Titles stand alone, and numbers read as sentences.
- Structure from tone steps and hairlines. Shadows are ambient.
- Pill-shaped controls, softly rounded cards.
- Springy, damped motion that respects Reduce Motion.

## Colors

A warm-luxury dark palette: obsidian surfaces with a faint warm cast, a single champagne-gold accent, and warm ivory text, with muted jewel tones reserved for user data.

### Primary
- **Champagne** (#C8A96A): the brand accent. Primary button fill (as a light-to-deep gold gradient, #E6D3A3 → #C8A96A → #8E7444), the focused-input rule, the active tab indicator, and text selection.
- **Champagne Light** (#E6D3A3): gold used as text. Prices and values (`money`), selected chip labels, focused field labels, tab labels.
- **Champagne Deep** (#8E7444) and **Champagne Muted** (#9C8452): the dark end of the gold sheen, and quieter gold where full champagne would shout.
- Translucent gold washes, built from the champagne value: subtle fill 12% for selected chips, border 32% for secondary buttons and highlighted cards, hairline 18% for the tab bar edge, wash 6% for faint backgrounds.

### Neutral
- **Obsidian** (#0A0A0B): the page background and the colour of text on gold.
- **Obsidian Raised** (#111113), **Surface** (#151517), **Surface Raised** (#1C1C1F): each step is about 3% lighter, for raised layers, cards and sheets.
- **Hairline** (#26262A) and **Hairline Subtle** (#1C1C20): borders and dividers.
- **Ivory** (#F2EEE6): primary text. **Ivory Soft** (#BDB6A8): secondary text and ghost buttons. **Taupe** (#7A746A): muted text, placeholders, field labels, brand line on small watch names.
- Overlays use ink rgba(6, 6, 7) at 40%, 66% and 80%. Glass surfaces use rgba(14, 14, 16, 0.72).

### Semantic
- **Danger** (#E0625A), **Success** (#7FC29B), **Steel** (#8FA9C4, info). Each is desaturated to sit inside the warm palette, with a 14% tint for backgrounds.

### Categorical
- Collection colours and allocation charts use, in order: Champagne, **Steel** (#8FA9C4), **Sage** (#8DB59C), **Dusty Violet** (#A995CF), **Teal** (#7DB5B8), **Rose** (#C98F8B). Index 0 (Champagne) is the default collection colour.

### Named Rules
**The One Light Rule.** Champagne is the only accent. If a screen has more than one gold-filled element, one of them is wrong.

**The Warm Extremes Rule.** Never pure black (#000) or pure white (#FFF) for surfaces or text. Use Obsidian and Ivory.

## Typography

**Display Font:** Cormorant Garamond (SemiBold for titles; Medium and Italic available), with a catalogue or auction-house feel.
**UI and Body Font:** Geist, a clean grotesque for everything functional.
**Wordmark:** Jura Light, thin and wide-tracked, only in the HORA logo.

### Hierarchy
- **Hero** (Cormorant SemiBold, 40/44, −0.6 tracking): the largest screen titles and people's names on profiles.
- **Display** (Cormorant SemiBold, 34/38, −0.4): screen titles.
- **Title** (Cormorant SemiBold, 28/32, −0.2): section and sheet titles.
- **Heading** (Geist SemiBold, 17/22, −0.2): UI headings and row titles.
- **Body** (Geist Regular, 15/22) and **Body Strong** (Geist SemiBold, 15/22): reading text and button labels.
- **Caption** (Geist Regular, 13/18) and **Caption Strong** (Geist Medium, 13/18): metadata, chips, small watch model names.
- **Label** (Geist Medium, 12/16, +1 tracking, uppercase, Taupe) and **Micro** (Geist Medium, 11/14, +1.4 tracking, uppercase): field labels, grouped-list section headers and brand lines. Never above a screen or section title.
- **Price** (Geist SemiBold, 22/28, tabular) and **Money** (Geist Medium, 13/18, lining and tabular figures, Champagne Light): every price and value on screen. Override only size, line-height and colour.

### Watch names
A watch's name is always set the same way: a quiet uppercase brand line (Micro, Taupe) over a sans model line (Caption Strong, Ivory). Only the scale changes:
- **sm** (grid cards, rank rails, list rows): brand 11, model 13/18.
- **lg** (Explore hero, shelf Showcase): brand 12 in Ivory Soft, model 26/31.
- **xl** (watch detail hero): brand 13 in Ivory Soft, model 32/38.

### Named Rules
**The Lining Figures Rule.** Every price and value uses Geist with lining tabular figures (`money` or `price`), never the Cormorant serif, whose old-style figures make digits sit at different heights.

**The Standalone Title Rule.** Screen, sheet and section titles stand alone. No label, kicker or greeting above them; information a label would carry goes into the title ("Berk's shelf") or a plain line under it.

**The One Watch Name Rule.** A watch's name is set only through the shared watch-name style (brand over model). Never hand-style a watch name on a single screen.

## Layout

- iPhone portrait only (no tablet layout). The app shell is a stack of screens over a floating pill tab bar.
- Spacing scale in points: 4, 8, 12, 16, 24, 32, 48. The default screen gutter and card padding is 16. Sections are separated by 24 to 32.
- Lists stagger in at 40 ms per item, capped at 10 items, so long lists never wait.
- Counts and values sit in one quiet line under the title, set as a sentence ("12 watches · est. $84,300 at market prices", "4 followers · 12 following"), not as stat tiles.
- Empty states are plain (muted icon, Geist heading, one line of guidance). The aperture-and-glow treatment is reserved for the empty Shelf.
- Text must fit English, Turkish, Spanish and German. Leave room for longer strings (German and Turkish run longest) rather than truncating labels.

## Elevation & Depth

Depth is layered and hairline-led. Structure comes from stepping surface tones (#0A0A0B → #111113 → #151517 → #1C1C1F) and from hairline borders. Shadows are ambient: they add weight but never draw the structure.

**Shadow Vocabulary** (iOS values; Android uses elevation 2, 6, 12 and 4):
- **sm** (0 2px 6px, black at 25%): small floating elements.
- **md** (0 8px 16px, black at 35%): standard cards.
- **lg** (0 18px 30px, black at 45%): sheets and large floating surfaces.
- **gold** (0 6px 18px, Champagne at 28%): a warm halo only under the primary button and highlighted cards.

Cards are also top-lit with a faint vertical gradient (#1A1A1D → #121214). The tab bar is frosted glass (dark blur at intensity 40 over rgba(21, 21, 23, 0.55) on iOS; solid Surface on Android).

### Named Rules
**The Hairline Rule.** On dark surfaces, a hairline does the work of a shadow. Separate things with a hairline border or a tone step before reaching for a darker shadow.

**The Single Halo Rule.** The gold shadow belongs to the one primary action or one highlighted item on screen.

## Shapes

- **Pill** (999): every interactive control: buttons, chips, tab bar, tab pills.
- **Large** (16): cards and sheets.
- **Medium** (12): inputs with boxes and thumbnails.
- Small (8), XL (20) and XXL (28) exist for specific cases.
- Borders are always hairline width (one device pixel).

**The Shape Lock Rule.** Controls are pills, cards and sheets are 16, inputs and thumbnails are 12. Don't mix them.

## Components

### Buttons
*Polished metal for the one thing to do.*
- **Primary:** pill, 54 tall (40 for small), 24 side padding (16 small). Gold sheen gradient fill, Obsidian label in Body Strong with +0.3 tracking, gold halo shadow. A slow white highlight sweeps across every few seconds (hidden with Reduce Motion or when disabled).
- **Secondary:** Surface fill, gold hairline border (32%), Ivory label.
- **Ghost:** no fill, Ivory Soft label.
- **States:** press springs to 97% scale with a haptic; disabled drops to 45% opacity; loading swaps the label for the Aperture spinner.

### Chips
*A quiet filter that warms when chosen.*
- Pill, 34 tall, 14 side padding, hairline border. Default: Surface fill, Hairline border, Ivory Soft label in Caption Strong. Selected: cross-fades in 180 ms to a 12% gold wash, gold border and Champagne Light label. An optional dot shows a collection's colour.

### Cards
*A softly lit shelf.*
- Radius 16, hairline border, Surface base with the top-lit gradient, **md** shadow, 16 padding (or flush when the card starts with an image). Pressable cards spring to 98%. Highlighted cards add the gold border and gold halo.

### Text fields
*An editorial line, not a box.*
- Uppercase Micro label above in Taupe, Body input at 17 in Ivory, a hairline below. On focus, a 1.5-thick gold rule draws in from the left (280 ms) and the label turns Champagne Light. Errors turn the rule Danger and slide a caption in.

### Tab bar
*A frosted pill floating over the shelf.*
- Pill with a gold hairline edge, frosted on iOS. Labels in Geist Medium 10 with +0.4 tracking in Champagne Light. The active tab gets a short gold line (22 wide, 2 tall) at the top.

### Watch name
*The catalogue entry.* See Typography › Watch names. Used on every card, rail, hero and detail page.

## Do's and Don'ts

### Do:
- **Do** let the owner's photo lead every watch surface. Keep chrome dark and quiet around it.
- **Do** use Champagne (#C8A96A) for at most one filled element per screen.
- **Do** set every price and value with `money` or `price` (Geist, lining tabular figures).
- **Do** use the shared watch-name style for every watch name.
- **Do** separate layers with surface tone steps and hairlines before adding shadows.
- **Do** make every control a pill, every card and sheet radius 16.
- **Do** use the shared springs (snappy, gentle, bouncy) and respect Reduce Motion.
- **Do** check layouts in English, Turkish, Spanish and German.

### Don't:
- **Don't** put a label, kicker or greeting above a title, or set counts as big-number stat tiles.
- **Don't** add decorative glows or blurred shapes behind screens.
- **Don't** use pure black or pure white for surfaces or text.
- **Don't** add bright, saturated or neon colours outside the defined palette.
- **Don't** set numbers in Cormorant Garamond.
- **Don't** build feed-style UI: engagement counters as headlines, infinite social scroll, attention-grabbing badges.
- **Don't** make value or price UI look like a trading or crypto app (red/green tickers, candlesticks, flashing changes).
- **Don't** use stock photos, brand renders or marketing imagery where an owner's photo belongs.
- **Don't** put a gold halo under more than one element on a screen.

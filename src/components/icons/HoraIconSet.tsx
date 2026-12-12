import { ComponentType, ReactNode } from 'react';
import { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import {
  BoxGlyph,
  DialGlyph,
  DollarGlyph,
  HomeGlyph,
  ExploreGlyph,
  Frame,
  GridGlyph,
  HoraGlyphProps,
  Jewel,
  OrbitGlyph,
  PrivateGlyph,
  ProfileGlyph,
  RoomsGlyph,
  ShelfGlyph,
  ShowcaseGlyph,
  ValueGlyph,
  WishlistGlyph,
  solid,
  wash,
} from './HoraIcons';

/**
 * The full Hora set, keyed by the names the app already uses. Every glyph
 * follows the rules in HoraIcons.tsx. A name ending in "-outline" is the
 * idle drawing; its plain twin (e.g. "heart") is the same drawing, lit.
 */

type Draw = (c: string, a: boolean) => ReactNode;
type Glyph = ComponentType<HoraGlyphProps>;

function glyph(draw: Draw, opts: { bold?: boolean } = {}): Glyph {
  function HoraGlyph({ size, color, active }: HoraGlyphProps) {
    return (
      <Frame size={size} color={color} bold={opts.bold}>
        {draw(color, !!active)}
      </Frame>
    );
  }
  return HoraGlyph;
}

/** The same drawing, always lit. */
function lit(G: Glyph): Glyph {
  function LitGlyph(p: HoraGlyphProps) {
    return <G {...p} active />;
  }
  return LitGlyph;
}

/** A crown wheel for Settings: teeth around a jewelled arbor. */
function gearPath(cx: number, cy: number, outer: number, inner: number, teeth: number) {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    const corners = [
      [a - step * 0.22, inner],
      [a - step * 0.14, outer],
      [a + step * 0.14, outer],
      [a + step * 0.22, inner],
      [a + step * 0.5, inner],
    ];
    for (const [ang, r] of corners) {
      pts.push(`${(cx + Math.cos(ang) * r).toFixed(2)} ${(cy + Math.sin(ang) * r).toFixed(2)}`);
    }
  }
  return `M${pts.join('L')}Z`;
}
const GEAR = gearPath(12, 12, 8.75, 6.6, 10);

// ─── Interface marks (no jewel, heavier stroke) ─────────────────────────────

const Plus = glyph(() => <Path d="M12 5v14M5 12h14" />, { bold: true });
const Close = glyph(() => <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />, { bold: true });
const Check = glyph(() => <Path d="M5 12.5l4.5 4.5L19 7.5" />, { bold: true });
const ChevronDown = glyph(() => <Path d="M6.5 9.5 12 15l5.5-5.5" />, { bold: true });
const ChevronBack = glyph(() => <Path d="M14.5 6 9 12l5.5 6" />, { bold: true });
const ChevronForward = glyph(() => <Path d="M9.5 6 15 12l-5.5 6" />, { bold: true });
const ArrowDown = glyph(() => <Path d="M12 4.5v15M6.5 14l5.5 5.5 5.5-5.5" />, { bold: true });
const ArrowUp = glyph(() => <Path d="M12 19.5v-15M6.5 10 12 4.5l5.5 5.5" />, { bold: true });
const Menu = glyph(() => <Path d="M4.5 7h15M4.5 12h15M4.5 17h15" />, { bold: true });
const Ellipsis = glyph((c) => (
  <>
    <Circle cx={5.5} cy={12} r={1.5} fill={c} stroke="none" />
    <Circle cx={12} cy={12} r={1.5} fill={c} stroke="none" />
    <Circle cx={18.5} cy={12} r={1.5} fill={c} stroke="none" />
  </>
));
const Refresh = glyph(() => <Path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.25v3.75h-3.75" />, { bold: true });
const Search = glyph((c, a) => (
  <>
    <Circle cx={10.75} cy={10.75} r={6.5} {...wash(a, c)} />
    <Path d="M15.6 15.6 20 20" strokeWidth={2.4} />
    <Path d="M7.9 9.4a3.1 3.1 0 0 1 1.6-1.65" />
  </>
));
const TrendUp = glyph(() => <Path d="M3.75 17.5 9.5 11.75l3.5 3.5 7.25-7.25M15 8h5.25v5.25" />, { bold: true });
const ListBullets = glyph((c) => (
  <>
    <Path d="M9 7h11M9 12h11M9 17h11" />
    <Jewel cx={4.75} cy={7} r={1.15} color={c} />
    <Jewel cx={4.75} cy={12} r={1.15} color={c} />
    <Jewel cx={4.75} cy={17} r={1.15} color={c} />
  </>
));

// ─── Objects ────────────────────────────────────────────────────────────────

const PlusCircle = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={8.75} {...wash(a, c)} />
    <Path d="M12 8.25v7.5M8.25 12h7.5" />
  </>
));
const CheckCircle = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={8.75} {...wash(a, c)} />
    <Path d="M8.25 12.25l2.6 2.6 5-5.35" />
  </>
));
const CheckSquare = glyph((c, a) => (
  <>
    <Rect x={4} y={4} width={16} height={16} rx={3.5} {...wash(a, c)} />
    <Path d="M8.25 12.25l2.6 2.6 5-5.35" />
  </>
));
const Alert = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={8.75} {...wash(a, c)} />
    <Path d="M12 7.5v5.25" />
    <Jewel cx={12} cy={16.1} r={1.1} color={c} />
  </>
));
const Info = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={8.75} {...wash(a, c)} />
    <Path d="M12 11v5.25" />
    <Jewel cx={12} cy={7.9} r={1.1} color={c} />
  </>
));
const Ring = glyph(() => <Circle cx={12} cy={12} r={8} />);
const Square = glyph((c, a) => <Rect x={4} y={4} width={16} height={16} rx={3.5} {...wash(a, c)} />);
const Apps = glyph((c, a) => (
  <>
    <Rect x={3.5} y={3.5} width={7} height={7} rx={2} {...wash(a, c)} />
    <Rect x={13.5} y={3.5} width={7} height={7} rx={2} {...wash(a, c)} />
    <Rect x={3.5} y={13.5} width={7} height={7} rx={2} {...wash(a, c)} />
    <Rect x={13.5} y={13.5} width={7} height={7} rx={2} {...wash(a, c)} />
  </>
));

const Bell = glyph((c, a) => (
  <>
    <Path d="M6 16.75V11a6 6 0 0 1 12 0v5.75l1.5 1.75h-15z" {...wash(a, c)} />
    <Path d="M10 20.75a2.1 2.1 0 0 0 4 0" />
    <Jewel cx={12} cy={3.4} color={c} />
  </>
));
const Calendar = glyph((c, a) => (
  <>
    <Rect x={3.75} y={5} width={16.5} height={15} rx={2.5} {...wash(a, c)} />
    <Path d="M8 3.25v3.5M16 3.25v3.5M3.75 10h16.5" />
    <Jewel cx={15.5} cy={15} r={1.2} color={c} />
  </>
));
const Camera = glyph((c, a) => (
  <>
    <Path
      d="M4.25 8.25H7l1.6-2.5h6.8L17 8.25h2.75c.7 0 1.25.55 1.25 1.25v9c0 .7-.55 1.25-1.25 1.25H4.25C3.55 19.75 3 19.2 3 18.5v-9c0-.7.55-1.25 1.25-1.25z"
      {...wash(a, c)}
    />
    <Circle cx={12} cy={13.6} r={3.6} />
    <Jewel cx={12} cy={13.6} color={c} />
  </>
));
const ChartBar = glyph((c, a) => (
  <>
    <Rect x={4} y={12} width={3.5} height={8} rx={1} {...wash(a, c)} />
    <Rect x={10.25} y={7} width={3.5} height={13} rx={1} {...wash(a, c)} />
    <Rect x={16.5} y={10} width={3.5} height={10} rx={1} {...wash(a, c)} />
    <Jewel cx={12} cy={3.75} color={c} />
  </>
));
const ChartPie = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={8.5} />
    <Path d="M12 3.5V12h8.5A8.5 8.5 0 0 0 12 3.5z" {...wash(true, c)} fillOpacity={a ? 0.4 : 0.16} />
    <Jewel cx={12} cy={12} color={c} />
  </>
));
const Chat = glyph((c, a) => (
  <>
    <Path
      d="M12 4c4.7 0 8.25 3.2 8.25 7.25S16.7 18.5 12 18.5c-1 0-1.95-.13-2.8-.4L5 19.75l1.1-3.6c-1.35-1.3-2.35-3-2.35-4.9C3.75 7.2 7.3 4 12 4z"
      {...wash(a, c)}
    />
    <Jewel cx={12} cy={11.25} color={c} />
  </>
));
const Chats = glyph((c, a) => (
  <>
    <Path d="M8.4 6.1C9.6 4.75 11.35 4 13.4 4c3.85 0 6.85 2.7 6.85 6 0 1.5-.6 2.85-1.65 3.9l.75 2.5-2.05-.8" />
    <Path
      d="M10.5 9.5c3.6 0 6.25 2.35 6.25 5.25S14.1 20 10.5 20c-.8 0-1.55-.1-2.25-.32L4.75 21l.85-2.85c-1.2-.95-1.85-2.1-1.85-3.4 0-2.9 3.15-5.25 6.75-5.25z"
      {...wash(a, c)}
    />
    <Jewel cx={10.5} cy={14.75} color={c} />
  </>
));
const Copy = glyph((c, a) => (
  <>
    <Path d="M8 7.5V5.25C8 4.56 8.56 4 9.25 4h9.5c.69 0 1.25.56 1.25 1.25v9.5c0 .69-.56 1.25-1.25 1.25H16.5" />
    <Rect x={4} y={8} width={12} height={12} rx={1.75} {...wash(a, c)} />
  </>
));
const Share = glyph(() => (
  <Path d="M8.5 10H6.75c-.69 0-1.25.56-1.25 1.25v7.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-7.5c0-.69-.56-1.25-1.25-1.25H15.5M12 14.5V3.75M8.5 7.25 12 3.75l3.5 3.5" />
));
const Send = glyph((c, a) => (
  <>
    <Path d="M20.25 3.75 3.75 10.5l6.75 3 3 6.75 6.75-16.5Z" {...wash(a, c)} />
    <Path d="M10.5 13.5 20.25 3.75" />
  </>
));
const Flag = glyph((c, a) => (
  <>
    <Path d="M5.5 21V4.5" />
    <Path d="M5.5 4.75h11.25l-2.5 4 2.5 4H5.5" {...wash(a, c)} />
    <Jewel cx={5.5} cy={3.1} color={c} />
  </>
));
const Folder = glyph((c, a) => (
  <Path
    d="M3.75 7.25c0-.83.67-1.5 1.5-1.5h4.1l2 2.25h7.4c.83 0 1.5.67 1.5 1.5v8.75c0 .83-.67 1.5-1.5 1.5H5.25c-.83 0-1.5-.67-1.5-1.5z"
    {...wash(a, c)}
  />
));
const Gear = glyph((c, a) => (
  <>
    <Path d={GEAR} {...wash(a, c)} />
    <Circle cx={12} cy={12} r={2.9} />
    <Jewel cx={12} cy={12} r={1.15} color={c} />
  </>
));
const Globe = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={8.75} {...wash(a, c)} />
    <Ellipse cx={12} cy={12} rx={3.6} ry={8.75} />
    <Path d="M3.6 9h16.8M3.6 15h16.8" />
  </>
));
const Heart = glyph((c, a) => (
  <Path
    d="M12 20s-7.75-4.6-7.75-10.1a4.15 4.15 0 0 1 4.15-4.15c1.55 0 2.85.8 3.6 2.05.75-1.25 2.05-2.05 3.6-2.05a4.15 4.15 0 0 1 4.15 4.15C19.75 15.4 12 20 12 20z"
    {...solid(a, c)}
  />
));
const Home = glyph((c, a) => (
  <>
    <Path d="M4 10.25 12 4l8 6.25V19c0 .55-.45 1-1 1h-4.25v-5.25h-5.5V20H5c-.55 0-1-.45-1-1z" {...wash(a, c)} />
    <Jewel cx={12} cy={10.4} color={c} />
  </>
));
const ImageG = glyph((c, a) => (
  <>
    <Rect x={3.75} y={4.75} width={16.5} height={14.5} rx={2.25} {...wash(a, c)} />
    <Path d="M3.75 16.5l4.6-4.6a1 1 0 0 1 1.4 0l5.25 5.25M13.25 15.25l1.6-1.6a1 1 0 0 1 1.4 0l3.95 3.95" />
    <Jewel cx={15.75} cy={9} r={1.5} color={c} />
  </>
));
const Images = glyph((c, a) => (
  <>
    <Path d="M7 4.25h11.75c.83 0 1.5.67 1.5 1.5V16" />
    <Rect x={3.75} y={7.5} width={13.5} height={12.5} rx={2} {...wash(a, c)} />
    <Path d="M3.75 17.25l3.6-3.6a1 1 0 0 1 1.4 0L13 17.9" />
    <Jewel cx={13} cy={11.25} r={1.25} color={c} />
  </>
));
const Key = glyph((c, a) => (
  <>
    <Circle cx={7.5} cy={12} r={3.75} {...wash(a, c)} />
    <Path d="M11.25 12h9M17 12v3M20.25 12v2.25" />
    <Jewel cx={7.5} cy={12} color={c} />
  </>
));
const MapPin = glyph((c, a) => (
  <>
    <Path d="M12 20.75s-6.25-5.6-6.25-10.5a6.25 6.25 0 0 1 12.5 0c0 4.9-6.25 10.5-6.25 10.5z" {...wash(a, c)} />
    <Circle cx={12} cy={10.25} r={2.25} />
    <Jewel cx={12} cy={10.25} r={0.85} color={c} />
  </>
));
const Palette = glyph((c, a) => (
  <>
    <Path
      d="M12 3.75a8.25 8.25 0 0 0 0 16.5c1.1 0 1.75-.75 1.75-1.6 0-1.25-1.25-1.6-1.25-2.75 0-.95.75-1.65 1.75-1.65h2.25a3.75 3.75 0 0 0 3.75-3.75C20.25 6.9 16.6 3.75 12 3.75z"
      {...wash(a, c)}
    />
    <Jewel cx={7.9} cy={11} r={1.15} color={c} />
    <Jewel cx={10.25} cy={7.4} r={1.15} color={c} />
    <Jewel cx={14.5} cy={7.4} r={1.15} color={c} />
  </>
));
const Pencil = glyph((c, a) => (
  <Path d="M4.5 19.5l1-4.1L15.6 5.3a1.75 1.75 0 0 1 2.5 0l.6.6a1.75 1.75 0 0 1 0 2.5L8.6 18.5zM13.75 7.25l3 3" {...wash(a, c)} />
));
const Create = glyph((c, a) => (
  <>
    <Path d="M4.5 19.5l1-4.1L14.6 6.3a1.75 1.75 0 0 1 2.5 0l.6.6a1.75 1.75 0 0 1 0 2.5L8.6 18.5z" {...wash(a, c)} />
    <Path d="M12.75 8.25l3 3M13.5 20h6" />
  </>
));
const Planet = glyph((c, a) => (
  <>
    <Circle cx={12} cy={12} r={5.5} {...wash(a, c)} />
    <Ellipse cx={12} cy={12} rx={10} ry={3.3} transform="rotate(-20 12 12)" />
    <Jewel cx={12} cy={12} color={c} />
  </>
));
const Pin = glyph((c, a) => (
  <>
    <Circle cx={12} cy={8.25} r={4.5} {...solid(a, c)} />
    <Path d="M12 12.75v7.75" />
  </>
));
const Scan = glyph((c) => (
  <>
    <Path d="M4 8.5V6c0-1.1.9-2 2-2h2.5M15.5 4H18c1.1 0 2 .9 2 2v2.5M20 15.5V18c0 1.1-.9 2-2 2h-2.5M8.5 20H6c-1.1 0-2-.9-2-2v-2.5" />
    <Circle cx={12} cy={12} r={3.6} />
    <Jewel cx={12} cy={12} color={c} />
  </>
));
const Shapes = glyph((c, a) => (
  <>
    <Circle cx={8} cy={8} r={4} {...wash(a, c)} />
    <Rect x={12.75} y={12.75} width={7.5} height={7.5} rx={1.5} {...wash(a, c)} />
    <Path d="M16.5 3.75 20.25 10h-7.5z" />
  </>
));
const Enter = glyph(() => (
  <Path d="M13.5 4h4.75c.97 0 1.75.78 1.75 1.75v12.5c0 .97-.78 1.75-1.75 1.75H13.5M4 12h10M10.5 8.5 14 12l-3.5 3.5" />
));
const Exit = glyph(() => (
  <Path d="M10.5 4H5.75C4.78 4 4 4.78 4 5.75v12.5c0 .97.78 1.75 1.75 1.75h4.75M9 12h11M16.5 8.5 20 12l-3.5 3.5" />
));
const Sliders = glyph((c, a) => (
  <>
    <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <Circle cx={15} cy={7} r={2} {...wash(a, c)} />
    <Circle cx={9} cy={17} r={2} {...wash(a, c)} />
  </>
));
const Sparkle = glyph((c, a) => (
  <>
    <Path d="M11 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z" {...solid(a, c)} />
    <Path d="M18.5 15.25v4.5M16.25 17.5h4.5" />
  </>
));
const Albums = glyph((c, a) => (
  <>
    <Path d="M12 4l8.25 4.25L12 12.5 3.75 8.25z" {...wash(a, c)} />
    <Path d="M3.75 12.25 12 16.5l8.25-4.25M3.75 16.25 12 20.5l8.25-4.25" />
  </>
));
const Star = glyph((c, a) => (
  <Path d="M12 3.75l2.45 5.1 5.55.7-4.1 3.85 1.05 5.5L12 16.2l-4.95 2.7 1.05-5.5L4 9.55l5.55-.7z" {...solid(a, c)} />
));
const Tag = glyph((c, a) => (
  <>
    <Path
      d="M3.75 5.25v5.4c0 .4.16.78.44 1.06l8.1 8.1a1.5 1.5 0 0 0 2.12 0l5.4-5.4a1.5 1.5 0 0 0 0-2.12l-8.1-8.1a1.5 1.5 0 0 0-1.06-.44h-5.4c-.83 0-1.5.67-1.5 1.5z"
      {...wash(a, c)}
    />
    <Jewel cx={8} cy={8} r={1.25} color={c} />
  </>
));
const Trash = glyph((c, a) => (
  <>
    <Path d="M4.5 6.75h15M9.5 6.75v-2h5v2" />
    <Path d="M6.25 6.75l.85 12.1a1.5 1.5 0 0 0 1.5 1.4h6.8a1.5 1.5 0 0 0 1.5-1.4l.85-12.1" {...wash(a, c)} />
    <Path d="M10 10.75v5.5M14 10.75v5.5" />
  </>
));
const Trophy = glyph((c, a) => (
  <>
    <Path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" {...wash(a, c)} />
    <Path d="M7.5 6H5.25a.75.75 0 0 0-.75.75c0 2 1.3 3.5 3.25 3.75M16.5 6h2.25c.41 0 .75.34.75.75 0 2-1.3 3.5-3.25 3.75M12 13.5v3.5M8.75 20.25h6.5M10 17h4" />
    <Jewel cx={12} cy={8} color={c} />
  </>
));
const Person = glyph((c, a) => (
  <>
    <Circle cx={12} cy={8.25} r={3.5} {...wash(a, c)} />
    <Path d="M5 20c.9-3.6 3.6-5.6 7-5.6s6.1 2 7 5.6" {...wash(a, c)} />
  </>
));
const PersonAdd = glyph((c, a) => (
  <>
    <Circle cx={10} cy={8.25} r={3.5} {...wash(a, c)} />
    <Path d="M3.5 20c.8-3.6 3.3-5.6 6.5-5.6 1.7 0 3.15.55 4.25 1.55M18.5 14.75v5.5M15.75 17.5h5.5" />
  </>
));
const PersonRemove = glyph((c, a) => (
  <>
    <Circle cx={10} cy={8.25} r={3.5} {...wash(a, c)} />
    <Path d="M3.5 20c.8-3.6 3.3-5.6 6.5-5.6 1.7 0 3.15.55 4.25 1.55M15.75 17.5h5.5" />
  </>
));
const People = glyph((c, a) => (
  <>
    <Circle cx={9.5} cy={8.5} r={3.25} {...wash(a, c)} />
    <Path d="M3.25 19.75c.8-3.3 3.2-5.15 6.25-5.15s5.45 1.85 6.25 5.15" {...wash(a, c)} />
    <Path d="M14.75 5.6a3.25 3.25 0 0 1 0 6.1M17.25 14.85c1.75.6 3 2.2 3.5 4.9" />
  </>
));

// ─── Name → glyph ───────────────────────────────────────────────────────────

const Shelf = ShelfGlyph as Glyph;
const Compass = ExploreGlyph as Glyph;
const Lock = PrivateGlyph as Glyph;
const Diamond = ValueGlyph as Glyph;
const Grid = GridGlyph as Glyph;

export const HORA_ICON_SET = {
  // Hora signature glyphs
  'hora-shelf': Shelf,
  'hora-explore': Compass,
  'hora-home': HomeGlyph as Glyph,
  'hora-rooms': RoomsGlyph as Glyph,
  'hora-profile': ProfileGlyph as Glyph,
  'hora-private': Lock,
  'hora-value': DollarGlyph as Glyph,
  'hora-wishlist': WishlistGlyph as Glyph,
  'hora-grid': Grid,
  'hora-box': BoxGlyph as Glyph,
  'hora-dial': DialGlyph as Glyph,
  'hora-orbit': OrbitGlyph as Glyph,
  'hora-showcase': ShowcaseGlyph as Glyph,

  // Interface
  add: Plus,
  'add-outline': Plus,
  close: Close,
  checkmark: Check,
  'chevron-down': ChevronDown,
  'chevron-down-outline': ChevronDown,
  'chevron-back': ChevronBack,
  'chevron-forward': ChevronForward,
  'arrow-down': ArrowDown,
  'arrow-up': ArrowUp,
  'menu-outline': Menu,
  'list-outline': ListBullets,
  'ellipsis-horizontal': Ellipsis,
  'refresh-outline': Refresh,
  search: Search,
  'search-outline': Search,
  'trending-up-outline': TrendUp,
  'scan-outline': Scan,
  'share-outline': Share,
  'copy-outline': Copy,
  'send-outline': Send,
  send: lit(Send),
  'enter-outline': Enter,
  enter: Enter,
  'exit-outline': Exit,
  'options-outline': Sliders,

  // States
  'add-circle-outline': PlusCircle,
  'add-circle': lit(PlusCircle),
  'checkmark-circle': lit(CheckCircle),
  checkbox: lit(CheckSquare),
  'alert-circle-outline': Alert,
  'alert-circle': lit(Alert),
  'information-circle': lit(Info),
  'ellipse-outline': Ring,
  'square-outline': Square,
  'apps-outline': Apps,
  'grid-outline': Grid,

  // Objects
  'watch-outline': Shelf,
  watch: lit(Shelf),
  'compass-outline': Compass,
  compass: lit(Compass),
  'lock-closed-outline': Lock,
  'lock-closed': lit(Lock),
  'diamond-outline': Diamond,
  'notifications-outline': Bell,
  notifications: lit(Bell),
  'calendar-outline': Calendar,
  'camera-outline': Camera,
  'bar-chart-outline': ChartBar,
  'bar-chart': lit(ChartBar),
  'pie-chart-outline': ChartPie,
  'chatbubble-outline': Chat,
  'chatbubbles-outline': Chats,
  'chatbubble-ellipses': lit(Chats),
  'flag-outline': Flag,
  'folder-outline': Folder,
  'settings-outline': Gear,
  settings: lit(Gear),
  'globe-outline': Globe,
  globe: lit(Globe),
  'heart-outline': Heart,
  heart: lit(Heart),
  'home-outline': Home,
  home: lit(Home),
  'image-outline': ImageG,
  'images-outline': Images,
  'key-outline': Key,
  key: lit(Key),
  'location-outline': MapPin,
  'color-palette-outline': Palette,
  'pencil-outline': Pencil,
  'create-outline': Create,
  'planet-outline': Planet,
  'pin-outline': Pin,
  pin: lit(Pin),
  'shapes-outline': Shapes,
  'sparkles-outline': Sparkle,
  sparkles: lit(Sparkle),
  'albums-outline': Albums,
  albums: lit(Albums),
  'star-outline': Star,
  star: lit(Star),
  'pricetag-outline': Tag,
  'trash-outline': Trash,
  'trophy-outline': Trophy,
  'person-outline': Person,
  person: lit(Person),
  'person-add-outline': PersonAdd,
  'person-add': lit(PersonAdd),
  'person-remove-outline': PersonRemove,
  'people-outline': People,
  people: lit(People),
} as const satisfies Record<string, Glyph>;

export type HoraIconName = keyof typeof HORA_ICON_SET;

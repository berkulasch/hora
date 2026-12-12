import { ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

/**
 * Hora's own icon set, drawn from the watchmaker's bench rather than a
 * generic UI kit.
 *
 * Rules every glyph follows:
 *  - 24 × 24 grid, 1.5 stroke, round caps and joins.
 *  - Objects carry one "jewel": a single solid dot, like the ruby bearings
 *    in a movement. Pure interface marks (arrows, plus, close) carry none.
 *  - Interface marks are drawn a touch heavier (1.75) so they hold up small.
 *  - `active` adds a soft wash of the same colour inside the main form,
 *    so a selected tab reads as lit rather than swapped for another glyph.
 */
export type HoraGlyphProps = { size: number; color: string; active?: boolean };

const STROKE = 1.8;
const STROKE_BOLD = 2.05;
const WASH = 0.16;

export function Frame({
  size,
  color,
  bold,
  children,
}: {
  size: number;
  color: string;
  bold?: boolean;
  children: ReactNode;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <G stroke={color} strokeWidth={bold ? STROKE_BOLD : STROKE} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </G>
    </Svg>
  );
}

/** Inside of the main form: a soft wash when active, empty otherwise. */
export const wash = (active: boolean | undefined, color: string) =>
  active ? { fill: color, fillOpacity: WASH } : { fill: 'none' };

/** For small symbols (heart, star, pin) the active state is fully solid. */
export const solid = (active: boolean | undefined, color: string) =>
  active ? { fill: color } : { fill: 'none' };

/** The jewel: the one solid dot an object icon carries. */
export function Jewel({ cx, cy, r = 1, color }: { cx: number; cy: number; r?: number; color: string }) {
  return <Circle cx={cx} cy={cy} r={r} fill={color} stroke="none" />;
}

/** Shelf: a watch head at 10:10 — strap lugs, crown, centre jewel. */
export function ShelfGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M9.1 6.1 9.7 2.75h4.6l.6 3.35" />
      <Path d="M9.1 17.9l.6 3.35h4.6l.6-3.35" />
      <Circle cx={12} cy={12} r={6.4} {...wash(active, color)} />
      <Path d="M18.5 10.9h.9a.5.5 0 0 1 .5.5v1.2a.5.5 0 0 1-.5.5h-.9" />
      <Path d="M12 12 9.55 10.45M12 12l3.35-2.2" />
      <Circle cx={12} cy={12} r={1} fill={color} stroke="none" />
    </Frame>
  );
}

/**
 * Explore: a compass rose in a fine ring. Four slender points with a narrow
 * waist, the north point drawn solid so the rose has a direction. No ticks,
 * no needle hardware: the drawing is the rose and the ring, nothing else.
 */
export function ExploreGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Circle cx={12} cy={12} r={9} {...wash(active, color)} />
      <Path
        d="M12 5.25 13.05 10.95 18.75 12 13.05 13.05 12 18.75 10.95 13.05 5.25 12 10.95 10.95z"
        strokeWidth={1.5}
      />
      <Path d="M12 5.25 13.05 10.95 12 12 10.95 10.95z" fill={color} strokeWidth={1.5} />
    </Frame>
  );
}

/**
 * Home: a house with a pitched roof whose eaves reach past the walls, and a
 * small arched doorway. Same fine line and quiet geometry as the rose and door.
 */
export function HomeGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M5.75 9.6v10.65h12.5V9.6" {...wash(active, color)} />
      <Path d="M3.5 11.35 12 3.9l8.5 7.45" />
      <Path d="M10.25 20.25v-3.6a1.75 1.75 0 0 1 3.5 0v3.6" />
    </Frame>
  );
}

/**
 * Rooms: an arched salon door standing on its threshold, a keyhole at its
 * heart. A room is a place you are let into, so the door is the mark.
 */
export function RoomsGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M6.5 20.25V10.25a5.5 5.5 0 0 1 11 0v10" {...wash(active, color)} />
      <Path d="M3.75 20.25h16.5" />
      <Circle cx={12} cy={12.4} r={1.3} fill={color} stroke="none" />
      <Path d="M12 13.3v2.6" strokeWidth={1.9} />
    </Frame>
  );
}

/** Profile: a portrait medallion, its 12 o'clock marked with the jewel. */
export function ProfileGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Circle cx={12} cy={12} r={8.75} {...wash(active, color)} />
      <Circle cx={12} cy={10.2} r={2.75} />
      <Path d="M6.75 18.3c1.2-2.25 3-3.35 5.25-3.35s4.05 1.1 5.25 3.35" />
      <Circle cx={12} cy={3.25} r={1.15} fill={color} stroke="none" />
    </Frame>
  );
}

/** Private shelf: a padlock whose body carries a combination dial. */
export function PrivateGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <Rect x={5} y={10.5} width={14} height={10.25} rx={2.75} {...wash(active, color)} />
      <Circle cx={12} cy={15.6} r={2.4} />
      <Circle cx={12} cy={15.6} r={0.85} fill={color} stroke="none" />
    </Frame>
  );
}

/** Shelf value: a brilliant cut, seen from the side. */
export function ValueGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M7.6 4.5h8.8L20.25 9 12 19.75 3.75 9z" {...wash(active, color)} />
      <Path d="M3.75 9h16.5M9.3 9 12 19.75 14.7 9M9.3 9l1.4-4.5M14.7 9l-1.4-4.5" />
      <Circle cx={12} cy={6.6} r={0.85} fill={color} stroke="none" />
    </Frame>
  );
}

/**
 * Shelf value: a dollar sign. One S stroke with even shoulders, and the bar
 * shown only where it leaves the S at top and bottom, so it stays light.
 */
export function DollarGlyph({ size, color }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M16.4 7.9c-.55-1.65-2.25-2.6-4.4-2.6-2.5 0-4.25 1.3-4.25 3.2 0 4.35 8.75 2.4 8.75 7.05 0 2-1.85 3.4-4.5 3.4-2.25 0-4-.98-4.55-2.7" />
      <Path d="M12 2.75v2.55M12 18.75v2.5" />
    </Frame>
  );
}

/** Wishlist: a ribbon bookmark carrying a small solid heart. */
export function WishlistGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Path d="M7.25 3.5h9.5c.7 0 1.25.55 1.25 1.25V20.5L12 16.75 6 20.5V4.75c0-.7.55-1.25 1.25-1.25z" {...wash(active, color)} />
      <Path
        d="M12 12.9c-1.95-1.25-3-2.25-3-3.55 0-.95.75-1.6 1.6-1.6.62 0 1.1.33 1.4.85.3-.52.78-.85 1.4-.85.85 0 1.6.65 1.6 1.6 0 1.3-1.05 2.3-3 3.55z"
        fill={color}
        stroke="none"
      />
    </Frame>
  );
}

/** Grid view: a tray of four watches, each with its dial. */
export function GridGlyph({ size, color, active }: HoraGlyphProps) {
  const cells = [
    [3.5, 3.5],
    [13.5, 3.5],
    [3.5, 13.5],
    [13.5, 13.5],
  ];
  return (
    <Frame size={size} color={color}>
      {cells.map(([x, y], i) => (
        <G key={i}>
          <Rect x={x} y={y} width={7} height={7} rx={2} {...wash(active, color)} />
          <Circle cx={x + 3.5} cy={y + 3.5} r={1.1} fill={color} stroke="none" />
        </G>
      ))}
    </Frame>
  );
}

/** Dial view: a dive bezel with a lume pip at 12 and a piece on the track. */
export function DialGlyph({ size, color, active }: HoraGlyphProps) {
  const ticks = [30, 60, 120, 150, 210, 240, 300, 330];
  return (
    <Frame size={size} color={color}>
      <Circle cx={12} cy={12} r={9} />
      <Circle cx={12} cy={12} r={4} {...wash(active, color)} />
      <Path d="M10.4 2.2h3.2L12 4.6z" fill={color} strokeWidth={1.2} strokeLinejoin="round" />
      {ticks.map((d) => {
        const a = ((d - 90) * Math.PI) / 180;
        return (
          <Path
            key={d}
            d={`M${12 + 9 * Math.cos(a)} ${12 + 9 * Math.sin(a)}L${12 + 7.6 * Math.cos(a)} ${12 + 7.6 * Math.sin(a)}`}
            strokeWidth={1.3}
          />
        );
      })}
      <Circle cx={18.4} cy={12} r={1.3} fill={color} stroke="none" />
      <Circle cx={5.6} cy={12} r={1.3} strokeWidth={1.3} />
    </Frame>
  );
}

/** Box view: a watch case from above, two rows of cushions. */
export function BoxGlyph({ size, color, active }: HoraGlyphProps) {
  const cushions = [
    [7.6, 9.6],
    [12, 9.6],
    [16.4, 9.6],
    [7.6, 14.4],
    [12, 14.4],
    [16.4, 14.4],
  ];
  return (
    <Frame size={size} color={color}>
      <Rect x={3} y={5} width={18} height={14} rx={3.5} {...wash(active, color)} />
      {cushions.map(([cx, cy], i) =>
        i === 0 ? (
          <Circle key={i} cx={cx} cy={cy} r={1.5} fill={color} stroke="none" />
        ) : (
          <Circle key={i} cx={cx} cy={cy} r={1.5} strokeWidth={1.3} />
        ),
      )}
    </Frame>
  );
}

/** Orbit view: a tilted path with one watch in flight around you. */
export function OrbitGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Ellipse cx={12} cy={12} rx={9.6} ry={4.1} transform="rotate(-20 12 12)" />
      <Circle cx={12} cy={12} r={2.9} {...wash(active, color)} />
      <Circle cx={17.9} cy={7} r={2} fill={color} stroke="none" />
    </Frame>
  );
}

/** Showcase view: one watch on the plinth, two waiting in the wings. */
export function ShowcaseGlyph({ size, color, active }: HoraGlyphProps) {
  return (
    <Frame size={size} color={color}>
      <Rect x={2.5} y={6.75} width={3.75} height={10.5} rx={1.5} strokeOpacity={0.55} />
      <Rect x={17.75} y={6.75} width={3.75} height={10.5} rx={1.5} strokeOpacity={0.55} />
      <Rect x={8.5} y={3.25} width={7} height={17.5} rx={2.25} {...wash(active, color)} />
      <Circle cx={12} cy={12} r={1.6} />
      <Circle cx={12} cy={12} r={0.6} fill={color} stroke="none" />
    </Frame>
  );
}

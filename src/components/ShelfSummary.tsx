import { StyleSheet, Text } from 'react-native';
import { colors, typography } from '@/theme';
import { formatPriceRange } from '@/utils/format';

type Props = {
  /** Sum of the shelf's market values. */
  value: number;
  /** Watches on the shelf; omitted when the screen shows the count elsewhere. */
  count?: number;
  /** How many of `count` have a price. Shown only when some are missing. */
  priced?: number;
  /** When set, the value is withheld and this note takes its place. */
  lockedNote?: string;
};

/**
 * The shelf in one sentence, set like a catalogue entry:
 * "12 watches · est. $84,300 at market prices". Shared by your Shelf tab
 * and collector profiles. Numbers use lining tabular figures.
 */
export function ShelfSummary({ value, count, priced, lockedNote }: Props) {
  const countPart =
    count != null ? (
      <>
        <Text style={styles.num}>{count}</Text>
        {count === 1 ? ' watch' : ' watches'}
        {' · '}
      </>
    ) : null;

  if (lockedNote) {
    return (
      <Text style={styles.line}>
        {countPart}
        {lockedNote}
      </Text>
    );
  }

  const partial = count != null && priced != null && priced < count;

  return (
    <Text style={styles.line} accessibilityRole="text">
      {countPart}
      {value > 0 ? (
        <>
          {count != null ? 'est. ' : 'Est. '}
          <Text style={styles.value}>{formatPriceRange(value)}</Text>
          {partial ? ` · ${priced} of ${count} priced` : ' at market prices'}
        </>
      ) : count != null ? (
        'no market prices yet'
      ) : (
        'No market prices yet'
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { ...typography.body, color: colors.textSecondary },
  num: { ...typography.money, fontSize: 15, lineHeight: 22, color: colors.textPrimary },
  value: { ...typography.money, fontSize: 15, lineHeight: 22 },
});

import { BlurView } from 'expo-blur';
import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/components/Icon';
import { HapticKind, haptics } from '@/lib/haptics';
import { colors, radius, shadows, spacing, springs, typography } from '@/theme';

type ToastKind = 'success' | 'error' | 'info';

type ToastItem = { id: number; kind: ToastKind; title: string; message?: string };

type ToastApi = {
  show: (title: string, opts?: { kind?: ToastKind; message?: string }) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);
// The toast currently on screen — read by <ToastViewport /> so modal layers
// (Sheets) can repaint it above themselves; RN modals cover the root layer.
const ToastStateContext = createContext<ToastItem | null>(null);

const ICON: Record<ToastKind, IconName> = {
  success: 'checkmark-circle',
  error: 'alert-circle',
  info: 'information-circle',
};
const TINT: Record<ToastKind, string> = {
  success: colors.gold,
  error: colors.danger,
  info: colors.textSecondary,
};
const HAPTIC: Record<ToastKind, HapticKind> = { success: 'success', error: 'error', info: 'tap' };

const VISIBLE_MS = 2800;

/** Non-blocking confirmation banner that drops in from the top. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  const show = useCallback<ToastApi['show']>((title, opts) => {
    const kind = opts?.kind ?? 'info';
    if (timer.current) clearTimeout(timer.current);
    haptics[HAPTIC[kind]]();
    setToast({ id: nextId.current++, kind, title, message: opts?.message });
    timer.current = setTimeout(() => setToast(null), VISIBLE_MS);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (title, message) => show(title, { kind: 'success', message }),
      error: (title, message) => show(title, { kind: 'error', message }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      <ToastStateContext.Provider value={toast}>
        {children}
        <ToastViewport />
      </ToastStateContext.Provider>
    </ToastContext.Provider>
  );
}

/**
 * Renders the active toast. Mounted once at the root by ToastProvider, and
 * again inside every modal layer (Sheet) so a toast fired while a sheet is
 * open still appears on top.
 */
export function ToastViewport() {
  const toast = useContext(ToastStateContext);
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + spacing.sm }]}>
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={SlideInUp.springify()
            .damping(springs.gentle.damping)
            .stiffness(springs.gentle.stiffness)}
          exiting={FadeOutUp.duration(220)}
          style={[styles.toast, shadows.lg]}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {Platform.OS === 'ios' ? (
            <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
          ) : null}
          <View style={[StyleSheet.absoluteFill, styles.tint]} />
          <Icon name={ICON[toast.kind]} size={20} color={TINT[toast.kind]} />
          <View style={styles.texts}>
            <Text style={styles.title} numberOfLines={1}>
              {toast.title}
            </Text>
            {toast.message ? (
              <Text style={styles.message} numberOfLines={2}>
                {toast.message}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    maxWidth: 520,
    alignSelf: 'stretch',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    overflow: 'hidden',
  },
  tint: { backgroundColor: Platform.OS === 'ios' ? 'rgba(17,17,19,0.6)' : colors.surfaceOverlay },
  texts: { flex: 1, gap: 2 },
  title: { ...typography.bodyStrong, color: colors.textPrimary },
  message: { ...typography.caption, color: colors.textSecondary },
});

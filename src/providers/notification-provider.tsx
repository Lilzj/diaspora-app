import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { useSchemeColours, useTheme } from '@/design-system/ThemeContext';
import { shadow } from '@/design-system/tokens';
import { Button } from '@/components/Button';
import { Icon, type IconName, type IconTone } from '@/components/Icon';
import { Dialog } from '@/components/overlays/AppModal';

// ---------------------------------------------------------------------------
// TYPES
// ---------------------------------------------------------------------------

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
  /** Tapping the toast does this and closes it: an incoming message opens its conversation. */
  onPress?: () => void;
}

export type AlertType = 'success' | 'error' | 'warning' | 'info' | 'question';

export interface AlertButton {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export interface AlertOptions {
  type: AlertType;
  title: string;
  message: string;
  buttons?: AlertButton[];
}

interface NotificationContextValue {
  showToast: (options: ToastOptions) => void;
  showAlert: (options: AlertOptions) => void;
  hideToast: () => void;
  hideAlert: () => void;
}

// ---------------------------------------------------------------------------
// CONTEXT
// ---------------------------------------------------------------------------

const NotificationContext = createContext<NotificationContextValue | null>(null);

// ---------------------------------------------------------------------------
// TOAST ANIMATED COMPONENT
// ---------------------------------------------------------------------------

interface ToastProps extends ToastOptions {
  onDismiss: () => void;
}

function ToastComponent({ type, title, message, duration = 3000, onPress, onDismiss }: ToastProps) {
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();

  const translateY = useSharedValue(-200);
  const opacity = useSharedValue(0);

  // The status tokens in both schemes, as `Notice` draws them. Light used a private
  // copy of Tailwind's tints (VI-030); its fills were already the tokens' values.
  const typeConfig = {
    success: {
      icon: 'checkmark-circle' as const,
      tone: 'success' as const,
      bgColor: tokens.color.success.surface,
      borderColor: tokens.color.success.default + '40',
    },
    error: {
      icon: 'close-circle' as const,
      tone: 'error' as const,
      bgColor: tokens.color.error.surface,
      borderColor: tokens.color.error.default + '40',
    },
    warning: {
      icon: 'warning' as const,
      tone: 'warning' as const,
      bgColor: tokens.color.warning.surface,
      borderColor: tokens.color.warning.default + '40',
    },
    info: {
      icon: 'information-circle' as const,
      tone: 'info' as const,
      bgColor: tokens.color.info.surface,
      borderColor: tokens.color.info.default + '40',
    },
  }[type];

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  const dismiss = useCallback(() => {
    'worklet';
    opacity.value = withTiming(0, { duration: 250 });
    translateY.value = withTiming(-200, { duration: 300 }, (finished) => {
      if (finished) {
        runOnJS(onDismiss)();
      }
    });
    // Both are `useSharedValue` handles — the same objects for the life of the
    // toast, so this callback's identity still turns only on `onDismiss`.
  }, [onDismiss, opacity, translateY]);

  useEffect(() => {
    // Slide in
    translateY.value = withSpring(insets.top > 0 ? insets.top + 8 : 16, {
      damping: 15,
      stiffness: 120,
    });
    opacity.value = withTiming(1, { duration: 200 });

    // Auto-dismiss timer
    const timer = setTimeout(() => {
      dismiss();
    }, duration);

    return () => clearTimeout(timer);
    // `opacity` and `translateY` are stable shared values. `dismiss` is not
    // listed on purpose: it closes over `onDismiss`, which the provider passes
    // as a fresh arrow on every render, so naming it here would clear and reset
    // the auto-dismiss timer on each render and the toast would never close by
    // itself. The countdown is meant to start once per toast.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insets.top, duration, opacity, translateY]);

  return (
    <Animated.View
      style={[
        styles.toastContainer,
        {
          backgroundColor: typeConfig.bgColor,
          borderColor: typeConfig.borderColor,
          shadowColor: tokens.color.text.primary,
        },
        animatedStyle,
      ]}
      className="border rounded-2xl mx-5 p-4 flex-row items-start"
    >
      <Icon name={typeConfig.icon} size="md" tone={typeConfig.tone} style={{ marginRight: 12, marginTop: 2 }} />
      <TouchableOpacity
        className="flex-1 mr-2"
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        onPress={() => {
          onPress?.();
          dismiss();
        }}
      >
        <Text
          style={{ color: tokens.color.text.primary }}
          className="font-bold text-sm tracking-tight"
        >
          {title}
        </Text>
        {message ? (
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-xs mt-1 font-semibold leading-relaxed"
          >
            {message}
          </Text>
        ) : null}
      </TouchableOpacity>
      <TouchableOpacity onPress={() => dismiss()} accessibilityRole="button" accessibilityLabel="Dismiss" className="p-1">
        <Icon name="close" size="xs" tone="muted" />
      </TouchableOpacity>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// CUSTOM ALERT MODAL COMPONENT
// ---------------------------------------------------------------------------

interface AlertModalProps extends AlertOptions {
  visible: boolean;
  onDismiss: () => void;
}

function AlertModalComponent({ type, title, message, buttons, visible, onDismiss }: AlertModalProps) {
  const { tokens } = useTheme();
  const colours = useSchemeColours();

  // The dialog's tone: an icon on a tinted disc, from the status tokens. A
  // question is neutral, because amber is not an icon colour (OD-2). The discs
  // were six private hex values, one pair per tone.
  const tone: Record<AlertType, { icon: IconName; tone: IconTone; disc: string }> = {
    success: { icon: 'checkmark-circle', tone: 'success', disc: tokens.color.success.surface },
    error: { icon: 'close-circle', tone: 'error', disc: tokens.color.error.surface },
    warning: { icon: 'warning', tone: 'warning', disc: tokens.color.warning.surface },
    info: { icon: 'information-circle', tone: 'info', disc: tokens.color.info.surface },
    question: { icon: 'help-circle', tone: 'secondary', disc: colours['surface-muted'] },
  };
  const { icon, tone: iconTone, disc } = tone[type];

  const handleButtonPress = (btnPress?: () => void) => {
    onDismiss();
    if (btnPress) {
      setTimeout(() => {
        btnPress();
      }, 100);
    }
  };

  const finalButtons = buttons && buttons.length > 0 
    ? buttons 
    : [{ text: 'OK', onPress: () => {}, style: 'default' as const }];

  const renderButtons = () => {
    // Three or more buttons stack, because three labels side by side are three
    // truncated labels. Two share a row while each label fits in its half.
    const isStack = finalButtons.length > 2;
    // One amber action per dialog (OD-2): the first answer that is neither a
    // cancel nor destructive. Every other answer is outlined and a destructive
    // one is red. They used to be equal blocks of amber with white uppercase
    // labels (VI-081), so a dialog offering three choices offered no lead.
    const primaryIndex = finalButtons.findIndex(
      (btn) => btn.style !== 'cancel' && btn.style !== 'destructive',
    );

    return (
      <View className={isStack ? 'flex-col gap-2.5' : 'flex-row flex-wrap gap-x-3 gap-y-2.5'}>
        {finalButtons.map((btn, idx) => (
          <Button
            key={idx}
            label={btn.text}
            onPress={() => handleButtonPress(btn.onPress)}
            variant={btn.style === 'destructive' ? 'danger' : idx === primaryIndex ? 'primary' : 'outline'}
            // An answer is read before it is pressed, so its label is never cut.
            wrapLabel
            // ── Never `flex-1` ──────────────────────────────────────────────
            //
            // In a row it starts from nothing, so two answers got half each
            // whatever they said, and a phone ended "Keep it running" in "…".
            // These start from their label and the row may wrap, so when one needs
            // more than its half they take a line each, at any screen width and
            // any text size, with nothing to measure here. 47% keeps the halves
            // equal: in an uneven row the longer answer, often the one that cannot
            // be undone, would be the bigger button. It is as near to half as the
            // gap between them allows on a small phone.
            //
            // In the stacked layout this said `flex-1` too, and a `flex-1`
            // child of an unbounded **column** has no height to divide — so
            // every button in a three-button alert collapsed to nothing. The
            // dialog rendered its title and message over blank space, with no
            // way to answer it and nothing to say why.
            //
            // Found by adding the first three-button alert in the
            // application; it would have hit the next one just the same.
            fullWidth={isStack}
            className={isStack ? undefined : 'grow min-w-[47%]'}
          />
        ))}
      </View>
    );
  };

  // On the shared `Dialog` (VI-023, VI-081): its scrim, its radius, its edge-to-edge
  // window and its Back handling, where this used to draw its own scrim at
  // `bg-black/50`, a 32 px card, and a window that stopped at the status bar.
  return (
    <Dialog visible={visible} onClose={onDismiss} footer={renderButtons()} testID="alert-dialog">
      <View className="items-center">
        <View style={{ backgroundColor: disc }} className="w-14 h-14 rounded-full items-center justify-center mb-4">
          <Icon name={icon} size="lg" tone={iconTone} />
        </View>
        <Text
          accessibilityRole="header"
          style={{ color: tokens.color.text.primary }}
          className="text-lg font-bold text-center tracking-tight mb-2"
        >
          {title}
        </Text>
        <Text style={{ color: tokens.color.text.secondary }} className="text-sm text-center leading-relaxed">
          {message}
        </Text>
      </View>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// PROVIDER
// ---------------------------------------------------------------------------

/**
 * The alert mechanism, for code that is not a component.
 *
 * Null until a provider mounts, and null again when it unmounts, so a caller
 * has to cope with there being nowhere to say it — which is the honest state
 * before the tree exists.
 */
let imperativeAlert: ((options: AlertOptions) => void) | null = null;

/**
 * Raises the application's own alert from outside React.
 *
 * Returns whether it was shown. A caller that gets `false` still has to handle
 * the failure some other way rather than assume the member was told.
 */
export function showAlertOutsideReact(options: AlertOptions): boolean {
  if (!imperativeAlert) {
    return false;
  }

  imperativeAlert(options);
  return true;
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const [alert, setAlert] = useState<AlertOptions | null>(null);
  const [alertVisible, setAlertVisible] = useState(false);

  const activeToastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((options: ToastOptions) => {
    // Dismiss any existing toast first
    setToast(null);
    if (activeToastTimeout.current) {
      clearTimeout(activeToastTimeout.current);
    }

    // Small delay to let old toast unmount if needed
    activeToastTimeout.current = setTimeout(() => {
      setToast(options);
    }, 50);
  }, []);

  const showAlert = useCallback((options: AlertOptions) => {
    setAlert(options);
    setAlertVisible(true);
  }, []);

  // **So a module that is not a component can still say what happened.**
  //
  // `ConversationHub` navigates imperatively through `router` and had no way to
  // report a refusal, so it caught every failure and pushed the member to a
  // screen that said "Conversation not found" QQ whether they had been
  // blocked, restricted, or had addressed somebody who is not a person.
  //
  // Registered the same way `registerAuthBridge` joins the session layer to the
  // transport: the provider owns the mechanism, and a plain module borrows it
  // rather than reaching into React.
  useEffect(() => {
    imperativeAlert = showAlert;
    return () => {
      imperativeAlert = null;
    };
  }, [showAlert]);

  const hideToast = useCallback(() => {
    setToast(null);
  }, []);

  const hideAlert = useCallback(() => {
    setAlertVisible(false);
  }, []);

  return (
    <NotificationContext.Provider value={{ showToast, showAlert, hideToast, hideAlert }}>
      {children}

      {/* Floating Toast Notification Container */}
      {toast ? (
        <View style={styles.toastOverlay} pointerEvents="box-none">
          <ToastComponent
            type={toast.type}
            title={toast.title}
            message={toast.message}
            duration={toast.duration}
            onPress={toast.onPress}
            onDismiss={hideToast}
          />
        </View>
      ) : null}

      {/* Global Alert Modal Container */}
      {alert ? (
        <AlertModalComponent
          type={alert.type}
          title={alert.title}
          message={alert.message}
          buttons={alert.buttons}
          visible={alertVisible}
          onDismiss={hideAlert}
        />
      ) : null}
    </NotificationContext.Provider>
  );
};

// ---------------------------------------------------------------------------
// HOOK
// ---------------------------------------------------------------------------

export const useNotification = (): NotificationContextValue => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};

// ---------------------------------------------------------------------------
// STYLES
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  toastOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999, // Super high zIndex to float above tabs/screens
    pointerEvents: 'box-none',
  },
  toastContainer: {
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      android: {
        elevation: shadow.floating.elevation,
      },
      web: {
        shadowColor: 'rgba(0,0,0,0.1)',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 1,
        shadowRadius: 16,
      },
    }),
  },
});

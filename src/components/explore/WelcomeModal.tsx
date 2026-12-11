import React from 'react';
import { View, Text } from 'react-native';
import { useExploreStore } from '@/store/explore';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Dialog } from '@/components/overlays/AppModal';
import { Card } from '@/components/Card';

interface WelcomeModalProps {
  visible: boolean;
  onClose: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ visible, onClose }) => {
  const startTour = useExploreStore((state) => state.startTour);
  const completeOnboarding = useExploreStore((state) => state.completeOnboarding);

  const handleStart = () => {
    onClose();
    // Launch the core application overview tour
    startTour('app');
  };

  const handleSkip = () => {
    onClose();

    // `completeOnboarding()`, not `skipTour()`. This line used to call the latter
    // under a comment claiming it marked onboarding complete; it did not, because
    // `skipTour` returns immediately when no tour is active — and from this modal
    // none is. Nothing was written, so the modal reopened on every cold start and
    // the only escape was to walk the whole tour to its end.
    completeOnboarding();
  };

  return (
    <Dialog
      visible={visible}
      onClose={onClose}
      testID="welcome-dialog"
      footer={
        <View className="flex-col gap-2.5">
          {/* Start Tour */}
          <Button
            label="Start guided tour"
            icon="arrow-forward"
            iconPosition="trailing"
            onPress={handleStart}
          />

          {/* Each hugs its label. As equal halves on a 360 dp screen each is
              128 px, short of the ~134 px "Skip Onboarding" needs on one line. */}
          <View className="flex-row justify-center gap-2">
            {/* Remind Me Later */}
            <Button
              label="Later"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={onClose}
            />

            {/* Skip */}
            <Button
              label="Skip Onboarding"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={handleSkip}
            />
          </View>
        </View>
      }
    >
      {/* Decorative Illustration Emoji Header */}
      <View className="items-center mb-4">
        <View className="w-16 h-16 bg-surface-muted rounded-full justify-center items-center mb-2.5">
          <Icon name="earth-outline" size="lg" tone="primary" />
        </View>
        <Text className="text-xs bg-surface-muted text-success-default px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
          Welcome to Diaspora
        </Text>
      </View>

      {/* Heading */}
      <Text className="text-xl font-bold text-content-primary text-center leading-tight mb-2">
        Build Your New Life Abroad, Confidently
      </Text>

      {/* Subtitle */}
      <Text className="text-xs text-content-muted text-center leading-relaxed mb-5">
        Diaspora is a powerful platform. Take a quick interactive tour to discover how to find jobs, houses, services, and build reputation.
      </Text>

      {/* Metadata Stats */}
      <Card variant="inset" padding="sm" className="flex-col gap-2.5">
        <View className="flex-row items-center">
          <Icon name="timer-outline" size="xs" tone="primary" style={{ marginRight: 8 }} />
          <View>
            <Text className="text-xs font-bold text-content-strong">Duration</Text>
            <Text className="text-[11px] text-content-faint">~ 2 - 3 minutes (Highly interactive)</Text>
          </View>
        </View>

        <View className="flex-row items-center">
          <Icon name="bulb-outline" size="xs" tone="primary" style={{ marginRight: 8 }} />
          <View>
            <Text className="text-xs font-bold text-content-strong">Benefits</Text>
            <Text className="text-[11px] text-content-faint">Unlocks verifications faster, prevents scams.</Text>
          </View>
        </View>
      </Card>
    </Dialog>
  );
};

export default WelcomeModal;

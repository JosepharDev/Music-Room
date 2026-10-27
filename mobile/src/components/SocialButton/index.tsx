import { Pressable, Text, View, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontWeight, fontSize, radius, spacing } from '@/constants/theme';

type Props = {
  provider: 'google' | 'facebook' | 'fortytwo';
  onPress: () => void;
  loading?: boolean;
};

export function SocialButton({ provider, onPress, loading }: Props) {
  const isGoogle = provider === 'google';
  const isFb = provider === 'facebook';
  const isFortyTwo = provider === 'fortytwo';

  const label = isGoogle
    ? 'Continue with Google'
    : isFb
    ? 'Continue with Facebook'
    : 'Continue with 42 Intra';

  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [
        styles.button,
        isGoogle && styles.googleBtn,
        isFb && styles.fbBtn,
        isFortyTwo && styles.fortyTwoBtn,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.iconWrap}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={isFortyTwo ? '#00babc' : isGoogle ? colors.text : '#ffffff'}
          />
        ) : isFortyTwo ? (
          <View style={styles.fortyTwoBadge}>
            <Text style={styles.fortyTwoBadgeText}>42</Text>
          </View>
        ) : (
          <Ionicons
            name={isGoogle ? 'logo-google' : 'logo-facebook'}
            size={20}
            color={isGoogle ? colors.text : '#ffffff'}
          />
        )}
      </View>
      <Text
        style={[
          styles.text,
          isFb && styles.fbText,
          isFortyTwo && styles.fortyTwoText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 50,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    gap: spacing.md,
  },
  googleBtn: {
    backgroundColor: colors.surface,
    borderColor: colors.surface2,
  },
  fbBtn: {
    backgroundColor: '#1877F2',
    borderColor: '#1877F2',
  },
  fortyTwoBtn: {
    backgroundColor: '#0c1017',
    borderColor: 'rgba(0, 186, 188, 0.55)',
  },
  pressed: {
    opacity: 0.8,
  },
  iconWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  fbText: {
    color: '#ffffff',
  },
  fortyTwoText: {
    color: '#ffffff',
  },
  fortyTwoBadge: {
    width: 22,
    height: 22,
    borderRadius: 4,
    backgroundColor: '#00babc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fortyTwoBadgeText: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
});
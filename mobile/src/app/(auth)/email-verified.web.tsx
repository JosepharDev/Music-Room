import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

export default function EmailVerifiedWeb() {
  const { width } = useWindowDimensions();
  const narrow = width < 560;

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.container, narrow && styles.containerNarrow]}>
        <View style={styles.topBar}>
          <Link href="/(auth)/welcome" asChild>
            <Pressable accessibilityRole="link" style={styles.backLink}>
              <Ionicons name="arrow-back" size={17} color={colors.muted} />
              <Text style={styles.backText}>Back to welcome</Text>
            </Pressable>
          </Link>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Ionicons name="musical-notes" size={18} color={colors.onAccent} />
            </View>
            <Text style={styles.brandName}>Music Room</Text>
          </View>
        </View>

        <View style={styles.main}>
          <View style={[styles.card, narrow && styles.cardNarrow]}>
            <View style={styles.iconCircle}>
              <Ionicons name="checkmark-circle-outline" size={54} color={colors.onAccent} />
            </View>

            <Text style={[styles.title, narrow && styles.titleNarrow]}>Email Verified</Text>
            <Text style={styles.body}>
              Your account is active. You can now sign in to start creating rooms, voting on tracks, and building playlists.
            </Text>

            <Link href="/(auth)/sign-in" replace asChild>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.submitButton, pressed && styles.pressed]}
              >
                <Text style={styles.submitButtonText}>Sign in</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.onAccent} />
              </Pressable>
            </Link>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pageContent: {
    flexGrow: 1,
  },
  container: {
    width: '100%',
    maxWidth: 1260,
    minHeight: '100%',
    alignSelf: 'center',
    paddingHorizontal: 64,
    paddingBottom: spacing.md,
  },
  containerNarrow: {
    paddingHorizontal: 20,
  },
  topBar: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#292722',
  },
  backLink: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: fontWeight.bold,
  },
  main: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    alignItems: 'center',
    paddingHorizontal: 48,
    paddingVertical: 46,
    borderWidth: 1,
    borderColor: '#302E28',
    borderRadius: 26,
    backgroundColor: '#171613',
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 7,
  },
  cardNarrow: {
    paddingHorizontal: 24,
    paddingVertical: 34,
  },
  iconCircle: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 48,
    backgroundColor: colors.accent,
    marginBottom: 24,
  },
  title: {
    color: colors.text,
    fontSize: 42,
    lineHeight: 50,
    fontWeight: fontWeight.bold,
    letterSpacing: -1.5,
    textAlign: 'center',
  },
  titleNarrow: {
    fontSize: 34,
    lineHeight: 42,
  },
  body: {
    maxWidth: 420,
    color: colors.muted,
    fontSize: fontSize.md,
    lineHeight: 25,
    textAlign: 'center',
    marginTop: 14,
  },
  submitButton: {
    width: '100%',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    marginTop: 30,
  },
  submitButtonText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  pressed: {
    opacity: 0.82,
  },
});

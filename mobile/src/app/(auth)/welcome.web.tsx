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

import { colors, radius } from '@/constants/theme';

const FEATURES = [
  {
    icon: 'thumbs-up-outline',
    number: '01',
    title: 'Vote for the next track',
    description: 'Everyone in the room decides what plays',
  },
  {
    icon: 'swap-horizontal-outline',
    number: '02',
    title: 'Share the controls',
    description: 'Hand the music control to a friend',
  },
  {
    icon: 'list-outline',
    number: '03',
    title: 'Build playlists together',
    description: 'Edit the same playlist in real time',
  },
] as const;

const PEOPLE = [
  { initial: 'M', color: '#E97A59' },
  { initial: 'A', color: '#7A8C6B' },
  { initial: 'J', color: '#8D79A8' },
] as const;

export default function WelcomeWeb() {
  const { width } = useWindowDimensions();
  const compact = width < 820;
  const narrow = width < 560;

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.container, narrow && styles.narrowContainer]}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Ionicons name="musical-notes" size={20} color={colors.onAccent} />
            </View>
            <Text style={styles.brandName}>Music Room</Text>
          </View>

          <View style={styles.headerActions}>
            <Link href="/(auth)/sign-in" asChild>
              <Text accessibilityRole="link" style={styles.headerSignIn}>
                Sign in
              </Text>
            </Link>
            <Link href="/(auth)/sign-up" asChild>
              <Text accessibilityRole="link" style={styles.headerCreateAccount}>
                Create account
              </Text>
            </Link>
          </View>
        </View>

        <View style={[styles.hero, compact && styles.heroCompact]}>
          <View style={[styles.heroCopy, compact && styles.heroCopyCompact]}>
            <View style={styles.eyebrow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrowText}>GOOD MUSIC IS BETTER SHARED</Text>
            </View>

            <Text style={[styles.title, narrow && styles.titleNarrow]}>
              Your people.{ '\n' }
              Your music.{ '\n' }
              <Text style={styles.titleAccent}>One room.</Text>
            </Text>

            <Text style={styles.tagline}>Listen together. Decide together.</Text>
            <Text style={styles.description}>
              Vote for the next track, share the controls, and build playlists together in
              real time.
            </Text>

            <View
              style={[
                styles.heroActions,
                compact && styles.heroActionsCompact,
                narrow && styles.heroActionsNarrow,
              ]}
            >
              <Link href="/(auth)/sign-up" asChild>
                <Pressable accessibilityRole="link" style={styles.primaryAction}>
                  <Text style={styles.primaryActionText}>Create your account</Text>
                  <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                </Pressable>
              </Link>
              <Link href="/(auth)/sign-in" asChild>
                <Text accessibilityRole="link" style={styles.secondaryAction}>
                  I already have an account
                </Text>
              </Link>
            </View>

            <View style={styles.socialProof}>
              <View style={styles.people}>
                {PEOPLE.map((person, index) => (
                  <View
                    key={person.initial}
                    style={[
                      styles.person,
                      { backgroundColor: person.color, marginLeft: index === 0 ? 0 : -9 },
                    ]}
                  >
                    <Text style={styles.personInitial}>{person.initial}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.socialProofText}>Made for the people you listen with.</Text>
            </View>
          </View>

          <View style={[styles.previewWrap, compact && styles.previewWrapCompact]}>
            <View style={styles.previewGlow} />
            <View style={styles.previewCard}>
              <View style={styles.previewHeader}>
                <View>
                  <Text style={styles.previewEyebrow}>LISTENING ROOM</Text>
                  <Text style={styles.previewRoomName}>Friday at ours</Text>
                </View>
                <View style={styles.livePill}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveText}>IN THE ROOM</Text>
                </View>
              </View>

              <View style={styles.recordArea}>
                <View style={styles.recordShadow} />
                <View style={styles.record}>
                  <View style={styles.recordGrooveOne} />
                  <View style={styles.recordGrooveTwo} />
                  <View style={styles.recordGrooveThree} />
                  <View style={styles.recordLabel}>
                    <Ionicons name="musical-notes" size={25} color={colors.onAccent} />
                  </View>
                </View>
                <View style={styles.trackSticker}>
                  <Ionicons name="sparkles" size={14} color={colors.accent} />
                  <Text style={styles.trackStickerText}>THE ROOM PICKED THIS</Text>
                </View>
              </View>

              <View style={styles.trackDetails}>
                <View style={styles.trackText}>
                  <Text style={styles.trackTitle}>A little more time</Text>
                  <Text style={styles.trackArtist}>The evening mix · Track 04</Text>
                </View>
                <View style={styles.voteCount}>
                  <Ionicons name="thumbs-up" size={16} color={colors.accent} />
                  <Text style={styles.voteCountText}>8</Text>
                </View>
              </View>

              <View style={styles.previewDivider} />

              <View style={styles.previewFooter}>
                <View style={styles.roomPeople}>
                  {PEOPLE.map((person, index) => (
                    <View
                      key={person.initial}
                      style={[
                        styles.roomPerson,
                        { backgroundColor: person.color, marginLeft: index === 0 ? 0 : -7 },
                      ]}
                    >
                      <Text style={styles.roomPersonInitial}>{person.initial}</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.previewFooterText}>Your friends are in on it</Text>
                <Ionicons name="people-outline" size={18} color={colors.muted} />
              </View>
            </View>

            {/* <View style={styles.floatingNote}>
              <View style={styles.floatingIcon}>
                <Ionicons name="headset-outline" size={17} color={colors.onAccent} />
              </View>
              <View>
                <Text style={styles.floatingTitle}>Better together</Text>
                <Text style={styles.floatingCaption}>One queue, everyone’s taste</Text>
              </View>
            </View> */}
          </View>
        </View>

        <View style={styles.featuresSection}>
          <View style={[styles.featuresHeading, compact && styles.featuresHeadingCompact]}>
            <View>
              <Text style={styles.sectionEyebrow}>THE ROOM IS YOURS</Text>
              <Text style={styles.sectionTitle}>A better kind of listening party.</Text>
            </View>
            <Text style={styles.sectionDescription}>
              No one has to stay on aux all night. Make the music a shared decision.
            </Text>
          </View>

          <View style={[styles.featureGrid, compact && styles.featureGridCompact]}>
            {FEATURES.map((feature) => (
              <View key={feature.number} style={styles.featureCard}>
                <View style={styles.featureTop}>
                  <View style={styles.featureIcon}>
                    <Ionicons name={feature.icon} size={21} color={colors.accent} />
                  </View>
                  <Text style={styles.featureNumber}>{feature.number}</Text>
                </View>
                <Text style={styles.featureTitle}>{feature.title}</Text>
                <Text style={styles.featureDescription}>{feature.description}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerBrand}>
            <Ionicons name="musical-notes" size={16} color={colors.accent} />
            <Text style={styles.footerBrandText}>music room</Text>
          </View>
          <Text style={styles.footerText}>Listen together. Decide together.</Text>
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
    maxWidth: 1320,
    alignSelf: 'center',
    paddingHorizontal: 64,
  },
  narrowContainer: {
    paddingHorizontal: 22,
  },
  header: {
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#292722',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 26,
  },
  headerSignIn: {
    color: '#D7D3C9',
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 12,
  },
  headerCreateAccount: {
    color: colors.bg,
    backgroundColor: colors.accent,
    paddingHorizontal: 19,
    paddingVertical: 12,
    borderRadius: radius.pill,
    overflow: 'hidden',
    fontSize: 13,
    fontWeight: '700',
  },
  hero: {
    minHeight: 670,
    paddingVertical: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 70,
  },
  heroCompact: {
    minHeight: undefined,
    paddingVertical: 58,
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 56,
  },
  heroCopy: {
    flex: 1,
    maxWidth: 570,
  },
  heroCopyCompact: {
    maxWidth: 720,
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 24,
  },
  eyebrowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  eyebrowText: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.7,
  },
  title: {
    color: colors.text,
    fontSize: 68,
    lineHeight: 76,
    fontWeight: '700',
    letterSpacing: -3.2,
  },
  titleNarrow: {
    fontSize: 49,
    lineHeight: 57,
    letterSpacing: -2.1,
  },
  titleAccent: {
    color: colors.accent,
  },
  tagline: {
    color: '#EEE8D9',
    fontSize: 19,
    fontWeight: '600',
    marginTop: 22,
  },
  description: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 27,
    marginTop: 12,
    maxWidth: 510,
  },
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 21,
    marginTop: 29,
  },
  heroActionsCompact: {
    justifyContent: 'center',
  },
  heroActionsNarrow: {
    alignItems: 'center',
    flexDirection: 'column',
    gap: 15,
  },
  primaryAction: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 13,
    paddingHorizontal: 23,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.accent,
  },
  primaryActionText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryAction: {
    color: '#E4DED1',
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 14,
  },
  socialProof: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 35,
  },
  people: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  person: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personInitial: {
    color: '#FFF9EC',
    fontSize: 10,
    fontWeight: '700',
  },
  socialProofText: {
    color: '#A7A196',
    fontSize: 12,
  },
  previewWrap: {
    flex: 1,
    maxWidth: 510,
    minWidth: 340,
    alignSelf: 'center',
    position: 'relative',
  },
  previewWrapCompact: {
    width: '100%',
    maxWidth: 510,
    minWidth: undefined,
  },
  previewGlow: {
    position: 'absolute',
    top: 32,
    left: 26,
    right: 26,
    bottom: 0,
    backgroundColor: '#9C5B13',
    opacity: 0.12,
    borderRadius: 34,
  },
  previewCard: {
    borderWidth: 1,
    borderColor: '#39362F',
    borderRadius: 25,
    backgroundColor: '#191815',
    padding: 25,
    shadowColor: '#000000',
    shadowOpacity: 0.38,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 20 },
    elevation: 9,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewEyebrow: {
    color: '#898478',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  previewRoomName: {
    color: '#F5F0E5',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 5,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#29271F',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#8CC77A',
  },
  liveText: {
    color: '#C5C0B4',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  recordArea: {
    height: 285,
    marginTop: 24,
    marginBottom: 19,
    backgroundColor: '#222019',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  recordShadow: {
    position: 'absolute',
    width: 236,
    height: 236,
    borderRadius: 118,
    backgroundColor: '#B97928',
    opacity: 0.12,
  },
  record: {
    width: 218,
    height: 218,
    borderRadius: 109,
    backgroundColor: '#282721',
    borderWidth: 1,
    borderColor: '#514E44',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordGrooveOne: {
    position: 'absolute',
    width: 185,
    height: 185,
    borderRadius: 93,
    borderWidth: 1,
    borderColor: '#444139',
  },
  recordGrooveTwo: {
    position: 'absolute',
    width: 151,
    height: 151,
    borderRadius: 76,
    borderWidth: 1,
    borderColor: '#444139',
  },
  recordGrooveThree: {
    position: 'absolute',
    width: 118,
    height: 118,
    borderRadius: 59,
    borderWidth: 1,
    borderColor: '#444139',
  },
  recordLabel: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackSticker: {
    position: 'absolute',
    right: 15,
    bottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: '#302B21',
  },
  trackStickerText: {
    color: '#E9D7B2',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  trackDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trackText: {
    gap: 5,
  },
  trackTitle: {
    color: '#F6F1E6',
    fontSize: 16,
    fontWeight: '700',
  },
  trackArtist: {
    color: '#958F82',
    fontSize: 11,
  },
  voteCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: '#302B21',
  },
  voteCountText: {
    color: '#E8D9BA',
    fontSize: 12,
    fontWeight: '700',
  },
  previewDivider: {
    height: 1,
    backgroundColor: '#343129',
    marginTop: 20,
    marginBottom: 16,
  },
  previewFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  roomPeople: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 2,
  },
  roomPerson: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#191815',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomPersonInitial: {
    color: '#FFF9EC',
    fontSize: 8,
    fontWeight: '700',
  },
  previewFooterText: {
    flex: 1,
    color: '#AAA497',
    fontSize: 11,
  },
  floatingNote: {
    position: 'absolute',
    right: -17,
    bottom: 47,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 15,
    backgroundColor: '#EDE4D2',
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  floatingIcon: {
    width: 33,
    height: 33,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingTitle: {
    color: '#24221E',
    fontSize: 11,
    fontWeight: '700',
  },
  floatingCaption: {
    color: '#716B60',
    fontSize: 9,
    marginTop: 3,
  },
  featuresSection: {
    paddingTop: 15,
    paddingBottom: 78,
  },
  featuresHeading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 24,
    marginBottom: 27,
  },
  featuresHeadingCompact: {
    alignItems: 'flex-start',
    flexDirection: 'column',
    gap: 10,
  },
  sectionEyebrow: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 9,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 29,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  sectionDescription: {
    color: colors.muted,
    maxWidth: 365,
    fontSize: 13,
    lineHeight: 21,
  },
  featureGrid: {
    flexDirection: 'row',
    gap: 15,
  },
  featureGridCompact: {
    flexDirection: 'column',
  },
  featureCard: {
    flex: 1,
    minHeight: 185,
    padding: 22,
    borderWidth: 1,
    borderColor: '#302E28',
    borderRadius: 17,
    backgroundColor: '#171613',
  },
  featureTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 21,
  },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#2A261F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureNumber: {
    color: '#696458',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  featureTitle: {
    color: '#F1ECE1',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  featureDescription: {
    color: '#A19B8E',
    fontSize: 12,
    lineHeight: 20,
  },
  footer: {
    minHeight: 67,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: '#292722',
  },
  footerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerBrandText: {
    color: '#BEB8AA',
    fontSize: 12,
    fontWeight: '700',
  },
  footerText: {
    color: '#777165',
    fontSize: 11,
  },
});

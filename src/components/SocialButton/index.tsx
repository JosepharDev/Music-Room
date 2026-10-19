import { Pressable, Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {colors, fontWeight, fontSize, radius, spacing} from '@/constants/theme'

type Props = {
    provider: 'google' | 'facebook';
    onPress : () => void;
    loading?: boolean;
};

export function SocialButton({provider, onPress, loading}: Props){
    const isGoogle = provider  === 'google';
    return (
        <Pressable 
        onPress={onPress}
        disabled={loading}
        style={({pressed}) => [
            styles.button, isGoogle ? styles.googleBtn: styles.fbBtn, pressed && styles.pressed,]}>
            <View style={styles.iconWrap}>
                <Ionicons name={isGoogle ? 'logo-google': 'logo-facebook'} size={20} color={isGoogle ? colors.text: '#ffffff'}/>
            </View>
            <Text style={[styles.text, !isGoogle && styles.fbText]}>
                Continue with {isGoogle ? 'Google' : 'Facebook'}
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
    pressed: {
        opacity: 0.8,
    },
    iconWrap: {
        width: 24,
        alignItems: 'center',
    },
    text:{
        color: colors.text,
        fontSize: fontSize.sm,
        fontWeight: fontWeight.semibold,
    },
    fbText:{
        color: '#ffffff',
    },
});
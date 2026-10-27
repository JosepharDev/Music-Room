import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, ViewStyle } from "react-native";
import {colors, fontSize, fontWeight, radius, spacing} from '@/constants/theme';

type Props = {
    label: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'ghost';
    loading?: boolean;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
};

export function Button({
    label, onPress, variant = 'primary', loading = false, disabled = false, style}:Props){
        const inactive = disabled || loading;
        return (
            <Pressable
                onPress={onPress}
                disabled={inactive}
                accessibilityRole="button"
                style={({pressed}) => [
                    styles.base,
                    variantStyles[variant],
                    pressed && styles.pressed,
                    inactive && styles.inactive,
                    style,
                ]}
                >
                    {loading ? (
                        <ActivityIndicator color={variant === 'primary' ? colors.onAccent : colors.text}/>
                    ): (
                        <Text style={[styles.label, labelStyles[variant]]}>{label}</Text>
                    )}
            </Pressable>
        );
    }

    const styles = StyleSheet.create({
        base: {
            height: 52,
            borderRadius: radius.pill,
            paddingHorizontal: spacing.xl,
            alignItems: 'center',
            justifyContent: 'center',
        },
        pressed: {opacity: 0.8},
        inactive: {opacity: 0.5},
        label: {fontSize: fontSize.md, fontWeight: fontWeight.semibold},
    });
    const variantStyles = StyleSheet.create({
        primary: {backgroundColor: colors.accent},
        secondary: {backgroundColor: colors.surface2},
        ghost: {backgroundColor:'transparent'},
    });
    const labelStyles = StyleSheet.create({
        primary: {color: colors.onAccent},
        secondary: {color: colors.text},
        ghost:{color: colors.accent},
    });

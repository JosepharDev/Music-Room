import { Pressable, StyleSheet, Text } from "react-native";
import {colors, fontSize, fontWeight, radius, spacing} from '@/constants/theme';

type Props = {
    label : string;
    selected?: boolean;
    onPress?: () => void;
};

export function Chip({label, selected = false, onPress}: Props){
    return (
        <Pressable onPress={onPress} style={[styles.base, selected && styles.selected]}>
            <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
        </Pressable>
    )
}

const styles = StyleSheet.create({
    base: {
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radius.pill,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.surface2,
    },
    selected: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    label:{
        color: colors.text,
        fontSize: fontSize.sm,
        fontWeight: fontWeight.medium,
    },
    labelSelected: {
        color: colors.onAccent
    },
});
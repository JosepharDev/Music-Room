import { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from '@expo/vector-icons/Ionicons';
import {colors, fontSize, fontWeight, radius, spacing} from '@/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Props = {
    title: string;
    subtitle?: string;
    icon?: IconName;
    right?: ReactNode;
    onPress?: () => void;
};

export function ListRow({title, subtitle, icon, right, onPress}: Props){
    return (
        <Pressable
            onPress={onPress}
            disabled={!onPress}
            style={({pressed}) => [styles.row, pressed && styles.pressed]}>
                {icon ? (
                    <View style={styles.iconBox}>
                        <Ionicons name={icon} size={22} color={colors.accent} />
                    </View>
                ): null}
                <View style={styles.texts}>
                    <Text style={styles.title} numberOfLines={1}>{title}</Text>
                    {subtitle ? (
                        <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>
                    ): null}
                </View>
                {right ?? (onPress ? <Ionicons name="chevron-forward" size={20} color={colors.muted} /> : null)}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        backgroundColor: colors.surface,
        borderRadius: radius.md,
    },
    pressed: {
        backgroundColor: colors.surface2
    },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: radius.sm,
        backgroundColor: colors.surface2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    texts: {flex:1},
    title: {
        color: colors.text,
        fontSize: fontSize.md,
        fontWeight: fontWeight.semibold
    },
    subtitle: {
        color: colors.muted,
        fontSize: fontSize.sm,
        marginTop: 2
    },
});
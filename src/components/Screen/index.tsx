import { ReactNode } from 'react'
import { StyleSheet, StyleProp, View, ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, spacing } from '@/constants/theme'
type Props = {
    children: ReactNode;
    padded?: boolean;
    style?: StyleProp<ViewStyle>;
};

export function Screen({ children, padded = true, style }: Props) {
    return (
        <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
            <View style={[styles.body, padded && styles.padded, style]}>{children}</View>
        </SafeAreaView>
    );
}
const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    body: { flex: 1 },
    padded: { paddingHorizontal: spacing.lg }
});
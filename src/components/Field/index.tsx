import { ReactNode, useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '@/constants/theme';

type Props = TextInputProps & {
  label: string;
  error?: string;
  right?: ReactNode; // anything shown inside the field, on the right
};

export function Field({ label, error, right, style, ...inputProps }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>

      <View style={styles.inputWrap}>
        <TextInput
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          {...inputProps}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={[
            styles.input,
            right ? styles.inputWithRight : null,
            focused && styles.focused,
            !!error && styles.errorBorder,
            style,
          ]}
        />
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { color: colors.muted, fontSize: fontSize.sm },
  inputWrap: { justifyContent: 'center' },
  input: {
    height: 52,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    color: colors.text,
    fontSize: fontSize.md,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  inputWithRight: { paddingRight: 52 },
  focused: { borderColor: colors.accent },
  errorBorder: { borderColor: colors.danger },
  right: { position: 'absolute', right: spacing.md },
  error: { color: colors.danger, fontSize: fontSize.xs },
});
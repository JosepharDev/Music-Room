import { TextInput, StyleSheet, TextInputProps } from "react-native";

type CustomInputProps = {

}& TextInputProps
export default function CustomInput(props: CustomInputProps){
    return (
        <TextInput {...props} style={[Styles.input, props.style]}/>
    )
}

const Styles = StyleSheet.create({
    input: {
        borderWidth: 1,
        padding: 10,
        borderRadius: 5,
        borderColor: '#ccc'
  },
})
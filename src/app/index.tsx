import { Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar'
import CustomInput from './../components/CustomInput';
import CustomButton from './../components/CustomButton';
import { useState } from 'react';

export default function Index() {
  const [email, setEmail] = useState('');
  const onSignIn = () =>{
    console.log("Sign in: ", email)
  };
  
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <Text style={styles.title}>Sign in</Text>
      <CustomInput
        value={email}
        onChangeText={setEmail}
        placeholder='Email'
        autoCapitalize='none'
        autoComplete='email' />
      
      <CustomInput
        placeholder='Password'
        secureTextEntry />

      <CustomButton
        text="Sign in"
        onPress={() => {
          console.log(onSignIn())
        }} />

      <StatusBar style='auto' />
    </KeyboardAvoidingView>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    justifyContent: 'center',
    padding: 10,
    gap: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
});

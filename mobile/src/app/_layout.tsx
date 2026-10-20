import { useEffect } from "react";
import { Platform } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from "expo-status-bar";
import { useAuth } from "@/store/auth";
import { colors } from "@/constants/theme";
import * as WebBrowser from 'expo-web-browser';

// Trampoline for native OAuth redirects (e.g. Facebook) routed through Web redirect_uri
if (Platform.OS === 'web' && typeof window !== 'undefined' && !window.opener) {
  const hash = window.location.hash ? window.location.hash.slice(1) : '';
  const search = window.location.search ? window.location.search.slice(1) : '';
  const combined = [search, hash].filter(Boolean).join('&');
  if (combined.includes('access_token=') || combined.includes('error=')) {
    const params = new URLSearchParams(combined);
    const rawState = params.get('state') || '';
    if (rawState.includes('__redir__')) {
      const parts = rawState.split('__redir__');
      let targetScheme = 'exp://localhost:8081/--/sign-in';
      if (parts[1]) {
        try {
          let s = parts[1];
          while (s.includes('%')) {
            const next = decodeURIComponent(s);
            if (next === s) break;
            s = next;
          }
          targetScheme = s;
        } catch {}
      }
      const separator = targetScheme.includes('?') ? '&' : (targetScheme.includes('#') ? '&' : '#');
      const destination = `${targetScheme}${separator}${combined}`;

      try {
        window.location.replace(destination);
      } catch {}

      setTimeout(() => {
        if (typeof document !== 'undefined' && document.body) {
          document.body.innerHTML = `
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#0d0d0d;color:#fff;font-family:sans-serif;padding:24px;text-align:center;">
              <h2 style="margin-bottom:12px;font-size:22px;">Returning to Music Room...</h2>
              <p style="color:#aaa;margin-bottom:24px;font-size:14px;">If you are not redirected automatically, tap the button below.</p>
              <a href="${destination}" style="display:inline-block;background:#ffb020;color:#000;font-weight:bold;padding:14px 28px;border-radius:12px;text-decoration:none;font-size:16px;">Open Music Room</a>
            </div>
          `;
        }
      }, 300);
    }
  }
}

SplashScreen.preventAutoHideAsync();
WebBrowser.maybeCompleteAuthSession();

export default function RootLayout() {
  const token = useAuth((s) => s.token);
  const isHydrated = useAuth((s) => s.isHydrated);
  const hydrate = useAuth((s) => s.hydrate);

  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!isHydrated) return;

    const inAuthGroup = segments[0] === '(auth)';
    if (!token && !inAuthGroup) {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hash?.includes('access_token=')) return;
      router.replace('/(auth)/welcome');
    } else if (token && inAuthGroup) {
      router.replace('/(tabs)');
    }

    SplashScreen.hideAsync();
  }, [isHydrated, token, segments, router]);

  if (!isHydrated) return null;

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }} />
    </>
  );
}
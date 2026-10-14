import { Href, useRouter } from 'expo-router';

export function useSafeBack(fallback: Href = '/(auth)/welcome') {
  const router = useRouter();

  return () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(fallback);
    }
  };
}
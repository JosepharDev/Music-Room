export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_PASSWORD = 8;

export function isValidEmail(value: string) {
  return EMAIL_RE.test(value);
}

export function isValidUsername(username: string): boolean{
  const regex = /^[a-zA-Z0-9_]{3,20}$/;
  return regex.test(username.trim());
}
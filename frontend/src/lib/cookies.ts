/**
 * Cookie utilities for secure client-side storage
 * Configured for Azure App Service deployment
 */

interface CookieOptions {
  expires?: number; // Days until expiration
  path?: string;
  domain?: string;
  secure?: boolean;
  sameSite?: "strict" | "lax" | "none";
}

/**
 * Get cookie value by name
 */
export function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;

  const nameEQ = name + "=";
  const ca = document.cookie.split(";");

  for (let i = 0; i < ca.length; i++) {
    let c = ca[i];
    while (c.charAt(0) === " ") c = c.substring(1, c.length);
    if (c.indexOf(nameEQ) === 0) {
      return decodeURIComponent(c.substring(nameEQ.length, c.length));
    }
  }
  return null;
}

/**
 * Set cookie with secure defaults for production
 */
export function setCookie(
  name: string,
  value: string,
  options: CookieOptions = {},
): void {
  if (typeof document === "undefined") return;

  const isProduction = process.env.NODE_ENV === "production";

  // Default options with secure settings for production
  const defaults: CookieOptions = {
    expires: 30, // 30 days default
    path: "/",
    secure: isProduction, // Always use secure in production
    sameSite: isProduction ? "strict" : "lax", // Strict in production
    ...options,
  };

  let cookieString = `${name}=${encodeURIComponent(value)}`;

  if (defaults.expires) {
    const date = new Date();
    date.setTime(date.getTime() + defaults.expires * 24 * 60 * 60 * 1000);
    cookieString += `; expires=${date.toUTCString()}`;
  }

  if (defaults.path) {
    cookieString += `; path=${defaults.path}`;
  }

  if (defaults.domain) {
    cookieString += `; domain=${defaults.domain}`;
  }

  if (defaults.secure) {
    cookieString += "; secure";
  }

  if (defaults.sameSite) {
    cookieString += `; samesite=${defaults.sameSite}`;
  }

  document.cookie = cookieString;
}

/**
 * Delete cookie
 */
export function deleteCookie(name: string, path: string = "/"): void {
  if (typeof document === "undefined") return;

  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=${path};`;
}

/**
 * Storage helper for user preferences
 */
export const UserPreferences = {
  THEME_KEY: "kb_dojo_theme",
  AMBIENT_KEY: "kb_dojo_ambient",
  EDITOR_SETTINGS_KEY: "kb_dojo_editor_settings",

  getTheme(): string | null {
    return getCookie(this.THEME_KEY);
  },

  setTheme(theme: "light" | "dark"): void {
    setCookie(this.THEME_KEY, theme, { expires: 365 });
  },

  getAmbientMode(): boolean {
    return getCookie(this.AMBIENT_KEY) === "true";
  },

  setAmbientMode(enabled: boolean): void {
    setCookie(this.AMBIENT_KEY, String(enabled), { expires: 365 });
  },

  getEditorSettings(): Record<string, any> | null {
    const settings = getCookie(this.EDITOR_SETTINGS_KEY);
    if (!settings) return null;
    try {
      return JSON.parse(settings);
    } catch {
      return null;
    }
  },

  setEditorSettings(settings: Record<string, any>): void {
    setCookie(this.EDITOR_SETTINGS_KEY, JSON.stringify(settings), {
      expires: 365,
    });
  },
};

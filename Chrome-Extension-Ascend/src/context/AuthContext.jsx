import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { storage } from "../lib/storage";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { exchangeOAuthToken, getMe, revokeSession } from "../api/auth";
import { AUTH_EXPIRED_EVENT, setSessionToken, TOKEN_KEY } from "../api/client";

const AuthContext = createContext(null);
const LEGACY_USER_KEY = "ascend_user";
const LEGACY_TOKEN_KEY = "ascend_token";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const loginAttempt = useRef(null);
  const activeToken = useRef(null);

  useEffect(() => {
    let mounted = true;

    function invalidate(token) {
      if (!token || token !== activeToken.current) return;
      activeToken.current = null;
      setSessionToken(null);
      setToken(null);
      setUser(null);
    }

    async function initAuth() {
      try {
        await Promise.all([storage.remove(LEGACY_USER_KEY), storage.remove(LEGACY_TOKEN_KEY)]);
        const storedToken = await storage.get(TOKEN_KEY);
        if (!mounted || !storedToken) return;

        activeToken.current = storedToken;
        setSessionToken(storedToken);
        const freshUser = await getMe();
        if (mounted && storedToken === activeToken.current) {
          setToken(storedToken);
          setUser(freshUser);
        }
      } catch (err) {
        if (mounted && activeToken.current) {
          invalidate(activeToken.current);
          setAuthError("Could not verify your Ascend session. Please sign in again.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    const handleAuthExpired = ({ detail: expiredToken }) => {
      if (expiredToken !== activeToken.current) return;
      invalidate(expiredToken);
      setAuthError("Session expired. Please sign in with Google again.");
    };

    const handleChromeStorage = (changes, area) => {
      if (area === "local") invalidate(changes[TOKEN_KEY]?.oldValue);
    };
    const handleLocalStorage = (event) => {
      if (event.key === TOKEN_KEY) invalidate(event.oldValue);
    };

    const chromeStorageChanges = globalThis.chrome?.storage?.onChanged;
    chromeStorageChanges?.addListener(handleChromeStorage);
    window.addEventListener("storage", handleLocalStorage);
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    initAuth();

    return () => {
      mounted = false;
      chromeStorageChanges?.removeListener(handleChromeStorage);
      window.removeEventListener("storage", handleLocalStorage);
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    };
  }, []);

  /**
   * Reset / cancel in-flight sign-in
   */
  const cancelLogin = () => {
    loginAttempt.current = null;
    setLoading(false);
    setAuthError("");
  };

  /**
   * Google Sign-In via Supabase OAuth:
   * Uses chrome.identity.launchWebAuthFlow in Chrome Extension environment.
   */
  const googleLogin = async () => {
    if (loginAttempt.current) {
      setAuthError(
        "A sign-in request is already in progress. Please check the open Google sign-in window or click Cancel."
      );
      return;
    }

    setAuthError("");
    setLoading(true);
    const attempt = Symbol();
    loginAttempt.current = attempt;

    try {
      const isExtension =
        typeof chrome !== "undefined" &&
        chrome.identity &&
        typeof chrome.identity.launchWebAuthFlow === "function";

      if (!isSupabaseConfigured()) {
        throw new Error(
          "Supabase credentials not yet configured in .env. Please provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY."
        );
      }

      if (isExtension) {
        // 1. Get redirect URL for this Chrome Extension: https://<extension-id>.chromiumapp.org/
        const redirectUrl = chrome.identity.getRedirectURL();

        // 2. Request Google OAuth authorization URL from Supabase
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: redirectUrl,
            skipBrowserRedirect: true,
            // Do not silently reuse the last Google session after Ascend logout.
            // This lets users switch accounts from the extension sign-in flow.
            queryParams: {
              prompt: "select_account",
            },
          },
        });

        if (error) throw error;
        if (!data?.url) throw new Error("No authorization URL returned from Supabase.");

        // 3. Launch interactive web auth flow window in Chrome
        const responseUrl = await new Promise((resolve, reject) => {
          chrome.identity.launchWebAuthFlow(
            {
              url: data.url,
              interactive: true,
            },
            (callbackUrl) => {
              if (chrome.runtime.lastError) {
                const msg = chrome.runtime.lastError.message || "Sign-in was cancelled.";
                if (msg.includes("Only one web auth flow")) {
                  reject(
                    new Error(
                      "A sign-in window is already active in Chrome. Please close any open Google / Ascend popups, or reload the extension in chrome://extensions and try again."
                    )
                  );
                } else if (msg.includes("user did not approve") || msg.includes("cancelled")) {
                  reject(new Error("Sign-in was cancelled."));
                } else {
                  reject(new Error(msg));
                }
              } else if (!callbackUrl) {
                reject(new Error("Sign-in was cancelled."));
              } else {
                resolve(callbackUrl);
              }
            }
          );
        });
        if (loginAttempt.current !== attempt) return;

        // 4. Extract token or code from response URL
        const urlObj = new URL(responseUrl);
        const hashParams = new URLSearchParams(urlObj.hash.replace(/^#/, ""));
        const queryParams = urlObj.searchParams;

        // Check for error in callback
        const errorDesc =
          hashParams.get("error_description") || queryParams.get("error_description");
        if (errorDesc) {
          throw new Error(decodeURIComponent(errorDesc));
        }

        let accessToken = hashParams.get("access_token") || queryParams.get("access_token");
        const code = queryParams.get("code") || hashParams.get("code");
        let googleUser;

        // PKCE flow code exchange
        if (!accessToken && code) {
          const { data: exchangeData, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          accessToken = exchangeData?.session?.access_token;
          googleUser = exchangeData?.session?.user;
        }

        if (!accessToken) {
          throw new Error("Could not retrieve access token from Google sign-in response.");
        }

        if (!googleUser) {
          const { data: identity, error: identityError } = await supabase.auth.getUser(accessToken);
          if (identityError) throw identityError;
          googleUser = identity.user;
        }

        if (loginAttempt.current !== attempt) return;
        const { token: backendToken, user: backendUser } =
          await exchangeOAuthToken(accessToken, googleUser);
        if (loginAttempt.current !== attempt) return;

        await storage.set(TOKEN_KEY, backendToken);
        if (loginAttempt.current !== attempt) return;
        activeToken.current = backendToken;
        setSessionToken(backendToken);
        setToken(backendToken);
        setUser(backendUser);
        return backendUser;
      } else {
        throw new Error("Google sign-in is available in the Ascend Chrome extension.");
      }
    } catch (err) {
      if (loginAttempt.current !== attempt) return;
      console.error("Google sign-in error:", err);
      const message = err.response?.data?.message || err.message || "Google sign-in failed. Please try again.";
      setAuthError(message);
      throw new Error(message, { cause: err });
    } finally {
      if (loginAttempt.current === attempt) {
        loginAttempt.current = null;
        setLoading(false);
      }
    }
  };

  const logout = async () => {
    const signingOutToken = activeToken.current;
    activeToken.current = null;
    setSessionToken(null);
    setToken(null);
    setUser(null);
    setAuthError("");
    setLoading(true);

    const clearStoredSession = async () => {
      if (signingOutToken && signingOutToken === await storage.get(TOKEN_KEY)) {
        await storage.remove(TOKEN_KEY);
      }
    };
    const [ascend, provider, storageResult] = await Promise.allSettled([
      signingOutToken && revokeSession(signingOutToken),
      isSupabaseConfigured() && supabase.auth.signOut({ scope: "local" }),
      clearStoredSession(),
    ]);

    const revocationFailed = ascend.status === "rejected" && ascend.reason?.response?.status !== 401;
    const providerError = provider.status === "rejected" ? provider.reason : provider.value?.error;
    if (revocationFailed || (providerError && providerError.name !== "AuthSessionMissingError") ||
        storageResult.status === "rejected") {
      setAuthError("Could not confirm that this session was signed out everywhere.");
    }
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        authError,
        isAuthenticated: !!token && !!user,
        googleLogin,
        cancelLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

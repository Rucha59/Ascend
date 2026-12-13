import api from "./client";

/**
 * Exchanges a verified Supabase access token for an Ascend backend JWT.
 * Calls Spring Boot's /api/auth/register-oauth with Bearer token.
 */
export async function exchangeOAuthToken(supabaseAccessToken, googleUser) {
  const email = googleUser?.email;
  const metadata = googleUser?.user_metadata;
  const response = await api.post(
    "/auth/register-oauth",
    {
      email,
      name: metadata?.full_name || metadata?.name || "",
      username: metadata?.user_name || email?.split("@")[0] || "",
    },
    {
      headers: {
        Authorization: `Bearer ${supabaseAccessToken}`,
      },
    }
  );
  const { token, user } = response.data ?? {};
  if (typeof token !== "string" || !token.trim() || !user) {
    throw new Error("Ascend did not return a complete sign-in session.");
  }
  const profile = await getMe(token);
  if (user.id == null || profile?.id == null || String(user.id) !== String(profile.id)) {
    throw new Error("Ascend returned a different account for this session. Please sign in again.");
  }
  return { token, user: profile };
}

/**
 * Fetches the currently authenticated user's profile and streak information.
 */
export async function getMe(candidateToken) {
  const response = await api.get("/users/me", { candidateToken });
  return response.data;
}

export function revokeSession(candidateToken) {
  return api.post("/auth/logout", null, { candidateToken });
}

/**
 * Updates profile details (name, bio, timezone).
 */
export async function updateProfile(payload) {
  const response = await api.patch("/users/me", payload);
  return response.data;
}

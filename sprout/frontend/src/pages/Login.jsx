import AscendLogo from "../components/AscendLogo";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { googleLogin, logoutError } = useAuth();
  const [error, setError] = useState("");

  const signInWithGoogle = async () => {
    try {
      await googleLogin();
    } catch (err) {
      console.error("Google login failed:", err);
      setError("Google sign-in failed. Please try again.");
    }
  };
  return (
      <div
          className="min-h-screen flex items-center justify-center px-6 py-12"
          style={{ background: "var(--bg)" }}
      >
        <div className="w-full max-w-md">

          {/* Logo */}
          <div className="flex justify-center mb-8">
            <Link to="/" className="flex items-center gap-2.5">
              <AscendLogo className="w-10 h-10" themed />

              <span
                  className="font-display text-xl font-black tracking-widest"
                  style={{ color: "var(--text)" }}
              >
              ASCEND
            </span>
            </Link>
          </div>

          {/* Main card */}
          <div
              className="rounded-[28px] p-7 sm:p-9"
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                boxShadow: "0 20px 60px rgba(28, 23, 20, 0.08)",
              }}
          >
            <div className="mb-7">
              <p
                  className="text-xs font-semibold tracking-widest uppercase mb-3"
                  style={{ color: "var(--accent)" }}
              >
                Welcome back
              </p>

              <h1
                  className="font-display font-black text-3xl sm:text-4xl"
                  style={{ color: "var(--text)" }}
              >
                Keep your momentum going.
              </h1>

              <p
                  className="text-sm mt-3 leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
              >
                Log in to continue your challenge, habits, projects and daily
                progress.
              </p>
            </div>

            {(error || logoutError) && (
                <div
                    className="text-sm mb-5 px-4 py-3 rounded-xl"
                    style={{
                      background: "var(--danger-soft)",
                      color: "var(--red)",
                      border: "1px solid var(--red)",
                    }}
                >
                  {error || logoutError}
                </div>
            )}

            <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5"
                style={{
                  background: "var(--surface-2)",
                  color: "var(--text)",
                  border: "1px solid var(--border)",
                }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path
                    fill="#4285F4"
                    d="M21.35 12.27c0-.78-.07-1.53-.23-2.27H12v4.3h5.22a4.47 4.47 0 0 1-1.94 2.93v2.43h3.14c1.84-1.69 2.93-4.18 2.93-7.39Z"
                />
                <path
                    fill="#34A853"
                    d="M12 21.5c2.63 0 4.84-.87 6.45-2.34l-3.14-2.43c-.87.58-1.98.92-3.31.92-2.55 0-4.71-1.72-5.49-4.04H3.26v2.5A9.74 9.74 0 0 0 12 21.5Z"
                />
                <path
                    fill="#FBBC05"
                    d="M6.51 13.61a5.84 5.84 0 0 1 0-3.72V7.39H3.26a9.5 9.5 0 0 0 0 8.72l3.25-2.5Z"
                />
                <path
                    fill="#EA4335"
                    d="M12 5.85c1.43 0 2.72.49 3.74 1.45l2.8-2.8C16.83 2.96 14.62 2.5 12 2.5a9.74 9.74 0 0 0-8.74 5l3.25 2.5C7.29 7.57 9.45 5.85 12 5.85Z"
                />
              </svg>

              Continue with Google
            </button>

          </div>

          {/* Back to homepage */}
          <div className="text-center mt-5">
            <Link
                to="/"
                className="text-xs transition-colors hover:underline"
                style={{ color: "var(--text-muted)" }}
            >
              ← Back to Ascend
            </Link>
          </div>
        </div>
      </div>
  );
}

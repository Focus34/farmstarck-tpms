"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const ERROR_MESSAGES: Record<string, string> = {
  deactivated: "Your account has been deactivated. Contact your Super Admin (CEO) if you believe this is a mistake.",
  no_profile: "We couldn't find your profile. Ask your Super Admin to add you first.",
  auth_failed: "That sign-in link didn't work. Request a new one below.",
};

function LoginForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const errCode = searchParams.get("error");
    if (errCode) {
      setError(ERROR_MESSAGES[errCode] || "Something went wrong. Please try again.");
    }
  }, [searchParams]);

  async function handleSendLink() {
    setError(null);
    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setLoading(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }
    setSent(true);
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#F9FAFB",
        fontFamily: "'Segoe UI', Arial, sans-serif",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 28, marginBottom: 4 }}>🌱</div>
          <div style={{ fontWeight: 800, fontSize: 20, color: "#0F4F2F" }}>Farmstarck TPMS</div>
          <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 2 }}>
            Team Performance & Reporting System
          </div>
        </div>

        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E5E7EB",
            borderRadius: 12,
            padding: 24,
          }}
        >
          {sent ? (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>📬</div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, color: "#0F4F2F" }}>
                Check your email
              </div>
              <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.6 }}>
                We sent a sign-in link to <strong>{email}</strong>. Click it to log in —
                no password needed.
              </div>
              <button
                onClick={() => setSent(false)}
                style={{
                  marginTop: 16,
                  fontSize: 12,
                  color: "#1A7A4A",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  textDecoration: "underline",
                }}
              >
                Use a different email
              </button>
            </div>
          ) : (
            <>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#374151",
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Your email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendLink()}
                placeholder="you@farmstarck.com"
                style={{
                  width: "100%",
                  border: "1px solid #E5E7EB",
                  borderRadius: 8,
                  padding: "10px 12px",
                  fontSize: 14,
                  marginBottom: 12,
                  boxSizing: "border-box",
                }}
              />
              {error && (
                <div
                  style={{
                    marginBottom: 12,
                    padding: "8px 12px",
                    background: "#FEE2E2",
                    color: "#B91C1C",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                >
                  {error}
                </div>
              )}
              <button
                onClick={handleSendLink}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "11px 0",
                  borderRadius: 8,
                  border: "none",
                  background: loading
                    ? "#E5E7EB"
                    : "linear-gradient(135deg, #1A7A4A, #0F4F2F)",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: loading ? "default" : "pointer",
                }}
              >
                {loading ? "Sending…" : "Send sign-in link"}
              </button>
            </>
          )}
        </div>

        <div style={{ textAlign: "center", fontSize: 11, color: "#9CA3AF", marginTop: 16 }}>
          Your email must already be added by a Super Admin (CEO) before you can sign in.
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

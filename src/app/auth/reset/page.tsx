"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";

function ResetPageInner() {
  const search = useSearchParams();
  const router = useRouter();
  const token = search.get("token") ?? "";

  const [status, setStatus] = useState<"checking" | "valid" | "invalid" | "done">(
    "checking",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus("invalid");
      return;
    }
    (async () => {
      const res = await fetch(`/api/auth/reset?token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (data.valid) {
        setEmail(data.email);
        setStatus("valid");
      } else {
        setStatus("invalid");
      }
    })();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    const res = await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to set password.");
      setSubmitting(false);
      return;
    }
    // Sign in so the coach lands straight on the dashboard.
    const signInRes = await signIn("credentials", {
      redirect: false,
      email,
      password,
    });
    setSubmitting(false);
    if (signInRes?.ok) {
      router.push("/dashboard");
    } else {
      setStatus("done");
    }
  };

  if (status === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400">
        Checking link...
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-xl font-bold text-red-700 mb-2">Link invalid or expired</h1>
          <p className="text-sm text-gray-600 mb-4">
            This reset link is no longer valid. Ask your admin to generate a new one,
            or try the sign-in page.
          </p>
          <Link
            href="/login"
            className="inline-block text-sm bg-green-700 text-white px-4 py-2 rounded-lg hover:bg-green-600"
          >
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  if (status === "done") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-green-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-xl font-bold text-green-700 mb-2">Password set</h1>
          <p className="text-sm text-gray-600 mb-4">
            Your password for <span className="font-semibold">{email}</span> is set. You can
            now sign in.
          </p>
          <Link
            href="/login"
            className="inline-block text-sm bg-green-700 text-white px-4 py-2 rounded-lg hover:bg-green-600"
          >
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="max-w-md w-full bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4"
      >
        <div>
          <h1 className="text-xl font-bold text-gray-900">Set a new password</h1>
          <p className="text-sm text-gray-500 mt-1">
            For <span className="font-semibold">{email}</span>
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            New password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none"
            placeholder="At least 8 characters"
            autoFocus
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Confirm password
          </label>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none"
            required
          />
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-green-700 text-white font-medium py-2 rounded-lg hover:bg-green-600 disabled:opacity-50"
        >
          {submitting ? "Setting..." : "Set password"}
        </button>
      </form>
    </div>
  );
}

export default function ResetPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-400">
          Loading...
        </div>
      }
    >
      <ResetPageInner />
    </Suspense>
  );
}

"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";

interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  teams: { id: string; name: string; role: string }[];
}

interface AdminGame {
  id: string;
  opponent: string;
  date: string;
  isLocked: boolean;
  inningCount: number;
}

interface AdminTeam {
  id: string;
  name: string;
  createdAt: string;
  playerCount: number;
  members: { userId: string; name: string | null; email: string; role: string }[];
  games: AdminGame[];
}

interface AdminData {
  users: AdminUser[];
  teams: AdminTeam[];
  stats: {
    totalUsers: number;
    totalTeams: number;
    totalGames: number;
    lockedGames: number;
  };
}

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [resetLink, setResetLink] = useState<{ email: string; url: string } | null>(null);
  const [resetting, setResetting] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchData = useCallback(async () => {
    const res = await fetch("/api/admin/overview");
    if (res.ok) {
      setData(await res.json());
    } else if (res.status === 403) {
      setError("This view is only available to admins.");
    } else {
      setError("Failed to load admin data.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    if (status === "authenticated") {
      const isAdmin =
        (session?.user as { isAdmin?: boolean } | undefined)?.isAdmin === true;
      if (!isAdmin) {
        setError("This view is only available to admins.");
        setLoading(false);
        return;
      }
      fetchData();
    }
  }, [status, router, fetchData, session]);

  const currentEmail = session?.user?.email?.toLowerCase();

  const handleReset = async (email: string) => {
    setResetting(email);
    setCopied(false);
    const res = await fetch("/api/admin/reset-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (res.ok) {
      const data = await res.json();
      setResetLink({ email, url: data.url });
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Failed to create reset link");
    }
    setResetting(null);
  };

  const copyLink = async () => {
    if (!resetLink) return;
    try {
      await navigator.clipboard.writeText(resetLink.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400">Loading...</div>;
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="inline-block bg-red-50 border border-red-200 rounded-lg px-6 py-4 text-red-700">
          {error}
        </div>
        <div className="mt-4">
          <Link href="/dashboard" className="text-sm text-green-700 hover:underline">
            &larr; Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin View</h1>
          <p className="text-sm text-gray-500">
            All users, teams, and games on Easy Game Manager
          </p>
        </div>
        <Link href="/dashboard" className="text-sm text-green-700 hover:underline">
          &larr; Back to Dashboard
        </Link>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <StatCard label="Users" value={data.stats.totalUsers} color="bg-blue-50 text-blue-800 border-blue-200" />
        <StatCard label="Teams" value={data.stats.totalTeams} color="bg-green-50 text-green-800 border-green-200" />
        <StatCard label="Games" value={data.stats.totalGames} color="bg-purple-50 text-purple-800 border-purple-200" />
        <StatCard label="Locked Games" value={data.stats.lockedGames} color="bg-amber-50 text-amber-800 border-amber-200" />
      </div>

      {/* Users */}
      <section className="mb-10">
        <h2 className="text-lg font-bold text-gray-900 mb-3">
          Users ({data.users.length})
        </h2>
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500 uppercase">Name</th>
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500 uppercase">Email</th>
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500 uppercase">Signed Up</th>
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500 uppercase">Teams</th>
                <th className="text-right px-4 py-2 text-xs font-semibold text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-2 font-medium text-gray-900">
                    {u.name || <span className="text-gray-400 italic">no name</span>}
                    {u.email.toLowerCase() === currentEmail && (
                      <span className="ml-2 text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded font-bold uppercase">
                        You
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-gray-600">{u.email}</td>
                  <td className="px-4 py-2 text-gray-500 text-xs">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2">
                    {u.teams.length === 0 ? (
                      <span className="text-gray-400 italic text-xs">none</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {u.teams.map((t) => (
                          <span
                            key={t.id}
                            className="text-xs bg-blue-50 border border-blue-200 text-blue-700 rounded px-2 py-0.5"
                            title={t.role}
                          >
                            {t.name}{" "}
                            <span className="text-blue-400">({t.role.replace("_", " ")})</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      onClick={() => handleReset(u.email)}
                      disabled={resetting === u.email}
                      className="text-xs bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-200 px-2 py-1 rounded disabled:opacity-50"
                      title="Generate a one-time reset link"
                    >
                      {resetting === u.email ? "Creating..." : "Reset password"}
                    </button>
                  </td>
                </tr>
              ))}
              {data.users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-400 italic">
                    No users yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Teams + Games */}
      <section>
        <h2 className="text-lg font-bold text-gray-900 mb-3">
          Teams ({data.teams.length})
        </h2>
        <div className="space-y-3">
          {data.teams.map((t) => {
            const open = expandedTeam === t.id;
            return (
              <div key={t.id} className="bg-white rounded-lg border border-gray-200 shadow-sm">
                <button
                  onClick={() => setExpandedTeam(open ? null : t.id)}
                  className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors text-left"
                >
                  <div>
                    <div className="font-semibold text-gray-900">{t.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {t.playerCount} player{t.playerCount === 1 ? "" : "s"} &middot;{" "}
                      {t.members.length} coach{t.members.length === 1 ? "" : "es"} &middot;{" "}
                      {t.games.length} game{t.games.length === 1 ? "" : "s"} &middot; created{" "}
                      {new Date(t.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span className="text-gray-400 text-xl leading-none select-none">
                    {open ? "–" : "+"}
                  </span>
                </button>

                {open && (
                  <div className="border-t border-gray-100 px-4 py-3 space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-gray-500 uppercase mb-1">Coaches</div>
                      <div className="flex flex-wrap gap-2">
                        {t.members.map((m) => (
                          <div
                            key={m.userId}
                            className="text-xs bg-gray-50 border border-gray-200 rounded px-2 py-1"
                          >
                            <span className="font-medium text-gray-800">
                              {m.name || m.email.split("@")[0]}
                            </span>
                            <span className="text-gray-400 ml-1">({m.role.replace("_", " ")})</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-gray-500 uppercase mb-1">
                        Games
                      </div>
                      {t.games.length === 0 ? (
                        <p className="text-xs text-gray-400 italic">No games yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {t.games.map((g) => (
                            <Link
                              key={g.id}
                              href={`/team/${t.id}/games/${g.id}`}
                              className={`block border rounded-lg px-3 py-2 text-sm hover:shadow-md transition-shadow ${
                                g.isLocked
                                  ? "bg-green-50 border-green-200 hover:bg-green-100"
                                  : "bg-blue-50 border-blue-200 hover:bg-blue-100"
                              }`}
                              title="Open game plan"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-medium text-gray-900">vs {g.opponent}</span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                    g.isLocked
                                      ? "bg-green-200 text-green-800"
                                      : "bg-blue-200 text-blue-800"
                                  }`}
                                >
                                  {g.isLocked ? "Locked" : "Draft"}
                                </span>
                              </div>
                              <div className="text-xs text-gray-500 mt-0.5">
                                {new Date(g.date).toLocaleDateString()} &middot;{" "}
                                {g.inningCount} inning row{g.inningCount === 1 ? "" : "s"}
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {data.teams.length === 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-gray-400 italic">
              No teams yet.
            </div>
          )}
        </div>
      </section>

      {/* Reset link modal */}
      {resetLink && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Reset link for {resetLink.email}</h3>
            <p className="text-sm text-gray-500 mb-4">
              Send this link by text or email. It&apos;s single-use and expires in 24 hours.
              Don&apos;t share it in a public channel.
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 break-all text-xs font-mono text-gray-700">
              {resetLink.url}
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setResetLink(null)}
                className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                onClick={copyLink}
                className={`px-4 py-2 text-sm rounded-lg font-medium text-white ${
                  copied ? "bg-green-600" : "bg-amber-600 hover:bg-amber-500"
                }`}
              >
                {copied ? "Copied!" : "Copy link"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={`border rounded-lg px-4 py-3 ${color}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs uppercase font-semibold tracking-wide opacity-80">{label}</div>
    </div>
  );
}

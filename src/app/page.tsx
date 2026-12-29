"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";

export default function Home() {
  const { status } = useSession();
  const router = useRouter();

  // Signed-in coaches skip the marketing page and go straight to work.
  useEffect(() => {
    if (status === "authenticated") router.replace("/dashboard");
  }, [status, router]);

  if (status === "loading" || status === "authenticated") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-400">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Nav */}
      <header className="border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BaseballMark />
            <span className="text-lg font-bold tracking-tight">Easy Game Manager</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="text-sm px-3 py-1.5 text-gray-600 hover:text-gray-900"
            >
              Sign in
            </Link>
            <Link
              href="/login"
              className="text-sm px-4 py-1.5 bg-green-700 hover:bg-green-600 text-white rounded-lg font-medium"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 pt-16 pb-20 md:pt-24 md:pb-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 bg-green-50 text-green-800 text-xs font-semibold px-3 py-1 rounded-full mb-5">
              <span className="w-1.5 h-1.5 bg-green-600 rounded-full"></span>
              Built for volunteer coaches and team parents
            </div>
            <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-tight">
              Every kid plays.
              <br />
              <span className="text-green-700">Every coach gets their time back.</span>
            </h1>
            <p className="text-lg md:text-xl text-gray-600 mt-6 leading-relaxed">
              Easy Game Manager plans lineups, rotates positions, and tracks who&apos;s played where —
              so you can spend less time at the kitchen table with a spreadsheet and more time doing
              what matters: being a coach to the kids.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <Link
                href="/login"
                className="text-base px-6 py-3 bg-green-700 hover:bg-green-600 text-white rounded-lg font-semibold shadow-sm"
              >
                Start free
              </Link>
              <a
                href="#how-it-works"
                className="text-base px-6 py-3 bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 rounded-lg font-semibold"
              >
                See how it works
              </a>
            </div>
            <p className="text-xs text-gray-400 mt-4">No credit card. Baseball today — more sports coming soon.</p>
          </div>
        </div>

        {/* Soft background */}
        <div className="absolute inset-y-0 right-0 -z-10 w-1/2 bg-gradient-to-br from-green-50 to-amber-50 hidden md:block"></div>
      </section>

      {/* Value props */}
      <section className="bg-gray-50 border-y border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-16 md:py-20 grid md:grid-cols-3 gap-8">
          <ValueProp
            title="Fair play, automatically"
            body="Our lineup engine makes sure every kid gets infield time, nobody sits two innings in a row, and no one plays a position they aren't ready for. The algorithm does the fairness math so you don't have to."
            swatch="bg-green-600"
          />
          <ValueProp
            title="Plan a game in minutes"
            body="Add your roster, pick an opponent, and get a full game plan with positions, batting order, and bench rotation. Hold a position, swap a player, print the sheet, and go."
            swatch="bg-amber-500"
          />
          <ValueProp
            title="Coach, don't wrestle with a spreadsheet"
            body="Say what you want in plain English — 'Sit Kailer innings 1 and 6, cycle him through RF, LF, 2B' — and get a revised lineup you can approve with one tap."
            swatch="bg-sky-500"
          />
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 py-16 md:py-24">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold">How it works</h2>
          <p className="text-gray-600 mt-3">Three steps from first roster to first pitch.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          <Step
            num="1"
            title="Add your roster"
            body="Enter each player's name and their skill level at every position. A simple 0–10 rating is all it takes — zero means they don't play there."
          />
          <Step
            num="2"
            title="Create a game"
            body="Pick an opponent and the date. Easy Game Manager generates a position plan that honors your league's rules and spreads playing time fairly."
          />
          <Step
            num="3"
            title="Adjust and go"
            body="Hold a position, swap a player, or ask the AI for changes. Print the sheet or pull it up on your phone at the field."
          />
        </div>
      </section>

      {/* Sports coming soon */}
      <section className="bg-gradient-to-b from-white to-green-50/50 border-t border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-16 md:py-20">
          <div className="text-center mb-10">
            <h2 className="text-3xl md:text-4xl font-bold">Baseball today. All the sports your kid plays, soon.</h2>
            <p className="text-gray-600 mt-3 max-w-2xl mx-auto">
              We&apos;re building game-day tools for every popular youth sport — because every team has a volunteer
              coach somewhere trying to do a position chart at 10pm on a Tuesday.
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <SportTile name="Baseball" status="available" />
            <SportTile name="Softball" status="soon" />
            <SportTile name="Soccer" status="soon" />
            <SportTile name="Basketball" status="soon" />
            <SportTile name="Flag Football" status="soon" />
            <SportTile name="Hockey" status="soon" />
            <SportTile name="Lacrosse" status="soon" />
            <SportTile name="Volleyball" status="soon" />
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-green-800 text-white">
        <div className="max-w-6xl mx-auto px-4 py-16 md:py-20 text-center">
          <h2 className="text-3xl md:text-4xl font-bold">Ready for a stress-free season?</h2>
          <p className="text-green-100 mt-3 max-w-xl mx-auto">
            Set up your team in a few minutes. Every kid gets their chance to play — and you get your evenings back.
          </p>
          <Link
            href="/login"
            className="inline-block mt-7 bg-white text-green-800 hover:bg-green-50 font-semibold px-7 py-3 rounded-lg shadow-sm"
          >
            Start free
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-100 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col md:flex-row items-center justify-between gap-3 text-sm text-gray-500">
          <div className="flex items-center gap-2">
            <BaseballMark small />
            <span>Easy Game Manager</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-gray-900">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function BaseballMark({ small = false }: { small?: boolean }) {
  const size = small ? 18 : 24;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="white" stroke="#1f2937" strokeWidth="1" />
      <path d="M4 9 Q 8 12 4 15" fill="none" stroke="#dc2626" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M20 9 Q 16 12 20 15" fill="none" stroke="#dc2626" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ValueProp({
  title,
  body,
  swatch,
}: {
  title: string;
  body: string;
  swatch: string;
}) {
  return (
    <div>
      <div className={`w-10 h-10 ${swatch} rounded-lg mb-4`}></div>
      <h3 className="text-lg font-bold mb-2">{title}</h3>
      <p className="text-gray-600 leading-relaxed">{body}</p>
    </div>
  );
}

function Step({ num, title, body }: { num: string; title: string; body: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-8 h-8 rounded-full bg-green-700 text-white font-bold flex items-center justify-center text-sm">
          {num}
        </div>
        <h3 className="font-bold">{title}</h3>
      </div>
      <p className="text-gray-600 text-sm leading-relaxed">{body}</p>
    </div>
  );
}

function SportTile({ name, status }: { name: string; status: "available" | "soon" }) {
  const available = status === "available";
  return (
    <div
      className={`rounded-xl border p-4 text-center ${
        available
          ? "bg-white border-green-200 shadow-sm"
          : "bg-gray-50 border-gray-200"
      }`}
    >
      <div className={`text-base font-semibold ${available ? "text-gray-900" : "text-gray-500"}`}>
        {name}
      </div>
      <div
        className={`text-xs mt-1 font-medium ${
          available ? "text-green-700" : "text-gray-400"
        }`}
      >
        {available ? "Available now" : "Coming soon"}
      </div>
    </div>
  );
}

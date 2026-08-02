import Link from "next/link";
import { Card } from "@/components/ui";

// Landing chooser — replaces the Week 2 host/participant toggle now
// that host and participant are two real routes (each backed by a
// real socket connection) instead of two views over one local store.
export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-16 gap-10">
      <div className="text-center max-w-md">
        <p className="text-xs uppercase tracking-[0.3em] text-ink-fg-muted mb-3">Real-time audience polling</p>
        <h1 className="font-display text-4xl font-semibold mb-3">
          Pulse<span className="text-signal">Live</span>
        </h1>
        <p className="text-sm text-ink-fg-muted">
          Ask a room something. Watch the answer arrive, live, from everyone at once.
        </p>
      </div>

      <div className="grid gap-4 w-full max-w-md sm:grid-cols-2">
        <Link href="/host" className="block">
          <Card className="p-6 h-full hover:border-signal/60 transition-colors">
            <p className="font-display text-base font-semibold mb-1">Host a session</p>
            <p className="text-sm text-ink-fg-muted">Build a poll queue and run it live.</p>
          </Card>
        </Link>
        <Link href="/join" className="block">
          <Card className="p-6 h-full hover:border-live/60 transition-colors">
            <p className="font-display text-base font-semibold mb-1">Join a session</p>
            <p className="text-sm text-ink-fg-muted">Enter a code from the host&apos;s screen.</p>
          </Card>
        </Link>
      </div>
    </main>
  );
}

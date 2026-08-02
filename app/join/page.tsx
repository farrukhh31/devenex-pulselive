"use client";

import { useRouter } from "next/navigation";
import { JoinSession } from "@/components/JoinSession";

// Landing join flow: just collects a code, then hands off to
// /session/[code] — the actual session:join call happens there, so
// that route works the same whether someone lands on it from here or
// from a shared link.
export default function JoinLandingPage() {
  const router = useRouter();

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <JoinSession onJoin={(joinCode) => router.push(`/session/${joinCode}`)} />
    </main>
  );
}

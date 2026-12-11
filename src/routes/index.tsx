import { createFileRoute } from "@tanstack/react-router";
import { Deck } from "@/components/deck";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main
      className="mx-auto flex w-full max-w-[1600px] flex-col px-3 py-3 sm:px-6 sm:py-4"
      suppressHydrationWarning
    >
      <Deck />
    </main>
  );
}


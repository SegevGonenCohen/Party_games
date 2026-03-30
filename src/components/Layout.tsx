import type { ReactNode } from "react";
import { PARTY_NAME } from "../../config";

interface LayoutProps {
  children: ReactNode;
  maxWidth?: string;
}

export default function Layout({ children, maxWidth = "max-w-md" }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="px-4 py-4 text-center border-b border-white/10 bg-black/20">
        <h1 className="text-lg sm:text-xl font-bold leading-tight">
          {PARTY_NAME}
        </h1>
      </header>

      {/* Main content */}
      <main className={`flex-1 w-full ${maxWidth} mx-auto px-4 py-6`} role="main">
        {children}
      </main>

      {/* Footer */}
      <footer className="px-4 py-3 text-center text-xs text-slate-400/60 border-t border-white/5">
        Party Game &middot; Guess the fact!
      </footer>
    </div>
  );
}

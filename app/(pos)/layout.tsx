import Link from "next/link";
import { Nav } from "./nav";

export default function PosLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          BNA <span className="text-emerald-400">Terminal</span>
        </Link>
        <Nav />
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}

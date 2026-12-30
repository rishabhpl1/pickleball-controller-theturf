"use client";
import { useRemote } from "./remote-provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  CircleDot,
  ClipboardList,
  Radio,
  Settings2,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/", label: "Controller", icon: Radio },
  { href: "/connect", label: "Connect", icon: CircleDot },
  { href: "/setup", label: "Match setup", icon: ClipboardList },
  { href: "/settings", label: "Settings", icon: Settings2 },
];
export function AppShell({ children }: { children: React.ReactNode }) {
  const remote = useRemote();
  const pathname = usePathname();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link
          href="/"
          className="brand"
          aria-label="Pickleball Score Remote home"
        >
          <span className="brand-symbol">
            <Activity />
          </span>
          <span>
            pickleball<span className="brand-sub">SCORE REMOTE</span>
          </span>
        </Link>
        <div className="sidebar-caption">MATCH WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn("nav-link", pathname === href && "active")}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon />
              <span>{label}</span>
              {pathname === href && <span className="nav-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-card">
            <span className="eyebrow">YOUR COURT. YOUR CALL.</span>
            <p>
              Focus on the game.
              <br />
              We’ll keep the score.
            </p>
            <Link href="/connect">
              Device connection <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="version">
            <span className="status-dot" /> Phase 06{" "}
            <span>Livestream controls</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span className="topbar-title">
            Match workspace{" "}
            <span>
              /{" "}
              {navigation.find((item) => item.href === pathname)?.label ??
                "Page"}
            </span>
          </span>
          <span className="connection">
            <WifiOff size={14} />
            <span>
              {remote.id ? `Firebase: ${remote.state}` : "Local mode"}
            </span>
            <b>{remote.id ? "REMOTE" : "LOCAL"}</b>
          </span>
        </header>
        <main id="main-content">{children}</main>
        <footer className="desktop-footer">
          <span>Pickleball Score Remote</span>
          <span>Made for the sidelines.</span>
        </footer>
      </div>
    </div>
  );
}

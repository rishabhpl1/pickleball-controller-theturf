import { DeviceSupport } from "@/components/device-support";
import { RemoteProvider } from "@/components/remote-provider";
import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/app-shell";
import { MockProvider } from "@/components/mock-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pickleball Score Remote",
  description:
    "A mobile-first courtside scoreboard controller. Live match control.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#101315",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body>
        <DeviceSupport />
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <RemoteProvider>
          <MockProvider>
            <AppShell>{children}</AppShell>
          </MockProvider>
        </RemoteProvider>
      </body>
    </html>
  );
}

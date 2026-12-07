import type { Metadata, Viewport } from "next";
import "./globals.css";
import { THEME_SCRIPT } from "@/lib/theme";
import ThemeClock from "@/components/ThemeClock";
import { INSTALL_SCRIPT } from "@/components/InstallRow";

export const metadata: Metadata = {
  title: "House Cleaning",
  description: "Whose turn is it to clean?",
  // Makes it open full screen (no Safari bars) when added to the iPhone Home Screen
  appleWebApp: {
    capable: true,
    title: "Cleaning",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // use the full iPhone screen; the page pads around the notch and home bar
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme / data-time are set by the script below before the page paints
    <html lang="en" data-theme="light" data-time="morning" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
      </head>
      <body>
        <ThemeClock />
        {children}
      </body>
    </html>
  );
}

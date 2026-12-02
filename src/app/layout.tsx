import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "COACHGUIDE CENTRAL | Super Admin Console",
    template: "%s | COACHGUIDE CENTRAL",
  },
  description:
    "Railway coach guidance, platform onboarding, and passenger LED display management system.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-background text-foreground flex flex-col">
        {children}
      </body>
    </html>
  );
}

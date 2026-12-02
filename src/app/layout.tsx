import type { Metadata } from "next";
import { AuthProvider } from "@/hooks/use-auth";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "COACHGUIDE CENTRAL | Railway Coach Guidance",
    template: "%s | COACHGUIDE CENTRAL",
  },
  description:
    "Railway coach guidance, division & station onboarding, and passenger LED display management system.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-background text-foreground flex flex-col">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

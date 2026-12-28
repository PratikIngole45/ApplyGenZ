import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "ApplyGenZ — Resume-First AI Job Discovery & Application Automation",
  description:
    "Upload your resume, eliminate irrelevant jobs with two-stage AI relevance filtering, and automate authorized applications.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

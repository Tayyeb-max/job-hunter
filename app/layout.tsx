import type { Metadata } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Job Hunter — personal job-hunting assistant",
  description:
    "Upload your CV, match jobs from free RSS feeds, scrape contact emails, and send approved application emails.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs text-slate-400">
          Job Hunter — nothing is ever emailed without your approval.
        </footer>
      </body>
    </html>
  );
}

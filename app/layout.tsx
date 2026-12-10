import type { Metadata } from "next";
import Shell from "@/components/Shell";
import { currentUser } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "Job Hunter",
  description: "Find remote jobs, write a personal email for each one, and send them at a steady pace.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body>{user ? <Shell name={user.name}>{children}</Shell> : children}</body>
    </html>
  );
}

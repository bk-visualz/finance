import type { Metadata } from "next";
import "./globals.css";
import { FinanceProvider } from "@/lib/store";
import { AppShell } from "@/components/shell";

export const metadata: Metadata = {
  title: "Finance",
  description: "Personal budget and net worth tracker",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <FinanceProvider>
          <AppShell>{children}</AppShell>
        </FinanceProvider>
      </body>
    </html>
  );
}

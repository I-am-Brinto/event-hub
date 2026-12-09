import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/ToastProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "EventHub — Curated Event Discovery & Management",
    template: "%s | EventHub",
  },
  description:
    "Discover curated live experiences, reserve tickets seamlessly, and manage high-performing events from a unified workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="light">
      <body
        className={`${plusJakartaSans.variable} min-h-screen bg-[#F8F8F6] font-sans text-[#1A1D26] antialiased selection:bg-[#FFF2EA] selection:text-[#F26B27]`}
      >
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

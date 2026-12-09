import React from "react";
import Link from "next/link";
import { Info, Sparkles } from "lucide-react";

const FOOTER_COLUMNS = [
  {
    heading: "Discover",
    links: [
      { label: "Explore Events", href: "/events" },
      { label: "Music & Festivals", href: "/events?category=music" },
      { label: "Tech & AI Summits", href: "/events?category=tech" },
      { label: "Food & Culinary", href: "/events?category=food-culinary" },
    ],
  },
  {
    heading: "Organizers",
    links: [
      { label: "Host an Event", href: "/signup?role=organizer" },
      { label: "Organizer Studio", href: "/organizer" },
      { label: "Ticket Analytics", href: "/organizer?tab=events" },
      { label: "How It Works", href: "/#how-it-works" },
    ],
  },
  {
    heading: "Platform",
    links: [
      { label: "Attendee Dashboard", href: "/dashboard" },
      { label: "Admin Console", href: "/admin" },
      { label: "Sign In", href: "/login" },
      { label: "Create Account", href: "/signup" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-[#EFEFEA] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F26B27] text-white shadow-[0_4px_12px_rgba(242,107,39,0.22)]">
                <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="text-lg font-extrabold tracking-tight text-[#1A1D26]">
                EventHub
              </span>
            </Link>
            <p className="mt-3.5 max-w-sm text-sm leading-relaxed text-[#78716C]">
              A curated platform for discovering standout live experiences, booking instant passes,
              and tracking real-time event performance.
            </p>

            <div className="mt-5 inline-flex items-start gap-2.5 rounded-xl border border-[#EFEFEA] bg-[#F8F8F6] px-3.5 py-2.5 text-xs leading-relaxed text-[#78716C]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F26B27]" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-[#1A1D26]">Simulated Checkout:</strong>{" "}
                All ticket reservations on EventHub use simulated payments for demonstration — no real
                cards are charged.
              </span>
            </div>
          </div>

          {/* Link Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading}>
                <h3 className="text-xs font-bold tracking-wider text-[#1A1D26] uppercase">
                  {col.heading}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-sm text-[#78716C] transition-colors hover:text-[#F26B27]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#EFEFEA] pt-6 text-xs text-[#78716C] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} EventHub. Curated demo events & organizer workspace.</p>
          <p>Sample metrics and demo community testimonials shown for preview purposes.</p>
        </div>
      </div>
    </footer>
  );
}

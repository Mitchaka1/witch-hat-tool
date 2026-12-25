"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CircleHelp, Feather, Swords } from "lucide-react";
import OnboardingOverlay from "./OnboardingOverlay";
import css from "./Navigation.module.css";

const routes = [
  { path: "/", label: "Library", icon: BookOpen },
  { path: "/draw", label: "Workshop", icon: Feather },
  { path: "/prepare", label: "Arena", icon: Swords },
];

export default function OnboardingProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  if (path === "/arena") return children;
  return (
    <>
      <header className={css.header}>
        <div className={css.bar}>
          <Link className={css.brand} href="/" aria-label="Spell Forge home">
            <Image src="/forge.svg" alt="" width={46} height={46} />
            <span>Spell Forge</span>
          </Link>
          <nav aria-label="Main navigation">
            {routes.map(({ path: href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
                <Icon size={19} aria-hidden />{label}
              </Link>
            ))}
          </nav>
          <button type="button" onClick={() => setIsOpen(true)} aria-label="Guide">
            <CircleHelp size={18} aria-hidden /><span>Guide</span>
          </button>
        </div>
      </header>
      {children}
      {isOpen && <OnboardingOverlay onClose={() => setIsOpen(false)} />}
    </>
  );
}

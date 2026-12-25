import type { ReactNode } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jet = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jet" });
export const metadata = { title: "A Dark Web" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${jet.variable}`}><body className="font-sans">{children}</body></html>;
}

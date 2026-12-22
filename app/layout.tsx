import type { Metadata, Viewport } from "next";
import "@fontsource-variable/nunito-sans";
import "./style.css";

export const metadata: Metadata = {
  title: "Knight Club",
  description: "A private chess club for quick games with friends.",
  robots: { index: false, follow: false },
  icons: { icon: "/knight.svg", apple: "/icon-180.png" },
  appleWebApp: { capable: true, title: "Knight Club", statusBarStyle: "black" },
};
export const viewport: Viewport = { themeColor: "#20211f", viewportFit: "cover" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

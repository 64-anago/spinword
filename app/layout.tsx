import type { Metadata, Viewport } from "next";
import PwaRegister from "./pwa-register";
import ViewportLayout from "./viewport-layout";
import "./globals.css";
import "./themes.css";
import "./display.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/icon-180.png" },
  title: "Spin Word | My vocabulary",
  description: "英単語をまとめて、意味ごとに学ぶ単語帳",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var d=JSON.parse(localStorage.getItem("spin-word:display:v1")||"null");document.documentElement.dataset.appearance=["light","dark","system"].includes(d?.appearance)?d.appearance:"system";document.documentElement.dataset.textSize=["normal","large","extra"].includes(d?.textSize)?d.textSize:"normal"}catch(e){}` }} /></head>
      <body><ViewportLayout /><PwaRegister />{children}</body>
    </html>
  );
}

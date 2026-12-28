import { Layout } from "@/src/lib/app/ui/Layout";
import localFont from "next/font/local";
import classNames from "classnames";
import { ReactNode } from "react";
import { polyfill } from "interweave-ssr";
import { Metadata, Viewport } from "next";
import Script from "next/script";
import { FaroInit } from "@/src/lib/shared/ui/FaroInit";
import { FaroRouteTracker } from "@/src/lib/shared/ui/FaroRouteTracker";
import { GeoInit } from "@/src/lib/shared/ui/GeoInit";
import { AdultConsentSync } from "@/src/lib/shared/ui/AdultConsent";
import "@/src/lib/app/styles/reset.scss";
import "@/src/lib/app/styles/root.scss";
import { QueryProvider } from "@/src/lib/app/providers/QueryProvider";
import { MoonCellarWebUIProvider } from "@/src/lib/app/providers/WebUIProvider";
import { FRONT_URL } from "@/src/lib/shared/constants";
import { JsonLd } from "@/src/lib/shared/ui/JsonLd";
import { isDevHost } from "@/src/lib/shared/utils/dev-host.utils";
import { getWebSiteJsonLd } from "@/src/lib/shared/utils/json-ld.utils";
import Providers from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL(FRONT_URL),
  title: {
    default: "MoonCellar — Game Tracker & Database",
    template: "%s | MoonCellar",
  },
  description:
    "Track your game library, rate and review titles, unlock achievements, and find your next game with the Gauntlet — all in one place on MoonCellar.",
  keywords: [
    "game tracker",
    "games tracker",
    "game database",
    "games database",
    "game backlog",
    "games backlog",
    "game reviews",
    "games reviews",
    "achievements",
  ],
  openGraph: {
    siteName: "MoonCellar",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/images/og-default.png",
        width: 1200,
        height: 630,
        alt: "MoonCellar — game tracker and backlog database",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#191d24",
};

const general = localFont({
  variable: "--font-general",
  src: [
    {
      path: "./ApercuPro.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./ApercuPro-Medium.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "./ApercuPro-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
});

const pentagra = localFont({
  variable: "--font-pentagra",
  src: [
    {
      path: "./Pentagra.ttf",
      weight: "400",
      style: "normal",
    },
  ],
});
polyfill();

const GTM_ID = "GTM-NHS7PCBR";
const isGoogleTagEnabled =
  process.env.NODE_ENV === "production" &&
  !isDevHost(new URL(FRONT_URL).hostname);

export default function App({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="icon" href="/images/logo-icon.png" type="image/png" />
        <JsonLd data={getWebSiteJsonLd()} />
      </head>
      <body
        style={{
          color: "var(--color-text-primary)",
          background: "var(--color-bg-primary)",
        }}
      >
        {isGoogleTagEnabled && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-tag" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
            </Script>
          </>
        )}
        <QueryProvider>
          <MoonCellarWebUIProvider>
            <FaroInit />
            <GeoInit />
            <AdultConsentSync />
            <FaroRouteTracker />
            <Providers>
              <Layout
                className={classNames(general.variable, pentagra.variable)}
              >
                {children}
              </Layout>
            </Providers>
          </MoonCellarWebUIProvider>
        </QueryProvider>
      </body>
    </html>
  );
}

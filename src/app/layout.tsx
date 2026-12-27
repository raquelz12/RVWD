import type { Metadata } from "next";
import { fontClasses } from "./fonts";
import "./globals.css";
import Header from "../../components/Header/Header";
import BottomNav from "../../components/BottomNav/BottomNav";
import Footer from "../../components/Footer/Footer";
import GlobalModals from "../../components/GlobalModal";
import { ModalProvider } from "@/context/ModalContext";
import RButton from "../../components/RButton/RButton";
import SiteNotice from "../../components/SiteNotice/SiteNotice";
import { SITE_URL } from "@/lib/seo";
import { getSiteSettings } from "@/lib/siteSettings";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "RVWD: reseña y descubre música", template: "%s · RVWD" },
  description: "Red social para compartir tus gustos musicales y descubrir nueva música",
  // El título y la descripción de las vistas previas son los de cada página
  openGraph: { siteName: "RVWD", locale: "es_ES", type: "website" },
  twitter: { card: "summary_large_image" },
};

// El botón «Continuar con Google» solo sale si están sus claves (ver .env.example)
const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { notice, registrationOpen } = await getSiteSettings();
  return (
    <html
      lang="es"
      className={fontClasses}
    >
      <body>
        <ModalProvider>
          {notice && <SiteNotice notice={notice} />}
          <Header />
          {children}
          <BottomNav />
          <GlobalModals googleEnabled={googleEnabled} registrationOpen={registrationOpen} />
          <RButton />
          <Footer />
        </ModalProvider>
      </body>
    </html>
  );
}

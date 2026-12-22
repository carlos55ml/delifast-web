import type { Metadata, Viewport } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["600", "700"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: { default: "DeliFast", template: "%s · DeliFast" },
  description: "Panel de DeliFast para negocios, repartidores y administración",
};

/* cover: la web llega bajo la barra de estado y env(safe-area-inset-*) da sus medidas reales. */
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} ${poppins.variable} h-full antialiased`}>
      <body className="flex h-dvh flex-col overflow-hidden pt-(--franja-estado) font-sans">{children}</body>
    </html>
  );
}

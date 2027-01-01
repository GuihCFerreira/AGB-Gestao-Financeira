import type { Metadata, Viewport } from "next";
import { Mulish } from "next/font/google";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { ptBR } from "@clerk/localizations";
import { dark } from "@clerk/ui/themes";
import { Toaster } from "sonner";

const mulish = Mulish({
  subsets: ["latin-ext"],
});

export const metadata: Metadata = {
  title: "AGB Finance",
  description:
    "Plataforma de gestão financeira que usa IA para monitorar suas movimentações e oferecer insights personalizados.",
  icons: ["/favicon.svg"],
};

export const viewport: Viewport = {
  themeColor: "#0c0a09",
  // No Android, o teclado encolhe a página em vez de cobrir os diálogos.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className={`${mulish.className} dark antialiased`}>
        <ClerkProvider
          appearance={{
            theme: dark,
          }}
          localization={ptBR}
          signInUrl="/sign-in"
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
          afterSignOutUrl="/login"
        >
          {/* No celular a página rola inteira; no desktop, só as listas. */}
          <div className="flex min-h-full flex-col lg:h-full lg:overflow-hidden">
            {children}
          </div>
        </ClerkProvider>
        {/* Abaixo de lg, fica acima da barra de navegação. */}
        <Toaster className="max-lg:!bottom-20" />
      </body>
    </html>
  );
}

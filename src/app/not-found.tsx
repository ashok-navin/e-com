import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { ButtonLink } from "@/components/ui/Button";
import { NoResultsIllustration } from "@/components/illustrations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("meta.notFound.title") };
}

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f3]">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full text-center bg-white rounded-3xl border border-stone-100 shadow-card p-8 sm:p-10">
          <div className="flex justify-center mb-4">
            <NoResultsIllustration size="md" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#0284C7]">{t("nf.code")}</p>
          <h1 className="font-serif text-3xl font-bold text-[#0F2942] mt-2">{t("nf.title")}</h1>
          <p className="text-sm text-stone-500 mt-3">
            {t("nf.text")}
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
            <ButtonLink href="/shop" variant="primary" size="md" className="px-6">
              {t("nf.shop")}
            </ButtonLink>
            <ButtonLink href="/category" variant="secondary" size="md" className="px-6">
              {t("nf.collections")}
            </ButtonLink>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

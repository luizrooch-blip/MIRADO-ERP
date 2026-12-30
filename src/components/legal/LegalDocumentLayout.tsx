import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MiradoLogo } from '../ui/MiradoLogo';

export interface LegalSection {
  number: string;
  title: string;
  paragraphs?: string[];
  bullets?: Array<{ label?: string; text: string }>;
}

export interface LegalDocumentLayoutProps {
  title: string;
  updatedAt: string;
  activeDoc: 'privacy' | 'terms';
  sections: LegalSection[];
  contactEmail: string;
  contactIntro: string;
}

export const LegalDocumentLayout: React.FC<LegalDocumentLayoutProps> = ({
  title,
  updatedAt,
  activeDoc,
  sections,
  contactEmail,
  contactIntro,
}) => {
  return (
    <div className="min-h-screen bg-[#0B111C] text-[#E6ECF5] flex flex-col font-sans antialiased">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0B111C]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/landing"
            className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C69E58] rounded-lg"
            aria-label="Voltar para a página inicial do MIRADO ERP"
          >
            <MiradoLogo variant="lockup" tone="light" className="h-8 w-auto" />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9AA6B8] hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-white/5"
          >
            <ArrowLeft size={14} />
            <span>Voltar</span>
          </Link>
        </div>
      </header>

      {/* Main Editorial Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-5 sm:px-8 py-12 sm:py-16">
        <div className="space-y-3 mb-12">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            {title}
          </h1>
          <p className="text-xs text-[#8D9AB0]">
            Última atualização: {updatedAt}
          </p>
        </div>

        <div className="space-y-10">
          {sections.map((section) => (
            <section key={section.number} className="space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {section.number}. {section.title}
              </h2>

              {section.paragraphs?.map((p, idx) => (
                <p
                  key={idx}
                  className="text-[14px] leading-[1.7] text-[#B6C2D4]"
                >
                  {p}
                </p>
              ))}

              {section.bullets && section.bullets.length > 0 && (
                <ul className="space-y-2.5 pl-5 list-disc marker:text-[#C69E58] text-[14px] leading-[1.68] text-[#B6C2D4]">
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>
                      {b.label ? (
                        <>
                          <strong className="font-semibold text-[#E6ECF5]">
                            {b.label}:{' '}
                          </strong>
                          {b.text}
                        </>
                      ) : (
                        b.text
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {/* Contact Section */}
          <section className="space-y-3 pt-2">
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {sections.length + 1}. Contato
            </h2>
            <p className="text-[14px] leading-[1.7] text-[#B6C2D4]">
              {contactIntro}{' '}
              <a
                href={`mailto:${contactEmail}`}
                className="text-[#D8B46C] hover:text-[#E9CA88] underline underline-offset-4 transition-colors"
              >
                {contactEmail}
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/8 bg-[#090E17]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8D9AB0]">
          <span>© {new Date().getFullYear()} MIRADO — ERP &amp; Ateliê Católico</span>
          <nav className="flex flex-wrap items-center gap-5">
            <Link
              href="/privacidade"
              className={
                activeDoc === 'privacy'
                  ? 'text-white font-semibold'
                  : 'hover:text-white transition-colors'
              }
            >
              Política de Privacidade
            </Link>
            <Link
              href="/termos"
              className={
                activeDoc === 'terms'
                  ? 'text-white font-semibold'
                  : 'hover:text-white transition-colors'
              }
            >
              Termos de Uso
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

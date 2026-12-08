import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Scale, ShieldCheck } from "lucide-react";
import styles from "./LegalDocument.module.css";

type LegalSection = { title: string; paragraphs: string[]; bullets?: string[] };
type LegalDocumentProps = {
  kind: "privacy" | "terms";
  eyebrow: string;
  title: string;
  summary: string;
  updatedAt: string;
  sections: LegalSection[];
};

export default function LegalDocument({ kind, eyebrow, title, summary, updatedAt, sections }: LegalDocumentProps) {
  const Icon = kind === "privacy" ? ShieldCheck : Scale;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/login" aria-label="OralBank — đăng nhập">
            <Image className={styles.brandLogo} src="/fpt-education-university.webp" alt="FPT Education — FPT University" width={1200} height={470} priority />
            <span className={styles.brandDivider} aria-hidden="true" />
            <span className={styles.brandName}><strong>Oral<span>Bank</span></strong><small>ORAL TESTING</small></span>
          </Link>
          <nav className={styles.nav} aria-label="Tài liệu pháp lý">
            <Link className={kind === "privacy" ? styles.active : ""} href="/privacy-policy">Quyền riêng tư</Link>
            <Link className={kind === "terms" ? styles.active : ""} href="/terms-of-service">Điều khoản</Link>
          </nav>
        </div>
      </header>

      <div className={styles.content}>
        <Link className={styles.back} href="/login"><ArrowLeft size={15} /> Quay lại đăng nhập</Link>

        <section className={styles.hero}>
          <div className={styles.icon}><Icon size={20} strokeWidth={1.8} /></div>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1>{title}</h1>
            <p className={styles.summary}>{summary}</p>
          </div>
          <div className={styles.updated}>
            <span>CẬP NHẬT LẦN CUỐI</span>
            <strong>{updatedAt}</strong>
          </div>
        </section>

        <div className={styles.layout}>
          <aside className={styles.sidebar}>
            <div className={styles.toc}>
              <p className={styles.sidebarTitle}>TRONG TÀI LIỆU</p>
              <nav aria-label="Mục lục">
                {sections.map((section, index) => (
                  <a href={`#policy-section-${index + 1}`} key={section.title}>
                    <span>{String(index + 1).padStart(2, "0")}</span>{section.title}
                  </a>
                ))}
              </nav>
            </div>
            <div className={styles.support}>
              <strong>Cần hỗ trợ?</strong>
              <p>Liên hệ quản trị viên OralBank hoặc quản trị viên đơn vị của bạn.</p>
              <Link href="/login">Trang đăng nhập <ArrowUpRight size={14} /></Link>
            </div>
          </aside>

          <article className={styles.article}>
            {sections.map((section, index) => (
              <section className={styles.section} id={`policy-section-${index + 1}`} key={section.title}>
                <span className={styles.sectionNumber}>{String(index + 1).padStart(2, "0")}</span>
                <div className={styles.sectionBody}>
                  <h2>{section.title}</h2>
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.bullets && <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
                </div>
              </section>
            ))}
            <div className={styles.articleFooter}>
              <span>OralBank · PEN401</span>
              <div><Link href="/privacy-policy">Chính sách quyền riêng tư</Link><Link href="/terms-of-service">Điều khoản dịch vụ</Link></div>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}

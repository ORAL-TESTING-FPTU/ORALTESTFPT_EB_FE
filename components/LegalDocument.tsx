import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ShieldCheck, Scale } from "lucide-react";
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
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link className={styles.brand} href="/login" aria-label="OralBank — đăng nhập">
            <span className={styles.brandMark}>O</span>
            <span>Oral<span>Bank</span><small>ORAL TESTING</small></span>
          </Link>
          <nav className={styles.nav} aria-label="Tài liệu pháp lý">
            <Link className={kind === "privacy" ? styles.active : ""} href="/privacy-policy">Quyền riêng tư</Link>
            <Link className={kind === "terms" ? styles.active : ""} href="/terms-of-service">Điều khoản</Link>
          </nav>
        </header>

        <section className={styles.hero}>
          <Link className={styles.back} href="/login"><ArrowLeft size={15} /> Quay lại đăng nhập</Link>
          <div className={styles.titleBlock}>
            <div className={styles.icon}><Icon size={21} strokeWidth={1.8} /></div>
            <div>
              <p className={styles.eyebrow}>{eyebrow}</p>
              <h1>{title}</h1>
              <p className={styles.summary}>{summary}</p>
            </div>
          </div>
          <p className={styles.updated}>Cập nhật lần cuối: {updatedAt}</p>
        </section>

        <article className={styles.article}>
          {sections.map((section, index) => (
            <section className={styles.section} key={section.title}>
              <span className={styles.sectionNumber}>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {section.bullets && <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
              </div>
            </section>
          ))}
          <aside className={styles.contact}>
            <strong>Cần hỗ trợ?</strong>
            <p>Vui lòng liên hệ quản trị viên OralBank hoặc quản trị viên của đơn vị bạn để được giải đáp về tài khoản và dữ liệu.</p>
            <Link href="/login">Trang đăng nhập <ArrowUpRight size={14} /></Link>
          </aside>
        </article>

        <footer className={styles.footer}>
          <span>OralBank · PEN401</span>
          <div><Link href="/privacy-policy">Chính sách quyền riêng tư</Link><Link href="/terms-of-service">Điều khoản dịch vụ</Link></div>
        </footer>
      </div>
    </main>
  );
}

import Link from "next/link";
import { ArrowDownToLine, ArrowRight, BookOpen, Check, CircleHelp, KeyRound, Layers3, ShieldCheck } from "lucide-react";
import styles from "./page.module.css";

const baseUrl = "https://khode-api.oraltest.site";

export const metadata = {
  title: "Tích hợp kho đề · OralBank API",
  description: "Tài liệu API dành cho hệ thống bên thứ ba: xem môn được cấp, đề đã duyệt và tải đề JSON.",
};

const endpoints = [
  {
    number: "01",
    title: "Danh sách môn học được cấp",
    method: "GET",
    path: "/api/v1/client/courses",
    scope: "course:read",
    summary: "Lấy các môn mà quản trị viên đã cấp quyền cho client.",
    query: "?page=1&limit=20&query=PEN",
    response: `{
  "data": [{ "courseCode": "PEN401", "name": "PEN401 Integrated Oral" }],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}`,
  },
  {
    number: "02",
    title: "Danh sách đề đã duyệt",
    method: "GET",
    path: "/api/v1/client/courses/{courseCode}/exam-forms",
    scope: "exam:read",
    summary: "Chỉ trả về đề đã duyệt thuộc môn được cấp quyền.",
    query: "?page=1&limit=20&query=Form",
    response: `{
  "data": [{
    "sourceId": "PEN401-FA26-F01", "courseCode": "PEN401",
    "formNo": "Form 01", "title": "PEN401 Integrated Oral Final",
    "revision": 3, "totalMinutes": 60, "totalPoints": 10,
    "approvedAt": "2026-12-18T10:00:00.000Z",
    "exportStatus": "AVAILABLE", "checksum": "<sha256>"
  }],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}`,
  },
  {
    number: "03",
    title: "Tải nội dung đề JSON",
    method: "GET",
    path: "/api/v1/client/exam-forms/{sourceId}/export?format=json",
    scope: "exam:export:json",
    summary: "Tải đúng revision đã duyệt bằng sourceId nhận từ API danh sách đề.",
    query: "",
    response: `curl '${baseUrl}/api/v1/client/exam-forms/PEN401-FA26-F01/export?format=json' \\
  -H 'Authorization: Bearer <CLIENT_TOKEN>' \\
  -H 'Accept: application/json'`,
  },
] as const;

export default function ClientApiDocsPage() {
  return <main className={styles.page}>
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand}>OralBank <span>API</span></Link>
        <div className={styles.headerLabel}><BookOpen size={15} /> Tài liệu tích hợp bên thứ ba</div>
      </div>
    </header>

    <div className={styles.container}>
      <section className={styles.hero}>
        <div className={styles.heroMain}>
          <div className={styles.eyebrow}><i /> EXTERNAL CLIENT API <span>V1</span></div>
          <h1>Lấy đề thi đã duyệt</h1>
          <p>Kết nối theo một luồng ngắn: lấy môn được cấp, chọn đề đã duyệt, rồi tải nội dung đề theo mã định danh công khai.</p>
          <div className={styles.baseUrl}><span>API BASE URL</span><code>{baseUrl}</code></div>
        </div>
        <div className={styles.flowCard}>
          <div className={styles.flowHeading}><Layers3 size={16} /><span>Luồng tích hợp</span></div>
          <div className={styles.flowStep}><b>1</b><span>Lấy danh sách môn</span><ArrowRight size={14} /></div>
          <div className={styles.flowStep}><b>2</b><span>Lấy đề đã duyệt</span><ArrowRight size={14} /></div>
          <div className={styles.flowStep}><b>3</b><span>Tải đề bằng sourceId</span><Check size={14} /></div>
        </div>
      </section>

      <div className={styles.contentGrid}>
        <aside className={styles.sidebar}>
          <div className={styles.sideCard}>
            <span className={styles.sideLabel}>TRONG TÀI LIỆU</span>
            <a href="#endpoints">3 API tích hợp</a>
            <a href="#authentication">Xác thực & quyền</a>
            <a href="#errors">Lỗi thường gặp</a>
          </div>
          <div className={styles.securityCard}>
            <ShieldCheck size={17} />
            <strong>Giới hạn theo quyền</strong>
            <p>Client chỉ nhìn thấy đề thuộc môn được Admin cấp.</p>
          </div>
        </aside>

        <div className={styles.mainContent}>
          <section className={styles.panel} id="endpoints">
            <div className={styles.panelHeading}>
              <div><span className={styles.kicker}>EXAM LIBRARY</span><h2>API lấy kho đề</h2></div>
              <span className={styles.count}>03 endpoints</span>
            </div>
            <div className={styles.endpointList}>
              {endpoints.map((endpoint) => <article className={styles.endpoint} key={endpoint.number}>
                <div className={styles.endpointTop}>
                  <span className={styles.endpointNumber}>{endpoint.number}</span>
                  <div className={styles.endpointInfo}>
                    <div className={styles.endpointTitleRow}><h3>{endpoint.title}</h3><span className={styles.method}>{endpoint.method}</span></div>
                    <p>{endpoint.summary}</p>
                  </div>
                  <span className={styles.scope}>{endpoint.scope}</span>
                </div>
                <div className={styles.path}><code>{endpoint.path}</code>{endpoint.query && <span>{endpoint.query}</span>}</div>
                <details className={styles.example}>
                  <summary><span>Xem phản hồi mẫu</span><ArrowDownToLine size={14} /></summary>
                  <pre><code>{endpoint.response}</code></pre>
                </details>
              </article>)}
            </div>
          </section>

          <section className={styles.panel} id="authentication">
            <div className={styles.panelHeading}>
              <div><span className={styles.kicker}>ACCESS CONTROL</span><h2>Xác thực và phạm vi</h2></div>
              <KeyRound size={17} className={styles.headingIcon} />
            </div>
            <p className={styles.sectionCopy}>Gửi token trong header của mọi request. Quản trị viên OralBank cấp từng môn và scope cho API Client.</p>
            <pre className={styles.codeBlock}><code>Authorization: Bearer &lt;CLIENT_TOKEN&gt;</code></pre>
            <div className={styles.scopeGrid}>
              <div><code>course:read</code><span>Xem các môn được cấp</span></div>
              <div><code>exam:read</code><span>Xem đề đã duyệt trong môn</span></div>
              <div><code>exam:export:json</code><span>Tải revision đề dạng JSON</span></div>
            </div>
            <div className={styles.notice}><ShieldCheck size={16} /><p>Đề nháp, bị từ chối, ngừng sử dụng hoặc ngoài phạm vi cấp quyền sẽ không được liệt kê hay tải xuống. Nội dung export không chứa đáp án chấm thi.</p></div>
          </section>

          <section className={`${styles.panel} ${styles.errorPanel}`} id="errors">
            <div className={styles.panelHeading}>
              <div><span className={styles.kicker}>TROUBLESHOOTING</span><h2>Lỗi thường gặp</h2></div>
              <CircleHelp size={17} className={styles.headingIcon} />
            </div>
            <div className={styles.errorRows}>
              <div><code>401</code><span>Token thiếu, hết hạn, bị thu hồi hoặc client đã tắt.</span></div>
              <div><code>403</code><span>Token chưa được cấp scope cần thiết.</span></div>
              <div><code>404</code><span>Môn hoặc đề không tồn tại, chưa duyệt, hoặc nằm ngoài phạm vi được cấp.</span></div>
              <div><code>429</code><span>Đã vượt giới hạn request; chờ theo header Retry-After rồi thử lại.</span></div>
            </div>
            <p className={styles.smallNote}>Kết quả export có revision, SHA-256 checksum và request ID để đối soát. Request log không lưu token hoặc nội dung body.</p>
          </section>
        </div>
      </div>

      <footer className={styles.footer}>OralBank <span>External Exam Library API · v1</span></footer>
    </div>
  </main>;
}

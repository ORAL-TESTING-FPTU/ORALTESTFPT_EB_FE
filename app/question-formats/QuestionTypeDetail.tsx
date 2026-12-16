"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, AudioLines, BookOpen, Check, Clock3, Component, FileQuestion, Image as ImageIcon, Layers3, LoaderCircle, Mic2, ShieldCheck, Volume2, Video } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import type { QuestionFormatGroup } from "@/lib/question-formats";
import type { QuestionTypeDefinition } from "@/lib/question-engine";
import { QUESTION_INTERACTION_LABELS, QUESTION_STIMULUS_LABELS, QUESTION_STRUCTURE_LABELS, configurationFieldLabel, gradingStrategyLabel, questionResponseLabel, questionTypeDescription, questionTypeName } from "@/lib/question-engine-labels";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import styles from "./QuestionEngine.module.css";
import detail from "./QuestionTypeDetail.module.css";

type Tab = "overview" | "structure" | "components" | "configuration" | "response" | "validation" | "preview" | "versions";
const tabs: Array<[Tab, string]> = [["overview", "Tổng quan"], ["structure", "Cấu trúc"], ["components", "Thành phần"], ["configuration", "Thiết lập"], ["response", "Câu trả lời"], ["validation", "Kiểm tra hợp lệ"], ["preview", "Xem trước"], ["versions", "Lịch sử phiên bản"]];
const iconFor = (name: string) => name === "IMAGE" ? ImageIcon : name === "AUDIO" ? AudioLines : name === "VIDEO" ? Video : name === "READ_ALOUD" ? Volume2 : name === "LISTEN_AND_REPEAT" ? AudioLines : name === "AUDIO_RESPONSE" ? Mic2 : name === "COMPOSITE" || name === "MULTIPLE_PROMPTS" || name === "SEQUENTIAL" ? Layers3 : name === "SHARED_STIMULUS" ? BookOpen : FileQuestion;
type UsageRow = { id: number; itemNo: number; promptText: string; questionFormatVersion: number | null; sectionCode: string; sectionTitle: string; formNo: number; formTitle: string };
type DefinitionVersionRow = { id: string; version: number; createdAt: string; definition: unknown };
type QuestionTypeCategory = { code: string; name: string };

export default function QuestionTypeDetail({ code, returnCategory }: { code: string; returnCategory?: string }) {
  const { current: subject } = useSubjectWorkspace();
  const [definition, setDefinition] = useState<QuestionTypeDefinition | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [format, setFormat] = useState<{ id: number; status: string; version: number; usageCount: number } | null>(null);
  const [usageRows, setUsageRows] = useState<UsageRow[]>([]);
  const [versionRows, setVersionRows] = useState<DefinitionVersionRow[]>([]);
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [usageLoading, setUsageLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true); setError("");
        try {
          let found: QuestionTypeDefinition | undefined;
          try {
            const catalog = await apiFetch<{ data: QuestionTypeDefinition[] }>(`/api/v1/question-types?query=${encodeURIComponent(code)}&limit=100`);
            const row = catalog.data.find((item) => item.code === code);
            if (row) found = { ...row, id: String(row.id), responseSchema: row.response?.modes?.join(",") ?? row.responseSchema };
          } catch (cause) {
            if (!(cause instanceof ApiError && cause.status === 403)) throw cause;
          }
          if (!found) {
            const registry = await apiFetch<{ data: QuestionTypeDefinition[] }>("/api/v1/question-type-definitions");
            found = registry.data.find((item) => item.code === code);
          }
          if (!found) throw new Error("Dạng câu hỏi này không có trong danh mục hiện tại.");
          if (!alive) return;
          const categoryRows = await apiFetch<{data:QuestionTypeCategory[]}>("/api/v1/question-type-categories").catch(()=>({data:[]}));
          setCategoryName(categoryRows.data.find((item)=>item.code===found!.category)?.name ?? found.category);
          setDefinition(found);
          try { const detail = await apiFetch<{ versions?: DefinitionVersionRow[] }>(`/api/v1/question-types/${encodeURIComponent(found.id)}`); if (alive) setVersionRows(detail.versions ?? []); } catch { if (alive) setVersionRows([]); }
          if (subject) {
            const groups = await apiFetch<QuestionFormatGroup[]>(`/api/v1/question-formats?subjectId=${subject.id}`);
            const item = groups.flatMap((group) => group.formats ?? []).find((entry) => entry.code === code);
            if (alive && item) setFormat({ id: item.id, status: item.status ?? (item.isActive ? "ACTIVE" : "INACTIVE"), version: item.version ?? 1, usageCount: item.usageCount ?? 0 });
            else if (alive) setFormat(null);
          }
        } catch (cause) { if (alive) setError(cause instanceof ApiError && cause.status === 403 ? "Bạn không có quyền xem dạng câu hỏi này." : "Không tải được thông tin dạng câu hỏi. Vui lòng thử lại."); }
        finally { if (alive) setLoading(false); }
      })();
    }, 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [code, subject]);

  const loadUsage = useCallback(async () => {
    if (!format) return;
    setUsageLoading(true);
    try { const response = await apiFetch<{ data: UsageRow[] }>(`/api/v1/question-formats/${format.id}/questions`); setUsageRows(response.data ?? []); }
    catch { setUsageRows([]); }
    finally { setUsageLoading(false); }
  }, [format]);
  useEffect(() => { if (tab !== "overview" || !format?.usageCount) return; const timer = window.setTimeout(() => { void loadUsage(); }, 0); return () => window.clearTimeout(timer); }, [tab, format?.usageCount, loadUsage]);
  const componentUsage = useMemo(() => format?.usageCount ?? 0, [format]);
  const catalogHref = returnCategory ? `/question-formats?category=${encodeURIComponent(returnCategory)}` : "/question-formats";

  return <WorkspacePageFrame active="question-formats" title="Chi tiết dạng câu hỏi">
    {() => <div className={`content-wrap ${styles.page}`}>
      <div className={detail.backRow}><Link href={catalogHref}><ArrowLeft size={15} /> Danh mục dạng câu hỏi</Link><Link className="secondary-button" href={`/question-formats/builder?code=${encodeURIComponent(code)}`}>Mở trình cấu hình</Link></div>
      {loading ? <div className={styles.loading}><LoaderCircle className={styles.spin} /> Đang tải thông tin...</div> : error ? <div className="api-error">{error}<Link href={catalogHref}>Quay lại danh mục</Link></div> : definition && <>
        <header className={detail.hero}><div><div className="eyebrow">{categoryName} · DẠNG CÂU HỎI</div><h1>{questionTypeName(definition)}</h1><div className={detail.code}>{definition.code} <span>·</span> {definition.id}</div><p>{questionTypeDescription(definition)}</p></div><div className={detail.heroBadges}><span className={detail.active}><i /> {definition.status === "DRAFT" ? "Bản nháp" : definition.status === "DISABLED" ? "Đã tắt" : "Đang hoạt động"}</span><span>Phiên bản v{definition.version}</span></div></header>
        <section className={detail.summary}>
          <Summary icon={<Layers3 />} label="Cấu trúc" value={definition.structures.map((item) => QUESTION_STRUCTURE_LABELS[item]).join(" · ")} />
          <Summary icon={<Activity />} label="Cách trả lời" value={definition.interactions.map((item) => QUESTION_INTERACTION_LABELS[item]).join(" · ")} />
          <Summary icon={<Component />} label="Học liệu" value={definition.stimuli.map((item) => QUESTION_STIMULUS_LABELS[item]).join(" · ")} />
          <Summary icon={<FileQuestion />} label="Đang dùng trong kho câu hỏi" value={format ? `${componentUsage} câu hỏi · ${format.status === "ACTIVE" ? "Đang bật" : "Đang tắt"}` : "Chưa cấu hình ở môn này"} />
        </section>
        <section className={detail.panel}>
          <nav className={detail.tabs} aria-label="Chi tiết dạng câu hỏi">{tabs.map(([key, label]) => <button key={key} type="button" className={tab === key ? detail.currentTab : ""} onClick={() => setTab(key)}>{label}</button>)}</nav>
          <div className={detail.tabBody}>
            {tab === "overview" && <div className={detail.overviewGrid}><section><h2>Thông tin định nghĩa</h2><Info label="Mã định danh" value={definition.code} /><Info label="Nhóm thi" value={categoryName} /><Info label="Phiên bản bộ máy" value={`v${definition.version}`} /><Info label="Phiên bản cấu hình" value={`v${definition.configSchemaVersion}`} /><Info label="Dạng câu trả lời" value={questionResponseLabel(definition.responseSchema)} /><Info label="Cách chấm" value={gradingStrategyLabel(definition.gradingStrategy)} /></section><section><h2>Đang sử dụng</h2>{format ? <><Info label="Môn học hiện tại" value={subject?.name ?? "—"} /><Info label="Trạng thái trong môn" value={format.status === "ACTIVE" ? "Đang bật" : "Đang tắt"} /><Info label="Phiên bản danh mục môn" value={`v${format.version}`} /><Info label="Số câu hỏi" value={String(componentUsage)} />{format.usageCount > 0 && <div className={detail.usageRows}>{usageLoading ? "Đang tải các câu hỏi tham chiếu..." : usageRows.length ? usageRows.slice(0, 5).map((row) => <div key={row.id}><b>Câu {row.itemNo} · {row.formTitle}</b><span>{row.sectionTitle} · bản lưu v{row.questionFormatVersion ?? "?"}</span></div>) : <span>Chưa có dữ liệu tham chiếu chi tiết.</span>}</div>}</> : <div className={detail.infoNote}>Môn hiện tại chưa cấu hình dạng câu hỏi này. Danh mục chung vẫn hiển thị các luồng có hỗ trợ.</div>}</section></div>}
            {tab === "structure" && <CardList title="Cấu trúc câu hỏi được hỗ trợ" items={definition.structures.map((key) => [key, QUESTION_STRUCTURE_LABELS[key], "Cấu trúc đã khai báo cho dạng câu hỏi này."])} />}
            {tab === "components" && <div className={detail.componentSections}><CardList title="Cách thí sinh trả lời" items={definition.interactions.map((key) => [key, QUESTION_INTERACTION_LABELS[key], "Cách trả lời đã khai báo trong hệ thống."])} /><CardList title="Học liệu được hỗ trợ" items={definition.stimuli.map((key) => [key, QUESTION_STIMULUS_LABELS[key], "Có thể dùng làm nội dung câu hỏi."])} /><div className={detail.infoNote}>Các thành phần này mô tả khả năng của dạng câu hỏi. Cách hiển thị thực tế phụ thuộc luồng tạo câu hỏi đang dùng.</div></div>}
            {tab === "configuration" && <SchemaTable title="Các trường thiết lập" version={definition.configurationSchema?.version ?? definition.configSchemaVersion} fields={definition.configurationSchema?.fields ?? []} />}
            {tab === "response" && <section className={detail.schemaCard} aria-label="Cấu hình câu trả lời">
              <div className={detail.responseIntro}>
                <div className={detail.schemaIcon}><Mic2 size={19} /></div>
                <div>
                  <span className={detail.responseEyebrow}>PHƯƠNG THỨC TRẢ LỜI</span>
                  <h2>{responseSchemaTitle(definition.responseSchema)}</h2>
                  <p>Hệ thống lưu câu trả lời của thí sinh dưới dạng bản ghi âm.</p>
                </div>
              </div>
              <div className={detail.responseDetails}>
                <div className={detail.responseMetric}><span>Cách chấm</span><b>{gradingStrategyLabel(definition.gradingStrategy)}</b></div>
                <div className={detail.responseMetric}><span>Số lần nộp</span><b>Một bản ghi cho mỗi câu hỏi</b></div>
              </div>
            </section>}
            {tab === "validation" && <div className={detail.validation}><ShieldCheck size={20} /><div><h2>Quy tắc kiểm tra</h2><p>Hệ thống kiểm tra phiên bản cấu hình, mã và phiên bản dạng câu hỏi, cấu trúc, cách trả lời, giới hạn thời gian, số lần gửi âm thanh và số câu dẫn tối thiểu.</p><code>validateSpeakingConfiguration(definition, config, prompts)</code><p className={detail.muted}>Đây là các quy tắc hiện có trong bộ máy câu hỏi.</p></div></div>}
            {tab === "preview" && <Preview definition={definition} categoryName={categoryName} />}
            {tab === "versions" && <section className={detail.cardList}><h2>Lịch sử định nghĩa</h2>{versionRows.length ? <div className={detail.fieldTable}>{versionRows.map((version) => <div key={version.id}><b>Phiên bản v{version.version}</b><span>{new Date(version.createdAt).toLocaleString("vi-VN")}</span><span>{version.version === definition.version ? "Đang dùng" : "Được lưu để giữ câu hỏi cũ"}</span></div>)}</div> : <div className={detail.infoNote}><Clock3 size={17} /><span>Không có quyền xem lịch sử hoặc API chưa trả phiên bản. Câu hỏi đang lưu vẫn giữ snapshot định nghĩa đã dùng.</span></div>}</section>}
          </div>
        </section>
      </>}
    </div>}
  </WorkspacePageFrame>;
}

function Summary({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) { return <div className={detail.summaryCard}><span>{icon}</span><small>{label}</small><b>{value}</b></div>; }
function Info({ label, value }: { label: string; value: string }) { return <div className={detail.infoRow}><span>{label}</span><b>{value}</b></div>; }
function responseSchemaTitle(schema: string) {
  const labels: Record<string, string> = {
    AUDIO_RECORDING: "Bản ghi âm",
    AUDIO_RESPONSE: "Trả lời bằng ghi âm",
    READ_ALOUD: "Đọc thành tiếng",
    LISTEN_AND_REPEAT: "Nghe và nhắc lại",
    MULTIPLE_RESPONSE_SEGMENTS: "Nhiều lượt trả lời",
    SEQUENTIAL_RESPONSE: "Trả lời theo trình tự",
    TEXT_RESPONSE: "Trả lời bằng văn bản",
    OBJECTIVE_RESPONSE: "Chọn đáp án",
  };
  return labels[schema] ?? questionResponseLabel(schema);
}
function CardList({ title, items }: { title: string; items: Array<[string, string, string]> }) { return <section className={detail.cardList}><h2>{title}</h2><div>{items.map(([key, label, help]) => { const Icon = iconFor(key); return <article key={key}><span><Icon size={17} /></span><div><b>{label}</b><small>Mã kỹ thuật: {key}</small><p>{help}</p></div><Check size={16} className={detail.check} /></article>; })}</div></section>; }
function SchemaTable({ title, version, fields }: { title: string; version: number; fields: Array<{ key: string; type: string; minimum: number; maximum: number; default: number }> }) { return <section className={detail.cardList}><h2>{title} <span className={detail.schemaVersion}>v{version}</span></h2>{fields.length ? <div className={detail.fieldTable}>{fields.map((field) => <div key={field.key}><b>{configurationFieldLabel(field.key)}</b><span>{field.type === "number" ? "Số" : field.type === "integer" ? "Số nguyên" : field.type}</span><span>{field.minimum} – {field.maximum}</span><span>Mặc định: {field.default}</span></div>)}</div> : <div className={detail.infoNote}>Danh mục hệ thống chưa khai báo trường thiết lập cho dạng câu hỏi này.</div>}</section>; }
function Preview({ definition, categoryName }: { definition: QuestionTypeDefinition; categoryName:string }) { const useImage = definition.stimuli.includes("IMAGE"); const useText = definition.stimuli.includes("TEXT"); return <div className={detail.preview}><div className={detail.previewHead}><div><span className={detail.previewTag}>XEM TRƯỚC · GÓC NHÌN THÍ SINH</span><h2>{questionTypeName(definition)}</h2></div><span className={detail.categoryPill}>{categoryName}</span></div>{useText && <div className={detail.prompt}><small>HƯỚNG DẪN</small><p>{questionTypeDescription(definition)}</p></div>}{useImage && <div className={detail.stimulusPlaceholder}><ImageIcon size={25} /><span>Vùng hiển thị hình ảnh</span><small>Bản xem trước minh họa, chưa tải nội dung câu hỏi thật.</small></div>}<div className={detail.recording}><div className={detail.mic}><Mic2 size={19} /></div><div><b>{definition.interactions.map((item) => QUESTION_INTERACTION_LABELS[item]).join(" / ")}</b><span>{questionResponseLabel(definition.responseSchema)}</span></div><button type="button" disabled><Mic2 size={15} /> Bắt đầu ghi âm</button></div><div className={detail.previewMeta}><span>Thời gian chuẩn bị: theo thiết lập</span><span>Thời gian trả lời: theo thiết lập</span><span>Số lần gửi: 1</span></div></div>; }

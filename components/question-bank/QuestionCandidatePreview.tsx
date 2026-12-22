"use client";

import { Mic, PencilLine, Sparkles } from "lucide-react";
import styles from "./QuestionCandidatePreview.module.css";

export type CandidateResponseMode = "TEXT" | "AUDIO";

type Props = {
  questionTypeLabel: string;
  prompt: string;
  responseMode: CandidateResponseMode;
  attachedText?: string;
  imageUrl?: string;
  audioUrl?: string;
  videoUrl?: string;
};

export default function QuestionCandidatePreview({ questionTypeLabel, prompt, responseMode, attachedText, imageUrl, audioUrl, videoUrl }: Props) {
  const isAudio = responseMode === "AUDIO";

  return (
    <aside className={styles.preview} aria-label="Xem trước câu hỏi phía thí sinh">
      <header className={styles.header}>
        <span className={styles.icon} aria-hidden="true"><Sparkles size={14} /></span>
        <div className={styles.heading}>
          <b>Xem trước phía thí sinh</b>
          <small>Minh họa câu hỏi sau khi được tạo</small>
        </div>
        <span className={styles.mode}>{isAudio ? <Mic size={12} /> : <PencilLine size={12} />}{isAudio ? "Ghi âm" : "Văn bản"}</span>
      </header>

      <section className={styles.question}>
        <div className={styles.meta}><span>{questionTypeLabel || "Loại câu hỏi"}</span><span>Câu hỏi</span></div>
        <p className={prompt.trim() ? styles.prompt : styles.placeholder}>
          {prompt.trim() || "Nội dung câu hỏi sẽ hiển thị ở đây sau khi bạn nhập."}
        </p>
        {attachedText?.trim() && <p className={styles.prompt}>{attachedText.trim()}</p>}
        {(imageUrl || audioUrl || videoUrl) && <div className={styles.media}>
          {imageUrl && <img src={imageUrl} alt="Tư liệu hình ảnh đính kèm" />}
          {audioUrl && <audio controls preload="metadata" src={audioUrl} aria-label="Nghe tư liệu audio" />}
          {videoUrl && <video controls preload="metadata" src={videoUrl} aria-label="Xem tư liệu video" />}
        </div>}
        <div className={`${styles.response} ${isAudio ? styles.audioResponse : ""}`} aria-label={isAudio ? "Khu vực trả lời bằng ghi âm" : "Khu vực trả lời bằng văn bản"}>
          {isAudio ? <><span className={styles.mic}><Mic size={16} /></span><span><b>Bắt đầu ghi âm</b><small>Thí sinh sẽ ghi câu trả lời tại đây</small></span></> : <><span className={styles.answerLines} /><small>Thí sinh nhập câu trả lời tại đây</small></>}
        </div>
      </section>
    </aside>
  );
}

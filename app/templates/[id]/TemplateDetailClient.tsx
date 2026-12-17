"use client";

import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import ExamTemplateBuilder from "@/features/exam-builder/ExamTemplateBuilder";

export default function TemplateDetailClient({ templateId }: { templateId: number }) {
  return (
    <WorkspacePageFrame active="templates" title="Trình tạo template" hideSidebar hideTopbar>
      {() => <ExamTemplateBuilder templateId={templateId} />}
    </WorkspacePageFrame>
  );
}

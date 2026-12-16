export type SubjectCategory = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { subjects: number };
};
export type SubjectSummary = { id: number; code: string; name: string };
export type Subject = SubjectSummary & {
  categoryId: number | null;
  category: SubjectCategory | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count: { topics: number; units: number; examForms: number };
};
export type SubjectTopic = {
  id: number; subjectId: number; code: string; name: string; description: string | null;
  isActive: boolean; _count?: { units: number };
  units: SubjectUnit[];
};
export type SubjectUnit = {
  id: number; subjectId: number; unitNo: number; unitName: string; topicId: number | null;
  cloIds?: number[]; clos?: Array<{ id: number; code: string; name: string }>;
  _count?: { parts: number; items: number };
};
export type SubjectDetail = Subject & { topics: SubjectTopic[]; unassignedUnits: SubjectUnit[] };

export type Category = "수유" | "울음" | "수면" | "체온";
export type CareRecordInput =
  | { category: "수면"; start: Date; end: Date; memo: string }
  | { category: Exclude<Category, "수면">; date: Date; selection: string; value: string; memo: string };

export type CareRecord = {
  id: string;
  babyId: number;
  authorId: string;
  authorName?: string;
  voiceInputId?: number;
  createdAt: string;
  date: string;
  category: Category;
  title: string;
  value: string;
  time: string;
  note?: string;
  icon: string;
  editInput?: CareRecordInput;
  hasAmount?: boolean;
};

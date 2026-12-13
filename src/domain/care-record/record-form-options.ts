import type { Category } from "./care-record-data";

export const addableCategories = ["수유", "수면", "체온"] as const;
export type AddableCategory = typeof addableCategories[number];

export function isAddableCategory(category: Category | "전체"): category is AddableCategory {
  return category === "수유" || category === "수면" || category === "체온";
}

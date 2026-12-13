import { ApiError, request } from "../../global/api/sessionClient";
import type { Recommendation } from "./types";

export function fetchRecommendations(page = 0): Promise<Recommendation> {
  return request<Recommendation>(`/api/activities/recommendations?page=${page}`, { unwrapped: true }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) throw new Error("서버에서 활동 추천을 아직 제공하지 않아요.");
    throw error;
  });
}

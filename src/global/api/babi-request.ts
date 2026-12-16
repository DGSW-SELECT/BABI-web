const base = (import.meta.env.VITE_FAMILY_API_URL || "/family-api").replace(/\/$/, "");

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(base + path, init);
  if (response.status === 403 && !path.startsWith('/auth/')) {
    const isRead = !init.method || ['GET', 'HEAD'].includes(init.method.toUpperCase())
    if (!isRead && typeof window !== 'undefined') window.dispatchEvent(new Event(PERMISSION_DENIED_EVENT))
    throw new Error(isRead ? ACCESS_DENIED_MESSAGE : ACTION_DENIED_MESSAGE)
  }
  const body = await response.json().catch(() => null) as {
    success: boolean;
    message?: string;
    data: T;
  } | null;
  if (!response.ok || !body?.success) {
    throw new Error(body?.message || "요청에 실패했어요. (" + response.status + ")");
  }
  return body.data;
}

import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE, PERMISSION_DENIED_EVENT } from './sessionClient'


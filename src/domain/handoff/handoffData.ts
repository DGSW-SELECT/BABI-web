export type HandoffMessage = { sender: 'babi' | 'me'; texts: string[] }

export const handoffRecords = [
  { type: 'crying', name: '울음' },
  { type: 'sleep', name: '수면' },
  { type: 'temperature', name: '체온' },
  { type: 'feeding', name: '수유' },
] as const

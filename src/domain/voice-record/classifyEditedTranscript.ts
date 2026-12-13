import type { ParsedVoiceItem, VoiceItemType } from "./types";

const patterns: Record<VoiceItemType, RegExp> = {
  feeding: /수유|분유|모유|이유식|젖병|(?:먹었|먹였|먹였어|먹임)/,
  sleep: /수면|낮잠|잠들|잠들었|잠들기|잠을?\s*(?:잤|자기\s*시작|자는)|(?:방금|지금|부터)\s*잤|깨었|깼/,
  temperature: /체온|열이\s*(?:났|나|있)|\d{2}(?:\.\d+)?\s*(?:°\s*C|도)/i,
  cry: /울음|울었|울고|울기\s*시작|울기\s*시작했|울기\s*시작함/,
};

export function classifyEditedTranscript(transcript: string): ParsedVoiceItem[] {
  const items: ParsedVoiceItem[] = [];
  const clauses = transcript.split(/\n|[!?。]|\.(?!\d)|,\s*/);
  for (const clause of clauses) {
    const label = clause.trim();
    if (!label) continue;
    for (const type of Object.keys(patterns) as VoiceItemType[]) {
      if (patterns[type].test(label)) items.push({ type, label });
    }
  }
  return items;
}

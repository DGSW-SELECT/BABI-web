export interface ParsedVoiceItem {
  type: string;
  label: string;
}

export interface ParsedVoiceRecord {
  transcript: string;
  items: ParsedVoiceItem[];
  parsedAt?: string;
}

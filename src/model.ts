export interface InlineComment {
  id: string;
  filePath: string;      // relative to workspace root
  startLine: number;
  startChar: number;
  endLine: number;
  endChar: number;
  selectedText: string;
  text: string;
  timestamp: string;
  resolved: boolean;
  editedAt?: string;     // ISO string, set on inline edit
}

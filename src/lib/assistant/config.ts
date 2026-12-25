/** Whether the shopping assistant is switched on (safe to import anywhere on the server). */
export const DEFAULT_CHAT_MODEL = "gpt-4.1-mini";

export function isAssistantEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim()) && process.env.ASSISTANT_ENABLED !== "false";
}

export function chatModel(): string {
  return process.env.OPENAI_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL;
}

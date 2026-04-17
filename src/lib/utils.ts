/**
 * Strips common Markdown formatting from a string to provide a clean plain-text preview.
 */
export function stripMarkdown(text: string): string {
  if (!text) return "";
  
  return text
    // Remove headers (### Title)
    .replace(/^#+\s+/gm, '')
    // Remove bold/italic (**bold**, *italic*)
    .replace(/(\*\*|\*|__|_) /g, ' ')
    .replace(/ (\*\*|\*|__|_)/g, ' ')
    .replace(/^(\*\*|\*|__|_)/g, '')
    .replace(/(\*\*|\*|__|_)$/g, '')
    // Remove specific bold/italic markers without affecting words
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/\*/g, '')
    .replace(/_/g, '')
    // Remove links [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove code blocks and inline code
    .replace(/`{1,3}[^`]*`{1,3}/g, '')
    // Remove blockquotes
    .replace(/^\s*>\s+/gm, '')
    // Replace multiple newlines with a single space for preview
    .replace(/\n+/g, ' ')
    // Trim whitespace
    .trim();
}

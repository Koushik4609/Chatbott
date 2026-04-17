export function tryFixJSON(text) {
    text = text.trim();
    if (text.startsWith("```json")) text = text.replace(/^```json/, "");
    if (text.startsWith("```")) text = text.replace(/^```/, "");
    if (text.endsWith("```")) text = text.replace(/```$/, "");
    text = text.trim();
    
    try {
        return JSON.parse(text);
    } catch(e) {}
    
    // Auto-fix truncation
    if (!text.endsWith("]")) {
        const lastBracket = text.lastIndexOf("}");
        if (lastBracket !== -1) {
            text = text.substring(0, lastBracket + 1) + "\n]";
            try { return JSON.parse(text); } catch(e) {}
        }
    }
    throw new Error("Could not parse");
}

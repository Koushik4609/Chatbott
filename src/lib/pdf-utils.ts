import * as pdfjs from 'pdfjs-dist';

// Use the bundled modern minified worker from cdnjs, ensuring it matches 
// the exact version. This bypasses Vercel/Brave origin blocking.
// Using local worker rather than CDN to avoid network fetch delays
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
).toString();

/**
 * Extracts text content from a PDF file provided as a Uint8Array.
 */
export async function extractTextFromPdf(data: Uint8Array | string): Promise<string> {
    try {
        let uint8Array: Uint8Array;
        
        if (typeof data === 'string') {
            // Handle legacy base64 if needed, but arrayBuffer is preferred
            const binaryData = atob(data);
            uint8Array = new Uint8Array(binaryData.length);
            for (let i = 0; i < binaryData.length; i++) {
                uint8Array[i] = binaryData.charCodeAt(i);
            }
        } else {
            uint8Array = data;
        }

        const loadingTask = pdfjs.getDocument({ data: uint8Array });
        const pdf = await loadingTask.promise;
        let fullText = '';

        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            
            // Filter and join text items carefully to preserve spacing
            const pageText = textContent.items
                .map(item => ('str' in item ? (item as { str: string }).str : ''))
                .filter(str => str.trim().length > 0)
                .join(' ');
                
            if (pageText.trim()) {
                fullText += `[Page ${i}]\n${pageText}\n\n`;
            }
        }

        if (!fullText.trim()) {
            throw new Error("No readable text found in PDF.");
        }

        return fullText.trim();
    } catch (error) {
        console.error("Error extracting text from PDF:", error);
        throw error;
    }
}

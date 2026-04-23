const fullText = `Awesome job. Let's do the next one.
<review>Awesome answer right there</review>
<score>9.5</score>
<question>Explain how gravity works conceptually?</question>
`

let displayBase = fullText.replace(/<think>[\s\S]*?<\/think>/gi, '');

const cleanText = displayBase
    .replace(/<\/?(review|question|score)>/gi, ' ')
    .replace(/<score>[\s\S]*?<\/score>/gi, '')
    .replace(/###|[*_`~]/g, '')
    .trim();
console.log("CLEAN TEXT:");
console.log(cleanText);

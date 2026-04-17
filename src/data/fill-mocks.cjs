const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'exams-db.json');
let data = {};
if (fs.existsSync(dbPath)) {
    data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
}

const mockCategories = ['C++', 'Java', 'Python', 'DBMS'];
for (const cat of mockCategories) {
    if (!data[cat] || data[cat].length === 0) {
        data[cat] = [
            {
                question: `Which of the following describes ${cat} best?`,
                options: ["A fruit", "A programming language/concept", "A vehicle", "An animal"],
                correctIndex: 1,
                explanationRight: `Yes, ${cat} is widely used in technology.`,
                explanationWrong: "Oops, that is not correct. It relates to tech."
            },
            {
                question: `What is a primary defining feature of ${cat}?`,
                options: ["It runs on diesel", "Object Oriented / Structured Data", "It requires daily watering", "It can fly"],
                correctIndex: 1,
                explanationRight: "Correct, it revolves around data/objects.",
                explanationWrong: "Actually, it's about software engineering."
            },
            {
                question: "Which of the following is true?",
                options: ["1 + 1 = 3", "2 * 2 = 5", "This is an example tough question.", "None of the above"],
                correctIndex: 2,
                explanationRight: "Correct, this is a placeholder.",
                explanationWrong: "Incorrect. The correct answer was option 3."
            }
        ];
    }
}

fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
console.log("Mock data injected!");

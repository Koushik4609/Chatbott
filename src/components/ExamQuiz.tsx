import { useState } from 'react';
import { ArrowLeft, CheckCircle, XCircle, Trophy } from 'lucide-react';
import examDataAny from '../data/exams-db.json';

// Type assertion for the imported JSON
const examData: Record<string, ExamQuestion[]> = examDataAny;

export interface ExamQuestion {
    question: string;
    options: string[];
    correctIndex: number;
    explanationRight: string;
    explanationWrong: string;
}

interface ExamQuizProps {
    subject: string;
    onClose: () => void;
    onComplete: () => void;
}

export function ExamQuiz({ subject, onClose, onComplete }: ExamQuizProps) {
    const questions: ExamQuestion[] = examData[subject] || [];
    const [currentIndex, setCurrentIndex] = useState(0);
    const [selectedOption, setSelectedOption] = useState<number | null>(null);
    const [showExplanation, setShowExplanation] = useState(false);
    const [score, setScore] = useState(0);
    const [isFinished, setIsFinished] = useState(false);

    if (questions.length === 0) {
        return (
            <div className="exam-quiz-container">
                <button className="back-btn" onClick={onClose}><ArrowLeft size={16} /> Back</button>
                <div className="empty-state" style={{ marginTop: '2rem' }}>
                    <h3>No Questions Found</h3>
                    <p>Could not load questions for {subject}.</p>
                </div>
            </div>
        );
    }

    if (isFinished) {
        const percentage = Math.round((score / questions.length) * 100);
        return (
            <div className="exam-quiz-container">
                <button className="back-btn" onClick={onClose}><ArrowLeft size={16} /> Back to Exams</button>
                <div className="exam-results">
                    <Trophy size={64} style={{ color: 'var(--brand-primary)', marginBottom: '1rem' }} />
                    <h2>Quiz Completed!</h2>
                    <p className="score-text">You scored {score} out of {questions.length} ({percentage}%)</p>
                    <div className="result-actions">
                        <button className="primary-btn" onClick={() => {
                            setCurrentIndex(0);
                            setScore(0);
                            setIsFinished(false);
                            setSelectedOption(null);
                            setShowExplanation(false);
                        }}>Retake Quiz</button>
                    </div>
                </div>
            </div>
        );
    }

    const currentQ = questions[currentIndex];
    const isCorrect = selectedOption === currentQ.correctIndex;

    const handleOptionSelect = (index: number) => {
        if (showExplanation) return; // Prevent changing answer after selection
        setSelectedOption(index);
        setShowExplanation(true);
        if (index === currentQ.correctIndex) {
            setScore(prev => prev + 1);
        }
    };

    const handleNextQuestion = () => {
        if (currentIndex < questions.length - 1) {
            setCurrentIndex(prev => prev + 1);
            setSelectedOption(null);
            setShowExplanation(false);
        } else {
            setIsFinished(true);
            onComplete();
        }
    };

    return (
        <div className="exam-quiz-container">
            <div className="exam-header flex justify-between align-center" style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button className="back-btn" onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.5rem' }}>
                    <ArrowLeft size={16} /> Exit Quiz
                </button>
                <div className="exam-progress">
                    Question {currentIndex + 1} / {questions.length} | Score: {score}
                </div>
            </div>

            <div className="exam-question-card" style={{ background: 'var(--bg-secondary)', padding: '2rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                <h3 className="question-text" style={{ fontSize: '1.25rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                    {currentQ.question}
                </h3>

                <div className="options-list" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {currentQ.options.map((opt, i) => {
                        let btnClass = "option-btn";
                        if (showExplanation) {
                            if (i === currentQ.correctIndex) btnClass += " correct";
                            else if (i === selectedOption) btnClass += " incorrect";
                            else btnClass += " disabled";
                        }

                        return (
                            <button 
                                key={i}
                                className={btnClass}
                                onClick={() => handleOptionSelect(i)}
                                disabled={showExplanation}
                                style={{
                                    textAlign: 'left',
                                    padding: '1rem',
                                    borderRadius: '8px',
                                    border: '1px solid var(--border-color)',
                                    background: 'var(--bg-primary)',
                                    cursor: showExplanation ? 'default' : 'pointer',
                                    transition: 'all 0.2s',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center'
                                }}
                            >
                                <span>{opt}</span>
                                {showExplanation && i === currentQ.correctIndex && <CheckCircle size={20} color="var(--success-color, #10b981)" />}
                                {showExplanation && i === selectedOption && i !== currentQ.correctIndex && <XCircle size={20} color="var(--error-color, #ef4444)" />}
                            </button>
                        );
                    })}
                </div>

                {showExplanation && (
                    <div className={`explanation-box ${isCorrect ? 'correct-bg' : 'wrong-bg'}`} style={{
                        marginTop: '2rem',
                        padding: '1.5rem',
                        borderRadius: '8px',
                        background: isCorrect ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        border: `1px solid ${isCorrect ? 'var(--success-color, #10b981)' : 'var(--error-color, #ef4444)'}`
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontWeight: 600, color: isCorrect ? 'var(--success-color, #10b981)' : 'var(--error-color, #ef4444)' }}>
                            {isCorrect ? <CheckCircle size={18} /> : <XCircle size={18} />}
                            {isCorrect ? "Correct!" : "Incorrect"}
                        </div>
                        <p style={{ lineHeight: '1.5', color: 'var(--text-primary)' }}>
                            {isCorrect ? currentQ.explanationRight : currentQ.explanationWrong}
                        </p>
                        
                        <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'flex-end' }}>
                            <button className="primary-btn" onClick={handleNextQuestion} style={{ padding: '0.75rem 1.5rem', background: 'var(--brand-primary)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 500 }}>
                                {currentIndex < questions.length - 1 ? 'Next Question' : 'Finish Quiz'}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

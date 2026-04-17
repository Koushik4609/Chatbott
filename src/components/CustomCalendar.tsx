import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CustomCalendarProps {
    onSelectDate: (date: string) => void;
    selectedDate: string;
}

export function CustomCalendar({ onSelectDate, selectedDate }: CustomCalendarProps) {
    const [currentMonth, setCurrentMonth] = useState(new Date());

    const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

    const renderHeader = () => {
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        return (
            <div className="calendar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <button onClick={() => setCurrentMonth(new Date(currentMonth.setMonth(currentMonth.getMonth() - 1)))} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                    <ChevronLeft size={20} />
                </button>
                <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>{monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}</h3>
                <button onClick={() => setCurrentMonth(new Date(currentMonth.setMonth(currentMonth.getMonth() + 1)))} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                    <ChevronRight size={20} />
                </button>
            </div>
        );
    };

    const renderDays = () => {
        const days = [];
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const numDays = daysInMonth(year, month);
        const startDay = firstDayOfMonth(year, month);

        // Header days
        const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const header = weekDays.map(day => (
            <div key={day} style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, padding: '0.5rem' }}>{day}</div>
        ));

        // Padding for first week
        for (let i = 0; i < startDay; i++) {
            days.push(<div key={`empty-${i}`} style={{ padding: '0.5rem' }}></div>);
        }

        // Actual days
        for (let d = 1; d <= numDays; d++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const isSelected = selectedDate === dateStr;
            const isToday = new Date().toISOString().split('T')[0] === dateStr;

            days.push(
                <button
                    key={d}
                    onClick={() => onSelectDate(dateStr)}
                    style={{
                        padding: '0.5rem',
                        aspectRatio: '1',
                        borderRadius: '50%',
                        border: isSelected ? '1px solid var(--brand-primary)' : '1px solid transparent',
                        background: isSelected ? 'rgba(0, 122, 255, 0.1)' : 'transparent',
                        color: isSelected ? 'var(--brand-primary)' : (isToday ? 'var(--text-primary)' : 'var(--text-secondary)'),
                        cursor: 'pointer',
                        fontWeight: isToday ? 700 : 400,
                        fontSize: '0.9rem',
                        transition: 'all 0.2s',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative'
                    }}
                >
                    {d}
                    {isToday && !isSelected && <div style={{ position: 'absolute', bottom: '2px', width: '4px', height: '4px', background: 'var(--brand-primary)', borderRadius: '50%' }}></div>}
                </button>
            );
        }

        return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
                {header}
                {days}
            </div>
        );
    };

    return (
        <div className="custom-calendar-container" style={{ 
            background: 'var(--bg-secondary)', 
            padding: '1.5rem', 
            borderRadius: '16px', 
            border: '1px solid var(--border-color)',
            userSelect: 'none',
            width: '100%'
        }}>
            {renderHeader()}
            {renderDays()}
        </div>
    );
}

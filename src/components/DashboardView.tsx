import { Trophy, Zap, Target, Award, BarChart3, Clock, TrendingUp } from 'lucide-react';

export interface DashboardStats {
    streak: number;
    timeSpent: number;
    topicsMastered: number;
    flashcardsDone: number;
    vivaSessions: number;
    weeklyActivity: { day: string; hours: number }[];
}

interface DashboardViewProps {
    xp: number;
    level: number;
    stats: DashboardStats;
}

export function DashboardView({ xp, level, stats }: DashboardViewProps) {
    const nextLevelXp = level * 500;
    const progressPercent = (xp / nextLevelXp) * 100;

    const displayStats = [
        { label: 'Time Spent', value: `${stats.timeSpent.toFixed(1)}h`, icon: Clock, color: '#3b82f6' },
        { label: 'Topics Mastered', value: stats.topicsMastered.toString(), icon: Target, color: '#10b981' },
        { label: 'Flashcards Done', value: stats.flashcardsDone.toString(), icon: Zap, color: '#f59e0b' },
        { label: 'Viva Sessions', value: stats.vivaSessions.toString(), icon: Award, color: '#8b5cf6' }
    ];

    return (
        <div className="view-container" style={{ padding: '2rem', overflowY: 'auto' }}>
            <div className="dashboard-header" style={{ marginBottom: '2.5rem' }}>
                <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>Your Progress</h1>
                <p style={{ color: 'var(--text-secondary)' }}>Keep up the great work! You're in the top 10% of students this week.</p>
            </div>

            <div className="dashboard-grid" style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', 
                gap: '2rem',
                marginBottom: '2rem'
            }}>
                {/* Level Card */}
                <div className="dash-card primary" style={{ 
                    background: 'linear-gradient(135deg, #007aff, #0051ff)', 
                    padding: '2rem', 
                    borderRadius: '24px', 
                    color: 'white',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    minHeight: '200px',
                    boxShadow: '0 20px 40px rgba(0, 122, 255, 0.3)'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                            <span style={{ fontSize: '0.9rem', opacity: 0.8 }}>Current Level</span>
                            <h2 style={{ fontSize: '2.5rem', fontWeight: 800 }}>Level {level}</h2>
                        </div>
                        <Trophy size={40} style={{ opacity: 0.5 }} />
                    </div>
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                            <span>XP: {xp} / {nextLevelXp}</span>
                            <span>{Math.round(progressPercent)}%</span>
                        </div>
                        <div style={{ height: '8px', background: 'rgba(255,255,255,0.2)', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${progressPercent}%`, background: 'white', borderRadius: '4px' }}></div>
                        </div>
                    </div>
                </div>

                {/* Streak Card */}
                <div className="dash-card secondary" style={{ 
                    background: 'var(--bg-secondary)', 
                    padding: '2rem', 
                    borderRadius: '24px', 
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '2rem'
                }}>
                    <div style={{ 
                        width: '80px', 
                        height: '80px', 
                        background: 'rgba(255, 149, 0, 0.1)', 
                        borderRadius: '20px', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center',
                        color: '#ff9500'
                    }}>
                        <Zap size={40} fill="#ff9500" />
                    </div>
                    <div>
                        <h2 style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.streak} Day Streak</h2>
                        <p style={{ color: 'var(--text-secondary)' }}>You're on fire! 2 more days to reach a 1-week streak.</p>
                    </div>
                </div>
            </div>

            {/* Quick Stats Grid */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
                gap: '1.5rem',
                marginBottom: '2.5rem'
            }}>
                {displayStats.map((stat, i) => (
                    <div key={i} style={{ 
                        background: 'var(--bg-secondary)', 
                        padding: '1.5rem', 
                        borderRadius: '20px', 
                        border: '1px solid var(--border-color)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1rem'
                    }}>
                        <div style={{ 
                            width: '40px', 
                            height: '40px', 
                            background: `${stat.color}15`, 
                            borderRadius: '10px', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center',
                            color: stat.color
                        }}>
                            <stat.icon size={20} />
                        </div>
                        <div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>{stat.label}</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{stat.value}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Chart Area Placeholder */}
            <div style={{ 
                background: 'var(--bg-secondary)', 
                padding: '2rem', 
                borderRadius: '24px', 
                border: '1px solid var(--border-color)',
                marginBottom: '2rem'
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <BarChart3 size={20} color="var(--brand-primary)" />
                        Weekly Study Activity
                    </h3>
                    <TrendingUp size={20} color="#10b981" />
                </div>
                
                <div style={{ 
                    display: 'flex', 
                    alignItems: 'flex-end', 
                    justifyContent: 'space-between', 
                    height: '200px',
                    padding: '0 1rem'
                }}>
                    {stats.weeklyActivity.map((d, i) => (
                        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', width: '40px' }}>
                            <div style={{ 
                                width: '100%', 
                                height: `${(d.hours / 6) * 150}px`, 
                                background: d.hours > 0 ? 'var(--brand-primary)' : 'rgba(255,255,255,0.05)', 
                                borderRadius: '6px',
                                transition: 'height 1s ease-out'
                            }}></div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{d.day}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

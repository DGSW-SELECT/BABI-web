import { useLocation, useNavigate } from 'react-router'
import './CalendarTabs.css'

type CalendarTab = 'schedule' | 'growth' | 'vaccination'

const calendarTabs: { key: CalendarTab; label: string }[] = [
  { key: 'schedule', label: '달력' },
  { key: 'growth', label: '성장 기록' },
  { key: 'vaccination', label: '예방 접종' },
]

export default function CalendarTabs() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const selectedTab = pathname.startsWith('/vaccination') ? 'vaccination' : pathname.startsWith('/growth') ? 'growth' : 'schedule'

  function changeTab(nextTab: CalendarTab) {
    if (nextTab === selectedTab) return
    const currentIndex = calendarTabs.findIndex((tab) => tab.key === selectedTab)
    const nextIndex = calendarTabs.findIndex((tab) => tab.key === nextTab)
    document.documentElement.setAttribute('data-calendar-tab-direction', nextIndex > currentIndex ? 'next' : 'previous')
    navigate('/' + nextTab, { viewTransition: !window.matchMedia('(prefers-reduced-motion: reduce)').matches })
  }

  return (
    <nav className="mobile-calendar-tabs" aria-label="캘린더 메뉴">
      {calendarTabs.map((tab) => (
        <button key={tab.key} type="button" onClick={() => changeTab(tab.key)}
                    aria-current={tab.key === selectedTab ? 'page' : undefined}
          style={tab.key === selectedTab ? { viewTransitionName: 'calendar-selected-tab' } : undefined}>
          {tab.label}
        </button>
      ))}
    </nav>
  )
}

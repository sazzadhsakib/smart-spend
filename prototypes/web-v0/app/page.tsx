"use client"

import { useState } from "react"
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  CircleHelp,
  CreditCard,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MoreHorizontal,
  PiggyBank,
  Plus,
  ReceiptText,
  Search,
  Settings2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react"

const transactions = [
  { merchant: "Whole Foods Market", category: "Groceries", date: "Today, 10:42 AM", amount: "-$67.32", color: "mint", icon: "W" },
  { merchant: "Netflix", category: "Entertainment", date: "Yesterday, 8:00 PM", amount: "-$15.99", color: "pink", icon: "N" },
  { merchant: "Uber", category: "Transport", date: "Yesterday, 6:24 PM", amount: "-$24.00", color: "blue", icon: "U" },
  { merchant: "The Daily Grind", category: "Food & Drink", date: "Mon, 9:12 AM", amount: "-$5.80", color: "amber", icon: "D" },
]

const navItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Transactions", icon: ReceiptText },
  { label: "Budgets", icon: PiggyBank },
  { label: "Insights", icon: Lightbulb },
]

export default function SmartSpendPrototype() {
  const [active, setActive] = useState("Overview")
  const [mobileNav, setMobileNav] = useState(false)

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="app-shell">
        <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
          <div className="sidebar-top">
            <div className="brand-mark"><Sparkles size={17} /></div>
            <span className="brand-name">smart<span>spend</span></span>
            <button className="mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={18} /></button>
          </div>

          <div className="workspace-switcher">
            <div className="workspace-avatar">JD</div>
            <div><p className="eyebrow">Personal space</p><p className="workspace-name">Jordan&apos;s finances</p></div>
            <ChevronDown size={15} className="muted-icon" />
          </div>

          <nav className="primary-nav" aria-label="Primary navigation">
            <p className="nav-label">Workspace</p>
            {navItems.map(({ label, icon: Icon }) => (
              <button key={label} className={`nav-item ${active === label ? "active" : ""}`} onClick={() => { setActive(label); setMobileNav(false) }}>
                <Icon size={18} strokeWidth={active === label ? 2.2 : 1.8} /><span>{label}</span>
                {label === "Insights" && <span className="nav-dot" />}
              </button>
            ))}
          </nav>

          <div className="sidebar-bottom">
            <div className="sidebar-tip"><div className="tip-icon"><Sparkles size={15} /></div><p><strong>Smart tip</strong><br />Your subscriptions are up 12% this month.</p><ArrowUpRight size={14} /></div>
            <button className="nav-item"><Settings2 size={18} /><span>Settings</span></button>
            <button className="nav-item"><CircleHelp size={18} /><span>Help center</span></button>
            <div className="profile-row"><div className="profile-avatar">JD</div><div><p className="profile-name">Jordan Davis</p><p className="profile-email">jordan@example.com</p></div><MoreHorizontal size={17} className="muted-icon" /></div>
          </div>
        </aside>

        {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation overlay" />}

        <section className="content-area">
          <header className="topbar">
            <button className="mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={21} /></button>
            <div className="breadcrumb"><span>Workspace</span><span className="slash">/</span><strong>{active}</strong></div>
            <div className="topbar-actions"><button className="icon-button" aria-label="Search"><Search size={18} /></button><button className="icon-button notification" aria-label="Notifications"><Bell size={18} /><i /></button><div className="topbar-avatar">JD</div></div>
          </header>

          <div className="page-content">
            <div className="page-heading"><div><p className="eyebrow accent-label">Tuesday, August 12, 2025</p><h1>Good morning, Jordan.</h1><p className="subheading">Here&apos;s the clearest view of your money today.</p></div><button className="primary-button"><Plus size={17} /> Add transaction</button></div>

            <section className="hero-grid">
              <div className="balance-card">
                <div className="card-topline"><span>Available to spend</span><button className="soft-icon" aria-label="Balance options"><MoreHorizontal size={17} /></button></div>
                <p className="balance">$2,840<span>.50</span></p>
                <div className="balance-meta"><span className="positive"><TrendingUp size={14} /> 8.4%</span><span>vs. last month</span></div>
                <div className="balance-chart" aria-label="Spending trend chart"><svg viewBox="0 0 600 120" preserveAspectRatio="none"><path d="M0 93 C42 85, 62 102, 100 84 S155 74, 185 81 S236 45, 273 61 S318 54, 346 65 S380 36, 420 49 S464 26, 504 40 S555 16, 600 21" fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke"/><path d="M0 93 C42 85, 62 102, 100 84 S155 74, 185 81 S236 45, 273 61 S318 54, 346 65 S380 36, 420 49 S464 26, 504 40 S555 16, 600 21 V120 H0Z" fill="url(#area)" opacity=".38"/><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stopColor="currentColor"/><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs></svg></div>
                <div className="chart-labels"><span>Jul 14</span><span>Jul 21</span><span>Jul 28</span><span>Aug 4</span><span>Today</span></div>
              </div>
              <div className="ai-card"><div className="ai-orb"><Sparkles size={20} /></div><p className="eyebrow">SmartSpend AI</p><h2>You&apos;re on a good streak.</h2><p className="ai-copy">Your spending is <strong>14% lower</strong> than this time last month. At this pace, you&apos;ll have an extra $340 by the end of August.</p><button className="text-button">See your full insight <ArrowUpRight size={15} /></button><div className="ai-sparkline"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div></div>
            </section>

            <section className="stats-grid"><Stat label="Spent this month" value="$1,204.50" change="12.8% less" positive icon={<TrendingDown size={17} />} /><Stat label="Monthly budget" value="$3,000.00" change="$1,795.50 left" icon={<PiggyBank size={17} />} progress="40%" /><Stat label="Savings goal" value="$8,420.00" change="68% of goal" icon={<Wallet size={17} />} progress="68%" /></section>

            <section className="lower-grid">
              <div className="panel transactions-panel"><div className="panel-header"><div><h2>Recent transactions</h2><p>Everything that moved your money.</p></div><button className="outline-button">View all <ArrowUpRight size={14} /></button></div><div className="transaction-list">{transactions.map((transaction) => <div className="transaction" key={transaction.merchant}><div className={`merchant-icon ${transaction.color}`}>{transaction.icon}</div><div className="transaction-main"><strong>{transaction.merchant}</strong><span>{transaction.category} <i /> {transaction.date}</span></div><strong className="transaction-amount">{transaction.amount}</strong><button className="row-more" aria-label={`Options for ${transaction.merchant}`}><MoreHorizontal size={17} /></button></div>)}</div></div>
              <div className="panel budget-panel"><div className="panel-header"><div><h2>Budget health</h2><p>August spending by category.</p></div><button className="row-more" aria-label="Budget options"><MoreHorizontal size={17} /></button></div><div className="budget-total"><div><span>Monthly budget</span><strong>$3,000</strong></div><div className="budget-percent">40% used</div></div><div className="budget-bar"><span className="food" /><span className="transport" /><span className="home" /><span className="other" /></div><div className="legend"><span><i className="dot food-dot" />Food &amp; drink <strong>$481</strong></span><span><i className="dot transport-dot" />Transport <strong>$212</strong></span><span><i className="dot home-dot" />Home <strong>$340</strong></span><span><i className="dot other-dot" />Other <strong>$171</strong></span></div><button className="manage-button">Manage budgets <ArrowUpRight size={15} /></button></div>
            </section>
          </div>
        </section>
      </div>
    </main>
  )
}

function Stat({ label, value, change, icon, positive, progress }: { label: string; value: string; change: string; icon: React.ReactNode; positive?: boolean; progress?: string }) {
  return <div className="stat-card"><div className="stat-icon">{icon}</div><p>{label}</p><strong>{value}</strong><span className={positive ? "positive" : "stat-change"}>{positive && <TrendingDown size={13} />}{change}</span>{progress && <div className="mini-progress"><span style={{ width: progress }} /></div>}</div>
}

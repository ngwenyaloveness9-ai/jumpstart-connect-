import React from "react";
import {
  Users,
  Layers3,
  MessageCircle,
  BriefcaseBusiness,
  UserPlus,
  Plus,
  CalendarDays,
  Activity,
  CheckCircle2,
  Circle,
  ArrowUpRight,
  ShieldCheck,
  Search,
  Bell,
  ChevronRight,
  Settings,
  BarChart3,
  Home,
  FolderKanban,
  MessagesSquare,
  ClipboardList,
  Clock3,
} from "lucide-react";

import "./overview.css";

const PROJECTS = [
  {
    name: "Innovation Hub",
    start: 12,
    width: 46,
    className: "gold",
  },
  {
    name: "PurifiTech – Smart Water",
    start: 31,
    width: 43,
    className: "purple",
  },
  {
    name: "PulseLogic",
    start: 49,
    width: 38,
    className: "blue",
  },
];

const ACTIVITY = [
  {
    title: "Naledi Dlamini joined the Marketing Workspace",
    time: "5 minutes ago",
  },
  {
    title: 'Project "Career Hub v2" was updated',
    time: "27 minutes ago",
  },
  {
    title: "New message in #leadership",
    time: "41 minutes ago",
  },
  {
    title: "A new Analytics workspace was created",
    time: "1 hour ago",
  },
];

const TASKS = [
  {
    title: "Finalize project plan for Career Hub v2",
    meta: "Due today",
    status: "High",
    completed: false,
  },
  {
    title: "Review and approve new workspace requests",
    meta: "Completed",
    status: "Done",
    completed: true,
  },
  {
    title: "Send team update on Q1 priorities",
    meta: "Due today",
    status: "Medium",
    completed: false,
  },
  {
    title: "Prepare analytics report",
    meta: "Due tomorrow",
    status: "Medium",
    completed: false,
  },
];

const CONVERSATIONS = [
  {
    initials: "ND",
    name: "Naledi Dlamini",
    text: "The onboarding materials are ready.",
    time: "10:24",
  },
  {
    initials: "KM",
    name: "Kabelo Maseko",
    text: "Can we sync on the project timeline today?",
    time: "09:58",
  },
  {
    initials: "PT",
    name: "Palesa Tlhabi",
    text: "Updated the workspace with the latest files.",
    time: "09:17",
  },
];

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("currentUser") || "{}");
  } catch {
    return {};
  }
}

function normalizeRole(user) {
  return String(
    user.role_name ||
      user.role ||
      (user.is_system_admin ? "System Admin" : "") ||
      "Employee"
  ).trim();
}

function StatCard({ icon: Icon, label, value, change, decorative }) {
  return (
    <article className="overview-stat-card">
      <div className="overview-stat-top">
        <div className="overview-stat-icon">
          <Icon size={22} />
        </div>

        <div>
          <p>{label}</p>
          <strong>{value}</strong>
        </div>
      </div>

      <div className="overview-stat-change">
        <ArrowUpRight size={14} />
        {change}
      </div>

      {decorative && (
        <div className="overview-stat-decoration">{decorative}</div>
      )}
    </article>
  );
}

function SectionHeading({ icon: Icon, title, action = "View All" }) {
  return (
    <div className="overview-panel-title">
      <div>
        <Icon size={19} />
        <span>{title}</span>
      </div>

      <button type="button">
        {action}
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

export default function OverviewPage() {
  const user = getCurrentUser();

  const role = normalizeRole(user);

  const firstName =
    user.first_name ||
    user.firstName ||
    user.name?.split(" ")[0] ||
    "there";

  const roleKey = role.toLowerCase();

  const canManageUsers =
    user.is_system_admin ||
    ["superadmin", "super admin", "admin", "system admin"].includes(roleKey);

  const canCreateWorkspace =
    canManageUsers ||
    roleKey.includes("manager") ||
    roleKey.includes("hr");

  const canCreateProject =
    canManageUsers ||
    roleKey.includes("manager");

  return (
    <div className="jc-overview-shell">
      <div className="jc-overview-glow glow-one" />
      <div className="jc-overview-glow glow-two" />

      <aside className="jc-overview-sidebar">
        <div className="jc-brand-block">
          <div className="jc-brand-mark">
            <span>J</span>
          </div>

          <div>
            <strong>Jumpstart Connect</strong>
            <p>Leaving No One Behind.</p>
          </div>
        </div>

        <nav className="jc-overview-nav">
          <button className="active">
            <Home size={17} />
            Overview
          </button>

          <button>
            <Users size={17} />
            People
          </button>

          <button>
            <Layers3 size={17} />
            Workspace
          </button>

          <button>
            <MessagesSquare size={17} />
            Communication
          </button>

          <button>
            <FolderKanban size={17} />
            Projects
          </button>

          <div className="jc-nav-divider" />

          <button>
            <BarChart3 size={17} />
            Reports
          </button>

          <button>
            <Settings size={17} />
            Settings
          </button>
        </nav>

        <div className="jc-role-card">
          <span>Current role</span>

          <strong>
            <ShieldCheck size={16} />
            {role}
          </strong>

          <small>
            Dashboard content is filtered according to your access level.
          </small>
        </div>
      </aside>

      <main className="jc-overview-main">
        <header className="jc-overview-header">
          <div>
            <h1>Overview</h1>
            <p>
              Welcome back to Jumpstart Connect. Here&apos;s what&apos;s
              happening across your organisation today.
            </p>
          </div>

          <div className="jc-header-actions">
            <button className="jc-round-action">
              <Search size={18} />
            </button>

            <button className="jc-round-action notification">
              <Bell size={18} />
              <span />
            </button>

            <div className="jc-profile-chip">
              <div className="jc-profile-avatar">
                {firstName.slice(0, 1).toUpperCase()}
              </div>

              <div>
                <strong>{firstName}</strong>
                <span>{role}</span>
              </div>
            </div>
          </div>
        </header>

        <section className="jc-africa-accent" aria-hidden="true">
          <div className="jc-africa-dots">AFRICA</div>
        </section>

        <section className="overview-stat-grid">
          <StatCard
            icon={Users}
            label="Employees"
            value="248"
            change="+12 this month"
            decorative="● ● ●"
          />

          <StatCard
            icon={Layers3}
            label="Workspaces"
            value="18"
            change="+2 new"
            decorative="▰"
          />

          <StatCard
            icon={MessageCircle}
            label="Messages"
            value="1,436"
            change="+278 today"
            decorative="◰"
          />

          <StatCard
            icon={BriefcaseBusiness}
            label="Projects"
            value="32"
            change="+4 in progress"
            decorative="▱"
          />
        </section>

        <section className="jc-quick-actions">
          {canManageUsers && (
            <button>
              <UserPlus size={18} />
              Invite User
            </button>
          )}

          {canCreateWorkspace && (
            <button>
              <Layers3 size={18} />
              Create Workspace
            </button>
          )}

          <button>
            <MessageCircle size={18} />
            New Message
          </button>

          {canCreateProject && (
            <button>
              <BriefcaseBusiness size={18} />
              Add Project
            </button>
          )}
        </section>

        <section className="jc-overview-three-column">
          <article className="jc-overview-panel activity-panel">
            <SectionHeading icon={Activity} title="Recent Activity" />

            <div className="jc-activity-list">
              {ACTIVITY.map((item, index) => (
                <div className="jc-activity-item" key={item.title}>
                  <div className="jc-activity-line">
                    <span />
                    {index < ACTIVITY.length - 1 && <i />}
                  </div>

                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.time}</small>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="jc-overview-panel tasks-panel">
            <SectionHeading icon={CheckCircle2} title="Today's Tasks" />

            <div className="jc-task-list">
              {TASKS.map((task) => (
                <div className="jc-task-item" key={task.title}>
                  {task.completed ? (
                    <CheckCircle2 className="completed" size={18} />
                  ) : (
                    <Circle size={18} />
                  )}

                  <div>
                    <strong>{task.title}</strong>
                    <small>{task.meta}</small>
                  </div>

                  <span
                    className={`jc-task-tag ${task.status
                      .toLowerCase()
                      .replace(" ", "-")}`}
                  >
                    {task.status}
                  </span>
                </div>
              ))}
            </div>
          </article>

          <article className="jc-overview-panel messages-panel">
            <SectionHeading icon={MessageCircle} title="Communication" />

            <div className="jc-conversation-list">
              {CONVERSATIONS.map((conversation) => (
                <div className="jc-conversation" key={conversation.name}>
                  <div className="jc-conversation-avatar">
                    {conversation.initials}
                  </div>

                  <div>
                    <strong>{conversation.name}</strong>
                    <p>{conversation.text}</p>
                  </div>

                  <time>{conversation.time}</time>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className="jc-overview-bottom-grid">
          <article className="jc-overview-panel jc-calendar-panel">
            <SectionHeading
              icon={CalendarDays}
              title="Projects & Calendar"
              action="Timeline"
            />

            <div className="jc-calendar-days">
              <span />
              <span>Mon 19</span>
              <span>Tue 20</span>
              <span>Wed 21</span>
              <span>Thu 22</span>
              <span>Fri 23</span>
            </div>

            <div className="jc-project-timeline">
              {PROJECTS.map((project) => (
                <div className="jc-project-row" key={project.name}>
                  <div>
                    <span className={`jc-project-dot ${project.className}`} />
                    {project.name}
                  </div>

                  <div className="jc-project-track">
                    <span
                      className={project.className}
                      style={{
                        marginLeft: `${project.start}%`,
                        width: `${project.width}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="jc-overview-panel jc-system-panel">
            <SectionHeading
              icon={Layers3}
              title="System Snapshot"
              action="All Systems Operational"
            />

            <div className="jc-system-content">
              <div className="jc-health-circle">
                <div>
                  <strong>92%</strong>
                  <span>Healthy</span>
                </div>
              </div>

              <div className="jc-system-metrics">
                <div>
                  <Users size={16} />
                  <span>User Activity</span>
                  <strong>High</strong>
                </div>

                <div>
                  <Layers3 size={16} />
                  <span>Workspace Usage</span>
                  <strong>87%</strong>
                </div>

                <div>
                  <Activity size={16} />
                  <span>System Performance</span>
                  <strong>Stable</strong>
                </div>

                {canManageUsers && (
                  <div>
                    <ShieldCheck size={16} />
                    <span>Access Control</span>
                    <strong>{role}</strong>
                  </div>
                )}
              </div>
            </div>
          </article>
        </section>

        <footer className="jc-overview-footer">
          <Clock3 size={14} />
          Live organisational overview
        </footer>
      </main>
    </div>
  );
}

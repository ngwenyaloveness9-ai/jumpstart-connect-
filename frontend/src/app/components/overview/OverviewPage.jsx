import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Layers3,
  MessageCircle,
  BriefcaseBusiness,
  UserPlus,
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
  Clock3,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import { projectsApi } from "../../services/projectsApi";
import { messageApi } from "../../services/messageApi";
import { usersApi } from "../../services/usersApi";

import logo from "../../../assets/images/jumpstart-logo.webp";

import "./overview.css";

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

function asArray(value, candidates = []) {
  if (Array.isArray(value)) return value;

  for (const key of candidates) {
    if (Array.isArray(value?.[key])) return value[key];
  }

  if (Array.isArray(value?.results)) return value.results;

  return [];
}

function toDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function sameDay(a, b) {
  if (!a || !b) return false;

  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function relativeTime(value) {
  const date = toDate(value);

  if (!date) return "";

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000)
  );

  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  }

  const days = Math.floor(hours / 24);

  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function displayDate(value) {
  const date = toDate(value);

  if (!date) return "No date";

  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
  });
}

function getTaskStatus(task) {
  return String(task?.status || "").trim().toLowerCase();
}

function taskDone(task) {
  return ["done", "completed", "complete"].includes(getTaskStatus(task));
}

function getAssigneeId(task) {
  return (
    task?.assignee_id ??
    task?.assignee?.id ??
    task?.assigned_to_id ??
    task?.assigned_to?.id ??
    null
  );
}

function threadName(thread) {
  return (
    thread?.name ||
    thread?.display_name ||
    thread?.contact_name ||
    thread?.partner_name ||
    thread?.other_user?.name ||
    thread?.other_user?.full_name ||
    thread?.sender_name ||
    thread?.user_name ||
    "Conversation"
  );
}

function threadMessage(thread) {
  const last = thread?.last_message;

  if (typeof last === "string") return last;

  return (
    last?.message ||
    last?.body ||
    thread?.message ||
    thread?.preview ||
    "Open conversation"
  );
}

function threadTime(thread) {
  return (
    thread?.last_message?.timestamp ||
    thread?.last_message?.created_at ||
    thread?.timestamp ||
    thread?.updated_at ||
    thread?.created_at ||
    null
  );
}

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function projectProgress(project) {
  const total = Number(project?.task_count || 0);
  const completed = Number(project?.completed_task_count || 0);

  if (!total) return 0;

  return Math.max(0, Math.min(100, Math.round((completed / total) * 100)));
}

function buildTimeline(projects) {
  const dated = projects
    .map((project) => {
      const start = toDate(project.start_date);
      const end = toDate(project.end_date) || start;

      return { project, start, end };
    })
    .filter((item) => item.start);

  if (!dated.length) {
    return projects.slice(0, 3).map((project) => ({
      project,
      left: 0,
      width: Math.max(projectProgress(project), 4),
    }));
  }

  const min = Math.min(...dated.map((item) => item.start.getTime()));
  const max = Math.max(
    ...dated.map((item) => (item.end || item.start).getTime())
  );

  const span = Math.max(max - min, 86400000);

  return dated.slice(0, 3).map(({ project, start, end }) => {
    const left = ((start.getTime() - min) / span) * 100;
    const width =
      (((end || start).getTime() - start.getTime()) / span) * 100;

    return {
      project,
      left: Math.max(0, Math.min(94, left)),
      width: Math.max(6, Math.min(100 - left, width || 8)),
    };
  });
}

function StatCard({
  icon: Icon,
  label,
  value,
  caption,
  loading,
}) {
  return (
    <article className="overview-stat-card">
      <div className="overview-stat-top">
        <div className="overview-stat-icon">
          <Icon size={22} />
        </div>

        <div>
          <p>{label}</p>
          <strong>{loading ? "Ã¢â‚¬â€" : value}</strong>
        </div>
      </div>

      <div className="overview-stat-change">
        <ArrowUpRight size={14} />
        {caption}
      </div>
    </article>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  action = "View All",
  onAction,
}) {
  return (
    <div className="overview-panel-title">
      <div>
        <Icon size={19} />
        <span>{title}</span>
      </div>

      {onAction && (
        <button type="button" onClick={onAction}>
          {action}
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  );
}

export default function OverviewPage() {
  const navigate = useNavigate();

  const currentUser = useMemo(() => getCurrentUser(), []);

  const role = normalizeRole(currentUser);
  const roleKey = role.toLowerCase();

  const firstName =
    currentUser.first_name ||
    currentUser.firstName ||
    currentUser.name?.split(" ")[0] ||
    "User";

  const isHR =
    roleKey === "hr" ||
    roleKey.includes("human resources") ||
    roleKey.includes("human resource");

  const isAdministrator =
    Boolean(currentUser.is_system_admin) ||
    [
      "superadmin",
      "super admin",
      "admin",
      "administrator",
      "system admin",
      "system administrator",
    ].includes(roleKey);

  const isManager =
    roleKey.includes("manager") ||
    roleKey.includes("department head") ||
    roleKey.includes("team leader");

  const canManageUsers = isHR || isAdministrator;
  const canManageWorkspaces = isHR || isAdministrator;
  const canCreateProjects = isAdministrator || isManager;

  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [errors, setErrors] = useState([]);

  const [people, setPeople] = useState([]);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [threads, setThreads] = useState([]);
  const [calendarItems, setCalendarItems] = useState([]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrors([]);

    const requests = [
      canManageUsers ? usersApi.list() : projectsApi.members(),
      projectsApi.list(),
      projectsApi.tasks(),
      currentUser.id
        ? messageApi.getGroups(currentUser.id)
        : Promise.resolve({ groups: [] }),
      currentUser.id
        ? messageApi.getThreads(currentUser.id)
        : Promise.resolve({ inbox: [] }),
      projectsApi.calendar(),
    ];

    const [
      peopleResult,
      projectsResult,
      tasksResult,
      groupsResult,
      threadsResult,
      calendarResult,
    ] = await Promise.allSettled(requests);

    const nextErrors = [];

    if (peopleResult.status === "fulfilled") {
      setPeople(
        asArray(peopleResult.value, [
          "users",
          "members",
          "employees",
          "people",
        ])
      );
    } else {
      setPeople([]);
      nextErrors.push("People");
    }

    if (projectsResult.status === "fulfilled") {
      setProjects(
        asArray(projectsResult.value, ["projects"])
      );
    } else {
      setProjects([]);
      nextErrors.push("Projects");
    }

    if (tasksResult.status === "fulfilled") {
      setTasks(asArray(tasksResult.value, ["tasks"]));
    } else {
      setTasks([]);
      nextErrors.push("Tasks");
    }

    if (groupsResult.status === "fulfilled") {
      setWorkspaces(
        asArray(groupsResult.value, [
          "groups",
          "workspaces",
        ]).filter(
          (group) => group?.access !== "limited"
        )
      );
    } else {
      setWorkspaces([]);
      nextErrors.push("Workspaces");
    }

    if (threadsResult.status === "fulfilled") {
      setThreads(
        asArray(threadsResult.value, [
          "inbox",
          "threads",
          "conversations",
          "messages",
        ])
      );
    } else {
      setThreads([]);
      nextErrors.push("Messages");
    }

    if (calendarResult.status === "fulfilled") {
      setCalendarItems(
        asArray(calendarResult.value, [
          "events",
          "calendar",
          "items",
          "projects",
        ])
      );
    } else {
      setCalendarItems([]);
      nextErrors.push("Calendar");
    }

    setErrors(nextErrors);
    setLastUpdated(new Date());
    setLoading(false);
  }, [canManageUsers, currentUser.id]);

  useEffect(() => {
    void loadOverview();

    const timer = window.setInterval(
      loadOverview,
      30000
    );

    return () => window.clearInterval(timer);
  }, [loadOverview]);

  const unreadMessages = useMemo(() => {
    return threads.reduce((total, thread) => {
      if (typeof thread?.unread_count === "number") {
        return total + thread.unread_count;
      }

      return total + (thread?.unread ? 1 : 0);
    }, 0);
  }, [threads]);

  const workspaceUnread = useMemo(
    () =>
      workspaces.reduce(
        (total, group) =>
          total + Number(group?.unread_count || 0),
        0
      ),
    [workspaces]
  );

  const messageCount =
    unreadMessages + workspaceUnread;

  const today = new Date();

  const todaysTasks = useMemo(() => {
    const mine = tasks.filter((task) => {
      const assigneeId = getAssigneeId(task);

      if (!currentUser.id || !assigneeId) {
        return true;
      }

      return Number(assigneeId) === Number(currentUser.id);
    });

    return mine
      .filter((task) => {
        const due = toDate(
          task?.due_date ||
            task?.deadline ||
            task?.due_at
        );

        return due && sameDay(due, today);
      })
      .sort((a, b) => {
        return (
          Number(taskDone(a)) -
          Number(taskDone(b))
        );
      })
      .slice(0, 4);
  }, [tasks, currentUser.id]);

  const openTaskCount = useMemo(
    () => tasks.filter((task) => !taskDone(task)).length,
    [tasks]
  );

  const completedTaskCount = useMemo(
    () => tasks.filter(taskDone).length,
    [tasks]
  );

  const completionRate = tasks.length
    ? Math.round((completedTaskCount / tasks.length) * 100)
    : 0;

  const recentConversations = useMemo(() => {
    return [...threads]
      .sort((a, b) => {
        const aDate = toDate(threadTime(a))?.getTime() || 0;
        const bDate = toDate(threadTime(b))?.getTime() || 0;

        return bDate - aDate;
      })
      .slice(0, 3);
  }, [threads]);

  const recentActivity = useMemo(() => {
    const activity = [];

    projects.forEach((project) => {
      const date =
        project.updated_at ||
        project.created_at;

      if (date) {
        activity.push({
          type: "project",
          title: `Project updated: ${
            project.name ||
            project.title ||
            "Project"
          }`,
          date,
        });
      }
    });

    tasks.forEach((task) => {
      const date =
        task.updated_at ||
        task.created_at;

      if (date) {
        activity.push({
          type: "task",
          title: `${
            taskDone(task)
              ? "Task completed"
              : "Task updated"
          }: ${task.title || "Task"}`,
          date,
        });
      }
    });

    threads.forEach((thread) => {
      const date = threadTime(thread);

      if (date) {
        activity.push({
          type: "message",
          title: `Conversation with ${threadName(
            thread
          )}`,
          date,
        });
      }
    });

    return activity
      .sort(
        (a, b) =>
          (toDate(b.date)?.getTime() || 0) -
          (toDate(a.date)?.getTime() || 0)
      )
      .slice(0, 4);
  }, [projects, tasks, threads]);

  const timeline = useMemo(
    () => buildTimeline(projects),
    [projects]
  );

  const recentCalendar = useMemo(() => {
    return calendarItems.slice(0, 5);
  }, [calendarItems]);

  return (
    <div className="jc-overview-shell">
      <div className="jc-overview-glow glow-one" />
      <div className="jc-overview-glow glow-two" />

      <aside className="jc-overview-sidebar">
        <div className="jc-brand-block">
          <img
            src={logo}
            alt="Jumpstart Connect"
            className="jc-brand-logo"
          />

          <div className="jc-brand-copy">
            <strong>Jumpstart Connect</strong>
            <p>Leaving No One Behind.</p>
          </div>
        </div>

        <nav className="jc-overview-nav">
          <button
            className="active"
            onClick={() => navigate("/dashboard")}
          >
            <Home size={17} />
            Overview
          </button>

          <button
            onClick={() =>
              navigate("/dashboard/employees")
            }
          >
            <Users size={17} />
            People
          </button>

          <button
            onClick={() =>
              navigate("/dashboard/workspaces")
            }
          >
            <Layers3 size={17} />
            Workspace
          </button>

          <button
            onClick={() =>
              navigate("/dashboard/messages")
            }
          >
            <MessagesSquare size={17} />
            Communication
          </button>

          <button
            onClick={() =>
              navigate("/dashboard/projects")
            }
          >
            <FolderKanban size={17} />
            Projects
          </button>

          <div className="jc-nav-divider" />

          <button
            onClick={() =>
              navigate("/dashboard/projects")
            }
          >
            <BarChart3 size={17} />
            Reports
          </button>

          <button
            onClick={() => navigate("/profile")}
          >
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
            Content and actions are filtered using
            your authenticated access level.
          </small>
        </div>
      </aside>

      <main className="jc-overview-main">
        <header className="jc-overview-header">
          <div>
            <h1>Overview</h1>

            <p>
              Live organisational information from
              Jumpstart Connect.
            </p>
          </div>

          <div className="jc-header-actions">
            <button
              className="jc-round-action"
              title="Refresh overview"
              onClick={loadOverview}
              disabled={loading}
            >
              <RefreshCw
                size={18}
                className={
                  loading ? "jc-spin" : ""
                }
              />
            </button>

            <button
              className="jc-round-action notification"
              onClick={() =>
                navigate("/dashboard/messages")
              }
            >
              <Bell size={18} />

              {messageCount > 0 && <span />}
            </button>

            <div className="jc-profile-chip">
              <div className="jc-profile-avatar">
                {firstName
                  .slice(0, 1)
                  .toUpperCase()}
              </div>

              <div>
                <strong>{firstName}</strong>
                <span>{role}</span>
              </div>
            </div>
          </div>
        </header>

        <section
          className="jc-africa-accent"
          aria-hidden="true"
        >
          <div className="jc-africa-dots">
            AFRICA
          </div>
        </section>

        {errors.length > 0 && (
          <div className="jc-overview-warning">
            <AlertCircle size={15} />
            Some live information could not be
            loaded: {errors.join(", ")}.
          </div>
        )}

                <section className="jc-overview-hero">
          <div className="jc-overview-hero-overlay" />

          <div className="jc-overview-hero-content">
            <div className="jc-overview-hero-badge">
              <ShieldCheck size={14} />
              {role} Workspace
            </div>

            <h2>
              Good {new Date().getHours() < 12
                ? "morning"
                : new Date().getHours() < 18
                  ? "afternoon"
                  : "evening"}, {firstName}
            </h2>

            <p>
              {isHR
                ? "Manage people, workspaces and organisational activity across Jumpstart Connect."
                : isAdministrator
                  ? "Monitor people, projects, workspaces and communication across Jumpstart Connect."
                  : isManager
                    ? "Track your projects, teams, tasks and collaboration activity."
                    : "Stay connected to your workspaces, projects, tasks and conversations."}
            </p>

            <div className="jc-overview-hero-chips">
              <button onClick={() => navigate("/dashboard/employees")}>
                <Users size={15} />
                <span>People</span>
                <strong>{loading ? "—" : people.length}</strong>
              </button>

              <button onClick={() => navigate("/dashboard/workspaces")}>
                <Layers3 size={15} />
                <span>Workspaces</span>
                <strong>{loading ? "—" : workspaces.length}</strong>
              </button>

              <button onClick={() => navigate("/dashboard/messages")}>
                <MessageCircle size={15} />
                <span>Unread</span>
                <strong>{loading ? "—" : messageCount}</strong>
              </button>

              <button onClick={() => navigate("/dashboard/projects")}>
                <BriefcaseBusiness size={15} />
                <span>Projects</span>
                <strong>{loading ? "—" : projects.length}</strong>
              </button>
            </div>
          </div>

          <div className="jc-overview-hero-art">
            <div className="jc-overview-sun" />
            <div className="jc-overview-horizon" />
            <div className="jc-overview-tree">
              <div className="jc-tree-trunk" />
              <div className="jc-tree-crown crown-one" />
              <div className="jc-tree-crown crown-two" />
              <div className="jc-tree-crown crown-three" />
            </div>
          </div>
        </section>

        <section className="jc-quick-actions">
          {canManageUsers && (
            <button
              onClick={() =>
                navigate("/dashboard/employees")
              }
            >
              <UserPlus size={18} />
              Manage People
            </button>
          )}

          {canManageWorkspaces && (
            <button
              onClick={() =>
                navigate("/dashboard/workspaces")
              }
            >
              <Layers3 size={18} />
              Manage Workspaces
            </button>
          )}

          <button
            onClick={() =>
              navigate("/dashboard/messages")
            }
          >
            <MessageCircle size={18} />
            New Message
          </button>

          {canCreateProjects && (
            <button
              onClick={() =>
                navigate("/dashboard/projects")
              }
            >
              <BriefcaseBusiness size={18} />
              Manage Projects
            </button>
          )}
        </section>

        <section className="jc-overview-three-column">
          <article className="jc-overview-panel">
            <SectionHeading
              icon={Activity}
              title="Recent Activity"
              onAction={() =>
                navigate("/dashboard/projects")
              }
            />

            <div className="jc-activity-list">
              {!loading &&
                recentActivity.length === 0 && (
                  <div className="jc-empty-state">
                    No recent activity available.
                  </div>
                )}

              {recentActivity.map(
                (item, index) => (
                  <div
                    className="jc-activity-item"
                    key={`${item.type}-${item.date}-${index}`}
                  >
                    <div className="jc-activity-line">
                      <span />

                      {index <
                        recentActivity.length -
                          1 && <i />}
                    </div>

                    <div>
                      <strong>{item.title}</strong>
                      <small>
                        {relativeTime(item.date)}
                      </small>
                    </div>
                  </div>
                )
              )}
            </div>
          </article>

          <article className="jc-overview-panel">
            <SectionHeading
              icon={CheckCircle2}
              title="Today's Tasks"
              onAction={() =>
                navigate("/dashboard/projects")
              }
            />

            <div className="jc-task-list">
              {!loading &&
                todaysTasks.length === 0 && (
                  <div className="jc-empty-state">
                    No tasks due today.
                  </div>
                )}

              {todaysTasks.map((task) => (
                <div
                  className="jc-task-item"
                  key={task.id}
                >
                  {taskDone(task) ? (
                    <CheckCircle2
                      className="completed"
                      size={18}
                    />
                  ) : (
                    <Circle size={18} />
                  )}

                  <div>
                    <strong>
                      {task.title || "Task"}
                    </strong>

                    <small>
                      {task.project?.name ||
                        task.project_name ||
                        displayDate(
                          task.due_date
                        )}
                    </small>
                  </div>

                  <span
                    className={`jc-task-tag ${
                      taskDone(task)
                        ? "done"
                        : ""
                    }`}
                  >
                    {task.status || "Open"}
                  </span>
                </div>
              ))}
            </div>
          </article>

          <article className="jc-overview-panel">
            <SectionHeading
              icon={MessageCircle}
              title="Communication"
              onAction={() =>
                navigate("/dashboard/messages")
              }
            />

            <div className="jc-conversation-list">
              {!loading &&
                recentConversations.length ===
                  0 && (
                  <div className="jc-empty-state">
                    No conversations yet.
                  </div>
                )}

              {recentConversations.map(
                (conversation, index) => {
                  const name =
                    threadName(conversation);

                  return (
                    <div
                      className="jc-conversation"
                      key={
                        conversation.id ||
                        `${name}-${index}`
                      }
                    >
                      <div className="jc-conversation-avatar">
                        {initials(name)}
                      </div>

                      <div>
                        <strong>{name}</strong>
                        <p>
                          {threadMessage(
                            conversation
                          )}
                        </p>
                      </div>

                      <time>
                        {relativeTime(
                          threadTime(
                            conversation
                          )
                        )}
                      </time>
                    </div>
                  );
                }
              )}
            </div>
          </article>
        </section>

        <section className="jc-overview-bottom-grid">
          <article className="jc-overview-panel jc-calendar-panel">
            <SectionHeading
              icon={CalendarDays}
              title="Projects & Calendar"
              action="Open Projects"
              onAction={() =>
                navigate("/dashboard/projects")
              }
            />

            <div className="jc-live-project-list">
              {!loading &&
                timeline.length === 0 && (
                  <div className="jc-empty-state">
                    No projects available.
                  </div>
                )}

              {timeline.map(
                ({ project, left, width }) => (
                  <div
                    className="jc-live-project-row"
                    key={project.id}
                  >
                    <div className="jc-live-project-meta">
                      <strong>
                        {project.name ||
                          project.title ||
                          "Project"}
                      </strong>

                      <small>
                        {displayDate(
                          project.start_date
                        )}{" "}
                        Ã¢â€ â€™{" "}
                        {displayDate(
                          project.end_date
                        )}
                      </small>
                    </div>

                    <div className="jc-project-track">
                      <span
                        className="gold"
                        style={{
                          marginLeft: `${left}%`,
                          width: `${width}%`,
                        }}
                      />
                    </div>

                    <strong className="jc-project-percent">
                      {projectProgress(project)}%
                    </strong>
                  </div>
                )
              )}

              {recentCalendar.length > 0 && (
                <div className="jc-calendar-live-summary">
                  <CalendarDays size={14} />

                  <span>
                    {recentCalendar.length} calendar
                    item
                    {recentCalendar.length === 1
                      ? ""
                      : "s"}{" "}
                    currently loaded
                  </span>
                </div>
              )}
            </div>
          </article>

          <article className="jc-overview-panel jc-system-panel">
            <SectionHeading
              icon={Layers3}
              title="Operational Snapshot"
            />

            <div className="jc-system-content">
              <div
                className="jc-health-circle"
                style={{
                  background: `conic-gradient(var(--jc-gold) 0 ${completionRate}%, rgba(255,255,255,.08) ${completionRate}% 100%)`,
                }}
              >
                <div>
                  <strong>
                    {completionRate}%
                  </strong>
                  <span>
                    Tasks Complete
                  </span>
                </div>
              </div>

              <div className="jc-system-metrics">
                <div>
                  <Users size={16} />
                  <span>People</span>
                  <strong>
                    {people.length}
                  </strong>
                </div>

                <div>
                  <Layers3 size={16} />
                  <span>Workspaces</span>
                  <strong>
                    {workspaces.length}
                  </strong>
                </div>

                <div>
                  <Activity size={16} />
                  <span>Open Tasks</span>
                  <strong>
                    {openTaskCount}
                  </strong>
                </div>

                <div>
                  <ShieldCheck size={16} />
                  <span>Access Role</span>
                  <strong>{role}</strong>
                </div>
              </div>
            </div>
          </article>
        </section>

        <footer className="jc-overview-footer">
          <Clock3 size={14} />

          {loading
            ? "Refreshing live data..."
            : lastUpdated
              ? `Last updated ${lastUpdated.toLocaleTimeString()}`
              : "Live organisational overview"}
        </footer>
      </main>
    </div>
  );
}

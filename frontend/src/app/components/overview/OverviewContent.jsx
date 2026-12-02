import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Circle,
  FolderKanban,
  Layers3,
  MessageSquare,
  Users,
  ArrowRight,
} from "lucide-react";

import { projectsApi } from "../../services/projectsApi";
import { messageApi } from "../../services/messageApi";
import { usersApi } from "../../services/usersApi";

function asArray(value, keys = []) {
  if (Array.isArray(value)) return value;
  for (const key of keys) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  return Array.isArray(value?.results) ? value.results : [];
}

function isDone(task) {
  return ["done", "completed", "complete"].includes(
    String(task?.status || "").toLowerCase()
  );
}

export function OverviewContent() {
  const navigate = useNavigate();

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("currentUser") || "{}");
    } catch {
      return {};
    }
  }, []);

  const role = String(
    currentUser.role_name || currentUser.role || ""
  ).toLowerCase();

  const canSeeUsers =
    role === "hr" ||
    role.includes("human resource") ||
    role.includes("admin");

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [groups, setGroups] = useState([]);
  const [threads, setThreads] = useState([]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);

      const results = await Promise.allSettled([
        canSeeUsers ? usersApi.list() : projectsApi.members(),
        projectsApi.list(),
        projectsApi.tasks(),
        currentUser.id
          ? messageApi.getGroups(currentUser.id)
          : Promise.resolve({ groups: [] }),
        currentUser.id
          ? messageApi.getThreads(currentUser.id)
          : Promise.resolve({ inbox: [] }),
      ]);

      if (!active) return;

      setUsers(
        results[0].status === "fulfilled"
          ? asArray(results[0].value, ["users", "members", "employees"])
          : []
      );

      setProjects(
        results[1].status === "fulfilled"
          ? asArray(results[1].value, ["projects"])
          : []
      );

      setTasks(
        results[2].status === "fulfilled"
          ? asArray(results[2].value, ["tasks"])
          : []
      );

      setGroups(
        results[3].status === "fulfilled"
          ? asArray(results[3].value, ["groups", "workspaces"])
          : []
      );

      setThreads(
        results[4].status === "fulfilled"
          ? asArray(results[4].value, ["inbox", "threads"])
          : []
      );

      setLoading(false);
    }

    void load();

    return () => {
      active = false;
    };
  }, [canSeeUsers, currentUser.id]);

  const openTasks = tasks.filter((task) => !isDone(task));
  const completedTasks = tasks.filter(isDone);

  const completion = tasks.length
    ? Math.round((completedTasks.length / tasks.length) * 100)
    : 0;

  const recentProjects = projects.slice(0, 4);
  const recentThreads = threads.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Live overview strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: "People",
            value: users.length,
            icon: Users,
            action: "/dashboard/employees",
          },
          {
            label: "Workspaces",
            value: groups.length,
            icon: Layers3,
            action: "/dashboard/workspaces",
          },
          {
            label: "Projects",
            value: projects.length,
            icon: FolderKanban,
            action: "/dashboard/projects",
          },
          {
            label: "Open Tasks",
            value: openTasks.length,
            icon: CheckCircle2,
            action: "/dashboard/projects",
          },
        ].map((item) => (
          <button
            key={item.label}
            onClick={() => navigate(item.action)}
            className="jyc-panel p-4 text-left hover:border-[#F5C518]/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl border border-[#F5C518]/30 bg-[#F5C518]/10 flex items-center justify-center text-[#F5C518]">
                <item.icon size={17} />
              </div>

              <ArrowRight size={14} className="text-[#6f685a]" />
            </div>

            <div className="mt-4 text-2xl font-bold text-white">
              {loading ? "—" : item.value}
            </div>

            <div className="mt-1 text-xs text-[#8b857a]">
              {item.label}
            </div>
          </button>
        ))}
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Projects */}
        <div className="jyc-panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
            <div className="flex items-center gap-2">
              <FolderKanban size={17} className="text-[#F5C518]" />
              <h3 className="text-sm font-semibold text-white">Projects</h3>
            </div>

            <button
              onClick={() => navigate("/dashboard/projects")}
              className="text-[10px] text-[#F5C518]"
            >
              View all
            </button>
          </div>

          <div className="p-4 space-y-3">
            {!loading && recentProjects.length === 0 && (
              <div className="py-8 text-center text-xs text-[#716b60]">
                No projects available.
              </div>
            )}

            {recentProjects.map((project) => {
              const canAccess = project.can_access !== false;
              const total = canAccess ? Number(project.plan_item_count || 0) : 0;
              const done = canAccess
                ? Number(project.completed_plan_item_count || 0)
                : 0;
              const progress =
                canAccess && total ? Math.round((done / total) * 100) : null;
              let progressLabel = "No plan";
              let progressDescription =
                "Add implementation-plan items to track progress";

              if (!canAccess) {
                progressLabel = "No access";
                progressDescription = "Project details require access";
              } else if (progress !== null) {
                progressLabel = `${progress}%`;
                progressDescription = `${done} of ${total} implementation items complete`;
              }

              return (
                <div
                  key={project.id}
                  className="p-3 rounded-xl border border-white/5 bg-black/20"
                >
                  <div className="flex justify-between gap-3">
                    <strong className="text-xs text-white">
                      {project.name || project.title}
                    </strong>

                    <span className="text-[10px] text-[#F5C518]">
                      {progressLabel}
                    </span>
                  </div>

                  <div className="mt-3 h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F5C518]"
                      style={{ width: `${progress ?? 0}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[9px] text-[#716b60]">
                    {progressDescription}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tasks */}
        <div className="jyc-panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={17} className="text-[#F5C518]" />
              <h3 className="text-sm font-semibold text-white">
                Tasks
              </h3>
            </div>

            <span className="text-[10px] text-[#9d9688]">
              {completion}% complete
            </span>
          </div>

          <div className="p-4 space-y-2">
            {!loading && tasks.length === 0 && (
              <div className="py-8 text-center text-xs text-[#716b60]">
                No tasks available.
              </div>
            )}

            {tasks.slice(0, 5).map((task) => (
              <div
                key={task.id}
                className="flex items-center gap-3 px-3 py-3 rounded-xl border border-white/5"
              >
                {isDone(task) ? (
                  <CheckCircle2
                    size={16}
                    className="text-[#F5C518] flex-none"
                  />
                ) : (
                  <Circle
                    size={16}
                    className="text-[#777064] flex-none"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-xs text-white truncate">
                    {task.title || "Task"}
                  </div>

                  <div className="text-[9px] text-[#716b60] mt-1">
                    {task.status || "Open"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Communication */}
        <div className="jyc-panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
            <div className="flex items-center gap-2">
              <MessageSquare size={17} className="text-[#F5C518]" />
              <h3 className="text-sm font-semibold text-white">
                Communication
              </h3>
            </div>

            <button
              onClick={() => navigate("/dashboard/messages")}
              className="text-[10px] text-[#F5C518]"
            >
              Open messages
            </button>
          </div>

          <div className="p-4 space-y-2">
            {!loading && recentThreads.length === 0 && (
              <div className="py-8 text-center text-xs text-[#716b60]">
                No conversations available.
              </div>
            )}

            {recentThreads.map((thread, index) => {
              const name =
                thread.name ||
                thread.contact_name ||
                thread.partner_name ||
                thread.other_user?.name ||
                thread.sender_name ||
                "Conversation";

              return (
                <button
                  key={thread.id || index}
                  onClick={() => navigate("/dashboard/messages")}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl border border-white/5 text-left hover:bg-white/[0.025]"
                >
                  <div className="w-8 h-8 rounded-full flex items-center justify-center bg-[#F5C518]/15 border border-[#F5C518]/25 text-[#F5C518] text-[10px] font-bold">
                    {name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join("")
                      .toUpperCase()}
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs text-white truncate">
                      {name}
                    </div>

                    <div className="text-[9px] text-[#716b60] mt-1 truncate">
                      {thread.last_message?.message ||
                        thread.message ||
                        "Open conversation"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="jyc-panel p-5">
          <div className="flex items-center gap-2">
            <CalendarDays size={17} className="text-[#F5C518]" />
            <h3 className="text-sm font-semibold text-white">
              Projects & Calendar
            </h3>
          </div>

          <p className="mt-2 text-xs text-[#777064]">
            Project milestones and schedules available through your current access.
          </p>

          <button
            onClick={() => navigate("/dashboard/projects")}
            className="mt-5 text-xs text-[#F5C518]"
          >
            Open project calendar →
          </button>
        </div>

        <div className="jyc-panel p-5">
          <div className="flex items-center gap-2">
            <Activity size={17} className="text-[#F5C518]" />
            <h3 className="text-sm font-semibold text-white">
              Operational Snapshot
            </h3>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">
            <div>
              <div className="text-xl font-bold text-white">
                {completedTasks.length}
              </div>
              <div className="text-[9px] text-[#777064] mt-1">
                Completed
              </div>
            </div>

            <div>
              <div className="text-xl font-bold text-white">
                {openTasks.length}
              </div>
              <div className="text-[9px] text-[#777064] mt-1">
                Open Tasks
              </div>
            </div>

            <div>
              <div className="text-xl font-bold text-[#F5C518]">
                {completion}%
              </div>
              <div className="text-[9px] text-[#777064] mt-1">
                Completion
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}


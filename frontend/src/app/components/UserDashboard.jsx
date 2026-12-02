import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  LogOut,
  User,
  Bell,
  Moon,
  Sun,
  Layers,
  MessageSquare,
  Users,
  CalendarDays,
  FolderKanban,
  Shield,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

import { useTheme } from "./ThemeProvider";
import { Messages } from "./admin/Messages";
import { Workspaces } from "./admin/Workspaces";
import { UsersAccess } from "./admin/UsersAccess";
import { LeavePage } from "./LeavePage";
import { ProjectWorkspace } from "./ProjectWorkspace";
import { OverviewContent } from "./overview/OverviewContent";
import { messageApi } from "../services/messageApi";
import { groupsApi } from "../services/groupsApi";
import { leaveApi } from "../services/leaveApi";
import { notificationApi } from "../services/notificationApi";
import { projectsApi } from "../services/projectsApi";
import { usersApi } from "../services/usersApi";
import logo from "../../assets/images/jumpstart-logo.webp";


/* =========================================================
   EMPLOYEE TABS
========================================================= */

const EMPLOYEE_TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: Home,
    description: "Organisation overview and activity",
  },
  {
    id: "projects",
    label: "Projects",
    icon: FolderKanban,
    description: "Projects, tasks and schedules",
  },
  {
    id: "workspaces",
    label: "Workspaces",
    icon: Layers,
    description: "Groups you're a part of",
  },
  {
    id: "messages",
    label: "Messages",
    icon: MessageSquare,
    description: "Your conversations",
  },
  {
    id: "leave",
    label: "Leave",
    icon: CalendarDays,
    description: "Request and track your leave",
  },
];


/* =========================================================
   HR TABS
========================================================= */

const HR_TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: Home,
    description: "Organisation overview and activity",
  },
  {
    id: "projects",
    label: "Projects",
    icon: FolderKanban,
    description: "Department projects and task schedules",
  },
  {
    id: "workspaces",
    label: "Workspaces",
    icon: Layers,
    description: "Create and manage company workspaces",
  },
  {
    id: "employees",
    label: "Employees",
    icon: Users,
    description: "Onboard and manage employees",
  },
  {
    id: "messages",
    label: "Messages",
    icon: MessageSquare,
    description: "Your conversations",
  },
  {
    id: "leave",
    label: "Leave",
    icon: CalendarDays,
    description: "Manage department leave requests",
  },
];


/* =========================================================
   GREETING
========================================================= */

function getGreeting() {
  const hour = new Date().getHours();

  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";

  return "Good evening";
}

function briefingArray(value, keys = []) {
  if (Array.isArray(value)) return value;
  for (const key of keys) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  return Array.isArray(value?.results) ? value.results : [];
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysUntil(value) {
  const dateKey = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [year, month, day] = dateKey.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = localDateKey().split("-").map(Number);
  const date = Date.UTC(year, month - 1, day);
  const today = Date.UTC(todayYear, todayMonth - 1, todayDay);
  return Math.round((date - today) / 86400000);
}

function isComplete(item) {
  return ["done", "completed", "complete"].includes(
    String(item?.status || "").toLowerCase()
  );
}

function getTaskDueDate(task) {
  return task?.end_date || task?.endDate || null;
}

function getTaskAssigneeId(task) {
  return task?.assignee?.id ?? task?.assignee_id ?? null;
}

function getBriefing(
  data,
  user,
  isHR,
  isDepartmentManager,
  isAdmin,
  chatNotifications,
  chatNotificationsError
) {
  const today = localDateKey();
  const tasks = data.tasks || [];
  const projects = (data.projects || []).filter(
    (project) => project.can_access !== false
  );
  const scheduleRows = data.scheduleRows || [];
  const planItems = scheduleRows.filter((row) => row.kind === "implementation");
  const unreadMessages =
    chatNotifications.directCount + chatNotifications.groupCount;
  const isMine = (personId) => String(personId) === String(user.id);
  const tasksForUser = tasks.filter((task) => isMine(getTaskAssigneeId(task)));
  const planItemsForUser = planItems.filter((item) =>
    isMine(item.responsiblePersonId)
  );
  const overdueTasks = (items) =>
    items.filter((item) => {
      const dueDate = getTaskDueDate(item);
      return !isComplete(item) && dueDate && dueDate < today;
    });
  const dueTodayTasks = (items) =>
    items.filter((item) => !isComplete(item) && getTaskDueDate(item) === today);
  const dueSoonTasks = (items) =>
    items.filter((item) => {
      const dueIn = daysUntil(getTaskDueDate(item));
      return !isComplete(item) && dueIn >= 1 && dueIn <= 7;
    });
  const overduePlanItems = (items) =>
    items.filter((item) => {
      return !isComplete(item) && item.endDate && item.endDate < today;
    });
  const dueTodayPlanItems = (items) =>
    items.filter((item) => !isComplete(item) && item.endDate === today);
  const dueSoonPlanItems = (items) =>
    items.filter((item) => {
      const dueIn = daysUntil(item.endDate);
      return !isComplete(item) && dueIn >= 1 && dueIn <= 7;
    });
  const metric = (label, value) => ({ label, value: value ?? "—" });
  const leaveRequests = data.leaveRequests || [];
  const department = String(user.department || "").toLowerCase();
  const unreadNotifications = data.notifications?.notifications?.filter(
    (notification) => !notification.isRead
  ) || [];

  if (isAdmin) {
    const activeUsers = data.users?.filter((employee) => employee.is_active).length;
    const activeProjects = projects.filter(
      (project) => ["Planning", "In Progress"].includes(project.status)
    ).length;
    const overdueItems = overduePlanItems(planItems).length +
      overdueTasks(tasks).length;
    const administrativeAttention =
      data.notifications?.unreadCount == null ||
      data.scheduleRows === null ||
      data.tasks === null
        ? null
        : data.notifications.unreadCount + overdueItems;

    return {
      title: "System briefing",
      metrics: [
        metric("Active users", activeUsers),
        metric("Projects", data.projects ? projects.length : null),
        metric(
          "Workspaces",
          chatNotificationsError ? null : chatNotifications.workspaceCount
        ),
        metric("Items needing attention", administrativeAttention),
      ],
      highlight: data.projects === null
        ? "Project status is temporarily unavailable."
        : data.scheduleRows === null || data.tasks === null
          ? "Some project activity data is temporarily unavailable."
        : activeProjects
        ? `${activeProjects} projects are active; ${overdueItems} project deliverables are overdue.`
        : "There are no active projects requiring attention.",
    };
  }

  if (isHR) {
    const pendingLeave = leaveRequests.filter(
      (request) =>
        request.status === "Pending" && request.approvalStage === "hr"
    ).length;
    const leaveStartingSoon = leaveRequests.filter((request) => {
      const daysToStart = daysUntil(request.startDate);
      return (
        request.status === "Approved" &&
        daysToStart >= 0 &&
        daysToStart <= 7
      );
    }).length;
    const newAccounts = data.users?.filter(
      (employee) => {
        const accountAge = daysUntil(employee.created_at);
        return accountAge !== null && accountAge <= 0 && accountAge >= -7;
      }
    ).length;

    return {
      title: "HR briefing",
      metrics: [
        metric("Leave requests to review", data.leaveRequests ? pendingLeave : null),
        metric("Leave starts this week", data.leaveRequests ? leaveStartingSoon : null),
        metric("New employee accounts", newAccounts),
        metric("Unread messages", chatNotificationsError ? null : unreadMessages),
      ],
      highlight: data.leaveRequests === null
        ? "Leave request status is temporarily unavailable."
        : pendingLeave > 0
          ? `${pendingLeave} leave request${pendingLeave === 1 ? "" : "s"} need${pendingLeave === 1 ? "s" : ""} your review.`
          : "No leave requests are currently waiting for HR review.",
    };
  }

  if (isDepartmentManager) {
    const departmentProjects = projects.filter(
      (project) =>
        String(project.department || "").toLowerCase() === department
    );
    const overdueProjects = departmentProjects.filter(
      (project) =>
        project.status !== "Completed" &&
        project.end_date &&
        project.end_date < today
    );
    const atRiskProjects = departmentProjects.filter((project) => {
      const deadlineIn = daysUntil(project.end_date);
      return (
        project.status === "On Hold" ||
        (project.status !== "Completed" &&
          deadlineIn !== null &&
          (deadlineIn < 0 || deadlineIn <= 3))
      );
    });
    const departmentProjectIds = new Set(
      departmentProjects.map((project) => String(project.id))
    );
    const departmentPlanItems = planItems.filter((item) =>
      departmentProjectIds.has(String(item.projectId))
    );
    const departmentTasks = tasks.filter((task) =>
      departmentProjectIds.has(String(task.project ?? task.project_id))
    );
    const pendingLeave = leaveRequests.filter(
      (request) =>
        request.status === "Pending" &&
        request.approvalStage === "head" &&
        String(request.department || "").toLowerCase() === department
    ).length;
    const overdueDepartmentTasks = overdueTasks(departmentTasks);
    const employeesWithOverdueWork = new Set(
      overdueDepartmentTasks
        .map(getTaskAssigneeId)
        .filter((assigneeId) => assigneeId != null)
        .map(String)
    ).size;

    return {
      title: `${user.department || "Department"} briefing`,
      metrics: [
        metric(
          "Active projects",
          data.projects
            ? departmentProjects.filter((project) =>
                ["Planning", "In Progress"].includes(project.status)
              ).length
            : null
        ),
        metric("Projects at risk", data.projects ? atRiskProjects.length : null),
        metric(
          "Overdue deliverables",
          data.scheduleRows ? overduePlanItems(departmentPlanItems).length : null
        ),
        metric(
          "Employees with overdue tasks",
          data.tasks ? employeesWithOverdueWork : null
        ),
        metric("Leave requests to review", data.leaveRequests ? pendingLeave : null),
      ],
      highlight: data.projects === null
        ? "Department project status is temporarily unavailable."
        : overdueProjects.length > 0
          ? `${overdueProjects.length} department project${overdueProjects.length === 1 ? " is" : "s are"} past the planned end date.`
          : data.scheduleRows === null || data.tasks === null
            ? "Department task and implementation status is temporarily unavailable."
            : `${overdueTasks(departmentTasks).length} department task${overdueTasks(departmentTasks).length === 1 ? " is" : "s are"} overdue.`,
    };
  }

  const ledProjects = projects.filter((project) =>
    isMine(project.leader?.id)
  );

  if (ledProjects.length > 0) {
    const projectIds = new Set(ledProjects.map((project) => String(project.id)));
    const leaderPlanItems = planItems.filter((item) =>
      projectIds.has(String(item.projectId))
    );
    const leaderTasks = tasks.filter((task) =>
      projectIds.has(String(task.project ?? task.project_id))
    );
    const nextMilestone = leaderPlanItems
      .filter(
        (item) =>
          !isComplete(item) &&
          item.endDate &&
          daysUntil(item.endDate) !== null &&
          daysUntil(item.endDate) >= 0
      )
      .sort((left, right) => left.endDate.localeCompare(right.endDate))[0];
    const overdueAssignments = overdueTasks(leaderTasks);
    const teamMembersOverdue = new Set(
      overdueAssignments
        .map(getTaskAssigneeId)
        .filter((assigneeId) => assigneeId != null)
        .map(String)
    ).size;
    const nextMilestoneDays = nextMilestone
      ? daysUntil(nextMilestone.endDate)
      : null;
    const firstProject = ledProjects[0];
    const firstProjectProgress = Number(firstProject.plan_item_count)
      ? Math.round(
          (Number(firstProject.completed_plan_item_count || 0) /
            Number(firstProject.plan_item_count)) *
            100
        )
      : null;

    return {
      title: "Today's project briefing",
      metrics: [
        metric("Projects you lead", ledProjects.length),
        metric(
          "Overdue activities",
          data.scheduleRows ? overduePlanItems(leaderPlanItems).length : null
        ),
        metric(
          "Tasks awaiting review",
          data.tasks
            ? leaderTasks.filter((task) => task.status === "Review").length
            : null
        ),
        metric("Team members with overdue tasks", data.tasks ? teamMembersOverdue : null),
      ],
      highlight: firstProjectProgress == null
        ? data.scheduleRows === null
          ? "Project milestone data is temporarily unavailable."
          : nextMilestone
          ? `Next milestone: ${nextMilestone.title} in ${nextMilestoneDays} day${nextMilestoneDays === 1 ? "" : "s"}.`
          : "Add implementation-plan items to track project progress and milestones."
        : `${firstProject.name} is ${firstProjectProgress}% complete.${
            data.scheduleRows === null
              ? " Project milestone data is temporarily unavailable."
              : nextMilestone
                ? ` Next milestone: ${nextMilestone.title} in ${nextMilestoneDays} day${nextMilestoneDays === 1 ? "" : "s"}.`
                : ""
          }`,
    };
  }

  const assignedOpenTasks = tasksForUser.filter((task) => !isComplete(task));
  const assignedOpenPlanItems = planItemsForUser.filter(
    (item) => !isComplete(item)
  );
  const dueTodayCount =
    data.tasks && data.scheduleRows
      ? dueTodayTasks(assignedOpenTasks).length +
        dueTodayPlanItems(assignedOpenPlanItems).length
      : null;
  const overdueCount =
    data.tasks && data.scheduleRows
      ? overdueTasks(assignedOpenTasks).length +
        overduePlanItems(assignedOpenPlanItems).length
      : null;
  const dueSoonCount =
    data.tasks && data.scheduleRows
      ? dueSoonTasks(assignedOpenTasks).length +
        dueSoonPlanItems(assignedOpenPlanItems).length
      : null;
  const requiringUpdate = assignedOpenPlanItems[0];
  const leaveUpdates = unreadNotifications.filter((notification) =>
    String(notification.notificationType || "").startsWith("leave_")
  ).length;

  return {
    title: "Your daily briefing",
    metrics: [
      metric("Assigned items due today", dueTodayCount),
      metric("Overdue tasks and plan items", overdueCount),
      metric("Deadlines in the next 7 days", dueSoonCount),
      metric(
        "Unread direct messages",
        chatNotificationsError ? null : chatNotifications.directCount
      ),
      metric(
        "Unread workspace messages",
        chatNotificationsError ? null : chatNotifications.groupCount
      ),
      ...(data.notifications
        ? [metric("Unread leave updates", leaveUpdates)]
        : []),
    ],
    highlight: data.scheduleRows === null || data.tasks === null
      ? "Your assigned work items are temporarily unavailable."
      : requiringUpdate
        ? `${requiringUpdate.projectName}: ${requiringUpdate.title} needs your update.`
        : "You're up to date on your assigned implementation-plan items.",
  };
}


/* =========================================================
   USER DASHBOARD
========================================================= */

export function UserDashboard({ tab = "workspaces" }) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = localStorage.getItem("jycSidebarOpen");

    if (saved === null) return true;

    return saved === "true";
  });

  useEffect(() => {
    localStorage.setItem(
      "jycSidebarOpen",
      String(sidebarOpen)
    );
  }, [sidebarOpen]);

  const activeTab = tab || "workspaces";

  const currentUser = JSON.parse(
    localStorage.getItem("currentUser") || "{}"
  );
  const role = (currentUser.role || currentUser.role_name || "")
    .trim()
    .toLowerCase();
  const isSystemAdmin =
    currentUser.is_system_admin &&
    !["superadmin", "admin"].includes(role);


  /* =======================================================
     HR ROLE CHECK
  ======================================================= */

  const isHR = [
    "hr",
    "human resources",
    "human resource",
    "hr manager",
    "hr officer",
  ].includes(role);
  const isDepartmentManager =
    ["manager", "department manager", "head of department", "supervisor"].includes(role) ||
    role.startsWith("head of ");
  const isAdmin =
    ["superadmin", "admin", "administrator"].includes(role) ||
    Boolean(currentUser.is_system_admin);
  const canLoadPeople = isHR || role === "superadmin" || Boolean(currentUser.is_system_admin);


  /* =======================================================
     USER NAME
  ======================================================= */

  const userName =
    currentUser.first_name && currentUser.last_name
      ? `${currentUser.first_name} ${currentUser.last_name}`
      : localStorage.getItem("userName") || "Account";


  const TABS = isHR ? HR_TABS : EMPLOYEE_TABS;


  /* =======================================================
     CHAT NOTIFICATIONS
  ======================================================= */

  const [chatNotifications, setChatNotifications] = useState({
    directCount: 0,
    groupCount: 0,
    groupId: null,
    workspaceCount: 0,
  });
  const [chatNotificationsError, setChatNotificationsError] = useState(false);
  const [chatNotificationsLoading, setChatNotificationsLoading] = useState(true);
  const [briefingData, setBriefingData] = useState(null);
  const [briefingLoading, setBriefingLoading] = useState(true);
  const [briefingUnavailable, setBriefingUnavailable] = useState([]);


  useEffect(() => {
    let cancelled = false;

    const loadChatNotifications = async () => {
      if (!currentUser.id) {
        setChatNotificationsLoading(false);
        setChatNotificationsError(true);
        return;
      }

      try {
        const [inboxData, groupsData] = await Promise.all([
          messageApi.getThreads(currentUser.id),
          groupsApi.list(currentUser.id),
        ]);

        const unreadDirect = (inboxData?.inbox || []).filter(
          (message) => message.unread
        );

        const groups = (groupsData?.groups || []).filter(
          (group) => group.access !== "limited"
        );

        const groupResults = groups.map((group) => ({
          groupId: group.id,
          count: group.unread_count || 0,
        }));

        const unreadGroup = groupResults.find(
          (result) => result.count > 0
        );

        if (!cancelled) {
          setChatNotificationsError(false);
          setChatNotificationsLoading(false);
          setChatNotifications({
            directCount: unreadDirect.length,

            groupCount: groupResults.reduce(
              (total, result) => total + result.count,
              0
            ),

            groupId: unreadGroup?.groupId || null,
            workspaceCount: groups.length,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setChatNotificationsError(true);
          setChatNotificationsLoading(false);
        }
        console.error(
          "Failed to load chat notifications:",
          error
        );
      }
    };

    void loadChatNotifications();

    const intervalId = setInterval(
      loadChatNotifications,
      15000
    );

    window.addEventListener(
      "chat-messages-read",
      loadChatNotifications
    );

    return () => {
      cancelled = true;

      clearInterval(intervalId);

      window.removeEventListener(
        "chat-messages-read",
        loadChatNotifications
      );
    };
  }, [currentUser.id]);

  useEffect(() => {
    let active = true;
    const dataSources = [
      { key: "tasks", request: () => projectsApi.tasks(), arrayKeys: ["tasks"] },
      { key: "projects", request: () => projectsApi.list(), arrayKeys: ["projects"] },
      { key: "scheduleRows", request: () => projectsApi.gantt(), arrayKeys: ["rows"] },
      { key: "leaveRequests", request: () => leaveApi.list(), arrayKeys: ["requests"] },
      { key: "notifications", request: () => notificationApi.list() },
    ];

    if (canLoadPeople) {
      dataSources.push({
        key: "users",
        request: () => usersApi.list(),
        arrayKeys: ["users", "employees"],
      });
    }

    const loadBriefing = async () => {
      if (!currentUser.id) {
        setBriefingUnavailable(["account"]);
        setBriefingLoading(false);
        return;
      }

      setBriefingLoading(true);
      const results = await Promise.allSettled(
        dataSources.map((source) => source.request())
      );
      if (!active) return;

      const nextData = {};
      const unavailable = [];

      results.forEach((result, index) => {
        const source = dataSources[index];
        if (result.status === "rejected") {
          nextData[source.key] = null;
          unavailable.push(source.key);
        } else if (source.key === "notifications") {
          nextData.notifications = result.value;
        } else {
          nextData[source.key] = briefingArray(
            result.value,
            source.arrayKeys
          );
        }
      });

      if (!canLoadPeople) nextData.users = null;
      setBriefingData(nextData);
      setBriefingUnavailable(unavailable);
      setBriefingLoading(false);
    };

    void loadBriefing();
    const intervalId = window.setInterval(loadBriefing, 60000);
    window.addEventListener("focus", loadBriefing);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadBriefing);
    };
  }, [canLoadPeople, currentUser.id]);


  /* =======================================================
     OPEN NOTIFICATIONS
  ======================================================= */

  const openChatNotifications = async () => {
    if (chatNotifications.directCount > 0) {
      await messageApi.markInboxRead(currentUser.id);

      navigate("/dashboard/messages");

      return;
    }

    if (
      chatNotifications.groupCount > 0 &&
      chatNotifications.groupId
    ) {
      navigate(
        `/dashboard/workspaces?workspaceId=${chatNotifications.groupId}`
      );

      return;
    }

    navigate("/dashboard/messages");
  };


  /* =======================================================
     CURRENT SECTION
  ======================================================= */

  const active =
    TABS.find((tabItem) => tabItem.id === activeTab) ||
    TABS[0];
  const briefing = briefingData
    ? getBriefing(
        briefingData,
        currentUser,
        isHR,
        isDepartmentManager,
        isAdmin,
        chatNotifications,
        chatNotificationsError || chatNotificationsLoading
      )
    : null;


  /* =======================================================
     LOGOUT
  ======================================================= */

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.clear();

    navigate("/login", {
      replace: true,
    });
  };


  /* =======================================================
     ROUTES
  ======================================================= */

  const routeMap = {
    overview: "/dashboard",
    projects: "/dashboard/projects",
    workspaces: "/dashboard/workspaces",
    employees: "/dashboard/employees",
    messages: "/dashboard/messages",
    leave: "/dashboard/leave",
  };


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="jyc-page min-h-screen text-white">

      {/* =====================================================
          GOLD FLOWING BACKGROUND
      ====================================================== */}

      <div
        className="jyc-background-strings"
        aria-hidden="true"
      >

        <svg
          viewBox="0 0 1920 1080"
          preserveAspectRatio="none"
        >

          <defs>

            {/* Main gold gradient */}
            <linearGradient
              id="jycGoldString"
              x1="0"
              y1="0"
              x2="1"
              y2="0"
            >

              <stop
                offset="0%"
                stopColor="#F5C518"
                stopOpacity="0.04"
              />

              <stop
                offset="18%"
                stopColor="#F5C518"
                stopOpacity="0.48"
              />

              <stop
                offset="50%"
                stopColor="#FFD84D"
                stopOpacity="0.80"
              />

              <stop
                offset="82%"
                stopColor="#F5C518"
                stopOpacity="0.44"
              />

              <stop
                offset="100%"
                stopColor="#F5C518"
                stopOpacity="0.04"
              />

            </linearGradient>


            {/* Softer gold gradient */}

            <linearGradient
              id="jycSoftGold"
              x1="0"
              y1="0"
              x2="1"
              y2="0"
            >

              <stop
                offset="0%"
                stopColor="#FFD84D"
                stopOpacity="0"
              />

              <stop
                offset="50%"
                stopColor="#FFD84D"
                stopOpacity="0.26"
              />

              <stop
                offset="100%"
                stopColor="#FFD84D"
                stopOpacity="0"
              />

            </linearGradient>


            {/* Glow effect */}

            <filter
              id="jycGoldGlow"
              x="-30%"
              y="-30%"
              width="160%"
              height="160%"
            >

              <feGaussianBlur
                stdDeviation="3"
                result="blur"
              />

              <feMerge>

                <feMergeNode in="blur" />

                <feMergeNode in="SourceGraphic" />

              </feMerge>

            </filter>

          </defs>


          {/* =================================================
              TOP FLOWING STRINGS
          ================================================== */}

          <path
            d="
              M -80 175
              C 250 40,
                530 210,
                820 120
              C 1120 25,
                1450 170,
                2000 60
            "
            fill="none"
            stroke="url(#jycGoldString)"
            strokeWidth="2.4"
            filter="url(#jycGoldGlow)"
          />


          <path
            d="
              M -80 205
              C 280 85,
                570 235,
                870 155
              C 1190 75,
                1500 205,
                2000 110
            "
            fill="none"
            stroke="#F5C518"
            strokeOpacity="0.25"
            strokeWidth="1"
          />


          <path
            d="
              M -80 235
              C 310 125,
                610 258,
                925 190
              C 1260 118,
                1580 242,
                2000 150
            "
            fill="none"
            stroke="url(#jycSoftGold)"
            strokeWidth="0.8"
          />


          {/* =================================================
              LEFT EDGE STRINGS
          ================================================== */}

          <path
            d="
              M 4 275
              C 125 380,
                38 505,
                118 615
              C 190 720,
                78 845,
                145 1060
            "
            fill="none"
            stroke="url(#jycGoldString)"
            strokeWidth="2"
            strokeOpacity="0.90"
            filter="url(#jycGoldGlow)"
          />


          <path
            d="
              M 32 300
              C 152 400,
                70 530,
                150 642
              C 215 740,
                115 860,
                180 1050
            "
            fill="none"
            stroke="#F5C518"
            strokeWidth="0.9"
            strokeOpacity="0.25"
          />


          <path
            d="
              M 58 318
              C 176 420,
                102 552,
                178 665
              C 243 760,
                150 882,
                210 1045
            "
            fill="none"
            stroke="#FFD84D"
            strokeWidth="0.65"
            strokeOpacity="0.10"
          />


          {/* =================================================
              RIGHT EDGE STRINGS
          ================================================== */}

          <path
            d="
              M 1916 245
              C 1765 350,
                1880 480,
                1780 600
              C 1705 695,
                1825 820,
                1730 1050
            "
            fill="none"
            stroke="url(#jycGoldString)"
            strokeWidth="2.2"
            strokeOpacity="0.92"
            filter="url(#jycGoldGlow)"
          />


          <path
            d="
              M 1884 275
              C 1740 370,
                1848 500,
                1750 625
              C 1680 715,
                1795 842,
                1704 1050
            "
            fill="none"
            stroke="#FFD84D"
            strokeWidth="0.9"
            strokeOpacity="0.25"
          />


          <path
            d="
              M 1858 300
              C 1722 390,
                1818 520,
                1725 648
              C 1660 735,
                1768 860,
                1682 1045
            "
            fill="none"
            stroke="#F5C518"
            strokeWidth="0.65"
            strokeOpacity="0.10"
          />


          {/* =================================================
              MIDDLE FLOW
          ================================================== */}

          <path
            d="
              M -120 590
              C 260 455,
                590 680,
                960 565
              C 1290 462,
                1590 615,
                2040 510
            "
            fill="none"
            stroke="url(#jycGoldString)"
            strokeWidth="1.4"
            strokeOpacity="0.42"
          />


          <path
            d="
              M -120 626
              C 310 510,
                650 712,
                1010 605
              C 1340 510,
                1640 655,
                2040 560
            "
            fill="none"
            stroke="#F5C518"
            strokeWidth="0.8"
            strokeOpacity="0.10"
          />


          {/* =================================================
              LOWER FLOWING STRINGS
          ================================================== */}

          <path
            d="
              M -100 925
              C 260 760,
                590 1025,
                930 895
              C 1260 775,
                1550 995,
                2020 835
            "
            fill="none"
            stroke="url(#jycGoldString)"
            strokeWidth="2.3"
            filter="url(#jycGoldGlow)"
          />


          <path
            d="
              M -100 965
              C 310 820,
                650 1055,
                990 940
              C 1320 835,
                1610 1025,
                2020 895
            "
            fill="none"
            stroke="#F5C518"
            strokeWidth="1"
            strokeOpacity="0.22"
          />


          <path
            d="
              M -100 1003
              C 350 870,
                705 1085,
                1045 990
              C 1370 900,
                1660 1060,
                2020 945
            "
            fill="none"
            stroke="#FFD84D"
            strokeWidth="0.7"
            strokeOpacity="0.09"
          />

        </svg>

      </div>


      {/* =====================================================
          HEADER
      ====================================================== */}

      <header className="jyc-header">

        <div className="jyc-container min-h-[72px] flex items-center justify-between">

          {/* Brand */}

          <div className="flex items-center gap-3">

            <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center">

              <img
                src={logo}
                alt="JumpStart Logo"
                className="w-full h-full object-contain"
              />

            </div>


            <div className="hidden sm:block">

              <div className="font-semibold text-white">

                Jumpstart{" "}

                <span className="text-[#F5C518]">
                  Connect
                </span>

              </div>

            </div>

          </div>


          {/* Controls */}

          <div className="flex items-center gap-3">


            {/* Notification */}

            <button
              onClick={openChatNotifications}
              className="jyc-icon-button relative"
              aria-label="Open unread messages"
            >

              <Bell size={16} />


              {chatNotifications.directCount +
                chatNotifications.groupCount >
                0 && (

                <span
                  className="
                    absolute
                    -top-2
                    -right-2

                    min-w-5
                    h-5

                    px-1

                    rounded-full

                    bg-[#F5C518]

                    text-black
                    text-[10px]
                    font-bold

                    flex
                    items-center
                    justify-center
                  "
                >

                  {chatNotifications.directCount +
                    chatNotifications.groupCount >
                  99
                    ? "99+"
                    : chatNotifications.directCount +
                      chatNotifications.groupCount}

                </span>

              )}

            </button>

          <button
            onClick={toggleTheme}
            className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun
                size={16}
                className="text-muted-foreground"
              />
            ) : (
              <Moon
                size={16}
                className="text-muted-foreground"
              />
            )}
          </button>

            {isSystemAdmin && (
              <button
                onClick={() => navigate("/admin/users")}
                className="jyc-icon-button"
                aria-label="Open account administration"
                title="System Admin user access"
              >
                <Shield size={16} className="text-[#F5C518]" />
              </button>
            )}

            <div className="hidden sm:block w-px h-8 bg-white/10" />


            {/* User */}

            <button
              onClick={() => navigate("/profile")}
              className="flex items-center gap-2.5 text-left hover:opacity-80 transition-opacity"
              title="Open profile"
            >

              <div
                className="
                  w-9
                  h-9

                  rounded-full

                  bg-[#F5C518]/10

                  border
                  border-[#F5C518]/20

                  flex
                  items-center
                  justify-center
                "
              >

                <User
                  size={15}
                  className="text-[#F5C518]"
                />

              </div>


              <div className="hidden sm:block">

                <p className="text-xs font-semibold text-white leading-none">
                  {userName}
                </p>

                <p className="text-[11px] text-white/45 mt-1">

                  {isHR
                    ? "Human Resources"
                    : "Member"}

                </p>

              </div>

            </button>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors ml-1"
          >
            <LogOut size={14} />

            Sign out
          </button>

          </div>

        </div>

      </header>

      {/* =====================================================
          COLLAPSIBLE SIDE NAVIGATION
      ====================================================== */}

      <aside
        id="jyc-dashboard-sidebar"
        className={`
          fixed
          left-0
          top-[72px]
          bottom-0
          z-40

          flex
          flex-col

          border-r
          border-white/10

          bg-black/80
          backdrop-blur-xl

          transition-all
          duration-300

          ${sidebarOpen ? "w-64" : "w-20"}
        `}
      >

        <div
          className={`
            h-16
            flex
            items-center
            border-b
            border-white/10
            px-4

            ${sidebarOpen ? "justify-between" : "justify-center"}
          `}
        >

          {sidebarOpen && (
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-white/35">
                Navigation
              </p>

              <p className="text-sm font-semibold text-white mt-1">
                Jumpstart Connect
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen((current) => !current)}
            className="
              w-10
              h-10

              rounded-xl

              border
              border-white/10

              bg-white/[0.035]

              flex
              items-center
              justify-center

              text-white/60

              hover:text-[#F5C518]
              hover:border-[#F5C518]/30
              hover:bg-[#F5C518]/[0.06]

              transition-all
            "
            aria-label={sidebarOpen ? "Collapse navigation" : "Expand navigation"}
            aria-expanded={sidebarOpen}
            aria-controls="jyc-dashboard-sidebar"
            title={sidebarOpen ? "Collapse navigation" : "Expand navigation"}
          >

            {sidebarOpen ? (
              <PanelLeftClose size={18} />
            ) : (
              <PanelLeftOpen size={18} />
            )}

          </button>

        </div>


        <nav className="flex-1 overflow-y-auto p-3 space-y-2">

          {TABS.map((tabItem) => {

            const Icon = tabItem.icon;

            const isActive =
              tabItem.id === activeTab;

            const unreadCount =
              tabItem.id === "messages"
                ? chatNotifications.directCount +
                  chatNotifications.groupCount
                : 0;

            return (

              <button
                key={tabItem.id}
                type="button"

                onClick={() =>
                  navigate(
                    routeMap[tabItem.id] ||
                    "/dashboard"
                  )
                }

                title={
                  sidebarOpen
                    ? undefined
                    : tabItem.label
                }

                className={`
                  relative

                  w-full
                  min-h-12

                  flex
                  items-center

                  rounded-xl

                  border

                  transition-all
                  duration-200

                  ${
                    sidebarOpen
                      ? "gap-3 px-3 justify-start"
                      : "justify-center px-2"
                  }

                  ${
                    isActive
                      ? `
                        text-[#F5C518]
                        border-[#F5C518]/30
                        bg-[#F5C518]/[0.08]
                        shadow-[0_0_22px_rgba(245,197,24,0.06)]
                      `
                      : `
                        text-white/55
                        border-transparent
                        hover:text-white
                        hover:bg-white/[0.04]
                        hover:border-white/10
                      `
                  }
                `}
              >

                <div
                  className={`
                    w-9
                    h-9

                    shrink-0

                    rounded-lg

                    flex
                    items-center
                    justify-center

                    ${
                      isActive
                        ? "bg-[#F5C518]/10"
                        : "bg-white/[0.025]"
                    }
                  `}
                >

                  <Icon size={17} />

                </div>


                {sidebarOpen && (

                  <div className="min-w-0 flex-1 text-left">

                    <p className="text-sm font-medium truncate">
                      {tabItem.label}
                    </p>

                    <p className="text-[10px] text-white/35 truncate mt-0.5">
                      {tabItem.description}
                    </p>

                  </div>

                )}


                {unreadCount > 0 && (

                  <span
                    className={`
                      bg-[#F5C518]
                      text-black

                      text-[10px]
                      font-bold

                      min-w-5
                      h-5
                      px-1

                      rounded-full

                      flex
                      items-center
                      justify-center

                      ${
                        sidebarOpen
                          ? ""
                          : "absolute top-1 right-1"
                      }
                    `}
                  >

                    {unreadCount > 99
                      ? "99+"
                      : unreadCount}

                  </span>

                )}

              </button>

            );

          })}

        </nav>


        <div className="p-3 border-t border-white/10">

          <button
            type="button"

            onClick={handleLogout}

            title={
              sidebarOpen
                ? undefined
                : "Sign out"
            }

            className={`
              w-full
              h-11

              flex
              items-center

              rounded-xl

              text-white/45

              hover:text-red-300
              hover:bg-red-500/[0.05]

              transition-all

              ${
                sidebarOpen
                  ? "gap-3 px-3"
                  : "justify-center"
              }
            `}
          >

            <LogOut size={17} />

            {sidebarOpen && (
              <span className="text-sm">
                Sign out
              </span>
            )}

          </button>

        </div>

      </aside>


      {/* =====================================================
          MAIN DASHBOARD CONTENT
      ====================================================== */}

      <main
        className={`
          min-h-[calc(100vh-72px)]

          transition-[margin]
          duration-300

          ${sidebarOpen ? "ml-64" : "ml-20"}
        `}
      >

        <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">

        {/* Hero */}
       <div className="jyc-hero relative overflow-hidden rounded-3xl border border-border p-8">

          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-primary/20 blur-3xl pointer-events-none" />

          <div className="relative">

            <h1 className="text-2xl font-bold text-foreground mb-1">
              {getGreeting()}
              {userName ? `, ${userName}` : ""}
            </h1>

            <p className="text-muted-foreground text-sm">
              {isHR
                ? "Your HR update for today."
                : "Your daily update based on projects and responsibilities."}
            </p>

            <section
              aria-label="Daily briefing"
              aria-live="polite"
              className="mt-5 border-t border-white/10 pt-4"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F5C518]">
                  {briefing?.title || "Daily briefing"}
                </h2>
                {briefingLoading && (
                  <span className="text-[10px] text-white/40">
                    Updating...
                  </span>
                )}
              </div>

              {briefing ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                    {briefing.metrics.map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2"
                      >
                        <div className="text-lg font-bold leading-tight text-white">
                          {item.value}
                        </div>
                        <div className="mt-1 text-[10px] leading-snug text-white/55">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-white/75">
                    <span className="font-semibold text-white">Today:</span>{" "}
                    {briefing.highlight}
                  </p>
                </>
              ) : (
                <p className="text-xs text-white/55">
                  {briefingLoading
                    ? "Preparing your daily update..."
                    : "Daily briefing data is unavailable."}
                </p>
              )}

              {(briefingUnavailable.length > 0 || chatNotificationsError) && (
                <p role="status" className="mt-2 text-[10px] text-amber-200/80">
                  Some briefing information could not be loaded. It will retry automatically.
                </p>
              )}
            </section>

          </div>

        </div>


        {/* ===================================================
            ACTIVE SECTION
        ==================================================== */}

        <div>

          <div className="flex items-center gap-3 mb-4">


            <div
              className="
                w-9
                h-9

                rounded-xl

                bg-[#F5C518]/10

                border
                border-[#F5C518]/10

                flex
                items-center
                justify-center
              "
            >

              {(() => {

                const Icon = active.icon;

                return (

                  <Icon
                    size={16}
                    className="text-[#F5C518]"
                  />

                );

              })()}

            </div>


            <div>

              <h2 className="text-sm font-semibold text-white leading-none">
                {active.label}
              </h2>

              <p className="text-xs text-white/45 mt-1">
                {active.description}
              </p>

            </div>


          </div>


          {/* =================================================
              ACTIVE PAGE
          ================================================== */}

          <div className="jyc-glass jyc-gold-edge rounded-[22px] p-1">

            <div className="p-5">


              {activeTab === "overview" && (
          <OverviewContent />
        )}

        {activeTab === "workspaces" && (
                <Workspaces />
              )}


              {activeTab === "projects" && (
                <ProjectWorkspace />
              )}


              {activeTab === "employees" &&
                isHR && (
                  <UsersAccess />
                )}


              {activeTab === "messages" && (
                <Messages />
              )}


              {activeTab === "leave" && (
                <LeavePage />
              )}


            </div>

          </div>

        </div>


        </div>

      </main>


    </div>
  );
}


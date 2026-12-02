from pathlib import Path

path = Path(r"frontend\src\app\components\UserDashboard.jsx")
text = path.read_text(encoding="utf-8")

if "PanelLeftClose" in text:
    raise SystemExit("Sidebar patch appears to already be installed.")

# ---------------------------------------------------------
# 1. ADD SIDEBAR ICONS
# ---------------------------------------------------------

old_import = """  FolderKanban,
  Shield,
} from "lucide-react";"""

new_import = """  FolderKanban,
  Shield,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";"""

if old_import not in text:
    raise SystemExit("Could not find lucide icon import block.")

text = text.replace(old_import, new_import, 1)


# ---------------------------------------------------------
# 2. ADD OVERVIEW TO EMPLOYEE NAVIGATION
# ---------------------------------------------------------

old_employee = """const EMPLOYEE_TABS = [
  {
    id: "projects","""

new_employee = """const EMPLOYEE_TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: Home,
    description: "Organisation overview and activity",
  },
  {
    id: "projects","""

if old_employee not in text:
    raise SystemExit("Could not find EMPLOYEE_TABS.")

text = text.replace(old_employee, new_employee, 1)


# ---------------------------------------------------------
# 3. ADD OVERVIEW TO HR NAVIGATION
# ---------------------------------------------------------

old_hr = """const HR_TABS = [
  {
    id: "projects","""

new_hr = """const HR_TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: Home,
    description: "Organisation overview and activity",
  },
  {
    id: "projects","""

if old_hr not in text:
    raise SystemExit("Could not find HR_TABS.")

text = text.replace(old_hr, new_hr, 1)


# ---------------------------------------------------------
# 4. ADD SIDEBAR STATE
# ---------------------------------------------------------

old_theme = """  const { theme, toggleTheme } = useTheme();"""

new_theme = """  const { theme, toggleTheme } = useTheme();

  const [sidebarOpen, setSidebarOpen] = useState(true);"""

if old_theme not in text:
    raise SystemExit("Could not find theme state.")

text = text.replace(old_theme, new_theme, 1)


# ---------------------------------------------------------
# 5. INSERT COLLAPSIBLE SIDEBAR
# ---------------------------------------------------------

old_main = """      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">"""

new_main = """      {/* =====================================================
          COLLAPSIBLE SIDE NAVIGATION
      ====================================================== */}

      <aside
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

        <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">"""

if old_main not in text:
    raise SystemExit("Could not find dashboard <main> opening.")

text = text.replace(old_main, new_main, 1)


# ---------------------------------------------------------
# 6. REMOVE OLD HORIZONTAL TAB BUTTONS
# ---------------------------------------------------------

tabs_start = """        {/* ===================================================
            TABS
        ==================================================== */}"""

active_start = """        {/* ===================================================
            ACTIVE SECTION
        ==================================================== */}"""

start = text.find(tabs_start)
end = text.find(active_start)

if start == -1:
    raise SystemExit("Could not find old TABS section.")

if end == -1:
    raise SystemExit("Could not find ACTIVE SECTION.")

if end <= start:
    raise SystemExit("Navigation markers are in an unexpected order.")

text = text[:start] + active_start + text[end + len(active_start):]


# ---------------------------------------------------------
# 7. CLOSE INNER MAIN CONTENT WRAPPER
# ---------------------------------------------------------

closing_main = """      </main>


    </div>
  );
}"""

new_closing_main = """        </div>

      </main>


    </div>
  );
}"""

if closing_main not in text:
    raise SystemExit("Could not find final </main> structure.")

text = text.replace(
    closing_main,
    new_closing_main,
    1
)


# ---------------------------------------------------------
# SAVE
# ---------------------------------------------------------

path.write_text(
    text,
    encoding="utf-8",
    newline="\n"
)

print("")
print("SUCCESS")
print("Collapsible sidebar installed.")
print("Horizontal dashboard tabs removed.")
print("Overview added to navigation.")
print("Existing routes preserved.")


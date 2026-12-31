import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  MdDashboard,
  MdEmail,
  MdEventRepeat,
  MdEventAvailable,
} from "react-icons/md";
import { IoChevronDownOutline } from "react-icons/io5";
import {
  FaBullseye,
  FaFileContract,
  FaSearch,
  FaShieldAlt,
  FaTimes,
  FaUser,
} from "react-icons/fa";
import {
  LuWallet,
  LuMonitorSmartphone,
  LuSettings,
  LuPrinter,
  LuChartNoAxesCombined,
  LuDatabase,
  LuPhone,
} from "react-icons/lu";

import "./Left.css";
import Route from "../../routes/Routes.json";
import {
  canReadRoute,
  hasConfiguredPermissions,
  matchesRoute,
} from "../../utils/routePermissions";
import { getContractTodayCounts } from "../../services/contracts";

const SIDEBAR_ROUTE_GROUPS = [
  { menuRoute: Route.dashboard, paths: [Route.start, Route.dashboard] },
  { menuRoute: Route.securityHistory, paths: [Route.securityHistory] },
  { menuRoute: Route.customer, paths: [Route.customer] },
  {
    menuRoute: Route.customerPhoneNumbers,
    paths: [Route.customerPhoneNumbers],
  },
  {
    menuRoute: Route.customerContract.list,
    paths: [Route.customerContract.list, Route.customerContract.create],
  },
  {
    menuRoute: Route.calculateSchedule,
    paths: [
      Route.calculateSchedule,
      Route.settings.cambodiaGeographicalList,
      Route.settings.address,
      Route.settings.checkColor,
    ],
  },
  {
    menuRoute: Route.contract.applicant,
    paths: [Route.contract.applicant, Route.contract.applicant_create],
  },
  { menuRoute: Route.contract.approval, paths: [Route.contract.approval] },
  {
    menuRoute: Route.contract.activate,
    paths: [Route.contract.activate, Route.contract.payment_schedule],
  },
  { menuRoute: Route.contract.redeem, paths: [Route.contract.redeem] },
  { menuRoute: Route.contract.reject, paths: [Route.contract.reject] },
  { menuRoute: Route.contract.terminate, paths: [Route.contract.terminate] },
  {
    menuRoute: Route.contract.comment,
    paths: [Route.contract.comment, Route.contract.comment_create],
  },
  { menuRoute: Route.reCalculateSchedule, paths: [Route.reCalculateSchedule] },
  { menuRoute: Route.print.printID, paths: [Route.print.printID] },
  { menuRoute: Route.print.printDocument, paths: [Route.print.printDocument] },
  {
    menuRoute: Route.installment.installment,
    paths: [Route.installment.installment],
  },
  { menuRoute: Route.installment.check, paths: [Route.installment.check] },
  {
    menuRoute: Route.installment.historyPayment,
    paths: [Route.installment.historyPayment],
  },
  { menuRoute: Route.installment.recipt, paths: [Route.installment.recipt] },
  {
    menuRoute: Route.installment.calender,
    paths: [Route.installment.calender],
  },
  {
    menuRoute: Route.deviceCustomer.lostMode,
    paths: [Route.deviceCustomer.lostMode],
  },
  {
    menuRoute: Route.team.member,
    paths: [
      Route.team.member,
      Route.team.dayoff,
      Route.team.organizationalChart,
      Route.target,
    ],
  },
  {
    menuRoute: Route.settings.brandSubbrand,
    paths: [
      Route.settings.brandSubbrand,
      Route.settings.createBrand,
      Route.settings.editBrand,
      Route.settings.createSubBrand,
      Route.settings.editSubBrand,
    ],
  },
  {
    menuRoute: Route.settings.role,
    paths: [
      Route.settings.role,
      Route.settings.createRole,
      Route.settings.editRole,
    ],
  },
  { menuRoute: Route.settings.account, paths: [Route.settings.account] },
  {
    menuRoute: Route.settings.productDevice,
    paths: [Route.settings.productDevice],
  },
  {
    menuRoute: Route.settings.printDocument,
    paths: [Route.settings.printDocument],
  },
  { menuRoute: Route.settings.lostMode, paths: [Route.settings.lostMode] },
  { menuRoute: Route.settings.mailConfig, paths: [Route.settings.mailConfig] },
  { menuRoute: Route.settings.name, paths: [Route.settings.name] },
  {
    menuRoute: Route.report.reportActivated,
    paths: [Route.report.reportActivated],
  },
  {
    menuRoute: Route.report.reportCustomer,
    paths: [Route.report.reportCustomer],
  },
  {
    menuRoute: Route.report.reportCustomerComment,
    paths: [Route.report.reportCustomerComment],
  },
  {
    menuRoute: Route.report.reportCustomerLate,
    paths: [Route.report.reportCustomerLate],
  },
  {
    menuRoute: Route.report.reportInstallment,
    paths: [Route.report.reportInstallment],
  },
  {
    menuRoute: Route.report.reportStockPawn,
    paths: [Route.report.reportStockPawn],
  },
  { menuRoute: Route.report.infoCustomer, paths: [Route.report.infoCustomer] },
  {
    menuRoute: Route.report.reportPaidRedeemRenew,
    paths: [Route.report.reportPaidRedeemRenew],
  },
  {
    menuRoute: Route.report.reportLostUnlost,
    paths: [Route.report.reportLostUnlost],
  },
  {
    menuRoute: Route.dataManagement.dailyEntry,
    paths: [
      Route.dataManagement.dailyEntry,
      Route.dataManagement.reportDaily,
      Route.dataManagement.eventManagement,
      Route.dataManagement.eventDetail,
    ],
  },
];

function getActiveMenuRoute(pathname) {
  return (
    SIDEBAR_ROUTE_GROUPS.find(({ paths }) =>
      paths.some((path) => matchesRoute(pathname, path)),
    )?.menuRoute || ""
  );
}

const Left = ({ permissions = {}, isSuperAdmin = false, isOpen = true }) => {
  const { pathname, search } = useLocation();
  const activeRoute = getActiveMenuRoute(pathname);
  const activeSecurityTab = new URLSearchParams(search).get("tab") || "all";
  const isRestricted = !isSuperAdmin && hasConfiguredPermissions(permissions);
  const canRead = (route) => !isRestricted || canReadRoute(route, permissions);
  const addressMenuRoute = canRead(Route.settings.address)
    ? Route.settings.address
    : Route.settings.cambodiaGeographicalList;

  const [menuQuery, setMenuQuery] = useState("");
  const [openSections, setOpenSections] = useState({});
  const [contractMenuCounts, setContractMenuCounts] = useState({});

  useEffect(() => {
    let isMounted = true;
    const loadContractMenuCounts = async () => {
      try {
        const counts = await getContractTodayCounts();
        if (isMounted) setContractMenuCounts(counts);
      } catch (error) {
        console.error("Unable to load today's Contract menu counts", error);
      }
    };

    loadContractMenuCounts();
    const intervalId = window.setInterval(loadContractMenuCounts, 60_000);
    const handleFocus = () => loadContractMenuCounts();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") loadContractMenuCounts();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [pathname, search]);

  const menuItems = useMemo(
    () => [
      {
        id: "dashboard",
        kind: "link",
        to: Route.dashboard,
        label: "Dashboard",
        icon: MdDashboard,
        isActive: activeRoute === Route.dashboard,
      },
      ...(isSuperAdmin ? [{
        id: "securityHistory",
        kind: "group",
        label: "History Log",
        icon: FaShieldAlt,
        children: [
          {
            to: `${Route.securityHistory}?tab=all`,
            label: "History Log",
            isActive: activeRoute === Route.securityHistory && activeSecurityTab === "all",
          },
          {
            to: `${Route.securityHistory}?tab=login`,
            label: "History IP Log in",
            isActive: activeRoute === Route.securityHistory && activeSecurityTab === "login",
          },
          {
            to: `${Route.securityHistory}?tab=block`,
            label: "History Block",
            isActive: activeRoute === Route.securityHistory && activeSecurityTab === "block",
          },
          {
            to: `${Route.securityHistory}?tab=count`,
            label: "History Count",
            isActive: activeRoute === Route.securityHistory && activeSecurityTab === "count",
          },
          {
            to: `${Route.securityHistory}?tab=api`,
            label: "History API",
            isActive: activeRoute === Route.securityHistory && activeSecurityTab === "api",
          },
        ],
      }] : []),
      {
        id: "customer",
        kind: "link",
        to: Route.customer,
        label: "Customer",
        icon: MdEmail,
        isActive: activeRoute === Route.customer,
      },
      {
        id: "phone",
        kind: "link",
        to: Route.customerPhoneNumbers,
        label: "Phone number",
        icon: LuPhone,
        isActive: activeRoute === Route.customerPhoneNumbers,
      },
      {
        id: "contract",
        kind: "group",
        label: "Contract",
        icon: FaFileContract,
        children: [
          {
            to: Route.contract.applicant,
            label: "Applicant List",
            countKey: "applicant",
            isActive: activeRoute === Route.contract.applicant,
          },
          {
            to: Route.contract.approval,
            label: "Approval List",
            countKey: "approval",
            isActive: activeRoute === Route.contract.approval,
          },
          {
            to: Route.contract.activate,
            label: "Activate List",
            countKey: "activate",
            isActive: activeRoute === Route.contract.activate,
          },
          {
            to: Route.contract.redeem,
            label: "Redeem/Renew",
            countKey: "redeem",
            isActive: activeRoute === Route.contract.redeem,
          },
          {
            to: Route.contract.reject,
            label: "Rejected/Cencelled/Failed",
            countKey: "reject",
            isActive: activeRoute === Route.contract.reject,
          },
          {
            to: Route.contract.terminate,
            label: "Terminate",
            countKey: "terminate",
            isActive: activeRoute === Route.contract.terminate,
          },
          {
            to: Route.contract.comment,
            label: "Comment",
            countKey: "comment",
            isActive: activeRoute === Route.contract.comment,
          },
        ],
      },
      {
        id: "customerContract",
        kind: "link",
        to: Route.customerContract.list,
        label: "Customer Contract",
        icon: FaFileContract,
        isActive:
          activeRoute === Route.customerContract.list ||
          activeRoute === Route.customerContract.create,
      },
      {
        id: "calculator",
        kind: "group",
        label: "Calculator",
        icon: MdEventAvailable,
        children: [
          {
            to: Route.calculateSchedule,
            label: "Calculator",
            isActive: pathname === Route.calculateSchedule,
          },
          {
            to: addressMenuRoute,
            label: "Address",
            isActive: pathname === addressMenuRoute,
          },
          {
            to: Route.settings.checkColor,
            label: "Check Color",
            isActive: pathname === Route.settings.checkColor,
          },
        ],
      },
      {
        id: "reCalculateSchedule",
        kind: "link",
        to: Route.reCalculateSchedule,
        label: "ReCalculate Schedule",
        icon: MdEventRepeat,
        isActive: activeRoute === Route.reCalculateSchedule,
      },
      {
        id: "print",
        kind: "group",
        label: "Print",
        icon: LuPrinter,
        children: [
          {
            to: Route.print.printID,
            label: "Print ID",
            isActive: activeRoute === Route.print.printID,
          },
          {
            to: Route.print.printDocument,
            label: "Print Documents",
            isActive: activeRoute === Route.print.printDocument,
          },
        ],
      },
      {
        id: "installment",
        kind: "group",
        label: "Installment",
        icon: LuWallet,
        children: [
          {
            to: Route.installment.installment,
            label: "Installment",
            isActive: activeRoute === Route.installment.installment,
          },
          {
            to: Route.installment.check,
            label: "Check Paid/Redeem",
            isActive: activeRoute === Route.installment.check,
          },
          {
            to: Route.installment.historyPayment,
            label: "Payment/Received History",
            isActive: activeRoute === Route.installment.historyPayment,
          },
          {
            to: Route.installment.recipt,
            label: "Receipt",
            isActive: activeRoute === Route.installment.recipt,
          },
          {
            to: Route.installment.calender,
            label: "Calender",
            isActive: activeRoute === Route.installment.calender,
          },
        ],
      },
      {
        id: "deviceCustomer",
        kind: "group",
        label: "Device Customer",
        icon: LuMonitorSmartphone,
        children: [
          {
            to: Route.deviceCustomer.lostMode,
            label: "LostMode",
            isActive: activeRoute === Route.deviceCustomer.lostMode,
          },
        ],
      },
      {
        id: "report",
        kind: "group",
        label: "Report",
        icon: LuChartNoAxesCombined,
        children: [
          {
            to: Route.report.reportActivated,
            label: "Report Activated",
            isActive: activeRoute === Route.report.reportActivated,
          },
          {
            to: Route.report.reportCustomer,
            label: "Report Customer",
            isActive: activeRoute === Route.report.reportCustomer,
          },
          {
            to: Route.report.reportCustomerComment,
            label: "Report Customer Comment",
            isActive: activeRoute === Route.report.reportCustomerComment,
          },
          {
            to: Route.report.reportCustomerLate,
            label: "Report Customer Late",
            isActive: activeRoute === Route.report.reportCustomerLate,
          },
          {
            to: Route.report.reportPaidRedeemRenew,
            label: "PRR Report",
            title: "Paid/Redeem/Renew REPORT",
            isActive: activeRoute === Route.report.reportPaidRedeemRenew,
          },
          {
            to: Route.report.reportInstallment,
            label: "Report Installment",
            isActive: activeRoute === Route.report.reportInstallment,
          },
          {
            to: Route.report.reportStockPawn,
            label: "Stock Pawn Report",
            isActive: activeRoute === Route.report.reportStockPawn,
          },
          {
            to: Route.report.infoCustomer,
            label: "Info customer",
            isActive: activeRoute === Route.report.infoCustomer,
          },
          {
            to: Route.report.reportLostUnlost,
            label: "Lost & Unlost Report",
            isActive: activeRoute === Route.report.reportLostUnlost,
          },
        ],
      },
      {
        id: "dataManagement",
        kind: "group",
        label: "Data Management",
        icon: LuDatabase,
        children: [
          {
            to: Route.dataManagement.dailyEntry,
            label: "Daily Entry",
            isActive: matchesRoute(pathname, Route.dataManagement.dailyEntry),
          },
          {
            to: Route.dataManagement.reportDaily,
            label: "Report Daily",
            isActive: matchesRoute(pathname, Route.dataManagement.reportDaily),
          },
          {
            to: Route.dataManagement.eventManagement,
            label: "Event Management",
            isActive:
              matchesRoute(pathname, Route.dataManagement.eventManagement) ||
              matchesRoute(pathname, Route.dataManagement.eventDetail),
          },
        ],
      },
      {
        id: "accounting",
        kind: "group",
        label: "Accounting",
        icon: LuWallet,
        children: [
          {
            to: Route.accounting.transactions,
            label: "Transactions",
            isActive: matchesRoute(pathname, Route.accounting.transactions),
          },
          {
            to: Route.accounting.items,
            label: "Items",
            isActive: matchesRoute(pathname, Route.accounting.items),
          },
          {
            to: Route.accounting.businessExpense,
            label: "Business Expense",
            isActive: matchesRoute(pathname, Route.accounting.businessExpense),
          },
          {
            to: Route.accounting.businessIncome,
            label: "Business Income",
            isActive: matchesRoute(pathname, Route.accounting.businessIncome),
          },
        ],
      },
      {
        id: "team",
        kind: "group",
        label: "Team",
        icon: FaUser,
        children: [
          {
            to: Route.team.member,
            label: "Member",
            isActive: pathname === Route.team.member,
          },
          {
            to: Route.team.dayoff,
            label: "Day Off",
            isActive: pathname === Route.team.dayoff,
          },
          {
            to: Route.team.organizationalChart,
            label: "Organizational Chart",
            isActive: pathname === Route.team.organizationalChart,
          },
          {
            to: Route.target,
            label: "Target",
            isActive: pathname === Route.target,
          },
        ],
      },
      {
        id: "settings",
        kind: "group",
        label: "Settings",
        icon: LuSettings,
        children: [
          {
            to: Route.settings.brandSubbrand,
            label: "Brand/Sub Brand",
            isActive: activeRoute === Route.settings.brandSubbrand,
          },
          {
            to: Route.settings.role,
            label: "Role",
            isActive: activeRoute === Route.settings.role,
          },
          {
            to: Route.settings.account,
            label: "Account/Permissions",
            isActive: activeRoute === Route.settings.account,
          },
          {
            to: Route.settings.productDevice,
            label: "Product/Device",
            isActive: activeRoute === Route.settings.productDevice,
          },
          {
            to: Route.settings.printDocument,
            label: "Print Document",
            isActive: activeRoute === Route.settings.printDocument,
          },
          {
            to: Route.settings.lostMode,
            label: "Code Alert/Send",
            isActive: activeRoute === Route.settings.lostMode,
          },
          {
            to: Route.settings.mailConfig,
            label: "Mail Config",
            isActive: activeRoute === Route.settings.mailConfig,
          },
          {
            to: Route.settings.name,
            label: "Name",
            isActive: activeRoute === Route.settings.name,
          },
        ],
      },
    ],
    [activeRoute, activeSecurityTab, pathname, addressMenuRoute, isSuperAdmin],
  );

  // Auto-open whichever section holds the currently active route
  useEffect(() => {
    const activeGroupIds = menuItems
      .filter(
        (item) =>
          item.kind === "group" &&
          item.children.some((child) => child.isActive),
      )
      .map((item) => item.id);
    if (!activeGroupIds.length) return;
    setOpenSections((current) => {
      const next = { ...current };
      let changed = false;
      for (const id of activeGroupIds) {
        if (!next[id]) {
          next[id] = true;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [menuItems]);

  const normalizedQuery = menuQuery.trim().toLocaleLowerCase();

  const visibleItems = useMemo(() => {
    return menuItems
      .map((item) => {
        if (item.kind === "link") {
          if (!canRead(item.to)) return null;
          if (
            normalizedQuery &&
            !item.label.toLocaleLowerCase().includes(normalizedQuery)
          )
            return null;
          return item;
        }

        const readableChildren = item.children.filter((child) =>
          canRead(child.to),
        );
        if (!readableChildren.length) return null;

        if (!normalizedQuery) {
          return { ...item, children: readableChildren };
        }

        const groupMatches = item.label
          .toLocaleLowerCase()
          .includes(normalizedQuery);
        const matchingChildren = groupMatches
          ? readableChildren
          : readableChildren.filter(
              (child) =>
                child.label.toLocaleLowerCase().includes(normalizedQuery) ||
                String(child.title || "")
                  .toLocaleLowerCase()
                  .includes(normalizedQuery),
            );

        if (!matchingChildren.length) return null;
        return { ...item, children: matchingChildren };
      })
      .filter(Boolean);
  }, [menuItems, normalizedQuery, isRestricted, permissions]);

  const toggleSection = (id) => {
    setOpenSections((current) => ({ ...current, [id]: !current[id] }));
  };

  return (
    <section
      id="primary-navigation"
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={`sidebar-shell relative isolate flex h-[calc(100vh-52px)] shrink-0 flex-col overflow-hidden border-r shadow-sm transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${
        isOpen
          ? "w-76 border-slate-200/90"
          : "w-0 border-transparent shadow-none"
      }`}
    >
      {/* Quick Menu Filter */}
      <div className="shrink-0 border-b border-slate-200/80 px-3 py-2.5">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 shadow-2xs transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
          <FaSearch
            className="shrink-0 text-xs text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={menuQuery}
            onChange={(event) => setMenuQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && menuQuery) setMenuQuery("");
            }}
            placeholder="Search menu..."
            aria-label="Search navigation menu"
            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 outline-none placeholder:text-slate-400"
          />
          {menuQuery && (
            <button
              type="button"
              onClick={() => setMenuQuery("")}
              aria-label="Clear menu search"
              className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <FaTimes className="text-[11px]" aria-hidden="true" />
            </button>
          )}
        </label>
      </div>

      {/* Menu */}
      <nav
        className="sidebar-scroll flex-1 min-h-0 overflow-y-auto p-3"
        aria-label="Main menu"
      >
        {visibleItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-4 py-8 text-center text-xs text-slate-500">
            No matching menu items.
          </div>
        ) : (
          <div className="space-y-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              if (item.kind === "link") {
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="block text-decoration-none"
                  >
                    <div
                      className={`sidebar-item ${item.isActive ? "is-active" : ""}`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="sidebar-icon-badge" aria-hidden="true">
                          <Icon />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.isActive && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-blue-600 shadow-[0_0_0_3px_rgba(37,99,235,0.2)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </Link>
                );
              }

              const hasActiveChild = item.children.some(
                (child) => child.isActive,
              );
              const isExpanded = Boolean(
                normalizedQuery || openSections[item.id],
              );

              return (
                <div key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggleSection(item.id)}
                    aria-expanded={isExpanded}
                    className={`sidebar-item ${hasActiveChild ? "is-active" : ""}`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="sidebar-icon-badge" aria-hidden="true">
                        <Icon />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    <IoChevronDownOutline
                      className={`shrink-0 text-slate-400 transition-transform duration-300 ease-in-out ${
                        isExpanded ? "rotate-180 text-blue-700" : "rotate-0"
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    className={`sidebar-dropdown${isExpanded ? " is-open" : ""}`}
                    aria-hidden={!isExpanded}
                  >
                    <div className="sidebar-dropdown__inner">
                      <ul className="sidebar-submenu-rail">
                        {item.children.map((child) => {
                          const ChildIcon = child.icon;
                          return (
                            <li key={child.to}>
                              <Link
                                to={child.to}
                                title={child.title || child.label}
                                className={`sidebar-submenu-link ${child.isActive ? "is-active" : ""}`}
                              >
                                <span
                                  className="sidebar-submenu-dot"
                                  aria-hidden="true"
                                />
                                {ChildIcon && (
                                  <ChildIcon
                                    className="shrink-0 text-xs"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="truncate">{child.label}</span>
                                {contractMenuCounts[child.countKey] > 0 && (
                                  <span
                                    className="ml-auto shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                                    aria-label={`${contractMenuCounts[child.countKey]} items entered this page today`}
                                    title={`${contractMenuCounts[child.countKey]} items entered this page today`}
                                  >
                                    {contractMenuCounts[child.countKey]}
                                  </span>
                                )}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </nav>

    </section>
  );
};

export default Left;

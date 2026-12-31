import React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import "./index.css";
import json from "./Routes.json";
import Login from "../App/auth/Login.jsx";
import { getCurrentSession, getSessionCommand, logoutAccount } from "../services/accounts";
import { canReadRoute, hasConfiguredPermissions, resolveDefaultRoute } from "../utils/routePermissions";
import { PagePermissionsContext } from "../utils/pageTabPermissions";
import AccountNameContext from "../utils/accountNameContext";
import { setCurrentBrandContext } from "../utils/currentBrand";
import { getSubBrandSelectionKey, resolveSubBrandSelection } from "../utils/subBrandSelection";

import Left from "../App/components/Left.jsx";

import Home from "../App/home/pages/Home";
import Header from "../App/components/Header.jsx";
import SystemAssistiveButton from "../App/components/SystemAssistiveButton.jsx";

import Dashboard from "../App/dashboard/Dashboard.jsx";
import DashboardDetail from "../App/dashboard/DashboardDetail.jsx";
import Applicant from "../App/contract/applicent/page/Applicant.jsx";
import CreateContract from "../App/contract/applicent/page/CreateContract.jsx";
import Approval from "../App/contract/approve/page/Approval_list.jsx";
import Activate from "../App/contract/activate/page/Activate.jsx";
import PaymentSchadule from "../App/Schadule/PaymentSchadule.jsx";
import Redeem from "../App/contract/redeem/page/Redeem.jsx";
import Terminate from "../App/contract/terminate/page/Terminate.jsx";
import Reject from "../App/contract/reject_cencelled/page/Reject.jsx";
import Comment from "../App/contract/comment/page/Comment.jsx";
import CreateComment from "../App/contract/comment/page/CreateComment.jsx";
import Installment from "../App/installment/installment/page/Installment.jsx";
import Check from "../App/installment/Check/page/Check.jsx";
import HistoryPayment from "../App/installment/HistoryPay/page/HistoryPayment.jsx";
import CalculateSchedule from "../App/calculate/CalculateSchedule.jsx";
import ReCalculateSchedule from "../App/calculate/ReCalculateSchedule.jsx";
import BrandSubbrand from "../App/settings/BrandSubbrand/BrandSubbrand.jsx";
import CreateBrand from "../App/settings/BrandSubbrand/components/CreateBrand.jsx";
import CreateSubbrand from "../App/settings/BrandSubbrand/components/CreateSubbrand.jsx";
import Role from "../App/settings/Role/page/Role.jsx";
import CreateRole from "../App/settings/Role/components/CreateRole.jsx";
import ProductDevice from "../App/settings/ProductDevice/page/ProductDevice.jsx";
import Name from "../App/settings/Name/page/Name.jsx";
import CambodiaGeographicalList from "../App/settings/CambodiaGeographicalList.jsx";
import Address from "../App/settings/Address/page/Address.jsx";
import CheckColor from "../App/settings/CheckColor.jsx";
import LostMode from "../App/deviceCustomer/page/LostMode.jsx";
import LostModeSettings from "../App/settings/LostMode/page/LostMode.jsx";
import MailConfig from "../App/settings/MailConfig/page/MailConfig.jsx";
import Member from "../App/teams/page/Member.jsx";
import DayOff from "../App/teams/page/DayOff.jsx";
import OrganizationalChart from "../App/teams/page/OrganizationalChart.jsx";
import PrintID from "../App/print/page/PrintID.jsx";
import PrintDocument from "../App/print/page/PrintDocument.jsx";
import PrintDocumentPresets from "../App/settings/PrintDocument/PrintDocumentPresets.jsx";
import Account from "../App/settings/account/page/Accounts.jsx";
import Profile from "../App/profile/Profile.jsx";
import Recipt from "../App/installment/Recipt/page/Recipt.jsx";
import ReportActivated from "../App/Report/ReportActivated.jsx";
import ReportCustomer from "../App/Report/ReportCustomer.jsx";
import ReportInstallMent from "../App/Report/ReportInstallMent.jsx";
import StockPawnReport from "../App/Report/StockPawnReport.jsx";
import InfoCustomerReport from "../App/Report/InfoCustomerReport.jsx";
import PaidRedeemRenewReport from "../App/Report/PaidRedeemRenewReport.jsx";
import CustomerCommentReport from "../App/Report/CustomerCommentReport.jsx";
import CustomerLateReport from "../App/Report/CustomerLateReport.jsx";
import LostUnlostReport from "../App/Report/LostUnlostReport.jsx";
import KhmerCalender from "../App/calender/KhmerCalendarPage.jsx";
import Customer from "../App/customer/Customer.jsx";
import CustomerPhoneNumbers from "../App/customer/CustomerPhoneNumbers.jsx";
import CustomerContract from "../App/customerContract/CustomerContract.jsx";
import CreateCustomerContract from "../App/customerContract/CreateCustomerContract.jsx";
import CustomerContractView from "../App/customerContract/CustomerContractView.jsx";
import Workspace from "../App/workspace/Workspace.jsx";
import DailyEntry from "../App/dataManagement/DailyEntry.jsx";
import ReportDaily from "../App/dataManagement/ReportDaily.jsx";
import EventManagement from "../App/dataManagement/EventManagement.jsx";
import Transactions from "../App/accounting/Transactions.jsx";
import Items from "../App/accounting/Items.jsx";
import BusinessEntries from "../App/accounting/BusinessEntries.jsx";
import Target from "../App/target/Target.jsx";
import SecurityHistory from "../App/securityHistory/page/SecurityHistory.jsx";

const sidebarRouteOrder = [
  json.dashboard,
  json.securityHistory,
  json.customer,
  json.customerPhoneNumbers,
  json.target,
  json.customerContract.list,
  json.calculateSchedule,
  json.contract.applicant,
  json.contract.approval,
  json.contract.activate,
  json.contract.redeem,
  json.contract.reject,
  json.contract.terminate,
  json.contract.comment,
  json.reCalculateSchedule,
  json.print.printID,
  json.print.printDocument,
  json.installment.installment,
  json.installment.check,
  json.installment.historyPayment,
  json.installment.recipt,
  json.installment.calender,
  json.deviceCustomer.lostMode,
  json.report.reportActivated,
  json.report.reportCustomer,
  json.report.reportCustomerComment,
  json.report.reportCustomerLate,
  json.report.reportInstallment,
  json.report.reportStockPawn,
  json.report.infoCustomer,
  json.report.reportPaidRedeemRenew,
  json.report.reportLostUnlost,
  json.dataManagement.dailyEntry,
  json.dataManagement.reportDaily,
  json.dataManagement.eventManagement,
  json.accounting.transactions,
  json.accounting.items,
  json.accounting.businessExpense,
  json.accounting.businessIncome,
  json.team.member,
  json.team.dayoff,
  json.team.organizationalChart,
  json.settings.brandSubbrand,
  json.settings.role,
  json.settings.account,
  json.settings.productDevice,
  json.settings.printDocument,
  json.settings.lostMode,
  json.settings.mailConfig,
  json.settings.name,
  json.settings.cambodiaGeographicalList,
  json.settings.address,
  json.settings.checkColor,
];
const ROUTE_TRANSITION_MS = 360;

function Container({ children }) {
  return (
    <div className="flex min-w-0 flex-1">
      {children}
    </div>
  )
}

function getId(value) {
  return String(value?._id || value || "");
}

function clearPersistedTenantSelections() {
  const keysToRemove = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key === "activeBrandId"
      || key?.startsWith("activeBrandId:")
      || key === "activeSubBrandId"
      || key?.startsWith("activeSubBrandId:")) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((key) => window.localStorage.removeItem(key));
}

function getAutoCopyText(event) {
  const target = event.target instanceof Element
    ? event.target
    : event.target instanceof Node
      ? event.target.parentElement
      : null;
  if (!target || target.closest(
    '[data-assistive-ui], button, input, textarea, select, option, [contenteditable="true"], [role="button"], [role="option"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="radio"]',
  )) {
    return "";
  }

  const cell = target.closest("td, th");
  if (cell) return cell.innerText.trim();

  const caretPosition = document.caretPositionFromPoint?.(event.clientX, event.clientY);
  const caretRange = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  const textNode = caretPosition?.offsetNode || caretRange?.startContainer;
  if (textNode?.nodeType === Node.TEXT_NODE) {
    const textElement = textNode.parentElement?.closest(
      "p, span, small, strong, b, em, label, li, dd, dt, h1, h2, h3, h4",
    );
    return (textElement?.innerText || textNode.textContent || "").trim();
  }

  const textElement = target.closest(
    "p, span, small, strong, b, em, label, li, dd, dt, h1, h2, h3, h4",
  ) || (target.childElementCount === 0 ? target : null);
  return (textElement?.innerText || "").trim();
}

function getBrandSubBrands(session, brandId) {
  return (session?.subBrands || []).filter((subBrand) => (
    !session?.account?.isSuperAdmin || getId(subBrand?.brandId) === brandId
  ));
}

function getRouteTransition(previousPath, nextPath, navigationType) {
  const previousIndex = sidebarRouteOrder.indexOf(previousPath);
  const nextIndex = sidebarRouteOrder.indexOf(nextPath);
  const hasSidebarOrder = previousIndex !== -1 && nextIndex !== -1 && previousIndex !== nextIndex;
  const entersFromBottom = hasSidebarOrder
    ? nextIndex > previousIndex
    : navigationType !== "POP";
  const enterFrom = entersFromBottom ? "bottom" : "top";
  return {
    exit: enterFrom === "bottom" ? "route-exit-to-top" : "route-exit-to-bottom",
    enter: `route-enter-from-${enterFrom}`,
  };
}

function AnimatedRoutes({ isSuperAdmin, permissions, accountSubBrands, session }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const isWorkspaceRoute = location.pathname === json.workspace;
  const [hasVisitedWorkspace, setHasVisitedWorkspace] = useState(isWorkspaceRoute);
  const [slotLocations, setSlotLocations] = useState(() => [location, null]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [transition, setTransition] = useState(null);
  const [initialEnter, setInitialEnter] = useState(true);
  const activeSlotRef = useRef(0);
  const activeLocationRef = useRef(location);
  const isRestricted = !isSuperAdmin && hasConfiguredPermissions(permissions);
  const defaultLandingRoute = resolveDefaultRoute(
    session?.account?.defaultPage,
    isSuperAdmin ? {} : permissions,
    sidebarRouteOrder,
  );
  const dashboardDetailAllowed = location.pathname.startsWith(`${json.dashboard}/`)
    && canReadRoute(json.dashboard, permissions);
  const routeDenied = isRestricted
    && location.pathname !== json.profile
    && location.pathname !== json.start
    && location.pathname !== json.workspace
    && !dashboardDetailAllowed
    && !canReadRoute(location.pathname, permissions);

  useEffect(() => {
    if (isWorkspaceRoute) setHasVisitedWorkspace(true);
  }, [isWorkspaceRoute]);

  useEffect(() => {
    if (routeDenied) return undefined;
    const currentLocation = activeLocationRef.current;
    if (location.key === currentLocation.key) return undefined;
    if (location.pathname === currentLocation.pathname) {
      activeLocationRef.current = location;
      setSlotLocations((current) => current.map((item, index) => (
        index === activeSlotRef.current ? location : null
      )));
      setTransition(null);
      return undefined;
    }

    setInitialEnter(false);
    const fromSlot = activeSlotRef.current;
    const toSlot = 1 - fromSlot;
    const direction = getRouteTransition(
      currentLocation.pathname,
      location.pathname,
      navigationType,
    );
    setSlotLocations((current) => current.map((item, index) => (
      index === toSlot ? location : item
    )));
    setTransition({ fromSlot, toSlot, ...direction });
    const transitionDuration = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 1
      : ROUTE_TRANSITION_MS;
    const timer = window.setTimeout(() => {
      activeSlotRef.current = toSlot;
      activeLocationRef.current = location;
      setActiveSlot(toSlot);
      setSlotLocations((current) => current.map((item, index) => (
        index === fromSlot ? null : item
      )));
      setTransition(null);
    }, transitionDuration);
    return () => window.clearTimeout(timer);
  }, [location, navigationType, routeDenied]);

  useEffect(() => {
    const transitionDuration = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 1
      : ROUTE_TRANSITION_MS;
    const timer = window.setTimeout(() => setInitialEnter(false), transitionDuration);
    return () => window.clearTimeout(timer);
  }, []);

  if (routeDenied) {
    const fallbackRoute = defaultLandingRoute;
    return fallbackRoute
      ? <Navigate to={fallbackRoute} replace />
      : <main className="flex min-h-[calc(100vh-52px)] flex-1 items-center justify-center p-8 text-center text-sm text-gray-600">No pages have been granted to this Account. Contact an administrator.</main>;
  }

  const renderLocation = (routeLocation) => (
    <Routes location={routeLocation}>
      <Route
        path={json.start}
        element={defaultLandingRoute
          ? <Navigate to={defaultLandingRoute} replace />
          : isRestricted
            ? <main className="flex min-h-[calc(100vh-52px)] flex-1 items-center justify-center p-8 text-center text-sm text-gray-600">No pages have been granted to this Account. Contact an administrator.</main>
            : <Container><Home /></Container>}
      />
      <Route
        path={json.profile}
        element={isSuperAdmin ? <Navigate to={json.start} replace /> : <Container><Profile /></Container>}
      />
      <Route
        path={json.securityHistory}
        element={isSuperAdmin ? <Container><SecurityHistory /></Container> : <Navigate to={json.start} replace />}
      />
      <Route path={json.dashboard} element={<Container><Dashboard /></Container>} />
      <Route path={json.dashboardDetail} element={<Container><DashboardDetail /></Container>} />
      <Route path={json.customer} element={<Container><Customer /></Container>} />
      <Route path={json.customerPhoneNumbers} element={<Container><CustomerPhoneNumbers /></Container>} />
      <Route path={json.target} element={<Container><Target /></Container>} />
      <Route path={json.customerContract.list} element={<Container><CustomerContract /></Container>} />
      <Route path={json.customerContract.create} element={<Container><CreateCustomerContract /></Container>} />
      <Route path={json.customerContract.edit} element={<Container><CreateCustomerContract /></Container>} />
      <Route path={json.customerContract.view} element={<Container><CustomerContractView /></Container>} />
      <Route path={json.contract.applicant} element={<Container><Applicant /></Container>} />
      <Route path={json.contract.applicant_create} element={<Container><CreateContract /></Container>} />
      <Route path={json.contract.approval} element={<Container><Approval /></Container>} />
      <Route path={json.contract.activate} element={<Container><Activate /></Container>} />
      <Route path={json.contract.payment_schedule} element={<Container><PaymentSchadule /></Container>} />
      <Route path={json.contract.redeem} element={<Container><Redeem /></Container>} />
      <Route path={json.contract.terminate} element={<Container><Terminate /></Container>} />
      <Route path={json.contract.reject} element={<Container><Reject /></Container>} />
      <Route path={json.contract.comment} element={<Container><Comment /></Container>} />
      <Route path={json.contract.comment_create} element={<Container><CreateComment /></Container>} />
      <Route path={json.calculateSchedule} element={<Container><CalculateSchedule /></Container>} />
      <Route path={json.reCalculateSchedule} element={<Container><ReCalculateSchedule /></Container>} />
      <Route path={json.installment.installment} element={<Container><Installment /></Container>} />
      <Route path={json.installment.check} element={<Container><Check /></Container>} />
      <Route path={json.installment.historyPayment} element={<Container><HistoryPayment /></Container>} />
      <Route path={json.installment.recipt} element={<Container><Recipt /></Container>} />
      <Route path={json.installment.calender} element={<Container><KhmerCalender session={session} /></Container>} />
      <Route path={json.settings.brandSubbrand} element={<Container><BrandSubbrand isSuperAdmin={isSuperAdmin} /></Container>} />
      <Route path={json.settings.createBrand} element={<Container><CreateBrand /></Container>} />
      <Route path={json.settings.editBrand} element={<Container><CreateBrand /></Container>} />
      <Route path={json.settings.createSubBrand} element={<Container><CreateSubbrand /></Container>} />
      <Route path={json.settings.editSubBrand} element={<Container><CreateSubbrand /></Container>} />
      <Route path={json.settings.role} element={<Container><Role /></Container>} />
      <Route path={json.settings.createRole} element={<Container><CreateRole /></Container>} />
      <Route path={json.settings.editRole} element={<Container><CreateRole /></Container>} />
      <Route path={json.settings.productDevice} element={<Container><ProductDevice /></Container>} />
      <Route path={json.settings.printDocument} element={<Container><PrintDocumentPresets /></Container>} />
      <Route path={json.settings.name} element={<Container><Name /></Container>} />
      <Route path={json.settings.cambodiaGeographicalList} element={<Container><CambodiaGeographicalList /></Container>} />
      <Route path={json.settings.address} element={<Container><Address /></Container>} />
      <Route path={json.settings.checkColor} element={<Container><CheckColor /></Container>} />
      <Route path={json.deviceCustomer.lostMode} element={<Container><LostMode /></Container>} />
      <Route path={json.settings.lostMode} element={<Container><LostModeSettings /></Container>} />
      <Route path={json.settings.mailConfig} element={<Container><MailConfig /></Container>} />
      <Route path={json.team.member} element={<Container><Member /></Container>} />
      <Route path={json.team.dayoff} element={<Container><DayOff /></Container>} />
      <Route path={json.team.organizationalChart} element={<Container><OrganizationalChart /></Container>} />
      <Route path={json.print.printID} element={<Container><PrintID /></Container>} />
      <Route path={json.print.printDocument} element={<Container><PrintDocument /></Container>} />
      <Route path={json.settings.account} element={<Container><Account /></Container>} />
      <Route path={json.report.reportActivated} element={<Container><ReportActivated accountSubBrands={accountSubBrands} /></Container>} />
      <Route path={json.report.reportCustomer} element={<Container><ReportCustomer /></Container>} />
      <Route path={json.report.reportCustomerComment} element={<Container><CustomerCommentReport /></Container>} />
      <Route path={json.report.reportCustomerLate} element={<Container><CustomerLateReport /></Container>} />
      <Route path={json.report.reportInstallment} element={<Container><ReportInstallMent /></Container>} />
      <Route path={json.report.reportStockPawn} element={<Container><StockPawnReport /></Container>} />
      <Route path={json.report.infoCustomer} element={<Container><InfoCustomerReport /></Container>} />
      <Route path={json.report.reportPaidRedeemRenew} element={<Container><PaidRedeemRenewReport /></Container>} />
      <Route path={json.report.reportLostUnlost} element={<Container><LostUnlostReport /></Container>} />
      <Route path={json.dataManagement.dailyEntry} element={<Container><DailyEntry /></Container>} />
      <Route path={json.dataManagement.reportDaily} element={<Container><ReportDaily /></Container>} />
      <Route path={json.dataManagement.eventManagement} element={<Container><EventManagement /></Container>} />
      <Route path={json.dataManagement.eventDetail} element={<Container><EventManagement /></Container>} />
      <Route path={json.accounting.transactions} element={<Container><Transactions /></Container>} />
      <Route path={json.accounting.items} element={<Container><Items /></Container>} />
      <Route path={json.accounting.businessExpense} element={<Container><BusinessEntries type="expense" /></Container>} />
      <Route path={json.accounting.businessIncome} element={<Container><BusinessEntries type="income" /></Container>} />
    </Routes>
  );

  return (
    <div className="route-viewport min-w-0 flex-1">
      {slotLocations.map((slotLocation, slotIndex) => {
        if (!slotLocation) return null;
        const isOutgoing = transition?.fromSlot === slotIndex;
        const isIncoming = transition?.toSlot === slotIndex;
        const transitionClass = isOutgoing
          ? transition.exit
          : isIncoming
            ? transition.enter
            : initialEnter && slotIndex === activeSlot ? "route-enter-from-top" : "";
        const slotClass = isOutgoing
          ? "route-page--outgoing"
          : isIncoming
            ? "route-page--incoming"
            : "route-page--active";

        return (
          <div key={slotIndex} className={`route-page ${slotClass} ${transitionClass}`}>
            {renderLocation(slotLocation)}
          </div>
        );
      })}
      {hasVisitedWorkspace && (
        <div
          hidden={!isWorkspaceRoute}
          aria-hidden={!isWorkspaceRoute}
          inert={!isWorkspaceRoute}
          className="absolute inset-0 z-10 flex min-w-0"
        >
          <Container><Workspace /></Container>
        </div>
      )}
    </div>
  );
}

function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const embeddedParams = new URLSearchParams(location.search);
  const isEmbedded = embeddedParams.get("embedded") === "true";
  const isWorkspaceRoute = location.pathname === json.workspace;
  const isWorkspaceFullTab = isWorkspaceRoute && embeddedParams.has("fullTab");
  const [session, setSession] = useState(null);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [selectedSubBrandId, setSelectedSubBrandId] = useState("");
  const [subBrandSelectionByBrand, setSubBrandSelectionByBrand] = useState({});
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [isAutoCopyEnabled, setIsAutoCopyEnabled] = useState(false);
  const [autoCopyError, setAutoCopyError] = useState("");
  const [dataReloadVersion, setDataReloadVersion] = useState(0);
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [sessionValidationError, setSessionValidationError] = useState("");
  const sessionRequestId = useRef(0);

  useEffect(() => {
    if (!isEmbedded || window.parent === window) return undefined;
    const params = new URLSearchParams(location.search);
    const tabId = params.get("tabId") || "";
    params.delete("embedded");
    params.delete("tabId");
    const query = params.toString();
    window.parent.postMessage({
      type: "mdm-workspace-route",
      tabId,
      route: `${location.pathname}${query ? `?${query}` : ""}`,
    }, window.location.origin);
    return undefined;
  }, [isEmbedded, location.pathname, location.search]);

  const acceptSession = useCallback((sessionData) => {
    sessionRequestId.current += 1;
    const accountId = sessionData?.account?._id;
    if (!accountId) {
      setSessionError("The server returned an invalid Account session");
      setLoadingSession(false);
      return;
    }

    const brands = Array.isArray(sessionData.brands)
      ? sessionData.brands
      : sessionData.brand ? [sessionData.brand] : [];
    const brandIds = brands.map(getId);
    const activeBrandId = brandIds[0] || "";
    const subBrandIds = getBrandSubBrands(sessionData, activeBrandId).map(getId);
    const activeSubBrandId = resolveSubBrandSelection(
      window.sessionStorage.getItem(getSubBrandSelectionKey(accountId, activeBrandId)),
      subBrandIds,
    );
    setCurrentBrandContext(activeBrandId, activeSubBrandId, brands[0]?.name || "");
    setSession(sessionData);
    setIsAutoCopyEnabled(false);
    setAutoCopyError("");
    setSelectedBrandId(activeBrandId);
    setSelectedSubBrandId(activeSubBrandId);
    setSubBrandSelectionByBrand({ [activeBrandId]: activeSubBrandId });
    setSessionError("");
    setSessionValidationError("");
    setLoadingSession(false);
  }, []);

  const loadSession = useCallback(async () => {
    const requestId = ++sessionRequestId.current;
    setLoadingSession(true);
    setSessionError("");
    try {
      const sessionData = await getCurrentSession();
      if (requestId !== sessionRequestId.current) return;
      acceptSession(sessionData);
    } catch (error) {
      if (requestId !== sessionRequestId.current) return;
      if (error.status === 401) {
        setSession(null);
        setIsAutoCopyEnabled(false);
        setAutoCopyError("");
        setSelectedBrandId("");
        setSelectedSubBrandId("");
        setCurrentBrandContext("", "");
        setLoadingSession(false);
        return;
      }
      setSessionError(error.message || "Could not load the Account session");
      setLoadingSession(false);
    }
  }, [acceptSession]);

  useEffect(() => {
    clearPersistedTenantSelections();
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!session) return undefined;
    const pollSessionCommand = () => {
      getSessionCommand()
        .then((command) => {
          setSessionValidationError("");
          if (command === "reload") window.location.reload();
        })
        .catch((error) => {
          if (error.status !== 401) {
            setSessionValidationError(error.message || "Could not verify the Account session");
          }
        });
    };
    pollSessionCommand();
    const intervalId = window.setInterval(pollSessionCommand, 5000);
    window.addEventListener("focus", pollSessionCommand);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", pollSessionCommand);
    };
  }, [session]);

  useEffect(() => {
    const handleExpiredSession = () => {
      setSession(null);
      setIsAutoCopyEnabled(false);
      setAutoCopyError("");
      setSelectedBrandId("");
      setSelectedSubBrandId("");
      setCurrentBrandContext("", "");
      setSessionError("Your session has expired. Please sign in again.");
      setSessionValidationError("");
    };
    window.addEventListener("account-session-expired", handleExpiredSession);
    return () => window.removeEventListener("account-session-expired", handleExpiredSession);
  }, []);

  useEffect(() => {
    const handleProfileUpdated = (event) => {
      const updates = event?.detail;
      if (!updates || typeof updates !== "object") return;
      setSession((current) => (
        current?.account
          ? { ...current, account: { ...current.account, ...updates } }
          : current
      ));
    };
    window.addEventListener("account-profile-updated", handleProfileUpdated);
    return () => window.removeEventListener("account-profile-updated", handleProfileUpdated);
  }, []);

  useEffect(() => {
    if (!isAutoCopyEnabled) return undefined;

    const copyClickedText = async (event) => {
      const text = getAutoCopyText(event);
      if (!text) return;
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error("Clipboard access is not available in this browser.");
        }
        await navigator.clipboard.writeText(text);
        setAutoCopyError("");
      } catch (error) {
        setAutoCopyError(error.message || "Could not copy the selected text.");
      }
    };

    document.addEventListener("click", copyClickedText, true);
    return () => document.removeEventListener("click", copyClickedText, true);
  }, [isAutoCopyEnabled]);

  const selectSubBrand = (subBrandId) => {
    const accountId = session?.account?._id;
    const subBrands = getBrandSubBrands(session, selectedBrandId);
    if (!accountId || !subBrands.length) return;
    if (subBrandId !== "all" && !subBrands.some((subBrand) => getId(subBrand) === subBrandId)) return;
    const activeBrand = session?.brands?.find((brand) => getId(brand) === selectedBrandId);
    window.sessionStorage.setItem(getSubBrandSelectionKey(accountId, selectedBrandId), subBrandId);
    setCurrentBrandContext(selectedBrandId, subBrandId, activeBrand?.name || "");
    setSubBrandSelectionByBrand((current) => ({ ...current, [selectedBrandId]: subBrandId }));
    setSelectedSubBrandId(subBrandId);
  };

  const selectBrand = (brandId) => {
    const accountId = session?.account?._id;
    if (!accountId || !session?.account?.isSuperAdmin
      || !session.brands?.some((brand) => getId(brand) === brandId)) return;
    const subBrandIds = getBrandSubBrands(session, brandId).map(getId);
    const savedSubBrandId = subBrandSelectionByBrand[brandId]
      || window.sessionStorage.getItem(getSubBrandSelectionKey(accountId, brandId));
    const activeSubBrandId = resolveSubBrandSelection(savedSubBrandId, subBrandIds);
    const activeBrand = session.brands.find((brand) => getId(brand) === brandId);
    window.sessionStorage.setItem(getSubBrandSelectionKey(accountId, brandId), activeSubBrandId);
    setCurrentBrandContext(brandId, activeSubBrandId, activeBrand?.name || "");
    setSubBrandSelectionByBrand((current) => ({ ...current, [brandId]: activeSubBrandId }));
    setSelectedBrandId(brandId);
    setSelectedSubBrandId(activeSubBrandId);
    window.dispatchEvent(new Event("active-brand-changed"));
  };

  const signOut = async () => {
    setSessionError("");
    try {
      await logoutAccount();
      setSession(null);
      setSelectedBrandId("");
      setSelectedSubBrandId("");
      setCurrentBrandContext("", "");
    } catch (error) {
      setSessionError(error.message || "Could not sign out");
    }
  };

  const defaultPage = resolveDefaultRoute(
    session?.account?.defaultPage,
    session?.account?.isSuperAdmin ? {} : session?.account?.permissions || {},
    sidebarRouteOrder,
  );

  if (loadingSession) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading Account…</main>;
  }
  if (!session) {
    return (
      <>
        {sessionError && (
          <div className="fixed inset-x-4 top-4 z-10 mx-auto max-w-md rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
            {sessionError}
            <button type="button" onClick={loadSession} className="ml-3 font-semibold underline">Retry</button>
          </div>
        )}
        <Login onAuthenticated={acceptSession} />
      </>
    );
  }

  return (
    <>
      {sessionValidationError && (
        <div className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-md rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          {sessionValidationError}
        </div>
      )}
      {!isWorkspaceFullTab && <div
        aria-hidden={!isHeaderVisible}
        inert={!isHeaderVisible}
        className={`relative z-50 transition-[max-height,opacity,transform] duration-300 ease-in-out motion-reduce:transition-none ${
          isHeaderVisible
            ? "max-h-[52px] overflow-visible translate-y-0 opacity-100"
            : "pointer-events-none max-h-0 overflow-hidden -translate-y-2 opacity-0"
        }`}
      >
        <Header
          session={session}
          selectedBrandId={selectedBrandId}
          selectedSubBrandId={selectedSubBrandId}
          isSidebarOpen={isSidebarOpen}
          isVisible={isHeaderVisible}
          onToggleSidebar={() => setIsSidebarOpen((isOpen) => !isOpen)}
          onBrandChange={selectBrand}
          onSubBrandChange={selectSubBrand}
          onLogout={signOut}
        />
      </div>}
      {sessionError && <p className="bg-rose-50 px-4 py-2 text-sm text-rose-800" role="alert">{sessionError}</p>}
      <div className="flex min-w-0" data-header-hidden={!isHeaderVisible || isWorkspaceFullTab}>
        {!isWorkspaceFullTab && <Left
          permissions={session.account.permissions}
          isSuperAdmin={session.account.isSuperAdmin}
          isOpen={isSidebarOpen}
        />}
        <PagePermissionsContext.Provider value={{
          permissions: session.account.permissions || {},
          isSuperAdmin: session.account.isSuperAdmin,
        }}>
          <AccountNameContext.Provider value={session.account.name || ''}>
            <AnimatedRoutes
              key={`${session.account._id}:${selectedBrandId}:${selectedSubBrandId}:${dataReloadVersion}`}
              isSuperAdmin={session.account.isSuperAdmin}
              permissions={session.account.permissions}
              accountSubBrands={getBrandSubBrands(session, selectedBrandId)}
              session={session}
            />
          </AccountNameContext.Provider>
        </PagePermissionsContext.Provider>
      </div>
      {!isWorkspaceFullTab && <SystemAssistiveButton
        headerVisible={isHeaderVisible}
        sidebarVisible={isSidebarOpen}
        autoCopyEnabled={isAutoCopyEnabled}
        onToggleHeader={() => setIsHeaderVisible((visible) => !visible)}
        onToggleSidebar={() => setIsSidebarOpen((isOpen) => !isOpen)}
        onToggleAutoCopy={() => {
          setAutoCopyError("");
          setIsAutoCopyEnabled((enabled) => !enabled);
        }}
        onDefaultPage={() => {
          if (defaultPage) navigate(defaultPage);
        }}
        onProfile={() => navigate(json.profile)}
        onSignOut={signOut}
        onReloadData={() => setDataReloadVersion((version) => version + 1)}
        onReloadPage={() => window.location.reload()}
        onExitTab={isEmbedded ? () => {
          window.parent.postMessage(
            { type: "mdm-workspace-exit" },
            window.location.origin,
          );
        } : undefined}
      />}
      {autoCopyError && (
        <p
          data-assistive-ui
          role="alert"
          className="fixed bottom-5 left-5 z-[1200] max-w-sm rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-lg"
        >
          {autoCopyError}
        </p>
      )}
    </>
  );
}

const App = () => {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
};

export default App;

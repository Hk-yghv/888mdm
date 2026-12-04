import React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigationType } from "react-router-dom";
import "./index.css";
import json from "./Routes.json";
import Login from "../App/auth/Login.jsx";
import { getCurrentSession, logoutAccount } from "../services/accounts";
import { canReadRoute, hasConfiguredPermissions, resolveDefaultRoute } from "../utils/routePermissions";
import { PagePermissionsContext } from "../utils/pageTabPermissions";
import AccountNameContext from "../utils/accountNameContext";

import Left from "../App/components/Left.jsx";

import Home from "../App/home/pages/Home";
import Header from "../App/components/Header.jsx";

import Dashboard from "../App/dashboard/Dashboard.jsx";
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
import LostMode from "../App/deviceCustomer/page/LostMode.jsx";
import LostModeSettings from "../App/settings/LostMode/page/LostMode.jsx";
import Member from "../App/teams/page/Member.jsx";
import DayOff from "../App/teams/page/DayOff.jsx";
import PrintID from "../App/print/page/PrintID.jsx";
import PrintDocument from "../App/print/page/PrintDocument.jsx";
import PrintDocumentPresets from "../App/settings/PrintDocument/PrintDocumentPresets.jsx";
import Account from "../App/settings/account/page/Accounts.jsx";
import Profile from "../App/profile/Profile.jsx";
import Recipt from "../App/installment/Recipt/page/Recipt.jsx";
import ReportActivated from "../App/Report/ReportActivated.jsx";
import ReportCustomer from "../App/Report/ReportCustomer.jsx";
import ReportInstallMent from "../App/Report/ReportInstallMent.jsx";
import KhmerCalender from "../App/calender/KhmerCalendarPage.jsx";
import Customer from "../App/customer/Customer.jsx";

const sidebarRouteOrder = [
  json.dashboard,
  json.customer,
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
  json.report.reportInstallment,
  json.team.member,
  json.team.dayoff,
  json.settings.brandSubbrand,
  json.settings.role,
  json.settings.account,
  json.settings.productDevice,
  json.settings.printDocument,
  json.settings.lostMode,
  json.settings.name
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
  const routeDenied = isRestricted
    && location.pathname !== json.profile
    && location.pathname !== json.start
    && !canReadRoute(location.pathname, permissions);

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
      <Route path={json.dashboard} element={<Container><Dashboard /></Container>} />
      <Route path={json.customer} element={<Container><Customer /></Container>} />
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
      <Route path={json.deviceCustomer.lostMode} element={<Container><LostMode /></Container>} />
      <Route path={json.settings.lostMode} element={<Container><LostModeSettings /></Container>} />
      <Route path={json.team.member} element={<Container><Member /></Container>} />
      <Route path={json.team.dayoff} element={<Container><DayOff /></Container>} />
      <Route path={json.print.printID} element={<Container><PrintID /></Container>} />
      <Route path={json.print.printDocument} element={<Container><PrintDocument /></Container>} />
      <Route path={json.settings.account} element={<Container><Account /></Container>} />
      <Route path={json.report.reportActivated} element={<Container><ReportActivated accountSubBrands={accountSubBrands} /></Container>} />
      <Route path={json.report.reportCustomer} element={<Container><ReportCustomer /></Container>} />
      <Route path={json.report.reportInstallment} element={<Container><ReportInstallMent accountSubBrands={accountSubBrands} /></Container>} />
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
    </div>
  );
}

function AppShell() {
  const [session, setSession] = useState(null);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [selectedSubBrandId, setSelectedSubBrandId] = useState("");
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const sessionRequestId = useRef(0);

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
    const savedBrandId = window.localStorage.getItem(`activeBrandId:${accountId}`);
    const activeBrandId = brandIds.includes(savedBrandId) ? savedBrandId : brandIds[0] || "";
    if (activeBrandId) {
      window.localStorage.setItem(`activeBrandId:${accountId}`, activeBrandId);
      window.localStorage.setItem("activeBrandId", activeBrandId);
    } else {
      window.localStorage.removeItem("activeBrandId");
    }

    const subBrandIds = getBrandSubBrands(sessionData, activeBrandId).map(getId);
    const savedSubBrandId = window.localStorage.getItem(`activeSubBrandId:${accountId}:${activeBrandId}`)
      || window.localStorage.getItem(`activeSubBrandId:${accountId}`);
    const activeSubBrandId = subBrandIds.includes(savedSubBrandId) ? savedSubBrandId : subBrandIds[0] || "";
    if (activeSubBrandId) {
      window.localStorage.setItem(`activeSubBrandId:${accountId}:${activeBrandId}`, activeSubBrandId);
      window.localStorage.setItem(`activeSubBrandId:${accountId}`, activeSubBrandId);
      window.localStorage.setItem("activeSubBrandId", activeSubBrandId);
    } else {
      window.localStorage.removeItem("activeSubBrandId");
    }
    setSession(sessionData);
    setSelectedBrandId(activeBrandId);
    setSelectedSubBrandId(activeSubBrandId);
    setSessionError("");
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
        setSelectedBrandId("");
        setSelectedSubBrandId("");
        window.localStorage.removeItem("activeBrandId");
        window.localStorage.removeItem("activeSubBrandId");
        setLoadingSession(false);
        return;
      }
      setSessionError(error.message || "Could not load the Account session");
      setLoadingSession(false);
    }
  }, [acceptSession]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const handleExpiredSession = () => {
      setSession(null);
      setSelectedBrandId("");
      setSelectedSubBrandId("");
      window.localStorage.removeItem("activeBrandId");
      window.localStorage.removeItem("activeSubBrandId");
      setSessionError("Your session has expired. Please sign in again.");
    };
    window.addEventListener("account-session-expired", handleExpiredSession);
    return () => window.removeEventListener("account-session-expired", handleExpiredSession);
  }, []);

  const selectSubBrand = (subBrandId) => {
    const accountId = session?.account?._id;
    if (!accountId || !getBrandSubBrands(session, selectedBrandId).some((subBrand) => getId(subBrand) === subBrandId)) return;
    window.localStorage.setItem(`activeSubBrandId:${accountId}:${selectedBrandId}`, subBrandId);
    window.localStorage.setItem(`activeSubBrandId:${accountId}`, subBrandId);
    window.localStorage.setItem("activeSubBrandId", subBrandId);
    setSelectedSubBrandId(subBrandId);
  };

  const selectBrand = (brandId) => {
    const accountId = session?.account?._id;
    if (!accountId || !session?.account?.isSuperAdmin
      || !session.brands?.some((brand) => getId(brand) === brandId)) return;
    const subBrandIds = getBrandSubBrands(session, brandId).map(getId);
    const savedSubBrandId = window.localStorage.getItem(`activeSubBrandId:${accountId}:${brandId}`);
    const activeSubBrandId = subBrandIds.includes(savedSubBrandId) ? savedSubBrandId : subBrandIds[0] || "";
    window.localStorage.setItem(`activeBrandId:${accountId}`, brandId);
    window.localStorage.setItem("activeBrandId", brandId);
    if (activeSubBrandId) {
      window.localStorage.setItem(`activeSubBrandId:${accountId}:${brandId}`, activeSubBrandId);
      window.localStorage.setItem(`activeSubBrandId:${accountId}`, activeSubBrandId);
      window.localStorage.setItem("activeSubBrandId", activeSubBrandId);
    } else {
      window.localStorage.removeItem("activeSubBrandId");
    }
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
      window.localStorage.removeItem("activeBrandId");
      window.localStorage.removeItem("activeSubBrandId");
    } catch (error) {
      setSessionError(error.message || "Could not sign out");
    }
  };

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
      <Header
        session={session}
        selectedBrandId={selectedBrandId}
        selectedSubBrandId={selectedSubBrandId}
        onBrandChange={selectBrand}
        onSubBrandChange={selectSubBrand}
        onLogout={signOut}
      />
      {sessionError && <p className="bg-rose-50 px-4 py-2 text-sm text-rose-800" role="alert">{sessionError}</p>}
      <div className="flex min-w-0">
        <Left permissions={session.account.permissions} isSuperAdmin={session.account.isSuperAdmin} />
        <PagePermissionsContext.Provider value={{
          permissions: session.account.permissions || {},
          isSuperAdmin: session.account.isSuperAdmin,
        }}>
          <AccountNameContext.Provider value={session.account.name || ''}>
            <AnimatedRoutes
              key={`${session.account._id}:${selectedBrandId}:${selectedSubBrandId}`}
              isSuperAdmin={session.account.isSuperAdmin}
              permissions={session.account.permissions}
              accountSubBrands={getBrandSubBrands(session, selectedBrandId)}
              session={session}
            />
          </AccountNameContext.Provider>
        </PagePermissionsContext.Provider>
      </div>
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

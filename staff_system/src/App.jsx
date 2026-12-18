import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import {
  FaBars,
  FaCalendarAlt,
  FaChartLine,
  FaChevronDown,
  FaDownload,
  FaFileAlt,
  FaCalculator,
  FaMapMarkerAlt,
  FaMobileAlt,
  FaSitemap,
  FaSignOutAlt,
  FaTimes,
} from 'react-icons/fa';
import Dashboard from '../../frontend/src/App/dashboard/Dashboard.jsx';
import DashboardDetail from '../../frontend/src/App/dashboard/DashboardDetail.jsx';
import Login from '../../frontend/src/App/auth/Login.jsx';
import CustomerCommentReport from '../../frontend/src/App/Report/CustomerCommentReport.jsx';
import CustomerLateReport from '../../frontend/src/App/Report/CustomerLateReport.jsx';
import LostUnlostReport from '../../frontend/src/App/Report/LostUnlostReport.jsx';
import PaidRedeemRenewReport from '../../frontend/src/App/Report/PaidRedeemRenewReport.jsx';
import ReportInstallMent from '../../frontend/src/App/Report/ReportInstallMent.jsx';
import StockPawnReport from '../../frontend/src/App/Report/StockPawnReport.jsx';
import OrganizationalChart from '../../frontend/src/App/teams/page/OrganizationalChart.jsx';
import EventManagement from '../../frontend/src/App/dataManagement/EventManagement.jsx';
import ReportDaily from '../../frontend/src/App/dataManagement/ReportDaily.jsx';
import CambodiaGeographicalList from '../../frontend/src/App/settings/CambodiaGeographicalList.jsx';
import CheckColor from '../../frontend/src/App/settings/CheckColor.jsx';
import CalculateSchedule from '../../frontend/src/App/calculate/CalculateSchedule.jsx';
import AccountNameContext from '../../frontend/src/utils/accountNameContext.js';
import { PagePermissionsContext } from '../../frontend/src/utils/pageTabPermissions.js';
import { canReadRoute } from '../../frontend/src/utils/routePermissions.js';
import { setCurrentBrandContext } from '../../frontend/src/utils/currentBrand.js';
import { getCurrentSession, logoutAccount } from '../../frontend/src/services/accounts.js';

const CALCULATOR_MENU_PATHS = new Set([
  '/calculate/schedule',
  '/settings/cambodia_geographical_list/list',
  '/settings/check_color/list',
]);

const PAGES = [
  {
    path: '/dashboard',
    label: 'Dashboard',
    icon: FaChartLine,
    element: <Dashboard targetProgressPermissionRoute="/dashboard" />,
  },
  {
    path: '/report/paid-redeem-renew/list',
    label: 'Paid / Redeem / Renew',
    icon: FaFileAlt,
    element: <PaidRedeemRenewReport />,
  },
  {
    path: '/report/stock-pawn/list',
    label: 'Stock Pawn',
    icon: FaFileAlt,
    element: <StockPawnReport />,
  },
  {
    path: '/report/lost-unlost/list',
    label: 'Lost / Unlost',
    icon: FaFileAlt,
    element: <LostUnlostReport />,
  },
  {
    path: '/report/customer-comment/list',
    label: 'Customer Comment',
    icon: FaFileAlt,
    element: <CustomerCommentReport />,
  },
  {
    path: '/report/customer-late/list',
    label: 'Customer Late',
    icon: FaFileAlt,
    element: <CustomerLateReport />,
  },
  {
    path: '/report/installment/list',
    label: 'Installment',
    icon: FaFileAlt,
    element: <ReportInstallMent />,
  },
  {
    path: '/data_management/event_management',
    label: 'Event Management',
    icon: FaCalendarAlt,
    element: <EventManagement />,
  },
  {
    path: '/data_management/report_daily',
    label: 'Daily Report',
    icon: FaFileAlt,
    element: <ReportDaily />,
  },
  {
    path: '/team/organizational-chart/list',
    label: 'Organizational Chart',
    icon: FaSitemap,
    element: <OrganizationalChart />,
  },
  {
    path: '/settings/cambodia_geographical_list/list',
    label: 'Address',
    icon: FaMapMarkerAlt,
    element: <CambodiaGeographicalList />,
  },
  {
    path: '/settings/check_color/list',
    label: 'Check Color',
    icon: FaMobileAlt,
    element: <CheckColor />,
  },
  {
    path: '/calculate/schedule',
    label: 'Calculator',
    icon: FaCalculator,
    element: <CalculateSchedule />,
  },
];

function getId(value) {
  return String(value?._id || value || '');
}

function getBrandSubBrands(session, brandId) {
  return (session?.subBrands || []).filter((subBrand) => (
    !session?.account?.isSuperAdmin || getId(subBrand?.brandId) === brandId
  ));
}

function AppShell() {
  const location = useLocation();
  const [session, setSession] = useState(null);
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedSubBrandId, setSelectedSubBrandId] = useState('');
  const [subBrandSelectionByBrand, setSubBrandSelectionByBrand] = useState({});
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installMessage, setInstallMessage] = useState('');
  const [isInstalled, setIsInstalled] = useState(() => (
    window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true
  ));

  const acceptSession = useCallback((sessionData) => {
    if (!sessionData?.account?._id) {
      setSessionError('The server returned an invalid Account session');
      setLoadingSession(false);
      return;
    }
    const brands = Array.isArray(sessionData.brands)
      ? sessionData.brands
      : sessionData.brand ? [sessionData.brand] : [];
    const activeBrandId = getId(brands[0]);
    const activeSubBrands = getBrandSubBrands(sessionData, activeBrandId);
    const activeSubBrandId = activeSubBrands.length > 1
      ? 'all'
      : getId(activeSubBrands[0]);
    setCurrentBrandContext(activeBrandId, activeSubBrandId, brands[0]?.name || '');
    setSession(sessionData);
    setSelectedBrandId(activeBrandId);
    setSelectedSubBrandId(activeSubBrandId);
    setSubBrandSelectionByBrand({ [activeBrandId]: activeSubBrandId });
    setSessionError('');
    setLoadingSession(false);
  }, []);

  const loadSession = useCallback(async () => {
    setLoadingSession(true);
    setSessionError('');
    try {
      acceptSession(await getCurrentSession());
    } catch (error) {
      if (error.status === 401) {
        setSession(null);
        setSelectedBrandId('');
        setSelectedSubBrandId('');
        setCurrentBrandContext('', '');
      } else {
        setSessionError(error.message || 'Could not load the Account session');
      }
      setLoadingSession(false);
    }
  }, [acceptSession]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const handleInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallMessage('Staff System has been added to your Home Screen.');
    };
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    const handleExpiredSession = () => {
      setSession(null);
      setSelectedBrandId('');
      setSelectedSubBrandId('');
      setCurrentBrandContext('', '');
      setSessionError('Your session has expired. Please sign in again.');
    };
    window.addEventListener('account-session-expired', handleExpiredSession);
    return () => window.removeEventListener('account-session-expired', handleExpiredSession);
  }, []);

  useEffect(() => {
    setIsMenuOpen(false);
    if (CALCULATOR_MENU_PATHS.has(location.pathname)) setIsCalculatorOpen(true);
  }, [location.pathname]);

  useEffect(() => {
    if (!location.pathname.startsWith('/report/')) return undefined;
    const reportRoot = document.querySelector('.staff-page');
    if (!reportRoot) return undefined;

    const tableContainers = [...reportRoot.querySelectorAll('table')]
      .map((table) => table.parentElement)
      .filter(Boolean);
    const fitTables = () => {
      const shouldFit = window.matchMedia('(max-width: 760px)').matches;
      reportRoot.querySelectorAll('table').forEach((table) => {
        const container = table.parentElement;
        if (!container) return;
        table.style.zoom = '1';
        if (!shouldFit) {
          table.style.zoom = '';
          return;
        }

        const tableWidth = table.getBoundingClientRect().width;
        const availableWidth = container.clientWidth;
        if (tableWidth > 0 && availableWidth > 0) {
          table.style.zoom = String(Math.min(1, (availableWidth - 8) / tableWidth));
        }
      });
    };

    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(fitTables);
    tableContainers.forEach((container) => resizeObserver?.observe(container));
    window.addEventListener('resize', fitTables);
    fitTables();

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', fitTables);
    };
  }, [location.pathname, selectedBrandId, selectedSubBrandId]);

  const permissions = session?.account?.permissions || {};
  const accessiblePages = useMemo(
    () => PAGES.filter(({ path }) => canReadRoute(path, permissions)),
    [permissions],
  );
  const calculatorPages = accessiblePages.filter(({ path }) => CALCULATOR_MENU_PATHS.has(path));
  const otherAccessiblePages = accessiblePages.filter(({ path }) => !CALCULATOR_MENU_PATHS.has(path));
  const fallbackPath = accessiblePages[0]?.path || '/dashboard';
  const routeTarget = accessiblePages.find(({ path }) => (
    location.pathname === path || location.pathname.startsWith(`${path}/`)
  ))?.path || fallbackPath;

  const selectBrand = (brandId) => {
    if (!session?.account?.isSuperAdmin
      || !session.brands?.some((brand) => getId(brand) === brandId)) return;
    const subBrandIds = getBrandSubBrands(session, brandId).map(getId);
    const savedSubBrandId = subBrandSelectionByBrand[brandId];
    const activeSubBrandId = subBrandIds.includes(savedSubBrandId)
      ? savedSubBrandId
      : savedSubBrandId === 'all' && subBrandIds.length > 1
        ? 'all'
        : subBrandIds.length > 1 ? 'all' : subBrandIds[0] || '';
    const activeBrand = session.brands.find((brand) => getId(brand) === brandId);
    setCurrentBrandContext(brandId, activeSubBrandId, activeBrand?.name || '');
    setSubBrandSelectionByBrand((current) => ({ ...current, [brandId]: activeSubBrandId }));
    setSelectedBrandId(brandId);
    setSelectedSubBrandId(activeSubBrandId);
  };

  const selectSubBrand = (subBrandId) => {
    const subBrands = getBrandSubBrands(session, selectedBrandId);
    if (subBrandId !== 'all' && !subBrands.some((subBrand) => getId(subBrand) === subBrandId)) return;
    const activeBrand = session?.brands?.find((brand) => getId(brand) === selectedBrandId);
    setCurrentBrandContext(selectedBrandId, subBrandId, activeBrand?.name || '');
    setSubBrandSelectionByBrand((current) => ({ ...current, [selectedBrandId]: subBrandId }));
    setSelectedSubBrandId(subBrandId);
  };

  const signOut = async () => {
    setSessionError('');
    try {
      await logoutAccount();
      setSession(null);
      setCurrentBrandContext('', '');
      setSelectedBrandId('');
      setSelectedSubBrandId('');
    } catch (error) {
      setSessionError(error.message || 'Could not sign out');
    }
  };

  const installApp = async () => {
    if (!installPrompt) {
      setInstallMessage('Open the browser menu and choose “Install app” or “Add to Home Screen”. On iPhone, use Share → “Add to Home Screen”.');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setInstallMessage('Staff System has been added to your Home Screen.');
      }
    } catch (error) {
      setInstallMessage(error.message || 'Could not install Staff System.');
    }
  };

  const installButton = (className) => !isInstalled && (
    <button
      type="button"
      className={className}
      aria-label="Install Staff System"
      title="Install Staff System"
      onClick={installApp}
    >
      <FaDownload aria-hidden="true" />
      <span>Install app</span>
    </button>
  );

  if (loadingSession) {
    return <main className="staff-loading">Loading Account…</main>;
  }
  if (!session) {
    return (
      <>
        {sessionError && (
          <div className="staff-session-error" role="alert">
            {sessionError}
            {sessionError !== 'Your session has expired. Please sign in again.' && (
              <button type="button" onClick={loadSession}>Retry</button>
            )}
          </div>
        )}
        <Login onAuthenticated={acceptSession} />
        {!isInstalled && (
          <div className="staff-login-install">
            {installButton('staff-install-button staff-install-button-prominent')}
            {installMessage && <p className="staff-install-message" role="status">{installMessage}</p>}
          </div>
        )}
      </>
    );
  }
  if (!accessiblePages.length) {
    return (
      <main className="staff-no-access">
        <h1>No staff pages are available</h1>
        <p>Ask an administrator to grant access to the Dashboard or a supported report.</p>
        <button type="button" className="staff-signout" onClick={signOut}>
          <FaSignOutAlt aria-hidden="true" /> Sign out
        </button>
        {installButton('staff-install-button staff-install-button-prominent')}
        {installMessage && <p className="staff-install-message" role="status">{installMessage}</p>}
        {sessionError && <p role="alert">{sessionError}</p>}
      </main>
    );
  }

  const brands = session.brands || (session.brand ? [session.brand] : []);
  const subBrands = getBrandSubBrands(session, selectedBrandId);

  return (
    <PagePermissionsContext.Provider value={{
      permissions,
      isSuperAdmin: session.account.isSuperAdmin,
    }}>
      <AccountNameContext.Provider value={session.account.name || ''}>
        <div className="staff-app">
          <header className="staff-topbar">
            <button
              type="button"
              className="staff-menu-toggle"
              aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMenuOpen}
              onClick={() => setIsMenuOpen((open) => !open)}
            >
              {isMenuOpen ? <FaTimes /> : <FaBars />}
            </button>
            <Link to={fallbackPath} className="staff-brand">
              <span className="staff-brand-mark">MDM</span>
              <span><strong>SYSTEM MDM</strong><small>Staff Portal</small></span>
            </Link>
            <div className="staff-header-controls">
              {session.account.isSuperAdmin && brands.length > 1 && (
                <label className="staff-select-wrap">
                  <span className="sr-only">Brand</span>
                  <select value={selectedBrandId} onChange={(event) => selectBrand(event.target.value)}>
                    {brands.map((brand) => (
                      <option key={getId(brand)} value={getId(brand)}>{brand.name}</option>
                    ))}
                  </select>
                  <FaChevronDown aria-hidden="true" />
                </label>
              )}
              {subBrands.length > 0 && (
                <label className="staff-select-wrap staff-subbrand-select">
                  <span className="sr-only">Subbrand</span>
                  <select value={selectedSubBrandId} onChange={(event) => selectSubBrand(event.target.value)}>
                    {subBrands.length > 1 && <option value="all">All Subbrands</option>}
                    {subBrands.map((subBrand) => (
                      <option key={getId(subBrand)} value={getId(subBrand)}>{subBrand.name}</option>
                    ))}
                  </select>
                  <FaChevronDown aria-hidden="true" />
                </label>
              )}
              {installButton('staff-install-button')}
              <span className="staff-account-name" title={session.account.username}>
                {session.account.name || session.account.username}
              </span>
              <button type="button" className="staff-signout" onClick={signOut}>
                <FaSignOutAlt aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </header>
          {installMessage && <p className="staff-install-toast" role="status">{installMessage}</p>}

          <div className={`staff-layout ${isMenuOpen ? 'menu-open' : ''}`}>
            {isMenuOpen && (
              <button
                type="button"
                aria-label="Close navigation menu"
                className="staff-menu-backdrop"
                onClick={() => setIsMenuOpen(false)}
              />
            )}
            <aside className={`staff-sidebar ${isMenuOpen ? 'is-open' : ''}`}>
              <p className="staff-nav-caption">Workspace</p>
              {subBrands.length > 1 && (
                <label className="staff-sidebar-filter">
                  <span>Subbrand</span>
                  <select value={selectedSubBrandId} onChange={(event) => selectSubBrand(event.target.value)}>
                    <option value="all">All Subbrands</option>
                    {subBrands.map((subBrand) => (
                      <option key={getId(subBrand)} value={getId(subBrand)}>{subBrand.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <nav aria-label="Staff pages">
                {otherAccessiblePages.map(({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    className={`staff-nav-link ${routeTarget === path ? 'is-active' : ''}`}
                    aria-current={routeTarget === path ? 'page' : undefined}
                  >
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                ))}
                {calculatorPages.length > 0 && (
                  <div className="staff-nav-group">
                    <button
                      type="button"
                      className={`staff-nav-link staff-nav-group-toggle ${CALCULATOR_MENU_PATHS.has(location.pathname) ? 'is-active' : ''}`}
                      aria-expanded={isCalculatorOpen}
                      aria-controls="staff-calculator-pages"
                      onClick={() => setIsCalculatorOpen((open) => !open)}
                    >
                      <FaCalculator aria-hidden="true" />
                      <span>Calculator</span>
                      <FaChevronDown className={isCalculatorOpen ? 'is-expanded' : ''} aria-hidden="true" />
                    </button>
                    {isCalculatorOpen && (
                      <div id="staff-calculator-pages" className="staff-nav-submenu">
                        {calculatorPages.map(({ path, label, icon: Icon }) => (
                          <Link
                            key={path}
                            to={path}
                            className={`staff-nav-link ${routeTarget === path ? 'is-active' : ''}`}
                            aria-current={routeTarget === path ? 'page' : undefined}
                          >
                            <Icon aria-hidden="true" />
                            <span>{path === '/calculate/schedule' ? 'Calculator' : label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </nav>
              <div className="staff-sidebar-footer">
                <span className="staff-status-dot" />
                <span>Read-only staff access</span>
              </div>
            </aside>

            <main className="staff-main">
              {sessionError && <p className="staff-inline-error" role="alert">{sessionError}</p>}
              <div
                key={`${session.account._id}:${selectedBrandId}:${selectedSubBrandId}`}
                className="staff-page"
              >
                <Routes>
                  {accessiblePages.map(({ path, element }) => (
                    <Route key={path} path={path} element={element} />
                  ))}
                  <Route
                    path="/dashboard/:metric/detail"
                    element={canReadRoute('/dashboard', permissions)
                      ? <DashboardDetail />
                      : <Navigate to={fallbackPath} replace />}
                  />
                  <Route
                    path="/data_management/event_management/:recordId/detail"
                    element={canReadRoute('/data_management/event_management', permissions)
                      ? <EventManagement />
                      : <Navigate to={fallbackPath} replace />}
                  />
                  <Route path="*" element={<Navigate to={fallbackPath} replace />} />
                </Routes>
              </div>
            </main>
          </div>
        </div>
      </AccountNameContext.Provider>
    </PagePermissionsContext.Provider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

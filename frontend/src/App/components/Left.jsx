
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from "react-router-dom";
import { MdDashboard, MdEmail, MdEventRepeat, MdEventAvailable } from "react-icons/md";
import { IoChevronDownOutline } from "react-icons/io5";
import { FaBullseye, FaFileContract, FaUser } from "react-icons/fa";
import { FaAnglesLeft } from "react-icons/fa6";
import { LuWallet, LuMonitorSmartphone, LuSettings, LuPrinter, LuChartNoAxesCombined, LuDatabase, LuPhone } from "react-icons/lu";

import "./Left.css";
import Route from "../../routes/Routes.json";
import { canReadRoute, hasConfiguredPermissions, matchesRoute } from "../../utils/routePermissions";

const SIDEBAR_ROUTE_GROUPS = [
    { menuRoute: Route.dashboard, paths: [Route.start, Route.dashboard] },
    { menuRoute: Route.customer, paths: [Route.customer] },
    { menuRoute: Route.customerPhoneNumbers, paths: [Route.customerPhoneNumbers] },
    { menuRoute: Route.customerContract.list, paths: [Route.customerContract.list, Route.customerContract.create] },
    {
        menuRoute: Route.calculateSchedule,
        paths: [
            Route.calculateSchedule,
            Route.settings.cambodiaGeographicalList,
            Route.settings.address,
            Route.settings.checkColor,
        ],
    },
    { menuRoute: Route.contract.applicant, paths: [Route.contract.applicant, Route.contract.applicant_create] },
    { menuRoute: Route.contract.approval, paths: [Route.contract.approval] },
    { menuRoute: Route.contract.activate, paths: [Route.contract.activate, Route.contract.payment_schedule] },
    { menuRoute: Route.contract.redeem, paths: [Route.contract.redeem] },
    { menuRoute: Route.contract.reject, paths: [Route.contract.reject] },
    { menuRoute: Route.contract.terminate, paths: [Route.contract.terminate] },
    { menuRoute: Route.contract.comment, paths: [Route.contract.comment, Route.contract.comment_create] },
    { menuRoute: Route.reCalculateSchedule, paths: [Route.reCalculateSchedule] },
    { menuRoute: Route.print.printID, paths: [Route.print.printID] },
    { menuRoute: Route.print.printDocument, paths: [Route.print.printDocument] },
    { menuRoute: Route.installment.installment, paths: [Route.installment.installment] },
    { menuRoute: Route.installment.check, paths: [Route.installment.check] },
    { menuRoute: Route.installment.historyPayment, paths: [Route.installment.historyPayment] },
    { menuRoute: Route.installment.recipt, paths: [Route.installment.recipt] },
    { menuRoute: Route.installment.calender, paths: [Route.installment.calender] },
    { menuRoute: Route.deviceCustomer.lostMode, paths: [Route.deviceCustomer.lostMode] },
    {
        menuRoute: Route.team.member,
        paths: [Route.team.member, Route.team.dayoff, Route.team.organizationalChart, Route.target],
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
    { menuRoute: Route.settings.role, paths: [Route.settings.role, Route.settings.createRole, Route.settings.editRole] },
    { menuRoute: Route.settings.account, paths: [Route.settings.account] },
    { menuRoute: Route.settings.productDevice, paths: [Route.settings.productDevice] },
    { menuRoute: Route.settings.printDocument, paths: [Route.settings.printDocument] },
    { menuRoute: Route.settings.lostMode, paths: [Route.settings.lostMode] },
    { menuRoute: Route.settings.name, paths: [Route.settings.name] },
    { menuRoute: Route.report.reportActivated, paths: [Route.report.reportActivated] },
    { menuRoute: Route.report.reportCustomer, paths: [Route.report.reportCustomer] },
    { menuRoute: Route.report.reportCustomerComment, paths: [Route.report.reportCustomerComment] },
    { menuRoute: Route.report.reportCustomerLate, paths: [Route.report.reportCustomerLate] },
    { menuRoute: Route.report.reportInstallment, paths: [Route.report.reportInstallment] },
    { menuRoute: Route.report.reportStockPawn, paths: [Route.report.reportStockPawn] },
    { menuRoute: Route.report.infoCustomer, paths: [Route.report.infoCustomer] },
    { menuRoute: Route.report.reportPaidRedeemRenew, paths: [Route.report.reportPaidRedeemRenew] },
    { menuRoute: Route.report.reportLostUnlost, paths: [Route.report.reportLostUnlost] },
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

const CONTRACT_MENU_ROUTES = [
    Route.contract.applicant,
    Route.contract.approval,
    Route.contract.activate,
    Route.contract.redeem,
    Route.contract.reject,
    Route.contract.terminate,
    Route.contract.comment,
];
const INSTALLMENT_MENU_ROUTES = [
    Route.installment.installment,
    Route.installment.check,
    Route.installment.historyPayment,
    Route.installment.recipt,
    Route.installment.calender,
];
const CALCULATOR_MENU_ROUTES = [
    Route.calculateSchedule,
    Route.settings.cambodiaGeographicalList,
    Route.settings.address,
    Route.settings.checkColor,
];
const SETTINGS_MENU_ROUTES = [
    Route.settings.brandSubbrand,
    Route.settings.role,
    Route.settings.account,
    Route.settings.productDevice,
    Route.settings.printDocument,
    Route.settings.lostMode,
    Route.settings.name,
];
const REPORT_MENU_ROUTES = [
    Route.report.reportActivated,
    Route.report.reportCustomer,
    Route.report.reportCustomerComment,
    Route.report.reportCustomerLate,
    Route.report.reportInstallment,
    Route.report.reportStockPawn,
    Route.report.infoCustomer,
    Route.report.reportPaidRedeemRenew,
    Route.report.reportLostUnlost,
];
const DATA_MANAGEMENT_MENU_ROUTES = [
    Route.dataManagement.dailyEntry,
    Route.dataManagement.reportDaily,
    Route.dataManagement.eventManagement,
    Route.dataManagement.eventDetail,
];
const ACCOUNTING_MENU_ROUTES = Object.values(Route.accounting);
const TEAM_MENU_ROUTES = [
    Route.team.member,
    Route.team.dayoff,
    Route.team.organizationalChart,
    Route.target,
];

function getActiveMenuRoute(pathname) {
    return SIDEBAR_ROUTE_GROUPS.find(({ paths }) => paths.some((path) => matchesRoute(pathname, path)))?.menuRoute || '';
}

const Left = ({ permissions = {}, isSuperAdmin = false, isOpen = true }) => {
    const { pathname } = useLocation();
    const activeRoute = getActiveMenuRoute(pathname);
    const isRestricted = !isSuperAdmin && hasConfiguredPermissions(permissions);
    const canRead = (route) => !isRestricted || canReadRoute(route, permissions);
    const addressMenuRoute = canRead(Route.settings.address)
        ? Route.settings.address
        : Route.settings.cambodiaGeographicalList;
    const showContractMenu = CONTRACT_MENU_ROUTES.some(canRead);
    const showCalculatorMenu = CALCULATOR_MENU_ROUTES.some(canRead);
    const showPrintMenu = [Route.print.printID, Route.print.printDocument].some(canRead);
    const showInstallmentMenu = INSTALLMENT_MENU_ROUTES.some(canRead);
    const showDeviceCustomerMenu = canRead(Route.deviceCustomer.lostMode);
    const showTeamMenu = TEAM_MENU_ROUTES.some(canRead);
    const showSettingsMenu = SETTINGS_MENU_ROUTES.some(canRead);
    const showReportMenu = REPORT_MENU_ROUTES.some(canRead);
    const showDataManagementMenu = DATA_MANAGEMENT_MENU_ROUTES.some(canRead);
    const showAccountingMenu = ACCOUNTING_MENU_ROUTES.some(canRead);
    const [contractOpen, setContractOpen] = useState(false);
    const [calculatorOpen, setCalculatorOpen] = useState(false);
    const [installmentOpen, setInstallmentOpen] = useState(false);
    const [deviceCustomerOpen, setDeviceCustomerOpen] = useState(false);
    const [teamOpen, setTeamOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [printOpen, setPrintOpen] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [dataManagementOpen, setDataManagementOpen] = useState(false);
    const [accountingOpen, setAccountingOpen] = useState(false);

    useEffect(() => {
        if (CONTRACT_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setContractOpen(true);
        if (CALCULATOR_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setCalculatorOpen(true);
        if (INSTALLMENT_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setInstallmentOpen(true);
        if (matchesRoute(pathname, Route.deviceCustomer.lostMode)) setDeviceCustomerOpen(true);
        if (TEAM_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setTeamOpen(true);
        if (SETTINGS_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setSettingsOpen(true);
        if ([Route.print.printID, Route.print.printDocument].some((route) => matchesRoute(pathname, route))) {
            setPrintOpen(true);
        }
        if (REPORT_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setReportOpen(true);
        if (DATA_MANAGEMENT_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) {
            setDataManagementOpen(true);
        }
        if (ACCOUNTING_MENU_ROUTES.some((route) => matchesRoute(pathname, route))) setAccountingOpen(true);
    }, [pathname]);

    const submenuLinkClassName = (isActive) => `group sidebar-submenu-link block rounded-xl p-0.5 transition-colors duration-200 motion-reduce:transition-none ${
        isActive ? 'is-active' : ''
    }`;
    const topLevelClassName = (isActive) => `group mb-1 flex w-full items-center gap-2 rounded-xl border-l-4 p-3 transition-all duration-300 ease-out hover:translate-x-1 hover:shadow-sm motion-reduce:transition-none ${
        isActive
            ? 'border-blue-600 font-semibold text-blue-950'
            : 'border-transparent text-blue-950 hover:border-blue-200 hover:bg-white'
    }`;
    const menuButtonClassName = (isActive) => `group mb-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-l-4 p-3 text-blue-950 transition-all duration-300 ease-out hover:translate-x-1 hover:shadow-sm motion-reduce:transition-none ${
        isActive
            ? 'border-blue-600 font-semibold'
            : 'border-transparent hover:border-blue-200'
    }`;
    const dropdownClassName = (isOpen) => `sidebar-dropdown${isOpen ? ' is-open' : ''}`;

    return (
        <section
            id="primary-navigation"
            aria-hidden={!isOpen}
            inert={!isOpen}
            className={`relative isolate flex h-[calc(100vh-52px)] shrink-0 flex-col overflow-hidden border-r bg-gradient-to-b from-white via-sky-50 to-white shadow-sm transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${
                isOpen ? 'w-76 border-blue-100' : 'w-0 border-transparent shadow-none'
            }`}
        >

            {/* Menu */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3">

                <Link to={Route.dashboard} className={`block ${canRead(Route.dashboard) ? '' : 'hidden'}`}>
                    <div className={topLevelClassName(activeRoute === Route.dashboard)}>
                        <div className="flex items-center gap-2 flex-1">
                            <MdDashboard />
                            <span>Dashboard</span>
                        </div>
                        <div><FaAnglesLeft /></div>
                    </div>
                </Link>

                <Link to={Route.customer} className={`block ${canRead(Route.customer) ? '' : 'hidden'}`}>
                    <div className={topLevelClassName(activeRoute === Route.customer)}>
                        <MdEmail />
                        <span>Customer</span>
                    </div>
                </Link>
                <Link to={Route.customerPhoneNumbers} className={`block ${canRead(Route.customerPhoneNumbers) ? '' : 'hidden'}`}>
                    <div className={topLevelClassName(activeRoute === Route.customerPhoneNumbers)}>
                        <LuPhone aria-hidden="true" />
                        <span>Phone number</span>
                    </div>
                </Link>

                <div className={`mb-1 ${showContractMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setContractOpen(!contractOpen)} aria-expanded={contractOpen} className={menuButtonClassName(CONTRACT_MENU_ROUTES.includes(activeRoute))}>
                        <span className="flex gap-2 items-center">
                            <FaFileContract />
                            Contract
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${contractOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(contractOpen)} aria-hidden={!contractOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">

                                <Link to={Route.contract.applicant} className={`${submenuLinkClassName(activeRoute === Route.contract.applicant)} ${canRead(Route.contract.applicant) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Applicant List</span>
                                    </li>
                                </Link>
                                <Link to={Route.contract.approval} className={`${submenuLinkClassName(activeRoute === Route.contract.approval)} ${canRead(Route.contract.approval) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Approval List</span>
                                    </li>
                                </Link>
                                <Link to={Route.contract.activate} className={`${submenuLinkClassName(activeRoute === Route.contract.activate)} ${canRead(Route.contract.activate) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Activate List</span>
                                    </li>
                                </Link>
                                <Link to={Route.contract.redeem} className={`${submenuLinkClassName(activeRoute === Route.contract.redeem)} ${canRead(Route.contract.redeem) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Redeem/Renew</span>
                                    </li>
                                </Link>
                                <Link to={Route.contract.reject} className={`${submenuLinkClassName(activeRoute === Route.contract.reject)} ${canRead(Route.contract.reject) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Rejected/Cencelled/Failed</span>
                                    </li>
                                </Link>
                                <Link to={Route.contract.terminate} className={`${submenuLinkClassName(activeRoute === Route.contract.terminate)} ${canRead(Route.contract.terminate) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Terminate</span>
                                    </li>
                                </Link>
                                <Link to={Route.contract.comment} className={`${submenuLinkClassName(activeRoute === Route.contract.comment)} ${canRead(Route.contract.comment) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Comment</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

                <Link to={Route.customerContract.list} className={`block ${canRead(Route.customerContract.list) ? '' : 'hidden'}`}>
                    <div className={topLevelClassName(activeRoute === Route.customerContract.list || activeRoute === Route.customerContract.create)}>
                        <FaFileContract />
                        <span>Customer Contract</span>
                    </div>
                </Link>

                <div className={`mb-1 ${showCalculatorMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setCalculatorOpen(!calculatorOpen)} aria-expanded={calculatorOpen} className={menuButtonClassName(CALCULATOR_MENU_ROUTES.includes(activeRoute))}>
                        <span className="flex items-center gap-2">
                            <MdEventAvailable />
                            Calculator
                        </span>
                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${calculatorOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(calculatorOpen)} aria-hidden={!calculatorOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">
                                <Link to={Route.calculateSchedule} className={`${submenuLinkClassName(pathname === Route.calculateSchedule)} ${canRead(Route.calculateSchedule) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Calculator</span>
                                    </li>
                                </Link>
                                <Link to={addressMenuRoute} className={`${submenuLinkClassName(pathname === addressMenuRoute)} ${canRead(addressMenuRoute) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Address</span>
                                    </li>
                                </Link>
                                <Link to={Route.settings.checkColor} className={`${submenuLinkClassName(pathname === Route.settings.checkColor)} ${canRead(Route.settings.checkColor) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Check Color</span>
                                    </li>
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                <Link to={Route.reCalculateSchedule} className={`block ${canRead(Route.reCalculateSchedule) ? '' : 'hidden'}`}>
                    <div className={topLevelClassName(activeRoute === Route.reCalculateSchedule)}>
                        <MdEventRepeat />
                        <span>ReCalculate Schedule</span>
                    </div>
                </Link>

                <div className={`mb-1 ${showPrintMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setPrintOpen(!printOpen)} aria-expanded={printOpen} className={menuButtonClassName([Route.print.printID, Route.print.printDocument].includes(activeRoute))}>
                        <span className="flex gap-2 items-center">
                            <LuPrinter />
                            Print
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${printOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(printOpen)} aria-hidden={!printOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">

                                <Link to={Route.print.printID} className={`${submenuLinkClassName(activeRoute === Route.print.printID)} ${canRead(Route.print.printID) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Print ID</span>
                                    </li>
                                </Link>

                                <Link to={Route.print.printDocument} className={`${submenuLinkClassName(activeRoute === Route.print.printDocument)} ${canRead(Route.print.printDocument) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Print Documents</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showInstallmentMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setInstallmentOpen((open) => !open)} aria-expanded={installmentOpen} className={menuButtonClassName(INSTALLMENT_MENU_ROUTES.includes(activeRoute))}>
                        <span className="flex gap-2 items-center">
                            <LuWallet />
                            Installment
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${installmentOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(installmentOpen)} aria-hidden={!installmentOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">

                                <Link to={Route.installment.installment} className={`${submenuLinkClassName(activeRoute === Route.installment.installment)} ${canRead(Route.installment.installment) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Installment</span>
                                    </li>
                                </Link>

                                <Link to={Route.installment.check} className={`${submenuLinkClassName(activeRoute === Route.installment.check)} ${canRead(Route.installment.check) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Check Paid/Redeem</span>
                                    </li>
                                </Link>

                                <Link to={Route.installment.historyPayment} className={`${submenuLinkClassName(activeRoute === Route.installment.historyPayment)} ${canRead(Route.installment.historyPayment) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Payment/Received History</span>
                                    </li>
                                </Link>

                                <Link to={Route.installment.recipt} className={`${submenuLinkClassName(activeRoute === Route.installment.recipt)} ${canRead(Route.installment.recipt) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Receipt</span>
                                    </li>
                                </Link>

                                <Link to={Route.installment.calender} className={`${submenuLinkClassName(activeRoute === Route.installment.calender)} ${canRead(Route.installment.calender) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Calender</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showDeviceCustomerMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setDeviceCustomerOpen(!deviceCustomerOpen)} aria-expanded={deviceCustomerOpen} className={menuButtonClassName(activeRoute === Route.deviceCustomer.lostMode)}>
                        <span className="flex gap-2 items-center">
                            <LuMonitorSmartphone />
                            Device Customer
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${deviceCustomerOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(deviceCustomerOpen)} aria-hidden={!deviceCustomerOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">

                                <Link to={Route.deviceCustomer.lostMode} className={`${submenuLinkClassName(activeRoute === Route.deviceCustomer.lostMode)} ${canRead(Route.deviceCustomer.lostMode) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>LostMode</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showReportMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setReportOpen(!reportOpen)} aria-expanded={reportOpen} className={menuButtonClassName(REPORT_MENU_ROUTES.includes(activeRoute))}>
                        <span className="flex gap-2 items-center">
                            <LuChartNoAxesCombined />
                            Report
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${reportOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(reportOpen)} aria-hidden={!reportOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">

                                {/* <Link to="" className="block">
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Daily</span>
                                    </li>
                                </Link> */}

                                <Link to={Route.report.reportActivated} className={`${submenuLinkClassName(activeRoute === Route.report.reportActivated)} ${canRead(Route.report.reportActivated) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Activated</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.reportCustomer} className={`${submenuLinkClassName(activeRoute === Route.report.reportCustomer)} ${canRead(Route.report.reportCustomer) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Customer</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.reportCustomerComment} className={`${submenuLinkClassName(activeRoute === Route.report.reportCustomerComment)} ${canRead(Route.report.reportCustomerComment) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Customer Comment</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.reportCustomerLate} className={`${submenuLinkClassName(activeRoute === Route.report.reportCustomerLate)} ${canRead(Route.report.reportCustomerLate) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Customer Late</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.reportPaidRedeemRenew} className={`${submenuLinkClassName(activeRoute === Route.report.reportPaidRedeemRenew)} ${canRead(Route.report.reportPaidRedeemRenew) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span title="Paid/Redeem/Renew REPORT">PRR Report</span>
                                    </li>
                                </Link>


                                <Link to={Route.report.reportInstallment} className={`${submenuLinkClassName(activeRoute === Route.report.reportInstallment)} ${canRead(Route.report.reportInstallment) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Installment</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.reportStockPawn} className={`${submenuLinkClassName(activeRoute === Route.report.reportStockPawn)} ${canRead(Route.report.reportStockPawn) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Stock Pawn Report</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.infoCustomer} className={`${submenuLinkClassName(activeRoute === Route.report.infoCustomer)} ${canRead(Route.report.infoCustomer) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Info customer</span>
                                    </li>
                                </Link>

                                <Link to={Route.report.reportLostUnlost} className={`${submenuLinkClassName(activeRoute === Route.report.reportLostUnlost)} ${canRead(Route.report.reportLostUnlost) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Lost &amp; Unlost Report</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showDataManagementMenu ? '' : 'hidden'}`}>
                    <button
                        type="button"
                        onClick={() => setDataManagementOpen((open) => !open)}
                        aria-expanded={dataManagementOpen}
                        className={menuButtonClassName(DATA_MANAGEMENT_MENU_ROUTES.includes(activeRoute))}
                    >
                        <span className="flex items-center gap-2">
                            <LuDatabase />
                            Data Management
                        </span>
                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${dataManagementOpen ? 'rotate-180' : 'rotate-0'}`} />
                    </button>
                    <div className={dropdownClassName(dataManagementOpen)} aria-hidden={!dataManagementOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">
                                <Link
                                    to={Route.dataManagement.dailyEntry}
                                    className={`${submenuLinkClassName(matchesRoute(pathname, Route.dataManagement.dailyEntry))} ${canRead(Route.dataManagement.dailyEntry) ? '' : 'hidden'}`}
                                >
                                    <li className="flex w-full items-center gap-2 rounded-[5px] border-l-4 border-transparent p-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Daily Entry</span>
                                    </li>
                                </Link>
                                <Link
                                    to={Route.dataManagement.reportDaily}
                                    className={`${submenuLinkClassName(matchesRoute(pathname, Route.dataManagement.reportDaily))} ${canRead(Route.dataManagement.reportDaily) ? '' : 'hidden'}`}
                                >
                                    <li className="flex w-full items-center gap-2 rounded-[5px] border-l-4 border-transparent p-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Report Daily</span>
                                    </li>
                                </Link>

                                <Link
                                    to={Route.dataManagement.eventManagement}
                                    className={`${submenuLinkClassName(
                                        matchesRoute(pathname, Route.dataManagement.eventManagement)
                                        || matchesRoute(pathname, Route.dataManagement.eventDetail),
                                    )} ${canRead(Route.dataManagement.eventManagement) ? '' : 'hidden'}`}
                                >
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Event Management</span>
                                    </li>
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showAccountingMenu ? '' : 'hidden'}`}>
                    <button
                        type="button"
                        onClick={() => setAccountingOpen((open) => !open)}
                        aria-expanded={accountingOpen}
                        className={menuButtonClassName(ACCOUNTING_MENU_ROUTES.some((route) => matchesRoute(pathname, route)))}
                    >
                        <span className="flex items-center gap-2">
                            <LuWallet />
                            Accounting
                        </span>
                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${accountingOpen ? 'rotate-180' : 'rotate-0'}`} />
                    </button>
                    <div className={dropdownClassName(accountingOpen)} aria-hidden={!accountingOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">
                                <Link
                                    to={Route.accounting.transactions}
                                    className={`${submenuLinkClassName(matchesRoute(pathname, Route.accounting.transactions))} ${canRead(Route.accounting.transactions) ? '' : 'hidden'}`}
                                >
                                    <li className="flex w-full items-center gap-2 rounded-[5px] border-l-4 border-transparent p-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Transactions</span>
                                    </li>
                                </Link>
                                {[
                                    [Route.accounting.items, 'Items'],
                                    [Route.accounting.businessExpense, 'Business Expense'],
                                    [Route.accounting.businessIncome, 'Business Income'],
                                ].map(([path, label]) => (
                                    <Link
                                        key={path}
                                        to={path}
                                        className={`${submenuLinkClassName(matchesRoute(pathname, path))} ${canRead(path) ? '' : 'hidden'}`}
                                    >
                                        <li className="flex w-full items-center gap-2 rounded-[5px] border-l-4 border-transparent p-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                            <span>{label}</span>
                                        </li>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showTeamMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setTeamOpen(!teamOpen)} aria-expanded={teamOpen} className={menuButtonClassName([Route.team.member, Route.team.dayoff, Route.team.organizationalChart, Route.target].includes(activeRoute))}>
                        <span className="flex gap-2 items-center">
                            <FaUser />
                            Team
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${teamOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(teamOpen)} aria-hidden={!teamOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">

                                <Link to={Route.team.member} className={`${submenuLinkClassName(pathname === Route.team.member)} ${canRead(Route.team.member) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Member</span>
                                    </li>
                                </Link>

                                <Link to={Route.team.dayoff} className={`${submenuLinkClassName(pathname === Route.team.dayoff)} ${canRead(Route.team.dayoff) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Day Off</span>
                                    </li>
                                </Link>

                                <Link to={Route.team.organizationalChart} className={`${submenuLinkClassName(pathname === Route.team.organizationalChart)} ${canRead(Route.team.organizationalChart) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Organizational Chart</span>
                                    </li>
                                </Link>

                                <Link to={Route.target} className={`${submenuLinkClassName(pathname === Route.target)} ${canRead(Route.target) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <FaBullseye />
                                        <span>Target</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

                <div className={`mb-1 ${showSettingsMenu ? '' : 'hidden'}`}>
                    <button type="button" onClick={() => setSettingsOpen(!settingsOpen)} aria-expanded={settingsOpen} className={menuButtonClassName(SETTINGS_MENU_ROUTES.includes(activeRoute))}>
                        <span className="flex gap-2 items-center">
                            <LuSettings />
                            Settings
                        </span>

                        <IoChevronDownOutline className={`transition-transform duration-300 ease-in-out ${settingsOpen ? "rotate-180" : "rotate-0"}`} />
                    </button>
                    <div className={dropdownClassName(settingsOpen)} aria-hidden={!settingsOpen}>
                        <div className="sidebar-dropdown__inner">
                            <div className="ml-3 pl-1 pt-2">


                                <Link to={Route.settings.brandSubbrand} className={`${submenuLinkClassName(activeRoute === Route.settings.brandSubbrand)} ${canRead(Route.settings.brandSubbrand) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Brand/Sub Brand</span>
                                    </li>
                                </Link>

                                <Link to={Route.settings.role} className={`${submenuLinkClassName(activeRoute === Route.settings.role)} ${canRead(Route.settings.role) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Role</span>
                                    </li>
                                </Link>

                                <Link to={Route.settings.account} className={`${submenuLinkClassName(activeRoute === Route.settings.account)} ${canRead(Route.settings.account) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Account/Permissions</span>
                                    </li>
                                </Link>

                                <Link to={Route.settings.productDevice} className={`${submenuLinkClassName(activeRoute === Route.settings.productDevice)} ${canRead(Route.settings.productDevice) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Product/Device</span>
                                    </li>
                                </Link>

                                <Link to={Route.settings.printDocument} className={`${submenuLinkClassName(activeRoute === Route.settings.printDocument)} ${canRead(Route.settings.printDocument) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Print Document</span>
                                    </li>
                                </Link>

                                <Link to={Route.settings.lostMode} className={`${submenuLinkClassName(activeRoute === Route.settings.lostMode)} ${canRead(Route.settings.lostMode) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Code Alert/Send</span>
                                    </li>
                                </Link>

                                <Link to={Route.settings.name} className={`${submenuLinkClassName(activeRoute === Route.settings.name)} ${canRead(Route.settings.name) ? '' : 'hidden'}`}>
                                    <li className="w-full rounded-[5px] p-2 border-l-4 border-transparent flex items-center gap-2 text-purple-950 transition-all duration-300 ease-in-out hover:-translate-x-1.25">
                                        <span>Name</span>
                                    </li>
                                </Link>

                            </div>
                        </div>
                    </div>
                </div>

            </div>

        </section>
    );
};

export default Left;

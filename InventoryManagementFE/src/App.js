import React, { useState, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import "./App.css";
import Login from "./Login";
import Dashboard from "./components/Dashboard";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import Product from "./components/Product";
import Bill from "./components/Bill";
import VisitBillPage from "./components/VisitPage";
import SupplierPage from "./components/Supplier";
import SupplierDuplicatePage from "./components/SupplierList";
import ItemsPage from "./components/SuppliedItemLIst";
import Type from "./components/Type";
import LowStock from "./components/Lowstock";
import StockOut from "./components/StockOut";
import Quotation from "./components/Quotation";
import UserType from "./components/UserType";
import Employee from "./components/Employee";
import UserSettings from "./components/UserSetting";
import DiscountPage from "./components/DiscountPage"; // Import the discount page
import CurrentCompany from "./components/CurrentCompany";
import EnquiryPage from "./components/Enquiry";
import StoragePage from "./components/StoragePage";
import AdditionalInfo from "./components/AdditionalInfo";

import CustomerPage from "./components/Customer";
import EmployeeBill from "./components/EmployeeBill";
import PaymentTracking from "./components/PaymentTracking";

function Layout() {
  const location = useLocation();

  // Hide layout on login page
  const hideLayout = location.pathname === "/";

  // The Dashboard ships its own full-bleed dark background (#0f172a) and
  // handles its own responsive spacing. On mobile we let it take over the
  // whole viewport instead of sitting inside this layout's light card.
  const isDashboard = location.pathname === "/dashboard";

  const [isOpen, setIsOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleSidebar = () => {
    setIsOpen((prev) => !prev);
  };

  // Full-bleed treatment only kicks in for the dashboard route on mobile
  // widths. Every other route, and the desktop view of every route
  // (including the dashboard), keeps the original layout untouched.
  const fullBleed = !hideLayout && isMobile && isDashboard;

  const contentStyle = {
    marginLeft: hideLayout ? "0" : fullBleed ? "0" : isOpen ? "300px" : "70px",
    padding: hideLayout ? "0" : fullBleed ? "64px 0 0 0" : "80px 20px 20px 20px",
    minHeight: "100vh",
    background: hideLayout ? "#f8fafc" : fullBleed ? "#0f172a" : "#f8fafc", // Professional light background, dark only for mobile dashboard
    transition: "all 0.3s ease",
  };

  return (
    <>
      {!hideLayout && <Sidebar isOpen={isOpen} />}

      <div style={contentStyle}>
        {!hideLayout && (
          <Header
            toggleSidebar={toggleSidebar}
            isOpen={isOpen}
          />
        )}

        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/product" element={<Product />} />
          <Route path="/Bill" element={<Bill />} />
          <Route path="/billreport" element={<VisitBillPage />} />
          <Route path="/supplier" element={<SupplierPage />} />
          <Route path="/supplierList" element={<SupplierDuplicatePage />} />
          <Route path="/itemlist" element={<ItemsPage />} />
          <Route path="/type" element={<Type />} />
          <Route path="/lowstock" element={<LowStock />} />
          <Route path="/stockout" element={<StockOut />} />
          <Route path="/quotation" element={<Quotation />} />
          <Route path="/userSettings" element={<UserSettings />} />
          <Route path="/storage" element={<StoragePage />} />
          <Route path="/additional-info" element={<AdditionalInfo />} />
          <Route path="/additional_info" element={<AdditionalInfo />} />
          <Route path="/additionalinfo" element={<AdditionalInfo />} />
          <Route path="/additional-information" element={<AdditionalInfo />} />
          <Route path="/AdditionalInfo" element={<AdditionalInfo />} />
          <Route path="/notes" element={<AdditionalInfo />} />
          <Route path="/software-notes" element={<AdditionalInfo />} />

          <Route path="/discount" element={<DiscountPage />} />
          <Route path="/Company" element={<CurrentCompany />} />
          <Route path="/enquiry" element={<EnquiryPage />} />
          <Route path="/customer" element={<CustomerPage />} />
          <Route path="/employeebill" element={<EmployeeBill />} />
          <Route path="/employee" element={<Employee />} />
          <Route path="/usertype" element={<UserType />} />
          <Route path="/paymenttracking" element={<PaymentTracking />} />
        </Routes>
      </div>
    </>
  );
}

function App() {
  return (
    <Router>
      <Layout />
    </Router>
  );
}

export default App;
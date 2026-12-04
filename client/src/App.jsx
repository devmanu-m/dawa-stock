import { Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import MedicinesPage from './pages/MedicinesPage.jsx';
import ReceivePage from './pages/ReceivePage.jsx';
import DispensePage from './pages/DispensePage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';

const protect = (page) => <ProtectedRoute>{page}</ProtectedRoute>;

export default function App() {
  return (
    <AuthProvider>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={protect(<DashboardPage />)} />
          <Route path="/medicines" element={protect(<MedicinesPage />)} />
          <Route path="/receive" element={protect(<ReceivePage />)} />
          <Route path="/dispense" element={protect(<DispensePage />)} />
          <Route path="/history" element={protect(<HistoryPage />)} />
          <Route
            path="*"
            element={
              <p className="state-message">
                Page not found. <Link to="/">Go to the dashboard</Link>
              </p>
            }
          />
        </Routes>
      </main>
    </AuthProvider>
  );
}